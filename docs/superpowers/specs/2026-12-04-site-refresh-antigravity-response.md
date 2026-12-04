# 官网全站整改方案（讨论稿 v1.3）· Antigravity 设计与前端回应

- 回应对象：[`docs/superpowers/specs/2026-12-04-site-refresh-plan.md`](2026-12-04-site-refresh-plan.md)（讨论稿 v1.3）
- 回应方：Antigravity（aty）
- 日期：2026-12-04

---

## 一、价目接口起价核对

> **环境说明**：本次执行所在的云端沙箱 VM 网络隔离，无法解析并访问公网域名 `www.lyctrides.com`（`curl -sS https://www.lyctrides.com/api/public/client-rates` 返回 `Could not resolve host: www.lyctrides.com`）。按照全局口径「不编任何新数字、不许手写金额」，下表**不填估算或历史金额**，需在可访问公网的机器（或 W3.3 起价生成脚本中）实测后填入。

可在联网终端直接运行以下命令获取当前全量起价（按服务类型取各车型最低 `fixedPrice` / `basePrice`）：

```bash
curl -sS https://www.lyctrides.com/api/public/client-rates | jq '
  (if type == "array" then . else (.items // .data // .rates // .) end)
  | group_by(.serviceType)
  | map({
      serviceType: .[0].serviceType,
      minItem: (map(select((.fixedPrice // .basePrice) != null))
                | min_by(.fixedPrice // .basePrice))
    })
  | map({
      serviceType,
      fromPrice: (.minItem.fixedPrice // .minItem.basePrice),
      vehicleType: .minItem.vehicleType,
      includedHours: .minItem.includedHours,
      includedKm: .minItem.includedKm
    })
'
```

待填入核对表：

| 服务类型（`serviceType`） | 最低起价（CNY） | 对应车型（`vehicleType`） | 包车含小时 / 公里 | 备注 |
|---|---:|---|---|---|
| `AIRPORT_TRANSFER`（机场接送） | 待公网抓取 | 待公网抓取 | — | 按全国默认价目卡最低 `fixedPrice`/`basePrice` |
| `CITY_TRIP`（市内用车） | 待公网抓取 | 待公网抓取 | — | 同上 |
| `CHARTER_HALF_DAY`（半日包车） | 待公网抓取 | 待公网抓取 | 待公网抓取（含 X 小时 / Y 公里） | 需在 FAQ / `llms.txt` 同步写明含时含公里 |
| `CHARTER_FULL_DAY`（全日包车） | 待公网抓取 | 待公网抓取 | 待公网抓取（含 X 小时 / Y 公里） | 同上 |
| `INTERCITY`（城际/跨城） | 待公网抓取 | 待公网抓取 | — | 跨境路线另按估价接口或运营确认 |

**工程提醒（供 W3.3 施工参考）**：平台 `client-rates` 存在服务圈（`rateZoneId`）差异。W3.3 的起价生成脚本在计算「¥X 起」时，应明确标注口径（例如以全国默认价目卡为准，还是以广州核心圈为准），并与验收阶段在预订页实测广州 2–3 条真实路线的估价对齐，防止出现「FAQ 写了 ¥X 起，但广州真实路线订不到该价」的合规风险。

---

## 二、逐条回应方案第十三节的 7 个问题

### 1. 视觉语言：「少字多图」用什么图、图标体系与新增组件

**主张：采用「明亮实拍照片 + 极简海军蓝线条示意图（Inline SVG）」的二元视觉语言。**

- **为什么不用等距 3D 图或 Anthropic 式手绘插画**：
  - Anthropic 的手绘插画适合 AI 研究实验室的“人文科技感”，不适合商务出行。海外高管和外企行政选接送服务，最在意的是**确定感、整洁度和真实感**。
  - 用户已确认手头有司机、车辆、接机的实拍照片（放 `brand/2026/photos/`，换新文件名），这比任何插画都更有说服力。
