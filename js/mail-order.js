/**
 * Comic Market 109 · Mail-order (通贩) information for the circles of day 2 and day 3.
 * Read from the public shop pages (Melonbooks, Toranoana, BOOTH, DLsite); MAIL_ORDER_META.checkedAt says when, per day.
 * DLsite and FANZA offers were not read again in the last day-3 check.
 * Day 1 was not checked, so day-1 circles have no entry and show no mark.
 *
 * MAIL_ORDERS key: `${day}|${spaceCode}`
 *   items: [title, ...offers]   offer: [shop, id or URL, price in yen, state]
 *     shop : M = Melonbooks, Me = Melonbooks digital edition, T = Toranoana, B = BOOTH, D = DLsite (digital), W = other page
 *     state: s = can be ordered now, p = pre-order, x = sold out, or a text for digital editions that are only announced
 *   note  : anything the buyer should know
 *   unlisted: true = details are left out on purpose; the card only says so
 *   An entry without items means: looked for, no mail order of the new book found.
 */
export const MAIL_ORDER_META = { checkedAt: { 2: '12/30 10:48', 3: '12/30 23:00' }, days: [2, 3] };
/** Entries that were left as they were in the last check of their day. */
const OLDER_CHECK = { '3|E-07a': '12/30 10:48', '3|ト-38a': '12/30 10:48' };

const SHOPS = {
  M: { name: '蜜瓜', url: (id) => `https://www.melonbooks.co.jp/detail/detail.php?product_id=${id}` },
  Me: { name: '蜜瓜电子版', url: (id) => `https://www.melonbooks.co.jp/detail/detail.php?product_id=${id}` },
  T: { name: '虎穴', url: (id) => `https://ec.toranoana.jp/tora_r/ec/item/${id}/` },
  B: { name: 'BOOTH', url: (id) => `https://booth.pm/ja/items/${id}` },
  D: { name: 'DLsite 电子版', url: (path) => `https://www.dlsite.com/maniax/${path}.html` },
  W: { name: '电子版', url: (url) => url },
};
const STATES = { s: '可下单', p: '预约中', x: '已售罄' };

