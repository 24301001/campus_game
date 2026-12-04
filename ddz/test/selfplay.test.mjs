/* 三个 AI 自己跟自己打 200 局（含叫/抢地主、加倍）。这是规则+AI+状态机的联合体检：
   · 任何一步被拒 = 合法性判断有洞
   · 任何一局打不完 = 死锁
   · 全程 54 张牌守恒 = 没丢牌没复制牌
   · 结算三家相加必须等于 0，且累计分跟着走
   跑法：node test/selfplay.test.mjs */
import { newGame, bid, double, act, settle } from '../src/game.js';
import { aiBid, aiDouble, aiPlay } from '../src/ai.js';

let games = 0, turns = 0, redeals = 0, errs = 0, deadlocks = 0, bombs = 0;
let robbed = 0, doubled = 0, bid4 = 0;
const typeSeen = new Map();
const N = 200;

for (let g = 0; g < N; g++) {
  let st = newGame({ first: g % 3 });
  let guard = 0;
  while (st.phase === 'bid' || st.phase === 'dbl' || st.phase === 'play') {
    if (++guard > 400) { deadlocks++; break; }
    if (st.phase === 'bid') {
      const robbing = st.bidder >= 0;
      const r = bid(st, st.seat, aiBid(st.hands[st.seat], robbing));
      if (!r.ok) { errs++; console.log('  叫地主被拒:', r.err); break; }
      if (robbing) robbed++;
      if (r.redeal) { redeals++; st = newGame({ first: (g + redeals) % 3 }); guard = 0; }
      if (st.phase === 'dbl' && st.bidMult >= 4) bid4++;
      continue;
    }
    if (st.phase === 'dbl') {
      const yes = aiDouble(st, st.seat);
      if (yes) doubled++;
      const r = double(st, st.seat, yes);
      if (!r.ok) { errs++; console.log('  加倍被拒:', r.err); break; }
      continue;
    }
    const seat = st.seat;
    const mv = aiPlay(st, seat);
    const r = act(st, seat, mv.act === 'play' ? { cards: mv.cards } : { pass: true });
    if (!r.ok) {
      errs++;
      console.log('  非法出牌被拒: seat=' + seat + ' ' + mv.act + ' ' + (mv.cards || []).map((c) => c.v).join(',') + ' → ' + r.err);
      break;
    }
    if (mv.act === 'play' && st.table) {
      const t = st.table.combo.type;
      typeSeen.set(t, (typeSeen.get(t) || 0) + 1);
      if (t === 'bomb' || t === 'rocket') bombs++;
    }
    turns++;
  }
  if (st.phase !== 'over') { if (st.phase !== 'redeal') deadlocks++; continue; }

  // 牌守恒：三家手里剩的 + 打出去的 = 54
  const left = st.hands.reduce((a, h) => a + h.length, 0);
  if (left + st.played.length !== 54) {
    errs++; console.log('  牌不守恒：剩 ' + left + ' + 已出 ' + st.played.length + ' ≠ 54');
  }
  if (!st.hands.some((h) => h.length === 0)) { errs++; console.log('  结束了却没人出完'); }
  if (new Set(st.played.map((c) => c.id)).size !== st.played.length) {
    errs++; console.log('  同一张牌被打出去两次');
  }
  const sc = settle(st);
  if (sc[0] + sc[1] + sc[2] !== 0) { errs++; console.log('  结算不是零和:', sc); }
  if (sc.some((x) => x !== Math.round(x))) { errs++; console.log('  结算出现小数:', sc); }
  if (st.over.scores.join() !== sc.join()) { errs++; console.log('  over.scores 与 settle() 不一致'); }
  if (st.totals.join() !== sc.join()) { errs++; console.log('  累计分没累加:', st.totals); }
  if (st.over.mult < 1) { errs++; console.log('  倍数异常:', st.over.mult); }
  games++;
}

console.log('=== 三 AI 自战 ' + N + ' 局（叫/抢 + 加倍 + 记牌）===');
console.log('  打完的局数      = ' + games);
console.log('  总出牌手数      = ' + turns);
console.log('  重新发牌        = ' + redeals);
console.log('  抢地主次数      = ' + robbed + '（其中 4 倍局 ' + bid4 + '）');
console.log('  加倍次数        = ' + doubled);
console.log('  非法操作        = ' + errs);
console.log('  死锁/打不完     = ' + deadlocks);
console.log('  炸弹+王炸       = ' + bombs);
console.log('  出现过的牌型    = ' + [...typeSeen.entries()].map(([k, v]) => k + ':' + v).join('  '));
console.log(errs === 0 && deadlocks === 0 && games === N ? '\n结论：全绿' : '\n结论：有问题，看上面');
process.exit(errs === 0 && deadlocks === 0 && games === N ? 0 : 1);
