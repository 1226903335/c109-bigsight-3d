/**
 * Comic Market 109 · Personal Multi-Stage Battle Routes (Day Plans)
 * Resolves every stop against exact 3D Tokyo Big Sight coordinates (1F circle tables, 4F corporate booths, 2F plazas)
 * and computes real obstacle-avoiding A* walking legs between consecutive stops.
 */
import {
  HALL_BY_ID,
  CIRCLE_BLOCKS,
  CORPORATE_BOOTHS,
  NAV_NODES,
  getSpacePositionInBlock,
  buildGateStateMap,
} from './venue-data.js';
import { KNOWN_CIRCLES } from './circle-catalog.js';
import { findRoute } from './pathfinder.js';

function resolvePlanStop(raw) {
  const stop = { ...raw };
  if (raw.kind === 'corporate' || raw.kind === 'event') {
    const corp = CORPORATE_BOOTHS.find((b) => b.code === raw.corpCode);
    if (corp) {
      const hall = HALL_BY_ID[corp.hallId];
      stop.hallId = corp.hallId;
      stop.hallName = hall ? hall.name : corp.hallId;
      stop.floor = corp.floor || '4F';
      stop.x = corp.x;
      stop.z = corp.z;
      stop.corpBooth = corp;
      stop.navTarget = {
        x: corp.x,
        z: corp.z,
        floor: corp.floor || '4F',
        hallId: corp.hallId,
        label: `${stop.hallName} No.${corp.code} ${raw.shortTitle || corp.name}`,
        subtitle: raw.timeSlot ? `${raw.timeSlot} · 4F 企业馆` : '4F 企业摊',
      };
    }
  } else if (raw.kind === 'circle') {
    const blk =
      CIRCLE_BLOCKS.find(
        (b) =>
          b.hallId === raw.hallId &&
          b.code === raw.block &&
          raw.spaceNum >= b.minSpace &&
          raw.spaceNum <= b.maxSpace
      ) || CIRCLE_BLOCKS.find((b) => b.hallId === raw.hallId && b.code === raw.block);
    const pos = blk
      ? getSpacePositionInBlock(blk, raw.spaceNum, raw.ab === 'ab' ? '' : raw.ab || '')
      : { x: 0, z: 0 };
    const hall = HALL_BY_ID[raw.hallId];
    const known = KNOWN_CIRCLES.find(
      (c) => c.day === raw.day && c.hallId === raw.hallId && c.block === raw.block && c.spaceNum === raw.spaceNum
    );
    stop.hallName = hall ? hall.name : raw.hallId;
    stop.floor = blk ? blk.floor : '1F';
    stop.x = pos.x;
    stop.z = pos.z;
    stop.isWall = blk ? blk.kind === 'wall' : false;
    stop.blockObj = blk || null;
    stop.circle = known || null;
    stop.fullCode = `${stop.hallName} ${raw.spaceCode}`;
    stop.navTarget = {
      x: pos.x,
      z: pos.z,
      floor: stop.floor,
      hallId: raw.hallId,
      label: stop.fullCode,
      subtitle: `${raw.shortTitle} · ${raw.optional ? '备选' : `第${raw.badge}站`}`,
    };
  } else if (raw.kind === 'hub' && raw.nodeId && NAV_NODES[raw.nodeId]) {
    const nd = NAV_NODES[raw.nodeId];
    stop.hallId = nd.hallId || null;
    stop.hallName = raw.hallName || '西4F大厅';
    stop.floor = nd.floor || '4F';
    stop.x = nd.x;
    stop.z = nd.z;
    stop.navTarget = {
      x: nd.x,
      z: nd.z,
      floor: stop.floor,
      nodeId: raw.nodeId,
      label: raw.title,
      subtitle: raw.timeSlot || '',
    };
  }
  return stop;
}

const DAY1_RAW_PHASES = [
  {
    id: 'p1',
    shortLabel: '① 西全清',
    title: '第1阶段 · 西栋全清（4F企业12站 → 1F同人2摊）',
    time: '11:05 – 12:45',
    color: '#ea580c',
    floorHint: 'ALL',
    focusWing: 'west',
    alarm: '⏰ 12:25 硬止损离西3下1F（西3尾摊未完留16:00）；12:45 跨廊去南栋',
    desc: '西4(7站)→西3(5站)清光西栋企业后直接下1F秒保西2 た-28a 与西1 め-41ab（提早80分钟稳拿！）。',
  },
  {
    id: 'p2',
    shortLabel: '② 南全清',
    title: '第2阶段 · 跨廊去南 → 南栋全清（1F 1摊 → 4F 4站）',
    time: '12:45 – 13:50',
    color: '#0d9488',
    floorHint: 'ALL',
    focusWing: 'south',
    alarm: '⏰ 13:50 硬止损离南走4F连廊平层回西4（保 14:15 えなこ万无一失！）',
    desc: '12:45 唯一去程跨廊(预留20分)进南1秒买提灯いるか，随坐南栋扶梯直上4F扫南4 NTE/嘟嘟脸＋南3 防灾灯/荞麦面。',
  },
  {
    id: 'p3',
    shortLabel: '③ えなこ',
    title: '第3阶段 · 4F 平层回西4 → MIRESI えなこ摄影会',
    time: '14:15 – 14:40',
    color: '#e11d48',
    floorHint: '4F',
    focusWing: 'west',
    alarm: '📱 13:50 从南3 4F平层直回西4！必带本人证件＋3张严禁裁剪修图截屏',
    desc: '西4馆 4F No.1461 MIRESI 角色墙附近 14:15 准时集合（勿提前逗留）。',
  },
  {
    id: 'p4',
    shortLabel: '④ 东7→东1',
    title: '第4阶段 · 东区逆向一条龙（东7→东3→东2→东1）',
    time: '14:40 – 15:58',
    color: '#2563eb',
    floorHint: '1F',
    focusWing: 'east',
    alarm: '🏃 走 2F 东长廊直插东7，首冲无保底高危 T-36a/P-08b，再顺墙回扫至东1！',
    desc: '15 主摊 + 1 备选；进东7先抢无通贩保底的少前2合同志与星见雅初本，再顺扫丸杏亭/doze/STOLLEN/Omochi一路回东1。',
  },
  {
    id: 'p5',
    shortLabel: '⑤ 4F加时',
    title: '第5阶段 · 4F 企业馆黄金加时收尾',
    time: '16:00 – 17:00',
    color: '#7c3aed',
    floorHint: '4F',
    focusWing: 'west',
    alarm: '🎁 同人 16:00 闭馆后，4F 企业馆继续营业至 17:00！',
    desc: '沿东长廊回西/南 4F，同人客退场后排队锐减，补领剩余免费无料与企业物贩。',
  },
];