const MAIL_ORDERS = {
  // ==================== DAY 2 (12/30) ====================
  '2|い-50b': { note: '往期新刊会后常上 BOOTH，这次的还没上架。' },
  '2|い-32b': { items: [['フブさんぽ', ['M', 4038318, 880, 'p']]] },
  '2|ち-14a': { items: [['うつろノート3', ['M', 4008621, 660, 's']], ['杯垫', ['M', 4008858, 880, 'p']]] },
  '2|あ-28b': { items: [['ふわとろ', ['M', 4034758, 785, 'p']], ['新刊＋既刊套装', ['M', 4004581, 2356, 'p']]] },
  '2|r-29a': {
    items: [['ブレインハック・code:NUI', ['M', 4032020, 799, 'p']], ['新刊＋既刊套装', ['M', 4042443, 2399, 'p']]],
    note: 'BOOTH 只看到旧刊；FANZA / DLsite 的电子版没能确认。',
  },
  '2|A-33ab': {
    note: '12/29 官宣：2日目 A-33ab 与 3日目 W-48ab 颁布物完全一致（含新刊《しなの本》），暂无蜜瓜链接，2日目买完3日目可直接跳过。',
  },
  '2|A-35ab': {
    note: '官方 BOOTH（totometori.booth.pm）暂未上架 C109 新品；往届实体包与周边会后常规上架官方 BOOTH。',
  },
  '2|T-25a': { items: [['正月周边套', ['B', 9534749, 550, 'x']]], note: 'BOOTH 版一月中旬发货，目前已售罄。' },
  '2|フ-02a': {
    items: [['新刊', ['M', 4001277, null, 'x']]],
    note: '作者在 X 说过通贩信息写在帖子的回复里，可点“原帖”查看有没有别的渠道。',
  },
  '2|ア-58b': { items: [['全彩画集', ['M', 4035084, 1571, 'p']]], note: '会场限定明信片 2 张不随通贩。' },
  '2|チ-11b': {
    items: [['わたしたちのルリジューズ', ['M', 4039774, 785, 'p']]],
    note: '蜜瓜的书名与路线里写的书名不同，是否同一本请以会场品书为准。',
  },
  '2|カ-14b': {
    items: [
      ['リコリスのえっちなほん13', ['M', 4042081, 700, 'p']],
      ['さあ、性愛へ誘いましょう3', ['M', 4044710, 700, 'p']],
      ['MAKEINE PALLET', ['M', 3968518, 595, 's']],
    ],
    note: '该社团 2、3 日目都参展，每本在哪天卖没有查到。',
  },

  // ==================== DAY 3 (12/31) · ROUTE & ALTERNATES ====================
  '3|E-07a': {
    items: [
      [
        '橘家催眠NTR母娘丼',
        ['M', 4019806, null, 'p'],
        ['T', '040031357012', null, 'p'],
        ['W', 'https://www.dmm.co.jp/dc/doujin/-/list/=/article=maker/id=70895/', null, '12/29 起 FANZA 电子配信'],
      ],
      ['催眠おじさん初星学園へ行く2', ['M', '', 770, 'p']],
    ],
    note: '另有 Bookmate 68192；与 1日目 あ-59b 同书目，既刊佐佐木家1&3已于1日目完売。',
  },
  '3|E-09b': { items: [['HYPER ERO', ['M', 4013490, 942, 'p']]] },
  '3|E-12b': { items: [['Hypnostasy vol.3', ['M', 4008583, 770, 'p']]] },
  '3|G-24a': {
    items: [['パートナーより危険な関係', ['M', 3952633, 1320, 's']]],
    note: '作者同时标注当日颁布＋DLsite 电子版。',
  },
  '3|G-47a': {
    items: [['ファスナー越しの不確定性', ['M', 4020841, 785, 'x']]],
    note: '蜜瓜预约分已切（仅会场余货转送）；精装合同志《.408》无通贩；与 1日目 T-36a 同书目。',
  },
  '3|J-18b': { note: '实体暂未见通贩；作者 12/29 官宣 DLsite / FANZA 电子版预定 1 月中旬配信。' },
  '3|J-01ab': { note: '新刊没找到；蜜瓜只有旧刊签名本（¥1,210–2,050，预约中）。' },
  '3|J-22b': { note: '新刊没找到；蜜瓜只有商业单行本（¥1,540，预约中）。' },
  '3|K-26a': { items: [['新刊', ['M', 3961230, 770, 'x']]] },
  '3|M-29ab': {
    items: [
      [
        'M.P.vol.30 双果な仙人は若い雄に嫁堕ちする',
        ['M', 4019754, 785, 'p'],
        ['W', 'https://www.dmm.co.jp/dc/doujin/-/detail/=/cid=d_875274/', null, 's'],
        ['D', 'announce/=/product_id/RJ01804850', null, '电子版预告中'],
      ],
    ],
    note: '会场 ¥500 附限量コピー本（不随通贩）。',
  },
  '3|M-30b': { items: [['S.S.S.DUO', ['M', 3974558, 1100, 's']]] },
  '3|W-48ab': {
    note: '12/29 官宣：3日目 W-48ab 与 2日目 A-33ab 颁布物完全一致（含《しなの本》），2日目买完此处可直接跳过。',
  },
  '3|A-32b': {
    note: '暂未查到 C109 具体新刊通贩链接；该社团常规有蜜瓜 / 虎穴 / DLsite / FANZA 全渠道。',
  },
  '3|A-39ab': {
    items: [
      ['タマモさんは人肌恋しい', ['M', 3984210, 785, 's']],
      ['SHIORIHAZARD2', ['M', 4017768, 785, 'p']],
      ['戌亥とこのほんとのとこ', ['M', 4035871, 785, 'p']],
    ],
  },
  '3|A-47b': {
    items: [
      ['新刊 3 册套装', ['M', 3983547, 5500, 'p']],
      ['総集編', ['M', 3992084, 3850, 'p'], ['T', '040031354093', 3850, 'p']],
    ],
    note: '蜜瓜另有单册（¥715）。',
  },
  '3|A-06': { items: [['うさぎちゃん最速NTRチャレンジ', ['M', 4037290, 1210, 's'], ['T', '040031359397', 1210, 'p']]] },
  '3|T-41b': {
    items: [
      [
        'とらぶる★ティーチャーズ vol.7',
        ['M', 4011433, 770, 's'],
        ['T', '040031355414', 770, 'p'],
        ['W', 'http://toramachine.blog.2nt.com/', null, '1/7 起 FANZA・DLsite'],
      ],
    ],
    note: '作者说 Bookmate 也有委托。',
  },
  '3|S-28a': {
    items: [
      ['リコリスのえっちなほん13', ['M', 4042081, 700, 'p']],
      ['さあ、性愛へ誘いましょう3', ['M', 4044710, 700, 'p']],
    ],
    note: '该社团 2、3 日目都参展，每本在哪天卖没有查到。',
  },
  '3|ナ-28b': { items: [['お嬢様学園を退学したかった中卒ニート♂', ['M', 4020792, 1100, 's']]] },
  '3|ト-38a': {
    items: [['新刊单册', ['M', 3987827, 1100, 's'], ['W', 'https://unpoco.jp/s/c109', null, '12/31 电子配信预定']]],
    note: '会场的 3 册套装没有找到通贩；官网官宣 12/31 电子版配信。',
  },
  '3|ト-13a': {
    items: [['蜜瓜上架的新刊', ['M', 4001273, 785, 's']]],
    note: '蜜瓜的书名与路线里写的书名不同，是否同一本请以会场品书为准。',
  },
  '3|セ-32b': { items: [['人生をやり直せると思ったら… 中編', ['T', '040031359675', 770, 'p']]], note: '虎穴标的发售日是 2027/1/12。' },
  '3|ス-12ab': {
    note: '新刊《出華女学院 2時間目準備号》(B5/24P ¥500) 暂未查到实体通贩；作者往期作品主要在 DLsite / FANZA 发售。',
  },
  '3|ス-28ab': {
    items: [['○○しないと出られない部屋 難易度Lv999', ['M', 4044718, 1100, 'p']]],
    note: 'FANZA 同人电子版预告已公开。',
  },
  '3|ア-47ab': {
    note: '❌ 新刊漫画《プリキュア新刊セット（全彩 ¥1,000）》品书明示「コミケ限定・通販＆委託は無し」（仅插画集《Karorful Winter Mix C109》在蜜瓜 4039629/4039630 委托中；抱枕套/Switch2盒亦无通贩）。',
  },
  '3|ア-45a': { items: [['どスケベ蹲踞淑女', ['M', 4038223, 785, 'p']]] },
  '3|ヌ-15b': { items: [['恋愛感情皆無セフレ系幼馴染まとめ本1', ['M', 4001286, 1485, 'p']]] },
  '3|ヌ-07b': {
    items: [
      ['新刊・通常版', ['M', 3975447, 1571, 'x']],
      ['新刊・签名本', ['M', 4000584, 2121, 'p']],
    ],
    note: '通常版已售罄，通贩只剩签名本。',
  },
  '3|ス-32b': { items: [['新刊', ['M', 4039591, 990, 'p'], ['T', '040031359700', 990, 'p']]] },
  '3|シ-59a': {
    items: [
      [
        '絡新婦の花園 総集編',
        ['M', 3998612, 2860, 's'],
        ['T', '040031354649', 2860, 'p'],
        ['W', 'https://www.dmm.co.jp/dc/doujin/-/detail/=/cid=d_828798/', null, 's'],
      ],
      ['食べちゃいますね、旦那様', ['M', 3998611, 880, 's'], ['T', '040031354651', 880, 'p']],
      ['残り香', ['M', 3998610, 880, 's'], ['T', '040031354652', 880, 'p']],
    ],
  },
  '3|サ-15ab': { items: [['落ち葉日記 苗合宿編2', ['M', 4043876, 785, 'p']]] },
  '3|ク-01ab': {
    items: [
      ['従順幼なじみの泣かせ方', ['M', 3985215, 750, 'p']],
      ['Sugoku sugoi kamisama', ['M', 3948661, 750, 's']],
    ],
    note: 'BOOTH 的周边套装（¥2,000）目前已售罄。',
  },
  '3|キ-36b': { note: '全网未查到实体通贩或电子版（蜜瓜/虎穴/BOOTH/DLsite/FANZA 均无），大概率会场直颁为主。' },
  '3|キ-31b': { items: [['新刊', ['M', 4037069, 863, 'p']]] },
  '3|キ-15ab': {
    items: [
      ['総集編Ⅰ・通常版', ['M', 3929869, 2530, 'x']],
      ['総集編Ⅰ・签名本', ['M', 4001220, 3630, 'p']],
    ],
    note: '通常版已售罄，通贩只剩签名本；48P 准备号没有找到通贩。',
  },
  '3|エ-59ab': { items: [['今日から雌猫を飼うことになりました件2', ['M', 4010733, 1210, 'p']]] },
  '3|ア-19': {
    items: [
      ['放課後、部室の言いなりタイム', ['M', 4037283, 880, 'p']],
      ['両片想いギャル… 2', ['M', 3990159, 864, 's']],
      ['ニャンコロジ14', ['M', 3990158, 1005, 's']],
    ],
  },
  '3|ク-50ab': { items: [['新刊 2 册套装', ['M', 4013570, 2420, 'x']]] },
  '3|ク-36b': { items: [['ERoscaelifer Stories 秘話', ['M', 4019680, 863, 'p']]], note: '5 点套装已售罄，只剩单本。' },
  '3|キ-41a': {
    items: [['新刊', ['M', 3990165, 785, 's'], ['D', 'announce/=/product_id/RJ01800047', null, '已预告，发售日未定']]],
  },
  '3|カ-12b': { note: '实体暂未见蜜瓜预约；12/28 起 FANZA / DLsite 电子版已配信（Pixiv 153196343）。' },
  '3|カ-07b': {
    items: [
      ['敗北の退魔巫女 巻之三', ['M', 3989064, 770, 'p']],
      ['激オナ!5', ['M', 3972468, 770, 's']],
    ],
  },
  '3|ウ-05a': {
    items: [
      ['都合のいい凹墨染さん', ['M', 4016141, 990, 's'], ['D', 'announce/=/product_id/RJ01810639', null, '预定 2027 年 1 月下旬']],
    ],
  },
  '3|ウ-51ab': { items: [['ラブじゃなければハメ放題2', ['M', 4034722, 1571, 's']]] },
  '3|サ-28b': { items: [['倫理code解除設定', ['T', '040031356957', 660, 'p']]], note: '虎穴标的发售日是 2027/1/12。' },
  '3|お-06ab': { items: [['新刊', ['M', 4020597, 785, 'p']]], note: '附英文网页版阅览权。' },
  '3|い-19a': {
    items: [
      ['推しGIRLS!', ['M', 3992046, 880, 's']],
      ['和泉妃愛 新刊', ['M', 4037189, 770, 'p']],
    ],
  },
  '3|た-13ab': {
    items: [['新刊《…本5》', ['M', 4042023, 880, 'p'], ['D', 'work/=/product_id/RJ01814200', 660, 's']]],
    note: '纸质版一月上旬发货；电子版 12/29 已开卖。',
  },
  '3|あ-22b': {
    items: [
      ['莉々子ちゃんは二人で遊びたい', ['M', 4013904, 785, 'p']],
      ['莉々子ちゃんの一人遊び', ['M', 4013894, 785, 's']],
    ],
  },
  '3|め-66ab': { items: [['田舎の幼なじみになじみたい', ['M', 3975377, 1100, 's']]] },
  '3|め-68ab': { items: [['秋の風', ['M', 4019878, 1540, 's']]] },
  '3|ぬ-22ab': {
    items: [
      ['Guns x Girls 6', ['M', 4019707, 850, 's']],
      ['MFJK vol.3', ['M', 4019693, 850, 's']],
    ],
    note: '立牌 4 种已全部售罄。',
  },

  // ==================== DAY 3 (12/31) · OTHER EAST-7 CIRCLES ====================
  '3|A-02ab': { items: [['FAV! BunnyGirls.', ['M', 4032148, 1590, 'p']]] },
  '3|A-04ab': { items: [['ビアトリスの姫館 総集編', ['M', 4015375, 3000, 's'], ['T', '040031356213', 3000, 'p']]] },
  '3|A-14b': { items: [['漫画新刊', ['M', 4020768, 880, 'p']]], note: '插画新刊没有找到通贩，想要只能现场买。' },
  '3|A-16ab': { note: '作者说展会后会委托蜜瓜，目前还没上架。' },
  '3|A-24a': { items: [['FAVO! WORKS 16', ['M', 4037501, 660, 'p']]], note: '这本标的是 1 日目新刊。' },
  '3|A-24b': {
    items: [
      ['ゼンゼロわはー4', ['M', 4041998, 700, 'p']],
      ['新刊套装', ['M', 4041996, 2750, 'p']],
    ],
    note: '一月上旬发货。',
  },
  '3|A-25ab': { items: [['カーニバル45', ['M', 4024117, 880, 'p']]], note: '蜜瓜另有特典版（¥1,210）。' },
  '3|A-27ab': { items: [['噂の夜当番アーカイブ', ['M', 4039027, 770, 'p']]] },
  '3|A-47a': { items: [['サユリフレ', ['M', 3985881, 770, 'p']]] },
  '3|B-05ab': {
    items: [
      ['全年龄新刊套装', ['M', 3961400, 5500, 's']],
      ['R18 新刊套装', ['M', 3961399, 6600, 's']],
      ['VTuber 新刊套装', ['M', 4005025, 4400, 'p']],
    ],
  },
  '3|C-14a': {
    items: [['楽鬼', ['M', 4019852, 1100, 'x']]],
    note: '1 日目新刊《ONIBON4》在蜜瓜还能预约（¥1,100）。',
  },
  '3|D-40a': { items: [['艦嬢画報2026冬', ['M', 3958430, 660, 'p']]] },
  '3|D-46b': {
    items: [
      ['にゃんこ涼月発情注意報!?', ['M', 4008642, 785, 's']],
      ['とある恋人達の双成遊戯', ['M', 4025215, 785, 's']],
    ],
  },
  '3|E-18a': { items: [['今は只、酸欠になるまで…', ['M', 4034886, 1298, 'p']]] },
  '3|E-45a': { items: [['ラジエルにかけられた淫紋を解呪せよ', ['M', 4017888, 770, 'p']]] },
  '3|F-37a': { items: [['デンジャラスぽんぽこ!', ['M', 4013874, 785, 's']]] },
  '3|G-21b': { items: [['シグまん', ['M', 4024122, 628, 'p']]] },
  '3|G-23b': { items: [['HOLLOFiles File:03', ['M', 4010326, 1500, 'p']]] },
  '3|G-32a': { items: [['緋英といちゃつく本', ['M', 4034721, 660, 's']]] },
  '3|H-24ab': {
    items: [
      ['先生!私のどこがダメだったんですか!?', ['M', 3971226, 1430, 's']],
      ['依存、ときどき曇り', ['M', 3971228, 785, 's']],
    ],
    note: '套装和特典版已售罄；另有签名本（¥1,980 / ¥1,335，预约中）。',
  },
  '3|H-25ab': {
    items: [
      ['そんな顔も好き', ['M', 4025187, 660, 'p']],
      ['ケイはホラーゲームなんて怖くありません!', ['M', 3973852, 660, 's']],
    ],
  },
  '3|I-47ab': {
    items: [
      ['Little Secret Illustrations Vol.1', ['M', 3971093, 1430, 'p']],
      ['ほしのいろメモリーVol.6', ['M', 3971092, 1430, 's']],
      ['DAY3 新刊套装', ['M', 3971094, 4180, 'x']],
    ],
  },
  '3|K-01b': { items: [['ラズベリー', ['M', 4000613, 966, 'p'], ['T', '040031354481', 967, 'p']]] },
  '3|L-19a': { items: [['えっちな同人音声作品好きな後輩', ['M', 3998674, 660, 'x']]] },
  '3|Q-03b': {
    items: [
      ['緋袴 Vol.31', ['M', 4008652, 770, 's'], ['Me', 4039976, 770, 's']],
      ['ShinyWhite', ['M', 3970990, 770, 's']],
      ['Mystery&Secret', ['M', 3970989, 770, 's']],
    ],
  },
  '3|S-24ab': {
    items: [
      ['たんプリらくがき本', ['M', 4042028, 550, 'p']],
      ['Bozaro Rakugaki Works 2022-2025', ['M', 3992703, 1650, 's']],
    ],
  },
  '3|S-31b': { items: [['【小説】ロマンシングウマ3', ['M', 4010384, 1045, 'p']]] },
  '3|T-22b': { items: [['C2lemon@Delivery4', ['M', 4020651, 787, 'p'], ['T', '040031358216', 787, 'p']]] },
  '3|U-19a': { items: [['TWISTED SCRIBBLING… 2026 Winter', ['M', 4035079, 1430, 'p']]] },
  '3|U-19b': { note: '作者说明只在会场颁布。' },
  '3|V-06b': { note: '新刊没找到；BOOTH 有色纸（¥6,600）。' },
  '3|W-16b': { items: [['动画合同年历', ['B', 9050568, null, 'x']]] },
  '3|W-30a': { items: [['INCOMPLETENESS 8', ['T', '040031359501', 1572, 'p']]], note: '虎穴标的发售日是 2027/1/2。' },
  '3|W-37b': {
    items: [['新刊', ['M', 4010739, 770, 'p']], ['いろごと', ['M', 4005968, 1100, 's']]],
    note: '《いろごと》标的发行日是 12/30。',
  },
  '3|M-06b': { note: '作者的 X 名字写着“C109欠席”，可能不参展。' },

  '3|S-22b': { unlisted: true },
  '3|A-15ab': { unlisted: true },
  '3|A-36ab': { unlisted: true },
  '3|A-37b': { unlisted: true },
  '3|A-45ab': { unlisted: true },
  '3|K-13a': { unlisted: true },
};

