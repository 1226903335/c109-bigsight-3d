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
    theme: '游戏专场（蔚蓝档案 / FGO / 赛马娘 / 舰C / 爱马仕 / 刀剑乱舞）',
  },
  2: {
    id: 2,
    label: '2日目',
    date: '12/30 (水)',
    color: '#ea580c',
    softBg: 'rgba(234, 88, 12, 0.14)',
    hours: '社团 10:30–16:00 · 企业 10:30–17:00',
    theme: 'VTuber / 东方Project / 动画 / JUMP / Cosplay / 杂货',
  },
  3: {
    id: 3,
    label: '3日目',
    date: '12/31 (木)',
    color: '#7c3aed',
    softBg: 'rgba(124, 58, 237, 0.14)',
    hours: '社团 10:30–16:00 · 企业 10:30–16:00 (早闭馆1h)',
    theme: '男性向 / 原创创作 / 评论情报 / 铁道旅行军事 / Galgame',
  },
};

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
      1: ['ブルーアーカイブ (蔚蓝档案)'],
      2: ['アニメ(その他) (动画综合)'],
      3: ['男性向 (男性向同人)'],
    },
    notes: '东1–3馆在C109打通连结。墙摊为「ア01–39」，岛摊为「イ–シ」（3日目无「イ」区）。',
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
      1: ['ブルーアーカイブ (蔚蓝档案)', 'ゲーム(ネット・ソーシャル)', '刀剣乱舞'],
      2: ['アニメ(その他)', 'ガンダム (高达)', 'ガルパン (少战)', 'アニメ(少女)', 'FC(ジャンプその他)', 'TV・映画・芸能・特撮', '創作(JUNE/BL)', 'FC(小説)'],
      3: ['男性向', '鉄道・旅行・メカミリ (铁道/旅行/军事)'],
    },
    notes: '东1–3中心馆，内设综合服务台、准备会贩售点与救护室。',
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
      1: ['ゲーム(恋愛・ソーシャル女性向)', 'スクウェア・エニックス(RPG)', 'ゲーム(RPG)', 'ゲーム(その他)'],
      2: ['FC(小説)', 'FC(少年)', 'FC(少女・青年)'],
      3: ['鉄道・旅行・メカミリ (铁道/旅行/军事)'],
    },
    notes: '东3馆靠近东7/8连接桥。ア89–92为空位无社团配置。',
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
    blockRange: 'A–W (3日目无N/O)',
    entryNode: 'e7_entry',
    genres: {
      1: ['ゲーム(ネット・ソーシャル) (手游/网游)'],
      2: ['同人ソフト (同人软件)', '東方Project', 'デジタル(その他) (音乐/数位)'],
      3: ['男性向 (男性向同人)'],
    },
    notes: '全馆单体面积最大展厅(11,680㎡)。需经东画廊尽头连廊+Link Space进入。',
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
      1: ['室内Cosplay摄影区 + 室外卡车坪区 (~16:30)'],
      2: ['室内Cosplay摄影区 + 室外卡车坪区 (~16:30)'],
      3: ['室内Cosplay摄影区 + 室外卡车坪区 (~16:00)'],
    },
    notes: 'C109东区主要室内Cosplay摄影区，需完成Cosplay登记。',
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
    blockRange: 'つ–め (墙摊: め)',
    entryNode: 'w1_entry',
    genres: {
      1: ['TYPE-MOON (FGO/月姬等)', 'ゲーム(電源不要) (桌游/TRPG)'],
      2: ['コスプレ (Cosplay写真/同人)'],
      3: ['創作(少女)', '創作(少年)'],
    },
    notes: '位于西展示栋1F东侧（靠近东馆方向），经西中庭(青大玉)进入。',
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
    blockRange: 'あ–ち (墙摊: あ)',
    entryNode: 'w2_entry',
    genres: {
      1: ['アイドルマスター (偶像大师)', 'ラブライブ！ (LoveLive!)'],
      2: ['VTuber (Hololive / 彩虹社等)'],
      3: ['創作(少年)', '学漫 (高校漫研)', 'ギャルゲー (美少女游戏)'],
    },
    notes: '位于西展示栋1F西侧（靠近南展示栋），2日目无「き」区；あ16-21/35/62-65为空位。',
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
    blockRange: '企业摊 No.1111–1272 / 19xx',
    entryNode: 'w3_entry',
    genres: {
      1: ['企业展位 (Yostar / KADOKAWA / GRYPHLINE / TOYPLA 等) ~17:00'],
      2: ['企业展位 (Yostar / KADOKAWA / GRYPHLINE / TOYPLA 等) ~17:00'],
      3: ['企业展位 (12/31 提前至 16:00 结束)'],
    },
    notes: '位于西1馆正上方4F！从西中庭扶梯/电梯直达4F，与西4馆连通。',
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
    blockRange: '企业摊 No.1324–1431 / 西连廊',
    entryNode: 'w4_entry',
    genres: {
      1: ['企业展位 (Muv-Luv / 白银之城 / TERBIS / Netmarble 等) ~17:00'],
      2: ['企业展位 (Muv-Luv / 白银之城 / TERBIS / Netmarble 等) ~17:00'],
      3: ['企业展位 (12/31 提前至 16:00 结束)'],
    },
    notes: '位于西2馆正上方4F，内设西4服务台，并可通过4F连廊前往南3/4馆。',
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
    blockRange: '露天屋顶 Cosplay 区',
    entryNode: 'rooftop_entry',
    genres: {
      1: ['西4F露天屋顶Cosplay摄影区 (~16:30)'],
      2: ['西4F露天屋顶Cosplay摄影区 (~16:30)'],
      3: ['西4F露天屋顶Cosplay摄影区 (~16:00)'],
    },
    notes: '西展示栋4F室外屋顶广场，紧邻西3/4企业摊。冬コミ海风大注意保暖！',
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
      2: ['VTuber', 'オリジナル雑貨 (原创杂货)'],
      3: ['歴史・創作(文芸・小説)', '評論・情報 (评论/技术书)'],
    },
    notes: '南展示栋1F北侧展厅，经2F南连廊入场后下至1F，或经西2馆1F通道直通。',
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
      1: ['ウマ娘 (赛马娘)'],
      2: ['オリジナル雑貨 (原创杂货)'],
      3: ['評論・情報 (评论/情报/技术本)'],
    },
    notes: '南展示栋1F南侧展厅，与南1馆连通，内设南区服务台与准备会贩售点。',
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
    blockRange: '企业摊 No.2121–2434',
    entryNode: 's3_entry',
    genres: {
      1: ['企业展位 (ANIPLEX / 武士道 / 秋田书店 / COSPA / FOCUS 等) ~17:00'],
      2: ['企业展位 (ANIPLEX / 武士道 / 秋田书店 / COSPA / FOCUS 等) ~17:00'],
      3: ['企业展位 (12/31 提前至 16:00 结束)'],
    },
    notes: '位于南1馆正上方4F，可由南2F大厅乘扶梯直上4F，或经西4馆4F连廊到达。',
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
    blockRange: '企业摊 No.2432–2913 / 112',
    entryNode: 's4_entry',
    genres: {
      1: ['企业展位 (绝区零 / 棕色尘埃2 / Hololive / カーテン魂 等) ~17:00'],
      2: ['企业展位 (绝区零 / 棕色尘埃2 / Hololive / カーテン魂 等) ~17:00'],
      3: ['企业展位 (12/31 提前至 16:00 结束)'],
    },
    notes: '位于南2馆正上方4F，与南3馆连通，VTuber与热门手游舞台集中区。',
  },
];