- **两类视觉资产的分工**：
  1. **实拍照片**：负责情绪与信任（首屏场景、到达大厅举牌接机、车内整洁细节）。严格执行 `DESIGN-TOKENS.md` 第 8 节——明亮白天/室内光、无灰度压暗滤镜、遮罩不超过 45%。
  2. **极简线条示意图（Inline SVG + HTML 双语标注）**：负责替代长段落（接机时间线、港深广跨境路线图、全天包车时间轴、多车接驳图、月历示意）。用 `--lyct-navy`（`#0B1F3A`）1.5px 线条 + `--lyct-line` 辅助虚线 + `--lyct-gold`（`#C8A44A`）8px 实心圆点标出关键节点。**文字不烤死在 SVG 里**，而是用标准 `<span class="lang-en">` / `<span class="lang-cn">` 节点叠加或排版，既避免中英文画两套图，又能让搜索引擎和 AI 爬虫直接索引节点文案。
  3. **车型图**：直接复用预订页已验收的 5:3 透明实车图（`assets/booking/vehicles/`）。
- **图标体系**：沿用 `DESIGN-TOKENS.md` §7.9——Lucide 风格、1.5px 线宽、20/24px、单色 `currentColor` 内联 SVG。正文与页脚一律不用第三方品牌原色；悬浮客服/预订咨询入口沿用 2026-12-03 已拍板的微信与 WhatsApp 官方图标。
- **需要新增的 5 个标准组件**（统一沉淀到共享样式中，供 8 个服务页和总览页复用）：
  1. **时间线 / 流程轨（Timeline Rail）**：3–4 个节点，桌面横向连线、手机纵向左对齐，金色圆点标示关键节点。用于「接机流程」「一天包车时间轴」「三步预订」。
  2. **路线 / 场景示意图卡片（Diagram Card）**：白底、`--r-lg`（20px）圆角、1px `--lyct-line` 描边，内嵌轻量 Inline SVG 轨迹 + 双语 HTML 节点标签。用于港深广跨境路线、机场高铁礼宾动线、会议多车接驳、长包车月历。
  3. **服务包含图标格（Inclusion Grid）**：桌面 3 列（最多 6 项）、手机 2 列，无重卡片边框，采用 24px 线性图标 + 短标题（≤6 字）+ 一行说明，保持大留白。
  4. **车型展示条（Vehicle Strip）**：复用预订页 5:3 透明实车图 + 车型名 + 人数/行李线性图标 + 适用场景一句话；底部统一文字链「查看价格并预订 ›」。`vehicles.html` 额外提供紧凑对比表。**注**：用户已拍板客人区不放价格卡，方案第十三节第 1 问里提到的「价格卡」组件应直接取消，v2 同步删掉。
  5. **原生 FAQ 折叠组件（Accordion FAQ）**：纯 HTML `<details>/<summary>` + CSS 旋转加号图标，零 JS 依赖，默认折叠不占视觉注意力，DOM 全文对 Google 和 AI 爬虫可见。

---

### 2. 服务页模板：区块顺序、数量与手机端排布

**对方案第七节第 3 点的修改建议**：原方案列了 8 个区块，把「价格」单独占了一段，且同时保留「三步预订流程」和「每页专属示意图」。既然用户已拍板客人区不放价格卡，且两个流程条并列会造成信息重复，建议**精简为 6 个区块**，真正做到一屏只讲一件事：

