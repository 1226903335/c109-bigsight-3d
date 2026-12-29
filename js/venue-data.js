/**
 * Comic Market 109 (C109 · 2026.12.29-31) · Tokyo Big Sight 3D Venue Data
 * Coordinate System:
 *   Origin (0, 0, 0) = Conference Tower / Entrance Hall center (35.629780°N, 139.794075°E)
 *   +X = NE along East Galleria (azimuth 56.5°), 1 unit = 1 meter
 *   +Z = SE toward West Hall & Tokyo Bay (azimuth 146.5°), 1 unit = 1 meter
 *   +Y = Elevation (1F = 0m, 2F = 8m, 4F = 20m)
 */

export const GEO_ORIGIN = {
  lat: 35.629780,
  lon: 139.794075,
  metersPerDegLat: 111132,
  metersPerDegLon: 90460,
  // Unit vectors for local +X (azimuth 56.5°) and +Z (azimuth 146.5°) in (East, North)
  uxE: 0.833886,
  uxN: 0.551937,
  vzE: 0.551937,
  vzN: -0.833886,
  // True North direction vector in scene (X, Z)
  northX: 0.551937,
  northZ: -0.833886,
};

/**
 * Convert real-world WGS84 GPS (lat, lon) to Tokyo Big Sight 3D scene (x, z) in meters
 */
export function latLonToScene(lat, lon) {
  const dE = (lon - GEO_ORIGIN.lon) * GEO_ORIGIN.metersPerDegLon;
  const dN = (lat - GEO_ORIGIN.lat) * GEO_ORIGIN.metersPerDegLat;
  const x = dE * GEO_ORIGIN.uxE + dN * GEO_ORIGIN.uxN;
  const z = dE * GEO_ORIGIN.vzE + dN * GEO_ORIGIN.vzN;
  return { x, z };
}

/**
 * Convert scene (x, z) back to approximate (lat, lon)
 */
export function sceneToLatLon(x, z) {
  const dE = x * GEO_ORIGIN.uxE + z * GEO_ORIGIN.vzE;
  const dN = x * GEO_ORIGIN.uxN + z * GEO_ORIGIN.vzN;
  return {
    lat: GEO_ORIGIN.lat + dN / GEO_ORIGIN.metersPerDegLat,
    lon: GEO_ORIGIN.lon + dE / GEO_ORIGIN.metersPerDegLon,
  };
}

export const FLOOR_Y = {
  '1F': 0,
  '2F': 8,
  '4F': 20,
};

export const FLOOR_EXPLODE_DELTA = {
  '1F': 0,
  '2F': 18,
  '4F': 48,
};

export const C109_DAYS = {
  1: {
    id: 1,
    label: '1日目',
    date: '12/29 (火)',
    color: '#16a34a',
    softBg: 'rgba(22, 163, 74, 0.14)',
    hours: '社团 10:30–16:00 · 企业 10:30–17:00',
    theme: '游戏全专场（蔚蓝档案 / 原神·崩铁·绝区零·鸣潮·NIKKE / 刀剑乱舞 / FGO·月姬 / 偶像大师 / LoveLive! / 赛马娘 / 碧蓝航线 / 舰C）',
  },
  2: {
    id: 2,
    label: '2日目',
    date: '12/30 (水)',
    color: '#ea580c',
    softBg: 'rgba(234, 88, 12, 0.14)',
    hours: '社团 10:30–16:00 · 企业 10:30–17:00',
    theme: 'VTuber / 东方Project / 同人软件·音乐·VOCALOID / 动画·高达·JUMP·少年青年漫画·轻小说 / Cosplay / 原创杂货',
  },
  3: {
    id: 3,
    label: '3日目',
    date: '12/31 (木)',
    color: '#7c3aed',
    softBg: 'rgba(124, 58, 237, 0.14)',
    hours: '社团 10:30–16:00 · 企业 10:30–16:00 (早闭馆1h)',
    theme: '男性向 / Galgame·美少女游戏 / 原创创作·学漫 / 评论·情报·历史文艺 / 铁道·旅行·军事机械',
  },
};

/**
 * Official C109 Catalog Notes Quick-Reference Guide (C109CtlgNotes.pdf P5, P9, P17–39)
 */
export const C109_OFFICIAL_GUIDE = [
  {
    id: 'tickets',
    icon: '🎫',
    title: '入场券与时间（无免费自由入场）',
    items: [
      '全程无「フリー入場」，须持对应门票或手环（中学生以下随持票家长1名免费）；禁止通宵及首班车前到场。',
      'アーリー入场 (¥5,000+385)：8:00起核验、10:30入场（东区→东停车场；西南区→入口广场2F Tully\'s旁→屋上待机；12:00后东区票也改从西南区入场）。',
      '更衣室先行入场 (¥3,000+385)：8:00/9:30于 TFT 西馆报到换装，约11:00引导进入 Big Sight。',
      '午前手环 (¥1,210，书店预售)：11:00入场，可自由选东停车场或步道公园入场。',
      '午后手环 (预售¥440 / 当日¥1,000 于入口广场2F大屏旁)：约12:30起仅限西区侧入场（入场后可自由往返东西南各馆）。',
    ],
  },
  {
    id: 'cosplay',
    icon: '📸',
    title: '更衣室 / 寄存处 / 4大 Cosplay 区',
    items: [
      'Cosplay 登记费 ¥500/日（15:30前在会议栋更衣室入口办理；更衣室先行票已含）；严禁穿着 Cosplay 来场/回家或在洗手间换装。',
      '会议栋更衣室 (10:30–17:30，3日目至17:00)：女子 1F 接待大厅、男子 6F。',
      'TFT 西馆 2F 更衣室：男子 Hall 500、女子 Hall 1000（8:00起供先行入场；返程换装会议栋与 TFT 均可使用）。',
      '有料寄存处 クローク (¥500/件，任一边>120cm +¥300)：会议栋 7F (10:30–16:30) / TFT 西馆 2F (8:30–16:30)，3日目均至16:00。',
      '4大 Cosplay 区：东8馆(内+外 10:30–16:30)、东7馆外天线广场(13:00–16:00)、西4F屋上展示场(12:00–16:30)、会议栋1F北侧庭园(10:30–16:30)；3日目至16:00。',
    ],
  },
  {
    id: 'services',
    icon: '🏥',
    title: '救护室 / 服务台 / 失物 / 快递 / 育婴',
    items: [
      '3处常设救护室 (7:30–18:00，3日目至16:00)：东1馆主办者事务室(1F)、会议栋 1F、南1馆 2F。',
      '服务台与官方贩售：东2馆、东7馆、西中庭1F、西4馆、南2馆（售 C109目录¥3,000、纸袋大¥300、C110申请书¥500）；南3馆仅设信息台不售周边。',
      '失物统一返还：闭馆后集中至「西中庭 1F」一斉返却（1–2日目 16:30–17:30 / 3日目 16:00–17:00）。',
      '快递搬出 (午后–17:00，仅无现金支付·不可现金)：东1西口佐川、东7东南角ゆうパック、西中庭黑猫售箱/西2黑猫收件、西1东坡道佐川。',
      '授乳室/婴儿护理：中央入口大厅 2F、东7/8 Link Space 1F 设授乳室；南展示栋 2F & 4F 设 Baby Care Room。',
    ],
  },
  {
    id: 'dining_transit',
    icon: '🍜',
    title: '餐饮改修休止 / 交通防灾 / 下届预告',
    items: [
      '⚠️ 东4–6改修影响：东栋 2F 的 FamilyMart、Royal Cafeteria、C&C 咖喱休止营业！东2F正常营业：东京湾厨房(11–17)、源ちゃん(11–16)、香港饮茶楼(11–16)。',
      '馆内主力餐饮/便利店：会议栋1F Eat iT!(422席 11–17)、北连廊1F星巴克(8–19)/餐厅街、入口广场 7-Eleven/Tully\'s、中央大厅 LAWSON/PRONTO、西中庭2F Royal、南2F LAWSON、南4F FOOD SQUARE(11–16)。',
      '餐车 (Kitchen Car)：东停车场(6–11，之后移到东7外天线广场 13–16，3日目仅1家)、东1–3货车坪(8–16)、屋上(7:30–16:30)、庭园(9:10–16:30)、西4货车坪(10:30–17)；3日目均至16:00。',
      '交通提示：东京 BRT 停靠「国际展示场站」站前环岛（不停会议栋1F巴士站）；临海线发售 C109 封面一日券 ¥730。',
      '安全一斉点検：每日 3 次全馆广播检查可疑物 (10:15 / 12:30 / 15:45)，切勿无人看管行李并防范扒手。',
      '📅 下届 C110 预定：2027年8月14日(土)–15日(日)（2日制，全16馆回归开放）。',
    ],
  },
];

/**
 * Official C109 Hall definitions with real Tokyo Big Sight architectural proportions
 */
export const HALLS = [
  // ======================== EAST 1-3 (ACTIVE CIRCLES, 1F) ========================
  {
    id: 'east1',
    name: '东1馆',
    jpName: '東1ホール',
    wing: 'east',
    wingLabel: '东展示栋',
    floor: '1F',
    type: 'circle',
    status: 'active',
    area: 8670,
    x: 280,
    z: 65,
    w: 90,
    d: 90,
    h: 18,
    color: '#2563eb',
    accent: '#3b82f6',
    blockRange: 'ア01–39 / イ–シ',
    entryNode: 'e1_entry',
    genres: {
      1: ['ブルーアーカイブ (蔚蓝档案)', 'ゲーム(ネット・ソーシャル: Cygames 碧蓝幻想·PCR·影之诗 / Yostar 明日方舟·终末地·雀魂·星塔旅人)'],
      2: ['アニメ(その他: EVA·机战·超时空要塞·GBC·少女歌剧·战姬绝唱·莉可丽丝·催眠麦克风·宝可梦·忍乱)', 'ガンダム (高达全系列)', 'ガルパン (少女与战车)'],
      3: ['男性向 (男性向同人)'],
    },
    notes: '东1–3馆打通连结。墙摊「ア01–39」，岛摊「イ–シ」（3日目无「イ」区）。东1主办者事务室设【东区常设救护室 7:30–18:00】；西侧室外设佐川急便搬出点；2F东栋全家/Royal/C&C改修休止。',
  },
  {
    id: 'east2',
    name: '东2馆',
    jpName: '東2ホール',
    wing: 'east',
    wingLabel: '东展示栋',
    floor: '1F',
    type: 'circle',
    status: 'active',
    area: 8350,
    x: 380,
    z: 65,
    w: 90,
    d: 90,
    h: 18,
    color: '#2563eb',
    accent: '#3b82f6',
    blockRange: 'ア40–56 / ス–ハ',
    entryNode: 'e2_entry',
    genres: {
      1: ['ブルーアーカイブ (蔚蓝档案)', 'ゲーム(ネット・ソーシャル: Cygames / Yostar / 明日方舟终末地)', '刀剣乱舞', 'ゲーム(恋愛・女性向: 合奏·SideM·IDOLiSH7·扭曲仙境·恋与深空·乙女)'],
      2: ['アニメ(少女: 光之美少女·魔法少女小圆·偶活)', 'FC(ジャンプその他: 海贼王·鬼灭·咒术·排球·间谍过家家·电锯人·JOJO·游戏王)', 'TV・映画・芸能・特撮 (奥特曼·假面骑士·战队·2.5次元舞台)', '創作(JUNE/BL)'],
      3: ['男性向 (男性向同人)', '鉄道・旅行・メカミリ (铁道/旅行/军事/机娘/模型)'],
    },
    notes: '东1–3中心馆，画廊侧设【东区本部(`地`)、东2服务台(`i`)、准备会贩售(`販`)、失物招领(`?`)】及 Wacom 画材摊；设营日(12/28)事前贩售亦在此处。',
  },
  {
    id: 'east3',
    name: '东3馆',
    jpName: '東3ホール',
    wing: 'east',
    wingLabel: '东展示栋',
    floor: '1F',
    type: 'circle',
    status: 'active',
    area: 8670,
    x: 480,
    z: 65,
    w: 90,
    d: 90,
    h: 18,
    color: '#2563eb',
    accent: '#3b82f6',
    blockRange: 'ア57–95 / ヒ–ユ',
    entryNode: 'e3_entry',
    genres: {
      1: ['スクウェア・エニックス(RPG: FF·DQ·尼尔·异度神剑)', 'ゲーム(RPG: 塞尔达·火纹·炼金工房·法老控轨迹/伊苏·女神异闻录·十三机兵)', 'ゲーム(その他: 格斗·怪猎·生化·法环/魂·如龙·斯普拉遁·逆转·寒蝉·音游·活侠传·UNDERTALE·主播女孩)'],
      2: ['FC(小説: 凉宫·魔禁·SAO·无职·败犬女主·吹响吧上低音号·小书痴)', 'FC(少年: 柯南·葬送的芙莉莲·蓝锁·五等分·进击的巨人·别当欧尼酱)', 'FC(少女・青年: ちいかわ·来自深渊·迷宫饭·点兔·孤独摇滚·夏目)'],
      3: ['鉄道・旅行・メカミリ (铁道/旅行/痛车/飞机/军事/模型/摄影)'],
    },
    notes: '东3馆紧邻东7/8连接桥（东侧2F设吸烟区）。ア89–92为空位无社团配置；东1–3室外货车坪有餐车(8:00–16:00)。',
  },

  // ======================== EAST 4-6 (CLOSED FOR RENOVATION!) ========================
  {
    id: 'east4',
    name: '东4馆 (改修闭馆)',
    jpName: '東4ホール【改修閉鎖】',
    wing: 'east',
    wingLabel: '东展示栋',
    floor: '1F',
    type: 'closed',
    status: 'closed',
    area: 8670,
    x: 280,
    z: -65,
    w: 90,
    d: 90,
    h: 18,
    color: '#64748b',
    accent: '#94a3b8',
    blockRange: 'C109 停止使用',
    entryNode: 'galleria_e1',
    genres: { 1: ['大规模改修工事中 · 禁止入内'], 2: ['大规模改修工事中 · 禁止入内'], 3: ['大规模改修工事中 · 禁止入内'] },
    notes: '东京Big Sight大规模改修工程期间（2026年），东4–6馆全程闭馆，不可通行。',
  },
  {
    id: 'east5',
    name: '东5馆 (改修闭馆)',
    jpName: '東5ホール【改修閉鎖】',
    wing: 'east',
    wingLabel: '东展示栋',
    floor: '1F',
    type: 'closed',
    status: 'closed',
    area: 8350,
    x: 380,
    z: -65,
    w: 90,
    d: 90,
    h: 18,
    color: '#64748b',
    accent: '#94a3b8',
    blockRange: 'C109 停止使用',
    entryNode: 'galleria_e2',
    genres: { 1: ['大规模改修工事中 · 禁止入内'], 2: ['大规模改修工事中 · 禁止入内'], 3: ['大规模改修工事中 · 禁止入内'] },
    notes: '东京Big Sight大规模改修工程期间（2026年），东4–6馆全程闭馆，不可通行。',
  },
  {
    id: 'east6',
    name: '东6馆 (改修闭馆)',
    jpName: '東6ホール【改修閉鎖】',
    wing: 'east',
    wingLabel: '东展示栋',
    floor: '1F',
    type: 'closed',
    status: 'closed',
    area: 8670,
    x: 480,
    z: -65,
    w: 90,
    d: 90,
    h: 18,
    color: '#64748b',
    accent: '#94a3b8',
    blockRange: 'C109 停止使用',
    entryNode: 'galleria_e3',
    genres: { 1: ['大规模改修工事中 · 禁止入内'], 2: ['大规模改修工事中 · 禁止入内'], 3: ['大规模改修工事中 · 禁止入内'] },
    notes: '东京Big Sight大规模改修工程期间（2026年），东4–6馆全程闭馆，不可通行。',
  },

  // ======================== EAST 7 & EAST 8 (EAST NEW HALL, 1F) ========================
  {
    id: 'east7',
    name: '东7馆',
    jpName: '東7ホール',
    wing: 'east_new',
    wingLabel: '东新展示栋',
    floor: '1F',
    type: 'circle',
    status: 'active',
    area: 11680,
    x: 634,
    z: -65,
    w: 118,
    d: 98,
    h: 13,
    color: '#0284c7',
    accent: '#0ea5e9',
    blockRange: 'A壁 / W–N (南排) · M–B (北排)',
    entryNode: 'e7_entry',
    genres: {
      1: ['ゲーム(ネット・ソーシャル: HoYoverse 原神·崩铁·崩3·绝区零 / NIKKE / 嘟嘟脸 / 鸣潮 / 世界计划プロセカ / 少前 / 第五人格 / 机战少女Alice / 汹涌海豚 / LOL·MMO)'],
      2: ['同人ソフト (自制游戏/IT技术书/复古PC/Unity/VR)', '東方Project', 'デジタル(その他: 同人音乐DTM / VOCALOID 初音未来 / VOICEROID / 视频)'],
      3: ['男性向 (男性向同人)'],
    },
    notes: '全馆单体最大展厅(11,680㎡)，官方图册为南北双排区块（近连廊 W–N，北排 M–B，3日目无 N/O）。入口设东7服务台/失物/准备会贩售，Link Space 设授乳室，东南角设【邮局ゆうパック快递】，馆外天线广场 13:00–16:00 开放 Cosplay 区。',
  },
  {
    id: 'east8',
    name: '东8馆 (Cosplay)',
    jpName: '東8ホール (コスプレ)',
    wing: 'east_new',
    wingLabel: '东新展示栋',
    floor: '1F',
    type: 'cosplay',
    status: 'active',
    area: 3080,
    x: 620,
    z: 42,
    w: 60,
    d: 52,
    h: 12,
    color: '#db2777',
    accent: '#ec4899',
    blockRange: '室内/外 Cosplay 摄影区',
    entryNode: 'e8_entry',
    genres: {
      1: ['室内+室外 Cosplay 摄影区 (10:30–16:30)'],
      2: ['室内+室外 Cosplay 摄影区 (10:30–16:30)'],
      3: ['室内+室外 Cosplay 摄影区 (10:30–16:00)'],
    },
    notes: 'C109 东区主力室内+室外 Cosplay 摄影区（须凭 Cosplay 登记证「ちぇんじ」），紧邻 Link Space 授乳室与洗手间。',
  },

  // ======================== WEST 1-2 (CIRCLES, 1F) ========================
  {
    id: 'west1',
    name: '西1馆',
    jpName: '西1ホール',
    wing: 'west',
    wingLabel: '西展示栋 1F',
    floor: '1F',
    type: 'circle',
    status: 'active',
    area: 8880,
    x: 72,
    z: 155,
    w: 68,
    d: 130,
    h: 12,
    color: '#0d9488',
    accent: '#14b8a6',
    blockRange: 'め壁 / へ–む(前) · つ–ふ(后)',
    entryNode: 'w1_entry',
    genres: {
      1: ['TYPE-MOON (Fate/FGO/月姬/魔法使之夜/空之境界)', 'ゲーム(電源不要: TRPG克苏鲁/桌游/TCG卡牌/麻将)'],
      2: ['コスプレ (Cosplay写真集/服装纸型/摄影器材)', 'VTuber (バーチャルYouTuber)'],
      3: ['創作(少女)', '創作(少年)', '学漫 (高校/大学漫研)'],
    },
    notes: '西展示栋1F东侧，官方平面为南北双排纵列（前排 へ–む、后排 つ–ふ）及外周壁摊 め01–73（前墙01–15 / 东外墙16–39 / 后墙40–57 / 中庭侧58–61·66–73；20与62–65空位）。馆外东侧坡道设佐川急便搬出点，中庭侧设 CELSYS 画材与饮料贩售。',
  },
  {
    id: 'west2',
    name: '西2馆',
    jpName: '西2ホール',
    wing: 'west',
    wingLabel: '西展示栋 1F',
    floor: '1F',
    type: 'circle',
    status: 'active',
    area: 8880,
    x: -56,
    z: 155,
    w: 68,
    d: 130,
    h: 12,
    color: '#0d9488',
    accent: '#14b8a6',
    blockRange: 'あ壁 / い–か(前) · き–ち(后)',
    entryNode: 'w2_entry',
    genres: {
      1: ['アイドルマスター (偶像大师: 灰姑娘/百万/闪耀色彩/学园偶像大师)', 'ラブライブ！ (LoveLive! 虹咲/水团/星团/莲之空/イキヅライブ)'],
      2: ['VTuber (Hololive / 彩虹社 / 虚拟主播)', 'コスプレ (Cosplay写真/同人)'],
      3: ['ギャルゲー (美少女游戏: Leaf/Key/âge/柚子社/八月社/A社/ケロQ/对魔忍/BanG Dream!/D4DJ/IDOLY PRIDE/电音部)', '学漫', '創作(少年)'],
    },
    notes: '西展示栋1F西侧，官方平面为南北双排纵列（前排 い–か、后排 き–ち）及外周壁摊 あ01–73（前墙01–15 / 西外墙16–39 / 后墙40–57 / 中庭侧58–61·66–73；2日目无「き」区，あ16–21/35/62–65空位）。前西角设黑猫ヤマト快递收件点。',
  },

  // ======================== WEST 3-4 + ROOFTOP (CORPORATE / COSPLAY, 4F) ========================
  {
    id: 'west3',
    name: '西3馆 (企业摊)',
    jpName: '西3ホール (企業ブース)',
    wing: 'west',
    wingLabel: '西展示栋 4F',
    floor: '4F',
    type: 'corporate',
    status: 'active',
    area: 4680,
    x: 72,
    z: 178,
    w: 68,
    d: 76,
    h: 14,
    color: '#d97706',
    accent: '#f59e0b',
    blockRange: '企业摊 No.1111–1272 / 1911–1923 (40社)',
    entryNode: 'w3_entry',
    genres: {
      1: ['企业展位 40社 (Yostar / KADOKAWA / GRYPHLINE / TYPE-MOON / 蜜瓜 / 虎穴 / 少前2 等) ~17:00'],
      2: ['企业展位 40社 (Yostar / KADOKAWA / GRYPHLINE / TYPE-MOON / 蜜瓜 / 虎穴 / 少前2 等) ~17:00'],
      3: ['企业展位 40社 (12/31 提前至 16:00 结束)'],
    },
    notes: '位于西1馆正上方4F！含11xx/12xx及西侧1911–1923共40家官方企业展位，与西4馆连通。',
  },
  {
    id: 'west4',
    name: '西4馆 (企业摊)',
    jpName: '西4ホール (企業ブース)',
    wing: 'west',
    wingLabel: '西展示栋 4F',
    floor: '4F',
    type: 'corporate',
    status: 'active',
    area: 6840,
    x: -56,
    z: 165,
    w: 68,
    d: 102,
    h: 14,
    color: '#d97706',
    accent: '#f59e0b',
    blockRange: '企业摊 No.1321–1461 / 1931–1943 (27社)',
    entryNode: 'w4_entry',
    genres: {
      1: ['企业展位 27社 (白银之城 / MIRESI / Muv-Luv / 莲之空 / 闪乱神乐 / TERBIS / アクアプラス 等) ~17:00'],
      2: ['企业展位 27社 (白银之城 / MIRESI / Muv-Luv / 莲之空 / 闪乱神乐 / TERBIS / アクアプラス 等) ~17:00'],
      3: ['企业展位 27社 (12/31 提前至 16:00 结束)'],
    },
    notes: '位于西2馆正上方4F，含13xx/14xx/1931–1943共27家企业展位与学校展示角；入口设【西4服务台(`i`)、准备会贩售(`販`)、失物招领(`?`)】，货车坪有柑橘餐车(10:30–17:00，3日目至16:00)。',
  },
  {
    id: 'rooftop',
    name: '屋上展示场 (Cosplay)',
    jpName: '屋上展示場 (コスプレ)',
    wing: 'west',
    wingLabel: '西展示栋 4F 露天',
    floor: '4F',
    type: 'cosplay',
    status: 'active',
    area: 6000,
    x: 42,
    z: 112,
    w: 128,
    d: 52,
    h: 2,
    color: '#db2777',
    accent: '#f472b6',
    blockRange: '露天屋顶 Cosplay 区 (12:00开放)',
    entryNode: 'rooftop_entry',
    genres: {
      1: ['西4F露天屋顶 Cosplay 摄影区 (12:00–16:30) · 餐车 7:30–16:30'],
      2: ['西4F露天屋顶 Cosplay 摄影区 (12:00–16:30) · 餐车 7:30–16:30'],
      3: ['西4F露天屋顶 Cosplay 摄影区 (12:00–16:00) · 餐车 7:30–16:00'],
    },
    notes: '西展示栋4F室外屋顶广场（上午用于西南区Early入场待机，12:00后开放Cosplay区），设洗手间、吸烟区与炸鸡/烤肉串餐车；冬CM海风大注意保暖！',
  },

  // ======================== SOUTH 1-2 (CIRCLES, 1F) ========================
  {
    id: 'south1',
    name: '南1馆',
    jpName: '南1ホール',
    wing: 'south',
    wingLabel: '南展示栋 1F',
    floor: '1F',
    type: 'circle',
    status: 'active',
    area: 5000,
    x: -140,
    z: 198,
    w: 72,
    d: 72,
    h: 12,
    color: '#4f46e5',
    accent: '#6366f1',
    blockRange: 'a33–54 / k–t',
    entryNode: 's1_entry',
    genres: {
      1: ['艦これ (舰队Collection)', 'アズールレーン (碧蓝航线)', 'ウマ娘 (赛马娘)'],
      2: ['VTuber (バーチャルYouTuber)', 'オリジナル雑貨 (原创杂货/饰品/娃娃)'],
      3: ['歴史・創作(文芸・小説: 日本史/世界史/三国志/原创小说)', '評論・情報 (评论/情报/技术本/饮食/医疗/赛马)'],
    },
    notes: '南展示栋1F北侧展厅，1F内设南区本部(`地`)与 コミナビ 画材；正上方 2F 连廊设【南1馆2F常设救护室 (7:30–18:00)】、LAWSON 便利店与婴儿护理室。',
  },
  {
    id: 'south2',
    name: '南2馆',
    jpName: '南2ホール',
    wing: 'south',
    wingLabel: '南展示栋 1F',
    floor: '1F',
    type: 'circle',
    status: 'active',
    area: 5000,
    x: -140,
    z: 274,
    w: 72,
    d: 72,
    h: 12,
    color: '#4f46e5',
    accent: '#6366f1',
    blockRange: 'a01–32 / b–j',
    entryNode: 's2_entry',
    genres: {
      1: ['ウマ娘 (赛马娘)', 'アズールレーン (碧蓝航线)', '艦これ (舰队Collection)'],
      2: ['オリジナル雑貨 (原创杂货/服饰/饰品/Doll)', 'VTuber'],
      3: ['評論・情報 (评论/活动/饮食/医疗/育儿/赛马/技术书)', '歴史・創作(文芸・小説)'],
    },
    notes: '南展示栋1F南侧展厅，与南1馆连通（排布由南向北 b→j 衔接南1 k→t），东侧设【南2服务台(`i`)、准备会贩售(`販`)与失物招领(`?`)】。',
  },

  // ======================== SOUTH 3-4 (CORPORATE, 4F) ========================
  {
    id: 'south3',
    name: '南3馆 (企业摊)',
    jpName: '南3ホール (企業ブース)',
    wing: 'south',
    wingLabel: '南展示栋 4F',
    floor: '4F',
    type: 'corporate',
    status: 'active',
    area: 5000,
    x: -140,
    z: 198,
    w: 72,
    d: 72,
    h: 14,
    color: '#e11d48',
    accent: '#f43f5e',
    blockRange: '企业摊 No.2121–2345 / 2911–2916 / Girls Area 111–913 (42社)',
    entryNode: 's3_entry',
    genres: {
      1: ['企业展位 42社 (ANIPLEX / ufotable / 武士道 / 秋田书店 / 光荣特库摩 / 二次元COSPA / 女性向Girls Area 等) ~17:00'],
      2: ['企业展位 42社 (ANIPLEX / ufotable / 武士道 / 秋田书店 / 光荣特库摩 / 二次元COSPA / 女性向Girls Area 等) ~17:00'],
      3: ['企业展位 42社 (12/31 提前至 16:00 结束)'],
    },
    notes: '位于南1馆正上方4F，含女性向「ガールズエリア (111–122/911–913)」共42社。入口设【南3信息台(`i`)，仅咨询不售准备会周边】，4F设婴儿护理室。',
  },
  {
    id: 'south4',
    name: '南4馆 (企业摊)',
    jpName: '南4ホール (企業ブース)',
    wing: 'south',
    wingLabel: '南展示栋 4F',
    floor: '4F',
    type: 'corporate',
    status: 'active',
    area: 5000,
    x: -140,
    z: 274,
    w: 72,
    d: 72,
    h: 14,
    color: '#e11d48',
    accent: '#f43f5e',
    blockRange: '企业摊 No.2411–2641 (18社)',
    entryNode: 's4_entry',
    genres: {
      1: ['企业展位 18社 (hololive / 崩铁&绝区零 物贩&展示 / 胜利女神NIKKE / 棕色尘埃2 / NTE / Muse Dash 2 等) ~17:00'],
      2: ['企业展位 18社 (hololive / 崩铁&绝区零 物贩&展示 / 胜利女神NIKKE / 棕色尘埃2 / NTE / Muse Dash 2 等) ~17:00'],
      3: ['企业展位 18社 (12/31 提前至 16:00 结束)'],
    },
    notes: '位于南2馆正上方4F，汇集18家大型手游/VTuber企业展台；4F外廊旁设【FOOD SQUARE 餐厅 (116席 11:00–16:00)】及婴儿护理室。',
  },
];