const DAY1_RAW_STOPS = [
  // Phase 1: 4F Corporate (16 stops · Single West4 -> West3 -> South4 -> South3 Sweep; Only 1 Outbound West->South Crossing!)
  // --- West 4 (7 stops · 11:05–11:55) ---
  {
    id: 'd1_corp_1451',
    day: 1,
    phaseId: 'p1',
    badge: '企1',
    kind: 'corporate',
    corpCode: '1451',
    code: '西4 No.1451',
    title: 'HONEY∞PARADE GAMES（新作シノネク）',
    shortTitle: 'HONEY∞PARADE',
    timeSlot: '11:05–11:13',
    price: '筷子 + 荞麦干面 + 两作各抽1次(1等迷你抱枕/2等亚克力夹)',
    note: '🆕 新作首冲（人多发整理券）！提前装好《シノビNEXUS》＋《ドルフィンウェーブ》，直领筷子＆荞麦干面＋每天免费抽 2 次大抽选！',
    tags: ['新游S', '提前装双游', '抽2次'],
  },
  {
    id: 'd1_corp_1331',
    day: 1,
    phaseId: 'p1',
    badge: '企2',
    kind: 'corporate',
    corpCode: '1331',
    code: '西4 No.1331',
    title: 'TERBIS（テルビス · 未发布新游）',
    shortTitle: 'TERBIS',
    timeSlot: '11:13–11:22',
    price: 'CD钥匙扣 + 徽章 + 贴纸包 + A2海报 + 追加摇奖机',
    note: '🆕 未发布新游好排高回报！完成 4 项免费互动（OST/关注X/YouTube/拍展位照）全拿 4 重礼＋转追加摇奖机（ガラポン）。',
    tags: ['新游S', '4重礼+摇奖'],
  },
  {
    id: 'd1_corp_1441',
    day: 1,
    phaseId: 'p1',
    badge: '企3',
    kind: 'corporate',
    corpCode: '1441',
    code: '西4 No.1441',
    title: 'スターセイヴァー（STUDIOBSIDE 初出展）',
    shortTitle: 'Star Savior',
    timeSlot: '11:22–11:25',
    price: 'Smile 购物袋（スマイルショッパー）等免费无料',
    note: '🆕 Comiket 初出展新游！到场直接免费领大购物袋，正好用来装后面所有战利品。',
    tags: ['初出展', '直领大袋'],
  },
  {
    id: 'd1_corp_1461',
    day: 1,
    phaseId: 'p1',
    badge: '企4',
    kind: 'corporate',
    corpCode: '1461',
    code: '西4 No.1461',
    title: 'MIRESI：視えない未来（踩点+无料+扭蛋）',
    shortTitle: 'MIRESI无料',
    timeSlot: '11:25–11:33',
    price: '纸袋 + 2027年历 + 展位扭蛋(A毛毯/B抱枕/C御守/D文件夹)',
    note: '🆕 未发布 CBT 新游（正南仅 20m）！你已完成关注X＋CBT，零额外门槛直接领纸袋＆2027年历＋抽扭蛋，同时认清 14:15 えなこ角色墙！',
    tags: ['新游S+', '已达标直领', '踩点'],
  },
  {
    id: 'd1_corp_1361',
    day: 1,
    phaseId: 'p1',
    badge: '企5',
    kind: 'corporate',
    corpCode: '1361',
    code: '西4 No.1361',
    title: '白银之城（ELEMENTA · 全场最豪4重礼）',
    shortTitle: '白银之城',
    timeSlot: '11:33–11:46',
    price: '刊物 + 5件欢迎套 + 亚克力色纸＆Fami通册 + 2027年历',
    note: '🆕 刚上线全场最豪 S+！提前装好游戏截好 UID 直接领亚克力色纸＆Fami通小册；发帖领5件套、解谜领2027年历！',
    tags: ['新游S+', '提前备UID', '4重豪礼'],
  },
  {
    id: 'd1_corp_1422',
    day: 1,
    phaseId: 'p1',
    badge: '企6',
    kind: 'corporate',
    corpCode: '1422',
    code: '西4 No.1422',
    title: 'アイマリン++（免费扭蛋抽QUO卡）',
    shortTitle: 'アイマリン扭蛋',
    timeSlot: '11:46–11:51',
    price: '免费扭蛋(3,000円QUO卡/T恤/挂件) + VR送渡边明夫文件夹',
    note: '往西4东口折返路过！关注官方 X 秒转免费扭蛋抽 3,000円 QUO 卡/T恤（VR Live 体验视排队时间决定）。',
    tags: ['S级扭蛋', '快周转'],
  },
  {
    id: 'd1_corp_1324',
    day: 1,
    phaseId: 'p1',
    badge: '企7',
    kind: 'corporate',
    corpCode: '1324',
    code: '西4 No.1324',
    title: 'Frontier Works（⚠️12/29限定深月香卡）',
    shortTitle: '12/29限定香卡',
    timeSlot: '11:51–11:55',
    price: '12/29限定「深月」摩擦生香禁断卡 + 试玩透明明信片套＆湿巾',
    note: '🆕 2027 Steam 未发售新作（西4出口旁）！关注X 30秒必拿 12/29 限定「深月」香卡；隔壁 1323 August 顺手直领暖宝宝＋全彩书，出门 1 分钟进西3！',
    tags: ['12/29限定', '新游'],
  },

  // --- West 3 (5 stops · 11:56–12:25 · Hard cutoff 12:25 down to West 1F!) ---
  {
    id: 'd1_corp_1242',
    day: 1,
    phaseId: 'p1',
    badge: '企8',
    kind: 'corporate',
    corpCode: '1242',
    code: '西3 No.1242',
    title: '少前：ブルーコブナント（未发布新游）',
    shortTitle: '少前蓝约',
    timeSlot: '11:56–12:04',
    price: '极光袋 + 贴纸 + 徽章 + 角色卡 + 抽奖(S鼠标垫/A键帽)',
    note: '🆕 独立未发布新作展位！关注X/发帖/射击小游戏/问卷全拿 5 重礼＋集满3章抽 S 赏鼠标垫/A 赏键帽挂件。',
    tags: ['新游S', '5重礼+抽奖'],
  },
  {
    id: 'd1_corp_1151',
    day: 1,
    phaseId: 'p1',
    badge: '企9',
    kind: 'corporate',
    corpCode: '1151',
    code: '西3 No.1151',
    title: 'GRYPHLINE（终末地围巾 · 看队弹跳）',
    shortTitle: '终末地围巾',
    timeSlot: '12:04–12:11',
    price: '《明日方舟：终末地》限定暖暖围巾（ポカポカマフラー）',
    note: '🆕 刚上线大作（距 1242 仅 26m）！带指定标签发帖领实体围巾；⚠️看队弹跳：≤15分钟秒拿，若排长龙直接放弃不恋战！',
    tags: ['实体围巾', '看队弹跳'],
  },
  {
    id: 'd1_corp_1232',
    day: 1,
    phaseId: 'p1',
    badge: '企10',
    kind: 'corporate',
    corpCode: '1232',
    code: '西3 No.1232',
    title: 'FANZA同人（入浴剂+抽奖+袜子/镜卡）',
    shortTitle: 'FANZA同人',
    timeSlot: '12:11–12:16',
    price: '辣妹香气入浴剂 + 诊断抽奖 + Logo袜子或带盒镜卡(二选一)',
    note: '直领入浴剂＋出示诊断结果抽奖＋带 #オタクに優しいFANZA同人 发帖二选一袜子/镜卡（⚠️不可截图；若临近 12:25 可留 16:00 加时）。',
    tags: ['A+实物', '不可截图'],
  },
  {
    id: 'd1_corp_1231',
    day: 1,
    phaseId: 'p1',
    badge: '企11',
    kind: 'corporate',
    corpCode: '1231',
    code: '西3 No.1231',
    title: 'メロンブックス（蜜瓜 · 口罩+抽签）',
    shortTitle: '蜜瓜无料',
    timeSlot: '12:16–12:20',
    price: '无纺布袋 + 胖次口罩(3种) + 抽签大吉口罩收纳夹',
    note: '紧邻 FANZA 仅 6m！直领无纺布袋＆胖次口罩，免费抽「开运胖次签」抽中大吉送口罩收纳夹（顺路 1222 虎穴抄红包袋）。',
    tags: ['A+直领', '免费抽签'],
  },
  {
    id: 'd1_corp_1911',
    day: 1,
    phaseId: 'p1',
    badge: '企12',
    kind: 'corporate',
    corpCode: '1911',
    code: '西3 No.1911',
    title: '072 Project（出西3顺手大抽奖）',
    shortTitle: '072抽奖',
    timeSlot: '12:20–12:25',
    price: '免费当场开奖抽 C109 非卖品鼠标垫 / 布海报',
    note: '出西3门口必经！顺手抽一次非卖品鼠标垫/布海报；出门 35m 直接坐西4F下行扶梯下 1F 买西2/西1！',
    tags: ['出门顺手', '12:25下1F'],
  },

  // --- West 1F Doujin (2 stops · 12:25–12:45 · Clear ALL of West Hall before crossing to South!) ---
  {
    id: 'd1_w2_ta28a',
    day: 1,
    phaseId: 'p1',
    badge: '1',
    kind: 'circle',
    hallId: 'west2',
    block: 'た',
    spaceNum: 28,
    ab: 'a',
    spaceCode: 'た-28a',
    code: '西2馆 た-28a',
    title: 'GUILTY HEARTS（五月雨せつな）',
    shortTitle: 'GUILTY HEARTS',
    handle: '@Circle_GH',
    timeSlot: '12:25–12:35',
    price: '品书待公布',
    buyChance: { level: 'high', short: '🟢 新刊 ~90%（极稳）', detail: '12:25 抵达，比 C108 实测 14:22 完売提前近 2 小时，几乎稳拿' },
    note: '🔥 下扶梯首冲！12:25 就秒保，比 C108 实测 14:22 完売足足提前近 2 小时，100% 稳拿！',
    tags: ['必保', '提前2h稳拿'],
  },
  {
    id: 'd1_w1_me41ab',
    day: 1,
    phaseId: 'p1',
    badge: '2',
    kind: 'circle',
    hallId: 'west1',
    block: 'め',
    spaceNum: 41,
    ab: 'ab',
    spaceCode: 'め-41ab',
    code: '西1馆 め-41ab',
    title: 'A・M・R（池上茜）',
    shortTitle: '池上茜 A・M・R',
    handle: '@akaneikegami_re',
    timeSlot: '12:35–12:45',
    price: '8点套 3,500円 / 摩根长钱包・托特包各 3,000円',
    buyChance: { level: 'high', short: '🟢 套装 ~80–85%（稳妥）', detail: '西1南壁双摊备货充足，12:35 拿 3,500円 8点套很稳（单本另有委托；先到收藏卡偏紧）' },
    note: '西1南壁双摊；仅售 3,500円 8点套（12:35 先到收藏卡超稳！）；西栋 100% 清空，12:45 紧贴南廊出发去南栋（预留20分）！',
    tags: ['壁摊', '西馆全清'],
  },

  // Phase 2: Single Outbound Crossing (12:45–13:05, 20 min) -> South 1F (1 stop) -> South Escalator Up -> South 4F (4 stops)
  {
    id: 'd1_s1_n31a',
    day: 1,
    phaseId: 'p2',
    badge: '3',
    kind: 'circle',
    hallId: 'south1',
    block: 'n',
    spaceNum: 31,
    ab: 'a',
    spaceCode: 'n-31a',
    code: '南1馆 n-31a',
    title: 'ぼんぼんどるふぃん（提灯いるか）',
    shortTitle: '提灯いるか',
    handle: '@BoneBoneDolphin',
    timeSlot: '13:05–13:10',
    price: '108P总集编 1,000円 / 既刊 500円',
    buyChance: { level: 'high', short: '🟢 总集编 ~95%（极稳）', detail: '3.2K粉南1单摊，13:05 买 108P 碧蓝航线总集编几乎必得' },
    note: '12:45 唯一去程跨廊抵达南1先 3 分钟买完碧蓝航线 108P 总集编，随即坐南栋内部扶梯直上 4F 扫南4/南3！',
    tags: ['进南首站', '碧蓝航线'],
  },
  {
    id: 'd1_corp_2531',
    day: 1,
    phaseId: 'p2',
    badge: '企13',
    kind: 'corporate',
    corpCode: '2531',
    code: '南4 No.2531',
    title: 'NTE（异环 · Neverness to Everness）',
    shortTitle: 'NTE 异环',
    timeSlot: '13:12–13:26',
    price: '购物袋 + 换装贴纸2种 + 角色透明卡 + 景品抽奖',
    note: '🆕 坐南栋扶梯上 4F 直扑南4主角异环（已放弃米哈游长队）！直领购物袋，受付登记后关注X/磁铁换装/发帖全吃满。',
    tags: ['新游S+', '4重礼+抽奖'],
  },
  {
    id: 'd1_corp_2522',
    day: 1,
    phaseId: 'p2',
    badge: '企14',
    kind: 'corporate',
    corpCode: '2522',
    code: '南4 No.2522',
    title: 'トリッカル（嘟嘟脸恶作剧 · 日服新游）',
    shortTitle: '嘟嘟脸',
    timeSlot: '13:26–13:36',
    price: '黄瓜王冠(3选1) + 纪念贴纸 + 插画暖宝宝',
    note: '🆕 日服新上线（距 NTE 仅 18m）！无料免抽选（仅物贩需抽选）：直领王冠＋发帖领贴纸＋小游戏拿插画暖宝宝。',
    tags: ['新游A+', '免抽选'],
  },
  {
    id: 'd1_corp_2344',
    day: 1,
    phaseId: 'p2',
    badge: '企15',
    kind: 'corporate',
    corpCode: '2344',
    code: '南3 No.2344',
    title: 'RHIINO by LUMICA（防灾应急灯+抽奖）',
    shortTitle: 'LUMICA应急灯',
    timeSlot: '13:36–13:44',
    price: '限定包装防灾简易应急灯 + 关注X运气挑战抽奖',
    note: '出南4进南3必经！零长队直领实用防灾应急灯（每人限1），出示官方X关注再抽 1 次。',
    tags: ['零长队', '实用大件'],
  },
  {
    id: 'd1_corp_2333',
    day: 1,
    phaseId: 'p2',
    badge: '企16',
    kind: 'corporate',
    corpCode: '2333',
    code: '南3 No.2333',
    title: 'cotton（跨年荞麦杯面）',
    shortTitle: 'cotton荞麦面',
    timeSlot: '13:44–13:50',
    price: '原创跨年荞麦杯面 + 宣传小册子',
    note: '紧邻 LUMICA！直领跨年荞麦杯面（顺路 2322 GBC 领暖宝宝）；⏰ 13:50 硬止损走 4F 连廊平层直回西4 1461 赶 14:15 えなこ！',
    tags: ['零长队', '13:50回西4'],
  },

  // Phase 3: 14:15 Enako Event
  {
    id: 'd1_event_enako',
    day: 1,
    phaseId: 'p3',
    badge: '★',
    kind: 'event',
    corpCode: '1461',
    code: '西4 No.1461',
    title: 'MIRESI えなこ 角色摄影会（案内回④）',
    shortTitle: '14:15 えなこ',
    timeSlot: '14:15 集合 (14:00–14:55)',
    price: '事前整理券（免费）',
    note: '⚠️ 14:15 准时集合！必带本人身份证明证件（护照/在留卡等）＋ 3张未裁剪/未修图离线截屏：①整理券邮件 ②CBT应募完了 ③关注@Miresi_jp；严禁录影/直播！',
    tags: ['14:15必到', '离线截屏×3'],
  },

  // Phase 4: East 7 (T-36a -> P-08b -> A-06ab -> E-35b -> F-46ab -> W-25a) -> East 3 -> East 2 -> East 1 (15 active + 1 optional)
  {
    id: 'd1_e7_T36a',
    day: 1,
    phaseId: 'p4',
    badge: '4',
    kind: 'circle',
    hallId: 'east7',
    block: 'T',
    spaceNum: 36,
    ab: 'a',
    spaceCode: 'T-36a',
    code: '东7馆 T-36a',
    title: 'ゴトー（少前2 夏安合同志）',
    shortTitle: 'ゴトー',
    handle: '@GTO_Mason2',
    timeSlot: '14:52–14:57',
    price: '价格待公布',
    buyChance: { level: 'low', short: '🟠 新刊 ~30–45%（高危·1日目专属）', detail: '已调至进东7首冲抢早10分钟！3.8万粉单摊＋3.7K赞 25人精装硬壳合同志《.408》，3日目不售且无明确通贩保底' },
    note: '🔥 进东7首冲！少前2 25人全彩精装硬壳合同志《.408》＋40P漫画（1日目专属无保底，抢早10分钟先拿）。',
    tags: ['东7首冲', '精装合同志'],
  },
  {
    id: 'd1_e7_P08b',
    day: 1,
    phaseId: 'p4',
    badge: '5',
    kind: 'circle',
    hallId: 'east7',
    block: 'P',
    spaceNum: 8,
    ab: 'b',
    spaceCode: 'P-08b',
    code: '东7馆 P-08b',
    title: '私が一番かわいい（リジネッタさん）',
    shortTitle: '星见雅初本',
    handle: '@super_mican',
    timeSlot: '14:57–15:01',
    price: '新刊 800円（附驱动盘杯垫） / 迷你色纸 10,000円',
    buyChance: { level: 'verylow', short: '🔴 新刊 ~20–30%（极危·初出本）', detail: '正东34m抢早10分钟！5.6万粉首次出绝区零星见雅R-18本，初出印量易偏保守（迷你色纸几乎必切）' },
    note: '紧接 T-36a 正东 34m！5.6万粉首次出绝区零星见雅 R-18 同人志，趁未售罄/撤收尽快捡漏。',
    tags: ['绝区零', '初出本'],
  },
  {
    id: 'd1_e7_A06ab',
    day: 1,
    phaseId: 'p4',
    badge: '6',
    kind: 'circle',
    hallId: 'east7',
    block: 'A',
    spaceNum: 6,
    ab: 'ab',
    spaceCode: 'A-06ab',
    code: '东7馆 A-06ab',
    title: '丸杏亭（マルコ）',
    shortTitle: '丸杏亭',
    handle: '@anzu0130',
    timeSlot: '15:01–15:09',
    price: '5点套 4,000円 / 绝区零22P・原创20P各 500円 / 既刊套 1,000円 / 挂画 3,000円',
    buyChance: { level: 'mid', short: '🟡 新刊 ~55%（留货100%·3日目满仓）', detail: '8.9万粉东壁大手单本备货厚，15:01 两本500円新刊过半有货，5点套约25–35%（有FANBOX留货/蜜瓜4019679/3日目ク-36b三重保底）' },
    note: '正东 41m 抵东壁！有FANBOX留货直接领套装；买齐2本500円新刊可省3日目 ク-36b，卖完3日目还有满仓！',
    tags: ['壁摊', '三重保底', 'FANBOX留货'],
  },
  {
    id: 'd1_e7_E35b',
    day: 1,
    phaseId: 'p4',
    badge: '7',
    kind: 'circle',
    hallId: 'east7',
    block: 'E',
    spaceNum: 35,
    ab: 'b',
    spaceCode: 'E-35b',
    code: '东7馆 E-35b',
    title: 'doze（蓬田よもぎ）',
    shortTitle: 'doze 绫华本',
    handle: '@yomonagi',
    timeSlot: '15:09–15:13',
    price: '新刊价格待公布（蜜瓜委托 4013486）',
    buyChance: { level: 'mid', short: '🟡 新刊 ~50%（✅蜜瓜保底100%）', detail: '向西北回撤顺路收！原神全年龄绫华日常本较慢热，15:09 现场约五五开；新刊已有蜜瓜 4013486 保底' },
    note: '往北岛向西回撤！原神 神里绫华×空《A Morning in Bloom》；新刊有蜜瓜保底，主要顺路看少量既刊。',
    tags: ['原神', '蜜瓜保底'],
  },
  {
    id: 'd1_e7_F46ab',
    day: 1,
    phaseId: 'p4',
    badge: '8',
    kind: 'circle',
    hallId: 'east7',
    block: 'F',
    spaceNum: 46,
    ab: 'ab',
    spaceCode: 'F-46ab',
    code: '东7馆 F-46ab',
    title: 'STOLLEN（miazi）',
    shortTitle: 'STOLLEN',
    handle: 'miazi',
    timeSlot: '15:13–15:16',
    price: '新刊《敗者ノ姿》20P全彩 500円 / 既刊Ⅲ・Ⅳ各 500円 / 抱枕套(流萤/遐蝶/芭芭拉&风堇)各 13,000円',
    buyChance: { level: 'mid', short: '🟡 新刊 ~40–55%（双摊·历届蜜瓜保底）', detail: '就在 E-35b 正西隔壁仅 8.5m！双摊 F-46ab 备货较厚，15:13 全彩新刊 500円 约四至五成半有货（抱枕套约 25–40%，历届作品均上架蜜瓜）' },
    note: '紧邻 E-35b 仅 8.5m 零绕路！崩铁/原神全彩 R-18 新刊《敗者ノ姿》500円＋既刊Ⅲ/Ⅳ各 500円＋三款抱枕套。',
    tags: ['双摊', '崩铁/原神', '零绕路'],
  },
  {
    id: 'd1_e7_W25a',
    day: 1,
    phaseId: 'p4',
    badge: '9',
    kind: 'circle',
    hallId: 'east7',
    block: 'W',
    spaceNum: 25,
    ab: 'a',
    spaceCode: 'W-25a',
    code: '东7馆 W-25a',
    title: 'Omochi Rabbit（rakka）',
    shortTitle: 'Omochi Rabbit',
    handle: '@rakka_1',
    timeSlot: '15:16–15:20',
    price: '单本 500円 / 3点套 1,500円 / 既刊 500円',
    buyChance: { level: 'low', short: '🟠 单本 ~35–50%（限定套 ~20%）', detail: '正贴东7西出口顺路出馆！3.5万粉 12/26 极限脱稿，单本500円有三至五成机会，1,500円鼠垫套偏危' },
    note: '就在东7西出口旁！NIKKE 26P新刊及1,500円含鼠垫挂件套装，买完出门零折返直进东3 ア-68a！',
    tags: ['NIKKE', '出门顺路'],
  },
  {
    id: 'd1_e3_a68a',
    day: 1,
    phaseId: 'p4',
    badge: '10',
    kind: 'circle',
    hallId: 'east3',
    block: 'ア',
    spaceNum: 68,
    ab: 'a',
    spaceCode: 'ア-68a',
    code: '东3馆 ア-68a',
    title: 'カラテカ（东3南壁）',
    shortTitle: 'カラテカ',
    handle: '@karteka_',
    timeSlot: '15:21–15:26',
    price: '品书待公布',
    buyChance: { level: 'mid', short: '🟡 新刊 ~45–60%（壁摊五五开）', detail: '5.5万粉东3南壁摊备货偏厚，15:21 仍有约一半机会有新刊余货（需防 15:30 起提前撤收）' },
    note: '5.5万粉东3南壁摊，从东7进东3顺墙走过查看余货。',
    tags: ['壁摊'],
  },
  {
    id: 'd1_e3_he51a',
    day: 1,
    phaseId: 'p4',
    badge: '11',
    kind: 'circle',
    hallId: 'east3',
    block: 'ヘ',
    spaceNum: 51,
    ab: 'a',
    spaceCode: 'ヘ-51a',
    code: '东3馆 ヘ-51a',
    title: '山（ワサビ）',
    shortTitle: '山 (P4直斗)',
    handle: '@unohiko',
    timeSlot: '15:26–15:31',
    price: '全彩新刊 1,000円 / 既刊 500円 / 立牌 1,000円',
    buyChance: { level: 'mid', short: '🟡 新刊 ~50–65%（立牌 <15%）', detail: '6.9K粉 P4 单摊，15:26 全彩新刊 1,000円 过半有货，但少印 10cm 亚克力立牌基本已切' },
    note: 'P4 主人公×直斗 20P 全彩本；立牌数量较少，本子较稳。',
    tags: ['P4', '全彩'],
  },
  {
    id: 'd1_e3_ho23b_opt',
    day: 1,
    phaseId: 'p4',
    badge: '备',
    kind: 'circle',
    optional: true,
    hallId: 'east3',
    block: 'ホ',
    spaceNum: 23,
    ab: 'b',
    spaceCode: 'ホ-23b',
    code: '东3馆 ホ-23b',
    title: '【备选】空フラスコ（alt）',
    shortTitle: '备选·空フラスコ',
    handle: '@altCtrDel',
    timeSlot: '顺路备选',
    price: '既刊 500円 / 总集编 1,000円 / 书签免费',
    buyChance: { level: 'none', short: '⚪ 本次无新刊（既刊/书签 ~80%）', detail: '本次无新刊，仅全年龄苏菲炼金工房既刊＋免费透明书签，15:30 后需防提前收摊' },
    note: '【备选】就在 ヘ-51a 隔壁！本次无新刊，仅苏菲炼金工房既刊＋免费透明书签，时间富余再拐。',
    tags: ['备选', '免费书签'],
  },
  {
    id: 'd1_e2_se11ab',
    day: 1,
    phaseId: 'p4',
    badge: '12',
    kind: 'circle',
    hallId: 'east2',
    block: 'セ',
    spaceNum: 11,
    ab: 'ab',
    spaceCode: 'セ-11ab',
    code: '东2馆 セ-11ab',
    title: '中本ひょうり（蔚蓝档案合同）',
    shortTitle: '中本ひょうり',
    handle: '@hyourinakamoto2',
    timeSlot: '15:33–15:37',
    price: '价格待公布',
    buyChance: { level: 'low', short: '🟠 新刊 ~35–50%（中低）', detail: '东2双摊蔚蓝档案 R-18 合同本（封面 849赞），15:33 临闭馆前半小时约四成左右概率有余货' },
    note: '蔚蓝档案 R-18 合同插画本2（12/25脱稿），进东2顺路看。',
    tags: ['蔚蓝档案', '双摊'],
  },
  {
    id: 'd1_e2_no36ab',
    day: 1,
    phaseId: 'p4',
    badge: '13',
    kind: 'circle',
    hallId: 'east2',
    block: 'ノ',
    spaceNum: 36,
    ab: 'ab',
    spaceCode: 'ノ-36ab',
    code: '东2馆 ノ-36ab',
    title: 'SUMMERLILY（ゆーりか）',
    shortTitle: 'SUMMERLILY',
    handle: '@eureka_yu_rika',
    timeSlot: '15:37–15:40',
    price: '全彩新刊 1,000円 / 卡片・贴纸各 500円 / 桌垫 3,000円',
    buyChance: { level: 'verylow', short: '🔴 新刊 <10%（纯捡漏）', detail: '11.1万粉岛双摊＋C108 加印仍全数卖光，15:37 几乎必切，仅顺路瞄一眼桌垫或余货' },
    note: '11.1万粉+C108卖光，此时大概率已切；路过顺眼捡漏新刊或桌垫余货，不强求。',
    tags: ['捡漏', '11万粉'],
  },
  {
    id: 'd1_e2_no25a',
    day: 1,
    phaseId: 'p4',
    badge: '14',
    kind: 'circle',
    hallId: 'east2',
    block: 'ノ',
    spaceNum: 25,
    ab: 'a',
    spaceCode: 'ノ-25a',
    code: '东2馆 ノ-25a',
    title: 'にれれー',
    shortTitle: 'にれれー',
    handle: '@nirere8yo',
    timeSlot: '15:40–15:42',
    price: '品书待公布',
    buyChance: { level: 'verylow', short: '🔴 新刊 <10%（纯捡漏）', detail: '11.7万粉单摊＋12/26 早极限脱稿易少印，15:40 几乎必完売或已撤收' },
    note: '同列 ノ 紧邻！11.7万粉+12/26极限脱稿，顺路瞄一眼捡漏。',
    tags: ['捡漏', '11.7万粉'],
  },
  {
    id: 'd1_e2_te60b',
    day: 1,
    phaseId: 'p4',
    badge: '15',
    kind: 'circle',
    hallId: 'east2',
    block: 'テ',
    spaceNum: 60,
    ab: 'b',
    spaceCode: 'テ-60b',
    code: '东2馆 テ-60b',
    title: '弥猫うたぁ（蔚蓝档案 爱丽丝）',
    shortTitle: '弥猫うたぁ',
    handle: '@yanekouta',
    timeSlot: '15:42–15:45',
    price: '已有蜜瓜预约保底',
    buyChance: { level: 'mid', short: '🟡 新刊 ~50–65%（✅蜜瓜保底）', detail: '6.2K粉温和热度且早开蜜瓜预约；15:42 最大风险是摊主提前打包撤收，赶时间可直跳' },
    note: '蔚蓝档案爱丽丝 R-18 新刊，已有蜜瓜预约保底，赶时间可直接跳。',
    tags: ['蔚蓝档案', '蜜瓜保底'],
  },
  {
    id: 'd1_e1_u17b',
    day: 1,
    phaseId: 'p4',
    badge: '16',
    kind: 'circle',
    hallId: 'east1',
    block: 'ウ',
    spaceNum: 17,
    ab: 'b',
    spaceCode: 'ウ-17b',
    code: '东1馆 ウ-17b',
    title: '雷肉蒸溜所（ライコウ）',
    shortTitle: '雷肉蒸溜所',
    handle: '@lightworn_lyko',
    timeSlot: '15:46–15:50',
    price: '新刊 500円 / 套装 3,000円 / 4WAY立牌 2,500円',
    buyChance: { level: 'mid', short: '🟡 单本 ~50–65%（✅蜜瓜保底·立牌<10%）', detail: '主号 3.7K粉，单本 500円 较稳且有蜜瓜保底，4WAY立牌/色纸基本必切，15:46 需防提前收摊' },
    note: '新刊已有蜜瓜预约保底；主要看 4WAY 替换立牌与套装余货。',
    tags: ['蔚蓝档案', '蜜瓜保底'],
  },
  {
    id: 'd1_e1_sa13a',
    day: 1,
    phaseId: 'p4',
    badge: '17',
    kind: 'circle',
    hallId: 'east1',
    block: 'サ',
    spaceNum: 13,
    ab: 'a',
    spaceCode: 'サ-13a',
    code: '东1馆 サ-13a',
    title: '半里バード',
    shortTitle: '半里バード',
    handle: '@henrybird99',
    timeSlot: '15:50–15:54',
    price: '已有通贩页保底',
    buyChance: { level: 'verylow', short: '🔴 新刊 <5%（✅通贩保底100%）', detail: '16.4万粉单摊＋6.2K赞，15:50 几乎肯定早切且已撤收，直接走置顶通贩页保底最省心' },
    note: '16.4万粉单摊（大概率已切，已有通贩页保底），顺脚瞄一眼即可。',
    tags: ['通贩保底', '16.4万粉'],
  },
  {
    id: 'd1_e1_a15a',
    day: 1,
    phaseId: 'p4',
    badge: '18',
    kind: 'circle',
    hallId: 'east1',
    block: 'ア',
    spaceNum: 15,
    ab: 'a',
    spaceCode: 'ア-15a',
    code: '东1馆 ア-15a',
    title: 'えだまめ座（うこ）',
    shortTitle: 'えだまめ座',
    handle: '@uko_______3',
    timeSlot: '15:54–15:58',
    price: '会场限定套装 1,000円（仅售套装）',
    buyChance: { level: 'verylow', short: '🔴 套装 ~10–20%（✅单本委托保底）', detail: '7.5万粉壁摊＋7.8K赞，15:54 距闭馆仅6分钟，套装/文件袋大概率售罄或已提前收摊，单本走书店委托保底' },
    note: '东1西壁；单本已有书店委托保底，16:00 闭馆前顺路看套装余货，最靠近回西栋出口！',
    tags: ['壁摊', '委托保底'],
  },

  // Phase 5: 16:00-17:00 4F Corporate Bonus Hour
  {
    id: 'd1_p5_1351',
    day: 1,
    phaseId: 'p5',
    badge: '加1',
    kind: 'corporate',
    corpCode: '1351',
    code: '西4 No.1351',
    title: 'LoveLive! 莲之空（拥堵缓解后配布）',
    shortTitle: '莲之空3件套',
    timeSlot: '16:00–16:20',
    price: '购物袋3件套（106期入学案内 + PR卡 + 千种みのり漫画）',
    note: '官方明确待拥堵缓解后才开始配布，14:40 拍完えなこ出门或 16:00 加时回西4时顺手领最稳！',
    tags: ['16:00加时', '3件套'],
  },
  {
    id: 'd1_p5_4f_bonus',
    day: 1,
    phaseId: 'p5',
    badge: '终',
    kind: 'hub',
    nodeId: 'west_4f_hub',
    hallName: '西4F企业大厅',
    code: '4F 西3/4・南3/4',
    title: '4F 企业馆加时补扫（营业至 17:00）',
    shortTitle: '4F加时收尾',
    timeSlot: '16:20–17:00',
    price: '补领上午跳过项 / 南4 VEXZ / 南3 JR东海',
    note: '16:00 同人闭馆后排队锐减，补扫上午西3跳过摊位及 VEXZ 超大袋、すぺしゃりて小游戏、JR东海购物袋等。',
    tags: ['16:00–17:00', '低排队'],
  },
];

