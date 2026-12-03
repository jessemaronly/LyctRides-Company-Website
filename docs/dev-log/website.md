# 官网开发台账

> 新条目加在最上面。格式:`## 日期 | 类型 | commit/动作 | 一句话`,记录 AI 署名。

## 2026-12-03 | 官网 #30 | 预约表单返工

英国号码以 `+44 (0)20` 或 `+44 020` 开头时，预约提交统一写成 `+4420`。回归覆盖逐字输入、整号粘贴、区号表加载失败，以及意大利、挪威、卢旺达号码中的前导零。乘客和行李数字框聚焦时显示整组海军蓝焦点框，电话框加深默认边线，区号搜索取消原生蓝色清除按钮。区号表采用「巴勒斯坦 / Palestine」。Chromium 35 项预约回归和 18 项事件测试通过。记录：Codex。

## 2026-12-03 | 官网 #30 | W2.5 选车台与预约表单

选车台保留八款实车图和各自的渐变色，在图片下集中呈现型号、容量和预估价。表单提交前显示车型与价格。预订人、乘车人均可搜索 245 个国家和地区的电话区号，或直接输入国际号码。乘客、行李支持加减、键盘和直接输入，超过车型容量时可改选车辆。[验收截图](assets/2026-12-03-w25)。记录：Codex。

在 390、768、1440 像素检查中英文布局，另用 Chromium 和 WebKit 复核区号选择、键盘和迟到报价。隔离环境的真实 API 和 PostgreSQL 验证了英国号码、3 位乘客、680 元测试报价及预约落库，全新会话凭专属链接查回行程。未授权广告统计时，浏览器对外域请求为零。

## 2026-12-03 | 官网 #29 | 协议称谓和注册地址复核

隐私政策中文注册地址补齐营业执照原文的「（仅限办公）」。用户协议开头定义「光年出行」「Lyctrides」，正文统一英文品牌拼写，保留法定公司名称。记录：Codex。

## 2026-12-03 | 官网 #28 | 城市选择器支持滚动完整目录

起点和终点保留常用城市置顶，输入搜索词后可滚动全部匹配结果。覆盖桌面滚轮、手机触摸、键盘选末项和重新搜索。记录：Codex。

## 2026-12-03 | 官网 #29 | 恢复首页服务线描、考斯特实拍和礼宾配图

首屏英文副标题按用户定稿替换。四个服务入口复用旧版线描，车队展示丰田考斯特外观实拍。服务准则恢复礼宾接车照片及四枚图标。企业区用机场迎宾照配合三项权益，保留咨询和登录入口，窄屏按标题、图片、权益、入口排列。Chromium 在 1440、768、390 像素下核对了中英文、图片加载、页面宽度和链接；30 项预约交互回归通过。[分区截图](assets/2026-12-03-home-sections) · [手机企业区](assets/2026-12-03-home-sections/390-zh-CN-business.jpg)。记录：Codex。

## 2026-12-03 | 官网 #29 | 隐私政策内的广告统计设置与预约法务返工

按用户最新决定，广告统计默认关闭，访客可在隐私政策第八节单独开启或撤回。首页、预约页和公共页脚均不展示广告提示。撤回会移除已加载的标签，其他标签页正在填写的表单和光标得以保留。拒绝、存储不可用、旧版本同意或从未进入隐私政策时，均可继续预约。私密行程页始终不加载 Google 标签。

按营业执照资料更正中英文注册地址，补充境外接收方及联系方式、监护人预订、取消改期和消费者权利。预约勾选处可直达协议第六节。预订使用 booking@lyctai.com，隐私及商务联系使用 bd@lyctai.com。协议版本为 2026-12，生效日期待上线当天填写，文本待 Claude 复检和用户确认。