export const HALL_BY_ID = Object.fromEntries(HALLS.map((h) => [h.id, h]));

/**
 * Key Venue Landmarks & Official C109 Facilities (Strictly mapped from C109CtlgNotes.pdf P10–34)
 */
export const LANDMARKS = [
  // ---- Stations & Main Concourse Hubs ----
  {
    id: 'lm_kokusai',
    name: '国际展示场站 (临海线 / BRT)',
    jpName: 'りんかい線 国際展示場駅・東京BRT',
    category: 'station',
    floor: '2F',
    x: 49,
    z: -410,
    nodeId: 'st_kokusai',
    desc: '临海线最近车站（C109限定卡面一日券¥730），经东步道桥与やぐら橋步行约7分至入口广场。东京BRT停靠本站站前环岛（不停会议栋1F巴士站）；14–17时返程拥挤可改用东京电讯港站。',
  },
  {
    id: 'lm_bigsight_st',
    name: '东京Big Sight站 (海鸥线)',
    jpName: 'ゆりかもめ 東京ビッグサイト駅',
    category: 'station',
    floor: '2F',
    x: -175,
    z: -165,
    nodeId: 'st_bigsight',
    desc: '海鸥线最近车站，2F高架连廊直通入口广场（约3分）及西侧 TFT 西馆更衣室/寄存处。',
  },
  {
    id: 'lm_eplus_am',
    name: '🎟️ eplus 开场前取票/换手环 (8:00–12:30)',
    jpName: 'eplus QR引換所 (当日8:00–12:30 · 国際展示場駅西側)',
    category: 'hub',
    floor: '2F',
    x: -10,
    z: -386,
    nodeId: 'eplus_am_exchange',
    desc: '⚠️ C109 官方变更的新位置！开场前（8:00–12:30）持海外 eplus QR 电子票须在此（临海线「国际展示场站 R03」出站正西侧、西午前待机列入口旁）兑换当日实体午前手环，戴上手腕后方可排队入场（官方强推乘临海线直达）。',
  },
  {
    id: 'lm_eplus_pm',
    name: '🎟️ eplus 午后/次日提前取票 (12:30~/13:30~)',
    jpName: 'eplus QR引換所 (当日12:30~ / 翌日以降13:30~ · 入口广场)',
    category: 'hub',
    floor: '2F',
    x: -18,
    z: -84,
    nodeId: 'eplus_pm_exchange',
    desc: '位于 2F 入口广场（倒金字塔正下方、西南入场口/午后当日券旁）。① 12:30 后兑换当日 eplus 手环；② 💡省时神技：13:30 起可在此提前将 Day 2 / Day 3 的 eplus QR 码一次性换出实体手环，次日早上免排国际展示场站换票！',
  },
  {
    id: 'lm_plaza',
    name: '入口广场 (2F室外 · 7-11/Tully\'s)',
    jpName: 'エントランスプラザ (2F)',
    category: 'hub',
    floor: '2F',
    x: 0,
    z: -72,
    nodeId: 'entrance_plaza',
    desc: '倒金字塔正前方广场。西侧设 7-Eleven 与 Tully\'s (8:00–19:00)、西南区Early入场核验(Tully\'s旁 8:00~)与当日午后手环贩售(大屏旁 12:30~ ¥1,000)。1F下方为巴士/出租车站。',
  },
  {
    id: 'lm_entrance_hall',
    name: '中央入口大厅 · 灰大玉 (2F)',
    jpName: 'エントランスホール (灰大玉・LAWSON・授乳室)',
    category: 'sphere',
    floor: '2F',
    x: 0,
    z: 0,
    nodeId: 'entrance_hall',
    desc: '全馆交通总枢纽！设 LAWSON、PRONTO(8:00–19:00)、ATM、授乳室及商务服务台。左通东画廊、直行西展示栋、外廊通南展示栋，扶梯直上6F男子更衣室/7F寄存处。',
  },
  {
    id: 'lm_red_sphere',
    name: '东区集合点 · 红大玉 (2F)',
    jpName: '東地区ガレリア2F (赤大玉)',
    category: 'sphere',
    floor: '2F',
    x: 245,
    z: 0,
    nodeId: 'galleria_start',
    desc: '东画廊2F入口标志性红球。2F设餐饮区（东京湾厨房/源ちゃん/香港饮茶楼正常营业；全家/Royal/C&C改修休止），乘下行扶梯至1F东1–3馆。',
  },
  {
    id: 'lm_blue_sphere',
    name: '西中庭 · 蓝大玉 / 失物一斉返却总口 (1F)',
    jpName: '西アトリウム1F (青大玉・落し物一斉返却・販・ヤマト)',
    category: 'sphere',
    floor: '1F',
    x: 8,
    z: 145,
    nodeId: 'west_atrium_1f',
    desc: '西1/西2中央中庭：设西区服务台(`i`)、准备会贩售(`販`)、CELSYS画材、饮料贩售、黑猫纸箱售卖及每日闭馆后【失物一斉返却总窗口 (1–2日目16:30–17:30 / 3日目16:00–17:00)】。',
  },
  {
    id: 'lm_link_space',
    name: '东7/东8 Link Space 连结大厅 (授乳室)',
    jpName: 'リンクスペース (東7・東8連絡・授乳室)',
    category: 'hub',
    floor: '1F',
    x: 625,
    z: 0,
    nodeId: 'link_space',
    desc: '连接东画廊、东7社团馆与东8 Cosplay 馆的1F通道大厅，内设东区【授乳室】与洗手间。',
  },
  {
    id: 'lm_south_concourse',
    name: '南展示栋 2F 连廊大厅 (LAWSON/护理室)',
    jpName: '南展示棟 2Fコンコース',
    category: 'hub',
    floor: '2F',
    x: -100,
    z: 184,
    nodeId: 'south_2f_hub',
    desc: '南1/2社团馆(下1F)与南3/4企业馆(上4F)的立体换乘大厅，旁设南1馆2F救护室、LAWSON便利店、储物柜及2处婴儿护理室。',
  },
  {
    id: 'lm_west_east_crosswalk',
    name: '🚦 东西栋间 1F 室外过马路 (横断歩道)',
    jpName: '西1外周〜東1西口 屋外横断歩道 (1F公道)',
    category: 'hub',
    floor: '1F',
    x: 172,
    z: 78,
    nodeId: 'road_cross_w',
    desc: '连接西1馆1F外周与东1馆西口的地面斑马线（横穿2F北连廊正下方公道）。Comiket 高峰期常作为「西→东」主力分流通道，与2F室内「东→西」连廊形成环线；过街请遵从红绿灯与警备员引导（改修或雨天可能临时改道）。',
  },

  // ---- Official Cosplay Areas, Changing Rooms & Paid Cloakrooms ----
  {
    id: 'lm_garden_cosplay',
    name: '庭园 Cosplay 区 (会议栋1F北侧外)',
    jpName: '庭園 コスプレエリア (10:30–16:30)',
    category: 'cosplay',
    floor: '1F',
    x: 56,
    z: -54,
    nodeId: 'garden_cosplay',
    desc: 'C109 官方4大 Cosplay 区之一！位于会议栋1F北侧室外庭园，开放 10:30–16:30（3日目至16:00），设角煮包/可丽饼餐车 (9:10–16:30，3日目至16:00)，紧邻北连廊1F餐厅街。',
  },
  {
    id: 'lm_e7_antenna',
    name: '东7馆外 天线广场 Cosplay 区',
    jpName: '東7ホール外 アンテナサイト (13:00–16:00)',
    category: 'cosplay',
    floor: '1F',
    x: 712,
    z: -62,
    nodeId: 'e7_antenna',
    desc: 'C109 官方东区室外 Cosplay 区，位于东7馆东侧天线广场，开放时间为每日 13:00–16:00。',
  },
  {
    id: 'lm_changing_w',
    name: '会议栋 1F 女子更衣室 & 会议栋救护室',
    jpName: '会議棟1F 女子更衣室(レセプションホール)・救護室',
    category: 'facility',
    floor: '1F',
    x: -24,
    z: -12,
    nodeId: 'conf_1f',
    desc: 'Cosplay 女子更衣室(10:30–17:30，3日目至17:00，入口15:30前登记¥500) 及 会议栋1F常设救护室 (7:30–18:00，3日目至16:00)。',
  },
  {
    id: 'lm_changing_m',
    name: '会议栋 6F 男子更衣室 (2F梯口)',
    jpName: '会議棟6F 男子更衣室 (2Fエスカレーター)',
    category: 'facility',
    floor: '2F',
    x: 22,
    z: -12,
    nodeId: 'entrance_hall',
    desc: '由中央入口大厅2F乘专梯上6F。Cosplay 男子更衣室(10:30–17:30，3日目至17:00，15:30前登记¥500)。',
  },
  {
    id: 'lm_cloak_conf7',
    name: '会议栋 7F 有料寄存处 (クローク)',
    jpName: '会議棟7F クローク (10:30–16:30)',
    category: 'facility',
    floor: '2F',
    x: 24,
    z: 12,
    nodeId: 'entrance_hall',
    desc: '由会议栋2F乘梯上7F。官方行李寄存 ¥500/件（任一边超过120cm加收¥300），10:30–16:30（3日目至16:00），额满即止。',
  },
  {
    id: 'lm_tft_changing',
    name: 'TFT 西馆 2F 更衣室 & 寄存处',
    jpName: 'TFT西館2F 男女更衣室(ホール500/1000)・クローク',
    category: 'facility',
    floor: '2F',
    x: -235,
    z: -185,
    nodeId: 'tft_west',
    desc: '紧邻东京Big Sight站！男子 Hall 500 / 女子 Hall 1000（8:00起供更衣室先行入场，返程换装所有人可用）；有料寄存处 8:30–16:30（3日目16:00，¥500/件）。2F亦有多家餐厅（すき家/CoCo壹/Subway等）。',
  },

  // ---- Official First Aid Rooms, Info / Official Shops, Parcel Delivery & Dining ----
  {
    id: 'lm_firstaid_e1',
    name: '🏥 东1馆 1F 救护室 (主办者事务室)',
    jpName: '東1ホール主催者事務室 救護室 (7:30–18:00)',
    category: 'medical',
    floor: '1F',
    x: 322,
    z: 16,
    nodeId: 'e1_entry',
    desc: 'C109 东区常设救护室（位于东1与东2馆间画廊侧），驻有志愿医护人员提供应急处理。开放 7:30–18:00（3日目至16:00）；入内可能需要佩戴口罩。',
  },
  {
    id: 'lm_firstaid_s1',
    name: '🏥 南1馆 2F 救护室 & LAWSON',
    jpName: '南1ホール2F 救護室・ローソン (7:30–18:00)',
    category: 'medical',
    floor: '2F',
    x: -96,
    z: 174,
    nodeId: 'south_2f_hub',
    desc: 'C109 南区常设救护室（7:30–18:00，3日目至16:00），紧邻南2F LAWSON 便利店、储物柜与婴儿护理室。',
  },
  {
    id: 'lm_info_e2',
    name: 'ℹ️ 东2馆 服务台 / 准备会贩售 / 失物',
    jpName: '東2ホール インフォメーション・販・落し物・Wacom',
    category: 'service',
    floor: '1F',
    x: 405,
    z: 18,
    nodeId: 'e2_entry',
    desc: '东区综合服务台、失物招领(8:00–16:00，3日目至15:00)与准备会官方贩售（C109目录¥3,000 / 纸袋大¥300 / C110申込書¥500），旁设 Wacom 画材摊。',
  },
  {
    id: 'lm_info_e7',
    name: 'ℹ️ 东7馆 服务台 / 准备会贩售 / 失物',
    jpName: '東7ホール インフォメーション・販・落し物',
    category: 'service',
    floor: '1F',
    x: 636,
    z: -14,
    nodeId: 'e7_entry',
    desc: '东7入口 Link Space 侧：中央口设服务台与失物窗口，西口侧设准备会贩售摊位，通道内设授乳室。',
  },
  {
    id: 'lm_info_w4',
    name: 'ℹ️ 西4馆 4F 服务台 / 准备会贩售 / 失物',
    jpName: '西4ホール インフォメーション・販・落し物 (4F)',
    category: 'service',
    floor: '4F',
    x: -18,
    z: 158,
    nodeId: 'w4_entry',
    desc: '西展示栋4F企业区综合服务台、失物窗口与准备会官方贩售点。',
  },
  {
    id: 'lm_west3_outdoor_yard',
    name: '🧣 西3屋外 · 4F货车坪 (1151终末地围巾外排)',
    jpName: '西3ホール トラックヤード (4F屋外待機列)',
    category: 'hub',
    floor: '4F',
    x: 118,
    z: 192,
    nodeId: 'w3_outdoor_yard',
    desc: '西3馆东侧外墙卷帘门外的 4F 露天高架货车坪（与西3馆同平层、紧贴 1111 Yostar / 1141 KADOKAWA / 1151 GRYPHLINE 终末地背后）。从馆内 1151 展位旁听工作人员引导出卷帘门接队尾（⚠️确认牌子是「ポカポカ企画/围巾」而非「物販」；海风极冷注意保暖！）。',
  },
  {
    id: 'lm_west4_outdoor_yard',
    name: '🚚 西4屋外 · 4F货车坪 (白银/莲之空外排·餐车)',
    jpName: '西4ホール トラックヤード (4F屋外待機列・キッチンカー)',
    category: 'hub',
    floor: '4F',
    x: -56,
    z: 226,
    nodeId: 'w4_outdoor_yard',
    desc: '西4馆南侧外墙卷帘门外的 4F 露天高架货车坪（紧贴 1351 莲之空 / 1361 白银之城背后），用于承接西4热门企业摊室外长队并设有餐车（10:30–17:00，3日目至16:00）。注意不要与西3货车坪混淆！',
  },
  {
    id: 'lm_info_s2',
    name: 'ℹ️ 南2馆 1F 服务台 / 准备会贩售 / 失物',
    jpName: '南2ホール インフォメーション・販・落し物 (1F)',
    category: 'service',
    floor: '1F',
    x: -106,
    z: 252,
    nodeId: 's2_entry',
    desc: '南展示栋1F服务台、失物招领与准备会官方贩售点（南3馆4F仅设咨询台不售周边）。',
  },
  {
    id: 'lm_parcel_east',
    name: '📦 东区快递搬出 (佐川急便 / 东7ゆうパック)',
    jpName: '宅配便搬出受付 (東1佐川・東7ゆうパック / 午后–17:00)',
    category: 'parcel',
    floor: '1F',
    x: 234,
    z: 16,
    nodeId: 'e1_exit_west',
    desc: '东1西口外为佐川急便，东7东南角为邮局ゆうパック。午后起至17:00受理；【仅支持信用卡/电子货币，不可现金】，请提前自行打包并线上填单！',
  },
  {
    id: 'lm_parcel_west',
    name: '📦 西区快递搬出 (黑猫ヤマト / 西1佐川)',
    jpName: '宅配便搬出受付 (西中庭/西2ヤマト・西1佐川 / 午后–17:00)',
    category: 'parcel',
    floor: '1F',
    x: -26,
    z: 112,
    nodeId: 'west_atrium_1f',
    desc: '西中庭1F售卖黑猫纸箱(8/10/12号/海报筒)，西2前西角黑猫收件，西1东坡道佐川急便。午后起至17:00受理，【仅支持无现金支付】。',
  },
  {
    id: 'lm_dining_conf1',
    name: '🍽️ 会议栋 1F Eat iT! 美食广场 & 星巴克餐厅街',
    jpName: '会議棟1F Eat iT!(422席) / 北コンコース1Fレストラン街',
    category: 'dining',
    floor: '1F',
    x: 24,
    z: 12,
    nodeId: 'conf_1f_east',
    desc: 'Eat iT! 422席大型美食广场(11:00–17:00)；紧邻北连廊1F餐厅街：星巴克(8:00–19:00)、マーメイド(11–17)、日比谷マツモトロー(11–17)、大吉乌冬(11–15)。',
  },
  {
    id: 'lm_dining_e2',
    name: '🍜 东栋 2F 餐饮区 (全家/Royal/C&C改修休止)',
    jpName: '東棟2F 飲食店 (東京ベイキッチン・源ちゃん・香港飲茶楼)',
    category: 'dining',
    floor: '2F',
    x: 330,
    z: -6,
    nodeId: 'galleria_e1',
    desc: '正常营业：东京湾厨房(11–17)、筑地食堂源ちゃん(11–16)、香港饮茶楼(11–16)。⚠️ 注意：因东4–6改修工事，东栋2F FamilyMart、Royal Cafeteria、C&C咖喱全程休止！',
  },
  {
    id: 'lm_dining_s4',
    name: '🍔 南栋 4F FOOD SQUARE 餐厅',
    jpName: '南展示棟4F FOOD SQUARE (116席 11:00–16:00)',
    category: 'dining',
    floor: '4F',
    x: -102,
    z: 238,
    nodeId: 'south_4f_foyer_s4',
    desc: '南展示栋4F明亮餐厅（116席，11:00–16:00），供应拉面与手工汉堡，紧邻南4F婴儿护理室。',
  },
];