export const DAY_PLANS = {
  1: {
    day: 1,
    title: '1日目（12/29 火）实战路径',
    subtitle: '午前入场 · 16新游豪礼企业摊 · 14:15 えなこ · 18同人主摊+1备选',
    updatedAt: '2026-12-27 19:30 JST',
    reminders: [
      '📲 出发前提前装好 3 款游戏：《シノビNEXUS》＋《ドルフィンウェーブ》（西4 1451 领荞麦面＋每天抽 2 次抱枕！）＆《白銀の城》并建号截好 UID（西4 1361 秒领亚克力色纸＋Fami通小册）',
      '📱 西4 No.1461 えなこ 14:15 必带：本人身份证明证件（护照/在留卡）＋ 3张严禁裁剪修图的原图截屏（①整理券④ ②CBT应募完了 ③关注@Miresi_jp）',
      '🔁 全天仅 1 趟西↔南大循环（避高峰省40分！）：西全清(4F 12站→1F 2摊) → 12:45跨南 → 南全清(1F 1摊→4F 4站) → 13:50走4F平层直回西4拍えなこ',
      '🔖 提前查 @anzu0130 的 FANBOX（anzu0130.fanbox.cc）确认 A-06ab 留货；备足同人现金 15,000–25,000円',
      '⏰ 3 个硬止损闹钟：12:25（离西3下西1F，未完留16:00）、12:45（离西1去南栋）、13:50（离南3走4F平层回西4保えなこ！）',
    ],
    phases: DAY1_RAW_PHASES,
    stops: DAY1_RAW_STOPS.map(resolvePlanStop),
  },
};