合入 #28 的原生磨砂修正。报价先领有效表单令牌，提交仍等待原有最短间隔。回归覆盖恰好四小时与超过四小时的回执。30 项 Chromium 浏览器测试和 18 项埋点测试通过，WebKit 手机视口也核实了跨页撤回。首次访问至完成预约均为零 Google 请求；选择同意后，使用真实标签文件检查的 14 条请求未含测试乘客资料或私密行程令牌。Google Ads 账户的预约专用转化标签仍待配置。[手机隐私设置](assets/2026-12-03-ad-consent/privacy-390-zh-CN.jpg) · [桌面隐私设置](assets/2026-12-03-ad-consent/privacy-1440-en.jpg) · [首页与预约截图](assets/2026-12-03-ad-consent)

记录：Codex。

## 2026-12-03 | 官网 #28 | 复核桌面弹层的原生磨砂

占位文字及边缘流光通过第二轮验收。移除为无头截图添加的主图替代层，机场、城市、地址、日历和时间弹层以实际页面为背景。上线前由用户在真机 Safari 复核。记录：Codex。

## 2026-12-03 | 预订选车台 | 八款实车图、前牌透视与缩放清晰度

用原始拍摄照片还原前牌托，按各车的四角和光线放置新版标志。GL8 围绕轮胎接地点等比缩小 7%，同一画布内的车身面积占比由 49.5% 降至 42.8%；奔驰 V 级为 41.9%。埃尔法顺时针微调 2°，重新居中并补齐车轮接地阴影。八款车共用 5∶3 透明画布，四档 WebP 从各自的 2400 像素无损母版生成。多端素材说明见[车型图片接入](../fleet-images.md)。记录：Codex。

390、768、1440 像素三档分别逐车核对完整车身及展台高度。390 像素三倍屏使用 960 像素图，Chromium 双指放大二倍、四倍分别请求当前车的 1600、2400 像素图。WebKit 独立验证了页面缩放。22 项预订交互和 17 项埋点检查通过；手机尺寸 WebKit 从测试报价切换 GL8、埃尔法后提交并回访，预约号 `WEB202612030047` 已与本地测试库核对。

## 2026-12-03 | 官网 #29 | 同步首页第二轮验收并复测预约隐私

合入 #28 的 `b926331`。21 项预约回归和 17 项埋点测试通过，24 页导航与公共片段一致。用真实 Google 标签检查 33 个请求，均未发现测试用地址或行程标记。记录：Codex。

## 2026-12-03 | 官网 #28 | 桌面首页预订框第二轮验收

占位文字用 400 字重品牌墨色，已填值用 500 字重海军蓝。中英文分别测量实际照片与玻璃合成后的背景，取两个高度和两种语言中最低的对比度。

| 屏宽 | 测试高度 | 占位文字 | 已填值 |
| --- | --- | --- | --- |
| 1440 px | 810、900 px | 4.95:1 | 5.38:1 |
| 1280 px | 800、900 px | 5.00:1 | 5.34:1 |
| 1024 px | 768、900 px | 5.11:1 | 5.43:1 |

细线外层叠加白色和淡金色柔光，桌面入场只走一遍。每隔 50 毫秒对比边框外的像素，两个像素密度下均在动效开始后 900 毫秒测得最亮帧。[一倍屏](assets/2026-12-03-glass/rim-1x.webp) · [二倍屏](assets/2026-12-03-glass/rim-2x.webp)

更正：此前的 WebKitGTK 截图展示的是主图副本。该环境即使在最小测试页上也未能呈现原生背景模糊，因此不作为 Safari 磨砂效果的验收依据。

记录：Codex。

## 2026-12-03 | 官网 #28 | 按 Claude 样稿整合首页预订框与弹层

桌面预订框移到照片下三分之一，短屏紧凑排布以露出开门的手。磨砂材质单独放在背景层，深色字段后增加局部浅色高光。城市、机场、地址、日历和时间面板按所属字段及可用空间定位；从首页和修改行程均可使用键盘选择。入场边光一次、主按钮光晕两次，减少动态效果时关闭。手机三种用车模式保持等高白卡。