/**
 * Generate exact C109 Official Circle Booth Blocks from C109AppealEnclosure.pdf!
 * Every hall gets realistic wall blocks + island block columns with exact space numbering!
 */
function buildC109CircleBlocks() {
  const blocks = [];

  // Helper to push an island or wall block
  const addBlock = (opts) => {
    const kind = opts.kind || 'island';
    blocks.push({
      id: kind === 'wall' ? `${opts.hallId}_${opts.code}_${opts.minSpace}_${opts.maxSpace}` : `${opts.hallId}_${opts.code}`,
      hallId: opts.hallId,
      code: opts.code,
      label: opts.label || opts.code,
      kind, // 'wall' | 'island' | 'shutter'
      wallSide: opts.wallSide || null, // Exterior hall wall behind this wall block: 'N' | 'S' | 'E' | 'W'
      faceSide: opts.faceSide || null, // Explicit inward aisle face for interior wall dividers: 'N' | 'S' | 'E' | 'W'
      blockBehind: opts.blockBehind || null, // Optional { minX, maxX, minZ, maxZ } interior cutout blocked behind wall
      floor: '1F',
      x: opts.x,
      z: opts.z,
      w: opts.w,
      d: opts.d,
      minSpace: opts.minSpace,
      maxSpace: opts.maxSpace,
      spaceAxis: opts.spaceAxis || 'z', // which axis numbers run along
      reverseNumbers: !!opts.reverseNumbers,
      absentDays: opts.absentDays || [],
      emptySpaces: opts.emptySpaces || '',
      boothType: 'circle',
      searchKeys: [
        `${HALL_BY_ID[opts.hallId].name} ${opts.code}`,
        `${HALL_BY_ID[opts.hallId].jpName} ${opts.code}`,
        `${opts.hallId} ${opts.code}`,
        opts.code,
      ],
    });
  };

  // ==================== 1. EAST 1, 2, 3 (Katakana ア + イ〜ユ · Official Perimeter Walls from C109AppealEnclosure.pdf P3!) ====================
  // East 1 (X: 235..325, Z: 20..110):
  //  - Outer West Wall ア01-22 (01 near Galleria -Z -> 22 near Bay +Z)
  //  - South/Bay Wall ア23-39 (23 at West -X -> 39 at East +X)
  //  - Islands イ〜シ (11 cols)
  addBlock({
    hallId: 'east1',
    code: 'ア',
    label: 'ア (01–22 西壁)',
    kind: 'wall',
    wallSide: 'W',
    x: 237.5,
    z: 64,
    w: 4.0,
    d: 68,
    minSpace: 1,
    maxSpace: 22,
    spaceAxis: 'z',
    reverseNumbers: false,
  });
  addBlock({
    hallId: 'east1',
    code: 'ア',
    label: 'ア (23–39 南壁)',
    kind: 'wall',
    wallSide: 'S',
    x: 282,
    z: 105.5,
    w: 76,
    d: 4.5,
    minSpace: 23,
    maxSpace: 39,
    spaceAxis: 'x',
    reverseNumbers: false,
  });
  const e1Islands = [
    { c: 'イ', max: 52, absent: [3] }, // Day 3 has no イ block!
    { c: 'ウ', max: 60 },
    { c: 'エ', max: 60 },
    { c: 'オ', max: 60 },
    { c: 'カ', max: 60 },
    { c: 'キ', max: 60 },
    { c: 'ク', max: 60 },
    { c: 'ケ', max: 60 },
    { c: 'コ', max: 60 },
    { c: 'サ', max: 60 },
    { c: 'シ', max: 60 },
  ];
  e1Islands.forEach((b, idx) => {
    const x = 246.5 + idx * 7.2;
    addBlock({
      hallId: 'east1',
      code: b.c,
      kind: 'island',
      x,
      z: 62,
      w: 3.8,
      d: 62,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
      absentDays: b.absent || [],
    });
  });

  // East 2 (X: 335..425, Z: 20..110): South/Bay Wall ア40-56, Islands ス〜ハ (14 cols)
  addBlock({
    hallId: 'east2',
    code: 'ア',
    label: 'ア (40–56 南壁)',
    kind: 'wall',
    wallSide: 'S',
    x: 380,
    z: 105.5,
    w: 80,
    d: 4.5,
    minSpace: 40,
    maxSpace: 56,
    spaceAxis: 'x',
    reverseNumbers: false,
  });
  const e2Islands = [
    { c: 'ス', max: 48 },
    { c: 'セ', max: 48 },
    { c: 'ソ', max: 60 },
    { c: 'タ', max: 60 },
    { c: 'チ', max: 60 },
    { c: 'ツ', max: 60 },
    { c: 'テ', max: 60 },
    { c: 'ト', max: 60 },
    { c: 'ナ', max: 60 },
    { c: 'ニ', max: 60 },
    { c: 'ヌ', max: 60 },
    { c: 'ネ', max: 60 },
    { c: 'ノ', max: 48 },
    { c: 'ハ', max: 48 },
  ];
  e2Islands.forEach((b, idx) => {
    const x = 342 + idx * 5.85;
    addBlock({
      hallId: 'east2',
      code: b.c,
      kind: 'island',
      x,
      z: 62,
      w: 3.4,
      d: b.max === 48 ? 52 : 62,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
    });
  });

  // East 3 (X: 435..525, Z: 20..110):
  //  - South/Bay Wall ア57-73 (57 at West -X -> 73 at East +X)
  //  - Outer East Wall ア74-95 (74 at Bay +Z -> 95 near Galleria -Z; 89-92 empty)
  //  - Islands ヒ〜ユ (11 cols)
  addBlock({
    hallId: 'east3',
    code: 'ア',
    label: 'ア (57–73 南壁)',
    kind: 'wall',
    wallSide: 'S',
    x: 478,
    z: 105.5,
    w: 76,
    d: 4.5,
    minSpace: 57,
    maxSpace: 73,
    spaceAxis: 'x',
    reverseNumbers: false,
  });
  addBlock({
    hallId: 'east3',
    code: 'ア',
    label: 'ア (74–95 东壁)',
    kind: 'wall',
    wallSide: 'E',
    x: 522.5,
    z: 64,
    w: 4.0,
    d: 68,
    minSpace: 74,
    maxSpace: 95,
    spaceAxis: 'z',
    reverseNumbers: true,
    emptySpaces: '89–92空位',
  });
  const e3Islands = [
    { c: 'ヒ', max: 60 },
    { c: 'フ', max: 60 },
    { c: 'ヘ', max: 60 },
    { c: 'ホ', max: 60 },
    { c: 'マ', max: 60 },
    { c: 'ミ', max: 60 },
    { c: 'ム', max: 60 },
    { c: 'メ', max: 60 },
    { c: 'モ', max: 60 },
    { c: 'ヤ', max: 60 },
    { c: 'ユ', max: 52 },
  ];
  e3Islands.forEach((b, idx) => {
    const x = 441.5 + idx * 7.2;
    addBlock({
      hallId: 'east3',
      code: b.c,
      kind: 'island',
      x,
      z: 62,
      w: 3.8,
      d: 62,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
    });
  });

  // ==================== 2. EAST 7 (Uppercase A–W · Official 3-Wall Perimeter + 2-Tier Layout from C109AppealEnclosure.pdf P4!) ====================
  // East 7 (X: 575..693, Z: -114..-16):
  //  - East Wall A01–18 (01 near Link Space +Z -> 18 near B/North -Z)
  //  - North Wall A19–34 (19 above F at +X -> 34 above M at -X)
  //  - West Wall A35–48 (35 beside upper W at -Z -> 48 near Link Space +Z, clear of e7_entry_w at x=585, z=-20)
  //  - South Tier (near Link Space): W V U T S R Q P O N
  //  - North Tier (deeper north): M L K J I H G F E D C B
  addBlock({
    hallId: 'east7',
    code: 'A',
    label: 'A (01–18 东壁)',
    kind: 'wall',
    wallSide: 'E',
    x: 688.5,
    z: -42,
    w: 4.5,
    d: 44,
    minSpace: 1,
    maxSpace: 18,
    spaceAxis: 'z',
    reverseNumbers: true,
  });
  addBlock({
    hallId: 'east7',
    code: 'A',
    label: 'A (19–34 北壁)',
    kind: 'wall',
    wallSide: 'N',
    x: 618,
    z: -110.0,
    w: 68,
    d: 4.5,
    minSpace: 19,
    maxSpace: 34,
    spaceAxis: 'x',
    reverseNumbers: true,
  });
  addBlock({
    hallId: 'east7',
    code: 'A',
    label: 'A (35–48 西壁)',
    kind: 'wall',
    wallSide: 'W',
    x: 578.5,
    z: -38,
    w: 4.2,
    d: 30,
    minSpace: 35,
    maxSpace: 48,
    spaceAxis: 'z',
    reverseNumbers: false,
  });
  const e7SouthTier = [
    { c: 'W', max: 48, d: 26 }, { c: 'V', max: 48, d: 26 }, { c: 'U', max: 48, d: 26 },
    { c: 'T', max: 48, d: 26 }, { c: 'S', max: 46, d: 26 }, { c: 'R', max: 46, d: 26 },
    { c: 'Q', max: 46, d: 26 }, { c: 'P', max: 24, d: 22 },
    { c: 'O', max: 24, d: 20, absent: [3] }, { c: 'N', max: 12, d: 12, absent: [3] },
  ];
  e7SouthTier.forEach((b, idx) => {
    const x = 587.5 + idx * 8.6;
    const zCenter = -51 + b.d / 2; // Flush with central cross-aisle at Z = -55!
    addBlock({
      hallId: 'east7',
      code: b.c,
      kind: 'island',
      x,
      z: zCenter,
      w: 4.0,
      d: b.d,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
      absentDays: b.absent || [],
    });
  });
  const e7NorthTier = [
    { c: 'M', max: 48 }, { c: 'L', max: 48 }, { c: 'K', max: 48 }, { c: 'J', max: 48 },
    { c: 'I', max: 48 }, { c: 'H', max: 48 }, { c: 'G', max: 48 }, { c: 'F', max: 48 },
    { c: 'E', max: 48 }, { c: 'D', max: 48 }, { c: 'C', max: 48 }, { c: 'B', max: 48 },
  ];
  e7NorthTier.forEach((b, idx) => {
    const x = 587 + idx * 8.5;
    addBlock({
      hallId: 'east7',
      code: b.c,
      kind: 'island',
      x,
      z: -80,
      w: 4.0,
      d: 35,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
    });
  });

  // ==================== 3. WEST 1 (Hiragana つ〜め · Official 5-Segment Perimeter Wall from C109AppealEnclosure.pdf P5!) ====================
  // West 1 (X: 38..106, Z: 90..220):
  //  - Front/North Wall め01–15 (01 near へ at -X -> 15 near む at +X)
  //  - Outer East Wall め16–39 (16 near front -Z -> 39 near back +Z; 20 empty)
  //  - Back/South/Bay Wall め40–57 (40 behind ふ at +X -> 57 behind つ at -X)
  //  - Mid-Atrium Toilet Divider め58–61 (58 at -X -> 61 at +X, facing +Z toward つ–と)
  //  - Front Atrium/West Wall め66–73 (66 near entrance +Z -> 73 near front -Z; 62–65 empty; clear of w1_entry at z=145!)
  addBlock({
    hallId: 'west1',
    code: 'め',
    label: 'め (01–15 前壁)',
    kind: 'wall',
    wallSide: 'N',
    x: 70,
    z: 93.5,
    w: 46,
    d: 4.0,
    minSpace: 1,
    maxSpace: 15,
    spaceAxis: 'x',
    reverseNumbers: false,
  });
  addBlock({
    hallId: 'west1',
    code: 'め',
    label: 'め (16–39 东壁)',
    kind: 'wall',
    wallSide: 'E',
    x: 102.5,
    z: 154,
    w: 4.2,
    d: 104,
    minSpace: 16,
    maxSpace: 39,
    spaceAxis: 'z',
    reverseNumbers: false,
    emptySpaces: '20空位',
  });
  addBlock({
    hallId: 'west1',
    code: 'め',
    label: 'め (40–57 后壁)',
    kind: 'wall',
    wallSide: 'S',
    x: 72,
    z: 216.5,
    w: 56,
    d: 4.2,
    minSpace: 40,
    maxSpace: 57,
    spaceAxis: 'x',
    reverseNumbers: true,
  });
  addBlock({
    hallId: 'west1',
    code: 'め',
    label: 'め (58–61 中庭壁)',
    kind: 'wall',
    faceSide: 'S',
    blockBehind: { minX: 38, maxX: 62, minZ: 153, maxZ: 167.3 },
    x: 52,
    z: 165.5,
    w: 15,
    d: 3.6,
    minSpace: 58,
    maxSpace: 61,
    spaceAxis: 'x',
    reverseNumbers: false,
    emptySpaces: '62–65空位',
  });
  addBlock({
    hallId: 'west1',
    code: 'め',
    label: 'め (66–73 西壁)',
    kind: 'wall',
    wallSide: 'W',
    x: 40.5,
    z: 118,
    w: 3.8,
    d: 34,
    minSpace: 66,
    maxSpace: 73,
    spaceAxis: 'z',
    reverseNumbers: true,
    emptySpaces: '62–65空位',
  });
  const w1FrontTier = [
    { c: 'へ', max: 52 }, { c: 'ほ', max: 52 }, { c: 'ま', max: 52 }, { c: 'み', max: 52 }, { c: 'む', max: 52 },
  ];
  w1FrontTier.forEach((b, idx) => {
    const x = 49.5 + idx * 10.2;
    addBlock({
      hallId: 'west1',
      code: b.c,
      kind: 'island',
      x,
      z: 123,
      w: 4.2,
      d: 38,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
    });
  });
  const w1BackTier = [
    { c: 'つ', max: 28 }, { c: 'て', max: 28 }, { c: 'と', max: 28 }, { c: 'な', max: 28 },
    { c: 'に', max: 26 }, { c: 'ぬ', max: 26 },
    { c: 'ね', max: 52 }, { c: 'の', max: 52 }, { c: 'は', max: 52 }, { c: 'ひ', max: 52 }, { c: 'ふ', max: 52 },
  ];
  w1BackTier.forEach((b, idx) => {
    const x = 45.5 + idx * 4.8;
    const isShort = b.max <= 28;
    const depth = isShort ? 30 : 46;
    const zCenter = isShort ? 190 : 182;
    addBlock({
      hallId: 'west1',
      code: b.c,
      kind: 'island',
      x,
      z: zCenter,
      w: 2.6,
      d: depth,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
    });
  });

  // ==================== 4. WEST 2 (Hiragana あ〜ち · Official 5-Segment Perimeter Wall from C109AppealEnclosure.pdf P5!) ====================
  // West 2 (X: -90..-22, Z: 90..220 — mirror of West 1):
  //  - Front/North Wall あ01–15 (01 near か at +X -> 15 near い at -X)
  //  - Outer West Wall あ16–39 (16 near front -Z -> 39 near back +Z; 16–21 & 35 empty)
  //  - Back/South/Bay Wall あ40–57 (40 behind き at -X -> 57 behind ち at +X)
  //  - Mid-Atrium Toilet Divider あ58–61 (58 at +X -> 61 at -X, facing +Z toward そ–ち)
  //  - Front Atrium/East Wall あ66–73 (66 near entrance +Z -> 73 near front -Z; 62–65 empty; clear of w2_entry at z=145!)
  addBlock({
    hallId: 'west2',
    code: 'あ',
    label: 'あ (01–15 前壁)',
    kind: 'wall',
    wallSide: 'N',
    x: -56,
    z: 93.5,
    w: 46,
    d: 4.0,
    minSpace: 1,
    maxSpace: 15,
    spaceAxis: 'x',
    reverseNumbers: true,
  });
  addBlock({
    hallId: 'west2',
    code: 'あ',
    label: 'あ (16–39 西壁)',
    kind: 'wall',
    wallSide: 'W',
    x: -86.5,
    z: 154,
    w: 4.2,
    d: 104,
    minSpace: 16,
    maxSpace: 39,
    spaceAxis: 'z',
    reverseNumbers: false,
    emptySpaces: '16–21 / 35空位',
  });
  addBlock({
    hallId: 'west2',
    code: 'あ',
    label: 'あ (40–57 后壁)',
    kind: 'wall',
    wallSide: 'S',
    x: -56,
    z: 216.5,
    w: 56,
    d: 4.2,
    minSpace: 40,
    maxSpace: 57,
    spaceAxis: 'x',
    reverseNumbers: false,
  });
  addBlock({
    hallId: 'west2',
    code: 'あ',
    label: 'あ (58–61 中庭壁)',
    kind: 'wall',
    faceSide: 'S',
    blockBehind: { minX: -46, maxX: -22, minZ: 153, maxZ: 167.3 },
    x: -36,
    z: 165.5,
    w: 15,
    d: 3.6,
    minSpace: 58,
    maxSpace: 61,
    spaceAxis: 'x',
    reverseNumbers: true,
    emptySpaces: '62–65空位',
  });
  addBlock({
    hallId: 'west2',
    code: 'あ',
    label: 'あ (66–73 东壁)',
    kind: 'wall',
    wallSide: 'E',
    x: -24.5,
    z: 118,
    w: 3.8,
    d: 34,
    minSpace: 66,
    maxSpace: 73,
    spaceAxis: 'z',
    reverseNumbers: true,
    emptySpaces: '62–65空位',
  });
  const w2FrontTier = [
    { c: 'い', max: 52 }, { c: 'う', max: 52 }, { c: 'え', max: 52 }, { c: 'お', max: 52 }, { c: 'か', max: 52 },
  ];
  w2FrontTier.forEach((b, idx) => {
    const x = -76.3 + idx * 10.2;
    addBlock({
      hallId: 'west2',
      code: b.c,
      kind: 'island',
      x,
      z: 123,
      w: 4.2,
      d: 38,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
    });
  });
  const w2BackTier = [
    { c: 'き', max: 52, absent: [2] }, // Day 2 has no き block!
    { c: 'く', max: 52 }, { c: 'け', max: 52 }, { c: 'こ', max: 52 }, { c: 'さ', max: 52 },
    { c: 'し', max: 26 }, { c: 'す', max: 26 },
    { c: 'せ', max: 28 }, { c: 'そ', max: 28 }, { c: 'た', max: 28 }, { c: 'ち', max: 28 },
  ];
  w2BackTier.forEach((b, idx) => {
    const x = -77.5 + idx * 4.8;
    const isShort = b.max <= 28;
    const depth = isShort ? 30 : 46;
    const zCenter = isShort ? 190 : 182;
    addBlock({
      hallId: 'west2',
      code: b.c,
      kind: 'island',
      x,
      z: zCenter,
      w: 2.6,
      d: depth,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
      absentDays: b.absent || [],
    });
  });

  // ==================== 5. SOUTH 1 (Lowercase a33–54, k–t · Official 3-Wall Perimeter from C109AppealEnclosure.pdf P5!) ====================
  // South 1 (X: -176..-104, Z: 162..234):
  //  - Outer West Wall a33–44 (33 at South +Z -> 44 at North -Z)
  //  - North Wall a45–50 (45 at West -X -> 50 at East +X)
  //  - East Wall a51–54 (51 at North -Z near escalator -> 54 at South +Z near l; clear of s1_entry at z=202!)
  addBlock({
    hallId: 'south1',
    code: 'a',
    label: 'a (33–44 西壁)',
    kind: 'wall',
    wallSide: 'W',
    x: -172.5,
    z: 199,
    w: 4.2,
    d: 58,
    minSpace: 33,
    maxSpace: 44,
    spaceAxis: 'z',
    reverseNumbers: true,
  });
  addBlock({
    hallId: 'south1',
    code: 'a',
    label: 'a (45–50 北壁)',
    kind: 'wall',
    wallSide: 'N',
    x: -124,
    z: 165.5,
    w: 24,
    d: 4.0,
    minSpace: 45,
    maxSpace: 50,
    spaceAxis: 'x',
    reverseNumbers: false,
  });
  addBlock({
    hallId: 'south1',
    code: 'a',
    label: 'a (51–54 东壁)',
    kind: 'wall',
    wallSide: 'E',
    x: -107.5,
    z: 218,
    w: 4.0,
    d: 14,
    minSpace: 51,
    maxSpace: 54,
    spaceAxis: 'z',
    reverseNumbers: false,
  });
  const s1Islands = [
    { c: 'k', max: 46 }, { c: 'l', max: 46 }, { c: 'm', max: 46 }, { c: 'n', max: 46 },
    { c: 'o', max: 44 }, { c: 'p', max: 44 }, { c: 'q', max: 44 }, { c: 'r', max: 44 },
    { c: 's', max: 44 }, { c: 't', max: 44 },
  ];
  s1Islands.forEach((b, idx) => {
    const z = 228 - idx * 5.8; // k at Z=228 (adjacent to South 2 j!), t at Z=175.8 (north end clear of a45-50!)
    addBlock({
      hallId: 'south1',
      code: b.c,
      kind: 'island',
      x: -139,
      z,
      w: 44,
      d: 3.3,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'x',
    });
  });

  // ==================== 6. SOUTH 2 (Lowercase a01–32, b–j · Official 3-Wall Perimeter from C109AppealEnclosure.pdf P5!) ====================
  // South 2 (X: -176..-104, Z: 238..310):
  //  - East Wall a01–04 (01 at North -Z near escalator -> 04 at South +Z near b; clear of s2_entry at z=268!)
  //  - South Wall a05–20 (05 at East +X -> 20 at West -X)
  //  - Outer West Wall a21–32 (21 at South +Z -> 32 at North -Z)
  addBlock({
    hallId: 'south2',
    code: 'a',
    label: 'a (01–04 东壁)',
    kind: 'wall',
    wallSide: 'E',
    x: -107.5,
    z: 292,
    w: 4.0,
    d: 16,
    minSpace: 1,
    maxSpace: 4,
    spaceAxis: 'z',
    reverseNumbers: false,
  });
  addBlock({
    hallId: 'south2',
    code: 'a',
    label: 'a (05–20 南壁)',
    kind: 'wall',
    wallSide: 'S',
    x: -140,
    z: 306.5,
    w: 56,
    d: 4.2,
    minSpace: 5,
    maxSpace: 20,
    spaceAxis: 'x',
    reverseNumbers: true,
  });
  addBlock({
    hallId: 'south2',
    code: 'a',
    label: 'a (21–32 西壁)',
    kind: 'wall',
    wallSide: 'W',
    x: -172.5,
    z: 271,
    w: 4.2,
    d: 58,
    minSpace: 21,
    maxSpace: 32,
    spaceAxis: 'z',
    reverseNumbers: true,
  });
  const s2Islands = [
    { c: 'b', max: 46 }, { c: 'c', max: 46 }, { c: 'd', max: 46 },
    { c: 'e', max: 42 }, { c: 'f', max: 42 }, { c: 'g', max: 42 },
    { c: 'h', max: 44 }, { c: 'i', max: 44 }, { c: 'j', max: 44 },
  ];
  s2Islands.forEach((b, idx) => {
    const z = 297 - idx * 6.5; // b at Z=297 (clear of a05-20!), j at Z=245 (adjacent to South 1 k!)
    addBlock({
      hallId: 'south2',
      code: b.c,
      kind: 'island',
      x: -139,
      z,
      w: 44,
      d: 3.5,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'x',
    });
  });

  return blocks;
}

