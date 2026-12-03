# 2026 品牌改版 + 官网预订 · 需求总表

- 日期：2026-11-30
- 规划与验收：Claude（不写产品代码）
- 施工：Codex、Antigravity（aty）。Cursor 额度用完，暂停。施工方不审自己的代码
- 设计规范：根目录 [`DESIGN-TOKENS.md`](../../../DESIGN-TOKENS.md)
- 平台侧接口：平台仓 `docs/superpowers/specs/2026-11-30-website-booking-intake.md`（下文第 5 节是它的副本，两边冲突时以平台仓为准）

---

## 1. 用户已拍板（2026-11-30）

1. **视觉**：全面换成 2026 新品牌（logo、颜色、字体）。视觉参考 Blacklane 和 Apple。
2. **品牌名**：英文写 `Lyctrides`，中文统一写「光年出行」。公司法定英文名 `LyctRides Car Service Co., Ltd.` 在法律位置保持原样。
3. **首页**：去掉 "Travel with Measure / Service with Manner"，只留品牌语「始终如约 / Always as Promised」，尽量简洁。主图用用户提供的新图，不用仓库里的旧照片。
4. **预订**：客人在首页填需求 → 跳到预订页选车型、看预估价、填信息 → 提交 → 进入平台后台。不在线付款，由客服线下沟通付款。已有企业账户的客户去平台登录下单。
5. **进后台的方式**：**与小程序散客相同**，进入"客户需求中心"，不直接生成订单，客服确认后再转订单。来源标"官网"。
6. **预订类型**：与小程序一样分三类——接送机 / 市内用车 / 包车·跨城。
7. **联系方式**：手机号必填，邮箱选填。
8. **最短提前量**：与平台一致，读平台配置（目前是 2 小时，后台可调），不写死。

## 2. 范围

**做：** 全站换新品牌；首页重做；新建预订页（选车型、填信息、提交成功）；平台新增官网预约接口，并让预约出现在需求中心；用户协议和隐私政策同步修改。

**不做：** 在线支付；网站上的客户账号；自动给客户发短信或邮件（平台规定对客户的通知一律人工发）；企业客户在官网下单（引导去平台）。

## 3. 首页

从上到下：

1. **首屏**（占满一屏）
   - 导航：透明，用反白 logo。英文模式是"方底图形 + 英文"，中文模式是"方底图形 + 中文"；滚动后和子页换彩色版（见 DESIGN-TOKENS 7.1，用户 2026-11-30 拍板）。
   - **文字区**（用户 2026-11-30 拍板：保留旧首页的小标题和介绍句，换新颜色，放左上方）。左对齐，与 logo 左边对齐，不压在人或车上。从上到下三行：
     1. 小标题：`Lyctrides · Since 2018` /「光年出行 · 自 2018」。白色 88%，前面加一条 32px 的金色短线。
     2. 标题：`Always as Promised.` /「始终如约。」，句点用金色。字体用方案 B（用户 2026-11-30 选定）：英文 Cormorant Garamond 500 斜体，中文思源宋体 500，详见 DESIGN-TOKENS 第 4 节。
     3. 介绍句：`LyctAI-driven, premium chauffeur service across Greater China.` /「LyctAI 智能护航，礼遇每一程出行。」，白色 94%。
   - 分段控件：接送机 / 市内用车 / 包车·跨城。
   - 预订框：字段见 4.1；按钮文字为「选择车型 / View options」。
   - 预订框下方一行小字：「提前预约 · 客服确认后安排车辆」/ "Reserve ahead · confirmed by our concierge"。
   - 主图：用户 2026-11-30 提供的图（白天，迈巴赫，司机开门）。照片上叠顶部、底部两条遮罩，外加一条只覆盖左侧文字区的遮罩（DESIGN-TOKENS 第 3 节）。
