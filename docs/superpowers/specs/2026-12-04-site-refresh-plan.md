# 官网全站整改方案 · 讨论稿 v1

- 起草：Claude ｜ 讨论：Antigravity（aty）｜ 拍板：用户
- 状态：**讨论稿**（v1.3：已写入用户 2026-12-04 对 AI 爬虫、数字、实拍照片和起价的答复）。请 Antigravity 按第十三节回应，Claude 汇总后出 v2 给用户拍板，再拆施工单。
- 数据基线：PR #40 分支 `codex/google-seo` 的 `4de5f0d` / `e15b721`（2026-12-04）。
- 不改的东西：`DESIGN-TOKENS.md` 仍是颜色、字体、按钮、图片和动效的唯一来源；预订流程（首页预订框、`/book.html`、提交和成功页）刚上线，本方案只改它的入口，不改流程本身。

## 一、一句话

官网现在是一个「讲我们是谁」的长文站。要改成**看一眼就知道能订什么、怎么订，价格在预订页一查就有**的预订站，面向来华和在华的外国商务客及企业。

## 二、用户要求（2026-12-04）

1. 对外不要让客户觉得我们是平台或中间商。事实上现在是，但以后不一定是，写得模糊一些。法律文本不写「我们不做什么」（W2.6 已派单）。
2. 预订页上线了，其他页面要配合。例如客户看机场接送页时，想订就直接去预订页。
3. 其他页面字太多，客户没心思读。尽量用图形和示例表达，一眼能抓住重点。
4. 设计尽量参考 Anthropic 的风格，减少文字。
5. 针对 Google SEO 和 GEO（生成式引擎优化，让 ChatGPT、Perplexity、Gemini、Google AI 摘要能找到并引用我们）做优化。
6. 主要客群：来中国的海外人士，以及在中国的企业。
7. 中文页面 AI 味太重，由 Antigravity 整体润色中文措辞。

## 三、目标客群

| 客群 | 典型场景 | 他们关心什么 | 主要语言 |
|---|---|---|---|
| A. 来华出差的外籍人士 | 第一次来广州、深圳，参加广交会，拜访工厂，从香港过境 | 落地后有人接；司机能用英语沟通；不用自己研究国内的出行和支付；价格提前知道；港深广跨境不换车 | 英文 |
| B. 在华外企的行政、差旅、助理 | 给老板和来访客人订车，安排会议和活动用车 | 可靠准时；能开发票、对公月结；英文沟通；出问题有人负责 | 英文、中文 |
| C. 国内企业行政 | 接待外宾、参展、商务活动 | 车型档次、价格、开票、能不能临时加车 | 中文 |

**衡量指标**

- 预约提交数，以及服务页到预订页的点击率（已有 `lyct-events.js` 事件，只在访客同意广告统计后上报）。
- Search Console：9 月 3 日至 12 月 2 日共 1,690 次曝光、22 次点击，平均排名 39.4（PR #40 实测）。以此为起点。
- AI 搜索：每月用固定的 10 个英文问题问 ChatGPT、Perplexity、Gemini 和 Google，记录是否提到 Lyctrides。问题清单见第七节。

## 四、现状诊断

按 PR #40 分支统计页面主体（不含导航和页脚）：

| 页面 | 英文词数 | 中文字数 | 站内「平台/中间商」说法（英/中） |
|---|---:|---:|---:|
| `services.html` 服务总览 | 570 | 1,052 | 10 / 9 |
| `lyctai.html` | 706 | 1,315 | 5 / 5 |
| `enterprise.html` 企业用车 | 629 | 1,223 | 4 / 1 |
| `services/hourly.html` 按时按日包车 | 538 | 951 | 1 / 2 |
| `services/airport-rail.html` 机场高铁礼宾 | 487 | 896 | 6 / 1 |
| `services/airport.html` 机场接送 | 427 | 788 | 0 / 1 |
| `services/privatejet.html` 公务机 | 415 | 758 | 2 / 3 |
| `services/events.html` 会议活动 | 383 | 697 | 6 / 9 |
| `services/citytocity.html` 跨城与跨境 | 378 | 661 | 1 / 1 |
| `services/longterm.html` 长期包车 | 314 | 596 | 3 / 2 |
| `services/cityrides.html` 市内用车 | 273 | 518 | 0 / 1 |
| `vehicles.html` 车型 | 344 | 701 | 0 / 0 |
| `coverage.html` 覆盖城市 | 342 | 655 | 2 / 2 |