/**
 * Complete Official Comic Market 109 (C109) Corporate Booths — All 127 Exhibitors
 * Strictly mapped from the official C109_Kigyou_Booth_Pamphlet.pdf (Pages 10–37, as of Nov 20):
 *  - West 3 Hall (4F): 40 booths (1111–1174, 1221–1272, 1911–1923)
 *  - West 4 Hall (4F): 27 booths (1321–1361, 1421–1461, 1931–1943)
 *  - South 3 Hall (4F): 42 booths (Girls Area 111–122/911–913, 2121–2345, 2911–2916)
 *  - South 4 Hall (4F): 18 booths (2411–2641)
 */
export const CORPORATE_BOOTHS = [
  // ==================== WEST 3 HALL (4F, X: 38..106, Z: 140..216 · 40 booths) ====================
  // North Anchor (1111)
  { id: 'corp_1111', hallId: 'west3', code: '1111', name: 'Yostar', ip: '蔚蓝档案 / 星塔旅人 / 碧蓝航线 / 蓝色星原 / 雀魂 (ブルアカ)', desc: '『ブルーアーカイブ』『ステラソラ』『アズールレーン』『アズールプロミリア』『雀魂』官方周边贩售及无料配布。', floor: '4F', x: 82, z: 146.5, w: 28, d: 9.2, color: '#2563eb' },

  // Row 2 East Island (1121–1124, Blue)
  { id: 'corp_1121', hallId: 'west3', code: '1121', name: 'ネクストン', ip: 'NEXTON 抱枕套 / TCG周边 / 亚克力立牌', desc: 'NEXTON 作品新款抱枕套、TCG 周边与亚克力立牌贩售。', floor: '4F', x: 96.2, z: 158.6, w: 6.4, d: 6.8, color: '#2563eb' },
  { id: 'corp_1124', hallId: 'west3', code: '1124', name: 'TOYPLA', ip: '柚子社 (ゆずソフト) 等限定周边套装 / 挂毯 / 桌垫', desc: '贩路限定新作周边套装、毛毯、游戏桌垫、枕套等多数贩售。', floor: '4F', x: 89.4, z: 158.6, w: 6.4, d: 6.8, color: '#2563eb' },
  { id: 'corp_1122', hallId: 'west3', code: '1122', name: '藤商事', ip: '战国†恋姬2 (L戦国†恋姫2) 最速展示 / 关注送卡 (18+)', desc: 'スマスロ【L戦国†恋姫2】最速展示，关注官推赠送特制卡片（仅限18岁以上）。', floor: '4F', x: 96.2, z: 164.2, w: 6.4, d: 3.8, color: '#2563eb' },
  { id: 'corp_1123', hallId: 'west3', code: '1123', name: 'ケロQ&枕', ip: '美好的每一天 (素晴らしき日々) / 樱之诗 (サクラノ詩)', desc: '『素晴らしき日々』『サクラノ詩』等新作周边贩售。', floor: '4F', x: 89.4, z: 164.2, w: 6.4, d: 3.8, color: '#2563eb' },

  // Row 2 Center Island (1221–1226, Orange)
  { id: 'corp_1221', hallId: 'west3', code: '1221', name: '神姫PROJECT', ip: '神姬PROJECT 官方无料配布', desc: '神姫PROJECT 现场无料配布与展位展示。', floor: '4F', x: 69.2, z: 158.0, w: 6.0, d: 5.6, color: '#ea580c' },
  { id: 'corp_1226', hallId: 'west3', code: '1226', name: 'まどそふと', ip: 'Madosoft (窗社) C109新作周边', desc: '配合 Comic Market 推出新作美少女游戏周边贩售。', floor: '4F', x: 62.9, z: 156.5, w: 6.0, d: 2.6, color: '#ea580c' },
  { id: 'corp_1225', hallId: 'west3', code: '1225', name: 'きゃべつそふと', ip: 'Cabbage Soft (卷心菜社) 新作周边', desc: 'きゃべつそふと C109 新作周边贩售。', floor: '4F', x: 62.9, z: 159.5, w: 6.0, d: 2.6, color: '#ea580c' },
  { id: 'corp_1222', hallId: 'west3', code: '1222', name: 'とらのあな＆Fantia／ツクルノモリ', ip: '虎穴 (虎之穴) / Fantia / Tsukurunomori', desc: '虎之穴联合 Fantia 新服务与ツクルノモリ共同出展展示。', floor: '4F', x: 69.2, z: 164.0, w: 6.0, d: 5.6, color: '#ea580c' },
  { id: 'corp_1224', hallId: 'west3', code: '1224', name: 'フロンティアワン×ルネソフト', ip: 'Frontier One × Lune Soft 联名周边 / 抱枕套', desc: '联名周边及『ようこそ！スケベエルフの森へ』新绘周边与抱枕套贩售。', floor: '4F', x: 62.9, z: 162.5, w: 6.0, d: 2.6, color: '#ea580c' },
  { id: 'corp_1223', hallId: 'west3', code: '1223', name: 'カプセルトイ in ゲーマーズ出張店', ip: 'GAMERS 扭蛋出张店 动漫游戏扭蛋', desc: 'GAMERS 出张店，贩售动漫游戏新款扭蛋商品与周边。', floor: '4F', x: 62.9, z: 165.5, w: 6.0, d: 2.6, color: '#ea580c' },

  // West 3 Atrium-Wall Mini Booths South-North (1911–1914, Purple)
  { id: 'corp_1911', hallId: 'west3', code: '1911', name: '072 Project', ip: '072 Project 免费抽奖 / C109限定周边', desc: '海外限定成人游戏平台展示，现场免费抽奖赢取鼠标垫、布海报等 C109 限定周边。', floor: '4F', x: 48.0, z: 155.2, w: 4.2, d: 2.3, color: '#7c3aed' },
  { id: 'corp_1912', hallId: 'west3', code: '1912', name: 'きゃらめる -CharaMerci-', ip: '人气动画文件夹 / Q版亚克力立牌 / 马克杯', desc: '人气动画标题各类文件夹、Q版亚克力立牌、马克杯等周边贩售。', floor: '4F', x: 48.0, z: 158.0, w: 4.2, d: 2.3, color: '#7c3aed' },
  { id: 'corp_1913', hallId: 'west3', code: '1913', name: 'クロノア', ip: '动画/游戏/电影/铁道 角色先行周边', desc: '会场先行贩售钥匙扣、亚克力立牌、桌垫等动画游戏铁道周边展示贩售。', floor: '4F', x: 48.0, z: 161.2, w: 4.2, d: 2.3, color: '#7c3aed' },
  { id: 'corp_1914', hallId: 'west3', code: '1914', name: 'Chillweeb', ip: '原宿动漫复古潮流服饰 / 正版联名服装', desc: '原宿动漫潮流买手店 WEEBING 带来先行贩售联名服饰与萌系服装。', floor: '4F', x: 48.0, z: 164.0, w: 4.2, d: 2.3, color: '#7c3aed' },

  // Row 3 East Island (1131–1134, Blue)
  { id: 'corp_1131', hallId: 'west3', code: '1131', name: 'スーパーリアル麻雀 Venus Returns', ip: '超级真实麻将 VR实机体验 / 原创周边', desc: '『スーパーリアル麻雀 Venus Returns』原创周边贩售、VR实机试玩体验及现场活动。', floor: '4F', x: 96.2, z: 171.8, w: 6.4, d: 3.2, color: '#2563eb' },
  { id: 'corp_1134', hallId: 'west3', code: '1134', name: 'アリスソフト', ip: 'AliceSoft (A社) 超昂大战6周年新作周边', desc: '迎6周年『超昂大戦エスカレーションヒロインズ』新作周边贩售及特别企划。', floor: '4F', x: 89.4, z: 171.8, w: 6.4, d: 3.2, color: '#2563eb' },
  { id: 'corp_1132', hallId: 'west3', code: '1132', name: '対魔忍', ip: '对魔忍系列 (おめでたいまにん！)', desc: '对魔忍系列 C109 特别出展与新作周边贩售。', floor: '4F', x: 96.2, z: 177.2, w: 6.4, d: 7.0, color: '#2563eb' },
  { id: 'corp_1133', hallId: 'west3', code: '1133', name: 'DLsite', ip: 'DLsite / ASMR相关周边', desc: 'ASMR 及 DLsite 官方相关周边贩售。', floor: '4F', x: 89.4, z: 177.2, w: 6.4, d: 7.0, color: '#2563eb' },

  // Row 3 Center Island (1231–1236, Orange)
  { id: 'corp_1231', hallId: 'west3', code: '1231', name: 'メロンブックス', ip: 'Melonbooks (蜜瓜书店) C109会场限定商品/特典', desc: 'C109纪念会场限定稀有商品、无料配布与超值特典。', floor: '4F', x: 69.2, z: 173.2, w: 6.0, d: 5.4, color: '#ea580c' },
  { id: 'corp_1236', hallId: 'west3', code: '1236', name: 'ダイキ工業', ip: '大木工业 (Daiki) 手办展示与贩售', desc: 'ダイキ工業美少女手办现场展示与贩售。', floor: '4F', x: 62.9, z: 171.8, w: 6.0, d: 2.5, color: '#ea580c' },
  { id: 'corp_1235', hallId: 'west3', code: '1235', name: 'Wild Life', ip: 'Wild Life 开放世界RPG 展示与周边', desc: '开放世界RPG『Wild Life』游戏介绍及相关周边贩售。', floor: '4F', x: 62.9, z: 174.6, w: 6.0, d: 2.5, color: '#ea580c' },
  { id: 'corp_1232', hallId: 'west3', code: '1232', name: 'FANZA同人', ip: 'FANZA同人 辣妹主题周边与体验活动', desc: '以「对宅友友好的FANZA同人」为主题的冬CM周边与互动体验。', floor: '4F', x: 69.2, z: 179.0, w: 6.0, d: 5.4, color: '#ea580c' },
  { id: 'corp_1234', hallId: 'west3', code: '1234', name: 'ωstar', ip: '美少女万华镜 15周年纪念本 (FAVORITE合同出展)', desc: '与 FAVORITE 联合出展，推出『美少女万華鏡』15周年纪念本与新作周边。', floor: '4F', x: 62.9, z: 177.5, w: 6.0, d: 2.5, color: '#ea580c' },
  { id: 'corp_1233', hallId: 'west3', code: '1233', name: 'FAVORITE', ip: '五彩斑斓的世界 15周年新作周边 (ωstar合同出展)', desc: '与 ωstar 联合出展，『いろとりどりのセカイ』15周年纪念企划与新作周边。', floor: '4F', x: 62.9, z: 180.3, w: 6.0, d: 2.5, color: '#ea580c' },

  // Row 4 East & Center Anchors (1141, 1151, 1241, 1242) + 1921–1923
  { id: 'corp_1141', hallId: 'west3', code: '1141', name: 'KADOKAWA', ip: '角川 无职转生 / 萌王 / LoveLive! / 舰C / Re:0', desc: '『無職転生』『萌王』『ラブライブ！シリーズ』『艦これ』『リゼロ』先行与限定周边。', floor: '4F', x: 92.8, z: 187.4, w: 13.4, d: 5.8, color: '#2563eb' },
  { id: 'corp_1151', hallId: 'west3', code: '1151', name: 'GRYPHLINE', ip: '鹰角 明日方舟：终末地 (アークナイツ：エンドフィールド)', desc: '『明日方舟：终末地』围巾企划再临！物贩、特典配布与 Coser 登场。', floor: '4F', x: 92.8, z: 196.2, w: 13.4, d: 8.4, color: '#2563eb' },
  { id: 'corp_1241', hallId: 'west3', code: '1241', name: 'ドールズフロントライン2:エクシリウム/HAOPLAY', ip: '少女前线2：追放 (少前2) 新绘周边 / 玩偶 / Coser', desc: '『ドールズフロントライン2:エクシリウム』新绘周边、毛绒玩偶贩售、无料配布及 Coser 登场。', floor: '4F', x: 66.2, z: 188.4, w: 12.2, d: 7.4, color: '#ea580c' },
  { id: 'corp_1242', hallId: 'west3', code: '1242', name: 'ガールズフロントライン:ブルーコブナント', ip: '少女前线：蓝约 (PvE合作射击新作)', desc: '系列最新 PvE 合作射击新作『ブルーコブナント』(2027年上线预定) 无料配布与影像展示。', floor: '4F', x: 66.2, z: 194.8, w: 12.2, d: 4.4, color: '#ea580c' },
  { id: 'corp_1921', hallId: 'west3', code: '1921', name: '株式会社日創クリエイティブ', ip: '等身大手办 / 版权周边 / CD展示贩售', desc: '等身大手办、正版版权周边与 CD 类商品展示贩售。', floor: '4F', x: 48.0, z: 186.0, w: 4.2, d: 2.3, color: '#7c3aed' },
  { id: 'corp_1922', hallId: 'west3', code: '1922', name: 'ナンバーナイン', ip: 'Number Nine 电子漫画/东方二创数字发行咨询', desc: '原创及东方Project二次创作作品的电子书数字发行受理与现场咨询。', floor: '4F', x: 48.0, z: 188.8, w: 4.2, d: 2.3, color: '#7c3aed' },
  { id: 'corp_1923', hallId: 'west3', code: '1923', name: 'ゴンゾ', ip: 'GONZO 动画复制原画 / 亚克力立牌 / T恤', desc: '惯例 GONZO 动画复制原画、亚克力立牌、T恤钥匙扣贩售，含首次参展 CM 作品。', floor: '4F', x: 48.0, z: 192.0, w: 4.2, d: 2.3, color: '#7c3aed' },

  // South Row West 3 (1271–1272 Orange, 1161–1162 & 1171–1174 Blue)
  { id: 'corp_1272', hallId: 'west3', code: '1272', name: 'ぬいぐるみメーカー Gift＆あみあみ', ip: 'Gift fumo玩偶 & AmiAmi (あみあみ) 现货与样品展', desc: 'Gift 新作毛绒玩偶及周边贩售、新品阵容发表与最新实物样品展示。', floor: '4F', x: 62.5, z: 201.4, w: 17.0, d: 2.4, color: '#ea580c' },
  { id: 'corp_1271', hallId: 'west3', code: '1271', name: 'ビジュアルアーツ', ip: 'Visual Arts / Key社 anemoi / Summer Pockets', desc: 'Key 社『anemoi』『Summer Pockets』等 Visual Arts 旗下作品原创周边贩售。', floor: '4F', x: 65.0, z: 204.1, w: 12.0, d: 2.4, color: '#ea580c' },
  { id: 'corp_1161', hallId: 'west3', code: '1161', name: '戦姫絶唱シンフォギア', ip: '战姬绝唱 Symphogear 拉面 / 碗具套装 / 柏青哥5代展', desc: 'C109限定『らぁめんシンフォギ家』开张！限定周边、调めし联动展及新机台展示。', floor: '4F', x: 96.4, z: 209.5, w: 6.4, d: 5.4, color: '#2563eb' },
  { id: 'corp_1162', hallId: 'west3', code: '1162', name: 'ムービック', ip: 'Movic (A店旗下) 人气作品新周边', desc: 'Movic 带来各类人气动漫作品最新周边贩售。', floor: '4F', x: 89.6, z: 209.5, w: 6.4, d: 5.4, color: '#2563eb' },
  { id: 'corp_1174', hallId: 'west3', code: '1174', name: 'ツインエンジン', ip: 'Twin Engine 集团旗下工作室动画周边', desc: 'Twin Engine 旗下动画制作公司作品新作周边贩售。', floor: '4F', x: 70.0, z: 209.6, w: 13.0, d: 2.4, color: '#2563eb' },
  { id: 'corp_1173', hallId: 'west3', code: '1173', name: 'Pアニメストア', ip: '药屋少女 / 桃源暗鬼 / 鬼灭之刃 / 超辉夜姬 / 日本三国', desc: '『薬屋のひとりごと』『桃源暗鬼』『超かぐや姫！』『ホタルの嫁入り』『日本三國』『鬼滅の刃』新作周边。', floor: '4F', x: 60.4, z: 209.6, w: 5.6, d: 2.4, color: '#2563eb' },
  { id: 'corp_1171', hallId: 'west3', code: '1171', name: 'TYPE-MOON', ip: '型月 Fate / FGO / 月姬 / 魔法使之夜 相关周边与书籍', desc: 'TYPE-MOON 官方相关周边与书籍贩售。', floor: '4F', x: 70.0, z: 212.3, w: 13.0, d: 2.4, color: '#2563eb' },
  { id: 'corp_1172', hallId: 'west3', code: '1172', name: 'Aiming チームキャラバン', ip: '想要成为影之实力者 (カゲマス) / 防风少年 (ウィンヒロ)', desc: 'Aiming Team Caravan 旗下『暗影大人』『防风少年』等游戏周边贩售。', floor: '4F', x: 60.4, z: 212.3, w: 5.6, d: 2.4, color: '#2563eb' },

  // ==================== WEST 4 HALL (4F, X: -90..-22, Z: 114..216 · 27 booths) ====================
  // North Atrium-Side Mini Booths (1931–1933, Purple)
  { id: 'corp_1931', hallId: 'west4', code: '1931', name: 'アニメスタイル', ip: 'Anime Style 动画原画集 / 设定资料集', desc: '动画原画集、设定资料集等专业动画书籍贩售。', floor: '4F', x: -31.5, z: 122.0, w: 5.6, d: 3.6, color: '#7c3aed' },
  { id: 'corp_1932', hallId: 'west4', code: '1932', name: 'M\'s marche', ip: '原创拼图 (メルティア) / えむずちゃん周边', desc: '『ふしぎな猫のまち メルティア』原创拼图与『えむずちゃん』挂件周边。', floor: '4F', x: -39.5, z: 122.0, w: 5.6, d: 3.6, color: '#7c3aed' },
  { id: 'corp_1933', hallId: 'west4', code: '1933', name: 'POSUTAYA×すのこタン。', ip: 'PO.SU.TA. 海报支架 / 纯铝散热板 现场展示与抽奖', desc: '摊位海报支架等展示器材与纯铝散热板贩售，另有抽奖机赠礼活动。', floor: '4F', x: -47.5, z: 122.0, w: 5.6, d: 3.6, color: '#7c3aed' },

  // North-Center Band (14xx, Coral Red — East -> West matching official West 4 spread)
  { id: 'corp_1424', hallId: 'west4', code: '1424', name: 'GRANTdesign', ip: '彻夜之歌S2 / MAO / 葬送的芙莉莲 先行周边', desc: '『よふかしのうた Season2』『MAO』『葬送のフリーレン』新绘与 Q 版周边先行贩售。', floor: '4F', x: -30.2, z: 136.5, w: 5.6, d: 4.8, color: '#e11d48' },
  { id: 'corp_1421', hallId: 'west4', code: '1421', name: '工画堂スタジオ', ip: '工画堂 Studio 原创游戏软件与角色周边', desc: '工画堂原创游戏软件、角色周边及授权商品贩售宣传。', floor: '4F', x: -30.2, z: 141.8, w: 5.6, d: 4.8, color: '#e11d48' },
  { id: 'corp_1423', hallId: 'west4', code: '1423', name: '着彩の庭', ip: '着彩之庭 (Feimo 青春奇幻RPG)', desc: 'Feimo 青春奇幻 RPG『着彩の庭』展台展示与宣传。', floor: '4F', x: -36.2, z: 136.5, w: 5.6, d: 4.8, color: '#e11d48' },
  { id: 'corp_1422', hallId: 'west4', code: '1422', name: 'アイマリンプロジェクト＋＋ by SANYO', ip: 'iMarine Project++ 高画质VR影像体验 / Cos摄影会', desc: '0b4k3×Gugenka 制作高品质 VR 体验、最新 MV 披露及 Coser 摄影会。', floor: '4F', x: -45.5, z: 139.2, w: 10.6, d: 9.8, color: '#e11d48' },
  { id: 'corp_1431', hallId: 'west4', code: '1431', name: 'マブラヴシリーズ', ip: 'Muv-Luv (马布拉布) 豪华套装 / 抱枕 / Girls Garden', desc: 'C109 Muv-Luv 豪华套装、抱枕套与亚克力周边贩售，含新作展示与无料配布。', floor: '4F', x: -60.5, z: 139.2, w: 12.2, d: 9.8, color: '#e11d48' },
  { id: 'corp_1441', hallId: 'west4', code: '1441', name: 'スターセイヴァー', ip: 'StarSavior (星之救世主) CM首次出展 / Coser / 无料', desc: '救援者育成 RPG『スターセイヴァー』初次参展 CM，周边贩售、Coser 出演与免费无料。', floor: '4F', x: -78.0, z: 139.2, w: 12.4, d: 9.8, color: '#e11d48' },
  { id: 'corp_1451', hallId: 'west4', code: '1451', name: 'HONEY∞PARADE GAMES', ip: '闪乱神乐系列 (閃乱カグラ) & 汹涌海豚 (ドルフィンウェーブ)', desc: '『閃乱カグラ』系列与『ドルフィンウェーブ』官方周边贩售。', floor: '4F', x: -46.0, z: 158.0, w: 13.0, d: 9.6, color: '#e11d48' },
  { id: 'corp_1461', hallId: 'west4', code: '1461', name: 'MIRESI：視えない未来', ip: 'MIRESI：看不见的未来 (Smilegate 新作展台)', desc: '预定明年后上线新作『MIRESI：視えない未来』大型展台，Cosplay 活动与丰富无料。', floor: '4F', x: -74.0, z: 159.5, w: 15.0, d: 12.6, color: '#e11d48' },

  // South-Center & South Band (13xx, Lime Green — East -> West matching official West 4 spread)
  { id: 'corp_1324', hallId: 'west4', code: '1324', name: 'フロンティアワークス', ip: 'Frontier Works 只有我不会被僵尸袭击 动画/游戏试玩', desc: '1月新番最新情报与 2027 年发售游戏试玩、无料配布。', floor: '4F', x: -30.0, z: 175.5, w: 5.8, d: 4.5, color: '#65a30d' },
  { id: 'corp_1321', hallId: 'west4', code: '1321', name: 'アニまるっ！／TBSグロウディア', ip: '春物 (俺ガイル) / 魔法少女奈叶 EXCEEDS 新作周边', desc: '『やはり俺の青春ラブコメはまちがっている。』『魔法少女リリカルなのは EXCEEDS』等新作周边。', floor: '4F', x: -30.0, z: 180.5, w: 5.8, d: 4.5, color: '#65a30d' },
  { id: 'corp_1323', hallId: 'west4', code: '1323', name: 'あいりすミスティリア！/オーガスト', ip: '八月社 (AUGUST) 艾莉丝秘迹 周边套装 / 抱枕 / CD', desc: '新绘周边套装、抱枕套、原声 CD、桌历贩售及全彩小册子免费配布。', floor: '4F', x: -38.0, z: 175.5, w: 9.2, d: 4.5, color: '#65a30d' },
  { id: 'corp_1322', hallId: 'west4', code: '1322', name: 'アクアプラス', ip: 'AQUAPLUS 传颂之物 / 白色相簿2 (WA2) / ToHeart', desc: '『うたわれるもの』新作及『WHITE ALBUM2』『ToHeart』『ToHeart2』原创周边贩售。', floor: '4F', x: -38.0, z: 180.5, w: 9.2, d: 4.5, color: '#65a30d' },
  { id: 'corp_1334', hallId: 'west4', code: '1334', name: '郵便局ブース', ip: '日本邮政局 限定原创框架邮票与物贩', desc: '日本邮便局 C109 展位，贩售限定原创框架邮票与相关物贩商品。', floor: '4F', x: -51.2, z: 175.5, w: 6.4, d: 4.5, color: '#65a30d' },
  { id: 'corp_1331', hallId: 'west4', code: '1331', name: 'TERBIS', ip: 'TERBIS (特尔比斯) 官方展台 / Coser / 限定周边', desc: 'TERBIS 再次参展冬 CM，魅力 Coser 出演与特别限定周边。', floor: '4F', x: -51.2, z: 180.5, w: 6.4, d: 4.5, color: '#65a30d' },
  { id: 'corp_1333', hallId: 'west4', code: '1333', name: '全身で体感するAIエンタメ空間【LOCOL】', ip: 'ki-labs LOCOL AI全身动捕体感游戏试玩', desc: 'ki-labs 自研 AI 体感设备 LOCOL 试玩，全身即为手柄并可与 Coser 合影。', floor: '4F', x: -58.0, z: 175.5, w: 6.4, d: 4.5, color: '#65a30d' },
  { id: 'corp_1332', hallId: 'west4', code: '1332', name: 'ディフェンスゲームの暴君になった: LAST STAGE', ip: '我成了塔防游戏的暴君 像素RPG / β测事前预约', desc: '人气韩漫改编像素风 RPG 官方展台，现场开放 β 测试事前登录。', floor: '4F', x: -58.0, z: 180.5, w: 6.4, d: 4.5, color: '#65a30d' },
  { id: 'corp_1341', hallId: 'west4', code: '1341', name: '月刊ラブコメ「パールインブルー」', ip: 'Pearl in Blue (Netmarble CM首次出展)', desc: '『パールインブルー』初次参展 CM，限定册子与无料配布、互动贴纸活动。', floor: '4F', x: -74.0, z: 178.5, w: 12.2, d: 9.2, color: '#65a30d' },
  { id: 'corp_1353', hallId: 'west4', code: '1353', name: 'レカンザ', ip: 'Lekanza 人气经典动画多款周边', desc: '人气与经典动画各类角色周边丰富阵容贩售。', floor: '4F', x: -32.2, z: 194.2, w: 5.8, d: 4.5, color: '#65a30d' },
  { id: 'corp_1352', hallId: 'west4', code: '1352', name: 'きゃらON！', ip: 'CharaON! 想吃掉我的非人少女 / 我心危 / 魔女之旅', desc: '『私を喰べたい、ひとでなし』『僕の心のヤバイやつ』『魔女の旅々』新绘先行周边。', floor: '4F', x: -40.2, z: 194.2, w: 9.4, d: 4.5, color: '#65a30d' },
  { id: 'corp_1351', hallId: 'west4', code: '1351', name: '蓮ノート/ラブライブ！蓮ノ空女学院スクールアイドルクラブ', ip: 'LoveLive! 莲之空女学院学园偶像俱乐部 (TV动画1月开播)', desc: '『ラブライブ！蓮ノ空』官方会员企划「蓮ノート」首次出展，为 2027年1月 TV 动画预热！', floor: '4F', x: -37.2, z: 199.2, w: 15.4, d: 4.5, color: '#65a30d' },
  { id: 'corp_1361', hallId: 'west4', code: '1361', name: '白銀の城', ip: '白银之城 (ELEMENTA 悬疑动作RPG)', desc: '悬疑动作 RPG『白銀の城』大型特设展台，无料配布与 Coser 摄影会。', floor: '4F', x: -72.0, z: 199.5, w: 15.0, d: 13.0, color: '#65a30d' },

  // South Wall Mini Booths (1941–1943, Purple)
  { id: 'corp_1941', hallId: 'west4', code: '1941', name: 'デジタル熊野筆', ip: '数字熊野笔 Lefude 平板/手机免充电笔型触控笔', desc: '无需充电、静音不伤屏的真实毛笔手感触控笔 Lefude 体验贩售。', floor: '4F', x: -31.5, z: 210.0, w: 5.6, d: 3.6, color: '#7c3aed' },
  { id: 'corp_1942', hallId: 'west4', code: '1942', name: 'ヒットスター アニソン', ip: 'Hitster 动画歌曲桌游 (听歌猜年份)', desc: '听经典与最新动画歌曲猜播出年份的音乐派对桌游「ヒットスター アニソン」。', floor: '4F', x: -39.5, z: 210.0, w: 5.6, d: 3.6, color: '#7c3aed' },
  { id: 'corp_1943', hallId: 'west4', code: '1943', name: 'ねこのて推し活部', ip: '推活金属展示牌 NT / 金属钥匙扣', desc: '新感觉推活周边：金属质感展示牌 NT 与金属钥匙扣展示贩售。', floor: '4F', x: -47.5, z: 210.0, w: 5.6, d: 3.6, color: '#7c3aed' },

  // ==================== SOUTH 3 HALL (4F, X: -176..-104, Z: 162..234 · 42 booths) ====================
  // Girls Area (女性向专区 · NW Quadrant, Pink)
  { id: 'corp_911', hallId: 'south3', code: '911', name: 'サクラフルーツパレット', ip: '国产/无糖水果干零食补给', desc: '丰富多样的日本国产水果干与无加糖果干，逛展轻量补给小零食。', area: 'ガールズエリア', floor: '4F', x: -165.0, z: 166.5, w: 3.6, d: 2.6, color: '#ec4899' },
  { id: 'corp_912', hallId: 'south3', code: '912', name: '創作菓子工房 Sayabo', ip: '配酒酥饼 / 太妃糖手工烘焙点心', desc: '以「适合佐酒的烘焙点心」为概念的黄油酥饼与太妃糖贩售。', area: 'ガールズエリア', floor: '4F', x: -160.2, z: 166.5, w: 3.6, d: 2.6, color: '#ec4899' },
  { id: 'corp_913', hallId: 'south3', code: '913', name: 'しあわせの珈琲・紅茶TEE HAUS MOZART', ip: 'EU有机认证红茶 / 咖啡 / 戚风蛋糕 / 苹果派', desc: '采用 EU BIO 认证优质茶叶的红茶咖啡与限量戚风蛋糕、苹果派。', area: 'ガールズエリア', floor: '4F', x: -155.4, z: 166.5, w: 3.6, d: 2.6, color: '#ec4899' },
  { id: 'corp_112', hallId: 'south3', code: '112', name: 'トロンプルイユ なりたいあの子になれるコスプレレンズ', ip: 'Cosplay 显色美瞳隐形眼镜', desc: '高显色立体感 Cosplay 专用彩色隐形眼镜展示贩售。', area: 'ガールズエリア', floor: '4F', x: -170.5, z: 172.6, w: 4.4, d: 4.2, color: '#ec4899' },
  { id: 'corp_111', hallId: 'south3', code: '111', name: 'Easiverse', ip: 'TikTok 虚拟歌手原创周边 & 实时交流', desc: 'TikTok 音乐语音直播「在线Livehouse」所属虚拟歌手原创周边与互动。', area: 'ガールズエリア', floor: '4F', x: -170.5, z: 177.0, w: 4.4, d: 3.6, color: '#ec4899' },
  { id: 'corp_121', hallId: 'south3', code: '121', name: 'ぞんびーず', ip: 'Zombies 玩偶与角色杂货 / 吉祥物合影', desc: '人气角色「ぞんびーず」毛绒玩偶与杂货，部分时段有吉祥物布偶合影！', area: 'ガールズエリア', floor: '4F', x: -148.6, z: 172.6, w: 4.4, d: 4.2, color: '#ec4899' },
  { id: 'corp_122', hallId: 'south3', code: '122', name: '日本ファルコム創立45周年展 supported by BBSHOP', ip: 'Falcom 法老控45周年展 轨迹系列 / 伊苏系列 先行周边', desc: '「日本Falcom创立45周年展」登陆 CM！轨迹系列、伊苏系列先行纪念周边贩售。', area: 'ガールズエリア', floor: '4F', x: -148.6, z: 177.0, w: 4.4, d: 3.6, color: '#ec4899' },

  // North Row Blue (2121–2141)
  { id: 'corp_2121', hallId: 'south3', code: '2121', name: '秋田書店', ip: '飙速宅男 / 我心危 / 入间同学 / 桃源暗鬼 / 刃牙', desc: '少年 Champion 人气作品『弱虫ペダル』『僕の心のヤバイやつ』『入間くん』『桃源暗鬼』『刃牙』周边。', floor: '4F', x: -143.6, z: 172.6, w: 4.6, d: 4.2, color: '#2563eb' },
  { id: 'corp_2122', hallId: 'south3', code: '2122', name: 'TOブックス', ip: 'TO Books 残缺之月的梅赛德斯 / 游戏世界转生 等', desc: 'TO Books TV动画化人气轻小说『欠けた月のメルセデス』『ゲーム世界転生〈ダン活〉』等周边。', floor: '4F', x: -143.6, z: 177.0, w: 4.6, d: 3.6, color: '#2563eb' },
  { id: 'corp_2141', hallId: 'south3', code: '2141', name: '麻雀ファイトガール', ip: 'KONAMI 麻将格斗女孩 实机试玩 / 新作周边', desc: '新手也能畅玩的本格麻将街机『麻雀ファイトガール』现场试玩与新作周边贩售。', floor: '4F', x: -124.0, z: 174.0, w: 10.6, d: 8.8, color: '#2563eb' },

  // Middle Row Orange (2221–2243)
  { id: 'corp_2221', hallId: 'south3', code: '2221', name: 'アニプレックス', ip: 'ANIPLEX (A爹) 最新与人气动画官方周边', desc: 'ANIPLEX 热门与最新动画作品官方限定周边贩售。', floor: '4F', x: -158.0, z: 193.5, w: 5.4, d: 13.0, color: '#ea580c' },
  { id: 'corp_2222', hallId: 'south3', code: '2222', name: 'ユーフォーテーブル', ip: 'ufotable (飞碟社) 鬼灭之刃 / Fate 等官方展位', desc: '动画制作公司 ufotable 官方展位出展。', floor: '4F', x: -152.2, z: 193.5, w: 5.4, d: 13.0, color: '#ea580c' },
  { id: 'corp_2231', hallId: 'south3', code: '2231', name: '「推し旅」JR東海', ip: 'JR东海 推旅 新干线联动体验 & 原创周边', desc: '东海道新干线语音企划「推し旅」会场限定体验内容与原创周边。', floor: '4F', x: -140.8, z: 190.2, w: 5.4, d: 5.8, color: '#ea580c' },
  { id: 'corp_2232', hallId: 'south3', code: '2232', name: 'Fine-Art\'s Design TRINITY', ip: 'TRINITY 人气画师周边 / 插画展 / 签售会', desc: '人气画师联合插画展示、周边贩售与现场签售会。', floor: '4F', x: -140.8, z: 196.8, w: 5.4, d: 6.2, color: '#ea580c' },
  { id: 'corp_2235', hallId: 'south3', code: '2235', name: 'ハッピーハッピーメロンパン秘密基地', ip: '整颗蜜瓜包脆饼甜点 (逛展能量补给)', desc: '整颗蜜瓜包烘焙而成的脆饼甜点，逛展伴手礼。', floor: '4F', x: -135.0, z: 188.6, w: 5.4, d: 2.6, color: '#ea580c' },
  { id: 'corp_2234', hallId: 'south3', code: '2234', name: 'みつばちのーと', ip: '日本国产天然蜂蜜 / 手工蜂蜜糖', desc: '无添加无高温处理的国产天然蜂蜜与手工蜂蜜润喉糖。', floor: '4F', x: -135.0, z: 191.7, w: 5.4, d: 2.6, color: '#ea580c' },
  { id: 'corp_2233', hallId: 'south3', code: '2233', name: 'アニクロ', ip: 'Aniclo 人气动画抱枕套 / 挂画 / T恤布艺周边', desc: '以抱枕套、挂画、T恤等布艺周边为主的人气动画商品贩售。', floor: '4F', x: -135.0, z: 196.8, w: 5.4, d: 6.2, color: '#ea580c' },
  { id: 'corp_2241', hallId: 'south3', code: '2241', name: '中外鉱業', ip: '闪耀色彩 (シャニマス) / 死亡游戏 / 邻家天使 / 战姬绝唱', desc: '『シャニマス』『シャインポスト』『シンフォギア』『死亡遊戯』『お隣の天使様』新绘周边。', floor: '4F', x: -122.0, z: 189.0, w: 11.4, d: 3.4, color: '#ea580c' },
  { id: 'corp_2242', hallId: 'south3', code: '2242', name: '二次元コスパ', ip: '二次元COSPA 约会大作战Ⅴ / 游戏人生 (NGNL)', desc: '『デート・ア・ライブV』『ノーゲーム・ノーライフ』等 T 恤服饰与亚克力立牌先行贩售。', floor: '4F', x: -124.9, z: 196.8, w: 5.4, d: 6.2, color: '#ea580c' },
  { id: 'corp_2243', hallId: 'south3', code: '2243', name: 'GEE!STORE', ip: 'GEE!STORE 25周年 邻家天使 / 魔禁超炮系列', desc: 'GEE!STORE 25周年纪念，『お隣の天使様』『とあるシリーズ』等丰富角色生活周边。', floor: '4F', x: -119.1, z: 196.8, w: 5.4, d: 6.2, color: '#ea580c' },

  // South Row Green (2311–2345)
  { id: 'corp_2311', hallId: 'south3', code: '2311', name: 'ブシロード', ip: 'Bushiroad (武士道) WS / WS Rose 卡套牌垫 & 到场PR卡', desc: 'Weiss Schwarz / WS Rose 参战作品新款卡套与橡胶牌垫贩售，到场即赠 PR 卡。', floor: '4F', x: -168.5, z: 218.0, w: 5.4, d: 12.2, color: '#65a30d' },
  { id: 'corp_2313', hallId: 'south3', code: '2313', name: 'ガストショップ ＆ KT SPOT 出張所 ～コーエーテクモゲームス～', ip: '光荣特库摩 / 炼金工房 (卡利亚/莱莎/苏菲的炼金工房)', desc: '新作『カリアのアトリエ』及莱莎、苏菲等炼金工房系列新绘周边贩售。', floor: '4F', x: -162.7, z: 214.0, w: 5.4, d: 4.0, color: '#65a30d' },
  { id: 'corp_2312', hallId: 'south3', code: '2312', name: 'アリス・ギア・アイギス', ip: '机战少女 Alice (爱丽丝机甲) 官方薄本周边套装', desc: 'Pyramid 官方薄本套装等『アリス・ギア・アイギス』相关周边贩售。', floor: '4F', x: -162.7, z: 220.2, w: 5.4, d: 7.4, color: '#65a30d' },
  { id: 'corp_2321', hallId: 'south3', code: '2321', name: 'ボートレース多摩川', ip: '多摩川赛艇 静波まつり VR赛艇体验 & 新作周边', desc: 'VR 体验赛艇手视角 + 形象角色「静波まつり」新作周边贩售。', floor: '4F', x: -151.6, z: 213.6, w: 11.2, d: 3.4, color: '#65a30d' },
  { id: 'corp_2322', hallId: 'south3', code: '2322', name: 'ガールズバンドクライ First Riff', ip: '哭泣少女乐队 (GBC) 手游 手岛nari新绘KV特别贩售', desc: '事前登录中游戏『ガールズバンドクライ First Riff』手岛nari新绘主视觉周边特贩。', floor: '4F', x: -154.5, z: 219.8, w: 5.4, d: 8.0, color: '#65a30d' },
  { id: 'corp_2324', hallId: 'south3', code: '2324', name: 'サンプラス', ip: '樱花大战30周年纪念交响音乐会特设展位', desc: '纪念 2027年2月7日「樱花大战30周年交响音乐会」特别展位。', floor: '4F', x: -148.8, z: 217.7, w: 5.4, d: 3.8, color: '#65a30d' },
  { id: 'corp_2323', hallId: 'south3', code: '2323', name: 'FaNeMa／システムサービス', ip: 'FaNeMa 人气动画抱枕套 / BIG亚克力立牌', desc: '多款人气动画作品新款抱枕套与超大亚克力立牌贩售。', floor: '4F', x: -148.8, z: 221.9, w: 5.4, d: 3.8, color: '#65a30d' },
  { id: 'corp_2331', hallId: 'south3', code: '2331', name: 'GODOX', ip: '神牛 GODOX 摄影闪光灯 / LED补光灯器材展', desc: 'Godox 闪光灯、LED 摄影灯与 Cosplay 摄影器材展示体验。', floor: '4F', x: -137.8, z: 215.9, w: 5.4, d: 7.4, color: '#65a30d' },
  { id: 'corp_2332', hallId: 'south3', code: '2332', name: 'Cielumei', ip: 'Mumei 监制 1DAY 美瞳 (29·30日Cos登场)', desc: 'Mumei 监制日抛美瞳『Cielumei』会场特价限定套装，1–2日目本人 Cos 登场。', floor: '4F', x: -137.8, z: 221.9, w: 5.4, d: 3.8, color: '#65a30d' },
  { id: 'corp_2334', hallId: 'south3', code: '2334', name: '甲冑・武具 宝珠丸', ip: '江户时代真品甲胄可动展示 & 头盔试戴摄影', desc: '江户时代真品甲胄细节展示（可拍照作绘画参考），另有江户头盔试戴体验。', floor: '4F', x: -132.0, z: 215.9, w: 5.4, d: 7.4, color: '#65a30d' },
  { id: 'corp_2333', hallId: 'south3', code: '2333', name: '女装・変身スタジオcotton', ip: '女装变身工作室 现场妆造参观 / 假发试戴', desc: '现场参观女装妆造、原创假发试戴购买及局部妆造体验。', floor: '4F', x: -132.0, z: 221.9, w: 5.4, d: 3.8, color: '#65a30d' },
  { id: 'corp_2341', hallId: 'south3', code: '2341', name: 'フォーカス', ip: 'FOCUS 憧憬成为魔法少女 (まほあこ) / 魔育 / 描くなるうえは', desc: '『魔法少女にあこがれて』『魔法少女育成計画』『描くなるうえは』新作周边贩售。', floor: '4F', x: -122.6, z: 213.8, w: 5.4, d: 3.6, color: '#65a30d' },
  { id: 'corp_2342', hallId: 'south3', code: '2342', name: 'AI PikattoAnime/ピカットアニメ', ip: 'PikattoAnime 新绘插画周边 & 经典摇奖机', desc: 'IC卡风亚克力卡、服饰贴纸等新绘周边及经典摇奖机抽奖贩售。', floor: '4F', x: -122.6, z: 219.9, w: 5.4, d: 7.8, color: '#65a30d' },
  { id: 'corp_2345', hallId: 'south3', code: '2345', name: 'eeo Store×竹書房STORE', ip: '来自深渊 / 憧憬成为魔法少女 / 赤木 / 痛包', desc: '大容量痛包及『メイドインアビス』『魔法少女にあこがれて』『アカギ』『天』等周边。', floor: '4F', x: -116.8, z: 213.8, w: 5.4, d: 3.6, color: '#65a30d' },
  { id: 'corp_2344', hallId: 'south3', code: '2344', name: 'RHIINO by LUMICA', ip: 'LUMICA 推活×防灾应急联名商品', desc: '以「你的热爱守护你」为主题的推活×防灾实用商品展示贩售。', floor: '4F', x: -116.8, z: 217.9, w: 5.4, d: 3.6, color: '#65a30d' },
  { id: 'corp_2343', hallId: 'south3', code: '2343', name: '電音部', ip: '电音部 角色DJ演出 / 5thLIVE 现场门票', desc: '音乐原作企划「電音部」角色 DJ 演出与 5thLIVE 现场门票贩售。', floor: '4F', x: -116.8, z: 222.0, w: 5.4, d: 3.6, color: '#65a30d' },

  // East Entrance Wall Mini Booths (2911–2916, Purple)
  { id: 'corp_2911', hallId: 'south3', code: '2911', name: '公益財団法人 日本骨髄バンク', ip: '日本骨髓库 CM初参展 / MATSUDASTYLE限定联动赠品', desc: '日本骨髓库首次参展 C109，赠送 MATSUDASTYLE 限定联动周边。', floor: '4F', x: -108.4, z: 204.2, w: 3.8, d: 2.3, color: '#7c3aed' },
  { id: 'corp_2912', hallId: 'south3', code: '2912', name: '天竜浜名湖鉄道', ip: '天龙滨名湖铁道 新世纪福音战士 (EVA) 联动周边', desc: '天滨线原创铁道周边及 EVA 福音战士联动商品贩售。', floor: '4F', x: -108.4, z: 207.0, w: 3.8, d: 2.3, color: '#7c3aed' },
  { id: 'corp_2913', hallId: 'south3', code: '2913', name: '知多娘。', ip: '爱知县知多半岛萌娘 设定集 / 漫画 / 音乐CD', desc: '知多半岛宣传角色「知多娘。」设定资料集、漫画、小说与原创音乐周边。', floor: '4F', x: -108.4, z: 210.4, w: 3.8, d: 2.3, color: '#7c3aed' },
  { id: 'corp_2914', hallId: 'south3', code: '2914', name: 'ワンダーフェスティバル', ip: 'Wonder Festival (WF2027冬) 36年振2日制宣传', desc: '2027年2月13–14日幕张展览馆 Wonder Festival 2027[冬] 官方宣传展位。', floor: '4F', x: -108.4, z: 217.5, w: 3.8, d: 2.3, color: '#7c3aed' },
  { id: 'corp_2915', hallId: 'south3', code: '2915', name: 'chocolatier KAITO', ip: '手工巧克力 / 果干巧克力 / 巧克力蛋糕', desc: '手工方形巧克力、果干坚果巧克力、可可碎与法式巧克力烘焙点心。', floor: '4F', x: -108.4, z: 223.8, w: 3.8, d: 2.3, color: '#7c3aed' },
  { id: 'corp_2916', hallId: 'south3', code: '2916', name: '焼き菓子ASHLEY', ip: 'ASHLEY 原创配方烘焙点心 & 食谱卡', desc: '研究食材与口感搭配的手工烘焙点心及原创食谱卡贩售。', floor: '4F', x: -108.4, z: 226.6, w: 3.8, d: 2.3, color: '#7c3aed' },

  // ==================== SOUTH 4 HALL (4F, X: -176..-104, Z: 238..310 · 18 booths) ====================
  // Row 1 Red/Coral (2411–2441)
  { id: 'corp_2411', hallId: 'south4', code: '2411', name: 'ホロライブプロダクション', ip: 'hololive production 官方麻将「ホロじゃん」全员打卡展台', desc: 'hololive 官方麻将游戏「ホロじゃん」首次线下出展！全员登场震撼打卡墙。', floor: '4F', x: -165.5, z: 249.0, w: 11.4, d: 10.4, color: '#e11d48' },
  { id: 'corp_2421', hallId: 'south4', code: '2421', name: 'Muse Dash 2', ip: '喵斯快跑2 (Muse Dash 2) 多人节奏派对新作', desc: '音游跑酷续作『Muse Dash 2』全新节奏派对与多人联机体验展台。', floor: '4F', x: -152.5, z: 245.8, w: 5.4, d: 3.8, color: '#e11d48' },
  { id: 'corp_2422', hallId: 'south4', code: '2422', name: 'エンターグラム', ip: 'Entergram 青涩宝贝重制版 (センチメンタルグラフティ) 先行贩售', desc: '『センチメンタルグラフティ リメイク ファーストウィンドウ』先行贩售及新作宣传。', floor: '4F', x: -152.5, z: 251.2, w: 5.4, d: 6.2, color: '#e11d48' },
  { id: 'corp_2424', hallId: 'south4', code: '2424', name: '「Fit Boxing」シリーズ', ip: '健身拳击3 (Fit Boxing 3) 实机试玩 & 无料配布', desc: '『Fit Boxing』系列展示、『Fit Boxing 3』现场试玩与最新作无料配布。', floor: '4F', x: -146.7, z: 245.8, w: 5.4, d: 3.8, color: '#e11d48' },
  { id: 'corp_2423', hallId: 'south4', code: '2423', name: 'ラストオリジン', ip: '最后的起源 (Last Origin) 等身大抱枕 / 现场Mini Live', desc: '美少女策略RPG『ラストオリジン』等身大抱枕、漫画抱枕新作及会场限定迷你Live。', floor: '4F', x: -146.7, z: 251.2, w: 5.4, d: 6.2, color: '#e11d48' },
  { id: 'corp_2431', hallId: 'south4', code: '2431', name: 'Phase Connect', ip: 'Phase Connect 加拿大VTuber事务所 原创周边 & 无料', desc: '累计订阅超320万加拿大 VTuber 事务所原创周边贩售与无料配布。', floor: '4F', x: -135.5, z: 245.8, w: 5.4, d: 3.8, color: '#e11d48' },
  { id: 'corp_2432', hallId: 'south4', code: '2432', name: 'VEXZ', ip: 'VTuber事务所 AceeeZ (エーシーズ) CM首次参展', desc: 'VTuber 事务所「AceeeZ」首次参展 Comic Market 特别展台。', floor: '4F', x: -135.5, z: 251.2, w: 5.4, d: 6.2, color: '#e11d48' },
  { id: 'corp_2434', hallId: 'south4', code: '2434', name: 'ハコネクト/Lilyette/e-VALT', ip: 'Haconect / Lilyette / e-VALT 联合VTuber周边', desc: '所属 VTuber 原创周边贩售与限定无料配布。', floor: '4F', x: -129.7, z: 245.8, w: 5.4, d: 3.8, color: '#e11d48' },
  { id: 'corp_2433', hallId: 'south4', code: '2433', name: 'REALITYブース', ip: 'REALITY 虚拟主播1对1聊天展台 & 限定大型手提袋', desc: '与 V-Liver 一对一聊天互动活动 + 新绘大型手提袋与限定无料配布。', floor: '4F', x: -129.7, z: 251.2, w: 5.4, d: 6.2, color: '#e11d48' },
  { id: 'corp_2441', hallId: 'south4', code: '2441', name: 'すぺしゃりて', ip: 'Specialite VTuber 周边 & 免费体验游戏 PRISON PANIC!', desc: 'VTuber 事务所すぺしゃりて艺人周边贩售与免费体验游戏展示。', floor: '4F', x: -116.5, z: 249.0, w: 11.4, d: 10.4, color: '#e11d48' },

  // Row 2 Blue (2511–2541)
  { id: 'corp_2511', hallId: 'south4', code: '2511', name: '『崩壊：スターレイル』&『ゼンレスゾーンゼロ』物販ブース', ip: '崩坏：星穹铁道 (崩铁) & 绝区零 (ZZZ) 官方物贩摊位 (米哈游/HoYoverse)', desc: '『崩壊：スターレイル』与『ゼンレスゾーンゼロ』原创周边及官方周边专设物贩区。', floor: '4F', x: -165.5, z: 271.0, w: 11.4, d: 16.8, color: '#0284c7' },
  { id: 'corp_2521', hallId: 'south4', code: '2521', name: 'シーズナルプランツ', ip: 'Seasonal Plants わたなれ / 蔚蓝档案 / LoveLive!水团', desc: '『わたなれ』『ブルーアーカイブ』『ラブライブ！サンシャイン!!』等新绘周边贩售。', floor: '4F', x: -152.5, z: 267.5, w: 5.4, d: 9.8, color: '#0284c7' },
  { id: 'corp_2523', hallId: 'south4', code: '2523', name: 'カーテン魂/Parflette', ip: '窗帘魂 魔法少女伊莉雅 / 碧蓝航线 / 琉璃的宝石', desc: '『プリズマ☆イリヤ』『アズールレーン』『瑠璃の宝石』新绘窗帘、挂画、立牌贩售。', floor: '4F', x: -146.7, z: 267.5, w: 5.4, d: 9.8, color: '#0284c7' },
  { id: 'corp_2522', hallId: 'south4', code: '2522', name: 'トリッカル・もちもちほっぺ大作戦', ip: '嘟嘟脸恶作剧 (Trickcal) C109官方展台 / Cos展示 / 无料', desc: '『トリッカル・もちもちほっぺ大作戦』官方周边贩售、Cosplay 展示与无料配布。', floor: '4F', x: -149.6, z: 276.2, w: 11.2, d: 6.6, color: '#0284c7' },
  { id: 'corp_2531', hallId: 'south4', code: '2531', name: 'NTE', ip: '异环 (Neverness to Everness) C109官方特设展台', desc: '体验『NTE』世界观的特设展台，同步开展周边贩售与无料配布。', floor: '4F', x: -132.5, z: 271.0, w: 11.4, d: 16.8, color: '#0284c7' },
  { id: 'corp_2541', hallId: 'south4', code: '2541', name: 'ブラウンダスト２', ip: '棕色尘埃2 (BrownDust2 / NEOWIZ) 兔女郎Coser & 赠礼', desc: '『ブラウンダスト２』圣诞主题物贩、众多兔女郎 Coser 登场及观众赠礼活动。', floor: '4F', x: -116.5, z: 271.0, w: 11.4, d: 16.8, color: '#0284c7' },

  // Row 3 Teal (2621, 2641)
  { id: 'corp_2621', hallId: 'south4', code: '2621', name: '「崩壊：スターレイル」＆「ゼンレスゾーンゼロ」展示ブース', ip: '崩坏：星穹铁道 (崩铁) & 绝区零 (ZZZ) 大型展示与无料展台 (HoYoverse)', desc: '『崩壊：スターレイル』与『ゼンレスゾーンゼロ』大型展示、无料配布及丰富现场企划。', floor: '4F', x: -155.0, z: 294.5, w: 25.0, d: 8.4, color: '#0d9488' },
  { id: 'corp_2641', hallId: 'south4', code: '2641', name: '勝利の女神：NIKKE', ip: '胜利女神：妮姬 (NIKKE) 冬季限定物贩 & 特别展示', desc: '『勝利の女神：NIKKE』C109 出展！冬季限定周边贩售与特别展台展示。', floor: '4F', x: -122.0, z: 296.5, w: 19.0, d: 8.4, color: '#0d9488' },
];

