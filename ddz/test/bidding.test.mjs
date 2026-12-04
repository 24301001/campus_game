/* 叫/抢 + 加倍 + 结算的定向单测。
   为什么要单独写：200 局自战里"三个人都要"这种 4 倍局一次都没出现，
   等于那条分支从没执行过（AI 抢地主的门槛 3.6 太严），必须手工造出来验。
   跑法：node test/bidding.test.mjs */
import assert from 'node:assert';
import { newGame, bid, double, settle } from '../src/game.js';

let ok = 0, bad = 0;
const T = (n, f) => { try { f(); ok++; console.log('  PASS ' + n); } catch (e) { bad++; console.log('  FAIL ' + n + ' → ' + e.message); } };

T('三家都要 → 最后叫的人是地主，倍数 ×4', () => {
  const st = newGame({ first: 0 });
  assert.equal(bid(st, 0, true).ok, true);          // 叫
  assert.equal(st.bidder, 0);
  assert.equal(st.bidMult, 1);
  assert.equal(bid(st, 1, true).ok, true);          // 抢
  assert.equal(st.bidder, 1);
  assert.equal(st.bidMult, 2);
  assert.equal(bid(st, 2, true).ok, true);          // 再抢
  assert.equal(st.landlord, 2);
  assert.equal(st.bidMult, 4);
  assert.equal(st.phase, 'dbl');
  assert.equal(st.seat, 2, '地主先选加倍');
  assert.equal(st.hands[2].length, 20, '地主应有 20 张');
  assert.equal(st.mult, 4, '底分倍数 = 叫抢倍数');
});

T('只有一个人叫 → 倍数 ×1', () => {
  const st = newGame({ first: 0 });
  bid(st, 0, true); bid(st, 1, false); bid(st, 2, false);
  assert.equal(st.landlord, 0);
  assert.equal(st.bidMult, 1);
});

T('三个人都不叫 → 重发', () => {
  const st = newGame({ first: 0 });
  bid(st, 0, false); bid(st, 1, false);
  const r = bid(st, 2, false);
  assert.equal(r.redeal, true);
  assert.equal(st.phase, 'redeal');
});

T('中间有人不抢、最后一个人抢 → 地主是最后抢的', () => {
  const st = newGame({ first: 1 });
  bid(st, 1, true); bid(st, 2, false); bid(st, 0, true);
  assert.equal(st.landlord, 0);
  assert.equal(st.bidMult, 2);
});

T('加倍阶段三人各一次，选完地主先出', () => {
  const st = newGame({ first: 0 });
  bid(st, 0, true); bid(st, 1, false); bid(st, 2, false);
  assert.equal(st.phase, 'dbl');
  assert.equal(st.seat, 0, '地主先加');
  double(st, 0, true);
  assert.equal(st.seat, 1);
  double(st, 1, false);
  double(st, 2, true);
  assert.equal(st.phase, 'play');
  assert.equal(st.seat, 0, '地主先出');
  assert.deepEqual(st.double, [2, 1, 2]);
});

T('不等加倍时结算仍零和，且地主拿两家的和', () => {
  const st = newGame({ first: 0 });
  bid(st, 0, true); bid(st, 1, false); bid(st, 2, false);   // 地主 0，倍数 1
  st.double = [2, 1, 2];
  st.over = { landlordWin: true, mult: 2 };                 // 假设底分 2
  const sc = settle(st);
  // 农民 1: -2×地主2×自己1 = -4；农民 2: -2×2×2 = -8；地主 +12
  assert.deepEqual(sc, [-12, 4, 8].map((x) => -x), '应等于 [12,-4,-8] 的相反数');
  assert.equal(sc[0] + sc[1] + sc[2], 0);
});

T('地主输时符号翻转且仍零和', () => {
  const st = newGame({ first: 0 });
  bid(st, 0, true); bid(st, 1, false); bid(st, 2, false);
  st.double = [1, 2, 1];
  st.over = { landlordWin: false, mult: 3 };
  const sc = settle(st);
  assert.equal(sc[0], -9, '地主输：-(3×1×2 + 3×1×1) = -9');
  assert.equal(sc[1], 6);
  assert.equal(sc[2], 3);
  assert.equal(sc[0] + sc[1] + sc[2], 0);
});

console.log(`\n结果：${ok} 通过 / ${bad} 失败`);
process.exit(bad ? 1 : 0);