在 1440、1280、1024 桌面宽度下分别测中英文，字段标签 / 输入值 / 占位文字的最低对比度依次为 5.01 / 5.44 / 5.74、4.96 / 5.43 / 5.69、4.97 / 5.46 / 5.74。Chromium 与 WebKit 复核桌面弹层与焦点，增加了机场列表向上展开后避让标签及 Escape 返回焦点的回归测试。主图沿用验收通过的 `53ce19a5` 两倍放大版。记录：Codex。

与 #29 的预约改动合并后，21 项预订回归和 17 项埋点测试通过。手机 WebKit 从公网预览完成真实测试报价、提交和查单，预约号 `WEB202612030046` 与测试数据库一致。另以已达待确认上限的测试手机号验证了服务端的重复预约限制。

## 2026-12-03 | 官网 #28 | 首页采用已确认的两倍 AI 超分照片

归档 3932 × 2622 的 FSRCNN 母图，保留 1966 × 1311 修图原片。首页横版和竖版各有四档，共 24 个导出文件。1440 宽二倍屏对应 2880 像素的 AVIF（656,490 字节），390 宽三倍屏对应 1170 像素的 AVIF（140,630 字节）。各档已核对真实像素、sRGB 配置和预加载匹配，并在相同显示尺寸下对比两张脸、开门的手及车标。记录：Codex。

同一套预订页面仅替换主图后，在 HTTP/2、gzip、冷缓存下交替测试三轮。390 × 844 三倍屏模拟 1.6 Mbps、150 ms 时，英文 LCP 中位数为 2.29 → 2.39 秒，中文为 4.02 → 4.12 秒。中文首屏还请求了约 318 KB 的既有字体。1440 × 900 二倍屏在 10 Mbps、40 ms 下，英文主图约 0.70 → 1.46 秒可见，整页 LCP 均为 1.92 秒。独立 Lighthouse 单轮检查中，英文手机 LCP 为 2.29 → 2.20 秒，桌面为 1.70 → 1.74 秒。手机 WebKit 已通过预览入口完成报价、提交和查单。

## 2026-12-03 | 官网 #28 | 首页开门照片提高导出画质

从已确认的 1966 × 1311 母图重新导出 15 个带版本号的资源。桌面 1966 宽 AVIF 为 421,580 字节，手机 896 宽竖裁为 194,929 字节。在相同尺寸下对比母图，桌面 AVIF 的脸部亮度 SSIM 从 0.941 升至 0.971，手部从 0.948 升至 0.973，车标从 0.960 升至 0.974。15 档导出均已验证尺寸、色彩配置和图片候选链接。记录：Codex。

## 2026-12-03 | 官网 #29 | 预约隐私、确认页和客服反馈（待发布）

地址与行程仅在当前标签页传递。旧链接在广告脚本加载前迁移，行程回访页保持同源 CSP。用真实 Google 标签和虚构资料完成首页、修改、提交、复制链接和新浏览器回访，检查 33 个 Google 请求的 URL、请求头与请求体，均未见测试资料。旧网址首次抵达服务器时仍可能出现在既有访问日志中。

中英协议正文和预约同意记录共用 2026-12 版本，沿用原隐私政策的行程保存期限，待法务预检和用户确认。支持大陆手机及带区号固话、航班格式提醒、分类错误提示和本地模拟行程链接。距用车不超过四小时的回执显示 15 分钟联络提示。20 项浏览器回归与 17 项埋点测试通过。1440px、390px 中英文错误及近远时状态均已实测。公网核验与主机待核项见 INFRA.md。记录：Codex。

## 2026-12-03 | 官网 #28 | 首页启用已确认的礼宾开门照片

采用用户确认的 1966 × 1311 精修原片。首页沿用 Claude 方案 C 的预约框和入场动效，以及新版语言、企业登录控件。手机与桌面按可见区域选取适合的图片，保留已选乘客、司机和打开的后车门。记录：Codex。