export const CIRCLE_BLOCKS = buildC109CircleBlocks();

/**
 * Combined searchable booth catalog
 */
export const ALL_BOOTHS = [
  ...CIRCLE_BLOCKS,
  ...CORPORATE_BOOTHS.map((b) => ({
    ...b,
    label: `${b.code} ${b.name}`,
    boothType: 'corporate',
    absentDays: [],
    searchKeys: [b.code, b.name, b.ip, HALL_BY_ID[b.hallId].name, HALL_BY_ID[b.hallId].jpName],
  })),
];

/**
 * Compute exact 3D coordinate for a specific space number (e.g., 01–60) inside a Circle Block
 */
export function getSpacePositionInBlock(block, spaceNum, abSide = '') {
  if (!block || block.boothType !== 'circle' || !Number.isFinite(spaceNum)) {
    return { x: block.x, z: block.z };
  }
  const clamped = Math.max(block.minSpace, Math.min(block.maxSpace, spaceNum));
  const span = Math.max(1, block.maxSpace - block.minSpace);
  const t = (clamped - block.minSpace) / span; // 0..1
  const norm = block.reverseNumbers ? 1 - t : t;
  const isWall = block.kind === 'wall';

  if (block.spaceAxis === 'x') {
    const margin = Math.min(2, block.w * 0.14);
    const usable = Math.max(1, block.w - margin * 2);
    if (isWall) {
      // On wall booths, a/b sit side-by-side ALONG the table (never perpendicular into the back wall!)
      const halfOffset = (abSide === 'a' ? -0.35 : abSide === 'b' ? 0.35 : 0) * (block.reverseNumbers ? -1 : 1);
      return {
        x: block.x - block.w / 2 + margin + norm * usable + halfOffset,
        z: block.z,
      };
    }
    const sideOffset = abSide === 'a' ? -0.9 : abSide === 'b' ? 0.9 : 0;
    return {
      x: block.x - block.w / 2 + margin + norm * usable,
      z: block.z + sideOffset,
    };
  }

  const margin = Math.min(2, block.d * 0.14);
  const usable = Math.max(1, block.d - margin * 2);
  if (isWall) {
    const halfOffset = (abSide === 'a' ? -0.35 : abSide === 'b' ? 0.35 : 0) * (block.reverseNumbers ? -1 : 1);
    return {
      x: block.x,
      z: block.z - block.d / 2 + margin + norm * usable + halfOffset,
    };
  }
  const sideOffset = abSide === 'a' ? -0.9 : abSide === 'b' ? 0.9 : 0;
  return {
    x: block.x + sideOffset,
    z: block.z - block.d / 2 + margin + norm * usable,
  };
}

