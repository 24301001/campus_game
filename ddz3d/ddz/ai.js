/* AI 对手。四个要点，少一个就会显得很傻：
   ① 跟牌只找"刚好压得住的最小牌型"，不浪费大牌；
   ② 农民不压自己的队友 —— 这局是 2 打 1，压队友等于帮地主；
   ③ 对手只剩一两张时换打法：不打单张送人头，优先出对子/连牌；
   ④ **会记牌**：用"我没见过的牌"判断手里这手是不是场上最大的，
      该锁的时候锁、该炸的时候炸（炸弹只在能赢或没人比我大时才用）。
   规则全走 cards.js，AI 里不重写任何判断。 */
import { makeDeck, sortHand, comboType, canBeat } from './cards.js';

const group = (hand) => {
  const m = new Map();
  for (const c of sortHand(hand)) { if (!m.has(c.v)) m.set(c.v, []); m.get(c.v).push(c); }
  return m;
};

/* 我没见过的牌 = 一副新牌 − 我手里的 − 已经打出去的。
   界面上的记牌器显示的就是同一个数（只是那边按点数聚合）。 */
export function unseenCards(state, seat) {
  const known = new Set(state.hands[seat].map((c) => c.id));
  for (const c of (state.played || [])) known.add(c.id);
  return makeDeck().filter((c) => !known.has(c.id));
}

/* 这手在"我没见过的牌"里还有没有更大的同类。只算单/对/三/炸弹；
   顺子飞机这类组合太复杂，一律当"可能被压"（保守），不硬猜。 */
export function isTopOfType(unseen, type, main) {
  if (type === 'rocket') return true;
  const cnt = new Map();
  for (const c of unseen) cnt.set(c.v, (cnt.get(c.v) || 0) + 1);
  if (type === 'single' || type === 'pair' || type === 'triple') {
    const need = type === 'single' ? 1 : type === 'pair' ? 2 : 3;
    for (const [v, n] of cnt) if (v > main && n >= need) return false;
    return true;
  }
  if (type === 'bomb') {
    for (const [v, n] of cnt) if (v > main && n === 4) return false;
    return !(cnt.get(16) && cnt.get(17));          // 王炸还在别人手里
  }
  return false;
}

/* 枚举手里所有"像样"的出法。飞机/四带二只配最小的翅膀，
   否则候选爆炸（20 张手牌能拆出几百种），而 AI 也不需要那么细。 */