## 2026-12-03 | 官网 #28 | 首页预约与导航

按方案 C 调整桌面玻璃、移动端白底预约框和渐进动效，24 个公共页头同步语言与登录图标。保留减少动态效果设置。原先四项预约交互修复的浏览器回归通过。主图待用户交付。记录：Codex。

## 2026-12-03 | 预订评审与首页 | 官网 #28、平台 #1729 | 更新玻璃导航与预订入口

首页页头和服务下拉使用烟色玻璃，滚动后及内页切换为浅色。桌面与手机导航均可直接开始预订。缩小首页主标题，保留 `LyctRides, Since 2018` 的大小写，删除预订框下的提示句，保留询价与查单入口。

逐项复核两份 agy 评审。修正默认选车、弱网查单、重复提交及往返日期联动，后台同步客服更改的行程和航班。1440、768、390 像素宽度均实测导航和报价；iPhone 尺寸的 WebKit 通过手机预览地址下单并查回，预约编号与测试库入库记录一致。记录：Codex。

## 2026-12-03 | 手机预览 | 官网 #28 | 开通限时 HTTPS 预览

手机通过专属链接访问本机测试环境。已用 iPhone 视口的 WebKit 从外网入口打开首页，选半日包车，读到报价并看到车图。记录：Codex。

## 2026-12-03 | 预订实测 | 官网 #28、平台 #1729 | 非微信旅客查单与预订图标

六类预订已从浏览器提交并逐笔核对数据库。另走六笔客服报价转单，在新浏览器读回正式订单。补齐海外电话、跨月往返、私密行程回访、旧回执找回和调度字段。使用品牌单色图标优化联系客服、分享和刷新，修正平板选车台裁切。详见[六类旅客实测记录](2026-12-03-booking-journeys.md)。记录：Codex。

## 2026-12-03 | 官网预订 | PR #28 | 人工报价直达 WhatsApp，支持回来继续预订

首页地址无法联想、无可选车型、报价异常和人工报价都可直接打开官方 WhatsApp，预填城市、时间及已选车型等摘要。核对了官网商户二维码对应的目标号码。微信小程序现有客服使用原生按钮，网页暂无已核实的会话直链。保留电话与邮件作为备选。车辆详情图库仅作交互讨论。

网页保留当前标签页内 30 分钟的未提交资料，重新获取报价。人数或行李超出建议容量时，可以改选可容纳的车型；往返预约回执补全返程时间。Chromium 和 WebKit 已验证模拟提交、客服跳转与刷新。记录：Codex。

## 2026-12-02 | 官网预订 | PR #26 后续草稿 | 恢复旧首页主图，重做城市搜索和网页选车台

首页恢复原图 `images/hero.jpg`。首页与修改行程共用双语城市、机场搜索，每次最多 6 项。三种用车方式共用相同的字段位置。选车台复用平台仓 `8c6cd7dd1` 小程序的 8 张透明车图、座位分组与车型光台，网页支持触摸滑动、鼠标及键盘切换，保留乘客资料并同步报价。

已在本地 Chromium、WebKit 实际从首页完成接机、送机、市内、半日、全日、跨城往返共 12 次模拟提交，复核确认页刷新、变价、人工报价、令牌重领及重试。HTTP 测试桩核对了重试的车型、金额和幂等键。双语 10 个屏宽、7 种行程状态共 140 次布局检查通过，仓库交互回归 5 项及埋点测试 17 项通过。记录：Codex。

## 2026-12-01 | 修复 | PR #26 | 预约提交与地址联想

点击提交时固定行程、车型、金额和幂等键，等待令牌及重试期间锁定表单；已离开输入框的联想响应不再抢焦点。Chromium 模拟接口回归 3/3、埋点测试 17/17 通过。记录：Codex。

