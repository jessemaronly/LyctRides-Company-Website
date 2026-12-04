# 施工单：官网预约地址联想——香港城市丢失 / 中文输入不联想 / 英文与香港地址

- 日期：2026-12-04
- 来源：用户反馈（生产截图：选香港地址后，下车城市变回「Select」）
- 分工：Claude 规划与验收；施工派 Codex 或 aty；施工方不审自己的代码
- 涉及仓库：本仓库（`assets/booking/widget.js`）+ `lyctrides-platform`（`apps/api/src/modules/geo/amap-client.ts` 等）

用户原话：

> 1. 当输入香港的地址时，前面的城市就自动没了；或者手动选中香港，然后输入地址时选择跳出来的地址，结果城市就自动没了，但是选择国内的，就没有这个问题。
> 2. 老外用这个预约页面，英文地址是个大问题，现在调的高德接口，我怕搞不定香港的地址，另外中文的，老外输入英文能搞定吗？
> 3. 地址联想速度太慢了

---

## A. 香港 / 澳门选地址后城市丢失（已定位，直接修）

### 根因

1. 平台官网联想接口直接返回高德原始 `cityname`：`amap-client.ts:99` `city: str(item.cityname)`。高德对内地 POI 给「广州市」，对香港 POI 给「香港特别行政区」（截图里地址前缀就是「香港特别行政区油尖旺区」，`pname` 与 `cityname` 相同被去重后的结果）。
2. 前端选中联想后用它覆盖城市：`widget.js:756` `pickSuggestion` → `city: item.city`。
3. 前端城市匹配只容忍「市」后缀：`widget.js:291` `cityChoice` 只认 `c.value === name || c.value + '市' === name`。城市目录里是「香港」，所以「广州市」能对上，「香港特别行政区」对不上 → 选择器显示「Select / 选择」。
4. 后台下单的联想（`geo/amap.ts` `amapSuggestions`）用 shared `normalizeCityName` 去后缀，没有这个问题；官网这条路径漏了。

本地复现（`?mock=ok`，把联想桩成高德真实形状）：选香港 POI 后下车城市 = `"Select"`；选广州 POI 后 = `"Guangzhou"`。

### 附带影响

- 报价的跨境提示：`website-booking-quote.service.ts:89` 用 `['香港','澳门','Hong Kong','Macau'].includes(dest.city)` 判断 `hkmo`，传「香港特别行政区」时为 false，没匹配到跨境线路的单子会丢跨境提示。价格本身按坐标定区，不受影响。
- 落库的 `pickupCity / dropoffCity` 文本为「香港特别行政区」，与手选的「香港」不一致。
- 同样会命中：澳门（「澳门特别行政区」）。另外 40 个自治州 / 地区 / 盟的城市目录名带后缀（如「喀什地区」），后端若单独去后缀会反过来对不上，所以**两端比较都要归一**，不能只改一端。

### 修法

1. **前端（必做）**：`cityChoice` 改为两边都去掉 `特别行政区|自治州|地区|盟|市` 后缀再比较（与 shared `normalizeCityName` 同一组后缀）；`pickSuggestion` 写入 state 时存城市目录里的规范值（`cityChoice(item.city).value`），匹配不到时**保留用户原来选的城市**，不写入原始字符串。
2. **平台（必做）**：`clientAmapSuggestions` 返回的 `city` 改用 `normalizeCityName(item.cityname)`，与后台联想口径一致；`charges()` 的 `hkmo` 判断改为先 `normalizeCityName` 再比较。
3. 不改价格逻辑，不改城市目录数据文件。

### 验收

- `scripts/test-booking-interactions.py` 新增用例：桩联想返回 `city: '香港特别行政区'` 和 `'澳门特别行政区'`，选中后城市选择器显示 Hong Kong / 香港、Macau / 澳门，提交报价时 `dest.city === '香港'`。
- 同一用例覆盖带后缀城市（如联想返回 `'喀什地区'`，目录值也是「喀什地区」）仍能对上。
- 平台：`amap-client.spec.ts` 加香港 POI 用例，断言 `city === '香港'`；quote service 加 `dest.city = '香港特别行政区'` 时 `borderNote === true` 的用例。

---

## B. 地址联想「慢」（一个已确认根因 + 三个待测因素）

### 已确认：Chrome / Edge 中文输入法上屏后不发请求

`widget.js:935` 在 `e.isComposing` 时直接 return，也没有监听 `compositionend`。Chromium 的事件顺序是：最后一次 `input`（`isComposing=true`，值已是汉字）→ `compositionend`，之后**没有**新的 `input`。所以用户用拼音输入法打完「海港城」按空格上屏后，联想永远不发请求，要再敲一个字才出来。中文用户感受就是「很慢 / 没反应」。

本地证据（Playwright + CDP `Input.imeSetComposition` / `Input.insertText`）：

```
compositionstart
input(isComposing=true, value=haigang)
input(isComposing=true, value=海港城)
compositionend
```

上屏后等 1.2 秒，`suggest` 调用次数为 0。

**修法**：把 `input` 里的查询逻辑抽成函数，`compositionend` 时也调用一次（同样走 300ms 防抖和 AbortController）。`keydown` 里已有的 `isComposing / keyCode 229` 保护保持不变。

