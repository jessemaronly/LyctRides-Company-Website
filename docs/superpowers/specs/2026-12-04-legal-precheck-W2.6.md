# 法务预检报告 · W2.6 用户协议、隐私政策中性措辞

- 被审文件：PR #40 分支 `codex/google-seo` 的 `3fc70cb`。范围是 `terms.html`、`privacy.html`、`contact.html`、`holding.html`、`services.html`、`scripts/seo-pages.json`，以及生成的 `zh-cn/` 页面。
- 审查时间：2026-12-04 ｜ 类型：网站对外法律文本
- 对照：施工单 `docs/superpowers/plans/2026-12-04-W2.6-legal-neutral-wording.md`；平台仓 `docs/legal/company-facts.md`（黄金事实）、`docs/legal/risk-register.md`（风险库）
- 施工：Antigravity ｜ 审查：Claude（按 legal-review 流程）

## 结论：改后可发

共 0 个 BLOCKER、2 个 NEEDS-FIX、3 个 NICE-TO-HAVE。

施工单的硬性要求都已做到：否定性自我限定和平台、中间商说法已清零；第六节「责任与不可抗力」整段加粗；黄金事实一个字没动。

## 🟡 NEEDS-FIX（须改）

### 1. [LR-030 / 新增 LR-054] 隐私政策承诺「已与合作伙伴签署书面委托处理协议」，目前找不到依据

- **原文（中）**：「对于受托执行行程的合作伙伴，我们与其签署书面协议，明确约定委托处理的目的、期限、处理方式、个人信息种类及安全保密义务」
- **问题**：
  - 平台仓的供应商协议流程里，没找到个人信息委托处理或数据保护条款。
  - 平台仓小程序第三方共享清单草稿（`docs/legal/miniprogram-client-third-party-sharing-review-draft.md`）对合作伙伴的定位还写着「待法务完成角色认定」：如果合作伙伴自己决定怎么处理乘车人信息，就是独立处理者，而不是受托方。按《个人信息保护法》第 23 条，提供给独立处理者需要告知接收方名称并取得单独同意。
  - 隐私政策写了做不到的承诺，比不写更危险：一旦被投诉，这句话就是证据。
- **建议二选一**：
  - **做法 A（推荐）**：在供应商协议里补「个人信息委托处理与保密」条款，已签约的供应商补签一份。补完之后，现在这句话就可以保留。
  - **做法 B（先上线用）**：改成能兑现的说法。
    - 中：「我们要求接收上述信息的合作伙伴仅为完成本次行程使用这些信息，履行保密和个人信息保护义务，不得用于其他目的，不得向无关第三方披露。」
    - 英："We require partners who receive this information to use it only to complete the trip, to keep it confidential and protect it, and not to use it for any other purpose or disclose it to unrelated third parties."
- **另外**：官网和小程序对合作伙伴的定位（受托方还是独立处理者）必须一致，这一点建议请律师确认。

### 2. [LR-022] 免责条款把「误机、误车」列为不承担的间接损失

- **原文（中）**：「在法律允许的范围内，我们不对误机、误车、商业机会损失等间接损失承担责任。」
- **问题**：
  - 我们做接送机，因为我方原因迟到导致客人误机，属于可以预见的直接损失，很难算作间接损失。
  - 《民法典》第 497 条规定，格式条款不合理地免除提供方责任的，该条款无效；对个人旅客还适用《消费者权益保护法》第 26 条。
  - 把「误机」写进免责条款，客人读到会觉得我们迟到了也不管，和品牌承诺冲突。
- **建议改为**：
  - 中：「在法律允许的范围内，我们不对商业机会损失等间接损失承担责任。」
  - 英："To the extent permitted by law, we are not liable for indirect losses such as lost business opportunities."
- **理由**：删掉「误机、误车」两个例子后，条款仍然有效，风险明显下降。

## 🟢 NICE-TO-HAVE（可优化）