2. **服务**：4 张卡片，每张一句话加"了解更多 ›"。分别是接送机（`/services/airport.html`）、市内用车（`/services/cityrides.html`）、包车与跨城（`/services/hourly.html`）、企业用车（`/enterprise.html`）。卡片后面放一个"全部服务 ›"文字链接。
3. **车型**：一行展示 4 个代表车型（精英级轿车、豪华级轿车、尊享级 MPV、行政巴士），名称和代表车型取自平台车型目录。末尾放"查看全部车型 ›"。
4. **品牌段**（深夜蓝底，全站唯一的深色品牌区块）：标题「始终如约」，下面是四条原则（沿用现有的准时、安静、保密、承诺文案，换新样式）。
5. **企业客户**：一行讲清楚三件事——月结开票、专属客户经理、成本中心。配两个按钮：「企业开户咨询」（链接 `/contact.html`）和「企业登录 ›」。
6. **页脚**。

**删除：** 旧标题 "Travel with Measure / Service with Manner"、Fleet / Chauffeur 两个链接、"Talk to Us / Explore Solutions"、"Plan your next journey" 三张卡片、首屏底部的覆盖地区那一行。（"Since 2018" 小标题和 LyctAI 介绍句**保留**，见上。）

## 4. 预订流程

### 4.1 首页预订框

| 类型 | 字段（* 为必填） |
|---|---|
| 接送机 | 接机/送机* · 机场*（下拉选择）· 另一端地址*（地址联想）· 日期* · 时间*（接机时填航班落地时间） |
| 市内用车 | 上车地点* · 下车地点* · 日期* · 时间* |
| 包车·跨城 | 半日/全日/跨城* · 上车地点* · 跨城时加目的地*和单程/往返（往返时加返程时间*）· 日期* · 时间* |

- **机场列表**：照搬平台仓 `apps/miniprogram-client/src/utils/airports.ts`（中英文名和坐标）。在官网保存为 `data/airports.json`，文件头注明来源 commit。
- **地址联想**：调用平台已有的 `GET /api/public/client-rates/address-suggestions?keyword=&city=`。输入停顿 300ms 后再请求，至少 2 个字才请求，新请求发出时取消上一个。选中联想结果后记下坐标。
  - 允许直接手填地址（港澳台地址高德覆盖弱），但手填就没有坐标，价格可能变成"需人工报价"。
  - **跨城必须从联想结果里选**，这是平台规定。
- **最短提前量**：从 `GET /api/public/client-rates` 的 `rules.booking.minLeadHours` 读取，比现在更早的时间不能选。如果早于 `suggestedLeadHours`，给一句提示："建议至少提前 N 小时预约"。
- **城市必填**（P1 实现确认）：接口要求 `origin.city` 和 `dest.city`（如有终点）都必须有值。
  - 从地址联想里选的，取结果里的城市；选机场的，取机场所在城市。
  - 手填地址时，输入框旁必须让客人选城市。可以照搬小程序的城市列表（平台仓 `apps/miniprogram-client/src/utils/address-cities.ts`），保存为 `data/cities.json`。
- 点「选择车型」后跳转到 `/booking.html`。行程参数放在 URL 里，这样能分享、能刷新；坐标同时存进 `sessionStorage`。

### 4.2 预订页 `/booking.html`（参考 Blacklane 选车页）

- **顶部摘要条**：起点 → 终点、日期、时间、类型，点"修改"可以就地改（字段同 4.1）。
- **左侧（桌面占 8 列）车型卡**：只列出估价接口返回的可选车型，按平台给的顺序排列。卡片样式见 DESIGN-TOKENS 7.6。
  - 加载中：显示 3 张骨架卡片。
  - 估价接口失败：显示"暂时无法获取价格"、"重试"按钮和客服电话。
  - 卡片可以展开"费用说明"，内容按平台小程序的费用明细口径来（`apps/miniprogram-client/src/pages/vehicle-select/fee-lines.ts`）：只列金额和业务参数（含多少小时、多少公里），不显示单价和系数；跨城注明不含路桥费和停车费；涉及港澳的注明不含口岸费用。