## 2026-11-30 | 施工 | 分支 feat/w2-home-booking | W2 首页重做 + 预订页与模拟层（叠加于 feat/w1-foundation）

按 `docs/superpowers/plans/2026-11-30-W2-home-booking.md` 与 `specs/2026-11-30-brand-refresh-booking.md` 完成 W2 全部 5 节（目标分支先指 `feat/w1-foundation`，不推 main、不部署）：
- `index.html` 按需求 §3 重写 6 个区块（Plan B 首屏左上方三行文字 + 主图 `<picture>` + 可复用预订框 / 服务 4 卡 / 车型 4 卡 / 深夜蓝「始终如约」品牌段 / 企业客户段 / 统一页脚）；桌面 ≥760px 预订框悬浮底部，手机 <760px 照片与预订框分离并上压 24px。
- 新增 `assets/booking/widget.js`（三类用车切换、北京时间 `+08:00` 提前量校验、无障碍地址联想组合框、`origin.city`/`dest.city` 必填与手填城市选择、草稿写入 `sessionStorage['lyct-booking-draft']`）、`assets/booking/api.js`（5 个公开接口 + 全部 10 种 `?mock=` 场景，含 `token_expired` ≥3 秒重试断言）、`assets/booking/fees.js`（移植自平台仓 `8f20a9b` `fee-lines.ts`，前端不算金额）、`assets/booking/booking-page.js`、`assets/booking/booking.css`、`assets/booking/vehicle-placeholder.svg`。
- 新增 `booking.html`（`noindex`）：顶部摘要与就地修改、左 8 列车型卡（骨架屏 / 重试 / 费用说明展开）、右 4 列信息表单（`SELF` 显式传 `booker: null`、E.164 区号、接机必填航班号、双向 409 `PRICE_CHANGED` 弹窗确认、400 `FORM_TOKEN_INVALID` 自动重领令牌并等满 3 秒重试、同页 `#confirmed` 成功态刷新可恢复）。
- `assets/lyct-events.js` 新增 `reportBookingSubmit({ bookingNo })`（空 label 只推 `dataLayer`），`scripts/test-lyct-events.js` 扩至 17/17 通过。
- 新增 `data/airports.json`（263 机场）与 `data/cities.json`（362 城市），均标注平台仓来源 commit `8f20a9b`。
- 视觉与交互升级（用户 2026-11-30 拍板，同步更新 `DESIGN-TOKENS.md` §6/§7.3/§7.6/§7.7）：首页预订框升级为深色透明 iOS 液态玻璃（无边框底线字段 + 严格单行基线齐平）+ 呼吸果冻滑动切换药丸 + 自研玻璃态月历/15 分钟北京时间刻度/地址联想展开面板；`/booking.html` 升级为 Blacklane 竖版大片车型卡 + 快速切换药丸 + 平铺「服务包含」与点状引导线「费用明细」+ 右侧浅色液态玻璃面板与「为自己/为他人」大卡片单选；并修复 Codex 审出的 4 项问题（首页新草稿换幂等键、首提等令牌满 3 秒、就地修改同步 URL、重报 503 清旧车型禁提交）。记录：Antigravity（aty）
- 视觉二轮精修（v3）：进一步打磨首页 iOS 26 液态玻璃通透度、镜面折射穹顶与呼吸光晕；`/booking.html` 选车区借鉴光年小程序 `vehicle-select` 改版为 3D 悬浮展台（氛围光幕 + 液态玻璃折射滑块选车条 + 呼吸光池 + 26s 慢旋轨道环 + 16:10 圆角悬浮车型相框 + 联动地面投影 + 拉伸档位点 + CTA 流光扫过），Playwright 全链路 E2E、390px 零溢出与 4 项 Codex 回归全部通过。记录：Antigravity（aty）

## 2026-11-30 | 施工 | 分支 feat/w1-foundation | W1 官网基础层完成（Tailwind 预编译、2026 品牌资源、自托管字体、统一导航页脚与主图导出）

