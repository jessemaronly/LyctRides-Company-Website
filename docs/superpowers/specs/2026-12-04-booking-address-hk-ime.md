# 施工单：官网预订对外国旅客无障碍（地址联想 / 香港 / 英文 / 表单）

- 日期：2026-12-04
- 分工：Claude 规划与验收；Codex 施工（aty 备选）；施工方不审自己的代码
- 涉及仓库：本仓库 + `lyctrides-platform`（`apps/api/src/modules/geo/`、`apps/api/src/modules/public/`）

## 0. 目标（用户 2026-12-04 拍板）

> 一个说英文、来中国或香港旅行的美国人，用我们官网从首页到预订完成，查地址、选车、填信息、拿到确认，全程无障碍，跟他平时用任何预订平台没有差别。

用户同时拍板：按 Claude 方案执行（先实测，香港接政府地址库，英文搜不到时引导粘贴中文地址，内地英文地标表视实测结果决定），代码全部由 Codex 施工。

### 验收标准（全部可测）

1. **英文找得到**：§D 的 30 个英文测试词，前 5 条结果里有正确地点的比例 ≥ 90%（香港、内地分别统计）。
2. **英文看得懂**：英文界面里，联想结果、选车页、确认页不出现只有中文的文字。唯一例外是专门给司机看的中文地址，并且要用英文标明用途。
3. **快**：停止输入后，联想结果 p90 ≤ 600ms（在用户电脑浏览器实测）；中文输入法上屏后同样触发联想。
4. **有价格**：§D 的 6 条旅客路线在英文下都能拿到在线报价，不落入人工报价。确实超出服务范围的除外。
5. **符合美国人习惯**：电话默认按浏览器地区（en-US → +1），12 小时制时间，日期格式统一，可以填西方姓名。
6. Codex 用英文、`en-US`、桌面 Chromium 和手机 WebKit 两端跑完 §D 全部路线，每一步截图交回 Claude 验收。

---

## A. 香港 / 澳门选地址后城市丢失（P0，已定位）

**根因**：平台官网联想接口直接返回高德原始 `cityname`（`amap-client.ts:99`）。香港 POI 的城市名是「香港特别行政区」，截图里地址前缀就是它。前端 `pickSuggestion`（`widget.js:756`）用这个值覆盖城市，而 `cityChoice`（`widget.js:291`）只容忍「市」后缀，城市目录里写的是「香港」，所以对不上，选择器显示「Select」。内地的「广州市」能对上，所以只有港澳出问题。后台联想用 shared `normalizeCityName` 去了后缀，没有这个问题。

**附带影响**：`website-booking-quote.service.ts:89` 的 `hkmo` 判断用精确匹配，没匹配到跨境线路的单子会丢跨境提示。落库的城市名也与手选值不一致。价格按坐标定区，不受影响。

**修法**：
1. 前端：`cityChoice` 两边都去掉 `特别行政区|自治州|地区|盟|市` 后缀再比较。城市目录里有 40 个带「地区 / 自治州 / 盟」的名字，所以只改一端会反过来对不上。`pickSuggestion` 写入城市目录里的规范值；匹配不到时保留用户原来选的城市。
2. 平台：`clientAmapSuggestions` 返回 `normalizeCityName(cityname)`；`hkmo` 判断先归一再比较。

**测试**：`scripts/test-booking-interactions.py` 里桩联想返回「香港特别行政区」「澳门特别行政区」「喀什地区」，选中后城市显示正确，报价请求里 `dest.city` 为目录规范值。平台 `amap-client.spec.ts` 和 quote service 各加一个对应用例。

## B. 联想慢（P0）

**已确认根因**：`widget.js:935` 在 `isComposing` 时直接返回，也没有监听 `compositionend`。Chromium 的事件顺序是：最后一次 `input`（`isComposing=true`，值已是汉字）→ `compositionend`，之后不再有 `input`。所以拼音上屏后联想不发请求。本地用 CDP 模拟复现：上屏后 1.2 秒内请求数为 0。