**验收**：测试里用 CDP 模拟一次输入法上屏，断言 1 秒内发出 1 次联想请求、关键字为上屏后的汉字。英文直接键入的行为不变。

### 待测（施工前先量，按数据决定是否改）

1. **高德接口选型**：官网用的是 `place/text`（关键字全文搜索），后台下单用的是 `assistant/inputtips`（专门做输入联想）。施工方在服务器上用同一 key 对 20 个常用词（见 C 节清单）各打两种接口，记录耗时和前 5 条结果质量。inputtips 明显更快、结果不差，就切 inputtips，城市字段沿用 `amapTipCity`。
2. **限流**：`public-client-rates.controller.ts:29` 每 IP 每分钟 30 次，前端 `.catch(function () {})` 吞掉 429，表现为「突然不出联想」。公司 / 酒店同一出口 IP 下容易撞。查生产 nginx / API 日志里这个路由的 429 比例，有就上调到 60 并让前端对 429 静默降级（不要连续重试）。
3. **端到端耗时**：用户在自己电脑浏览器 DevTools → Network 里看 `address-suggestions` 请求的 Waiting (TTFB)。超过 500ms 再查服务器到 `restapi.amap.com` 的网络。
4. 前端可加：同一关键字 + 城市的结果在页面内缓存（不持久化），删字回退时直接命中。

---

## C. 英文地址与香港地址（需要用户拍板，施工方先别动）

### 现状

- 高德 Web 服务的联想 / 搜索以中文数据为主。前端已有一条特例：英文「Guangzhou South Railway Station」改写成「广州南站」再查（`railwayStationQuery`），说明英文关键字本身查不准。
- 高德对香港有 POI 数据，但香港地址的英文写法（如「Harbour City, 3-27 Canton Road, Tsim Sha Tsui」）能否搜到，目前**没有实测数据**。
- 生产服务器在阿里云，Google Places 从服务器侧不可达，不考虑。

### 先测再决定（施工方执行，约半小时）

在服务器上用官网 key 对下面这组词分别打 `inputtips` 和 `place/text`，记录前 5 条里是否有正确地点：

- 香港：Harbour City / IFC Mall / Hong Kong Convention and Exhibition Centre / The Peninsula Hong Kong / Kai Tak Cruise Terminal / 海港城 / 尖沙咀广东道
- 内地：Canton Tower / Canton Fair Complex / Four Seasons Guangzhou / Shenzhen Bay Port / Futian Railway Station / Shanghai Pudong Airport / The Bund / 广州塔
- 澳门：Venetian Macao / Galaxy Macau

### 方案（推荐 1 + 3，2 看测试结果）

1. **香港接政府地址库**：香港政府的 Address Lookup Service（`https://www.als.gov.hk/lookup?q=`，data.gov.hk 开放数据接口，中英文都能返回；只查门牌地址，官方说明不查酒店、幼儿园这类非地址信息）和地政总署的 Location Search API（`https://geodata.gov.hk/gs/api/v1.0.0/locationSearch?q=`，可搜楼宇名、地名、设施名）。城市选「香港」时，平台把它们和高德结果合并返回。
   - 施工时先确认：是否需要申请 key、调用频率限制、返回的坐标字段与坐标系（ALS 的地理信息字段以官方数据字典为准；地政总署同系列接口的示例参数是 HK1980 网格坐标）。用 5 个已知地点与高德坐标比对，偏差大于 200m 要先转换再上线。
   - 地政总署 CSDI 文档的同系列接口页面提示旧域名 `mapapi.geodata.gov.hk` 将于 2027-03-15 停用、改用 `mapapi.hkmapservice.gov.hk`；接入前确认 locationSearch 的现行域名。
   - 官方要求不能短时间大量调用：平台侧加缓存与限流。
2. **内地英文**：如果实测高德对英文命中差，做一份「常用英文地标表」（服务城市的机场、高铁站、口岸、会展中心、常住酒店、CBD 写字楼，中英对照 + 高德坐标），前端本地即时匹配，命中后用中文名去高德取坐标。名单由运营从历史订单里出前 100 个地点，不靠 AI 生成。
3. **兜底文案**：英文界面联想无结果时提示「找不到地址？可粘贴酒店确认单上的中文地址，或直接人工询价」，并保留现有「Ask for a quote」入口。外国客人手里通常有酒店或会议主办方给的中文地址。

不建议：在联想链路里实时调 AI 翻译（每次多 1-2 秒，与问题 B 冲突）。

---

## 施工顺序与发布

1. A + B 已确认部分（城市归一、`compositionend`）先出一个 PR，改动小，用户可感知。平台侧 A 的两处改动单独一个平台 PR，按平台 `release-pr.sh` 发布。
2. B 的待测项和 C 的实测数据交回 Claude 验收，再由用户拍板 C 的方案。
3. 改了 `widget.js` 属于线上可见 bug：把 `index.html` / `booking.html` / `trip.html` 里的 `widget.js?v=20261203integrated` 换成新版本号，让老用户立刻拿到新文件。
4. 跑 `python3 scripts/test-booking-interactions.py` 全绿再交付。