按 `docs/superpowers/plans/2026-11-30-W1-foundation.md` 完成全部 8 节（目标分支 `claude/determined-mayer-l889jg`，不推 main、不部署）：
- §1 Tailwind 预编译单独提交（`7d425c2`）：`tailwindcss@3.4.17` + `@tailwindcss/forms@0.5.9` + `@tailwindcss/container-queries@0.1.1`，输出 `assets/tw.css`；22 页删 CDN 与内联 config，16 页 × 2 宽度（1440/390）前后对比一致。
- §2 品牌 SVG 经 `svgo` 压缩至全部 < 4KB（去 width/height 与元数据，保留 viewBox）输出至 `assets/brand/`；根目录补 `/favicon.ico`、`/apple-touch-icon.png`、`/site.webmanifest`。
- §3 `scripts/build-og.py` 生成 1200×630 `assets/brand/og-2026.jpg`。
- §4 新增 `assets/brand.css`（全部 `:root` token + `ly-` 前缀组件）、同步 `tailwind.config.js` 2026 token 并重编 `assets/tw.css`、新增 `brand-preview.html`（`noindex`）。
- §5 自托管 Syne 500/600 与 Albert Sans 400/500/600（latin + latin-ext woff2 + OFL 许可）至 `assets/fonts/`，22 页加 preload 并移除全部 Google Fonts 外链。
- §6 新增 `partials/nav.html`、`partials/footer.html`、`assets/brand-nav.js` 与幂等同步脚本 `scripts/sync-partials.js`（连跑两次 0 diff）；首页 `data-nav="over-hero"` 滚动 >8px 切换米白与彩色 logo，语言切换同步切换 `nav-en-*` / `nav-cn-*`；原样保留 `<!-- BEIAN:start -->…<!-- BEIAN:end -->` 与法定名称。
- §7 22 页 `<head>` 统一 favicon/manifest/theme-color/`og:image`/`twitter:image`/JSON-LD（`name: "Lyctrides"`、`legalName` 不变）。
- §8 `scripts/build-hero.py` 导出 `assets/img/hero-2026-{1966,1600,1200}.{webp,jpg}`（不放大；1966 WebP 294.8KB ≤ 300KB，JPEG 432.9KB ≤ 450KB）。
- W1.1 返工：标题字体改方案 B（删 Syne → 自托管 Cormorant Garamond 500/500i/600 + 思源宋体 500 全部 102 个 `unicode-range` 切片，价格数字改 Albert Sans 600，`h3` 保持 `--font-body`，23 页 preload 改为 Cormorant 500i + Albert Sans 400）；滚动后导航米白透明度 `80% → 92%`；重编 `assets/tw.css` 清理 10 个未用类；`brand-preview.html` 补「标题样式」一节。
- 验证：三条必填 grep 均为 0；`syne` 残留 0；`brand-preview` 中文按需下载 8 个 `noto-serif-sc` 切片（英文 0 个）；`sync-partials.js` 与 `build-css.sh` 均幂等；23 页 `pageerror = 0`；`node scripts/test-lyct-events.js` 13/13 通过。记录：Antigravity（aty）

## 2026-11-30 | 规划 | 分支 claude/determined-mayer-l889jg | 2026 品牌改版 + 官网预订：规则、设计系统、施工单

用户拍板：
- 全站换 2026 新品牌（marketing 仓 `d9f9a5e`）。英文品牌名改写 `Lyctrides`，中文统一「光年出行」；法定名称 `LyctRides Car Service Co., Ltd.` 不改。
- 首页只留「始终如约 / Always as Promised」和预订框，主图用用户新提供的图。
- 官网开放散客预约：进平台需求中心，来源为官网，与小程序散客相同；显示预估价，不在线付款。
- 视觉参考 Blacklane 和 Apple。
- 分工：Claude 只做规划和验收；Codex、Antigravity 施工；Cursor 额度用完暂停。