**修法**：把查询逻辑抽成函数，`compositionend` 时也走一遍（同样的 300ms 防抖和 AbortController）。测试用 CDP `Input.imeSetComposition` + `Input.insertText` 模拟，断言上屏后发出 1 次请求。

**先量再改**：
1. 官网用高德 `place/text`，后台用 `assistant/inputtips`。用 §D 的词表对比两个接口的耗时和结果质量；inputtips 不差就切过去，城市字段沿用 `amapTipCity`。
2. 每 IP 每分钟 30 次的限流（`public-client-rates.controller.ts:29`），被拦后前端吞掉 429，表现为不出联想。酒店、公司共用出口 IP 时容易撞。查生产日志里这个路由的 429；有就调到 60，前端遇到 429 时提示「Too many searches, please wait a moment」，不要静默。
3. 页面内缓存同一「关键字 + 城市」的结果，删字回退时直接命中。

## C. 地址：英文与香港（P1，本单核心）

### C1. 测试先行（施工第一步，结果交 Claude 验收后再写 C2–C4）

在服务器上对 §D 的 30 个词跑下面几个来源，记录前 5 条是否命中、耗时、返回的英文名：

| 来源 | 范围 | 备注 |
|---|---|---|
| 高德 `inputtips` / `place/text` | 全部 | 现有 key |
| 香港 Address Lookup Service `https://www.als.gov.hk/lookup?q=` | 香港 | data.gov.hk 开放接口；中英文；只查门牌地址，不查酒店名 |
| 地政总署 Location Search `https://geodata.gov.hk/gs/api/v1.0.0/locationSearch?q=` | 香港 | 可搜楼宇、地名、设施；同系列接口提示旧域名 2027-03-15 停用，确认现行域名 |
| Apple Maps Server API `searchAutocomplete`（`lang=en-US`） | 内地 + 香港 | 候选项。论坛有报告：从内地网络访问走高德数据源；内地注册的开发者账号曾被拒绝生产鉴权；坐标系未见官方说明。三点都要实测，否则不用 |

同时核对坐标系：每个来源拿 5 个已知地点，与高德坐标比对，偏差超过 200m 要先转换。报价按高德坐标定区，坐标错了价格就错。

### C2. 香港：政府地址库 + 高德合并

城市为香港时，平台并行查政府地址库和高德，去重合并后返回。政府库结果用英文名做主行。有一路超时（800ms）就只返回另一路，不等。加服务端缓存，遵守官方「不得短时间大量调用」的要求。

### C3. 内地英文：英文地标表（实测命中率不达标时必做）

- 运营从历史订单导出服务城市最常去的前 200 个地点（机场航站楼、高铁站、口岸、会展中心、外国客常住酒店、CBD 写字楼、热门景点），整理成中英对照、带高德坐标的表，由人核对后放进 `data/` 新文件。不能由 AI 直接生成坐标或英文名后上线。
- 前端在英文界面本地即时匹配，不等网络。地标表结果排在高德结果前面。
- 表里没有的地方，再查高德或 C1 选出的英文来源。

### C4. 英文界面的结果展示

- 有英文名（地标表、政府库或英文来源）时，主行显示英文名，副行显示「区, 城市」英文。
- 只有中文名时，主行显示中文名，副行显示英文的「区, 城市」（例：`Tianhe District, Guangzhou`），区名用词典或拼音生成。不能只显示中文。
- 选中后在输入框下方显示英文名和中文全称，并标注「Chinese address (for your driver)」。确认页和行程页同样展示，方便旅客出示给司机。
- 搜不到时的提示：`Can't find it? Paste the Chinese address from your hotel booking, or ask our concierge on WhatsApp.`

不在联想链路里实时调 AI 翻译（每次多 1–2 秒）。

## E. 表单与流程（P1）