- **右侧（桌面占 4 列，随页面滚动固定）**：
  - 所选车型和价格，注明"最终价格以客服确认为准"。
  - 信息表单（4.3）和「提交预约」按钮。
  - "企业客户？登录平台下单 ›"，链接 `https://www.lyctrides.com/login`。
- **手机**：车型卡竖排，选中后底部出现"继续"按钮，点击滚动到信息表单。

### 4.3 填写信息

| 字段 | 规则 |
|---|---|
| 为谁预订* | 为自己 / 为他人。选"为他人"时，额外填预订人的姓名*、手机号*和邮箱（选填）。客服会联系预订人 |
| 乘车人姓名* | 2–50 个字 |
| 手机号* | 国际区号下拉（默认 +86，常用 +852 / +853 / +886 / +1 / +44 / +65 / +81 / +82），提交时转成 E.164 格式 |
| 邮箱 | 选填，填了就校验格式 |
| 乘客人数*、行李件数* | 超过所选车型上限时给出提示（不拦截） |
| 国内/国际* | 只有接送机时出现 |
| 航班号 | 接机必填，送机选填 |
| 备注 | 选填，最多 500 字 |
| 同意《用户协议》《隐私政策》* | 默认不勾选，两个链接在新窗口打开 |

隐藏字段：防机器人陷阱字段、表单令牌（`GET /api/public/leads/form-token`，沿用官网联系表单的机制）、`clientRequestId`（每份草稿生成一个 UUID v4，存在 `sessionStorage`；网络失败重试时必须复用同一个）。

提交时把页面上显示的价格作为 `displayedTotal` 一起发给后端；页面显示"需人工报价"时传 `null`。后端会重新计算，只要和页面显示的不一致，就返回 409 `PRICE_CHANGED`。不一致包括三种情况：数字变了、数字变成需人工报价、需人工报价变成了数字。页面要按返回的 `status` 和 `total` 更新显示，请客人再确认一次。

**同一手机号限额**：同一个乘车人手机号 24 小时内最多 3 单待处理的预约，超出会返回 400 `TOO_MANY_PENDING`。

### 4.4 提交成功

- 页面显示：预约编号（例如 `WEB202611300001`）、行程摘要、车型、预估价（或"需人工报价"）。
- 说明文字：「客服将尽快通过电话联系您，确认行程和付款方式」。是否承诺具体时限，见第 9 节待确认事项。
- 按钮：「再订一程」「返回首页」，下面列出客服电话、微信、WhatsApp。
- 不自动发短信或邮件。
- 埋点：在 `assets/lyct-events.js` 里加 `reportBookingSubmit`，做法与表单提交的转化上报相同；Google Ads 的转化标签暂时留空。

### 4.5 出错和边界情况

| 情况 | 页面表现 |
|---|---|
| 时间早于最短提前量（400 `LEAD_TIME`） | 时间字段标红，提示"用车时间至少需提前 N 小时" |
| 提交太频繁（429） | 提示"提交太频繁，请稍后再试" |
| 网络失败 | 保留已填内容，可以重试（复用同一个 `clientRequestId`） |
| 路线需人工报价 | 卡片显示"需人工报价"，仍然可以提交；成功页说明价格待客服确认 |
| 价格变化（409 `PRICE_CHANGED`，双向） | 弹出确认："价格已更新为 ¥X"或"该路线需人工报价"，客人确认后重新提交，复用同一个 `clientRequestId` |
| 该手机号待处理预约已满（400 `TOO_MANY_PENDING`） | 提示"该手机号已有待确认的预约，客服会尽快联系您"，并显示客服电话 |
| 表单令牌无效或过期（400 `FORM_TOKEN_INVALID`） | 自动重新领令牌，**等满 3 秒**后再提交一次，复用同一个 `clientRequestId`；还是失败就提示"页面已过期，请刷新后重试"。令牌要在**进入预订页时**就领，不要等到点提交才领（后端会把领到令牌后 3 秒内的提交当成机器人，返回"假成功"并丢弃） |
| 英文模式 | 所有文案都有英文版；车型名和代表车型使用接口返回的英文 |