/**
 * Mail-order information of one KNOWN_CIRCLES entry, or null when its day was not checked.
 * status: 'yes' (at least one new item can be ordered) | 'sold' (all sold out) | 'none' (nothing found) | 'unlisted'
 */
export function getMailOrder(circle) {
  if (!circle || !MAIL_ORDER_META.days.includes(circle.day)) return null;
  const key = `${circle.day}|${circle.spaceCode}`;
  const raw = MAIL_ORDERS[key] || {};
  const items = (raw.items || []).map(([title, ...offers]) => ({
    title,
    offers: offers.map(([shop, id, price, state]) => ({
      shop: SHOPS[shop].name,
      url: id ? SHOPS[shop].url(id) : '',
      price,
      state: STATES[state] || state,
      open: state === 's' || state === 'p',
      sold: state === 'x',
    })),
  }));
  const offers = items.flatMap((it) => it.offers);
  const status = raw.unlisted ? 'unlisted' : offers.some((o) => o.open) ? 'yes' : offers.some((o) => o.sold) ? 'sold' : 'none';
  return { status, items, note: raw.note || '', checkedAt: OLDER_CHECK[key] || MAIL_ORDER_META.checkedAt[circle.day] };
}

export const MAIL_ORDER_KEYS = Object.keys(MAIL_ORDERS);
