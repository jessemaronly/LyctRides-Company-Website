# 英文地址实测

2026-12-04。在本机运行 en-US 浏览器，经 SSH 测试通道调用生产服务器内存中的候选地址查询函数，使用真实上游及地点。每端按施工单顺序录入全部 30 词。桌面首次查询，手机使用同一服务实例已建立的缓存。输入事件到首次结果绘制按浏览器时钟计时；排名按香港补充返回后的可见前五条核对。每次搜索只测一次。

首批结果 p90 为桌面 449 ms，手机 207 ms。两端香港 10/10、内地 14/16 和澳门 3/4。缺失地点为深圳会展中心福田馆、港珠澳大桥珠海口岸、澳门威尼斯人。运营地标表仍为空。

| 城市 | 英文词 | 前五命中 | Chromium / WebKit 首现毫秒 | 桌面前五名称 |
| --- | --- | --- | ---: | --- |
| 香港 | Harbour City | 命中 | 552 / 172 | VIVAIA HARBOUR CITY · Harbour City Hogan · 海港城(南门) · HARBOUR CITY · 海港城海运大厦露天广场 |
| 香港 | IFC Mall | 命中 | 422 / 171 | Apple ifc mall · 香港ifc商场二期停车场 · 香港ifc商场 · IFC Mall · IFC Mall (Hong Kong Station) |
| 香港 | Hong Kong Convention and Exhibition Centre | 命中 | 351 / 169 | 香港会议展览中心博览道地下停车场 · 香港会议展览中心(港湾道入口) · 香港会议展览中心新翼 · Hong Kong Convention and Exhibition Centre · 香港会议展览中心 |
| 香港 | The Peninsula Hong Kong | 命中 | 295 / 168 | The Peninsula Hong Kong Hotel fountain · 香港半岛酒店 · 半岛酒店(公交站) · THE PENINSULA HONG KONG · 半岛酒店,弥敦道(公交站) |
| 香港 | Kai Tak Cruise Terminal | 命中 | 222 / 168 | 启德邮轮码头 · Kai Tak Cruise Terminal Car Park 2 · Kai Tak Cruise Terminal Car Park 1 · Kai Tak Cruise Terminal · 启德邮轮码头公园 |
| 香港 | Rosewood Hong Kong | 命中 | 442 / 171 | 香港瑰丽酒店 · ROSEWOOD HONG KONG · Rosewood Hong Kong (Other Name) · CARLYLE & CO. |
| 香港 | Hong Kong West Kowloon Station | 命中 | 298 / 168 | Hong Kong West Kowloon Station Redemption Centre · Hong Kong West Kowloon Station Car Park · Hong Kong West Kowloon Station · Hong Kong West Kowloon Station · 香港西九龙站停车场 |
| 香港 | Pacific Place | 命中 | 434 / 244 | 太古广场停车场 · 太古广场3座 · 太古广场2座 · One Pacific Place · PACIFIC PLACE |
| 香港 | 1 Austin Road West | 命中 | 294 / 178 | 柯士甸道西(公交站) · SORRENTO · 君临天下 · Automated External Defibrillators - Elements , Union Square , 1 Austin Road West , Kowloon Station , Kowloon · The Waterfront |
| 香港 | 3 Canton Road Tsim Sha Tsui | 命中 | 322 / 189 | 万星威-尖沙咀海运大厦 · S CULTURE-尖沙咀3 · Maison Francis Kurkdjian-Canton Road · THE MARCO POLO HONGKONG HOTEL · 南京路 |
| 广州 | Canton Tower | 命中 | 261 / 178 | 广州塔 · 广州塔(地铁站) · 广州塔广场Canton Tower Plaza(北门) · 广州塔(西登塔入口) · 广州塔-西广场 |
| 广州 | Canton Fair Complex | 命中 | 206 / 178 | 广交会展馆A区 · CantonFairComplexAreaB13hall · 广交会大厦 · 广交会展馆D区 · CantonFairComplexAreaB-10Pavilion |
| 广州 | Four Seasons Guangzhou | 命中 | 289 / 177 | 广州四季酒店 · JEAN锦恩母婴护理中心(国金中心店) · 广州四季酒店·CATCH佰鲜汇·现代法餐 · 广州四季酒店·中庭ATRIUM · 广州四季酒店·Caffe Mondo意珍(广州四季酒店) |
| 广州 | Guangzhou South Railway Station | 命中 | 349 / 181 | Guangzhou South Railway Station · 广州南站(地铁站) · 广州南站(西进站口) · 广州南站(东进站口) · 广州南站P1快速接送区 |
| 深圳 | Shenzhen Bay Port | 命中 | 383 / 167 | 深圳湾口岸 · 深圳湾口岸(地铁站) · 深圳湾口岸(出境) · 深圳湾口岸(公交站) · 深圳湾口岸社会停车场(D停车场) |
| 深圳 | Futian Railway Station | 命中 | 202 / 255 | 福田站 · 福田站(15进站口) · 福田高铁站(公交站) · 福田站(6进站口)(暂停营业) · 福田站(7进站口) |
| 深圳 | Ping An Finance Center | 命中 | 364 / 207 | 平安金融中心 · 平安金融中心南塔(南门) · 平安金融中心西广场 · 平安金融中心南塔S508栋 · 平安金融中心B座 |
| 深圳 | Shenzhen Convention and Exhibition Center | 缺失 | 421 / 168 | 深圳国际会展中心(南区2号门) · 深圳国际会展中心(3号门) · 深圳沙井国际会展中心亚朵酒店 · 深圳国际会展中心公厕 · 深圳坪山燕子湖国际会展中心南广场(南门) |
| 上海 | Shanghai Pudong Airport Terminal 2 | 命中 | 449 / 170 | 上海浦东国际机场S2卫星厅 · 上海浦东国际机场2号航站楼 · 上海浦东国际机场2号航站楼(国际、港澳台出发26号口) · 上海浦东国际机场2号航站楼(国际港澳台出发) · 上海浦东国际机场2号航站楼(国内出发) |
| 上海 | The Bund | 命中 | 387 / 170 | 外滩 · TheBund · 外滩-观景平台 · 外滩 · 外滩-观景大道 |
| 上海 | Shanghai Hongqiao Railway Station | 命中 | 359 / 170 | 上海虹桥站 · 上海虹桥站(北进站口) · 上海虹桥站(南进站口) · 上海虹桥站(北出站口) · 上海虹桥站南出发层 |
| 上海 | Peninsula Shanghai | 命中 | 415 / 169 | 上海半岛酒店 · TAKIYA SHANGHAI(半岛酒店店) · RUE AGTHONIS(上海半岛精品店) · HARRY WINSTON(上海半岛酒店专门店) · 半岛精品廊(上海圆明园路步行街店) |
| 北京 | Beijing Capital Airport Terminal 3 | 命中 | 583 / 169 | 北京首都国际机场3号航站楼 · Burberry(北京首都国际机场T3E店) · Ferragamo(北京首都国际机场T3E店) · 北京首都机场希尔顿酒店 · 尹三豆汁(北京首都国际机场T3C店) |
| 北京 | China World Trade Center | 命中 | 209 / 258 | 中国国际贸易中心 · 中国国际贸易中心(三期b阶段) · 中国国际贸易中心写字楼2座(东1门) · 中国国际贸易中心(三期b阶段)地下停车场 · 国贸大厦3期3号楼 |
| 珠海 | Hengqin Port | 命中 | 334 / 180 | 珠海横琴口岸 · HengqinPort · 横琴口岸出境车道 · 横琴口岸(公交站) · 横琴口岸东(公交站) |
| 珠海 | Zhuhai Hong Kong-Macao Bridge Port | 缺失 | 371 / 175 | 港珠澳大桥码头 · 港珠澳大桥珠海公路口岸派出所 · 珠海机场港珠澳大桥城市候机楼 |
| 澳门 | Venetian Macao | 缺失 | 343 / 178 | Venetian Macao Food Court · 浪琴澳门威尼斯人专卖店 · Samsonite(威尼斯人购物中心) |
| 澳门 | Galaxy Macau | 命中 | 209 / 182 | 澳门银河莱佛士Raffles At Galaxy Macau · 澳门银河钻石大堂 · 澳门银河综艺馆(D闸) · 澳门银河酒店东翼广场 · 澳门银河综艺馆(A闸) |
| 澳门 | Macau Ferry Terminal | 命中 | 530 / 177 | Outer Harbour Ferry Terminal · Macau Maritime Ferry Terminal Post Office · New Yaohan · Terminal Marítimo de Passageiros do Porto Exterior · Taipa Ferry Terminal |
| 澳门 | Macau International Airport | 命中 | 347 / 176 | 澳门国际机场航站楼 · 澳门国际机场航站楼(出发) · 澳门国际机场航站楼(到达) · 澳门国际机场 · 澳门国际机场(出入口) |