## 5. 接口约定（平台仓 spec 的副本）

前端统一用相对路径 `/api/public/...` 调用，生产环境经 Cloudflare Tunnel 转到平台，与联系表单相同。

**已有接口，直接用：**
- `GET /api/public/client-rates` → 用其中的 `rules.booking.minLeadHours` 和 `suggestedLeadHours`
- `GET /api/public/client-rates/address-suggestions?keyword=&city=` → `{ places: [...] }`
- `GET /api/public/leads/form-token` → `{ token }`

**新接口 1：`POST /api/public/website-bookings/quote`**（一次返回所有可选车型的估价）

```jsonc
// 请求
{
  "orderType": "CITY_TRIP",            // CITY_TRIP | INTERCITY_TRIP | HALF_DAY_CHARTER | FULL_DAY_CHARTER | AIRPORT_PICKUP_DOMESTIC | AIRPORT_DROPOFF_DOMESTIC | AIRPORT_PICKUP_INTL | AIRPORT_DROPOFF_INTL
  "useTime": "2026-12-05T09:30:00+08:00",
  "origin": { "address": "广州白云国际机场", "city": "广州", "lat": 23.3924, "lng": 113.2988 },
  "dest":   { "address": "广州四季酒店", "city": "广州", "lat": 23.12, "lng": 113.32 },  // 半日/全日包车可省略
  "direction": "ONE_WAY",              // 只有跨城可以用 ROUND_TRIP
  "returnTime": null,
  "lang": "cn"                         // cn | en
}
// 200 响应
{
  "minLeadHours": 2,
  "estimatedKm": 31.6,                 // 可能为 null
  "vehicles": [
    {
      "vehicleType": "ELITE_SEDAN_5",
      "name": "5座精英级轿车",
      "model": "奔驰E级 或同级",
      "maxPassengers": 4,
      "maxLuggage": 2,
      "status": "ok",                  // ok | pending_quote
      "pendingReason": null,           // FAR_FROM_CITY | NO_COVERAGE | null
      "total": 680,                    // pending_quote 时为 null
      "currency": "CNY",
      "feeLines": [ { "kind": "ride", "amount": 680, "param": { "type": "route", "origin": "白云机场", "dest": "四季酒店" } } ],
      "feesExcluded": [],              // 跨城为 ["TOLL","PARKING"]
      "borderNote": false              // 涉及港澳时为 true，显示"不含口岸费用"
    }
  ]
}
```

**新接口 2：`POST /api/public/website-bookings`**（提交预约）

```jsonc
// 请求
{
  "clientRequestId": "3f0b…（UUID v4）",
  "formToken": "…", "hpField": "",
  "orderType": "AIRPORT_PICKUP_INTL", "useTime": "…", "origin": { … }, "dest": { … },
  "direction": "ONE_WAY", "returnTime": null,
  "vehicleType": "ELITE_SEDAN_5",
  "displayedTotal": 680,               // 页面显示的价格；需人工报价时为 null
  "bookingFor": "SELF",                // SELF | OTHER
  "booker": null,                      // 为自己预订时必须显式传 null；OTHER 时填 { "name": "…", "phone": "+86…", "email": null }，email 选填
  "passenger": { "name": "…", "phone": "+8613800000000", "email": null },
  "passengerCount": 2, "luggageCount": 2,
  "flightNo": "CX123", "note": null,
  "lang": "en",
  "consent": { "terms": true, "privacy": true, "version": "2026-12" }
}
// 200（同一个 clientRequestId 重复提交，返回同一份结果）
{ "bookingNo": "WEB202611300001", "total": 680, "currency": "CNY" }
// 409 { "code": "PRICE_CHANGED", "status": "ok", "total": 720 } / { "code": "PRICE_CHANGED", "status": "pending_quote", "total": null }
// 400 { "code": "LEAD_TIME", "minLeadHours": 2 } / { "code": "TOO_MANY_PENDING" } / { "code": "FORM_TOKEN_INVALID" } / 字段校验错误
// 429 请求过于频繁
```