| 顺序 | 区块 | 桌面端内容 | 说明 |
|---:|---|---|---|
| 1 | **首屏 Hero + 预订入口** | 明亮实拍图 + 衬线 H1 + 1 句答案式摘要（兼顾 GEO）+ 预订入口 | 4 个可在线预订页：桌面嵌入预选 `orderType` 的预订框，旁边附一行提示「填写路线即可查看价格」；4 个咨询类页（含禁止线上售卖的 `airport-rail.html`）：只放主按钮「咨询」跳联系页对应主题。 |
| 2 | **核心体验示意图** | 每页 1 张专属 SVG 示意图（如机场接送：航班落地 → 到达口举牌 → 协助行李 → 上车出发） | 直接替代原页面 300 词流程介绍，把「三步预订」简化为示意图下方一行极简注记或直接并入流程首尾，避免两个流程条打架。 |
| 3 | **服务包含（Inclusion Grid）** | 4–6 项事实（如航班跟踪、举牌接机、双语司机、对公月结/发票） | 不编未确认数字；免费等候时长、提前到达时间等由运营确认后再补。 |
| 4 | **可选车型（Vehicle Strip）** | 3–4 款主力车型（复用预订页 5:3 实车图 + 乘客/行李图标） | 不放价格卡；区块下方放文字链「查看全部车型 ›」与按钮「查看价格并预订 / See prices & book」。 |
| 5 | **覆盖范围 + 相关服务** | 机场三字码 / 城市 / 口岸标签列 + 2–3 个相关服务内链 | 用标签化排布替代长段文字，方便扫读并加强站内 SEO 内链。 |
| 6 | **常见问题 FAQ + 底部主按钮** | 4–6 条默认折叠的真实问题（含脚本生成的「¥X 起」及「以预订页实时估价为准」）+ 底部收口主按钮 | 既服务真实访客答疑，又承接 Google `FAQPage` 与 AI 搜索引用。 |

**手机端排布原则**：
- **首屏不挤出主动作**：首屏实拍图高度控制在 `36vh–42vh`（4:3 或竖裁），下方紧接 H1、1 句摘要和主按钮，确保 390px iPhone 首屏就能看到核心动作。
- **示意图纵向自适应**：横向时间线在 `<768px` 自动切为左侧竖线 + 右侧节点文案，不把横图硬缩成看不清的小字。
- **车型区横滑**：手机端用 CSS `scroll-snap-type: x mandatory` 横向滑动卡片（右侧露出下一张约 24px 边缘），避免 4–6 款车纵向拉出 3 屏高度。
- **底部吸底条与客服按钮不打架**：滚过首屏后底部浮出吸底条（主按钮「查看价格并预订」或「咨询」），留出 `env(safe-area-inset-bottom)`；**同时在手机端把原来的右下角悬浮客服图标收进吸底条左侧的次级图标按钮**，防止两个固定浮层重叠遮挡页面。

---

### 3. 首屏嵌入预订框 vs 只放按钮：性能与体验权衡

先看 `codex/google-seo` 分支当前预订组件的实际体积（实测 `assets/booking/`）：
- `booking.css`：56 KB
- `widget.js`：84 KB
- `api.js`（14 KB）+ `places.js`（7 KB）+ `entry.js`（2.5 KB）+ `icons.svg/css`（6.6 KB）：约 30 KB
- **合计约 170 KB 未压缩（gzip 后约 45–50 KB）**。

**性能评估**：
- 脚本全部使用 `defer`，且地址联想 API 仅在用户输入时触发，因此**不会阻塞首屏渲染（FCP/LCP）**；只要 HTML 容器预留固定 `min-height`（避免挂载时撑开高度），也不会引发 CLS 布局偏移。
- 真正的差异不在网速，而在**桌面端与手机端的交互体验差异**：
  - **桌面端（≥960px）**：宽屏空间充足，像 Blacklane 那样在 4 个可在线预订的服务页首屏直接嵌入预选好 `orderType` 的预订框，访客填完地址直接跳转 `/book.html` 看价格选车，转化路径最短。
  - **手机端（<960px）**：如果在服务页首屏直接展开完整表单（上下车地址 + 日期 + 时间 + 按钮），首屏会被表单填满，访客连服务介绍都看不到；且地址联想在手机软键盘弹出时的视口适配成本高（如 2026-12-04 手机预约专项修复所示），在 4 个服务页重复维护这套交互得不偿失。