1. **电话**：国家区号默认按浏览器地区（`navigator.language` 的地区段，en-US → +1，en-GB → +44，没有地区段时按界面语言）。占位示例跟随所选国家，不再固定写 `138 0013 8000`。
2. **邮箱**：英文界面改为必填，说明用途：`We'll send your trip details here`。外国旅客通常没有微信，国际短信也不稳定。（是否自动发确认邮件见 §F1。）
3. **时间与日期**：英文界面用 12 小时制（`6:45 PM`）。选车页现在显示 `2026-12-04 18:45 (GMT+8)`，与首页的 `Dec 4, 2026` 不一致，统一成 `Fri, Dec 4, 2026 · 6:45 PM (China time, GMT+8)`。香港行程写 `Hong Kong time`。
4. **姓名**：`O'Brien`、`Anne-Marie`、`José García`、`Nguyễn Văn An` 都能提交；英文界面占位改为 `Full name (as on passport)`。
5. **接机**：英文接机单单独提供「Name on sign」字段（目前只能写在 Notes 里），航班号字段说明 `We track your flight and wait if it's delayed`。是否属实以运营现有规则为准，不确定就不写这句。
6. **币种**：人民币报价旁显示约合美元，格式如 `≈ US$67`，香港行程加港币。汇率按固定频率更新，只做显示，提交和结算仍以人民币为准，并注明 `Charged in CNY`。
7. **跨境（香港 ↔ 内地）**：报价时显示英文说明，至少包括：需要的证件（护照 + 适用的签证或免签政策，具体以官方为准）、走哪个口岸、预计过关时间、需下车过关还是随车过关。内容由运营提供并核对，不由 AI 编写。
8. **无障碍**：防机器人的隐藏字段 `Leave blank` 现在能被读屏读到，要对读屏和键盘都隐藏（`aria-hidden` + `tabindex=-1`）。

## F. 需要用户拍板（施工方不要动）

1. **确认邮件**：国外平台都会在提交后立即发英文确认邮件。平台现行规定是对客通知一律人工发送（2026-06-17 定，2026-09-25 重申）。是否给官网预约开例外，自动发一封「已收到预约请求」邮件（不含价格承诺），由用户决定。
2. **在线支付**：现在显示 `no online payment`，价格由客服确认。美国旅客默认刷卡付款、价格即时确认。是否接国际卡支付，或先承诺回复时限（例如 `We'll confirm within 30 minutes`），由用户决定。

## D. 测试词表与旅客路线

**香港（10）**：Harbour City / IFC Mall / Hong Kong Convention and Exhibition Centre / The Peninsula Hong Kong / Kai Tak Cruise Terminal / Rosewood Hong Kong / Hong Kong West Kowloon Station / Pacific Place / 1 Austin Road West / 3 Canton Road Tsim Sha Tsui

**内地（16）**：Canton Tower / Canton Fair Complex / Four Seasons Guangzhou / Guangzhou South Railway Station / Shenzhen Bay Port / Futian Railway Station / Ping An Finance Center / Shenzhen Convention and Exhibition Center / Shanghai Pudong Airport Terminal 2 / The Bund / Shanghai Hongqiao Railway Station / Peninsula Shanghai / Beijing Capital Airport Terminal 3 / China World Trade Center / Hengqin Port / Zhuhai Hong Kong-Macao Bridge Port

**澳门（4）**：Venetian Macao / Galaxy Macau / Macau Ferry Terminal / Macau International Airport

**旅客路线（6，英文 + en-US 端到端）**：
1. HKG 接机 → The Peninsula Hong Kong
2. Tsim Sha Tsui 酒店 → Canton Fair Complex（跨境）
3. Shanghai Pudong T2 接机 → The Bund 酒店
4. Futian Railway Station → Ping An Finance Center
5. Four Seasons Guangzhou → 白云机场送机
6. 搜不到的英文地址 → 粘贴中文地址 / WhatsApp 人工询价

---

## 施工顺序与发布

1. **PR 1（P0）**：A + B 已确认部分。本仓库和平台各一个 PR；平台按 `release-pr.sh` 发布。
2. **C1 实测报告**交 Claude，由 Claude 定 C2–C4 用哪些来源。
3. **PR 2（P1）**：C2–C4 + E。
4. §F 等用户拍板后另开单。
5. 每次改 `widget.js` 或 `booking-page.js`，都要把 `index.html` / `booking.html` / `trip.html` 里对应的 `?v=` 换成新版本号。
6. `python3 scripts/test-booking-interactions.py` 全绿，§D 两端截图齐全，才交 Claude 验收。