在平台接口上线之前，前端做一个本地模拟层：URL 带 `?mock=1` 时，按上面的格式返回假数据，并覆盖各种错误情况。

## 6. 施工单与顺序

| # | 仓库 | 内容 | 施工 | 评审 | 前置 |
|---|---|---|---|---|---|
| P1 | 平台 | 官网预约接口 + 需求中心接入 | Codex | aty + Claude | — |
| W1 | 官网 | 基础层：样式、字体、Tailwind 预编译、logo 与图标、主图导出 | aty | Codex + Claude | — |
| W2 | 官网 | 首页、预订页、成功页（先接模拟数据，P1 上线后接真接口） | aty | Codex + Claude | W1 |
| W3 | 官网 | 其余页面换新品牌（施工单在 W1 验收后写） | 待定 | — | W1 |
| W4 | 官网 | 用户协议、隐私政策（施工单在 P1 字段定稿后写；ai-legal 预审后再给律师或用户看） | Codex | ai-legal + Claude | P1 |

- 施工单：`docs/superpowers/plans/2026-11-30-W1-foundation.md`、`docs/superpowers/plans/2026-11-30-W2-home-booking.md`。
- **官网改动在整体验收后一次上线**（由用户执行部署）。期间不推 main、不部署，各施工单在各自分支开 Draft PR。
- **P1 带数据库迁移**，按平台规定上线前要用户明确同意。

**上线后冒烟测试：** 在生产环境提交一单测试预约 → 需求中心能看到（来源"官网"）→ 企业微信群收到提醒 → 客服把这条测试需求取消。

## 7. 其他页面（W3，先列要点，施工单后补）

- 所有页面的导航和页脚换成新 logo 和新样式；子页头图换成明亮风格，不再用灰黑遮罩。
- 8 个服务子页统一模板，每页一张专属图。页内"预约"按钮跳到 `/booking.html`，并带上对应类型（接送机页自动选好接送机）。
- 联系方式图标改为单色；替换 3 张带旧 logo 的图片。
- 品牌名全站替换（法定名称除外）。
- 核实或改写"10K+ 企业客户"、"120+ 团队"、"∞ 成本中心"、"300+ 城市"这类数字。
- 联系页改为主要服务企业开户、长包车和活动询价。

## 8. 验收标准（Claude 逐条核对）

- 1440 / 768 / 390 三种宽度截图，中英文两种模式，与 DESIGN-TOKENS 一致；不出现旧颜色和旧字体（grep 结果为 0）。
- 全站不再引用 `cdn.tailwindcss.com` 和 `fonts.googleapis.com`。
- 首屏主图（LCP）在 2400 宽时不超过 350KB；新图片和字体文件都用了新文件名。
- 预订流程：三种类型各走一遍；按 4.5 表格逐项触发出错情况；同一个 `clientRequestId` 重复提交只生成一条需求。
- 只用键盘能完成整个预订；对比度符合 DESIGN-TOKENS 第 3 节。

## 9. 待确认（不阻塞开工）

1. 成功页是否对客人承诺确认时限（现在联系表单写的是"1 个工作小时内"）。
2. 各车型的乘客上限和行李上限，由运营确认（P1 先按 4/2、6/4、18/10 的默认值实现）。
3. 8 个车型需要一套风格统一的车型图。
4. Google Ads 是否为"预约提交"新建一个转化。
5. ~~首页主图原图~~：已收到，放在 `brand/2026/photos/hero-maybach-s680-2026.png`（1966×1311）。如果能拿到 ≥2880px 宽的版本，大屏和 Retina 屏上会更清晰；没有也能用。