「平台/中间商」说法按这些词统计：platform、coordinate、partner supplier、intermediary、one-stop、LyctAI-driven；平台、统筹、协调、合作供应商、居间、一站式、调度。

### 1. 字太多

服务子页正文 270–570 个英文词。`DESIGN-TOKENS.md` 第 2 节要求「一屏一件事，每个区块一个标题、一句话、一个动作」，现在的页面达不到。

### 2. 预订入口没接好

- 8 个服务子页的预订按钮都指向 `/book.html`。只有市内用车和时租页各有一处带了预选类型（`?service=city`、`?service=hourly`），而 `book.html` 也只认这两个参数。机场接送、跨城都没有预选。
- 长期包车、会议活动、公务机不能在线即时预订，按钮却也指向预订页。客户进去发现订不了，会流失。
- **机场高铁礼宾页**（`services/airport-rail.html`）只有导航里的预订链接。注意平台决定 2026-06-11：环亚、Plaza 机场礼宾**禁止任何线上售卖**，违约金 1–5 万元。这一页只能做「咨询」，不能做「在线预订」。

### 3. 读起来像平台或中介

中文正文有 37 句带「平台、统筹、协调、供应商、调度」。典型句子：

- 「LyctAI 驱动的一站式企业出行解决方案——以下能力由 LyctAI 平台统筹、专业团队执行。」
- 「每一段行程背后的智能中枢——需求接收、供应商协同与对账。」
- 英文：「fulfilled by licensed partner suppliers」「assigned through our partner suppliers」。

### 4. 中文 AI 味重

全站中文正文：破折号「——」38 处，「始终如…」19 处，「专属」15 处，「全程」14 处，「为您」9 处，另有「每一次/每一段」「打造」「温度」「从容」「礼遇」「臻」「尊享」「无缝」「一站式」等。句式多是对仗口号和「不仅……更……」。

### 5. 页面上的数字

「同步调度 100+ 辆车」「10K+ 企业客户」「300+ 城市」等数字，**用户 2026-12-04 确认都有来源，保留，不删**。改写文案时数字原样保留，不得自行调高或换算。

### 6. SEO

- 结构化数据只有 `WebPage`、`BreadcrumbList`、`Organization`。服务页没有 `Service`，也没有 `FAQPage`；全站只有联系页有 FAQ。
- 没有按机场或城市做的落地页。外国客人最常搜的是「Guangzhou airport transfer」「Hong Kong to Guangzhou car」这类「地点 + 服务」组合。

### 7. GEO（最大的问题）

- `robots.txt` **屏蔽了 GPTBot、ClaudeBot、anthropic-ai、PerplexityBot、Google-Extended、CCBot**。结果是 Perplexity 抓不到官网，Gemini 不能用官网内容回答问题，ChatGPT 和 Claude 也很难引用我们。GEO 要从这里开始。
- 没有 `llms.txt`。
- 没有看到 Bing 站长平台和 IndexNow 的配置（待用户确认）。ChatGPT 的联网搜索很大程度依赖 Bing 的索引。

## 五、定位和口径

**方向：Lyctrides 就是提供用车服务的那家公司。**参考 Blacklane 和高端酒店车队的说法：客户订的是「Lyctrides 的车和司机」，而不是「一个帮你找车的平台」。

| 要写 | 不写 |
|---|---|
| 我们提供什么：车型、司机（管家）标准、英语沟通、提前到达、举牌接机、航班跟踪 | 平台、撮合、居间、中介、供应商、合作供应商、统筹、协调、一站式解决方案、智能中枢、platform、marketplace、partner suppliers、network of operators、coordinate |
| 怎么订：三步流程、多久确认、怎么付款、能开发票 | 「我们不做什么」 |
| 价格怎么查：在预订页填好路线就能看到价格；用户确认有来源的业务数字（原样保留） | 新编的数字；「我们拥有 N 辆车」这类所有权说法 |
| 在哪里：城市、机场、跨境口岸 | 自有车队规模、持有某某许可；营销红线词（网约车、打车、即时叫车、司机入驻、招募司机、快车、顺风车、拼车）继续不出现 |