**明确建议：采用「桌面端嵌预订框 + 手机端直链按钮」的响应式策略。**
- **桌面端（4 个可在线订页）**：首屏挂载 `widget.js`（预选 `airport` / `city` / `hourly` / `intercity`），外框写死骨架高度防 CLS，按钮文案统一为「查看价格并预订 / See prices & book」。
- **手机端（4 个可在线订页）**：首屏不挂载重表单、不加载 `widget.js`，只放高对比度主按钮「查看价格并预订 / See prices & book」直达 `/book.html?service=xxx`，加一行小字说明「填写路线即可查看价格」。手机端首屏零额外 JS、零 CLS、转化只多一次点击。
- **非在线预订页（4 个：`airport-rail.html`、`longterm.html`、`events.html`、`privatejet.html`）**：桌面与手机均**不加载**任何预订脚本，只放「咨询」主按钮跳联系页对应主题。

---

### 4. 与 `DESIGN-TOKENS.md` 的冲突及需调整之处

逐项核对仓库根目录 [`DESIGN-TOKENS.md`](../../../DESIGN-TOKENS.md) 后，列出 5 处需要在 W3.0 开工前同步修订的地方：

1. **英文品牌名大小写冲突（必须先统一）**：
   - `DESIGN-TOKENS.md` §1 第 13 行写的是 `LyctRides`（大写 R），§8 第 206 行也是 `LyctRides, Since 2018`。
   - 但 `CLAUDE.md` 和用户 2026-12-04 全局口径已拍板：英文品牌名**只写 `Lyctrides`**，仅公司法定英文名 `LyctRides Car Service Co., Ltd.` 保留大写 R。
   - **建议**：修订 `DESIGN-TOKENS.md` §1/§8，并在后续 W2.7/W3.3 一并把 `scripts/seo-pages.json` 中的 `| LyctRides` 统一改为 `| Lyctrides`（待用户确认是否连 `<title>` 和首页署名一起改）。
2. **区块上下间距过宽（§5）**：
   - 现有规范规定区块上下间距桌面 `120px`、手机 `72px`。若 6 个区块每段各自上下 120px，相邻区块会拉出 240px 空白，导致“少字”页面显得空洞。
   - **建议**：明确标准内容区块上下内边距为桌面 `80px–96px`、手机 `56px–64px`（沿用 8px 刻度中的 `64 / 96`），仅 Hero 与页脚保留 `128px` 大留白。
3. **标题字数上限与 SEO 问答小标题冲突（§2.6 & §4）**：
   - §2.6 要求「标题不超过 12 个汉字或 6 个英文单词」。但方案第八节第 2 点要求「小标题尽量写成问题」（如 `How does Guangzhou airport pickup work?`），英语问句通常在 6–10 词。
   - **建议**：在 `DESIGN-TOKENS.md` §2.6 增加一条例外——**问答式 H2 与 FAQ 标题放宽至最多 10 个英文单词或 18 个汉字**，Hero H1 仍严守 6 词 / 12 字上限。
4. **第三方客服图标原色例外未写进规范（§3 & §7.9）**：
   - §3 禁止任何第三方品牌原色，但 2026-12-03 已上线并写入台账：悬浮客服和预订咨询入口保留微信与 WhatsApp 官方原色图标。
   - **建议**：在 §3 和 §7.9 补写例外边界（仅悬浮客服与预订咨询入口可用官方原色，正文与页脚保持单色线性），同时把本次新增的 5 个服务页组件写进 §7。
5. **内页历史内联样式冲突（实现层）**：
   - 当前 `services/airport.html` 等内页仍残留大量旧版内联 `<style>`（`#0A0A0A` 纯黑、`#FAFAF7` 旧米白、`Crimson Pro`、`JetBrains Mono`、`86%` 深黑照片遮罩、全大写 `.ios-pill` 按钮）。
   - **建议**：W3.0 样板页直接清零内页旧 `<style>`，全部收归 `assets/brand.css` 与预编译 `assets/tw.css`。

---

### 5. 中文润色样稿：机场接送页（`services/airport.html`）改前改后对照

> **说明**：本节仅作 W2.7 风格确认样稿，**未修改** `services/airport.html`。待用户认可语感后，再在 W2.7 一次性推进全站中文润色。
> 遵守原则：去平台/中间商口吻（去掉「调度」「dispatch」等）、去中文 AI 味（不用破折号串联口号、不用「节拍如一」「不漏一拍」「全天候为您服务」「全程」等）、保留现有业务数字（`300+` 城市）、不编未确认服务承诺数字（等候时长、提前到达时间留待运营确认）、中英文各自地道不对译。