export function getDayPlan(day) {
  return DAY_PLANS[day] || null;
}

/**
 * Compute real obstacle-avoiding A* legs for a day plan (full day or single phase).
 * Optional stops are excluded from the main continuous ribbon unless explicitly requested,
 * while their numbered pin still renders cleanly on the 3D map.
 */
export function buildDayPlanRouteLegs(plan, phaseFilter = 'ALL', activeGateStates = null) {
  if (!plan || !plan.stops) return { legs: [], totalDist: 0, normalMin: 0, crowdMin: 0 };
  const phaseColorMap = new Map(plan.phases.map((p) => [p.id, p.color]));
  const aftFallbackGates = buildGateStateMap('afternoon', {});
  const freeGates = buildGateStateMap('free', {});

  const seq = plan.stops.filter((s) => {
    if (s.optional) return false;
    if (phaseFilter !== 'ALL' && s.phaseId !== phaseFilter) return false;
    return !!s.navTarget;
  });

  // For single-phase preview, prepend a logical entry anchor so even 1-stop phases (e.g. Phase 3 or 5) show an approach path!
  const chain = [];
  if (phaseFilter === 'ALL' || phaseFilter === 'p1') {
    const startNd = NAV_NODES.entrance_plaza;
    if (startNd) {
      chain.push({
        id: '__entry__',
        phaseId: 'p1',
        navTarget: { x: startNd.x, z: startNd.z, floor: startNd.floor, nodeId: 'entrance_plaza', label: '入口广场 (2F)' },
      });
    }
  } else if (phaseFilter === 'p2') {
    const p1Stops = plan.stops.filter((s) => s.phaseId === 'p1' && !s.optional);
    const prev = p1Stops.length > 0 ? p1Stops[p1Stops.length - 1] : null;
    if (prev) chain.push(prev);
  } else if (phaseFilter === 'p3') {
    const p2Stops = plan.stops.filter((s) => s.phaseId === 'p2' && !s.optional);
    const prev = p2Stops.length > 0 ? p2Stops[p2Stops.length - 1] : null;
    if (prev) chain.push(prev);
  } else if (phaseFilter === 'p4') {
    const prev = plan.stops.find((s) => s.id === 'd1_event_enako');
    if (prev) chain.push(prev);
  } else if (phaseFilter === 'p5') {
    const prev = plan.stops.find((s) => s.id === 'd1_e1_a15a');
    if (prev) chain.push(prev);
  }

  for (const s of seq) {
    chain.push(s);
  }

  const legs = [];
  let totalDist = 0;

  for (let i = 0; i < chain.length - 1; i++) {
    const fromStop = chain[i];
    const toStop = chain[i + 1];
    if (
      fromStop.navTarget.floor === toStop.navTarget.floor &&
      Math.hypot(fromStop.navTarget.x - toStop.navTarget.x, fromStop.navTarget.z - toStop.navTarget.z) < 2
    ) {
      continue;
    }
    let route = findRoute(fromStop.navTarget, toStop.navTarget, activeGateStates || aftFallbackGates);
    if (!route || route.unreachable) {
      route = findRoute(fromStop.navTarget, toStop.navTarget, aftFallbackGates);
    }
    if (!route || route.unreachable) {
      route = findRoute(fromStop.navTarget, toStop.navTarget, freeGates);
    }
    if (route && !route.unreachable && route.points && route.points.length >= 2) {
      totalDist += route.totalDist || 0;
      legs.push({
        from: fromStop,
        to: toStop,
        phaseId: toStop.phaseId,
        color: phaseColorMap.get(toStop.phaseId) || '#2563eb',
        points: route.points,
        dist: route.totalDist || 0,
      });
    }
  }

  const normalMin = Math.max(1, Math.round(totalDist / 72));
  const crowdMin = Math.max(2, Math.round(totalDist / 38));
  return { legs, totalDist: Math.round(totalDist), normalMin, crowdMin };
}