export function allPlays(hand) {
  const g = group(hand);
  const vals = [...g.keys()].sort((a, b) => a - b);
  const out = [];
  const add = (cards) => { if (cards && cards.length) out.push(cards); };

  for (const v of vals) {
    const cs = g.get(v);
    add([cs[0]]);
    if (cs.length >= 2) add(cs.slice(0, 2));
    if (cs.length >= 3) {
      add(cs.slice(0, 3));
      for (const x of vals) if (x !== v) {
        add([...cs.slice(0, 3), g.get(x)[0]]);
        if (g.get(x).length >= 2) add([...cs.slice(0, 3), ...g.get(x).slice(0, 2)]);
      }
    }
    if (cs.length === 4) {
      add(cs.slice(0, 4));
      const two = vals.filter((x) => x !== v).map((x) => g.get(x)[0]).slice(0, 2);
      if (two.length === 2) add([...cs, ...two]);
      const twoP = vals.filter((x) => x !== v && g.get(x).length >= 2).map((x) => g.get(x).slice(0, 2)).slice(0, 2);
      if (twoP.length === 2) add([...cs, ...twoP.flat()]);
    }
  }
  if (g.has(16) && g.has(17)) add([g.get(16)[0], g.get(17)[0]]);

  for (let s = 3; s <= 10; s++) {                       // 顺子
    for (let len = 5; s + len - 1 <= 14; len++) {
      const seg = [];
      for (let v = s; v < s + len; v++) seg.push((g.get(v) || [])[0]);
      if (seg.every(Boolean)) add(seg);
    }
  }
  for (let s = 3; s <= 12; s++) {                       // 连对
    for (let k = 3; s + k - 1 <= 14; k++) {
      const seg = [];
      for (let v = s; v < s + k; v++) { const cs = g.get(v); seg.push(cs && cs.length >= 2 ? cs.slice(0, 2) : null); }
      if (seg.every(Boolean)) add(seg.flat());
    }
  }
  const triples = vals.filter((v) => g.get(v).length >= 3 && v <= 14);
  for (let i = 0; i < triples.length; i++) {            // 飞机（连三张）
    for (let j = i + 1; j < triples.length; j++) {
      if (triples[j] !== triples[j - 1] + 1) break;
      const run = triples.slice(i, j + 1);
      const body = run.flatMap((v) => g.get(v).slice(0, 3));
      if (run.length >= 2) {
        add(body);
        const restVals = vals.filter((v) => !run.includes(v));
        const w1 = restVals.map((v) => g.get(v)[0]).slice(0, run.length);
        if (w1.length === run.length) add([...body, ...w1]);
        const w2 = restVals.filter((v) => g.get(v).length >= 2).map((v) => g.get(v).slice(0, 2)).slice(0, run.length);
        if (w2.length === run.length) add([...body, ...w2.flat()]);
      }
    }
  }
  // 去重
  const seen = new Set();
  return out.filter((cs) => {
    const key = cs.map((c) => c.id).sort((a, b) => a - b).join(',');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/* 手牌强度：王、2、A、炸弹越多越高。叫地主和加倍都用它。 */
export function handStrength(hand) {
  const g = group(hand);
  let s = 0;
  s += (g.get(16) ? 1 : 0) + (g.get(17) ? 2 : 0);
  s += (g.get(15) ? g.get(15).length : 0) * 0.8;
  s += (g.get(14) ? g.get(14).length : 0) * 0.25;
  for (const [, cs] of g) if (cs.length === 4) s += 2.5;
  return s;
}

/* 叫地主：第一个叫门槛 2.2；已经有人叫了要「抢」，门槛抬到 3.6（抢要翻倍，得有货） */
export function aiBid(hand, robbing = false) {
  return handStrength(hand) >= (robbing ? 3.6 : 2.2);
}

/* 加倍：地主有货就加；农民只在自己牌特别好时加（农民加倍是白送底分给地主） */
export function aiDouble(state, seat) {
  const s = handStrength(state.hands[seat]);
  return seat === state.landlord ? s >= 3.0 : s >= 4.2;
}

/* 返回 { act:'play', cards } 或 { act:'pass' } */
export function aiPlay(state, seat) {
  const me = state.hands[seat];
  const landlord = state.landlord;
  const table = state.table;
  const leading = !table || table.seat === seat;
  const plays = allPlays(me).map((cs) => ({ cs, t: comboType(cs) })).filter((p) => p.t);
  const canEmpty = (p) => p.cs.length === me.length;
  const un = unseenCards(state, seat);
  const top = (p) => isTopOfType(un, p.t.type, p.t.main);

  if (leading) {
    // 能一把走完就走完；否则先出"多张小牌"，炸弹留着
    const finisher = plays.find(canEmpty);
    if (finisher) return { act: 'play', cards: finisher.cs };
    const safe = plays.filter((p) => p.t.type !== 'bomb' && p.t.type !== 'rocket');
    const pool = safe.length ? safe : plays;
    const opponents = state.hands.filter((h, i) => seat === landlord ? i !== seat : i === landlord);
    const minOther = Math.min(...opponents.map((h) => h.length));

    // 记牌④：对手快走完了，手里有"场上最大"的牌就先打出去，别送人头
    if (minOther <= 3) {
      const locks = pool.filter(top).sort((a, b) => b.t.main - a.t.main);
      if (locks.length) return { act: 'play', cards: locks[0].cs };
    }
    const prefer = minOther === 1 ? pool.filter((p) => p.t.type !== 'single') : pool;
    const use = (prefer.length ? prefer : pool).slice().sort((a, b) =>
      (b.cs.length * 12 - b.t.main) - (a.cs.length * 12 - a.t.main))[0];
    return { act: 'play', cards: use.cs };
  }

  // 跟牌。农民之间不互相压（除非这一手能直接赢）
  const iAmFarmer = seat !== landlord;
  const lastIsMyTeammate = iAmFarmer && table.seat !== landlord;
  if (lastIsMyTeammate) {
    const finish = plays.find((p) => canEmpty(p) && canBeat(p.t, table.combo));
    if (finish) return { act: 'play', cards: finish.cs };
    // 地主快出完时，队友的牌容易被压住，则用可靠的非炸弹接管。
    if (state.hands[landlord].length <= 3 && (seat + 1) % 3 === landlord) {
      const covers = plays.filter((p) => canBeat(p.t, table.combo) && p.t.type !== 'bomb' && p.t.type !== 'rocket');
      covers.sort((a, b) => Number(top(b)) - Number(top(a)) || a.t.main - b.t.main);
      if (covers.length) return { act: 'play', cards: covers[0].cs };
    }
    return { act: 'pass' };
  }

  const beating = plays.filter((p) => canBeat(p.t, table.combo));
  if (!beating.length) return { act: 'pass' };
  const finish = beating.find(canEmpty);
  if (finish) return { act: 'play', cards: finish.cs };

  const oppLeft = state.hands[table.seat].length;
  const normal = beating.filter((p) => p.t.type !== 'bomb' && p.t.type !== 'rocket');
  if (normal.length) {
    // 记牌④：有"压完就锁住"的牌（场上最大）时优先用它，比出最小的更省事
    const locks = normal.filter(top).sort((a, b) => a.t.main - b.t.main);
    const use = locks.length && oppLeft <= 4 ? locks[0] : normal.slice().sort((a, b) => a.t.main - b.t.main)[0];
    return { act: 'play', cards: use.cs };
  }
  // 只剩炸弹：对手快走完 / 我快走完 / 这炸弹已经是场上最大 → 炸；否则留着
  const bomb = beating.slice().sort((a, b) => a.t.main - b.t.main)[0];
  if (oppLeft <= 2 || me.length <= 5 || top(bomb)) {
    return { act: 'play', cards: bomb.cs };
  }
  return { act: 'pass' };
}