| 位置 | 原文（EN / CN） | 建议新文（EN / CN） | 改动理由 |
|---|---|---|---|
| **Hero 主标题** | **EN**: `Airport Transfers.`<br>**CN**: `机 场 接 送` | **EN**: `Private Airport Transfers in China`<br>**CN**: `中国主要机场接送服务` | 英文补齐地理关键词利于 SEO/GEO；中文去掉字间空格，正常排版。 |
| **Hero 副标题（答案式摘要）** | **EN**: `From the gate to the meeting — without missing a beat.`<br>**CN**: `从舱门到会议桌，节拍如一。` | **EN**: `Pre-booked airport pickups and drop-offs with flight tracking, name-board greeting, and English-speaking chauffeurs across major Chinese airports.`<br>**CN**: `提前预约接送机，覆盖国内及港澳主要机场，支持航班实时跟踪、到达口举牌接机与英语沟通，企业可月结开票。` | 原文偏口号且无信息量；新文一句讲清服务、客群痛点，同时满足 GEO「答案式摘要」。 |
| **Hero 主按钮** | **EN**: `Reserve Airport Transfer` / `Check Fit`<br>**CN**: `预约机场接送` / `快速了解` | **EN**: `See prices & book`<br>**CN**: `查看价格并预订` | 按用户拍板统一引导去预订页查价；去掉弱次按钮「快速了解」。 |
| **快速了解 · 适合场景** | **EN**: `International arrivals, VIP guests, family landings, and late-night transfers.`<br>**CN**: `国际抵港、贵宾接待、家庭出行，以及夜间到达。` | **EN**: `International arrivals, visiting executives, Canton Fair buyers, and late-night flights.`<br>**CN**: `海外高管抵港、外宾接待、展会接送及红眼航班接机。` | 更贴合 A/B/C 三类目标客群的真实搜索与行政用语。 |
| **快速了解 · 预约时间** | **EN**: `Same-day possible; share flight number, passenger name, terminal, and destination.`<br>**CN**: `可当天安排；请提供航班号、乘客姓名、航站楼与目的地。` | **EN**: `Book online with your flight number, terminal, and destination. Same-day requests are subject to availability.`<br>**CN**: `在线填写航班号、航站楼与目的地即可提交预约；当天用车视车辆情况确认。` | 避免把「当天可安排」写得过于绝对，与预订流程一致。 |
| **快速了解 · 核心价值** | **EN**: `Flight tracking, chauffeur details before landing, and enough waiting time for customs.`<br>**CN**: `航班追踪、落地前推送管家信息，并预留充分通关等候时间。` | **EN**: `We track your flight, send chauffeur and plate details before landing, and wait through immigration and baggage claim.`<br>**CN**: `自动跟踪航班动态，落地前发送司机与车牌信息，并预留通关与取行李时间。` | 去掉「核心价值」这类空泛小标题，直接写事实；用「司机」替代容易让新客疑惑的「管家」。 |
| **服务包含 · 01 航班追踪** | **EN**: `Auto-adjust for delays, gate changes, and rerouting. The chauffeur's ETA shifts as your flight does — no re-booking, no follow-up calls.`<br>**CN**: `航班延误、换登机口、改道实时同步。管家的抵达时间随航班调整 — 无需重新预订或电话跟进。` | **EN**: `Real-time flight tracking: if your flight lands early or late, your chauffeur adjusts pickup time automatically.`<br>**CN**: `航班实时跟踪：航班早到或延误，司机按实际落地时间调整接机，无需重复联系。` | 删掉破折号和重复修饰，一句说清。 |
| **服务包含 · 02 举牌接机** | **EN**: `At major airports across Greater China — PEK, PVG, CAN, SZX, HKG, MFM, TPE and beyond. Custom name-boards prepared for VIP arrivals.`<br>**CN**: `覆盖 PEK / PVG / CAN / SZX / HKG / MFM / TPE 等主要国际机场，VIP 客户可定制举牌设计。` | **EN**: `Meet-and-greet at arrivals: your chauffeur waits at the arrivals hall with a name board (company logo available on request).`<br>**CN**: `到达口举牌接机：司机在到达大厅持姓名牌等候，企业接待可按需印制公司标识。` | 机场列表移到覆盖范围区，不与服务包含重复；表达更务实。 |
| **服务包含 · 03 落地等候** | **EN**: `Chauffeur stays through immigration, baggage, and customs. No clock-watching, no surprise charges.`<br>**CN**: `管家全程等候通关、提取行李、海关过检。不计较时间，不收意外费用。` | **EN**: `Post-landing waiting time: generous waiting allowance for immigration and baggage claim, with clear waiting terms confirmed before your trip.`<br>**CN**: `落地等候：预留国际航班通关及行李提取时间，等候规则在确认行程时说明。` | 去掉「全程」「不计较时间」等模糊口号；不编具体分钟数，待运营确认后可补具体时长。 |
| **服务包含 · 04 行前通知** | **EN**: `Chauffeur name, photo, and vehicle plate sent before you land. Find your ride in seconds at the curb.`<br>**CN**: `落地前收到管家姓名、头像、车牌信息，在到达大厅几秒内找到接车。` | **EN**: `Driver details before you land: receive your chauffeur's name, phone number, and licence plate via WhatsApp, WeChat, or email before arrival.`<br>**CN**: `行前推送司机信息：落地前通过微信、WhatsApp 或邮件收到司机姓名、电话及车牌号。` | 去掉「几秒内」这种夸张修辞，明确通知渠道。 |
| **服务包含 · 05 车内备品** | **EN**: `Bottled water, WiFi, mobile chargers, umbrellas. Child seats and dietary preferences on request.`<br>**CN**: `瓶装水、WiFi、移动充电、雨伞。儿童安全座椅与饮食偏好可按需提供。` | **EN**: `Cabin essentials: bottled water, phone chargers, and tissues in every car. Child seats available on request.`<br>**CN**: `车内备品：配备瓶装水、手机充电线与纸巾，儿童安全座椅可提前备注安排。` | 去掉不一定每车都有的「WiFi」「饮食偏好」以保属实（如运营确认全车有 WiFi 再加回）。 |
| **服务流程 · 3 步** | **EN**: `Step 01 Submit details` / `Step 02 We dispatch` / `Step 03 Greet & depart`<br>**CN**: `提交信息` / `车辆调度` / `接机出发`（含「双语管家针对旅客信息进行简报，车辆调度，举牌准备完成」） | **EN**: `1. Book online — Enter your flight, destination, and vehicle choice to see an estimated fare.`<br>`2. Confirmation — Our concierge confirms your vehicle, final fare, and sends chauffeur details before landing.`<br>`3. Meet & ride — Your chauffeur meets you at arrivals, assists with luggage, and drives you directly to your destination.`<br>**CN**: `1. 在线预约：填写航班号、目的地并选择车型，查看预估价格并提交。`<br>`2. 客服确认：确认车辆与最终价格，落地前发送司机姓名与车牌。`<br>`3. 举牌接机：司机在到达口迎接、协助搬运行李，直达目的地。` | 去掉「车辆调度 / We dispatch」的平台/调度台口吻，改为客户视角的真实三步体验，并打通官网在线预约。 |
| **覆盖范围** | **EN**: `PEK · PKX · PVG · SHA · CAN · SZX ... 300+ cities total` / `HKG · MFM — including dual-plate cross-border vehicles...`<br>**CN**: `北京（首都/大兴）· 上海（浦东/虹桥）· 广州 · 深圳 ... 等 300+ 城市` / `香港国际 · 澳门国际 — 含港深、澳珠双牌跨境车辆，可一次通关直送。` | **EN**: `Mainland China: Beijing (PEK/PKX), Shanghai (PVG/SHA), Guangzhou (CAN), Shenzhen (SZX), Chengdu (CTU), Hangzhou (HGH), and 300+ cities.`<br>`Hong Kong & Macau: HKG and MFM, with dual-plate cross-border transfers between Hong Kong/Shenzhen and Macau/Zhuhai.`<br>**CN**: `中国内地：覆盖北京（首都/大兴）、上海（浦东/虹桥）、广州白云、深圳宝安、成都、杭州等 300+ 城市主要机场。`<br>`港澳跨境：覆盖香港国际机场、澳门国际机场，支持港深、澳珠双牌车直达，过关无需换车。` | 保留 `300+` 既有数字；去掉破折号；英文补全城市全称加三字码，同时覆盖自然搜索词。 |
| **真实案例** | **EN**: `"An EU executive lands at PVG at 23:50 on a delayed flight... no calls, no follow-ups, no missed beats."`<br>**CN**: `「一位欧洲高管延误后于浦东国际 23:50 抵港。系统自动同步新 ETA，管家在落地前 12 分钟已在到达大厅就位，00:18 行李上车，00:41 抵达酒店 — 无需电话、无需跟进、不漏一拍。」` | **W2.7 润色版**：<br>**EN**: `Late-night delayed arrival at Shanghai Pudong (PVG): flight landed at 23:50, chauffeur arrived at the gate 12 minutes ahead, luggage loaded at 00:18, hotel arrival at 00:41 — no extra calls needed.`<br>**CN**: `上海浦东夜间延误接机记录：航班 23:50 落地，司机提前 12 分钟在到达大厅等候，00:18 装车出发，00:41 抵达酒店，全程未再联系确认。`（*注：W3.0 改版时建议把此段并入接机时间线示意图，不再单占一屏*） | 保留原有真实时间点，去掉英文译腔「新 ETA」「不漏一拍」和破折号。 |
| **底部联系区** | **EN**: `Begin a journey that arrives.` / `Our concierge is available 24/7.`<br>**CN**: `开 启 一 程 真 正 抵 达 的 出 行` / `礼宾团队全天候为您服务。` | **EN**: `Ready to book your airport pickup?` / `Check prices online or message our 24/7 concierge on WhatsApp.`<br>**CN**: `需要预约接送机？` / `可在线查看价格并提交预约，或随时联系 24 小时客服。` | 彻底去掉 AI 抒情标题「开启一程真正抵达的出行」和「为您服务」客套句，直接引导预订或咨询。 |