**分寸**：可以写「Your chauffeur」「我们的司机会在到达口举牌等您」。不写「我们拥有 N 辆车」这类可被核对的所有权说法。司机和车辆来源只在法律文本里出现一次：「由我们或我们的合作伙伴提供」。

**LyctAI 怎么处理**：不再作为「平台」卖点。保留的话，降级成「我们怎么保证准时」里的一项幕后能力（航班跟踪、提前派车、行程提醒）。`lyctai.html` 去留请用户拍板（第十一节）。

## 六、预订入口

### 1. 每个服务页去哪里

| 页面 | 主按钮 | 去向 |
|---|---|---|
| 机场接送 `services/airport.html` | 预订接送机 | 首屏直接嵌入预订框，默认接送机；或 `/book.html?service=airport` |
| 市内用车 `services/cityrides.html` | 预订用车 | 预订框默认 `CITY_TRIP`；或 `/book.html?service=city` |
| 按时按日包车 `services/hourly.html` | 预订包车 | 预订框默认 `HALF_DAY_CHARTER`；或 `/book.html?service=hourly` |
| 跨城与跨境 `services/citytocity.html` | 预订跨城用车 | 预订框默认 `INTERCITY_TRIP`；新增 `?service=intercity` |
| 机场高铁礼宾 `services/airport-rail.html` | 咨询礼宾服务 | 联系页表单，主题预选「机场礼宾」。**不能**指向预订页（见第四节第 2 点） |
| 长期包车 `services/longterm.html` | 获取报价 | 联系页表单，主题预选「长期包车」 |
| 会议活动 `services/events.html` | 活动用车询价 | 联系页表单，主题预选「活动」 |
| 公务机 `services/privatejet.html` | 咨询 | 联系页表单，主题预选「公务机」 |
| 企业用车 `enterprise.html` | 企业开户咨询 / 已有账户登录 | 联系页表单 / 平台登录 |
| 车型 `vehicles.html` | 每张车型卡「预订这款车」 | `/book.html`（以后预订页支持预选车型时再加参数） |

### 2. 能在线订的服务页，首屏直接放预订框

参考 Blacklane 的服务页：首屏就是预订框，并按页面预选好类型。`assets/booking/widget.js` 已经支持 `mount(el, { initial: { orderType } })`，`book.html` 就是这么用的，服务页可以照用。需要 Antigravity 评估首屏加载预订脚本对性能的影响（第十二节第 3 问）。

### 3. 手机上

服务页滚过首屏后，底部固定一条「预订」按钮，点了回到预订框或去预订页。

## 七、页面设计：少字多图

### 1. 「Anthropic 风格」怎么理解

不照搬 Anthropic 的品牌、插画和配色，学它的版式原则。这些原则和我们的 `DESIGN-TOKENS.md` 本来就合得上：

- 大留白，一屏只讲一个观点。
- 衬线大标题配安静的无衬线正文：我们的标题字体 Cormorant Garamond、正文字体 Albert Sans 已经是这个路子。
- 米白底（`#F5F3EE`），颜色克制。
- 用简单的线条图和示意图代替段落：时间线、路线图、对比表、三步流程。
- 动效很少，只做淡入。

### 2. 字数上限

- 首屏：一个标题加一句话。
- 每个区块：一个标题，最多一句话，配一张图或一个示意。
- 服务页正文（不含折叠的 FAQ）：英文不超过 150 词，中文不超过 250 字。
- FAQ 默认折叠。文字给搜索引擎和 AI 读，不占客户的注意力。

### 3. 服务页模板（8 个服务页共用）

1. **首屏**：实拍照片（用户 2026-12-04 确认司机、车辆、接机实拍都有）、标题、一句话、预订框（能在线订的）或「咨询」按钮（不能在线订的）。
2. **三步流程图**：提交预约 → 客服确认车辆和价格 → 司机接您。图标加一行字。
3. **价格**（用户 2026-12-04 拍板）：
   - **给客人看的区域不放价格卡**。预订页填好路线就能看到价格，主按钮写成「查看价格并预订 / See prices & book」这类说法，首屏预订框旁边加一句提示。
   - **给 AI 和搜索引擎读的内容要写起价**：FAQ 回答、`llms.txt`、`Service` 结构化数据里写「¥___ 起」。数据来源和生成方式见第九节第 7 点。