/**
 * Inverse projection: given a clicked 3D point (x, z) on a Circle Block, infer the closest space number & a/b side!
 */
export function inferSpaceAtPointInBlock(block, x, z) {
  if (!block || block.boothType !== 'circle') return null;
  let norm = 0.5;
  let side = 'a';
  if (block.spaceAxis === 'x') {
    const margin = Math.min(2, block.w * 0.14);
    const usable = Math.max(1, block.w - margin * 2);
    norm = (x - (block.x - block.w / 2 + margin)) / usable;
    side = block.kind === 'wall' ? 'ab' : (z <= block.z ? 'a' : 'b');
  } else {
    const margin = Math.min(2, block.d * 0.14);
    const usable = Math.max(1, block.d - margin * 2);
    norm = (z - (block.z - block.d / 2 + margin)) / usable;
    side = block.kind === 'wall' ? 'ab' : (x <= block.x ? 'a' : 'b');
  }
  norm = Math.max(0, Math.min(1, norm));
  const t = block.reverseNumbers ? 1 - norm : norm;
  const spaceNum = Math.round(block.minSpace + t * (block.maxSpace - block.minSpace));
  return { spaceNum, ab: side };
}

/**
 * 3D Multi-Floor Pedestrian Navigation Graph (A*)
 * Respects C109 East 4-6 Renovation Closure (no nodes/edges inside East 4-6!)
 * Each edge carries real distance + edgeType ('walk' | 'moving_walk' | 'escalator' | 'bridge' | 'outdoor')
 */
