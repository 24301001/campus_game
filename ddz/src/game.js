/* 对局状态机：发牌 → 叫/抢地主 → 加倍 → 出牌 → 结算（含跨局累计分）。
   全部改动只经过 bid / double / act，它们都返回 { ok, err }。
   UI、AI、联机房主都调这几个入口，所以"谁能动、动得对不对"只有一处判断。 */
import { makeDeck, shuffle, sortHand, comboType, canBeat } from './cards.js?v=ddzlobby9';

export const next = (s) => (s + 1) % 3;

export function newGame(opts = {}) {
  const deck = shuffle(makeDeck(), opts.rnd || Math.random);
  const hands = [0, 1, 2].map((i) => sortHand(deck.slice(i * 17, i * 17 + 17)));
  return {
    phase: 'bid',            // bid | dbl | play | over | redeal
    seat: opts.first ?? 0,
    hands,
    bottom: deck.slice(51),
    landlord: -1,
    bidder: -1,              // 当前叫/抢到的人（还没定地主）
    bidTurn: 0,              // 已经表态过几个人（最多 3）
    bidMult: 1,              // 第一个叫 ×1，之后每抢一次 ×2
    dblTurn: 0,
    double: [1, 1, 1],       // 每个玩家自己的倍数（加倍 = 2）
    table: null,
    played: [],              // 本局所有打出去的牌（公开信息，记牌器靠它）
    lastPlays: [null, null, null],   // 每人最近一手：{cards:[...]} 或 {pass:true}
    bidChoice: [null, null, null],   // 叫/抢/不叫/不抢，给座位旁的小标签用
    dblChoice: [null, null, null],   // 加倍/不加倍
    passCount: 0,
    mult: 1,                 // 底分倍数：叫抢 × 炸弹 × 春天
    spring: { landlordPlayed: false, farmersPlayed: false },
    landlordPlays: 0,
    totals: (opts.totals || [0, 0, 0]).slice(),   // 跨局累计分
    over: null,
    log: [],
    names: opts.names || ['你', '左家', '右家'],
  };
}

/* —— 叫 / 抢地主 ——
   三个人各表态一次：第一个要的是「叫」，后面再要的是「抢」，每次抢翻倍。
   三个人表态完，最后一个要的人当地主；没人要就重发。 */
export function bid(st, seat, call) {
  if (st.phase !== 'bid') return { ok: false, err: '现在不是叫地主阶段' };
  if (seat !== st.seat) return { ok: false, err: '还没轮到你' };
  if (call) {
    const robbing = st.bidder >= 0;
    if (robbing) st.bidMult *= 2;
    st.bidder = seat;
    st.bidChoice[seat] = robbing ? '抢地主' : '叫地主';
    st.log.push(`${st.names[seat]} ${robbing ? '抢地主' : '叫地主'}（倍数 ×${st.bidMult}）`);
  } else {
    st.bidChoice[seat] = st.bidder >= 0 ? '不抢' : '不叫';
    st.log.push(`${st.names[seat]} ${st.bidChoice[seat]}`);
  }
  st.bidTurn++;
  st.seat = next(seat);

  if (st.bidTurn >= 3) {
    if (st.bidder < 0) { st.phase = 'redeal'; return { ok: true, redeal: true }; }
    st.landlord = st.bidder;
    st.hands[st.landlord] = sortHand([...st.hands[st.landlord], ...st.bottom]);
    st.mult = st.bidMult;
    st.phase = 'dbl';
    st.dblTurn = 0;
    st.seat = st.landlord;               // 地主先选加倍
    st.log.push(`${st.names[st.landlord]} 当地主，拿走 3 张底牌`);
  }
  return { ok: true };
}

/* —— 加倍：三个人各选一次，选完地主先出 —— */
export function double(st, seat, yes) {
  if (st.phase !== 'dbl') return { ok: false, err: '现在不是加倍阶段' };
  if (seat !== st.seat) return { ok: false, err: '还没轮到你' };
  st.double[seat] = yes ? 2 : 1;
  st.dblChoice[seat] = yes ? '加倍' : '不加倍';
  st.log.push(`${st.names[seat]} ${st.dblChoice[seat]}`);
  st.dblTurn++;
  if (st.dblTurn >= 3) {
    st.phase = 'play';
    st.seat = st.landlord;
    st.table = null;
  } else {
    st.seat = next(seat);
  }
  return { ok: true };
}