本条改动：
- 重写 `DESIGN-TOKENS.md`（新颜色、字体、组件、logo 用法，对比度逐项核算过）。
- 更新 `CLAUDE.md` / `AGENTS.md` 的品牌红线：旧的"只用黑白两色""只写 LyctRides"作废。
- 品牌原件复制到 `brand/2026/`。
- 新增需求总表 `docs/superpowers/specs/2026-11-30-brand-refresh-booking.md`，以及施工单 W1（基础层）、W2（首页 + 预订页）。
- 平台侧的接口规格在平台仓 `docs/superpowers/specs/2026-11-30-website-booking-intake.md`。

未改任何页面代码。记录：Claude

## 2026-07-28 | Google Ads | 后台暂停 Campaign #1 | 零真实询盘，停止付费投放

Google Ads 账户 `704-561-4847` 的唯一广告系列 `Campaign #1` 已由“已启用”改为
“已暂停”，后台复核账号总日预算为 `US$0.00/天`。停投前数据（2026-07-13 至 07-27）：
展示 2,277、点击 41、费用 US$50.10；Google 显示的 2 次转化受旧“访问 contact 页面”
假转化污染，业务侧确认无真实询盘。历史数据、Google tag 与真实表单埋点保留。记录:Codex

## 2026-07-21 | 埋点 | 分支 feat/conversion-label | 填入 Contact Form Submit 的 conversion label,转化正式开始上报

Google Ads 里新建转化操作 **Contact Form Submit**(Claude 代操作):
类别=提交潜在客户表单 / 创建方式=**手动(添加代码)** / 计数=**仅一次** / 价值=固定 1 USD /
点击型时间窗 90 天 / 归因=以数据为依据。
⚠️ 创建方式必须选「手动」——选「自动」就是让 Google 自己猜转化条件,账户原来那个
"跟踪访问 contact.html 页面"的假转化正是这么来的。

label `wXdTCKHogdQcEIudtp9E` 已填入 `assets/lyct-events.js` 的 LABELS.leadForm
(逐字符比对过 Google 给的 send_to)。至此表单提交会真实上报到 Google Ads。
phone / email 两个 label 仍为空(未建对应转化操作),按设计只 push dataLayer 不调 gtag。

`node scripts/test-lyct-events.js` → 13/13(填入真实 label 后仍全绿,印证上一轮
CodeRabbit 提的解耦修复有效)。记录:Claude(Opus 4.8)

## 2026-07-21 | 埋点 | 分支 feat/conversion-tracking | 真转化跟踪:表单提交成功 + tel/mailto 点击

**根因**:Google Ads 账户唯一的转化动作 `Submit lead form` 实际定义为「访问了以
www.lyctai.com/contact.html 开头的页面」——跟的是**浏览联系页**不是提交表单。导致后台
显示 1 次转化、实际零询盘;另一个 `Lead form - Submit` 恒为 0(从没配过 lead form)。
等于账户**没有任何真实转化跟踪**,加预算=盲投。

**改动**:新增 `assets/lyct-events.js`(复用 head 里已装的 gtag AW-18319511179,
不重复加载);contact.html 表单 fetch 成功回调里调 `LyctTracking.reportLeadForm(data)`,
**放在 .catch 之前**——提交失败走 catch 不会误计;leadNo 作 transaction_id 去重。
全站 tel:/mailto: 点击用 document 事件委托上报。21 个页面在 premium-motion.js 引用旁
挂了 script(每页 1 次,无重复;index-standalone.html 是他人未跟踪 WIP,已排除)。

⚠️ **conversion label 待填**:`LABELS` 三个键当前为空字符串,此时只 push dataLayer、
**不调 gtag**(设计如此,防止 label 未配就误报)。要在 Google Ads → 目标 → 转化 →
创建转化操作 → 网站 → 手动添加代码,拿 `send_to: 'AW-18319511179/xxxx'` 里斜杠后那串填入。

