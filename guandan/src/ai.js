/* 掼蛋机器人：只在合法候选里挑，不猜牌。
   领出时优先甩长牌型（顺子/三连对/钢板），跟牌时用最小能压过的牌，炸弹留到最后。 */
import { findPlays } from './cards.js';

export function aiChoose(m, seat) {
  const target = m.table ? m.table.combo : null;
  let cands = findPlays(m.hands[seat], m.level, target);
  if (!cands.length) return { pass: true };
  if (!target) {
    cands.sort((a, b) =>
      Number(a.combo.bomb) - Number(b.combo.bomb) ||
      b.cards.length - a.cards.length ||
      a.combo.power - b.combo.power);
  } else {
    cands.sort((a, b) =>
      Number(a.combo.bomb) - Number(b.combo.bomb) ||
      a.combo.power - b.combo.power ||
      a.cards.length - b.cards.length);
  }
  return { cards: cands[0].cards };
}

export function aiDelay() {
  return 500 + Math.random() * 450;
}
