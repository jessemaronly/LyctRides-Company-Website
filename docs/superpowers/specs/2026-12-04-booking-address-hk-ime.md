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
3. **快**：停止输入后，第一批联想结果 p90 ≤ 600ms（在用户电脑浏览器实测）；香港英文补充可以晚到，但必须在 3 秒内或从缓存返回；中文输入法上屏后同样触发联想。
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

### C1. 测试先行（已完成，结论见下）

在服务器上对 §D 的 30 个词跑下面几个来源，记录前 5 条是否命中、耗时、返回的英文名：

| 来源 | 范围 | 备注 |
|---|---|---|
| 高德 `inputtips` / `place/text` | 全部 | 现有 key |
| 香港 Address Lookup Service `https://www.als.gov.hk/lookup?q=` | 香港 | data.gov.hk 开放接口；中英文；只查门牌地址，不查酒店名 |
| 地政总署 Location Search `https://geodata.gov.hk/gs/api/v1.0.0/locationSearch?q=` | 香港 | 可搜楼宇、地名、设施；同系列接口提示旧域名 2027-03-15 停用，确认现行域名 |
| Apple Maps Server API `searchAutocomplete`（`lang=en-US`） | 内地 + 香港 | 候选项。论坛有报告：从内地网络访问走高德数据源；内地注册的开发者账号曾被拒绝生产鉴权；坐标系未见官方说明。三点都要实测，否则不用 |

同时核对坐标系：每个来源拿 5 个已知地点，与高德坐标比对，偏差超过 200m 要先转换。报价按高德坐标定区，坐标错了价格就错。

### C1 结论（2026-12-04 实测，Claude 定案）

实测报告见 PR #33 评论（生产服务器出口，30 词 × 4 个来源）。前 5 条命中数：

| 来源 | 香港 | 内地 | 澳门 | 服务器单次 p90 |
|---|---|---|---|---|
| 高德 place/text | 5/10 | 4/16 | 2/4 | 302 ms |
| 高德 inputtips | 9/10 | 14/16 | 2/4 | 281 ms |
| 地政总署 Location Search | 10/10 | — | — | 12694 ms（10 次里只有 2 次在 800ms 内） |
| ALS | 7/10 | — | — | 4789 ms |

结论：
- 高德 inputtips 是唯一又快又准的来源，作主力；只有中文名。
- 地政总署最准、英文最好，但太慢，不能放在用户等待的路径上。
- 政府两个来源的坐标转成高德坐标（WGS84 → GCJ-02）后，与高德同名地点相距 4–224m（转换前约 600m），可以用。
- 内地 87.5%，没达到 90%；漏掉的「深圳会展中心」「港珠澳大桥珠海口岸」正是外国客常用地点，所以必须做英文地标表。
- Apple Maps 没有认证配置，未实测，本轮不用。

### C2. 联想数据源（定案）

一次联想拆成两路，第一路决定速度，第二路只补英文：

1. **快路（同一个接口，验收 p90 ≤ 600ms）**：英文地标表（前端本地）+ 高德 inputtips。
   - inputtips 带城市参数后仍会返回外地结果，澳门码头甚至只返回香港，所以服务端要按 `district` / `adcode` 再过滤一次，口径同后台 `amapSuggestions`。
   - inputtips 过滤后不到 3 条时，补查 place/text（澳门两者互补：place/text 命中外港码头，inputtips 命中银河）。不要每次都两路同时查，避免配额翻倍。
2. **香港英文补充（单独接口，前端并行发，晚到就合并）**：城市为香港时并行查地政总署；关键字带门牌号（含数字）时再加查 ALS。
   - 服务端超时 3 秒，结果按「规范化关键字」缓存 7 天。冷查询的结果写进缓存，同样的词下次就快了。
   - 前端拿到后合并进列表：与高德结果同名、或距离在 150m 内的，视为同一地点，把英文名补成主行；不同的追加在后面。合并时不打乱用户正在用键盘高亮的那一项。
   - 坐标在服务端本地转换（WGS84 → GCJ-02 标准算法，地政总署先从 EPSG:2326 转 WGS84），不调高德坐标转换接口。
   - 使用地政总署现行域名 `www.map.gov.hk`（施工方核实）。换域名后冷热各测 10 次：热查询 p90 ≤ 600ms 时，可以把地政总署提进快路，交 Claude 再验收。
3. **英文地标表**（必做，见 C3）。地标表命中时排第一，不等网络。

### C3. 英文地标表（必做）

- 运营从历史订单导出服务城市最常去的前 200 个地点（机场航站楼、高铁站、口岸、会展中心、外国客常住酒店、CBD 写字楼、热门景点），整理成中英对照、带高德坐标的表，由人核对后放进 `data/` 新文件。不能由 AI 直接生成坐标或英文名后上线。
- 必须包含 C1 里没搜到的地点：深圳会展中心（福田馆）、港珠澳大桥珠海口岸、澳门威尼斯人，以及全部陆路和水路口岸。
- 每条带英文别名（如 `Canton Fair`、`Pazhou Complex`），匹配时忽略大小写和标点。
- 跨境口岸的英文过关说明由运营同时提供（见 E7）。