**验证**:`node scripts/test-lyct-events.js` 13 项全过(label 空不调 gtag / 填后
send_to 正确 / 无 leadNo 不崩 / 普通链接不误报 / gtag 缺失(广告拦截插件)静默降级
不影响表单提交)。测试随 PR 提交进仓库,可复跑。
⚠️ 未做浏览器端到端验证(Python 3.14 http.server 起不来);合并前建议真机点一次表单看
Google Ads 转化后台。

**审查后返工**:独立 review(sonnet,只读)无 BLOCKER。据其意见改两处——
(1) 脚本原名 `conversion-tracking.js` 会被 uBlock/AdGuard 按路径关键词整体屏蔽,
连降级逻辑都跑不到,改名 `assets/lyct-events.js`(品牌前缀+中性词,避开通用规则);
(2) 测试原本只在 /tmp 跑完即弃,补提交为 `scripts/test-lyct-events.js`。

**已排除、别再查**:官网语言检测是好的(全站 12 页默认 lang="en" + navigator.language
检测,实测 en-US 浏览器清 localStorage 后渲染英文;曾误判"英文流量落中文页",根因是自己
浏览器存着 lyct-lang=zh-CN);表单 API 通路是好的(/api/public/leads 反代正常,GET 探测
返回 NestJS 格式 404 而非 nginx HTML)。零询盘的真实原因是 21 个点击样本量太小
(B2B 期望询盘 0.2~0.6 个)+ 6 个 sitelink 曾因缺 www 全部拒登。记录:Claude(Opus 4.8)

## 2026-07-17 | 修复批 | 工作区未提交 | Claude 二审 10 bug + 高价值建议批次
Claude(Opus 4.8)五维度审查确认项施工:article 第三处 bodyHtml 裸 || 与 prev/next slug 键对齐、careers/news 脏数据守卫+try/catch、全站导航断点 md→lg(22 页含汉堡/登录/移动菜单)、页脚补 CityRides(22 页)、coverage 顶导误高亮、contact/careers 输入框 16px+44px、轮播多指 pointerId+reduced-motion 不自动播、privacy/terms 删 Material Symbols 死外链、移动菜单 safe-area、面包屑两款统一(services/coverage)、sitemap 补 privacy/terms、首页 hreflang 对齐 sitemap、foundation-bg.jpg PNG 伪装转正 1.85MB→277KB+hero preload。记录:Kimi

## 2026-07-17 | 修复批 | 工作区未提交 | E1 返工 + G1 对比度批次
airport-rail.html lang-en 正文补漏 2 处 driver→chauffeur(grep -i 全文件 0 残留);G1 小标签对比度统一提亮:14 页 305 处 text-[#0A0A0A] /35→/55、/40 /45→/60(净增核验 86→391,恰 305),DESIGN-TOKENS.md 透明度档同步并注明 2026-07-17 决策。记录:Kimi

## 2026-07-17 | 修复批 | 工作区未提交 | A/B/C/D/E/F 六类 23 项全站修复
表单校验与提交态(contact/careers)、JS 潜伏崩溃与语言冻结(article/news)、11 文件死代码清理、3 页语言初始化归一、全站 scroll-padding/移动菜单统一(动态 top+flex+锁滚+Esc)/深色焦点环/skip link/版权双语/hero-signature 铺 16 页、driver→chauffeur 59 处、移动菜单补覆盖城市+公司动态+登录入口。23 文件改动,未 commit,留待审阅验收。记录:Kimi

## 2026-07-15 | 制度建立 | 台账自此强制维护
近期状态(补记):新闻卡片图片封面(43783c9)、机场/高铁礼宾上线文章、备案内容调整(BEIAN-CONTENT-CHANGES.md)。工作区当前有未提交 WIP(约 7 个文件,归属原轨道,勿覆盖)。记录:Claude
