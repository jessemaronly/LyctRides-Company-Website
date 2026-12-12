# 跨境与城际服务页（一页）+ 车型展示 · 施工单

日期：2026-12-12 ｜ 施工：Codex（GPT Sol）或 Antigravity Neo ｜ 评审：另一家 ｜ 收口：Claude ｜ 前置：平台仓施工单 `docs/plans/2026-12-12-public-cross-border-price-from.md`（只影响第 4 步的起价）

## 用户要求（2026-12-12 原话要点）

- 这一页**不是让客户选车**，是像机场接送页那样**把车型摆出来**，让客户知道有什么车可选。
- 跨境目前只提供两款车：极氪 009 和丰田埃尔法；香港市内用车也是这两款。
- 极氪 009 是我们的优势：香港的电动车很少，纯电的豪华 MPV 更少，能跨境的就更少，我们可以提供。价格和埃尔法一样，但它是新能源，更安静。7 座车型坐 6 人，20 寸箱 6 件或 24 寸箱 4 件。
- 现在这页只讲跨境，City to City 被挤成了"其他线路"。**跨境和城际都要单独列出来，但只放一页**，不要拆成多页。

事实口径以 `docs/site-facts.md`「跨境与香港车型」一节为准（本 PR 同时提交）。

## 施工顺序（不能颠倒）

第 0 步先把全站车型卡的件数改对（见「第 0 步」），再做新页面。新页面的城际车型条复制的是机场页车型条，先改数据再复制，错的数字才不会被带到新页面。

## 第 0 步：全站车型卡件数对齐平台

规则：页面上写的人数、件数不能超过平台网站预订允许的上限（平台 `packages/shared/src/website-vehicle.ts` 的 `WEBSITE_VEHICLE_CAPACITY`：轿车 4 客 2 件、MPV 6 客 4 件、考斯特 18 客 10 件）。超过了，客人照着页面填，提交会被平台拒绝（平台 `website-booking-submit.service.ts` 校验行李数）。

现状（2026-12-12 核对，中英文页面都要改，`zh-cn/` 下的同名页面同步）：

| 页面 | 车型 | 现在写的 | 改成 |
|---|---|---|---|
| `vehicles.html` | 奔驰 S 级 | 4 客 · 4 件 | 4 客 · 2 件 |
| `vehicles.html` | 奔驰 E 级 | 4 客 · 3 件 | 4 客 · 2 件 |
| `vehicles.html` | 奔驰 V 级 | 6 客 · 6 件 | 6 客 · 4 件 |
| `vehicles.html` | 极氪 009 | 6 客 · 6 件 | 6 客 · 24 寸箱 4 件 / 20 寸箱 6 件 |
| `vehicles.html` | 别克 GL8 | 6 客 · 5 件 | 6 客 · 4 件 |
| `vehicles.html` | 丰田考斯特 | 19–23 客 | 18 客 · 10 件 |
| `services/airport.html` 车型条 | E 级 / S 级 / V 级 / 极氪 009 / GL8 / 考斯特 | 4 件 / 4 件 / 6 件 / **5 客** · 6 件 / 6 客 · 4 件 / 19–23 客 | 同上表；极氪 009 改成 6 客；GL8 不变 |
| `services/airport-rail.html` 车型清单 | 同上 | 4/4、4/4、6/6、5/6、6/4、19–23 | 同上表 |

- 考斯特写 18 客，是按平台的预订上限写，不是按座位数写（Claude 2026-12-12 定，用户可推翻）。如果要接 19 人以上的团，在卡片下面写「更大团组请咨询」，链接到询价，不要在卡片上写 23 客。
- 上面只是已知的；施工者全站再搜一遍 `pax`、`lugg`、`LUGGAGE`、`客`、`件`，有遗漏一起改。
- 极氪 009 的「20 寸箱 6 件」可以写，因为预订页会提示怎么填（见下面「预订页的行李提示」）。

## 页面结构（`services/citytocity.html`，`zh-cn/services/citytocity.html` 同步）

导航名已经是 "City-to-City & Cross-Border / 跨城与港澳跨境"，网址不变。从上到下：

1. **首屏**：保留跨海大桥图。标题同时覆盖两件事，英文例如 "Cross-border and city-to-city chauffeur"，中文例如「跨境与城际专车」。`<title>` 和 meta description 同步，跨境放在前面（这是差异化）。
2. **跨境（香港 / 澳门 ⇄ 内地）**：一个 H2。
   - 线路：保留现在的港深、港穗两张卡和四个方向的预约链接。澳门放在这一节里，沿用现有文字「澳门往返珠海、广州」。
   - **跨境车型**：沿用机场页的车型条组件（`ly-fleet-strip` / `ly-fleet-card`），只放两张卡，极氪 009 在前：
     - 极氪 009 或同级（`assets/fleet/2026-12/zeekr009-*` 已有整套图）。规格：6 客 · 24 寸箱 4 件 / 20 寸箱 6 件。卖点一句：「纯电豪华 MPV，座舱安静，可往返香港与内地」。（ai-legal 12-12 复核：「座舱安静」没有实测证据，成品改为「纯电驱动，行驶时没有发动机噪音」。）「在香港少见」这类说法要先过 `ai-legal`（见口径表），没过就只用前面这句。
     - 丰田埃尔法或同级（`assets/fleet/2026-12/alphard-*`）。规格：6 客 · 4 件。一句话介绍：「经典豪华 MPV」。
     - 两张卡并列介绍，**不做对比**：不写"比埃尔法高级""老旧"，不写"唯一""首家""最"（见口径表的不能写）。
     - 每张卡上有一个链接「选这款预约 / Book this car」，指向 `/book.html?service=intercity&vehicle=GREEN_MPV_7`（埃尔法是 `LUXURY_MPV_7`）。这不是选车器，只是把客人想要的车带进预订流程（见第 5 步）。
     - 卡片下面加一行：「香港市内用车同样提供这两款」，链接到 `services/cityrides.html`（中文页链 `zh-cn/services/cityrides.html`）。