### C4. 英文界面的结果展示

- 有英文名（地标表、政府库或英文来源）时，主行显示英文名，副行显示「区, 城市」英文。
- 只有中文名时，主行显示中文名，副行显示英文的「区, 城市」（例：`Tianhe District, Guangzhou`），区名用词典或拼音生成。不能只显示中文。
- 选中后在输入框下方显示英文名和中文全称，并标注「Chinese address (for your driver)」。确认页和行程页同样展示，方便旅客出示给司机。
- 搜不到时的提示：`Can't find it? Paste the Chinese address from your hotel booking, or ask our concierge on WhatsApp.`

不在联想链路里实时调 AI 翻译（每次多 1–2 秒）。

## E. 表单与流程（P1）

1. **电话**：国家区号默认按浏览器地区（`navigator.language` 的地区段，en-US → +1，en-GB → +44，没有地区段时按界面语言）。占位示例跟随所选国家，不再固定写 `138 0013 8000`。
2. **邮箱**：英文界面改为必填，说明用途：`We'll send your trip details here`。外国旅客通常没有微信，国际短信也不稳定。（提交后自动发确认邮件，见 §F1。）
3. **时间与日期**：英文界面用 12 小时制（`6:45 PM`）。选车页现在显示 `2026-12-04 18:45 (GMT+8)`，与首页的 `Dec 4, 2026` 不一致，统一成 `Fri, Dec 4, 2026 · 6:45 PM (China time, GMT+8)`。香港行程写 `Hong Kong time`。
4. **姓名**：`O'Brien`、`Anne-Marie`、`José García`、`Nguyễn Văn An` 都能提交；英文界面占位改为 `Full name (as on passport)`。
5. **接机**：英文接机单单独提供「Name on sign」字段（目前只能写在 Notes 里），航班号字段说明 `We track your flight and wait if it's delayed`。是否属实以运营现有规则为准，不确定就不写这句。
6. **币种**：人民币报价旁显示约合美元，格式如 `≈ US$67`，香港行程加港币。汇率按固定频率更新，只做显示，提交和结算仍以人民币为准，并注明 `Charged in CNY`。
7. **跨境（香港 ↔ 内地）**：报价时显示英文说明，至少包括：需要的证件（护照 + 适用的签证或免签政策，具体以官方为准）、走哪个口岸、预计过关时间、需下车过关还是随车过关。内容由运营提供并核对，不由 AI 编写。
8. **无障碍**：防机器人的隐藏字段 `Leave blank` 现在能被读屏读到，要对读屏和键盘都隐藏（`aria-hidden` + `tabindex=-1`）。

## F. 确认邮件与付款（用户 2026-12-04 拍板）

用户原话：「只要客户留了邮箱，确认邮件应该第一时间就发出去，说已经收到预约需求了。客服确认价格、生成订单以后，再人工发『订单已安排』邮件，后面走正常流程。邮件格式用公司的格式。付款放到线下，通过邮件给他发 payment link，不要在线上付款。」

### F1. 自动发「已收到预约需求」邮件（平台施工）

这是 2026-06-17「对客通知全手动」的**新增例外**（原有的「客户自取消 fee=0 自动确认」不变），口径已写入平台 `docs/dev-log/decisions.md`。官网预约只有这一封自动发；官网散客没有客户档案，不受 `customer_notify_policy` 管控；「订单已安排」及之后的所有对客邮件仍由人工发送。

- **触发**：官网预约提交成功并新建请求时（`website-booking-submit.service.ts`）。同一 `clientRequestId` 重放不再发。表单留了邮箱才发。
- **收件人**：填表人（给自己订 = 乘客邮箱；为他人订 = 预订人邮箱）。不抄送乘客。
- **语言**：跟随提交时的 `lang`（en / cn），不混排。
- **格式**：用公司现行邮件框架 `apps/api/src/modules/notifications/email-html-frame.ts` 的 `renderEmailFrame`（v4 版式，见平台 `docs/plans/email-frame-v4-layout-spec.md`、`email-v4-outlook-addendum.md`），发信域名和 Reply-To 与现有订单邮件一致。
- **内容**：
  - 标题：`We've received your booking request · WEB…`／「已收到您的用车预约 · WEB…」。
  - 行程：服务类型、日期时间（标注 China time / Hong Kong time, GMT+8）、上下车地点（英文名 + 中文地址）、车型、人数行李、航班号。
  - 价格只写估价并标明不是最终价：`Estimated ¥480 · final price confirmed by our concierge`；人工报价单写 `Price to be confirmed`。
  - 接下来：①客服确认价格和安排后，会另发一封「订单已安排」邮件；②现在无需付款，确认后通过邮件发送付款链接；③出发前会告知司机信息。
  - 私密行程链接（现有 viewToken 链接），以及 WhatsApp、电话、邮箱三个联系方式。
  - 不写供应商、内部备注；不写营销内容。