/* —— 出牌 / 过 —— */
export function act(st, seat, action) {
  if (st.phase !== 'play') return { ok: false, err: '现在不是出牌阶段' };
  if (seat !== st.seat) return { ok: false, err: '还没轮到你' };
  const hand = st.hands[seat];
  const leading = !st.table || st.table.seat === seat;

  if (action.pass) {
    if (leading) return { ok: false, err: '该你领出，不能过' };
    st.passCount++;
    st.lastPlays[seat] = { pass: true };
    st.log.push(`${st.names[seat]} 过`);
    if (st.passCount >= 2) {                 // 两家都过 → 出牌的人重新领出
      st.seat = st.table.seat;
      st.table = null;
      st.passCount = 0;
      st.lastPlays = [null, null, null];     // 新一墩：桌面上旧牌清掉
    } else {
      st.seat = next(seat);
    }
    return { ok: true };
  }

  const cards = action.cards || [];
  if (!cards.length) return { ok: false, err: '没选牌' };
  if (new Set(cards.map((c) => c.id)).size !== cards.length) return { ok: false, err: '同一张牌选了两次' };
  const have = new Set(hand.map((c) => c.id));
  if (!cards.every((c) => have.has(c.id))) return { ok: false, err: '手里没这张牌' };

  const combo = comboType(cards);
  if (!combo) return { ok: false, err: '不成牌型' };
  if (!leading && !canBeat(combo, st.table.combo)) {
    return { ok: false, err: '压不过上家' };
  }

  const ids = new Set(cards.map((c) => c.id));
  st.hands[seat] = hand.filter((c) => !ids.has(c.id));
  st.table = { seat, combo, cards };
  st.lastPlays[seat] = { cards: cards.slice() };
  st.played.push(...cards);
  st.passCount = 0;
  if (combo.type === 'bomb' || combo.type === 'rocket') {
    st.mult *= 2;
    st.log.push(`${st.names[seat]} 放了${combo.type === 'rocket' ? '王炸' : '炸弹'}，倍数 ×2 → ${st.mult}`);
  }
  if (seat === st.landlord) { st.spring.landlordPlayed = true; st.landlordPlays++; }
  else st.spring.farmersPlayed = true;

  if (st.hands[seat].length === 0) {
    const landlordWin = seat === st.landlord;
    let mult = st.mult;
    // 春天：地主赢且农民一张没出过；反春天：农民赢且地主只出过这一手
    if (landlordWin && !st.spring.farmersPlayed) { mult *= 2; st.log.push('春天！倍数 ×2'); }
    if (!landlordWin && st.landlordPlays === 1) {
      mult *= 2; st.log.push('反春天！倍数 ×2');
    }
    st.phase = 'over';
    st.over = { winner: seat, landlordWin, mult };
    const sc = settle(st);
    st.over.scores = sc;
    for (let i = 0; i < 3; i++) st.totals[i] += sc[i];
    st.log.push(`${st.names[seat]} 出完了 —— ${landlordWin ? '地主赢' : '农民赢'}，底分 × 倍数 ${mult}`);
    return { ok: true, over: st.over };
  }
  st.seat = next(seat);
  return { ok: true };
}

/* 给 UI 用：这手牌现在能不能出 */
export function checkPlay(st, seat, cards) {
  const combo = comboType(cards);
  if (!combo) return { ok: false, err: '不成牌型', combo: null };
  const leading = !st.table || st.table.seat === seat;
  if (!leading && !canBeat(combo, st.table.combo)) return { ok: false, err: '压不过上家', combo };
  return { ok: true, combo };
}

/* 结算：地主对每个农民分别结算（各乘自己的加倍），三家相加恒为 0。
   "地主加倍 × 农民加倍"是各算各的，不是把三家之和再乘一次。 */
export function settle(st) {
  const o = st.over;
  if (!o) return [0, 0, 0];
  const L = st.landlord;
  const sign = o.landlordWin ? 1 : -1;
  const out = [0, 0, 0];
  for (let f = 0; f < 3; f++) {
    if (f === L) continue;
    const v = o.mult * st.double[L] * st.double[f];
    out[f] = -sign * v;
    out[L] += sign * v;
  }
  return out;
}
