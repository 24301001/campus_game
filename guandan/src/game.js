/* 掼蛋对局状态：4 人、两队（0/2 一队，1/3 一队）、双副牌、级牌升级。
   所有操作只经过 play / pass，返回 { ok, err }。 */
import { makeDeck, shuffle, sortHand, comboType, canBeat } from './cards.js';

export const TEAM_NAMES = ['红队', '蓝队'];
export const teamOf = (seat) => seat % 2;
export const nextSeat = (s) => (s + 1) % 4;

export function newMatch(opts = {}) {
  const names = opts.names || ['你', '左家', '对家', '右家'];
  return {
    names,
    teams: (opts.teams || [2, 2]).slice(),
    level: opts.level || 2,
    dealerTeam: opts.dealerTeam || 0,
    dealNo: 0,
    phase: 'idle',
    turn: 0,
    hands: [[], [], [], []],
    table: null,
    passes: 0,
    lastPlaySeat: -1,
    finish: [],
    lastPlays: [null, null, null, null],
    log: [],
    result: null,
  };
}

export function activeSeats(m) {
  return [0, 1, 2, 3].filter((s) => m.hands[s].length > 0 && !m.finish.includes(s));
}

export function nextActive(m, seat) {
  for (let i = 1; i <= 4; i++) {
    const s = (seat + i) % 4;
    if (m.hands[s].length > 0 && !m.finish.includes(s)) return s;
  }
  return seat;
}

export function startDeal(m, first = 0) {
  const deck = shuffle(makeDeck(), Math.random);
  m.dealNo++;
  m.hands = [0, 1, 2, 3].map((i) => sortHand(deck.slice(i * 27, i * 27 + 27), m.level));
  m.phase = 'play';
  m.turn = first % 4;
  m.table = null;
  m.passes = 0;
  m.lastPlaySeat = -1;
  m.finish = [];
  m.lastPlays = [null, null, null, null];
  m.result = null;
  m.log = [`第 ${m.dealNo} 局开始 · 级牌 ${m.level} · ${m.names[m.turn]} 先出`];
  m.level = Math.max(2, Math.min(14, m.level));
  return m;
}

export function canPass(m, seat) {
  return m.phase === 'play' && m.turn === seat && !!m.table && m.table.seat !== seat;
}

export function checkPlay(m, seat, cards) {
  if (m.phase !== 'play') return { ok: false, err: '现在不是出牌阶段' };
  if (m.turn !== seat) return { ok: false, err: '还没轮到你' };
  if (!cards.length) return { ok: false, err: '没选牌' };
  if (new Set(cards.map((c) => c.id)).size !== cards.length) return { ok: false, err: '同一张牌选了两次' };
  const have = new Set(m.hands[seat].map((c) => c.id));
  if (!cards.every((c) => have.has(c.id))) return { ok: false, err: '手里没这张牌' };
  const target = m.table ? m.table.combo : null;
  const combo = comboType(cards, m.level, target);
  if (!combo) return { ok: false, err: m.table ? '压不过上家' : '不成牌型' };
  return { ok: true, combo };
}

export function play(m, seat, cards) {
  const chk = checkPlay(m, seat, cards);
  if (!chk.ok) return chk;
  const ids = new Set(cards.map((c) => c.id));
  m.hands[seat] = m.hands[seat].filter((c) => !ids.has(c.id));
  m.table = { seat, combo: chk.combo, cards: cards.slice() };
  m.lastPlaySeat = seat;
  m.passes = 0;
  m.lastPlays[seat] = { cards: cards.slice() };
  m.log.push(`${m.names[seat]} 出 ${chk.combo.label}（${cards.length} 张）`);
  if (!m.hands[seat].length) {
    m.finish.push(seat);
    m.log.push(`${m.names[seat]} 出完，第 ${m.finish.length} 名`);
    if (m.finish.length >= 2 && teamOf(m.finish[0]) === teamOf(m.finish[1])) return endDeal(m);
    if (m.finish.length >= 3) return endDeal(m);
  }
  m.turn = nextActive(m, seat);
  return { ok: true, combo: chk.combo };
}

export function pass(m, seat) {
  if (!canPass(m, seat)) return { ok: false, err: '现在不能过' };
  m.passes++;
  m.lastPlays[seat] = { pass: true };
  m.log.push(`${m.names[seat]} 过`);
  const others = activeSeats(m).filter((s) => s !== m.table.seat).length;
  if (m.passes >= others) {
    const lead = m.table.seat;
    m.table = null;
    m.passes = 0;
    m.lastPlays = [null, null, null, null];
    m.turn = nextActive(m, lead);
    m.log.push('三家过牌，重新领出');
  } else {
    m.turn = nextActive(m, seat);
  }
  return { ok: true };
}

function advance(level, up) {
  return Math.min(14, level + up);
}

function endDeal(m) {
  m.phase = 'over';
  const first = m.finish[0];
  const partner = (first + 2) % 4;
  let partnerRank = m.finish.indexOf(partner) + 1;
  if (!partnerRank) partnerRank = 4;
  const up = partnerRank === 2 ? 3 : partnerRank === 3 ? 2 : 1;
  const winTeam = teamOf(first);
  m.teams[winTeam] = advance(m.teams[winTeam], up);
  m.level = m.teams[winTeam];
  const missing = [0, 1, 2, 3].filter((s) => !m.finish.includes(s));
  m.result = {
    winTeam, upgrade: up, partnerRank,
    ranks: [0, 1, 2, 3].map((s) => {
      const i = m.finish.indexOf(s);
      const rank = i >= 0 ? i + 1 : m.finish.length + missing.indexOf(s) + 1;
      return { seat: s, rank, team: teamOf(s) };
    }),
    level: m.level,
    teams: m.teams.slice(),
  };
  m.log.push(`${TEAM_NAMES[winTeam]} 赢，升 ${up} 级，下局级牌 ${m.level}`);
  return { ok: true, over: m.result };
}

export function settleText(m) {
  if (!m.result) return '';
  const r = m.result;
  return `${TEAM_NAMES[r.winTeam]}获胜 · 升 ${r.upgrade} 级 · 下局级牌 ${r.level}`;
}