4. **包含什么**：图标格，例如航班跟踪、免费等候 ___ 分钟、举牌接机、英语沟通、可开发票。等候时长等数字要运营确认。
5. **车型**：复用预订页的车型图，加乘客数和行李数图标。
6. **覆盖范围**：小地图或机场、城市列表。
7. **FAQ**：4–6 条真实问题，默认折叠。
8. **底部**：再放一次主按钮。

**每页一张专属示意图**，用图代替段落：

| 页面 | 示意图 |
|---|---|
| 机场接送 | 接机时间线：航班落地 → 司机已在到达口举牌 → 帮拿行李 → 上车 |
| 跨城与跨境 | 路线图：香港 → 口岸 → 深圳 / 广州，标出「全程同一辆车」和大致时长 |
| 按时按日包车 | 一天的时间轴：9:00 酒店 → 工厂 → 午餐 → 会议 → 晚宴 |
| 会议活动 | 场地和酒店之间的多车接驳示意 |
| 长期包车 | 一个月的日历示意，固定司机、固定车 |
| 机场高铁礼宾 | 进站到登机（或下车到出站）的引导路线 |

### 4. 其他页面

- **服务总览** `services.html`：8 张服务卡片，每张一个图标、一行字，点进对应服务页。
- **企业用车** `enterprise.html`：三张图讲清楚「对公月结、发票、成本中心」「访客接待」「多人多车」，加开户按钮。
- **车型** `vehicles.html`：车型对比表（乘客、行李、适合场景）。
- **覆盖城市** `coverage.html`：地图。
- **关于、招聘、新闻、`lyctai.html`**：放在最后一期。

## 八、SEO

### 1. 关键词（假设，需用数据验证）

| 页面 | 英文主关键词 |
|---|---|
| 机场接送 | Guangzhou airport transfer、Baiyun airport (CAN) pickup、Shenzhen airport transfer |
| 跨城与跨境 | Hong Kong to Guangzhou private car、Shenzhen to Hong Kong car service |
| 按时按日包车 | car with driver Guangzhou、hourly chauffeur Shenzhen |
| 会议活动 | Canton Fair car service、Canton Fair transportation |
| 市内用车 | private driver Guangzhou |
| 企业用车 | corporate car service China、business travel ground transportation China |
| 长期包车 | long-term car and driver China、expat car with driver |

先用 Search Console 现有的查询数据和 Google Ads 关键词规划师验证，再定稿。

### 2. 页面内

- 标题不超过 60 个字符，带城市和服务名；每页一条写清楚的描述；一个 H1；小标题尽量写成问题。
- 所有图片写替代文字；服务页之间、服务页和预订页之间互相链接。
- 结构化数据：每个服务页加 `Service`（服务类型、服务地区、提供方；有真实价格时才加报价）和 `FAQPage`；保留 `BreadcrumbList` 和 `Organization`。

### 3. 新落地页（第二批）

- 机场页：广州白云（CAN）、深圳宝安（SZX）、香港（HKG）等，具体以实际服务范围为准。每页写清接机地点、到市区大致时长，引导去预订页查价格示例，避免内容单薄被判为低质页面。
- 广交会页：每年 4 月和 10 月，外国采购商集中来广州，搜索量季节性很强。

### 4. 性能

保持现在的做法：AVIF 图片、Tailwind 预编译、自托管字体。新增示意图优先用 SVG。

## 九、GEO