export const NAV_NODES = {
  // ---- Stations & Outdoor Approach (2F elevated walkways) ----
  st_kokusai: { id: 'st_kokusai', name: '国际展示场站 (临海线)', jp: 'りんかい線 国際展示場駅', x: 49, z: -410, floor: '2F', type: 'station' },
  eplus_am_exchange: { id: 'eplus_am_exchange', name: '🎟️ eplus 开场前取票/换手环 (8:00–12:30 · 国际展示场站西侧)', jp: 'eplus QR引換所 (当日8:00–12:30)', x: -10, z: -386, floor: '2F', type: 'outdoor' },
  yagura_bridge: { id: 'yagura_bridge', name: 'やぐら橋 (东步道桥)', jp: 'イーストプロムナード・やぐら橋', x: 24, z: -225, floor: '2F', type: 'outdoor' },
  st_bigsight: { id: 'st_bigsight', name: '东京Big Sight站 (海鸥线)', jp: 'ゆりかもめ 東京ビッグサイト駅', x: -175, z: -165, floor: '2F', type: 'station' },
  tft_west: { id: 'tft_west', name: 'TFT 西馆 2F (男女更衣室/寄存处)', jp: 'TFT西館2F (ホール500/1000・クローク)', x: -235, z: -185, floor: '2F', type: 'facility' },
  west_deck: { id: 'west_deck', name: '海鸥线2F联络天桥', jp: '2F連絡デッキ', x: -85, z: -110, floor: '2F', type: 'outdoor' },

  // ---- Central Conference Tower / Entrance Hub ----
  entrance_plaza: { id: 'entrance_plaza', name: '入口广场 (2F)', jp: 'エントランスプラザ (2F)', x: 0, z: -72, floor: '2F', type: 'hub' },
  eplus_pm_exchange: { id: 'eplus_pm_exchange', name: '🎟️ eplus 午后/次日提前取票 (12:30~/13:30~ · 入口广场)', jp: 'eplus QR引換所 (12:30~/翌日13:30~)', x: -18, z: -84, floor: '2F', type: 'hub' },
  plaza_south_deck: { id: 'plaza_south_deck', name: '入口广场西侧 · 7-11旁南展栋2F连廊口', jp: 'エントランスプラザ西側・南展示棟連絡通路入口 (2F)', x: -36, z: -66, floor: '2F', type: 'outdoor' },
  entrance_hall: { id: 'entrance_hall', name: '中央入口大厅 · 灰大玉 (2F)', jp: 'エントランスホール (灰大玉)', x: 0, z: 0, floor: '2F', type: 'hub' },
  conf_2f_esc_top: { id: 'conf_2f_esc_top', name: '中央大厅2F · 会议栋扶梯口', jp: '会議棟1Fエスカレーター(2F)', x: -24, z: 12, floor: '2F', type: 'corridor' },
  conf_1f: { id: 'conf_1f', name: '会议栋1F (女子更衣室/救护室)', jp: '会議棟1F', x: -24, z: -12, floor: '1F', type: 'facility' },
  conf_1f_east: { id: 'conf_1f_east', name: '会议栋1F东侧 (Eat iT!/餐厅街口)', jp: '会議棟1F東通路・北コンコース1F', x: 8, z: -12, floor: '1F', type: 'corridor' },
  garden_cosplay: { id: 'garden_cosplay', name: '庭园 Cosplay 区 (会议栋1F北侧外)', jp: '庭園 コスプレエリア (1F)', x: 56, z: -54, floor: '1F', type: 'outdoor' },
  west_1f_passage: { id: 'west_1f_passage', name: '1F中央联络通道 (西中庭↔会议栋)', jp: '1F連絡通路', x: 8, z: 64, floor: '1F', type: 'corridor' },

  // ---- North Concourse -> East Galleria (2F) -> East 1-3 & East 7-8 (1F) ----
  north_concourse_mid: { id: 'north_concourse_mid', name: '2F北连廊 (自动步道)', jp: '北コンコース (動く歩道)', x: 130, z: 0, floor: '2F', type: 'moving_walk' },
  galleria_start: { id: 'galleria_start', name: '东画廊2F入口 · 红大玉', jp: '東ガレリア2F (赤大玉)', x: 245, z: 0, floor: '2F', type: 'hub' },
  galleria_e1: { id: 'galleria_e1', name: '东画廊2F · 东1馆前', jp: 'ガレリア2F (東1前)', x: 280, z: 0, floor: '2F', type: 'corridor' },
  galleria_e2: { id: 'galleria_e2', name: '东画廊2F · 东2馆前', jp: 'ガレリア2F (東2前)', x: 380, z: 0, floor: '2F', type: 'corridor' },
  galleria_e3: { id: 'galleria_e3', name: '东画廊2F · 东3馆前', jp: 'ガレリア2F (東3前)', x: 480, z: 0, floor: '2F', type: 'corridor' },
  galleria_end_2f: { id: 'galleria_end_2f', name: '东画廊2F尽头 (东7/8扶梯口)', jp: 'ガレリア2F東端', x: 526, z: 0, floor: '2F', type: 'corridor' },
  e1_exit_2f: { id: 'e1_exit_2f', name: '东画廊2F · 红大玉扶梯口', jp: '赤大玉エスカレーター(2F)', x: 245, z: 8, floor: '2F', type: 'corridor' },
  e1_esc_2f: { id: 'e1_esc_2f', name: '东画廊2F · 东1馆扶梯口', jp: '東1エスカレーター(2F)', x: 280, z: 8, floor: '2F', type: 'corridor' },
  e2_esc_2f: { id: 'e2_esc_2f', name: '东画廊2F · 东2馆扶梯口', jp: '東2エスカレーター(2F)', x: 380, z: 8, floor: '2F', type: 'corridor' },
  e3_esc_2f: { id: 'e3_esc_2f', name: '东画廊2F · 东3馆扶梯口', jp: '東3エスカレーター(2F)', x: 480, z: 8, floor: '2F', type: 'corridor' },

  // East 1F Galleria lower deck & Hall Entrances
  e1_exit_west: { id: 'e1_exit_west', name: '东1馆 西侧梯口 (红大玉1F)', jp: '東1ホール西口 (1F)', x: 245, z: 24, floor: '1F', type: 'hall_entry', hallId: 'east1' },
  e1_entry: { id: 'e1_entry', name: '东1馆 1F入口', jp: '東1ホール入口 (1F)', x: 280, z: 24, floor: '1F', type: 'hall_entry', hallId: 'east1' },
  e1_center: { id: 'e1_center', name: '东1馆 中心主通道', jp: '東1ホール中央', x: 280, z: 65, floor: '1F', type: 'hall_inside', hallId: 'east1' },
  e2_entry: { id: 'e2_entry', name: '东2馆 1F入口', jp: '東2ホール入口 (1F)', x: 380, z: 24, floor: '1F', type: 'hall_entry', hallId: 'east2' },
  e2_center: { id: 'e2_center', name: '东2馆 中心主通道', jp: '東2ホール中央', x: 380, z: 65, floor: '1F', type: 'hall_inside', hallId: 'east2' },
  e3_entry: { id: 'e3_entry', name: '东3馆 1F入口', jp: '東3ホール入口 (1F)', x: 480, z: 24, floor: '1F', type: 'hall_entry', hallId: 'east3' },
  e3_entry_e: { id: 'e3_entry_e', name: '东3馆 东侧出口 (通往东7/8)', jp: '東3ホール東口 (1F)', x: 520, z: 24, floor: '1F', type: 'hall_entry', hallId: 'east3' },
  e3_center: { id: 'e3_center', name: '东3馆 中心主通道', jp: '東3ホール中央', x: 480, z: 65, floor: '1F', type: 'hall_inside', hallId: 'east3' },

  // East 7 & East 8 (1F via Link Space — aligned West & Center doors into East 7!)
  galleria_e3_1f: { id: 'galleria_e3_1f', name: '东画廊1F · 东3东口外', jp: '東ガレリア1F (東3東口)', x: 520, z: 0, floor: '1F', type: 'corridor' },
  galleria_end_1f: { id: 'galleria_end_1f', name: '东画廊1F尽头 (通往东7/8连廊)', jp: '東ガレリア1F東端', x: 548, z: 0, floor: '1F', type: 'corridor' },
  link_space_w: { id: 'link_space_w', name: 'Link Space 西口 (东7馆西入口)', jp: 'リンクスペース西 (1F)', x: 585, z: 0, floor: '1F', type: 'corridor' },
  link_space: { id: 'link_space', name: 'Link Space (东7/东8分岔大厅)', jp: 'リンクスペース (1F)', x: 634, z: 0, floor: '1F', type: 'hub' },
  e7_entry_w: { id: 'e7_entry_w', name: '东7馆 西侧入口 (1F)', jp: '東7ホール西入口 (1F)', x: 585, z: -20, floor: '1F', type: 'hall_entry', hallId: 'east7' },
  e7_entry: { id: 'e7_entry', name: '东7馆 1F中央入口', jp: '東7ホール入口 (1F)', x: 634, z: -20, floor: '1F', type: 'hall_entry', hallId: 'east7' },
  e7_center: { id: 'e7_center', name: '东7馆 中心主通道', jp: '東7ホール中央', x: 634, z: -56, floor: '1F', type: 'hall_inside', hallId: 'east7' },
  e7_antenna: { id: 'e7_antenna', name: '东7馆外 天线广场 Cosplay 区', jp: '東7ホール外 アンテナサイト (1F)', x: 712, z: -62, floor: '1F', type: 'outdoor' },
  e8_entry: { id: 'e8_entry', name: '东8馆 Cosplay区入口', jp: '東8ホール入口 (1F)', x: 620, z: 20, floor: '1F', type: 'hall_entry', hallId: 'east8' },
  e8_center: { id: 'e8_center', name: '东8馆 室内Cosplay区', jp: '東8ホール中央', x: 620, z: 42, floor: '1F', type: 'hall_inside', hallId: 'east8' },

  // ---- South Concourse -> West Exhibition Hall (1F, 2F & 4F with open atrium escalator lanes!) ----
  south_concourse: { id: 'south_concourse', name: '2F南连廊 (通往西展示栋)', jp: '南コンコース (2F)', x: 8, z: 64, floor: '2F', type: 'corridor' },
  west_atrium_2f: { id: 'west_atrium_2f', name: '西展示栋2F中庭回廊', jp: '西アトリウム2F', x: 8, z: 112, floor: '2F', type: 'hub' },
  west_2f_esc_down_top: { id: 'west_2f_esc_down_top', name: '西中庭2F · 下1F扶梯口', jp: '西アトリウム2F→1F扶梯', x: 8, z: 116, floor: '2F', type: 'corridor' },
  west_1f_esc_2f_bot: { id: 'west_1f_esc_2f_bot', name: '西中庭1F · 2F扶梯底端', jp: '西アトリウム1F扶梯口', x: 8, z: 140, floor: '1F', type: 'corridor' },
  west_2f_esc_up_bot: { id: 'west_2f_esc_up_bot', name: '西展示栋2F · 上4F EX阶梯口', jp: '西4F上りEXエスカレーター(2F)', x: 18, z: 116, floor: '2F', type: 'corridor' },
  west_4f_esc_up_top: { id: 'west_4f_esc_up_top', name: '西展示栋4F · EX上行阶梯顶', jp: '西4F上りEXエスカレーター(4F)', x: 18, z: 158, floor: '4F', type: 'corridor' },
  west_4f_esc_down_top: { id: 'west_4f_esc_down_top', name: '西中庭4F · 下1F内部扶梯口', jp: '西アトリウム4F→1F下り扶梯', x: -6, z: 158, floor: '4F', type: 'corridor' },
  west_1f_esc_down_bot: { id: 'west_1f_esc_down_bot', name: '西中庭1F · 4F下行扶梯底端', jp: '西アトリウム1F下り扶梯底', x: -6, z: 116, floor: '1F', type: 'corridor' },
  west_atrium_1f: { id: 'west_atrium_1f', name: '西中庭1F · 蓝大玉', jp: '西アトリウム1F (青大玉)', x: 8, z: 145, floor: '1F', type: 'hub' },
  w1_entry: { id: 'w1_entry', name: '西1馆 1F入口', jp: '西1ホール入口 (1F)', x: 40, z: 145, floor: '1F', type: 'hall_entry', hallId: 'west1' },
  w1_east_exit: { id: 'w1_east_exit', name: '西1馆 1F东侧外周出口', jp: '西1ホール東側外周口 (1F)', x: 104, z: 93, floor: '1F', type: 'hall_entry', hallId: 'west1' },
  w1_center: { id: 'w1_center', name: '西1馆 中心主通道', jp: '西1ホール中央', x: 72, z: 155, floor: '1F', type: 'hall_inside', hallId: 'west1' },
  // West 1 <-> East 1 Ground-Level (1F) Outdoor Road-Crossing Route (横断歩道 underneath 2F North Concourse!)
  w1_north_outer: { id: 'w1_north_outer', name: '西展示栋 1F北外周通道', jp: '西展示棟1F外周通路', x: 64, z: 78, floor: '1F', type: 'outdoor' },
  w1_outer_walk: { id: 'w1_outer_walk', name: '西1馆东外周 · 过马路起点', jp: '西1ホール外周 (1F屋外)', x: 118, z: 78, floor: '1F', type: 'outdoor' },
  road_cross_w: { id: 'road_cross_w', name: '东西公道斑马线 · 西侧信号灯', jp: '横断歩道 西側 (西展示棟側)', x: 156, z: 78, floor: '1F', type: 'outdoor' },
  road_cross_e: { id: 'road_cross_e', name: '东西公道斑马线 · 东侧信号灯', jp: '横断歩道 東側 (東展示棟側)', x: 188, z: 78, floor: '1F', type: 'outdoor' },
  e1_west_outer: { id: 'e1_west_outer', name: '东1馆 西侧室外通道 (货车坪侧)', jp: '東1ホール西側屋外通路 (1F)', x: 226, z: 78, floor: '1F', type: 'outdoor' },
  e1_west_gate: { id: 'e1_west_gate', name: '东1馆 西侧室外入口 (佐川急便旁)', jp: '東1ホール西口屋外ゲート (1F)', x: 226, z: 26, floor: '1F', type: 'outdoor' },
  w2_entry: { id: 'w2_entry', name: '西2馆 1F入口', jp: '西2ホール入口 (1F)', x: -24, z: 145, floor: '1F', type: 'hall_entry', hallId: 'west2' },
  w2_center: { id: 'w2_center', name: '西2馆 中心主通道', jp: '西2ホール中央', x: -56, z: 155, floor: '1F', type: 'hall_inside', hallId: 'west2' },

  // West 4F (Corporate + Rooftop via East 4F Gallery walkway around the open atrium!)
  west_4f_hub: { id: 'west_4f_hub', name: '西展示栋 4F企业馆大厅', jp: '西展示棟4Fホワイエ', x: 8, z: 162, floor: '4F', type: 'hub' },
  west_4f_east_walk: { id: 'west_4f_east_walk', name: '西4F 东侧中庭廊桥', jp: '西4F東回廊', x: 30, z: 158, floor: '4F', type: 'corridor' },
  w3_entry: { id: 'w3_entry', name: '西3馆 (4F企业摊入口)', jp: '西3ホール入口 (4F)', x: 40, z: 164, floor: '4F', type: 'hall_entry', hallId: 'west3' },
  w3_center: { id: 'w3_center', name: '西3馆 4F中心通道', jp: '西3ホール中央', x: 66, z: 164, floor: '4F', type: 'hall_inside', hallId: 'west3' },
  w3_outdoor_yard: { id: 'w3_outdoor_yard', name: '🧣 西3屋外 · 4F货车坪 (1151围巾/大厂外排)', jp: '西3ホール トラックヤード (4F屋外)', x: 118, z: 196, floor: '4F', type: 'outdoor' },
  w4_entry: { id: 'w4_entry', name: '西4馆 (4F企业摊入口)', jp: '西4ホール入口 (4F)', x: -24, z: 164, floor: '4F', type: 'hall_entry', hallId: 'west4' },
  w4_center: { id: 'w4_center', name: '西4馆 4F中心通道', jp: '西4ホール中央', x: -50, z: 164, floor: '4F', type: 'hall_inside', hallId: 'west4' },
  w4_outdoor_yard: { id: 'w4_outdoor_yard', name: '🚚 西4屋外 · 4F货车坪 (白银/莲之空外排·餐车)', jp: '西4ホール トラックヤード (4F屋外)', x: -56, z: 226, floor: '4F', type: 'outdoor' },
  w4_west_exit: { id: 'w4_west_exit', name: '西4馆 4F西侧平层连桥口 (直通西4/1461)', jp: '西4ホール西連絡口 (4F)', x: -88, z: 190, floor: '4F', type: 'hall_entry', hallId: 'west4' },
  rooftop_entry: { id: 'rooftop_entry', name: '4F屋上展示场 (Cosplay入口)', jp: '屋上展示場入口 (4F)', x: 30, z: 118, floor: '4F', type: 'hall_entry', hallId: 'rooftop' },

  // ---- South Exhibition Hall (2F Walkway, 1F South 1-2, 4F South 3-4) ----
  event_plaza_walk: { id: 'event_plaza_walk', name: '南展示栋2F 自动步道连廊', jp: '南展示棟2F連絡通路 (動く歩道)', x: -96, z: 58, floor: '2F', type: 'moving_walk' },
  south_2f_north: { id: 'south_2f_north', name: '南展示栋2F北口 (自动步道尽头)', jp: '南展示棟2F北コンコース', x: -99, z: 112, floor: '2F', type: 'corridor' },
  south_2f_esc_4f_bot: { id: 'south_2f_esc_4f_bot', name: '南展示栋2F大厅 · 上4F超长扶梯口 (LAWSON旁)', jp: '南展示棟2F→4Fエスカレーター (ローソン横)', x: -91, z: 158, floor: '2F', type: 'corridor' },
  south_2f_hub: { id: 'south_2f_hub', name: '南展示栋 2F连廊大厅 (LAWSON/救护)', jp: '南展示棟2Fコンコース', x: -100, z: 184, floor: '2F', type: 'hub' },
  south_2f_s2_top: { id: 'south_2f_s2_top', name: '南展示栋2F · 南2退场扶梯顶', jp: '南2ホール2Fエスカレーター', x: -100, z: 246, floor: '2F', type: 'corridor' },
  s1_entry: { id: 's1_entry', name: '南1馆 1F入口', jp: '南1ホール入口 (1F)', x: -108, z: 202, floor: '1F', type: 'hall_entry', hallId: 'south1' },
  s1_center: { id: 's1_center', name: '南1馆 中心主通道', jp: '南1ホール中央', x: -140, z: 198, floor: '1F', type: 'hall_inside', hallId: 'south1' },
  s2_entry: { id: 's2_entry', name: '南2馆 1F入口', jp: '南2ホール入口 (1F)', x: -108, z: 268, floor: '1F', type: 'hall_entry', hallId: 'south2' },
  s2_center: { id: 's2_center', name: '南2馆 中心主通道', jp: '南2ホール中央', x: -140, z: 274, floor: '1F', type: 'hall_inside', hallId: 'south2' },

  // South 4F (with dedicated 4F foyer walkway along X = -98 outside South 3 & South 4!)
  south_4f_esc_top: { id: 'south_4f_esc_top', name: '南展示栋4F · 长扶梯顶口', jp: '南展示棟4Fエスカレーター頂', x: -91, z: 194, floor: '4F', type: 'corridor' },
  south_4f_hub: { id: 'south_4f_hub', name: '南展示栋 4F企业馆大厅 (往西3・4平层桥)', jp: '南展示棟4Fコンコース (西3・4連絡口)', x: -98, z: 190, floor: '4F', type: 'hub' },
  south_4f_foyer_s4: { id: 'south_4f_foyer_s4', name: '南展示栋 4F外廊 (南4入口外)', jp: '南展示棟4Fコンコース (南4前)', x: -98, z: 262, floor: '4F', type: 'corridor' },
  s3_entry: { id: 's3_entry', name: '南3馆 (4F企业摊入口)', jp: '南3ホール入口 (4F)', x: -106, z: 190, floor: '4F', type: 'hall_entry', hallId: 'south3' },
  s3_center: { id: 's3_center', name: '南3馆 4F中心通道', jp: '南3ホール中央', x: -131, z: 190, floor: '4F', type: 'hall_inside', hallId: 'south3' },
  s4_entry: { id: 's4_entry', name: '南4馆 (4F企业摊入口)', jp: '南4ホール入口 (4F)', x: -106, z: 262, floor: '4F', type: 'hall_entry', hallId: 'south4' },
  s4_center: { id: 's4_center', name: '南4馆 4F中心通道', jp: '南4ホール中央', x: -131, z: 262, floor: '4F', type: 'hall_inside', hallId: 'south4' },
};

// Undirected weighted edges: [from, to, mode]
export const NAV_EDGES = [
  // Station approaches, eplus QR exchange points & TFT West Hall 2F bridge
  ['st_kokusai', 'yagura_bridge', 'outdoor'],
  ['st_kokusai', 'eplus_am_exchange', 'outdoor'],
  ['eplus_am_exchange', 'yagura_bridge', 'outdoor'],
  ['yagura_bridge', 'entrance_plaza', 'outdoor'],
  ['eplus_pm_exchange', 'entrance_plaza', 'outdoor'],
  ['eplus_pm_exchange', 'plaza_south_deck', 'outdoor'],
  ['tft_west', 'st_bigsight', 'bridge'],
  ['st_bigsight', 'west_deck', 'outdoor'],
  ['west_deck', 'entrance_plaza', 'outdoor'],

  // Entrance Plaza <-> Entrance Hall <-> Conference 1F & Garden Cosplay Area
  ['entrance_plaza', 'entrance_hall', 'walk'],
  ['plaza_south_deck', 'entrance_hall', 'walk'],
  ['entrance_hall', 'conf_2f_esc_top', 'walk'],
  ['conf_1f', 'conf_2f_esc_top', 'escalator'],
  ['west_atrium_1f', 'west_1f_passage', 'walk'],
  ['west_1f_passage', 'conf_1f_east', 'walk'],
  ['conf_1f_east', 'conf_1f', 'walk'],
  ['conf_1f_east', 'garden_cosplay', 'outdoor'],

  // Entrance Hall -> North Concourse -> East Galleria (2F)
  ['entrance_hall', 'north_concourse_mid', 'moving_walk'],
  ['north_concourse_mid', 'galleria_start', 'moving_walk'],
  ['galleria_start', 'galleria_e1', 'moving_walk'],
  ['galleria_e1', 'galleria_e2', 'moving_walk'],
  ['galleria_e2', 'galleria_e3', 'moving_walk'],
  ['galleria_e3', 'galleria_end_2f', 'walk'],

  // Galleria 2F Balcony <-> East 1-3 (1F Escalators — aligned cleanly along z=8..24 & x=526..548!)
  ['galleria_start', 'e1_exit_2f', 'walk'],
  ['e1_exit_west', 'e1_exit_2f', 'escalator'],
  ['galleria_e1', 'e1_esc_2f', 'walk'],
  ['e1_esc_2f', 'e1_entry', 'escalator'],
  ['galleria_e2', 'e2_esc_2f', 'walk'],
  ['e2_esc_2f', 'e2_entry', 'escalator'],
  ['galleria_e3', 'e3_esc_2f', 'walk'],
  ['e3_esc_2f', 'e3_entry', 'escalator'],
  ['galleria_end_2f', 'galleria_end_1f', 'escalator'],

  // Inside East 1-2-3 (Connected super-hall on 1F!)
  ['e1_exit_west', 'e1_entry', 'walk'],
  ['e1_entry', 'e1_center', 'walk'],
  ['e2_entry', 'e2_center', 'walk'],
  ['e3_entry', 'e3_center', 'walk'],
  ['e1_entry', 'e2_entry', 'walk'],
  ['e2_entry', 'e3_entry', 'walk'],
  ['e1_center', 'e2_center', 'walk'],
  ['e2_center', 'e3_center', 'walk'],
  ['e3_entry', 'e3_entry_e', 'walk'],
  ['e3_entry_e', 'galleria_e3_1f', 'walk'],
  ['galleria_e3_1f', 'galleria_end_1f', 'walk'],

  // Galleria End 1F <-> Link Space <-> East 7 & East 8
  ['galleria_end_1f', 'link_space_w', 'bridge'],
  ['link_space_w', 'link_space', 'walk'],
  ['link_space_w', 'e7_entry_w', 'walk'],
  ['e7_entry_w', 'e7_entry', 'walk'],
  ['e7_entry', 'link_space', 'walk'],
  ['e7_entry', 'e7_center', 'walk'],
  ['link_space', 'e7_antenna', 'outdoor'],
  ['link_space', 'e8_entry', 'walk'],
  ['e8_entry', 'e8_center', 'walk'],

  // Entrance Hall <-> South Concourse <-> West Atrium (3 cleanly separated escalator lanes in open atrium!)
  ['entrance_hall', 'south_concourse', 'walk'],
  ['south_concourse', 'west_atrium_2f', 'walk'],
  ['west_atrium_2f', 'west_2f_esc_down_top', 'walk'],
  ['west_2f_esc_down_top', 'west_1f_esc_2f_bot', 'escalator'],
  ['west_1f_esc_2f_bot', 'west_atrium_1f', 'walk'],
  ['west_atrium_2f', 'west_2f_esc_up_bot', 'walk'],
  ['west_2f_esc_up_bot', 'west_4f_esc_up_top', 'escalator'],
  ['west_4f_esc_up_top', 'west_4f_hub', 'walk'],
  ['west_4f_hub', 'west_4f_esc_down_top', 'walk'],
  ['west_4f_esc_down_top', 'west_1f_esc_down_bot', 'escalator'],
  ['west_1f_esc_down_bot', 'west_atrium_1f', 'walk'],

  // West 1F & Outdoor 1F West <-> East Road-Crossing Shortcut (横断歩道)
  ['west_atrium_1f', 'w1_entry', 'walk'],
  ['w1_entry', 'w1_center', 'walk'],
  ['w1_center', 'w1_east_exit', 'walk'],
  ['w1_entry', 'w1_east_exit', 'walk'],
  ['west_1f_passage', 'w1_north_outer', 'outdoor'],
  ['w1_north_outer', 'w1_outer_walk', 'outdoor'],
  ['w1_east_exit', 'w1_outer_walk', 'outdoor'],
  ['w1_outer_walk', 'road_cross_w', 'outdoor'],
  ['road_cross_w', 'road_cross_e', 'crosswalk'],
  ['road_cross_e', 'e1_west_outer', 'outdoor'],
  ['e1_west_outer', 'e1_west_gate', 'outdoor'],
  ['e1_west_gate', 'e1_exit_west', 'walk'],
  ['west_atrium_1f', 'w2_entry', 'walk'],
  ['w2_entry', 'w2_center', 'walk'],

  // West 4F (Rooftop reached via East 4F Atrium Gallery around open void!)
  ['west_4f_hub', 'w3_entry', 'walk'],
  ['w3_entry', 'w3_center', 'walk'],
  ['w3_center', 'w3_outdoor_yard', 'outdoor'],
  ['west_4f_hub', 'w4_entry', 'walk'],
  ['w4_entry', 'w4_center', 'walk'],
  ['w4_center', 'w4_outdoor_yard', 'outdoor'],
  ['w4_entry', 'w4_west_exit', 'walk'],
  ['west_4f_hub', 'west_4f_east_walk', 'walk'],
  ['west_4f_east_walk', 'rooftop_entry', 'walk'],
  ['w3_entry', 'w4_entry', 'walk'],

  // Entrance Plaza <-> South 2F Walkway <-> South Hall (strictly centered on actual 3D skybridges!)
  ['entrance_plaza', 'plaza_south_deck', 'outdoor'],
  ['plaza_south_deck', 'event_plaza_walk', 'moving_walk'],
  ['event_plaza_walk', 'south_2f_north', 'moving_walk'],
  ['south_2f_north', 'south_2f_esc_4f_bot', 'walk'],
  ['south_2f_esc_4f_bot', 'south_2f_hub', 'walk'],
  ['south_2f_north', 'south_2f_hub', 'walk'],
  ['west_atrium_2f', 'south_2f_north', 'bridge'],

  // South 2F Hub <-> South 1F & South 4F (realistic sloped escalators!)
  ['south_2f_hub', 's1_entry', 'escalator'],
  ['south_2f_hub', 'south_2f_s2_top', 'walk'],
  ['s2_entry', 'south_2f_s2_top', 'escalator'],
  ['south_2f_esc_4f_bot', 'south_4f_esc_top', 'escalator'],
  ['south_4f_esc_top', 'south_4f_hub', 'walk'],
  ['s1_entry', 's1_center', 'walk'],
  ['s1_entry', 's2_entry', 'walk'],
  ['s1_center', 's2_center', 'walk'],
  ['s2_entry', 's2_center', 'walk'],

  // Direct West <-> South connectors (1F & 4F)
  ['w2_center', 's1_entry', 'walk'],
  ['w4_west_exit', 'south_4f_hub', 'bridge'],

  // South 4F (uses exterior 4F foyer along X=-98 between South 3 & South 4!)
  ['south_4f_hub', 's3_entry', 'walk'],
  ['s3_entry', 's3_center', 'walk'],
  ['south_4f_hub', 'south_4f_foyer_s4', 'walk'],
  ['south_4f_foyer_s4', 's4_entry', 'walk'],
  ['s4_entry', 's4_center', 'walk'],
];

