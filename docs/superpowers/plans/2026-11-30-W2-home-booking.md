# W2 · 首页 + 预订页 施工单

- 施工：**Antigravity（aty）** ｜ 评审：Codex + Claude（验收）
- 需求：[`specs/2026-11-30-brand-refresh-booking.md`](../specs/2026-11-30-brand-refresh-booking.md) 第 3、4、5 节 ｜ 规范：[`DESIGN-TOKENS.md`](../../../DESIGN-TOKENS.md)
- 前置：W1 已验收。从 W1 的分支（或 W1 合并后的 `claude/determined-mayer-l889jg`）切出 `feat/w2-home-booking`，Draft PR 提到 `claude/determined-mayer-l889jg`。**不推 main，不部署。**
- 平台接口（P1）可能还没上线：先接模拟层（`?mock=…`）开发，P1 上线后去掉对模拟层的默认依赖。

## 任务

### 1. 首页 `index.html` 重做
- 按需求第 3 节的六个区块重写。旧首页的大段内联 `<style>` 中已经用不到的部分要删掉；新样式只用 `brand.css` 的组件和 Tailwind token。
- **首屏**
  - 主图：用 `<picture>` 引入 W1 导出的 `hero-2026-*`，加 `fetchpriority="high"` 并 `preload`。**不要用仓库里的旧照片。**
  - 遮罩只用 `--lyct-scrim-top` 和 `--lyct-scrim-bottom`。
  - 布局以 Claude 用真实主图验证过的概念稿为准：[`specs/assets/2026-11-30-hero-concept-v2.jpg`](../specs/assets/2026-11-30-hero-concept-v2.jpg)。上半张是中文模式，下半张是英文模式。
    - ⚠️ **用户 2026-11-30 改了首屏文字区**，以本条和需求总表第 3 节为准，概念稿 v2 里居中的品牌语已过时：
      - 文字区三行（小标题 / 标题 / 介绍句），**左对齐放在左上方**，与导航 logo 左边对齐。
      - 标题字体：**方案 B**（用户 2026-11-30 选定）。英文 Cormorant Garamond 500 斜体，中文思源宋体 500、字距 0.12em。效果见 `specs/assets/2026-11-30-hero-type-b.jpg`，规格以 DESIGN-TOKENS 第 4 节为准。
      - 小标题前的金色短线宽 32px、高 2px。小标题用 Albert Sans 500、13px、白色 88%。介绍句用 Albert Sans 400、19px、白色 94%。
    - **桌面（≥ 760px）**：
      - 文字区 `left` 与 logo 对齐（48–56px），从顶部约 23vh 开始，最大宽度约 620px。**不要压在人或车上**：这张图的乘客、司机、车尾在画面中部偏右。
      - 叠加 `--lyct-scrim-left`，保证白字在树叶上能看清。
      - 分段控件和预订框贴近首屏底部，居中。
      - 主图 `object-position: 50% 60%`。
    - **手机（< 760px）**：照片和预订框分开，参考 Blacklane 手机版。
      - 照片区高约 `62svh`，`object-position: 70% 50%`，以司机为中心。文字区在照片上部，左右各留 20px。
      - 预订框放在照片下方的米白底上，向上压住照片底边 24px。
      - 分段控件放在预订框顶部，用米白底的样式（DESIGN-TOKENS 7.3）。
      - 原因：手机上预订框高约 360px，叠在照片上会把人全部挡住（已实测）。
    - 照片上的文字加 `text-shadow: 0 1px 14px rgba(0,10,30,.35)`；logo 不加。
    - 概念稿只看布局；颜色、字号等细节以 DESIGN-TOKENS 为准。预订框下方那行小字以需求总表第 3 节为准。
- 预订框是一个可复用组件（任务 2），首页和预订页共用。
- SEO：`<title>` 改为「光年出行 Lyctrides｜始终如约 · 商务用车预约」（英文版同义）。meta description 和 `h1` 都要有，`h1` 就是品牌语。

