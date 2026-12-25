/**
 * Comic Market 109 (C109) · Corporate Booth Freebies / No-Purchase Giveaways (43 Booths)
 * Strictly filtered to FREE items requiring NO purchase (excludes paid-only purchase bonuses).
 * Source: https://akihabara-bc.jp/comiket-novelty-guide (as of 2026-12-25 09:28 JST),
 * aligned to official C109_Kigyou_Booth_Pamphlet.pdf 4F hall assignments (West 3/4, South 3/4).
 */
import { CORPORATE_BOOTHS, HALL_BY_ID } from './venue-data.js';

export const CORP_FREEBIES_META = {
  updatedAt: '2026-12-25',
  sourceUrl: 'https://akihabara-bc.jp/comiket-novelty-guide',
  sourceLabel: 'AKIHABARA BASECAMP 无料汇总',
  note: '仅收录无需消费的免费配布/无料（已剔除消费满赠），均需持入场券/手环进场且限量发完即止；企业馆 12/29–30 至 17:00、12/31 至 16:00。',
};

const TIER_META = {
  easy: { label: '直接领', color: '#059669' },
  task: { label: '关注/互动', color: '#0284c7' },
  tba: { label: '细则待公布', color: '#64748b' },
};

const RAW_CORP_FREEBIES = [
  // ==================== WEST 3 HALL (4F · 11 Booths) ====================
  {
    code: '1111',
    tier: 'easy',
    preAction: '',
    summary: '《蓝色星原：旅谣》购物袋',
    items: [
      { item: '《蓝色星原：旅谣》（アズールプロミリア）购物袋', condition: '到展位即可领取（每人限 1 次，发完即止）', easy: true },
    ],
  },
  {
    code: '1122',
    tier: 'task',
    preAction: '提前关注X · 18+',
    summary: '《战国†恋姬》特制卡片',
    items: [
      { item: '《战国†恋姬》特制卡片', condition: '关注藤商事『開発室の独り言』官方 X（本展位仅限 18 岁以上）', easy: false },
    ],
  },
  {
    code: '1133',
    tier: 'task',
    preAction: '打开DLsite个人页',
    summary: '到场特典「认证证」',
    items: [
      { item: '到场特典「认证证（認定証）」', condition: '向工作人员出示 DLsite「マイページ」个人主页画面（可能需年龄核验，发完即止）', easy: false },
    ],
  },
  {
    code: '1141',
    tier: 'easy',
    preAction: '',
    summary: '《FX战士久留美》门挂牌 + 《世界顶尖的暗杀者》明信片',
    items: [
      { item: '《FX战士久留美》「希望 or 绝望」特制门挂牌（多作品合发）', condition: '展位免费配布（配布时段未公布，发完即止）', easy: true },
      { item: 'TV 动画《世界顶尖的暗杀者转生为异世界贵族》明信片（多作品合发）', condition: '展位免费配布（配布时段未公布，发完即止，视现场情况可能变更/中止）', easy: true },
    ],
  },
  {
    code: '1151',
    tier: 'task',
    preAction: '带指定标签发帖领围巾',
    summary: '《明日方舟：终末地》会场限定「暖暖围巾」',
    items: [
      { item: '《明日方舟：终末地》会场限定「暖暖围巾（ポカポカマフラー）」', condition: '参加展位「ポカポカ企画」（12/29–30 10:30–16:40，12/31 10:30–15:40），带指定话题标签发帖即可领取（限量发完即止）', easy: false },
    ],
  },
  {
    code: '1161',
    tier: 'easy',
    preAction: '',
    summary: '战姬绝唱 暖宝宝（每日配布）',
    items: [
      { item: '特制暖宝宝（ホッカイロ）', condition: '各日展位免费配布（12/29–30 10:30–17:00，12/31 10:30–16:00，发完即止）', easy: true },
    ],
  },
  {
    code: '1221',
    tier: 'tba',
    preAction: '',
    summary: '神姬PROJECT 无料（待公布）',
    items: [
      { item: '神姬 PROJECT 无料ノベルティ（品目未公布）', condition: '官方预告「运气好也许能拿到」，具体详情待后续公布', easy: false },
    ],
  },
  {
    code: '1231',
    tier: 'easy',
    preAction: '',
    summary: '蜜瓜原创无纺布手提袋',
    items: [
      { item: 'Melonbooks 原创无纺布手提袋', condition: '展位直接免费配布（数量有限，发完即止）', easy: true },
    ],
  },
  {
    code: '1241',
    tier: 'easy',
    preAction: '到场领扇 · 发帖/问卷加码',
    summary: '科蕾达光栅扇 + 透明卡 + 闪卡',
    items: [
      { item: '「科蕾达」光栅扇子（レンチキュラーうちわ）', condition: '到展位即可直接领取（按每日上限发完即止）', easy: true },
      { item: '透明卡（全 4 种随机）', condition: '拍摄会场照带 #ドルフロ2コミケ109 #C109 发帖并出示画面（每日限量）', easy: false },
      { item: '闪卡（随机）', condition: '填写展位问卷并出示提交画面 → 抽 1 块拼图贴上展板（每日限量）', easy: false },
    ],
  },
  {
    code: '1242',
    tier: 'task',
    preAction: '提前关注X · 集3章抽奖',
    summary: '极光袋 + 贴纸 + 徽章 + 角色卡 + 抽奖',
    items: [
      { item: '极光袋（オーロラバッグ）', condition: '出示官方 X 关注画面即可领取', easy: false },
      { item: '角色贴纸 1 张', condition: '拍摄展位照片带 #ブルコブC109 发 X', easy: false },
      { item: '随机迷你徽章 1 个', condition: '参加展位射击小游戏击倒敌人', easy: false },
      { item: '随机角色卡 1 张', condition: '填写展位问卷', easy: false },
      { item: '幸运抽奖（S赏鼠标垫 / A赏键帽挂件 / 参与奖随机明信片）', condition: '完成上述 3 项任务集齐印章即可抽 1 次（每人限 1 次，发完即止）', easy: false },
    ],
  },
  {
    code: '1911',
    tier: 'task',
    preAction: '现场免费抽奖',
    summary: '免费抽奖（鼠标垫 / 布海报等非卖品）',
    items: [
      { item: 'C109 限定非卖品新周边（鼠标垫、布海报等）', condition: '免费参加展位抽奖活动（当场开奖；另有与多家同人社团联动企划待公布）', easy: false },
    ],
  },

  // ==================== WEST 4 HALL (4F · 11 Booths) ====================
  {
    code: '1323',
    tier: 'easy',
    preAction: '',
    summary: '便携暖宝宝 + 全彩《冥王大人指南》+ 免费抽签',
    items: [
      { item: '便携暖宝宝（携帯カイロ）', condition: '展位周边直接免费配布（发完即止）', easy: true },
      { item: '全彩册子《冥王さまガイドブック》', condition: '展位周边直接免费配布（发完即止）', easy: true },
      { item: '免费数字抽签（デジタルおみくじ）', condition: '展位内免费参加', easy: true },
    ],
  },
  {
    code: '1324',
    tier: 'tba',
    preAction: '',
    summary: 'Frontier Works 无料（待公布）',
    items: [
      { item: '无料ノベルティ（具体品目未公布；另有 2027 新游试玩）', condition: '官方企业册子已公布配布，具体条件待公布', easy: false },
    ],
  },
  {
    code: '1331',
    tier: 'task',
    preAction: '提前关注X · 集齐可转摇奖',
    summary: '迷你CD挂件 + 徽章 + 贴纸包 + A2海报 + 摇奖',
    items: [
      { item: '迷你 CD 风钥匙扣', condition: '参加展位 OriginalSoundtrack 活动（限量）', easy: false },
      { item: '徽章（缶バッジ）', condition: '关注《TERBIS》官方 X（限量）', easy: false },
      { item: '贴纸包（ステッカーパック）', condition: '参加《TERBIS》YouTube 活动（限量）', easy: false },
      { item: 'A2 海报', condition: '在 SNS 发布展位照片（限量）', easy: false },
      { item: '追加摇奖机（ガラポン）', condition: '完成以上全部活动即可挑战（限量，可能提前结束）', easy: false },
    ],
  },
  {
    code: '1333',
    tier: 'easy',
    preAction: '',
    summary: '「LOCOL 酱」异形贴纸',
    items: [
      { item: '形象角色「LOCOL 酱」异形贴纸', condition: '会期内展位直接免费配布（另有免费动捕试玩/Coser合影，每场前 3 名、提前 5 分钟发整理券）', easy: true },
    ],
  },
  {
    code: '1341',
    tier: 'easy',
    preAction: '',
    summary: '《C109 增刊号》特别画集册子',
    items: [
      { item: '特别册子《月刊ラブコメパールインブルー C109増刊号》（桃稚ちあ/春日いづれ/カオミン/タケウチ リョースケ新绘）', condition: '免费配布，限量发完即止（文中未见额外门槛；其他无料待公布）', easy: true },
    ],
  },
  {
    code: '1361',
    tier: 'easy',
    preAction: '直领刊物 · 关注发帖/UID/解谜领全套',
    summary: '免费刊物 + 欢迎套装(纸袋/暖宝宝等) + 亚克力色纸/小册子 + 2027年历',
    items: [
      { item: '「シルバニアオブザーバー」免费刊物', condition: '展位直接免费配布（发完即止）', easy: true },
      { item: '「シルバニアへようこそ！」欢迎周边套装（纸袋 / 文件夹 / 贴式暖宝宝 / 角色资料 / 随机杯垫）', condition: '关注官方 X 并带 #白銀の城コミケ109 发帖（发完即止）', easy: false },
      { item: '亚克力色纸 + Fami通《白银之城》上线纪念小册子', condition: '向工作人员出示游戏 UID 或现场下载游戏（发完即止）', easy: false },
      { item: '冬 CM 限定「2027 年历」', condition: '参加展位解谜活动（发完即止）', easy: false },
      { item: '【手渡会限定】亲笔签名杯垫（随机）', condition: '12/29（东云海）・12/31（えなこ）13:20–13:35 手渡会限定；当日 10:30 起在舞台区前领参加整理券（发完即止）', easy: false },
    ],
  },
  {
    code: '1422',
    tier: 'task',
    preAction: '关注X转免费扭蛋',
    summary: '免费扭蛋(QUO卡/T恤) + 渡边明夫文件夹/贴纸',
    items: [
      { item: '免费扭蛋（奖品：3,000 日元 QUO 卡 / T 恤 / 标记挂件 / 贴纸）', condition: '关注官方 X 即可现场转扭蛋（限量）', easy: false },
      { item: '渡边明夫新绘限定文件夹', condition: '在 VR 体验角完整体验 2 首 VR Live（限量）', easy: false },
      { item: '渡边明夫新绘限定贴纸', condition: '观看展位舞台活动（限量）', easy: false },
    ],
  },
  {
    code: '1423',
    tier: 'tba',
    preAction: '',
    summary: '《着彩之庭》限定无料（待公布）',
    items: [
      { item: '限定无料ノベルティ（具体品目未公布）', condition: '展位免费配布，细则待公布', easy: false },
    ],
  },
  {
    code: '1431',
    tier: 'easy',
    preAction: '展位前直领 · 同人图/Cos领亚克力',
    summary: '贴纸2种 + Piko面具 + 伊邪那美亚克力挂件',
    items: [
      { item: '《Muv-Luv Girls Garden》App 图标贴纸、Piko 面具、千朔名台词贴纸', condition: '展位前直接免费配布（发完即止）', easy: true },
      { item: '「伊邪那美」亚克力钥匙扣', condition: '带 #C109 #マブガルアート 在 X/Discord/pixiv 发同人图并出示画面，或 Cosplay 马布拉布手游角色到场告知工作人员（发完即止）', easy: false },
    ],
  },
  {
    code: '1441',
    tier: 'easy',
    preAction: '',
    summary: 'Smile 购物袋等免费无料',
    items: [
      { item: 'Smile 购物袋（スマイルショッパー）等无料', condition: '面向到场观众免费配布（具体细则待官方 SNS 通知）', easy: true },
    ],
  },
  {
    code: '1461',
    tier: 'tba',
    preAction: '关注官推待公布规则',
    summary: '2027年历 / 御守 / 纸袋 / 抱枕 / 毛毯 / 文件夹',
    items: [
      { item: '2027 年历、御守、纸袋、抱枕、毛毯、文件夹等', condition: '面向展位到场观众免费配布，具体发放方式待官方 X 公布（注：「イツカ毛毯」为抽奖会奖品）', easy: false },
    ],
  },

  // ==================== SOUTH 3 HALL (4F · 9 Booths) ====================
  {
    code: '112',
    tier: 'task',
    preAction: '双关X+发帖 · 可与南4联动集章',
    summary: '《棕色尘埃2》索尼亚贴纸 + 联动集章无料',
    items: [
      { item: '《トロンプルイユ》×《棕色尘埃 2》索尼亚限定贴纸', condition: '在 X 关注 @trompe_official 与 @BROWNDUST2_JP，拍展位照带 #トロンプルイユ #ブラウンダスト2 发帖出示（不买美瞳也可参加）', easy: false },
      { item: '《棕色尘埃 2》联动集章无料', condition: '与南 4 No.2541、临海广域防灾公园（12/29–30 10:30–16:00）3 处集满 2 章后去 No.2541 兑换（每人限 1 次，限量）', easy: false },
    ],
  },
  {
    code: '2121',
    tier: 'easy',
    preAction: '',
    summary: '秋田书店 特制购物袋',
    items: [
      { item: '特制购物袋（特製ショッパー）', condition: '展位免费配布', easy: true },
    ],
  },
  {
    code: '2221',
    tier: 'easy',
    preAction: '',
    summary: '《学生会也有洞！》特制暖宝宝',
    items: [
      { item: '《学生会也有洞！》特制暖宝宝（特製ホッカイロ）', condition: '到展位即可领取（发完即止）', easy: true },
    ],
  },
  {
    code: '2311',
    tier: 'easy',
    preAction: '',
    summary: 'WS《棕色尘埃2》PR卡 + WS Rose 新游 PR卡',
    items: [
      { item: 'Weiss Schwarz《棕色尘埃 2》PR 卡', condition: '展位前直接配布，每人限 1 张，每日限量（视人流可能暂停）', easy: true },
      { item: 'Weiss Schwarz Rose 新参战作品纪念 PR 卡（作品当日公布）', condition: '展位前直接配布，每人限 1 张，每日限量（视人流可能暂停）', easy: true },
    ],
  },
  {
    code: '2312',
    tier: 'easy',
    preAction: '',
    summary: 'A4 特制半切贴纸',
    items: [
      { item: 'A4 尺寸特制半切贴纸（特製ハーフカットステッカー）', condition: '到展位即可获赠（发完即止）', easy: true },
    ],
  },
  {
    code: '2322',
    tier: 'easy',
    preAction: '国际展示场站前也有派发',
    summary: '冬CM新绘（全4种）暖宝宝',
    items: [
      { item: '冬 CM 新绘插画（全 4 种）暖宝宝', condition: '12/29–31 在国际展示场站前与本展位内免费配布（细则 12/28 官方 X 公布）', easy: true },
    ],
  },
  {
    code: '2333',
    tier: 'easy',
    preAction: '',
    summary: '原创跨年荞麦杯面 + 小册子',
    items: [
      { item: '原创跨年荞麦杯面（オリジナル年越しそば）', condition: '各日限量免费配布（文中未见额外门槛）', easy: true },
      { item: '小册子（パンフレット）', condition: '限量免费配布（文中未见额外门槛）', easy: true },
    ],
  },
  {
    code: '2344',
    tier: 'easy',
    preAction: '直领防灾灯 · 关注X再抽奖',
    summary: '限定包装防灾简易应急灯 + 运气挑战',
    items: [
      { item: '限定包装防灾用简易应急灯', condition: '展位直接免费配布（每人限 1 个，发完即止）', easy: true },
      { item: '运气挑战（運試しチャレンジ）', condition: '出示官方 X 关注画面即可参加 1 次（每人限 1 次）', easy: false },
    ],
  },
  {
    code: '2911',
    tier: 'easy',
    preAction: '听说明再领限定徽章',
    summary: 'Logo徽章/明信片 + MATSUDA98 限定徽章',
    items: [
      { item: '新 Logo 徽章、明信片', condition: '路过/到访展位即可免费领取（限量）', easy: true },
      { item: 'MATSUDA98 绘制限定徽章', condition: '在展位听取骨髓捐献登记说明即可领取（限量）', easy: false },
    ],
  },

  // ==================== SOUTH 4 HALL (4F · 12 Booths) ====================
  {
    code: '2411',
    tier: 'easy',
    preAction: '关注X多领可可烟糖',
    summary: '全38种纸巾 + 可可烟糖 + 可剥离贴纸',
    items: [
      { item: '特制便携纸巾（全 38 种：主视觉 + 37 名成员随机）', condition: '展位随机直接配布（发完即止）', easy: true },
      { item: '《ホロじゃん》特制可可烟糖（ココアシガレット）', condition: '出示《ホロじゃん》官方 X 关注画面（发完即止）', easy: false },
      { item: '《ホロじゃん えんじょい♡くらぶ》可剥离贴纸', condition: '展位免费配布（文中未见额外条件，发完即止）', easy: true },
    ],
  },
  {
    code: '2423',
    tier: 'easy',
    preAction: '',
    summary: '《DRAGON SHOGUN》联动宣传卡（第1弹）',
    items: [
      { item: '会场限定无料第 1 弹《DRAGON SHOGUN》联动宣传卡（第 2、3 弹待公布）', condition: '展位免费配布（每人限 1 个，限量发完即止）', easy: true },
    ],
  },
  {
    code: '2424',
    tier: 'tba',
    preAction: '',
    summary: '《Fit Boxing 刀剑乱舞》无料（待公布）',
    items: [
      { item: '《Fit Boxing 刀剑乱舞》无料ノベルティ（具体品目未公布；另有试玩）', condition: '待官方后续公布', easy: false },
    ],
  },
  {
    code: '2431',
    tier: 'tba',
    preAction: '',
    summary: 'Phase Connect 无料（待公布）',
    items: [
      { item: '无料ノベルティ（具体品目未公布）', condition: '官方企业册子已公布配布，详情待公布', easy: false },
    ],
  },
  {
    code: '2432',
    tier: 'easy',
    preAction: '',
    summary: '超大购物袋 + 成员手绘 NEXUS 非公认卡',
    items: [
      { item: '超大购物袋（デカショッパー）', condition: '展位到场观众全员直接免费配布（发完即止）', easy: true },
      { item: '成员手绘 NEXUS 非公认卡（タレントの手描きのNEXUS非公認カード）', condition: '展位到场观众全员直接免费配布（发完即止）', easy: true },
    ],
  },
  {
    code: '2433',
    tier: 'tba',
    preAction: '',
    summary: '新绘大型购物袋等无料（待公布条件）',
    items: [
      { item: '新绘大型购物袋等期间限定无料', condition: '官方企业册子已公布配布，具体领取条件待公布', easy: false },
    ],
  },
  {
    code: '2434',
    tier: 'easy',
    preAction: '',
    summary: 'e-VALT 宣传传单',
    items: [
      { item: 'e-VALT 宣传传单（フライヤー）', condition: '预计免费配布（文中未确认到额外条件）', easy: true },
    ],
  },
  {
    code: '2441',
    tier: 'task',
    preAction: '玩免费小游戏',
    summary: '会场限定无料（小游戏奖励）',
    items: [
      { item: '会场限定无料ノベルティ（具体品目未公布）', condition: '参加展位免费迷你小游戏即可获得', easy: false },
    ],
  },
  {
    code: '2522',
    tier: 'easy',
    preAction: '无料区免抽选 · 拍贴/小游戏加码',
    summary: '黄瓜王冠 + 纪念贴纸 + 插画暖宝宝',
    items: [
      { item: '黄瓜王冠（金/银/绿 3 选 1）', condition: '到展位即可直接自选 1 个（限量；注：仅物贩需事前抽选）', easy: true },
      { item: '纪念黄瓜贴纸', condition: '拍展位照片带 #星1だって主役になれる 发 X（限量）', easy: false },
      { item: '《トリッカル休み時間》插画暖宝宝', condition: '在展位游玩迷你小游戏（限量）', easy: false },
    ],
  },
  {
    code: '2531',
    tier: 'tba',
    preAction: '',
    summary: '《异环 NTE》无料（待公布）',
    items: [
      { item: '无料ノベルティ（具体品目未公布）', condition: '官方企业册子已公布配布，内容与条件待后续公布', easy: false },
    ],
  },
  {
    code: '2541',
    tier: 'task',
    preAction: '业绩Lv.47+/Cos · 可集2章兑换',
    summary: '3.5周年 VIP 纪念章+钥匙链 + 联动集章无料',
    items: [
      { item: 'VIP 特典「3.5 周年 VIP 纪念章 + 原创钥匙链」', condition: '游戏内业绩等级 Lv.47 以上（窗口核验），或穿《棕色尘埃 2》Cosplay 到场拍摄带 #ブラダスコスプレ 发 SNS（限量）', easy: false },
      { item: '联动集章无料', condition: '在本展位 + 南 3 No.112 + 临海广域防灾公园（12/29–30）3 处集满 2 章后向本展位工作人员兑换（每人限 1 次，限量）', easy: false },
    ],
  },
  {
    code: '2621',
    tier: 'easy',
    preAction: '直领帕姆大背包&邦布袋 · 拍展位发帖再领2款',
    summary: '帕姆大背包 + 邦布手提袋 + 崩铁星轨车票卡 + 绝区零明信片',
    items: [
      { item: '崩坏：星穹铁道「帕姆大背包（パムじゃぞ！BIGリュック）」', condition: '到访展位即可直接免费领取（每人限 1 件，发完即止）', easy: true },
      { item: '崩坏：星穹铁道「可撕式星轨车票风卡片（引き剥がし式星軌チケット風カード）」', condition: '拍摄崩铁展示展位照，带 #スターレイルコミケ109 #群星と歩む軌跡 发 X（每人限 1 件，发完即止）', easy: false },
      { item: '绝区零 邦布手提袋（ボンプバッグ）', condition: '到访舞台区即可直接免费领取（每人限 1 次，发完即止）', easy: true },
      { item: '绝区零 明信片', condition: '带指定话题标签 +「绝区零展位」照片发 SNS（每人限 1 次，发完即止）', easy: false },
    ],
  },
];