---

### 6. 分期和工作量评估（对第十一节的意见）

方案第十一节的分期方向合理（先文案和入口止血、再做视觉模板和落地页），提 **2 条排期优化建议**：

1. **避免 W2.7 与 W2.8 在同一批 HTML 文件上冲突**：
   - W2.7 要改 8 个服务页的文字，W2.8 要改这 8 个服务页的按钮链接。如果两个分支并行，合并时必然在 8 个服务页产生大量冲突。
   - **建议**：`W3.3`（改 `robots.txt`、`llms.txt`、`scripts/sync-seo.js`、起价脚本）与 `W2.7` **完全无文件冲突，可真正并行**；`W2.8` 中不涉及服务页的部分（`book.html` 参数、`contact.html` 表单预选）也可并行，但服务页按钮链接改完建议紧接 W2.7 合并后再提，或由同一批次合入。
2. **W3.0 开工前设一个轻量前置门禁**：
   - 必须先拿到两样输入再画 W3.0 样板页：① 用户提供的首批实拍原图（至少首屏 1 张 + 接机 1 张）；② 运营确认的 3 个服务承诺数字（免费等候时长、提前到达时间、确认时效）。否则 W3.0 与 W3.1 会因为换图和补数字返工。

**各期工作量预估**（按单施工方有效开发时间，不含等待素材与验收）：