1. **放开 AI 爬虫**：`robots.txt` 至少放开 AI 搜索用的爬虫（OAI-SearchBot、ChatGPT-User、PerplexityBot、Perplexity-User、Claude-SearchBot、Claude-User）。**用户 2026-12-04 拍板：AI 爬虫全部放开**，训练用的（GPTBot、ClaudeBot、anthropic-ai、Google-Extended、CCBot、Applebot-Extended）也放开。`/admin/`、`/api/` 和预览页的屏蔽保持不变。
2. **`llms.txt`**：一页纯文本，写我们是谁、提供哪些服务、覆盖哪些城市、怎么订、怎么联系。事实和 `docs/legal/company-facts.md`（平台仓）一致。
3. **每页一句「答案式」摘要**：放在首屏标题下面那一句里，同时满足「少字」。例如：「Lyctrides 提供广州白云机场接送，英语司机举牌接机，提前在线预约，客服确认价格。」AI 回答问题时最容易引用这种句子。
4. **FAQ 写外国人真会问 AI 的问题**，也作为每月检查用的问题清单：
   - How do I get from Guangzhou Baiyun Airport to the city centre?
   - Can I book a car with an English-speaking driver in Shenzhen?
   - How do I travel from Hong Kong to Guangzhou by private car?
   - What is the best way to get around during the Canton Fair?
   - Do I need a Chinese phone number or app to book a car in China?
   - How do I pay for a private car in China as a foreigner?
   - Can my company get a fapiao (VAT invoice) for car services?
   - How much is a private car from Shenzhen Airport to Hong Kong?（FAQ 回答写起价，并说明「在预订页填好路线即可看到准确价格」）
   - Can I hire a car and driver for a full day in Guangzhou?
   - Is there a chauffeur service for business travellers in Guangzhou?
5. **品牌信息一致**：品牌名、联系方式、地址在页面、结构化数据、`llms.txt` 和站外资料里写法一致。
6. **Bing**：在 Bing 站长平台提交网站地图，接入 IndexNow。需要用户用公司账号操作。
7. **起价**（用户 2026-12-04 拍板：给 AI 看的内容要写）：
   - **来源**：平台公开价目接口 `GET https://www.lyctrides.com/api/public/client-rates`，和官网预订页估价用的是同一套价目。返回全国默认价目卡，按服务类型（`AIRPORT_TRANSFER`、`CITY_TRIP`、`CHARTER_HALF_DAY`、`CHARTER_FULL_DAY`、`INTERCITY`）和车型给出 `fixedPrice` 或 `basePrice`，以及含公里、含小时、超出单价。
   - **算法**：每个服务类型取所有车型里最低的 `fixedPrice` 或 `basePrice`，作为「¥X 起」。包车同时写明含几小时、含多少公里。跨境路线另按估价接口取，或由用户确认。
   - **生成**：写一个脚本，从接口取数生成 `data/price-from.json`，再由 `sync-seo` 写进 FAQ、`llms.txt` 和结构化数据，并标注「价格截至 YYYY 年 M 月，以预订页实时估价为准」。**任何人不得手写金额**。价目调整后重跑脚本。
   - **核对**：验收时在预订页用 2–3 条广州的真实路线估价，确认「起价」真能订到。写出的起价订不到，有价格误导的风险。
   - FAQ 默认折叠但内容在页面上，结构化数据里的价格必须和 FAQ 一致；只在结构化数据里写价格、页面上没有，不符合 Google 的规则。

## 十、中文文案：去 AI 味

由 Antigravity 负责全站中文润色。规则：

1. **一句话说一件事。**破折号全站控制在个位数，不用破折号串联口号。
2. **不用空洞词**：赋能、一站式、打造、致力于、无缝、极致、尊享、臻、匠心、温度、礼遇、守护、从容、智能中枢。
3. **不用口号句式**：「不仅……更……」「不止……而是……」「每一次……都……」「始于……成于……」。品牌语「始终如约」只在 logo 旁和首页出现，正文不再套用「始终如…」。
4. **少用「为您」「让您」开头的客套句**，直接写事实：「司机提前 ___ 分钟到达」「航班延误，免费等候」。数字要运营确认。
5. **用企业行政、差旅人员熟悉的词**：接送机、包车、跨境用车、对公月结、开票、对账。不用「专车」（营销红线语境）。
6. **中英文不逐句对译。**英文写给外国人，中文写给国内企业行政和外企员工，意思一致，各自地道。
7. **不编新数字和新事实。**用户确认有来源的现有数字原样保留；服务承诺类的数字（等候时长、到达时间等）等运营确认后再写。

**顺序**：先做 W2.7（只改文字，不改版式），让现有页面马上去掉平台口吻和 AI 味；W3 改版时再按新模板删减。