### 3. 第六节中英文免责范围不一致

- 中文写「对由此造成的延误或未能按原计划履约**不承担违约责任**」，英文写 "we are not liable for **losses caused by such events**"，英文范围更宽。
- 建议英文对齐中文："we will not be liable for the resulting delay or for not performing as originally planned."

### 4. 告知司机信息的时间点

- **原文**：「行程确认时，我们将向您告知本次服务的司机姓名、车牌号及联系电话。」
- 客服确认行程时，司机不一定已经安排好。
- 建议改为：「司机和车辆安排好后、用车前，我们将向您告知司机姓名、车牌号及联系电话。」英文同步。

### 5. 第四节写了「车次」，第二节和预约表单只收集航班号

- 第四节写「航班或车次信息」，第二节「我们收集的信息」只列了航班号，官网预约表单也没有车次字段。
- 建议第四节改为「航班号」；如果客服会另外收集车次，就在第二节补上。

## 已核对、无问题

- **否定句清零**：施工单第五节的搜索命令，在根目录和 `zh-cn/` 的 9 个文件里 0 处命中。
- **平台、中间商说法清零**：协议和隐私政策两页搜索「协调、统筹、撮合、平台、供应商、coordinate、platform、supplier」，0 处命中。
- **黄金事实**：以下内容在两页中的出现次数和改动前一致，内容逐字未动：
  - 「光年（广州）汽车服务有限责任公司」、`LyctRides Car Service Co., Ltd.`
  - 中文住所「广州市天河区儒林大街后园路38号106房K341（仅限办公）」及英文地址
  - `booking@lyctai.com`、`bd@lyctai.com`
- **生成与检查**：
  - `npm run check:seo` 通过，`git diff --check` 通过。
  - 依次运行 `sync:partials` 和 `sync:seo` 后，工作区 0 处变化。
- **版本号**：协议和隐私政策页头、预约页同意版本号都是 `2026-12.2`（还没上线过，按施工单不用升）。
- **浏览器检查**（Node 版 Playwright）：
  - 中英文协议都有第六节「责任与不可抗力」，带 `id="liability"`，整段加粗。
  - 隐私政策 11 节齐全。
  - 预约页仍是两个勾选框，链到协议和隐私政策。
- **没跑的**：完整的 `python3 scripts/test-booking-interactions.py` 需要 Python 版 Playwright，审查环境没有。施工方或合并前请在本机跑一次。
- **营销页的口径**：`contact.html` 两条 FAQ、`holding.html`、`services.html` 的改写符合施工单，没有否定句，也没有新编数字。

## 需要补充的黄金事实 / 待人工确认

- 供应商协议里有没有个人信息委托处理和保密条款（NEEDS-FIX 第 1 条）。
- 合作伙伴在《个人信息保护法》上的角色：受托方还是独立处理者。需要和小程序隐私政策统一，建议请律师确认。

## 复检 · 提交 `acb012b`（2026-12-04）

### 结论：可以合并

上次的 2 个 NEEDS-FIX 和 3 个 NICE-TO-HAVE 都已按建议改好。合并前还差一步：在本机完整跑一遍预约交互测试（见「测试」）。

本次只改了 `terms.html`、`privacy.html` 和脚本生成的两个 `zh-cn/` 页面，共 10 行。

| # | 问题 | 结果 |
|---|---|---|
| 1 | 隐私政策第四节承诺「签署书面委托处理协议」 | 已按做法 B 改写，中英文一致；中文标题改为「为完成行程提供的信息」 |
| 2 | 免责条款列了「误机、误车」 | 中英文都已删除 |
| 3 | 英文免责范围比中文宽 | 已对齐中文 |
| 4 | 告知司机信息的时间点 | 中英文都改为司机和车辆安排好后、用车前 |
| 5 | 第四节写了「车次」 | 中英文都只写航班号 |

### 检查结果