| 编号 | 内容 | 预估工时 | 备注 |
|---|---|---:|---|
| W2.7 | 全站文案去平台化 + 中文去 AI 味（约 13 页，仅改文案） | 0.5–1 天 | 待用户认可本回应中的机场页样稿后立即开工 |
| W2.8 | 预订入口参数（`airport`/`intercity`）+ 联系页 `#cf-service` 预选与补项 | 0.5 天 | 含回归测试 |
| W3.3 | `robots.txt` 放开 AI 爬虫、`llms.txt`、起价生成脚本、`Service`+`FAQPage` JSON-LD | 0.5–1 天 | 需联网环境跑起价脚本 |
| W3.0 | 机场接送样板页 + 5 个通用组件 CSS/SVG 规范 + `DESIGN-TOKENS.md` 修订 | 1 天 | 先出设计预览给用户拍板 |
| W3.1 | 其余 7 个服务页套用模板 + 各页专属 SVG 示意图 | 1.5–2 天 | 需注意 `airport-rail.html` 禁线上售卖红线 |
| W3.2 | `services.html`、`enterprise.html`、`vehicles.html`、`coverage.html` 改版 | 1–1.5 天 | `coverage.html` 地图用轻量 SVG |
| W3.4 | 新落地页（首批 3 个机场页 + 广交会页） | 1 天 | 依赖 Search Console / 关键词数据及服务范围确认 |
| W3.5 | 关于、招聘、新闻、`lyctai.html` | 0.5–1 天 | 依赖用户拍板 `lyctai.html` 去留 |

