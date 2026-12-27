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
    shortLabel: '① 4F企业',
    title: '第1阶段 · 4F 企业馆主战场',
    time: '11:05 – 13:25',
    color: '#ea580c',
    floorHint: '4F',
    focusWing: 'west',
    alarm: '⏰ 13:25 硬止损下楼（未完无料留至 16:00–17:00）',
    desc: '排西・南地区午前手环队列 → 上西3/4・南3/4 企业馆；先扫热门物贩与限时无料。',
  },
  {
    id: 'p2',
    shortLabel: '② 西南1F',
    title: '第2阶段 · 西2 → 西1 → 南1（3 摊）',
    time: '13:25 – 14:05',
    color: '#0d9488',
    floorHint: '1F',
    focusWing: 'west',
    alarm: '⏰ 14:05 准时上行回西4馆 4F',
    desc: '从西4F扶梯直下 1F 西中庭，优先抢 C108 14:22 完売的西2 た-28a。',
  },
  {
    id: 'p3',
    shortLabel: '③ えなこ',
    title: '第3阶段 · 4F 西4 MIRESI えなこ摄影会',
    time: '14:15 – 14:40',
    color: '#e11d48',
    floorHint: '4F',
    focusWing: 'west',
    alarm: '📱 出示3张离线截屏（整理券④ + CBT应募 + 关注@Miresi_jp）',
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
    alarm: '🏃 走 2F 东长廊直插最远东7，再一路回扫至东1无缝回西栋！',
    desc: '14 主摊 + 1 备选；先保东7丸杏亭与少前2合同志，闭馆前顺势回到最靠近车站的东1。',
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
  // Phase 1: 4F Corporate
  {
    id: 'd1_corp_favorite',
    day: 1,
    phaseId: 'p1',
    badge: '企1',
    kind: 'corporate',
    corpCode: '1233',
    code: '西3 No.1233',
    title: 'FAVORITE & ωstar（4F企业）',
    shortTitle: 'FAVORITE',
    timeSlot: '11:05–13:25',
    price: '画集 2,000円 / 满20,000円赠复制色纸+30日抽选券',
    note: '⚠️ 仅限现金！29日分日配额；满额特典先到先得（若队太长也可留2日目）。',
    tags: ['4F企业', '仅现金', '满额特典'],
  },
  {
    id: 'd1_corp_miresi_scout',
    day: 1,
    phaseId: 'p1',
    badge: '企2',
    kind: 'corporate',
    corpCode: '1461',
    code: '西4 No.1461',
    title: 'MIRESI：視えない未来（踩点+无料）',
    shortTitle: 'MIRESI踩点',
    timeSlot: '11:05–13:25',
    price: '纸袋 + 2027年历（关注X+应募CBT直接领）+ 扭蛋',
    note: '路过确认「キャラクターウォールエリア」位置，并顺手用你已完成的关注X+CBT免费领纸袋和2027年历！',
    tags: ['4F企业', '踩点', '无料'],
  },

  // Phase 2: West 2 -> West 1 -> South 1 (3 booths)
  {
    id: 'd1_w2_ta28a',
    day: 1,
    phaseId: 'p2',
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
    timeSlot: '13:25–13:38',
    price: '品书待公布',
    note: '🔥 下楼首冲！C108 实测 14:22 完売，务必趁 13:30 前先拿下。',
    tags: ['必保', 'C108 14:22切'],
  },
  {
    id: 'd1_w1_me41ab',
    day: 1,
    phaseId: 'p2',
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
    timeSlot: '13:38–13:52',
    price: '8点套 3,500円 / 摩根长钱包・托特包各 3,000円',
    note: '西1南壁双摊；会场不单卖新刊（仅卖 3,500円 8点套）；每单先到赠收藏卡。',
    tags: ['壁摊', '会场限定套'],
  },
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
    timeSlot: '13:52–14:05',
    price: '108P总集编 1,000円 / 既刊 500円',
    note: '过西1/南1连廊；碧蓝航线驱逐舰 108P 总集编附双面特典卡，排队轻松。',
    tags: ['碧蓝航线', '稳妥'],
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

  // Phase 4: East 7 -> East 3 -> East 2 -> East 1 (14 active + 1 optional)
  {
    id: 'd1_e7_A06ab',
    day: 1,
    phaseId: 'p4',
    badge: '4',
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
    timeSlot: '14:52–15:02',
    price: '5点套 4,000円 / 绝区零22P・原创20P各 500円 / 既刊套 1,000円 / 挂画 3,000円',
    note: '进东7首站！有FANBOX留货直接领套装；若买齐2本500円新刊可直接省掉3日目 东1 ク-36b；卖完3日目还有满仓！',
    tags: ['壁摊', '双日同步书', 'FANBOX留货'],
  },
  {
    id: 'd1_e7_T36a',
    day: 1,
    phaseId: 'p4',
    badge: '5',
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
    timeSlot: '15:02–15:07',
    price: '价格待公布',
    note: '🔥 东7必保！少前2 25人全彩精装硬壳合同志《.408》＋40P漫画（1日目专属题材，3日目 G-47a 不同）。',
    tags: ['东7必保', '精装合同志'],
  },
  {
    id: 'd1_e7_P08b',
    day: 1,
    phaseId: 'p4',
    badge: '6',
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
    timeSlot: '15:07–15:11',
    price: '新刊 800円（附驱动盘杯垫） / 迷你色纸 10,000円',
    note: '5.6万粉首次出绝区零星见雅 R-18 同人志，趁未撤收尽快捡漏。',
    tags: ['绝区零', '初出本'],
  },
  {
    id: 'd1_e7_W25a',
    day: 1,
    phaseId: 'p4',
    badge: '7',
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
    timeSlot: '15:11–15:15',
    price: '单本 500円 / 3点套 1,500円 / 既刊 500円',
    note: 'NIKKE 26P新刊；1,500円套装含不单售迷你欧派鼠标垫挂件。',
    tags: ['NIKKE', '限定套装'],
  },
  {
    id: 'd1_e7_E35b',
    day: 1,
    phaseId: 'p4',
    badge: '8',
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
    timeSlot: '15:15–15:20',
    price: '新刊价格待公布（蜜瓜委托 4013486）',
    note: '原神 神里绫华×空《A Morning in Bloom》；新刊有蜜瓜保底，主要顺路看少量既刊。',
    tags: ['原神', '蜜瓜保底'],
  },
  {
    id: 'd1_e3_a68a',
    day: 1,
    phaseId: 'p4',
    badge: '9',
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
    timeSlot: '15:20–15:26',
    price: '品书待公布',
    note: '5.5万粉东3南壁摊，从东7进东3顺墙走过查看余货。',
    tags: ['壁摊'],
  },
  {
    id: 'd1_e3_he51a',
    day: 1,
    phaseId: 'p4',
    badge: '10',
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
    note: '【备选】就在 ヘ-51a 隔壁！本次无新刊，仅苏菲炼金工房既刊＋免费透明书签，时间富余再拐。',
    tags: ['备选', '免费书签'],
  },
  {
    id: 'd1_e2_se11ab',
    day: 1,
    phaseId: 'p4',
    badge: '11',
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
    note: '蔚蓝档案 R-18 合同插画本2（12/25脱稿），进东2顺路看。',
    tags: ['蔚蓝档案', '双摊'],
  },
  {
    id: 'd1_e2_no36ab',
    day: 1,
    phaseId: 'p4',
    badge: '12',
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
    note: '11.1万粉+C108卖光，此时大概率已切；路过顺眼捡漏新刊或桌垫余货，不强求。',
    tags: ['捡漏', '11万粉'],
  },
  {
    id: 'd1_e2_no25a',
    day: 1,
    phaseId: 'p4',
    badge: '13',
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
    note: '同列 ノ 紧邻！11.7万粉+12/26极限脱稿，顺路瞄一眼捡漏。',
    tags: ['捡漏', '11.7万粉'],
  },
  {
    id: 'd1_e2_te60b',
    day: 1,
    phaseId: 'p4',
    badge: '14',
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
    note: '蔚蓝档案爱丽丝 R-18 新刊，已有蜜瓜预约保底，赶时间可直接跳。',
    tags: ['蔚蓝档案', '蜜瓜保底'],
  },
  {
    id: 'd1_e1_u17b',
    day: 1,
    phaseId: 'p4',
    badge: '15',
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
    note: '新刊已有蜜瓜预约保底；主要看 4WAY 替换立牌与套装余货。',
    tags: ['蔚蓝档案', '蜜瓜保底'],
  },
  {
    id: 'd1_e1_sa13a',
    day: 1,
    phaseId: 'p4',
    badge: '16',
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
    note: '16.4万粉单摊（大概率已切，已有通贩页保底），顺脚瞄一眼即可。',
    tags: ['通贩保底', '16.4万粉'],
  },
  {
    id: 'd1_e1_a15a',
    day: 1,
    phaseId: 'p4',
    badge: '17',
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
    note: '东1西壁；单本已有书店委托保底，16:00 闭馆前顺路看套装余货，最靠近回西栋出口！',
    tags: ['壁摊', '委托保底'],
  },

  // Phase 5: 16:00-17:00 4F Corporate Bonus Hour
  {
    id: 'd1_p5_4f_bonus',
    day: 1,
    phaseId: 'p5',
    badge: '终',
    kind: 'hub',
    nodeId: 'west_4f_hub',
    hallName: '西4F企业大厅',
    code: '4F 西3/4・南3/4',
    title: '4F 企业馆加时收尾（营业至 17:00）',
    shortTitle: '4F加时收尾',
    timeSlot: '16:00–17:00',
    price: '免费无料 / 企业物贩',
    note: '16:00 同人闭馆后沿东长廊回西/南 4F，排队锐减，补扫上午未拿完的免费无料与拍照打卡。',
    tags: ['16:00–17:00', '低排队'],
  },
];

export const DAY_PLANS = {
  1: {
    day: 1,
    title: '1日目（12/29 火）实战路径',
    subtitle: '午前入场 · 4F企业优先 · 14:15 えなこ · 17主摊+1备选',
    updatedAt: '2026-12-27 06:14 JST',
    reminders: [
      '📱 西4 No.1461 えなこ 14:15 必带：本人身份证明证件（护照/在留卡）＋ 3张严禁裁剪修图的原图截屏（①整理券④ ②CBT应募完了 ③关注@Miresi_jp）',
      '🔖 提前查 @anzu0130 的 FANBOX（anzu0130.fanbox.cc）确认 A-06ab 是否还能「取り置き（留货预约）」',
      '💴 备足现金：同人区 15,000–25,000円（多备千円钞/500円硬币）；西3 FAVORITE 仅限现金',
      '⏰ 手机闹钟：13:25（离4F下楼收西/南1F）、14:05（回西4馆4F拍えなこ）',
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
    const prev = plan.stops.find((s) => s.id === 'd1_corp_miresi_scout');
    if (prev) chain.push(prev);
  } else if (phaseFilter === 'p3') {
    const prev = plan.stops.find((s) => s.id === 'd1_s1_n31a');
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