- 本次新增的搜索（`误机|误车|签署书面协议|车次|train number|written agreement|missed flights`），在根目录和 `zh-cn/` 的协议、隐私政策页：0 处命中。
- 施工单第五节的两条验收搜索：仍是 0 处命中。
- 黄金事实：
  - 4 个页面里，公司中英文名称、中文住所、`booking@`、`bd@`、版本号 `2026-12.2` 的出现次数和 `3fc70cb` 完全一致。
  - 改动的行里没有地址、邮箱或电话。
- 生成：
  - `npm run check:seo` 通过，`git diff --check` 通过。
  - 依次重跑 `sync:partials` 和 `sync:seo` 后，工作区 0 处变化。
- 浏览器检查（Node 版 Playwright）：
  - 四个页面都只显示新文，旧句子一句都没有出现。
  - 协议第六节「责任与不可抗力」仍然整段加粗。
  - 协议共 9 节，隐私政策共 11 节。

### 测试

- 施工方只跑了 `test_booking_mail_and_consent_links` 一条，结果通过。法律页的断言（新责任条款标题有且只有一个）就在这一条里。
- W2.6 的两个提交没有改预约代码。但 PR #40 之前的提交改过 `book.html`、`assets/booking/booking-page.js`、`assets/booking/trip.js`，所以**合并前要完整跑一次** `python3 scripts/test-booking-interactions.py`，全部通过才合并。

### 完整测试结果（2026-12-04）

施工方和 Claude 各在 `acb012b` 上完整跑了一遍 `python3 scripts/test-booking-interactions.py`（共 56 条）。Claude 另在 `main`（`b28e7b0`）上跑了一遍做对照。

| 测试 | 施工方 | Claude · #40 | Claude · main | 判断 |
|---|---|---|---|---|
| `test_booking_navigation_starts_a_new_itinerary` | 失败 | 失败 | 通过 | **#40 引起，测试过时**。#40 把导航「预订」改为指向公开页 `/book.html`，测试还在等 `/booking.html`。把这两处网址改对后，整条测试通过，功能正常 |
| `test_mobile_keyboard_keeps_address_suggestions_and_concierge_reachable` | 英文失败 | 中英文都失败 | 中英文都失败 | **`main` 上本来就失败**，不是 #40 引起的。#39 当天加的测试，卡在第一步：模拟弹出键盘后，地址框不在可见区域内。是测试环境问题还是真机问题，另行核查 |
| `test_stepper_limits_keyboard_capacity_and_focus` | 报错 | 通过 | 通过 | 施工方机器上偶发，Claude 复现不出来 |

结论：#40 合并前只需要把导航测试里的两处网址改成 `/book.html`，再完整跑一遍。剩下的移动端键盘测试不挡 #40，单独跟进。

**已修（`8620f70`）**：施工方只改了这两行，导航测试通过；完整测试 56 条只剩移动端键盘那一条（`main` 上本来就有）。Claude 复跑导航测试通过，`check:seo`、`git diff --check` 通过。#40 可以合并。

### 新发现 · NICE-TO-HAVE（不挡合并）

隐私政策第四节的括号里还写着「我们委托的合作伙伴」，英文是 "our entrusted partners"。

- 现在不再承诺签了书面协议，这几个字风险很小。
- 建议等律师认定合作伙伴的角色时一起处理，不用现在再改一轮：
  - 如果认定为受托方，原文就是对的。
  - 如果认定为独立处理者，第四节本来就要按《个人信息保护法》第 23 条重写，并把版本号升到 `2026-12.3`。

### 提醒

#40 合并上线后，`2026-12.2` 就算上线过了。以后再改协议或隐私政策的正文，`LEGAL_VERSION` 都要升到 `2026-12.3`。

## 边界声明

本报告是决策支持，不替代执业律师。合作伙伴的个人信息处理角色认定，建议上线前请外部律师看一眼。