---

### 7. 从前端和中国市场角度，方案还缺什么？

补充 6 个实战中容易忽略、但直接影响转化和收录的细节：

1. **海外商务客的「支付与报销」信任模块**：
   - 首次来华的外籍商务客最大顾虑之一是「没有微信/支付宝怎么付车费、能不能拿到英文收据回海外公司报销」。建议在预订引导与服务页 FAQ 中固定回答这一点（写明实际支持的付款方式、提供英文收据供海外报销，国内企业提供增值税发票）。
2. **微信内置浏览器（WeChat WebView）的分享卡片与适配**：
   - 国内企业行政（客群 B/C）大量通过微信把服务页转发给老板或同行人。建议为主要服务页设置精准的中文 `og:title` / `og:description`（PR #40 已生成 `/zh-cn/` 独立页，利于微信抓中文卡片），并在 W3.0 验收时把 iOS/Android 微信内置浏览器纳入实测（重点查底部吸底条是否与微信底部栏重叠）。
3. **跨海访问的图片与字体性能预算**：
   - 官网源站在国内 ECS，海外商务客（欧美/东南亚）访问存在跨海 RTT。W3.0 引入新实拍照片时，必须沿用首页 `build-hero.py` 的 AVIF + WebP + JPEG 多档输出，首屏图加 `fetchpriority="high"`，非首屏图统一加 `loading="lazy" decoding="async"`，确保欧美用户打开服务页同样在 2 秒内出首屏。
4. **`/zh-cn/` 站内交叉链接一致性**：
   - W3.0/W3.1 新增的服务页交叉链接（如「查看价格并预订」指向 `/book.html?service=airport`、相关服务卡片、覆盖城市链接）必须与 `scripts/sync-seo.js` 的路径改写规则对齐，确保中文页里点过去还是 `/zh-cn/book.html?service=airport`，避免中英文跳串影响 Google 索引和用户体验。
5. **广交会等季节性落地页的固定 URL 与提前上线窗口**：
   - 广交会每年 4 月、10 月召开，Google 抓取、收录并爬升排名通常需要 6–8 周。建议广交会落地页使用**不带年份的固定 URL**（如 `/canton-fair.html`），提前至少 2 个月上线，每年只更新展会届数与日期，持续沉淀单页权重。
6. **起价生成脚本（W3.3）的防错与过期保护**：
   - `GET /api/public/client-rates` 若未来因网络抖动或后台数据缺失导致某服务类型返回空值或 0，脚本必须 **fail-closed（直接报错中止）**，绝不能把 `¥0 起` 或空值写入 FAQ 和 JSON-LD；同时在 `data/price-from.json` 记录 `fetchedAt`，超过 90 天未刷新时 `npm run check:seo` 输出警告提醒重跑。