## 十一、分工和分期

Claude 只写方案、施工单和验收（截图、链接、结构化数据、法务口径），不写产品代码。施工由 Antigravity 和 Codex 负责，施工方不审自己的代码。

| 编号 | 内容 | 施工 | 前置 |
|---|---|---|---|
| W2.6 | 协议、隐私政策、预约须知改为中性措辞，加回中性责任条款（在 #40 上） | aty | 已派单 |
| W2.7 | 全站文案：去掉平台和中间商口吻，中文去 AI 味（现有业务数字保留）。只改文字，不改版式 | aty | #40 合并 |
| W2.8 | 预订入口：服务页按钮按第六节改；`book.html` 支持 `airport`、`intercity` 参数；联系页表单的「服务类型」下拉（`#cf-service`）支持用网址参数预选，并补一个「机场礼宾」选项（现在没有） | Codex | #40 合并 |
| W3.0 | 服务页模板样板：先只做机场接送一页，设计稿给用户确认后再施工 | aty | 用户确认第七节方向 |
| W3.1 | 其余 7 个服务页套用模板 | aty | W3.0 验收 |
| W3.2 | 服务总览、企业用车、车型、覆盖城市 | aty | W3.0 验收 |
| W3.3 | SEO 和 GEO 基础：`robots.txt` 放开 AI 爬虫、`llms.txt`、`Service` 和 `FAQPage` 结构化数据、起价生成脚本、Bing | Codex | 无（第九节已拍板） |
| W3.4 | 新落地页：机场页、广交会页 | aty | W3.0 + 关键词数据 |
| W3.5 | 关于、招聘、新闻、`lyctai.html` | aty | 用户拍板 `lyctai.html` 去留 |

W2.8 和 W3.3 改动小、见效快，可以和 W2.7 并行。

## 十二、需要用户提供或拍板

1. ~~价格示例~~：**已拍板**。给客人看的区域不放价格卡，引导去预订页查价；FAQ、`llms.txt` 和结构化数据写起价，从平台价目接口生成（第九节第 7 点）。
2. **服务承诺**：免费等候多久、司机提前多久到、多久内确认，由运营确认。
3. ~~实拍照片~~：**已确认都有**（司机、车辆、接机）。请用户把原图交给 Antigravity，放进 `brand/2026/photos/`，按 `DESIGN-TOKENS.md` 第 8 节处理：明亮、不压暗、不带旧 logo，新文件用新文件名。照片里能看清正脸或车牌的，确认已取得本人同意或做遮挡。
4. ~~AI 爬虫~~：**已拍板，全部放开**（第九节第 1 点）。
5. **`lyctai.html` 去留**：降级为「我们怎么保证准时」，并进企业页；还是保留独立页面。
6. **服务范围**：哪些城市、哪些机场、哪些跨境口岸能稳定提供服务，决定落地页做哪几个。
7. ~~数字核实~~：**已确认有来源，保留**。建议把每个数字的出处在仓库里记一份（例如 `docs/facts/site-numbers.md`），《广告法》第十一条要求广告引用数据真实准确并能表明出处，以后有人问起能拿得出来。

## 十三、请 Antigravity 回应

请把回应写进 `docs/superpowers/specs/2026-12-04-site-refresh-antigravity-response.md`，提交到 PR #41 的分支 `claude/vigilant-rubin-wuw2e0`；或直接贴在 PR #41 的评论里。

1. **视觉语言**：「少字多图」用什么风格的图？线条插画、等距图、照片加标注，还是混用？图标体系怎么定？需要哪些新组件（时间线、路线示意、价格卡、对比表、FAQ 折叠）？
2. **服务页模板**：第七节第 3 点的区块顺序和数量是否合理？手机上怎么排？
3. **首屏嵌入预订框**：对首屏加载和体验的影响，和「只放按钮」比哪个更好？
4. **和 `DESIGN-TOKENS.md` 的冲突**：哪些规则需要调整？
5. **中文润色**：按第十节规则，先拿机场接送页做一份改前改后对照（中英文都要），作为 W2.7 的样稿。
6. **分期和工作量**：第十一节的拆法是否合理？每期大概要多久？
7. **漏了什么**：从前端和中国市场的角度，这个方案还缺什么？
