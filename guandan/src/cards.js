/* 掼蛋牌型引擎（简化版）
   两副牌 108 张；级牌（红桃级牌为“逢人配”）可替代任意普通牌。
   牌型：单张/对子/三张/三带二/顺子/三连对/钢板/炸弹/同花顺/四王炸。
   比较：同型同长比主牌；炸弹压普通牌；炸弹之间按“张数档位”比，同档比主牌；
   同花顺介于 5 张炸和 6 张炸之间；四王炸最大。 */

export const SUITS = ['♠', '♥', '♣', '♦'];
export const V_LABEL = ['', '', '', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王'];
export const isJoker = (c) => c.v >= 16;

export function levelText(level) {
  return V_LABEL[level] || String(level);
}

export function makeDeck() {
  const d = [];
  let id = 0;
  for (let copy = 0; copy < 2; copy++) {
    for (let v = 3; v <= 15; v++) for (let s = 0; s < 4; s++) d.push({ id: id++, v, suit: s });
    d.push({ id: id++, v: 16, suit: -1 });
    d.push({ id: id++, v: 17, suit: -1 });
  }
  return d;
}

export function shuffle(d, rnd = Math.random) {
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

/* 比较用点数：3..14 自然，2=15，级牌=16，小王=17，大王=18 */
export function rankOf(c, level) {
  if (c.v >= 16) return c.v + 1;
  if (c.v === level) return 16;
  return c.v === 15 ? 15 : c.v;
}

export function isWild(c, level) {
  return c.suit === 1 && c.v === level;
}

export const sortHand = (h, level) => h.slice().sort((a, b) =>
  rankOf(b, level) - rankOf(a, level) || (a.suit - b.suit) || (a.v - b.v));

function countBy(cards, key) {
  const m = new Map();
  for (const c of cards) m.set(key(c), (m.get(key(c)) || 0) + 1);
  return m;
}
const consec = (arr) => arr.every((v, i) => i === 0 || v === arr[i - 1] + 1);

const TYPE_NAME = {
  single: '单张', pair: '对子', triple: '三张', fullhouse: '三带二',
  straight: '顺子', consecpairs: '三连对', steel: '钢板',
  bomb: '炸弹', straightflush: '同花顺', jokerbomb: '四王炸',
};
export const comboName = TYPE_NAME;

function bombTier(c) {
  if (c.type === 'jokerbomb') return 999;
  if (c.type === 'straightflush') return 155;
  if (c.type === 'bomb') return 120 + c.len * 10; // 4→160, 5→170, 6→180...
  return 0;
}
function makeCombo(type, main, len) {
  const c = { type, main, len };
  c.bomb = ['bomb', 'straightflush', 'jokerbomb'].includes(type);
  c.power = c.bomb ? bombTier(c) * 100 + main : main;
  c.label = TYPE_NAME[type] || type;
  return c;
}

/* 不含逢人配的牌型识别 */
function comboNoWild(cards, level) {
  const n = cards.length;
  if (!n) return null;
  if (n === 1) return makeCombo('single', rankOf(cards[0], level), 1);
  if (cards.every(isJoker)) {
    if (n === 4) return makeCombo('jokerbomb', 18, 4);
    return null;
  }
  if (n === 2 && cards[0].v === cards[1].v) return makeCombo('pair', rankOf(cards[0], level), 2);
  if (n === 3 && cards.every((c) => c.v === cards[0].v)) return makeCombo('triple', rankOf(cards[0], level), 3);
  if (n >= 4 && n <= 8 && cards.every((c) => c.v === cards[0].v)) return makeCombo('bomb', rankOf(cards[0], level), n);

  const cnt = countBy(cards, (c) => c.v);
  const vs = [...cnt.keys()].sort((a, b) => a - b);
  const counts = [...cnt.values()].sort((a, b) => b - a);
  if (n === 5 && counts[0] === 3 && counts[1] === 2) {
    const triple = vs.find((v) => cnt.get(v) === 3);
    return makeCombo('fullhouse', rankOf(cards.find((c) => c.v === triple), level), 5);
  }
  // 顺子/同花顺：5 张连续自然牌，3~A；2 和王不参与
  if (n === 5 && vs.length === 5 && vs[4] <= 14 && consec(vs)) {
    const suits = new Set(cards.map((c) => c.suit));
    if (cards.every((c) => !isJoker(c)) && suits.size === 1) return makeCombo('straightflush', vs[4], 5);
    return makeCombo('straight', vs[4], 5);
  }
  // 三连对：3 个连续对子
  if (n === 6 && vs.length === 3 && vs[2] <= 14 && consec(vs) && vs.every((v) => cnt.get(v) === 2)) {
    return makeCombo('consecpairs', vs[2], 6);
  }
  // 钢板：2 个连续三张
  if (n === 6 && vs.length === 2 && vs[1] <= 14 && consec(vs) && vs.every((v) => cnt.get(v) === 3)) {
    return makeCombo('steel', vs[1], 6);
  }
  return null;
}

const NORMALS = [];
for (let v = 3; v <= 15; v++) for (let s = 0; s < 4; s++) NORMALS.push({ v, suit: s });

/* 分析一手牌；有红桃级牌时枚举替代，返回所有可行解释（去重） */
export function analyze(cards, level) {
  const wilds = cards.filter((c) => isWild(c, level));
  const base = cards.filter((c) => !isWild(c, level));
  const out = new Map();
  const add = (combo, subs) => {
    if (!combo) return;
    const key = combo.type + '|' + combo.main + '|' + combo.len;
    const old = out.get(key);
    if (!old || combo.power > old.power) out.set(key, { ...combo, wildSubs: subs });
  };
  if (!wilds.length) {
    add(comboNoWild(cards, level), []);
    return [...out.values()];
  }
  if (wilds.length > 2) return [];
  const combos = [[]];
  for (let i = 0; i < wilds.length; i++) {
    const next = [];
    for (const seq of combos) for (const r of NORMALS) next.push(seq.concat([r]));
    combos.length = 0; combos.push(...next);
  }
  for (const subs of combos) {
    const virt = base.concat(subs.map((s, i) => ({ id: -1000 - i, v: s.v, suit: s.suit })));
    add(comboNoWild(virt, level), subs);
  }
  return [...out.values()];
}

export function comboType(cards, level, target = null) {
  const opts = analyze(cards, level).filter((c) => !target || canBeat(c, target));
  if (!opts.length) return null;
  if (target) opts.sort((a, b) => a.power - b.power);
  else opts.sort((a, b) => Number(a.bomb) - Number(b.bomb) || b.len - a.len || b.main - a.main);
  return opts[0];
}

export function canBeat(a, b) {
  if (!a) return false;
  if (!b) return true;
  if (a.type === 'jokerbomb') return true;
  if (b.type === 'jokerbomb') return false;
  if (a.bomb && !b.bomb) return true;
  if (!a.bomb && b.bomb) return false;
  if (a.bomb && b.bomb) return a.power > b.power;
  if (a.type !== b.type || a.len !== b.len) return false;
  return a.main > b.main;
}

export function comboLabel(cards, level) {
  const t = comboType(cards, level);
  return t ? t.label : '不成牌型';
}

function pickByV(hand, v, n) {
  return hand.filter((c) => c.v === v).slice(0, n);
}

/* 生成候选出牌（不含逢人配替代，AI/提示用） */
export function findPlays(hand, level, target = null) {
  const byV = new Map();
  for (const c of hand) {
    if (!byV.has(c.v)) byV.set(c.v, []);
    byV.get(c.v).push(c);
  }
  const out = [];
  const push = (cards) => {
    const t = comboType(cards, level, target);
    if (t) out.push({ cards, combo: t });
  };
  for (const [v, cs] of byV) {
    push([cs[0]]);
    if (cs.length >= 2) push(cs.slice(0, 2));
    if (cs.length >= 3) push(cs.slice(0, 3));
    if (cs.length >= 4) for (let k = 4; k <= cs.length; k++) push(cs.slice(0, k));
  }
  // 三带二
  const triples = [...byV.entries()].filter(([, cs]) => cs.length >= 3);
  const pairs = [...byV.entries()].filter(([, cs]) => cs.length >= 2);
  for (const [tv, ts] of triples) for (const [pv, ps] of pairs) {
    if (pv !== tv) push([...ts.slice(0, 3), ...ps.slice(0, 2)]);
  }
  // 顺子 / 同花顺
  for (let start = 3; start <= 10; start++) {
    const vs = [start, start + 1, start + 2, start + 3, start + 4];
    if (vs.every((v) => byV.has(v))) {
      const one = vs.map((v) => byV.get(v)[0]);
      push(one);
      for (let s = 0; s < 4; s++) {
        const same = vs.map((v) => byV.get(v).find((c) => c.suit === s));
        if (same.every(Boolean)) push(same);
      }
    }
  }
  // 三连对 / 钢板
  for (let start = 3; start <= 12; start++) {
    const vs = [start, start + 1, start + 2];
    if (vs.every((v) => (byV.get(v) || []).length >= 2)) push(vs.flatMap((v) => byV.get(v).slice(0, 2)));
  }
  for (let start = 3; start <= 13; start++) {
    const vs = [start, start + 1];
    if (vs.every((v) => (byV.get(v) || []).length >= 3)) push(vs.flatMap((v) => byV.get(v).slice(0, 3)));
  }
  // 去重
  const seen = new Set();
  return out.filter((x) => {
    const k = x.cards.map((c) => c.id).sort((a, b) => a - b).join(',');
    if (seen.has(k)) return false;
    seen.add(k); return true;
  });
}