### 2. 预订框组件 `assets/booking/widget.js`
- 三个类型、各自的字段、联想规则、提前量规则，全部按需求 4.1。
- **时区**：用车时间一律按北京时间（`+08:00`）理解和提交，不管访客浏览器在哪个时区。日期最早可选到 `now + minLeadHours`。
- 日期和时间先用原生 `<input type="date">` / `<input type="time">`，统一套上 `ly-field` 样式。
- 地址联想做成无障碍组合框（`role="combobox"` 加 `listbox`），支持上下键选择和回车确认。
- 点「选择车型」时先校验。通过后跳转：`/booking.html?t=<orderType>&at=<useTime>&o=<起点>&d=<终点>&dir=…&rt=…`。坐标存进 `sessionStorage`，键名用 `lyct-booking-draft`。

### 3. 预订页 `booking.html`（新增）
- 布局、各种状态、手机版，按需求 4.2–4.4。成功状态直接在同一页切换显示，并更新 URL 的 hash（`#confirmed`）。刷新成功页时，从 `sessionStorage` 恢复显示内容。
- 车型卡按 DESIGN-TOKENS 7.6。车型图路径为 `images/vehicles/<vehicleType>.webp`，没有图时用统一的车辆剪影 SVG（`assets/booking/vehicle-placeholder.svg`）。
- 费用说明：把平台仓 `apps/miniprogram-client/src/pages/vehicle-select/fee-lines.ts` 的展示规则移植到 `assets/booking/fees.js`，在文件头注明来源 commit。如果 P1 接口直接返回 `feeLines`，就只做格式化。**前端不计算任何金额。**
- 表单：字段和校验按需求 4.3。手机号统一转成 E.164。表单令牌从 `GET /api/public/leads/form-token` 获取。`clientRequestId` 每份草稿生成一次，存在 `sessionStorage`。
- 出错和边界情况：按需求 4.5 的表格逐条实现。
- `<meta name="robots" content="noindex">`，不加进 sitemap。
- 提交成功后调用 `LyctTracking.reportBookingSubmit({ bookingNo })`。在 `assets/lyct-events.js` 里新增这个方法，标签为空时只推 `dataLayer`、不调用 gtag，做法与 `reportLeadForm` 相同。同时补测试 `scripts/test-lyct-events.js`。

### 4. 接口层 `assets/booking/api.js`
- 封装 5 个接口：
  - `rules()` → `GET /api/public/client-rates`
  - `suggest()` → 地址联想
  - `formToken()` → 表单令牌
  - `quote()` → 估价
  - `submit()` → 提交预约
- 请求和返回的格式**严格按需求第 5 节**。
- **模拟层**：URL 带 `?mock=<场景>` 时不发真实请求。场景包括：
  - `ok`：三种类型都有合理的车型和价格
  - `pending`：部分车型需人工报价
  - `price_changed`：提交时返回 409，价格从数字变成另一个数字
  - `price_to_pending`：提交时返回 409，`status` 为 `pending_quote`、`total` 为 `null`
  - `pending_to_price`：页面显示需人工报价，提交时返回 409，`status` 为 `ok`、带具体价格
  - `too_many`：返回 400 `TOO_MANY_PENDING`
  - `lead_time`：返回 400
  - `throttled`：返回 429
  - `error`：网络失败
  - `token_expired`：第一次提交返回 400 `FORM_TOKEN_INVALID`。期望页面自动重新领令牌，**等满 3 秒**后用同一个 `clientRequestId` 重试一次。模拟层要断言重试和重新领令牌之间间隔 ≥3 秒
- 所有文案中英双语。英文模式请求接口时带上 `lang: "en"`。

### 5. 数据
- `data/airports.json`：从平台仓 `apps/miniprogram-client/src/utils/airports.ts` 转换而来，保留三字码、城市、中英文名和坐标。文件头注明来源 commit。

## 不要做
- 不改其他页面（W3）。
- 不在前端计算、拼接或"修正"任何金额，只显示接口返回的值。
- 不自动给客人发短信或邮件，也不调用任何发送类接口。

## 交付
- 一个 Draft PR，目标分支 `claude/determined-mayer-l889jg`。PR 描述附上：
  - 1440 / 768 / 390 三种宽度 × 中文 / 英文两种模式的截图：首页、预订页（加载中 / 已加载 / 已选车 / 需人工报价 / 各种错误）、成功页；
  - 只用键盘走完一单的录屏或逐步截图；
  - 浏览器控制台没有报错的证明。
- 在 `docs/dev-log/website.md` 顶部补一条记录，并署名。
- P1 上线后，另开一个小 PR：去掉默认的模拟数据，用真实接口把三种类型各走一遍，并把需求中心里看到的结果截图附上。