const CORP_BY_CODE = Object.fromEntries(CORPORATE_BOOTHS.map((c) => [c.code, c]));

export const CORP_FREEBIES = RAW_CORP_FREEBIES.map((raw) => {
  const corp = CORP_BY_CODE[raw.code] || null;
  const hall = corp ? HALL_BY_ID[corp.hallId] : null;
  const tm = TIER_META[raw.tier] || TIER_META.tba;
  const itemText = raw.items.map((x) => `${x.item} ${x.condition}`).join(' ');
  const enriched = {
    ...raw,
    tierLabel: tm.label,
    tierColor: tm.color,
    corpObj: corp ? { ...corp, boothType: 'corporate' } : null,
    hallId: corp?.hallId || '',
    hallName: hall?.name || '',
    floor: corp?.floor || '4F',
    x: corp?.x ?? 0,
    z: corp?.z ?? 0,
    name: corp?.name || `No.${raw.code}`,
    ip: corp?.ip || '',
    _searchBlob: [
      '免费',
      '无料',
      '白嫖',
      '零元购',
      'ノベルティ',
      '無料配布',
      raw.code,
      `no.${raw.code}`,
      hall?.name || '',
      hall?.jpName || '',
      corp?.name || '',
      corp?.ip || '',
      raw.summary,
      raw.preAction,
      tm.label,
      itemText,
    ]
      .join(' ')
      .normalize('NFKC')
      .toLowerCase(),
  };
  return enriched;
}).filter((e) => !!e.corpObj);

export const CORP_FREEBIE_BY_CODE = Object.fromEntries(CORP_FREEBIES.map((f) => [f.code, f]));

export function getCorpFreebieByCode(code) {
  return CORP_FREEBIE_BY_CODE[String(code)] || null;
}

export function getCorpFreebiesByHall(hallId) {
  return CORP_FREEBIES.filter((f) => f.hallId === hallId);
}

export function searchCorpFreebies(rawQuery) {
  const q = (rawQuery || '').normalize('NFKC').trim().toLowerCase();
  if (!q) return [...CORP_FREEBIES];
  return CORP_FREEBIES.filter((f) => f._searchBlob.includes(q));
}