export const HALL_BY_ID = Object.fromEntries(HALLS.map((h) => [h.id, h]));

/**
 * Key Venue Landmarks (Stations, Entrances, Big Spheres, Changing Rooms, Services)
 */
export const LANDMARKS = [
  {
    id: 'lm_kokusai',
    name: '国际展示场站 (临海线)',
    jpName: 'りんかい線 国際展示場駅',
    category: 'station',
    floor: '2F',
    x: 49,
    z: -410,
    nodeId: 'st_kokusai',
    desc: '临海线最近车站，经东步道桥(イーストプロムナード)与やぐら橋步行约7分钟至入口广场。',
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
    desc: '海鸥线最近车站，2F高架连廊直通入口广场，步行约3分钟，无需下至地面。',
  },
  {
    id: 'lm_plaza',
    name: '入口广场 (2F室外)',
    jpName: 'エントランスプラザ (2F)',
    category: 'hub',
    floor: '2F',
    x: 0,
    z: -72,
    nodeId: 'entrance_plaza',
    desc: '标志性倒金字塔正前方广场。西南区Early入场接待与当日下午手环贩售点。1F下方为巴士总站。',
  },
  {
    id: 'lm_entrance_hall',
    name: '中央入口大厅 · 灰大玉 (2F)',
    jpName: 'エントランスホール (灰大玉)',
    category: 'sphere',
    floor: '2F',
    x: 0,
    z: 0,
    nodeId: 'entrance_hall',
    desc: '全馆交通总枢纽！向左(NE)通往东画廊，直行(SE)通往西展示栋，室外南连廊通往南展示栋。',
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
    desc: '东画廊2F入口处著名红色大球地标，适合与同伴汇合。两侧有餐饮区与通往1F东1–3的扶梯。',
  },
  {
    id: 'lm_blue_sphere',
    name: '西中庭集合点 · 蓝大玉 (1F)',
    jpName: '西アトリウム (青大玉)',
    category: 'sphere',
    floor: '1F',
    x: 8,
    z: 145,
    nodeId: 'west_atrium_1f',
    desc: '西展示栋中央玻璃中庭1F，内设西区服务台、失物招领总处，四周环绕西1/西2入口及4F扶梯。',
  },
  {
    id: 'lm_changing_w',
    name: '会议栋 1F 女子更衣室 / 救护室',
    jpName: '会議棟1F 女子更衣室・救護室',
    category: 'facility',
    floor: '1F',
    x: -24,
    z: -12,
    nodeId: 'conf_1f',
    desc: 'Cosplay女子更衣室(10:30–17:30，3日目至17:00，登记费500円)及会议栋1F救护室。',
  },
  {
    id: 'lm_changing_m',
    name: '会议栋 6F 男子更衣室',
    jpName: '会議棟6F 男子更衣室',
    category: 'facility',
    floor: '2F',
    x: 22,
    z: -12,
    nodeId: 'entrance_hall',
    desc: '由会议栋2F大厅乘电梯/扶梯至6F。Cosplay男子更衣室(10:30–17:30，3日目至17:00)。',
  },
  {
    id: 'lm_link_space',
    name: '东7/东8 Link Space 连结大厅',
    jpName: 'リンクスペース (東7・東8連絡)',
    category: 'hub',
    floor: '1F',
    x: 625,
    z: 0,
    nodeId: 'link_space',
    desc: '连接东画廊、东7馆与东8馆的1F通道大厅，人流高峰期注意遵循工作人员单向引导。',
  },
  {
    id: 'lm_south_concourse',
    name: '南展示栋 2F 连廊大厅',
    jpName: '南展示棟 2Fコンコース',
    category: 'hub',
    floor: '2F',
    x: -102,
    z: 175,
    nodeId: 'south_2f_hub',
    desc: '南1/2馆(下至1F)与南3/4企业馆(上至4F)的立体换乘大厅，直通入口广场2F连廊。',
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
    blocks.push({
      id: `${opts.hallId}_${opts.code}`,
      hallId: opts.hallId,
      code: opts.code,
      label: opts.label || opts.code,
      kind: opts.kind || 'island', // 'wall' | 'island' | 'shutter'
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

  // ==================== 1. EAST 1, 2, 3 (Katakana ア + イ〜ユ) ====================
  // East 1 (X: 235..325, Z: 20..110): Wall ア01-39 along South bay wall (Z ≈ 105), Islands イ〜シ (11 cols)
  addBlock({
    hallId: 'east1',
    code: 'ア',
    label: 'ア (01–39 壁)',
    kind: 'wall',
    x: 280,
    z: 104,
    w: 82,
    d: 5.5,
    minSpace: 1,
    maxSpace: 39,
    spaceAxis: 'x',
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
    const x = 243 + idx * 7.4;
    addBlock({
      hallId: 'east1',
      code: b.c,
      kind: 'island',
      x,
      z: 60,
      w: 4.0,
      d: 64,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
      absentDays: b.absent || [],
    });
  });

  // East 2 (X: 335..425, Z: 20..110): Wall ア40-56, Islands ス〜ハ (14 cols)
  addBlock({
    hallId: 'east2',
    code: 'ア',
    label: 'ア (40–56 壁)',
    kind: 'wall',
    x: 380,
    z: 104,
    w: 82,
    d: 5.5,
    minSpace: 40,
    maxSpace: 56,
    spaceAxis: 'x',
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
      z: 60,
      w: 3.4,
      d: b.max === 48 ? 54 : 64,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
    });
  });

  // East 3 (X: 435..525, Z: 20..110): Wall ア57-95 (89-92 empty), Islands ヒ〜ユ (11 cols)
  addBlock({
    hallId: 'east3',
    code: 'ア',
    label: 'ア (57–95 壁)',
    kind: 'wall',
    x: 480,
    z: 104,
    w: 82,
    d: 5.5,
    minSpace: 57,
    maxSpace: 95,
    spaceAxis: 'x',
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
    const x = 443 + idx * 7.4;
    addBlock({
      hallId: 'east3',
      code: b.c,
      kind: 'island',
      x,
      z: 60,
      w: 4.0,
      d: 64,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
    });
  });

  // ==================== 2. EAST 7 (Uppercase A–W) ====================
  // East 7 (X: 575..693, Z: -114..-16): Wall A01-48 along North wall (Z ≈ -108), Islands B–W
  addBlock({
    hallId: 'east7',
    code: 'A',
    label: 'A (01–48 壁)',
    kind: 'wall',
    x: 634,
    z: -108,
    w: 106,
    d: 5.5,
    minSpace: 1,
    maxSpace: 48,
    spaceAxis: 'x',
  });
  const e7Islands = [
    { c: 'B', max: 48 }, { c: 'C', max: 48 }, { c: 'D', max: 48 }, { c: 'E', max: 48 },
    { c: 'F', max: 48 }, { c: 'G', max: 48 }, { c: 'H', max: 48 }, { c: 'I', max: 48 },
    { c: 'J', max: 48 }, { c: 'K', max: 48 }, { c: 'L', max: 48 }, { c: 'M', max: 48 },
    { c: 'N', max: 12, absent: [3] }, { c: 'O', max: 24, absent: [3] }, { c: 'P', max: 24 },
    { c: 'Q', max: 46 }, { c: 'R', max: 46 }, { c: 'S', max: 46 },
    { c: 'T', max: 48 }, { c: 'U', max: 48 }, { c: 'V', max: 48 }, { c: 'W', max: 48 },
  ];
  e7Islands.forEach((b, idx) => {
    const x = 582 + idx * 4.95;
    const len = b.max <= 12 ? 24 : b.max <= 24 ? 38 : 66;
    addBlock({
      hallId: 'east7',
      code: b.c,
      kind: 'island',
      x,
      z: -62,
      w: 2.9,
      d: len,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'z',
      absentDays: b.absent || [],
    });
  });

  // ==================== 3. WEST 1 (Hiragana つ〜め) ====================
  // West 1 (X: 38..106, Z: 90..220): Wall め01-73 along outer East wall (X ≈ 101), Islands つ〜む (16 rows)
  addBlock({
    hallId: 'west1',
    code: 'め',
    label: 'め (01–73 壁)',
    kind: 'wall',
    x: 101,
    z: 155,
    w: 5.5,
    d: 118,
    minSpace: 1,
    maxSpace: 73,
    spaceAxis: 'z',
    emptySpaces: '20 / 62–65空位',
  });
  const w1Islands = [
    { c: 'つ', max: 28 }, { c: 'て', max: 28 }, { c: 'と', max: 28 }, { c: 'な', max: 28 },
    { c: 'に', max: 26 }, { c: 'ぬ', max: 26 }, { c: 'ね', max: 52 }, { c: 'の', max: 52 },
    { c: 'は', max: 52 }, { c: 'ひ', max: 52 }, { c: 'ふ', max: 52 },
    { c: 'へ', max: 52 }, { c: 'ほ', max: 52 }, { c: 'ま', max: 52 }, { c: 'み', max: 52 }, { c: 'む', max: 52 },
  ];
  w1Islands.forEach((b, idx) => {
    const z = 98 + idx * 7.5;
    const width = b.max <= 28 ? 30 : 48;
    addBlock({
      hallId: 'west1',
      code: b.c,
      kind: 'island',
      x: 68,
      z,
      w: width,
      d: 4.2,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'x',
    });
  });

  // ==================== 4. WEST 2 (Hiragana あ〜ち) ====================
  // West 2 (X: -90..-22, Z: 90..220): Wall あ01-73 along outer West wall (X ≈ -85), Islands い〜ち (16 rows)
  addBlock({
    hallId: 'west2',
    code: 'あ',
    label: 'あ (01–73 壁)',
    kind: 'wall',
    x: -85,
    z: 155,
    w: 5.5,
    d: 118,
    minSpace: 1,
    maxSpace: 73,
    spaceAxis: 'z',
    emptySpaces: '16–21 / 35 / 62–65空位',
  });
  const w2Islands = [
    { c: 'い', max: 52 }, { c: 'う', max: 52 }, { c: 'え', max: 52 }, { c: 'お', max: 52 }, { c: 'か', max: 52 },
    { c: 'き', max: 52, absent: [2] }, // Day 2 has no き block!
    { c: 'く', max: 52 }, { c: 'け', max: 52 }, { c: 'こ', max: 52 }, { c: 'さ', max: 52 },
    { c: 'し', max: 26 }, { c: 'す', max: 26 },
    { c: 'せ', max: 28 }, { c: 'そ', max: 28 }, { c: 'た', max: 28 }, { c: 'ち', max: 28 },
  ];
  w2Islands.forEach((b, idx) => {
    const z = 98 + idx * 7.5;
    const width = b.max <= 28 ? 30 : 48;
    addBlock({
      hallId: 'west2',
      code: b.c,
      kind: 'island',
      x: -52,
      z,
      w: width,
      d: 4.2,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'x',
      absentDays: b.absent || [],
    });
  });

  // ==================== 5. SOUTH 1 (Lowercase a33–54, k–t) ====================
  // South 1 (X: -176..-104, Z: 162..234): Wall a33–54 along West outer wall (X ≈ -171), Islands k–t (10 rows)
  addBlock({
    hallId: 'south1',
    code: 'a',
    label: 'a (33–54 壁)',
    kind: 'wall',
    x: -171,
    z: 198,
    w: 5.5,
    d: 64,
    minSpace: 33,
    maxSpace: 54,
    spaceAxis: 'z',
  });
  const s1Islands = [
    { c: 'k', max: 46 }, { c: 'l', max: 46 }, { c: 'm', max: 46 }, { c: 'n', max: 46 },
    { c: 'o', max: 44 }, { c: 'p', max: 44 }, { c: 'q', max: 44 }, { c: 'r', max: 44 },
    { c: 's', max: 44 }, { c: 't', max: 44 },
  ];
  s1Islands.forEach((b, idx) => {
    const z = 169 + idx * 6.4;
    addBlock({
      hallId: 'south1',
      code: b.c,
      kind: 'island',
      x: -136,
      z,
      w: 50,
      d: 3.8,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'x',
    });
  });

  // ==================== 6. SOUTH 2 (Lowercase a01–32, b–j) ====================
  // South 2 (X: -176..-104, Z: 238..310): Wall a01–32 along West outer wall (X ≈ -171), Islands b–j (9 rows)
  addBlock({
    hallId: 'south2',
    code: 'a',
    label: 'a (01–32 壁)',
    kind: 'wall',
    x: -171,
    z: 274,
    w: 5.5,
    d: 64,
    minSpace: 1,
    maxSpace: 32,
    spaceAxis: 'z',
  });
  const s2Islands = [
    { c: 'b', max: 46 }, { c: 'c', max: 46 }, { c: 'd', max: 46 },
    { c: 'e', max: 42 }, { c: 'f', max: 42 }, { c: 'g', max: 42 },
    { c: 'h', max: 44 }, { c: 'i', max: 44 }, { c: 'j', max: 44 },
  ];
  s2Islands.forEach((b, idx) => {
    const z = 246 + idx * 7.0;
    addBlock({
      hallId: 'south2',
      code: b.c,
      kind: 'island',
      x: -136,
      z,
      w: 50,
      d: 4.0,
      minSpace: 1,
      maxSpace: b.max,
      spaceAxis: 'x',
    });
  });

  return blocks;
}

/**
 * Real Comic Market 109 (C109) Announced Corporate Booths (West 3-4 & South 3-4, 4F)
 */
export const CORPORATE_BOOTHS = [
  // ---------- West 3 Hall (4F, X: 38..106, Z: 140..216) ----------
  { id: 'corp_1111', hallId: 'west3', code: '1111', name: 'Yostar', ip: '蔚蓝档案 / 碧蓝航线 / 雀魂 / 蓝色星原', floor: '4F', x: 54, z: 152, w: 18, d: 14, color: '#0284c7' },
  { id: 'corp_1124', hallId: 'west3', code: '1124', name: 'TOYPLA (柚子社)', ip: 'ゆずソフト作品限定周边', floor: '4F', x: 76, z: 152, w: 12, d: 10, color: '#f59e0b' },
  { id: 'corp_1141', hallId: 'west3', code: '1141', name: 'KADOKAWA', ip: 'LoveLive! / Re:0 / 舰C / 无职转生Ⅲ', floor: '4F', x: 93, z: 154, w: 16, d: 14, color: '#2563eb' },
  { id: 'corp_1151', hallId: 'west3', code: '1151', name: 'GRYPHLINE (鹰角)', ip: '明日方舟：终末地 / 明日方舟', floor: '4F', x: 54, z: 174, w: 18, d: 14, color: '#0f172a' },
  { id: 'corp_1172', hallId: 'west3', code: '1172', name: 'Team Caravan', ip: '防风少年 / 想要成为影之实力者', floor: '4F', x: 76, z: 172, w: 12, d: 10, color: '#ea580c' },
  { id: 'corp_1173', hallId: 'west3', code: '1173', name: 'Pアニメストア', ip: '药屋少女 / 鬼灭之刃 / 桃源暗鬼', floor: '4F', x: 93, z: 174, w: 12, d: 10, color: '#db2777' },
  { id: 'corp_1242', hallId: 'west3', code: '1242', name: '少女前线：蓝约', ip: 'ガールズフロントライン：ブルーコブナント', floor: '4F', x: 54, z: 196, w: 16, d: 12, color: '#0891b2' },
  { id: 'corp_1272', hallId: 'west3', code: '1272', name: 'Gift & AmiAmi', ip: '学园偶像大师 / 赛马娘 / NIKKE 玩偶', floor: '4F', x: 76, z: 195, w: 14, d: 12, color: '#dc2626' },
  { id: 'corp_1911', hallId: 'west3', code: '1911', name: '072 Project', ip: '独立游戏展示 & 免费抽奖', floor: '4F', x: 93, z: 192, w: 10, d: 7, color: '#7c3aed' },
  { id: 'corp_1912', hallId: 'west3', code: '1912', name: 'きゃらめる / クロノア', ip: 'No.1912–1913 新绘动画游戏周边', floor: '4F', x: 93, z: 202, w: 10, d: 7, color: '#6366f1' },
  { id: 'corp_1933', hallId: 'west3', code: '1933', name: 'マルダイ (すのこタン)', ip: '海报支架 / 社团设营周边', floor: '4F', x: 74, z: 209, w: 12, d: 6, color: '#16a34a' },

  // ---------- West 4 Hall (4F, X: -90..-22, Z: 114..216) ----------
  { id: 'corp_1324', hallId: 'west4', code: '1324', name: 'Frontier Works', ip: '2027新番体验 & 游戏试玩', floor: '4F', x: -38, z: 130, w: 16, d: 12, color: '#0284c7' },
  { id: 'corp_1331', hallId: 'west4', code: '1331', name: 'TERBIS (テルビス)', ip: '女仆主题新周边 & Coser出演', floor: '4F', x: -62, z: 130, w: 14, d: 12, color: '#ec4899' },
  { id: 'corp_1332', hallId: 'west4', code: '1332', name: '防卫游戏暴君', ip: 'ディフェンスゲームの暴君になった', floor: '4F', x: -80, z: 130, w: 12, d: 12, color: '#ea580c' },
  { id: 'corp_1333', hallId: 'west4', code: '1333', name: 'ki-labs (AI体感)', ip: 'LOCOL AI动捕游戏试玩', floor: '4F', x: -38, z: 154, w: 14, d: 12, color: '#14b8a6' },
  { id: 'corp_1341', hallId: 'west4', code: '1341', name: 'Netmarble', ip: 'Pearl in Blue (C109首次参展)', floor: '4F', x: -62, z: 154, w: 16, d: 14, color: '#2563eb' },
  { id: 'corp_1361', hallId: 'west4', code: '1361', name: '白银之城 (ELEMENTA)', ip: '白銀の城 展台 & 限定无料', floor: '4F', x: -78, z: 178, w: 16, d: 14, color: '#6366f1' },
  { id: 'corp_1431', hallId: 'west4', code: '1431', name: 'Muv-Luv (aNCHOR)', ip: 'マブラヴ系列限定套装 & Cos特典', floor: '4F', x: -46, z: 184, w: 18, d: 16, color: '#b91c1c' },
  { id: 'corp_w4_smile', hallId: 'west4', code: 'W4-A', name: 'MIRESI (Smilegate)', ip: 'MIRESI：看不见的未来 (西4展区)', floor: '4F', x: -62, z: 202, w: 16, d: 12, color: '#7c3aed' },

  // ---------- South 3 Hall (4F, X: -176..-104, Z: 162..234) ----------
  { id: 'corp_2121', hallId: 'south3', code: '2121', name: '秋田书店', ip: '我心危 / 入间同学 / 飙速宅男 / 桃源暗鬼', floor: '4F', x: -120, z: 176, w: 16, d: 12, color: '#dc2626' },
  { id: 'corp_2221', hallId: 'south3', code: '2221', name: 'ANIPLEX', ip: '魔法少女小圆〈瓦尔普吉斯之回天〉/ 魔法使之夜', floor: '4F', x: -152, z: 178, w: 22, d: 16, color: '#1d4ed8' },
  { id: 'corp_2232', hallId: 'south3', code: '2232', name: 'TRINITY', ip: '6人画师联合展 & 签售会 (远坂あさぎ等)', floor: '4F', x: -120, z: 196, w: 14, d: 11, color: '#9333ea' },
  { id: 'corp_2233', hallId: 'south3', code: '2233', name: 'アニクロ', ip: '凉宫春日 / 春物完 / 侦探已死', floor: '4F', x: -140, z: 198, w: 12, d: 11, color: '#0284c7' },
  { id: 'corp_2242', hallId: 'south3', code: '2242', name: '二次元COSPA / GEE!', ip: 'No.2242–2243 热门动画先行周边', floor: '4F', x: -160, z: 200, w: 16, d: 12, color: '#ea580c' },
  { id: 'corp_2311', hallId: 'south3', code: '2311', name: 'Bushiroad (武士道)', ip: 'D.C.II / Little Busters! / Angel Beats! 卡套', floor: '4F', x: -120, z: 218, w: 16, d: 12, color: '#b91c1c' },
  { id: 'corp_2323', hallId: 'south3', code: '2323', name: 'FaNeMa / cotton', ip: 'No.2323 & No.2333 周边/Cos体验', floor: '4F', x: -140, z: 218, w: 12, d: 10, color: '#ec4899' },
  { id: 'corp_2341', hallId: 'south3', code: '2341', name: 'FOCUS Inc.', ip: '憧憬成为魔法少女 / 魔法少女育成计划', floor: '4F', x: -160, z: 220, w: 16, d: 12, color: '#7c3aed' },
  { id: 'corp_2434', hallId: 'south3', code: '2434', name: 'ハコネクト合同', ip: 'VTuber ハコネクト / Lilyette / e-VALT', floor: '4F', x: -130, z: 228, w: 14, d: 8, color: '#0d9488' },

  // ---------- South 4 Hall (4F, X: -176..-104, Z: 238..310) ----------
  { id: 'corp_2432', hallId: 'south4', code: '2432', name: 'VEXZ / すぺしゃりて', ip: 'No.2432 & No.2441 VTuber联合展台', floor: '4F', x: -120, z: 250, w: 16, d: 12, color: '#8b5cf6' },
  { id: 'corp_2511', hallId: 'south4', code: '2511', name: '绝区零 物贩 (HoYoverse)', ip: 'ゼンレスゾーンゼロ 官方周边贩售', floor: '4F', x: -154, z: 252, w: 20, d: 14, color: '#f97316' },
  { id: 'corp_2521', hallId: 'south4', code: '2521', name: 'Seasonal Plants / トリッカル', ip: 'No.2521–2522 约战Ⅴ / 点兔 / 嘟嘟脸', floor: '4F', x: -120, z: 270, w: 16, d: 12, color: '#16a34a' },
  { id: 'corp_2523', hallId: 'south4', code: '2523', name: 'カーテン魂 (窗帘魂)', ip: 'Overlord / 魔女之旅 / 藤ちょこ新绘', floor: '4F', x: -140, z: 272, w: 12, d: 12, color: '#db2777' },
  { id: 'corp_2541', hallId: 'south4', code: '2541', name: '棕色尘埃2 (NEOWIZ)', ip: 'ブラウンダスト2 10名Coser舞台 & 签售', floor: '4F', x: -160, z: 274, w: 16, d: 14, color: '#d97706' },
  { id: 'corp_2621', hallId: 'south4', code: '2621', name: '绝区零 展示舞台', ip: 'ゼンレスゾーンゼロ 舞台秀 & 邦布袋无料', floor: '4F', x: -152, z: 296, w: 22, d: 16, color: '#ea580c' },
  { id: 'corp_holo', hallId: 'south4', code: 'S4-H', name: 'hololive ブース', ip: 'ホロじゃん 37名艺人纸巾无料 & 打卡区', floor: '4F', x: -122, z: 294, w: 18, d: 14, color: '#0ea5e9' },
  { id: 'corp_2913', hallId: 'south4', code: '2913', name: '知多娘。 / トロンプルイユ', ip: 'No.2913 & No.112 Cos美瞳摄影展位', floor: '4F', x: -136, z: 304, w: 14, d: 8, color: '#ec4899' },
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
  const sideOffset = abSide === 'a' ? -0.9 : abSide === 'b' ? 0.9 : 0;

  if (block.spaceAxis === 'x') {
    return {
      x: block.x - block.w / 2 + 2 + norm * (block.w - 4),
      z: block.z + sideOffset,
    };
  }
  return {
    x: block.x + sideOffset,
    z: block.z - block.d / 2 + 2 + norm * (block.d - 4),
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
    norm = (x - (block.x - block.w / 2 + 2)) / Math.max(1, block.w - 4);
    side = z <= block.z ? 'a' : 'b';
  } else {
    norm = (z - (block.z - block.d / 2 + 2)) / Math.max(1, block.d - 4);
    side = x <= block.x ? 'a' : 'b';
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
  yagura_bridge: { id: 'yagura_bridge', name: 'やぐら橋 (东步道桥)', jp: 'イーストプロムナード・やぐら橋', x: 24, z: -225, floor: '2F', type: 'outdoor' },
  st_bigsight: { id: 'st_bigsight', name: '东京Big Sight站 (海鸥线)', jp: 'ゆりかもめ 東京ビッグサイト駅', x: -175, z: -165, floor: '2F', type: 'station' },
  west_deck: { id: 'west_deck', name: '海鸥线2F联络天桥', jp: '2F連絡デッキ', x: -85, z: -110, floor: '2F', type: 'outdoor' },

  // ---- Central Conference Tower / Entrance Hub ----
  entrance_plaza: { id: 'entrance_plaza', name: '入口广场 (2F)', jp: 'エントランスプラザ (2F)', x: 0, z: -72, floor: '2F', type: 'hub' },
  plaza_south_deck: { id: 'plaza_south_deck', name: '入口广场西侧 · 南展栋天桥口', jp: '南展示棟連絡通路入口 (2F)', x: -36, z: -66, floor: '2F', type: 'outdoor' },
  entrance_hall: { id: 'entrance_hall', name: '中央入口大厅 · 灰大玉 (2F)', jp: 'エントランスホール (灰大玉)', x: 0, z: 0, floor: '2F', type: 'hub' },
  conf_2f_esc_top: { id: 'conf_2f_esc_top', name: '中央大厅2F · 会议栋扶梯口', jp: '会議棟1Fエスカレーター(2F)', x: -24, z: 12, floor: '2F', type: 'corridor' },
  conf_1f: { id: 'conf_1f', name: '会议栋1F (女子更衣室/救护室)', jp: '会議棟1F', x: -24, z: -12, floor: '1F', type: 'facility' },
  conf_1f_east: { id: 'conf_1f_east', name: '会议栋1F东侧联络口', jp: '会議棟1F東通路', x: 8, z: -12, floor: '1F', type: 'corridor' },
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
  e7_center: { id: 'e7_center', name: '东7馆 中心主通道', jp: '東7ホール中央', x: 634, z: -65, floor: '1F', type: 'hall_inside', hallId: 'east7' },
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
  w1_center: { id: 'w1_center', name: '西1馆 中心主通道', jp: '西1ホール中央', x: 72, z: 155, floor: '1F', type: 'hall_inside', hallId: 'west1' },
  w2_entry: { id: 'w2_entry', name: '西2馆 1F入口', jp: '西2ホール入口 (1F)', x: -24, z: 145, floor: '1F', type: 'hall_entry', hallId: 'west2' },
  w2_center: { id: 'w2_center', name: '西2馆 中心主通道', jp: '西2ホール中央', x: -56, z: 155, floor: '1F', type: 'hall_inside', hallId: 'west2' },

  // West 4F (Corporate + Rooftop via East 4F Gallery walkway around the open atrium!)
  west_4f_hub: { id: 'west_4f_hub', name: '西展示栋 4F企业馆大厅', jp: '西展示棟4Fホワイエ', x: 8, z: 162, floor: '4F', type: 'hub' },
  west_4f_east_walk: { id: 'west_4f_east_walk', name: '西4F 东侧中庭廊桥', jp: '西4F東回廊', x: 30, z: 158, floor: '4F', type: 'corridor' },
  w3_entry: { id: 'w3_entry', name: '西3馆 (4F企业摊入口)', jp: '西3ホール入口 (4F)', x: 40, z: 164, floor: '4F', type: 'hall_entry', hallId: 'west3' },
  w3_center: { id: 'w3_center', name: '西3馆 4F中心通道', jp: '西3ホール中央', x: 66, z: 164, floor: '4F', type: 'hall_inside', hallId: 'west3' },
  w4_entry: { id: 'w4_entry', name: '西4馆 (4F企业摊入口)', jp: '西4ホール入口 (4F)', x: -24, z: 164, floor: '4F', type: 'hall_entry', hallId: 'west4' },
  w4_center: { id: 'w4_center', name: '西4馆 4F中心通道', jp: '西4ホール中央', x: -50, z: 164, floor: '4F', type: 'hall_inside', hallId: 'west4' },
  w4_west_exit: { id: 'w4_west_exit', name: '西4馆 4F西侧连桥口', jp: '西4ホール西連絡口 (4F)', x: -88, z: 190, floor: '4F', type: 'hall_entry', hallId: 'west4' },
  rooftop_entry: { id: 'rooftop_entry', name: '4F屋上展示场 (Cosplay入口)', jp: '屋上展示場入口 (4F)', x: 30, z: 118, floor: '4F', type: 'hall_entry', hallId: 'rooftop' },

  // ---- South Exhibition Hall (2F Walkway, 1F South 1-2, 4F South 3-4) ----
  event_plaza_walk: { id: 'event_plaza_walk', name: '南展示栋2F专用联络天桥', jp: '南展示棟連絡通路 (2F)', x: -96, z: 58, floor: '2F', type: 'bridge' },
  south_2f_north: { id: 'south_2f_north', name: '南展示栋2F北口 (西/南连廊交汇)', jp: '南展示棟2F北コンコース', x: -99, z: 112, floor: '2F', type: 'corridor' },
  south_2f_esc_4f_bot: { id: 'south_2f_esc_4f_bot', name: '南展示栋2F · 上4F长扶梯口', jp: '南展示棟2F→4Fエスカレーター', x: -91, z: 158, floor: '2F', type: 'corridor' },
  south_2f_hub: { id: 'south_2f_hub', name: '南展示栋 2F连廊大厅', jp: '南展示棟2Fコンコース', x: -100, z: 184, floor: '2F', type: 'hub' },
  south_2f_s2_top: { id: 'south_2f_s2_top', name: '南展示栋2F · 南2退场扶梯顶', jp: '南2ホール2Fエスカレーター', x: -100, z: 246, floor: '2F', type: 'corridor' },
  s1_entry: { id: 's1_entry', name: '南1馆 1F入口', jp: '南1ホール入口 (1F)', x: -108, z: 202, floor: '1F', type: 'hall_entry', hallId: 'south1' },
  s1_center: { id: 's1_center', name: '南1馆 中心主通道', jp: '南1ホール中央', x: -140, z: 198, floor: '1F', type: 'hall_inside', hallId: 'south1' },
  s2_entry: { id: 's2_entry', name: '南2馆 1F入口', jp: '南2ホール入口 (1F)', x: -108, z: 268, floor: '1F', type: 'hall_entry', hallId: 'south2' },
  s2_center: { id: 's2_center', name: '南2馆 中心主通道', jp: '南2ホール中央', x: -140, z: 274, floor: '1F', type: 'hall_inside', hallId: 'south2' },

  // South 4F (with dedicated 4F foyer walkway along X = -98 outside South 3 & South 4!)
  south_4f_esc_top: { id: 'south_4f_esc_top', name: '南展示栋4F · 长扶梯顶口', jp: '南展示棟4Fエスカレーター頂', x: -91, z: 194, floor: '4F', type: 'corridor' },
  south_4f_hub: { id: 'south_4f_hub', name: '南展示栋 4F企业馆大厅', jp: '南展示棟4Fコンコース', x: -98, z: 190, floor: '4F', type: 'hub' },
  south_4f_foyer_s4: { id: 'south_4f_foyer_s4', name: '南展示栋 4F外廊 (南4入口外)', jp: '南展示棟4Fコンコース (南4前)', x: -98, z: 262, floor: '4F', type: 'corridor' },
  s3_entry: { id: 's3_entry', name: '南3馆 (4F企业摊入口)', jp: '南3ホール入口 (4F)', x: -106, z: 190, floor: '4F', type: 'hall_entry', hallId: 'south3' },
  s3_center: { id: 's3_center', name: '南3馆 4F中心通道', jp: '南3ホール中央', x: -131, z: 190, floor: '4F', type: 'hall_inside', hallId: 'south3' },
  s4_entry: { id: 's4_entry', name: '南4馆 (4F企业摊入口)', jp: '南4ホール入口 (4F)', x: -106, z: 262, floor: '4F', type: 'hall_entry', hallId: 'south4' },
  s4_center: { id: 's4_center', name: '南4馆 4F中心通道', jp: '南4ホール中央', x: -131, z: 262, floor: '4F', type: 'hall_inside', hallId: 'south4' },
};

// Undirected weighted edges: [from, to, mode]
export const NAV_EDGES = [
  // Station approaches
  ['st_kokusai', 'yagura_bridge', 'outdoor'],
  ['yagura_bridge', 'entrance_plaza', 'outdoor'],
  ['st_bigsight', 'west_deck', 'outdoor'],
  ['west_deck', 'entrance_plaza', 'outdoor'],

  // Entrance Plaza <-> Entrance Hall <-> Conference 1F (aligned along real indoor 1F corridor & stairwell!)
  ['entrance_plaza', 'entrance_hall', 'walk'],
  ['entrance_hall', 'conf_2f_esc_top', 'walk'],
  ['conf_1f', 'conf_2f_esc_top', 'escalator'],
  ['west_atrium_1f', 'west_1f_passage', 'walk'],
  ['west_1f_passage', 'conf_1f_east', 'walk'],
  ['conf_1f_east', 'conf_1f', 'walk'],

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

  // West 1F
  ['west_atrium_1f', 'w1_entry', 'walk'],
  ['w1_entry', 'w1_center', 'walk'],
  ['west_atrium_1f', 'w2_entry', 'walk'],
  ['w2_entry', 'w2_center', 'walk'],

  // West 4F (Rooftop reached via East 4F Atrium Gallery around open void!)
  ['west_4f_hub', 'w3_entry', 'walk'],
  ['w3_entry', 'w3_center', 'walk'],
  ['west_4f_hub', 'w4_entry', 'walk'],
  ['w4_entry', 'w4_center', 'walk'],
  ['w4_entry', 'w4_west_exit', 'walk'],
  ['west_4f_hub', 'west_4f_east_walk', 'walk'],
  ['west_4f_east_walk', 'rooftop_entry', 'walk'],
  ['w3_entry', 'w4_entry', 'walk'],

  // Entrance Plaza <-> South 2F Walkway <-> South Hall (strictly centered on actual 3D skybridges!)
  ['entrance_plaza', 'plaza_south_deck', 'outdoor'],
  ['plaza_south_deck', 'event_plaza_walk', 'bridge'],
  ['event_plaza_walk', 'south_2f_north', 'bridge'],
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
    edges: [['entrance_plaza', 'entrance_hall']],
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
    note: '开场高峰常实行东/中央→西馆单向分流，西馆返回东馆需经南2F联络天桥绕行！',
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
    name: '西馆 2F→4F EX外部大阶梯',
    jp: '西展示棟 4F企業ブース上り階段',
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
    note: 'Comiket 经典规则：前往西3/西4企业馆须由此 2F→4F 专用上行通道进入；闭馆期封闭上行。',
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
    note: '开场高峰期常临时封锁以分隔西/南企业馆排队列，午后通常恢复双向直通。',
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
    desc: '还原 Comiket 上午高峰严格单行与分流：东1–3/东7/南1–2 进出分离、2F南连廊单向、西4F仅限外部上行/内部下行、西2↔南1 1F直通封锁、屋上未开放。',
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
      gate_conf_1f_esc: 'forward',
      gate_west_4f_up: 'forward',
      gate_west_4f_down: 'forward',
      gate_rooftop: 'closed',
      gate_west_south_1f: 'closed',
      gate_west_south_4f: 'closed',
      gate_south_1f_in: 'forward',
      gate_south_1f_out: 'forward',
    },
  },
  afternoon: {
    id: 'afternoon',
    name: '午后缓和',
    shortLabel: '☀️ 午后缓和',
    timeRange: '12:30–15:30',
    desc: '午后排队缓和：东1–3/东7/南1–2/2F南连廊/西4↔南4/4F屋上区恢复开放；西4F仍保持「外梯上、内梯下」，西2↔南1 1F门仍封锁。',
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
      gate_conf_1f_esc: 'open',
      gate_west_4f_up: 'forward',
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
    desc: '散场单向疏散模式：东1–3/南1–2扶梯与东画廊北连廊/南连廊/正门全部切换为退场方向（往车站），西4F停止上行。',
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
    desc: '忽略所有临时单向与封锁管制（仅保留东4–6馆改修闭馆），计算场馆物理最短距离。',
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