- **可靠性**：提交成功后异步发送，发信失败不影响预约成功。发送结果（成功 / 失败 / 原因）记到这条预约请求上，客服在后台预约详情能看到，失败的可人工补发。
- **防滥用**：只发格式合法的邮箱；同一收件邮箱 24 小时内最多 3 封；沿用现有表单令牌、蜜罐字段和 IP 限流。
- **测试**：中英文两种语言 × 有价 / 人工报价，渲染快照；没填邮箱不发；重放不重复发；发信抛错时提交仍返回成功并记录失败；同一邮箱第 4 封被拦。

### F2. 付款放线下，用邮件发付款链接（官网文案 + 运营流程）

- 官网选车页和确认页把 `no online payment` 改为：`No payment now. Once our concierge confirms your price, we'll email you a secure payment link.`／「现在无需付款。客服确认价格后，会通过邮件发送付款链接。」
- 付款链接沿用平台现有能力（订单详情「收款&发票」生成，员工手动发送），不新增官网支付页。
- **已知缺口，需用户另行决定，施工方不要动**：现有付款链接只支持微信支付和支付宝（2026-10-27 拍板「Stripe 不做」）。美国旅客多数没有这两个 App，即使拿到链接也可能付不了。可选做法：在付款邮件里教旅客装支付宝并绑定外卡，或者为海外客户另接一个支持外卡的渠道。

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
2. C1 实测已完成，数据源已定案（见 C1 结论、C2）。地标表数据等运营提供，代码可先按空表施工。
3. **PR 2（P1）**：C2–C4 + E。
4. **PR 3（平台）**：§F1 确认邮件；官网 §F2 文案并入 PR 2。
5. 每次改 `widget.js` 或 `booking-page.js`，都要把 `index.html` / `booking.html` / `trip.html` 里对应的 `?v=` 换成新版本号。
6. `python3 scripts/test-booking-interactions.py` 全绿，§D 两端截图齐全，才交 Claude 验收。

---

## Claude 验收（2026-12-04）

**结论：通过，可以按下面的顺序发布。** 施工 PR：官网 #34、#35；平台 jessemaronly/lyctrides-platform#1744–#1748。Claude 抽查的两个高风险点：
- **确认邮件（#1746）**：异步发送，失败不影响预约；同一收件邮箱 24 小时最多 3 封（按收件人加锁计数）；卡在发送中超过 5 分钟的会被清理；客服补发要带上一次失败的记录号，避免重复发送；日志不记录邮箱和行程链接。符合 §F1。
- **地址数据源（#1747）**：官网走高德 inputtips，不足 3 条补查 place/text，其他调用方保持原样；香港补充是单独接口，使用 `www.map.gov.hk`，带数字才查 ALS，坐标在本地换算，缓存 7 天，超时 3 秒。符合 §C2。

Codex 实测：两端 12 条路线全部查到地点并拿到报价；首批结果 p90 449ms（桌面冷缓存）；香港 10/10、内地 14/16、澳门 3/4。内地和澳门差的 3 个地点要等地标表数据。

**发布顺序**（平台在前，官网新页面要用平台的新字段和接口）：
1. 平台 #1743（决策记录）→ #1744 → #1745 → #1746 → #1747 → #1748。#1746 带数据库迁移，按平台规则必须由用户放行后才能部署。
2. 官网 #34 → #35，部署后把 `?v=` 版本号一并更新。
3. 上线后用公司内部邮箱各提交一单中文和英文预约，在 Gmail 和 Outlook 里看确认邮件的显示，并在后台确认发送状态。（2026-12-04 发布时按用户指示跳过；当天用户亲自提交预约并收到确认邮件，视为通过。）

## 运营资料交接（地标表与口岸说明）

运营只需填中英文，**不需要填坐标**：Codex 用高德按中文名查坐标，再交运营逐条核对。

地标表（约 200 行）：

| 城市 | 中文名（高德上的名字） | 英文名 | 英文别名（用 / 分隔） | 类别 |
|---|---|---|---|---|
| 深圳 | 深圳会展中心 | Shenzhen Convention and Exhibition Center (Futian) | SZCEC / Futian Convention Center | 会展 |

类别取值：机场、火车站、口岸、码头、会展、酒店、写字楼、景点。

过关说明（每条香港 ↔ 内地跨境一口价线路一行，中英文各一份）：走哪个口岸、需要的证件、预计过关时间、查验方式（下车步行过关 / 随车过关）。Codex 先从后台跨境线路导出线路清单（起止区域）给运营填，再按线路 ID 写进 `data/booking-places.json` 的 `borderCrossings`；同一线路的各车型共用一条说明。没填的线路，报价页显示「向客服咨询过关安排」。证件规定以官方为准，由运营核对后提供，不由 AI 编写。

交接方式：运营填一张共享表格，导出 CSV 交给 Codex 转成 `data/` 下的数据文件，提交 PR 后由 Claude 抽查验收。