/**
 * Comic Market 109 Authentic Crowd-Control Gates (One-Way / Entry-Only / Exit-Only / Sealed)
 * Status values:
 *  - 'open'     : 双向通行 (Bidirectional)
 *  - 'forward'  : 正向单行 (edges[i][0] -> edges[i][1] only)
 *  - 'backward' : 反向单行 (edges[i][1] -> edges[i][0] only)
 *  - 'closed'   : 封死禁行 (Sealed / Blocked in both directions)
 */
export const ACCESS_GATES = [
  // ---- East Exhibition Hall (1-3, 4-6 Closed, 7) ----
  {
    id: 'gate_e1_esc',
    name: '东1馆 2F↔1F扶梯口',
    jp: '東1ホール 2Fエスカレーター',
    area: '东展示栋',
    floor: '2F',
    x: 280,
    z: 8,
    dirVec: { x: 0, z: 1 },
    edges: [['e1_esc_2f', 'e1_entry']],
    forwardLabel: '只进不出 (2F→1F 入馆)',
    backwardLabel: '只出不进 (1F→2F 退场)',
    shortForward: '仅进东1',
    shortBackward: '仅出东1',
    note: '开场高峰仅下不进；出东1馆请走西侧红大玉1F梯口或东3东口。闭馆期切换为仅上行退场。',
  },
  {
    id: 'gate_e2_esc',
    name: '东2馆 2F↔1F扶梯口',
    jp: '東2ホール 2Fエスカレーター',
    area: '东展示栋',
    floor: '2F',
    x: 380,
    z: 8,
    dirVec: { x: 0, z: 1 },
    edges: [['e2_esc_2f', 'e2_entry']],
    forwardLabel: '只进不出 (2F→1F 入馆)',
    backwardLabel: '只出不进 (1F→2F 退场)',
    shortForward: '仅进东2',
    shortBackward: '仅出东2',
    note: '开场高峰入馆专用下行扶梯；午后通常恢复双向；闭馆期改为上行退场专用。',
  },
  {
    id: 'gate_e3_esc',
    name: '东3馆 2F↔1F扶梯口',
    jp: '東3ホール 2Fエスカレーター',
    area: '东展示栋',
    floor: '2F',
    x: 480,
    z: 8,
    dirVec: { x: 0, z: 1 },
    edges: [['e3_esc_2f', 'e3_entry']],
    forwardLabel: '只进不出 (2F→1F 入馆)',
    backwardLabel: '只出不进 (1F→2F 退场)',
    shortForward: '仅进东3',
    shortBackward: '仅出东3',
    note: '开场高峰入馆专用下行扶梯；离开东3馆前往2F或东7请走东3东侧出口。',
  },
  {
    id: 'gate_e1_exit',
    name: '东1馆西侧 1F↔红大玉梯口',
    jp: '東1ホール西口・赤大玉階段',
    area: '东展示栋',
    floor: '1F',
    x: 245,
    z: 24,
    dirVec: { x: 0, z: -1 },
    edges: [['e1_exit_west', 'e1_exit_2f']],
    forwardLabel: '只出不进 (1F→2F 退场)',
    backwardLabel: '只进不出 (2F→1F 入馆)',
    shortForward: '东1出口',
    shortBackward: '东1西进',
    note: '高峰期东1–3馆往2F红大玉/西馆方向的专用退场出口。',
  },
  {
    id: 'gate_e7_west',
    name: '东7馆 西侧入口',
    jp: '東7ホール 西入口',
    area: '东展示栋',
    floor: '1F',
    x: 585,
    z: -11,
    dirVec: { x: 0, z: -1 },
    edges: [['link_space_w', 'e7_entry_w']],
    forwardLabel: '只进不出 (东7入馆专用)',
    backwardLabel: '只出不进 (东7西侧退场)',
    shortForward: '东7只进',
    shortBackward: '东7西出',
    note: '高峰期东7馆实行进出分离：西口仅限入馆，出馆请走中央口。散场期常封闭西口。',
  },
  {
    id: 'gate_e7_center',
    name: '东7馆 中央出入口',
    jp: '東7ホール 中央口',
    area: '东展示栋',
    floor: '1F',
    x: 634,
    z: -11,
    dirVec: { x: 0, z: 1 },
    edges: [['e7_entry', 'link_space']],
    forwardLabel: '只出不进 (东7退场专用)',
    backwardLabel: '只进不出 (东7中央入馆)',
    shortForward: '东7只出',
    shortBackward: '东7中进',
    note: '高峰及散场期作为东7馆专用出口通往 Link Space / 东8 / 东画廊。',
  },
  {
    id: 'gate_east456_sealed',
    name: '东4–6馆 改修工程封锁闸门',
    jp: '東4–6ホール 改修工事閉鎖ゲート',
    area: '东展示栋',
    floor: '2F',
    x: 380,
    z: -14,
    dirVec: { x: 0, z: -1 },
    edges: [],
    locked: true,
    forwardLabel: '改修封锁',
    backwardLabel: '改修封锁',
    shortForward: '改修封锁',
    shortBackward: '改修封锁',
    note: 'C109 期间东4–6馆大规模改修施工（预计至2027年），画廊北侧全部闸门常时物理封死。',
  },

  // ---- Central & East-West Connectors ----
  {
    id: 'gate_entrance_front',
    name: '中央入口大厅 2F正门',
    jp: 'エントランスホール 2F正面ゲート',
    area: '中央与东西联络',
    floor: '2F',
    x: 0,
    z: -38,
    dirVec: { x: 0, z: 1 },
    edges: [
      ['entrance_plaza', 'entrance_hall'],
      ['plaza_south_deck', 'entrance_hall'],
    ],
    forwardLabel: '只进不出 (广场→大厅)',
    backwardLabel: '只出不进 (大厅→广场退场)',
    shortForward: '仅入场',
    shortBackward: '仅退场',
    note: '日间双向通行（入场需手环核验）；15:30 闭馆散场期切换为退场专用出口。',
  },
  {
    id: 'gate_north_concourse',
    name: '2F北连廊 (中央↔东画廊)',
    jp: '北コンコース (東西連絡通路)',
    area: '中央与东西联络',
    floor: '2F',
    x: 130,
    z: 0,
    dirVec: { x: 1, z: 0 },
    edges: [
      ['entrance_hall', 'north_concourse_mid'],
      ['north_concourse_mid', 'galleria_start'],
    ],
    forwardLabel: '单向 (中央→东馆)',
    backwardLabel: '单向 (东馆→中央退场)',
    shortForward: '往东单行',
    shortBackward: '往西退场',
    note: '东西展馆核心联络通道。闭馆散场期常切换为东→西单向退场疏散。',
  },
  {
    id: 'gate_south_concourse',
    name: '2F南连廊 (中央↔西中庭)',
    jp: '南コンコース (西展示棟連絡)',
    area: '中央与东西联络',
    floor: '2F',
    x: 8,
    z: 64,
    dirVec: { x: 0, z: 1 },
    edges: [
      ['entrance_hall', 'south_concourse'],
      ['south_concourse', 'west_atrium_2f'],
    ],
    forwardLabel: '单向 (中央/东→西馆)',
    backwardLabel: '单向 (西馆→中央退场)',
    shortForward: '往西单行',
    shortBackward: '西退单行',
    note: '开场高峰常实行东/中央→西馆单向分流，西馆前往东馆请走下方 1F 室外过马路斑马线通道！',
  },
  {
    id: 'gate_west_east_crosswalk',
    name: '东西栋间 1F 室外过马路斑马线',
    jp: '西1外周〜東1西口 屋外横断歩道 (1F)',
    area: '中央与东西联络',
    floor: '1F',
    x: 172,
    z: 78,
    dirVec: { x: 1, z: 0 },
    edges: [['road_cross_w', 'road_cross_e']],
    forwardLabel: '单向过马路 (西馆→东馆)',
    backwardLabel: '单向过马路 (东馆→西馆)',
    shortForward: '西→东过街',
    shortBackward: '东→西过街',
    note: 'Comiket 标志性地面跨区路径：由西1外周 1F 经信号灯斑马线横穿公道直达东1西口！高峰期常设「西→东」单向以配合 2F 室内「东→西」分流，如遇施工或恶劣天气封锁可手动切为「封死」。',
  },
  {
    id: 'gate_conf_1f_esc',
    name: '中央大厅↔会议栋1F扶梯',
    jp: 'エントランス〜会議棟1Fエスカレーター',
    area: '中央与东西联络',
    floor: '2F',
    x: -24,
    z: 12,
    dirVec: { x: 0, z: 1 },
    edges: [['conf_1f', 'conf_2f_esc_top']],
    forwardLabel: '只出不进 (1F→2F 上行)',
    backwardLabel: '只进不出 (2F→1F 下行)',
    shortForward: '仅上2F',
    shortBackward: '仅下1F',
    note: '高峰期中央大厅直下会议栋1F常受管制：从东馆前往会议栋1F更衣室须先下西中庭1F再穿1F通路进入。',
  },

  // ---- West Exhibition Hall (1F / 2F / 4F) ----
  {
    id: 'gate_west_4f_up',
    name: '西展示栋 2F→4F室外大阶梯(常封/防中庭绕圈)',
    jp: '西展示棟 2F→4F屋外大階段 (閉鎖・中庭迂回回避)',
    area: '西展示栋',
    floor: '2F',
    x: 18,
    z: 116,
    dirVec: { x: 0, z: 1 },
    edges: [['west_2f_esc_up_bot', 'west_4f_esc_up_top']],
    forwardLabel: '只上不下 (2F→4F 入场)',
    backwardLabel: '只下不上 (4F→2F 退场)',
    shortForward: '仅上4F',
    shortBackward: '仅下2F',
    note: '真实建筑中「西展示栋室内2F无直通4F楼梯/扶梯」，7-11旁室外阶梯Comiket期间常封锁，进西中庭必先下1F绕圈！默认关闭以自动改走「7-11旁南展示栋2F自动步道连廊 → 南2F→4F超长扶梯 → 4F平层桥直进西4」。',
  },
  {
    id: 'gate_west_4f_down',
    name: '西中庭 4F→1F 内部扶梯',
    jp: '西アトリウム 4F→1F下りエスカレーター',
    area: '西展示栋',
    floor: '4F',
    x: -6,
    z: 158,
    dirVec: { x: 0, z: -1 },
    edges: [['west_4f_esc_down_top', 'west_1f_esc_down_bot']],
    forwardLabel: '只下不上 (4F→1F 退场)',
    backwardLabel: '只上不下 (1F→4F 入场)',
    shortForward: '仅下1F',
    shortBackward: '仅上4F',
    note: 'Comiket 经典单行规则：西中庭内部扶梯仅限 4F 下行至 1F，禁止从西1/2馆 1F 直上 4F 企业馆！',
  },
  {
    id: 'gate_rooftop',
    name: '4F屋上展示场 (Cosplay区) 闸口',
    jp: '屋上展示場 コスプレエリア入口',
    area: '西展示栋',
    floor: '4F',
    x: 30,
    z: 136,
    dirVec: { x: 0, z: -1 },
    edges: [['west_4f_east_walk', 'rooftop_entry']],
    forwardLabel: '只进不出 (进入屋上)',
    backwardLabel: '只出不进 (清场退场)',
    shortForward: '仅进屋上',
    shortBackward: '仅出屋上',
    note: 'C109 屋上 Cosplay 区通常 12:00 才开放（10:30–12:00 处于封锁状态），闭馆前仅限退场。',
  },
  {
    id: 'gate_west_south_1f',
    name: '西2↔南1 (1F馆间直通闸门)',
    jp: '西2〜南1 1F連絡シャッター',
    area: '西/南联络',
    floor: '1F',
    x: -94,
    z: 184,
    dirVec: { x: -1, z: 0.5 },
    edges: [['w2_center', 's1_entry']],
    forwardLabel: '单向 (西2→南1)',
    backwardLabel: '单向 (南1→西2)',
    shortForward: '西→南1F',
    shortBackward: '南→西1F',
    note: 'Comiket 期间 1F 馆间直通门大多关闭封锁，西1/2馆与南1/2馆往返需先上 2F 连廊换乘！',
  },
  {
    id: 'gate_west_south_4f',
    name: '西4↔南4 (4F企业馆直通连桥)',
    jp: '西4〜南4 4F連絡ブリッジ',
    area: '西/南联络',
    floor: '4F',
    x: -93,
    z: 190,
    dirVec: { x: -1, z: 0 },
    edges: [['w4_west_exit', 'south_4f_hub']],
    forwardLabel: '单向 (西4→南4)',
    backwardLabel: '单向 (南4→西4)',
    shortForward: '西4→南4',
    shortBackward: '南4→西4',
    note: '4F企业馆平层黄金连桥：经南展示栋2F自动步道连廊 → 南2F→4F超长扶梯上楼后，由此平层1分钟直进西4馆（紧邻1461 MIRESI），彻底避开西中庭1F转圈排队！',
  },

  // ---- South Exhibition Hall (1F / 2F) ----
  {
    id: 'gate_south_1f_in',
    name: '南1馆 2F↔1F 扶梯口',
    jp: '南1ホール 2Fエスカレーター',
    area: '南展示栋',
    floor: '2F',
    x: -105,
    z: 186,
    dirVec: { x: -0.25, z: 1 },
    edges: [['south_2f_hub', 's1_entry']],
    forwardLabel: '只进不出 (2F→1F 入馆)',
    backwardLabel: '只出不进 (1F→2F 退场)',
    shortForward: '仅进南1',
    shortBackward: '仅出南1',
    note: '开场高峰南1扶梯仅限入馆下行，出南1/2馆请走南2馆退场扶梯；闭馆期改为上行退场。',
  },
  {
    id: 'gate_south_1f_out',
    name: '南2馆 1F↔2F 退场扶梯',
    jp: '南2ホール 退場エスカレーター',
    area: '南展示栋',
    floor: '1F',
    x: -108,
    z: 268,
    dirVec: { x: 0.35, z: -1 },
    edges: [['s2_entry', 'south_2f_s2_top']],
    forwardLabel: '只出不进 (1F→2F 退场)',
    backwardLabel: '只进不出 (2F→1F 入馆)',
    shortForward: '南2出口',
    shortBackward: '仅进南2',
    note: '高峰及闭馆期南1/南2馆通往 2F 连廊的专用退场出口。',
  },
];

export const ACCESS_GATE_BY_ID = Object.fromEntries(ACCESS_GATES.map((g) => [g.id, g]));

/**
 * 4 Built-in Comiket Time-Phase Crowd Control Presets
 */
export const TRAFFIC_PHASES = {
  peak: {
    id: 'peak',
    name: '开场高峰',
    shortLabel: '🔥 开场高峰',
    timeRange: '10:30–12:30',
    desc: '还原 C109 实测通行：2F南连廊「东→西」单向、1F室外斑马线「西→东」单向，西2F→4F室外阶梯封闭，去西3/4企业馆自动改走「7-11旁南展示栋2F自动步道连廊→南2F→4F扶梯→4F平层桥」避开西中庭绕圈！',
    states: {
      gate_e1_esc: 'forward',
      gate_e2_esc: 'forward',
      gate_e3_esc: 'forward',
      gate_e1_exit: 'forward',
      gate_e7_west: 'forward',
      gate_e7_center: 'forward',
      gate_east456_sealed: 'closed',
      gate_entrance_front: 'open',
      gate_north_concourse: 'open',
      gate_south_concourse: 'forward',
      gate_west_east_crosswalk: 'forward',
      gate_conf_1f_esc: 'forward',
      gate_west_4f_up: 'closed',
      gate_west_4f_down: 'forward',
      gate_rooftop: 'closed',
      gate_west_south_1f: 'closed',
      gate_west_south_4f: 'open',
      gate_south_1f_in: 'forward',
      gate_south_1f_out: 'forward',
    },
  },
  afternoon: {
    id: 'afternoon',
    name: '午后缓和',
    shortLabel: '☀️ 午后缓和',
    timeRange: '12:30–15:30',
    desc: '午后排队缓和：东西1F室外过马路斑马线、东1–3/东7/南1–2/2F南连廊/西4↔南4/4F屋上区双向开放；东回西4F默认经「南展示栋2F连廊→南2F→4F扶梯→4F平层桥」彻底跳过西中庭1F转圈。',
    states: {
      gate_e1_esc: 'open',
      gate_e2_esc: 'open',
      gate_e3_esc: 'open',
      gate_e1_exit: 'open',
      gate_e7_west: 'open',
      gate_e7_center: 'open',
      gate_east456_sealed: 'closed',
      gate_entrance_front: 'open',
      gate_north_concourse: 'open',
      gate_south_concourse: 'open',
      gate_west_east_crosswalk: 'open',
      gate_conf_1f_esc: 'open',
      gate_west_4f_up: 'closed',
      gate_west_4f_down: 'forward',
      gate_rooftop: 'open',
      gate_west_south_1f: 'closed',
      gate_west_south_4f: 'open',
      gate_south_1f_in: 'open',
      gate_south_1f_out: 'open',
    },
  },
  closing: {
    id: 'closing',
    name: '闭馆散场',
    shortLabel: '🌇 闭馆散场',
    timeRange: '15:30–17:00',
    desc: '散场单向疏散模式：东1–3/南1–2扶梯、2F北/南连廊、1F过马路斑马线与正门全部切换为退场方向（往车站），西4F停止上行。',
    states: {
      gate_e1_esc: 'backward',
      gate_e2_esc: 'backward',
      gate_e3_esc: 'backward',
      gate_e1_exit: 'forward',
      gate_e7_west: 'closed',
      gate_e7_center: 'forward',
      gate_east456_sealed: 'closed',
      gate_entrance_front: 'backward',
      gate_north_concourse: 'backward',
      gate_south_concourse: 'backward',
      gate_west_east_crosswalk: 'backward',
      gate_conf_1f_esc: 'forward',
      gate_west_4f_up: 'closed',
      gate_west_4f_down: 'forward',
      gate_rooftop: 'backward',
      gate_west_south_1f: 'closed',
      gate_west_south_4f: 'open',
      gate_south_1f_in: 'backward',
      gate_south_1f_out: 'forward',
    },
  },
  free: {
    id: 'free',
    name: '全开放',
    shortLabel: '🔓 无管制',
    timeRange: '物理最短路',
    desc: '忽略所有临时单向与封锁管制（仅保留东4–6馆改修闭馆），计算场馆物理最短距离（含1F过马路捷径）。',
    states: {
      gate_e1_esc: 'open',
      gate_e2_esc: 'open',
      gate_e3_esc: 'open',
      gate_e1_exit: 'open',
      gate_e7_west: 'open',
      gate_e7_center: 'open',
      gate_east456_sealed: 'closed',
      gate_entrance_front: 'open',
      gate_north_concourse: 'open',
      gate_south_concourse: 'open',
      gate_west_east_crosswalk: 'open',
      gate_conf_1f_esc: 'open',
      gate_west_4f_up: 'open',
      gate_west_4f_down: 'open',
      gate_rooftop: 'open',
      gate_west_south_1f: 'open',
      gate_west_south_4f: 'open',
      gate_south_1f_in: 'open',
      gate_south_1f_out: 'open',
    },
  },
};

/**
 * Compute effective gate state map for a phase + optional user overrides
 */
export function buildGateStateMap(phaseId = 'peak', overrides = {}) {
  const phase = TRAFFIC_PHASES[phaseId] || TRAFFIC_PHASES.peak;
  const map = { ...phase.states };
  for (const gate of ACCESS_GATES) {
    if (gate.locked) {
      map[gate.id] = 'closed';
    } else if (overrides && overrides[gate.id]) {
      map[gate.id] = overrides[gate.id];
    } else if (!map[gate.id]) {
      map[gate.id] = 'open';
    }
  }
  return map;
}
