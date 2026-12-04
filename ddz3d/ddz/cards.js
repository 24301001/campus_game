/* 斗地主牌型引擎：认牌型 + 比大小。
   为什么单独一个文件：AI、本地对局、联机房主三处都调它。抄三份必然漂移
   （3d_room 那边就因为"同一个数字写死在十处"吃过亏）。
   牌的表示：{ id, v, suit }。v: 3..15 是 3..2，16 小王，17 大王；suit: 0♠ 1♥ 2♣ 3♦，花牌 -1。 */

export const V_LABEL = ['', '', '', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A', '2', '小王', '大王'];
export const SUITS = ['♠', '♥', '♣', '♦'];
export const isJoker = (v) => v >= 16;

export function makeDeck() {
  const d = [];
  let id = 0;
  for (let v = 3; v <= 15; v++) for (let s = 0; s < 4; s++) d.push({ id: id++, v, suit: s });
  d.push({ id: id++, v: 16, suit: -1 });
  d.push({ id: id++, v: 17, suit: -1 });
  return d;
}

export function shuffle(d, rnd = Math.random) {
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export const sortHand = (h) => h.slice().sort((a, b) => b.v - a.v || a.suit - b.suit);

function countMap(cards) {
  const m = new Map();
  for (const c of cards) m.set(c.v, (m.get(c.v) || 0) + 1);
  return m;
}
const consec = (arr) => arr.every((v, i) => i === 0 || v === arr[i - 1] + 1);

/* 认牌型。返回 { type, main, len } 或 null。
   type: single pair triple triple1 triple2 straight pairs plane plane1 plane2
         four2single four2pair bomb rocket
   main: 决定大小那个点数（顺子/连对/飞机用最大那张）。len: 张数，比大小时必须相等。 */
export function comboType(cards) {
  const n = cards.length;
  if (!n) return null;
  const m = countMap(cards);
  const vs = [...m.keys()].sort((a, b) => a - b);
  const cnt = (v) => m.get(v) || 0;
  const byCount = (k) => vs.filter((v) => cnt(v) === k);
  const singles = byCount(1), pairs = byCount(2), triples = byCount(3), quads = byCount(4);

  if (n === 2 && cnt(16) && cnt(17)) return { type: 'rocket', main: 100, len: 2 };
  if (n === 1) return { type: 'single', main: vs[0], len: 1 };
  if (n === 2 && pairs.length === 1) return { type: 'pair', main: pairs[0], len: 2 };
  if (n === 3 && triples.length === 1) return { type: 'triple', main: triples[0], len: 3 };
  if (n === 4 && quads.length === 1) return { type: 'bomb', main: quads[0], len: 4 };
  if (n === 4 && triples.length === 1 && singles.length === 1) return { type: 'triple1', main: triples[0], len: 4 };
  if (n === 5 && triples.length === 1 && pairs.length === 1) return { type: 'triple2', main: triples[0], len: 5 };

  // 顺子：≥5 张连续单牌，最大到 A（2 和王不参与）
  if (n >= 5 && singles.length === n && vs[n - 1] <= 14 && consec(vs)) {
    return { type: 'straight', main: vs[n - 1], len: n };
  }
  // 连对：≥3 对连续
  if (n >= 6 && n % 2 === 0 && pairs.length === n / 2 && vs[vs.length - 1] <= 14 && consec(vs)) {
    return { type: 'pairs', main: vs[vs.length - 1], len: n };
  }
  // 飞机（不带翅膀）：≥2 个连续三张
  if (n >= 6 && n % 3 === 0 && triples.length === n / 3 && vs[vs.length - 1] <= 14 && consec(vs)) {
    return { type: 'plane', main: vs[vs.length - 1], len: n };
  }
  // 飞机带单：k 个连续三张 + k 张单牌
  const runTriple = longestTripleRun(triples, cnt);
  if (runTriple.length >= 2) {
    const k = runTriple.length;
    const rest = cards.filter((c) => !runTriple.includes(c.v));
    if (n === k * 4 && rest.length === k) {
      return { type: 'plane1', main: runTriple[k - 1], len: n };
    }
    if (n === k * 5) {
      const rm = countMap(rest);
      const okPairs = [...rm.values()].every((x) => x === 2) && rest.length === k * 2;
      if (okPairs) return { type: 'plane2', main: runTriple[k - 1], len: n };
    }
  }
  // 四带二
  if (quads.length === 1) {
    const q = quads[0];
    const rest = cards.filter((c) => c.v !== q);
    if (n === 6 && rest.length === 2 && countMap(rest).size === 2) return { type: 'four2single', main: q, len: 6 };
    if (n === 8) {
      const rm = countMap(rest);
      if (rm.size === 2 && [...rm.values()].every((x) => x === 2)) return { type: 'four2pair', main: q, len: 8 };
    }
  }
  return null;
}

// 找出最长的"连续三张"序列（用于飞机）
function longestTripleRun(triples, cnt) {
  if (!triples.length) return [];
  let best = [], cur = [triples[0]];
  const ok = (v) => v <= 14;
  for (let i = 1; i < triples.length; i++) {
    if (triples[i] === triples[i - 1] + 1 && ok(triples[i])) cur.push(triples[i]);
    else { if (cur.length > best.length) best = cur; cur = [triples[i]]; }
  }
  if (cur.length > best.length) best = cur;
  return best.filter((v) => ok(v));
}

/* a 能不能压 b（b 为 null 表示轮到我领出，任何合法牌型都行） */
export function canBeat(a, b) {
  if (!a) return false;
  if (!b) return true;
  if (a.type === 'rocket') return true;
  if (b.type === 'rocket') return false;
  if (a.type === 'bomb' && b.type !== 'bomb') return true;
  if (b.type === 'bomb' && a.type !== 'bomb') return false;
  if (a.type !== b.type || a.len !== b.len) return false;
  return a.main > b.main;
}

export const comboName = {
  single: '单张', pair: '对子', triple: '三张', triple1: '三带一', triple2: '三带二',
  straight: '顺子', pairs: '连对', plane: '飞机', plane1: '飞机带单', plane2: '飞机带对',
  four2single: '四带二', four2pair: '四带两对', bomb: '炸弹', rocket: '王炸',
};

export function comboLabel(cards) {
  const t = comboType(cards);
  return t ? (comboName[t.type] || '') : '不成牌型';
}