3. **城际（内地城市之间）**：一个 H2。
   - 线路只用页面上已有的，不新编：广州 ⇄ 佛山、广州 ⇄ 中山、上海 ⇄ 杭州、上海 ⇄ 苏州、北京 ⇄ 天津（来自现在「其他线路」那段）。每条一个预约链接，带 `route` 参数（见第 5 步的线路表）。
   - 内地城际车型条：复制**第 0 步改好之后**的机场页车型条，车型和数据不变。
4. **行程怎么走**（现有三步）和 **FAQ**：
   - 跨境 FAQ 保留现在的 6 条。
   - 新增 2 条：「跨境有哪些车型？」「极氪 009 能放几件行李？」。答案照口径表写。
   - 「极氪 009 和埃尔法价格一样吗？」只有在平台价格核实相同后才能加。
   - 起价一律用 W3.6 的起价标记 `data-price-from`，金额由脚本填，谁也不手写。平台前置施工单上线之前，跨境不写起价，只写「按地址和时间报价」。
5. **把车型和线路带进预约（小改动）**。现在的链路是：`book.html` 读网址里的 `service` 和 `route`（目前只读这两个，`vehicle` 是新加的）→ 首页同款预订框 `widget.js` 用 `initial` 预填 → 客人提交后，`widget.js` 把草稿存进 `sessionStorage` 的 `lyct-booking-draft`，再跳到 `/booking.html`；浏览器不让用 `sessionStorage` 时，改用 `history.pushState` 把草稿带过去，由 `assets/booking/entry.js` 转存到 `window.LyctBookingEntryDraft` → `booking-page.js` 的 `loadDraft()`（约 123 行）先读 `LyctBookingEntryDraft`，没有再读 `sessionStorage`。两条路都是同一个 `draft` 对象，所以车型放进 `draft` 就两条路都带得过去。`booking-page.js` 已有 `preferredType`：报价返回后，这款车在可选列表里才选中它（第 625 行附近）。但现在 `preferredType` 只从「刷新后恢复进度」里来，草稿里没有车型。所以要改三处：
   - `book.html` 和 `zh-cn/book.html`（两份各有一套同样的脚本，都要改）：读 `vehicle` 参数，**只认** `GREEN_MPV_7`、`LUXURY_MPV_7` 两个值，其它一律忽略；放进 `initial.preferredVehicle`。
   - `widget.js`：把 `initial.preferredVehicle` 原样带进草稿（`draft.preferredVehicle`）。切换服务类型时清掉它（客人从城际换到接送机，不该再带着跨境车）。
   - `booking-page.js`：没有恢复到进度时，用 `draft.preferredVehicle` 作为 `preferredType` 的初值。沿用第 625 行的保护：不在报价返回的列表里就忽略，照常选第一款。
   - 范围：**只是默认选中**。不改报价、不改提交、不改校验；客人随时可以换车。
   - `book.html` 和 `zh-cn/book.html` 的线路表（现有 `hong-kong-shenzhen` 等 5 条）补上第 3 步的内地线路，比如 `guangzhou-foshan`、`foshan-guangzhou` 等，每条两个方向，城市名用平台能识别的中文名（照现有写法）。澳门 ⇄ 珠海也补上。
   - 测试：`scripts/test-booking-interactions.py` 加用例，覆盖「带车型参数 → 预订页默认选中」「参数无效 → 照常选第一款」「换服务类型 → 车型参数清掉」「`sessionStorage` 不可用、走 `pushState` 那条路时也能默认选中」。

## 预订页的行李提示

预订页行李计数器下面加一行小字：「按 24 寸大箱计。20 寸小箱较多时（比如 6 件），请填 4 并在备注写明件数和尺寸。」英文同义。

原因：极氪 009 卡片写了「20 寸箱 6 件」，客人如果在计数器里直接填 6，平台会拒绝（MPV 上限 4）。提示要告诉客人**具体怎么填**，不能只说「请在备注说明」。不改平台的校验。

## SEO 与 GEO

- `FAQPage`、`Service` 结构化数据按 W3.6 的规则重新生成（`npm run sync:seo`）。结构化数据里的价格必须和页面上看得到的一致。
- `llms.txt`（及 `scripts/llms-template.md`）补一句：跨境和香港市内提供极氪 009 与埃尔法，极氪 009 是纯电豪华 MPV。措辞照口径表写。
- `npm run check:seo`、`npm run test:seo` 通过。

## 交付证据（写进 PR 描述）

1. 截图：英文、中文，1440 和 390 两种宽度，整页长图各一张。
2. 点「选这款预约」后，预订页默认选中对应车型的截图（本机 `?mock=` 模式就行）。
3. 全站车型人数、件数的改前 → 改后对照表（第 0 步的表，补上施工者自己搜出来的）。
4. 新文案交 `ai-legal` 做一次广告用语检查（绝对化用语、贬低他人商品、「在香港少见」这类比较说法有没有依据），结果贴进 PR。
5. `python3 scripts/test-booking-interactions.py` 和 SEO 检查都通过。

## 验收（Claude）

- 一页里跨境、城际两节都清楚；车型是展示加带入预约，不是选车器。
- 页面上没有口径表以外的事实；金额全部来自起价标记；全站没有超过平台上限的人数、件数。
- 评审方结论 0 BLOCKER / 0 NEEDS-FIX。
