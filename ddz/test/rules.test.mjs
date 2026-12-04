/* 规则引擎自测。跑法：node test/rules.test.mjs
   这张测试是后面所有东西的地基：AI 选牌、出牌合法性、联机判罚全在 comboType/canBeat 上。 */
import assert from 'node:assert';
import { makeDeck, comboType, canBeat, shuffle, sortHand } from '../src/cards.js';

let ok = 0, bad = 0;
const T = (name, fn) => {
  try { fn(); ok++; console.log('  PASS ' + name); }
  catch (e) { bad++; console.log('  FAIL ' + name + '  →  ' + e.message); }
};
// 用点数数组造牌，花色随便补
const mk = (...vs) => vs.map((v, i) => ({ id: i, v, suit: v >= 16 ? -1 : i % 4 }));

console.log('=== 牌堆 ===');
T('54 张、id 不重复', () => {
  const d = makeDeck();
  assert.equal(d.length, 54);
  assert.equal(new Set(d.map((c) => c.id)).size, 54);
  assert.equal(d.filter((c) => c.v >= 16).length, 2);
  for (let v = 3; v <= 15; v++) assert.equal(d.filter((c) => c.v === v).length, 4, v + ' 应该 4 张');
});
T('洗牌不丢牌', () => {
  const d = shuffle(makeDeck(), () => 0.42);
  assert.equal(new Set(d.map((c) => c.id)).size, 54);
});
T('手牌排序从大到小', () => {
  const h = sortHand(mk(3, 17, 9, 16, 14));
  assert.deepEqual(h.map((c) => c.v), [17, 16, 14, 9, 3]);
});

console.log('=== 牌型识别：该认的 ===');
const cases = [
  ['single', [7], 'single'],
  ['pair', [7, 7], 'pair'],
  ['triple', [7, 7, 7], 'triple'],
  ['bomb', [7, 7, 7, 7], 'bomb'],
  ['rocket', [16, 17], 'rocket'],
  ['triple1', [9, 9, 9, 3], 'triple1'],
  ['triple2', [9, 9, 9, 3, 3], 'triple2'],
  ['顺子 34567', [3, 4, 5, 6, 7], 'straight'],
  ['顺子 10JQKA', [10, 11, 12, 13, 14], 'straight'],
  ['连对 334455', [3, 3, 4, 4, 5, 5], 'pairs'],
  ['连对 33445566', [3, 3, 4, 4, 5, 5, 6, 6], 'pairs'],
  ['飞机 333444', [3, 3, 3, 4, 4, 4], 'plane'],
  ['飞机 333444555', [3, 3, 3, 4, 4, 4, 5, 5, 5], 'plane'],
  ['飞机带单 333444+5,6', [3, 3, 3, 4, 4, 4, 5, 6], 'plane1'],
  ['飞机带对 333444+55,66', [3, 3, 3, 4, 4, 4, 5, 5, 6, 6], 'plane2'],
  ['四带二单 7777+3,4', [7, 7, 7, 7, 3, 4], 'four2single'],
  ['四带两对 7777+33,44', [7, 7, 7, 7, 3, 3, 4, 4], 'four2pair'],
];
for (const [name, vs, want] of cases) {
  T(name + ' → ' + want, () => {
    const t = comboType(mk(...vs));
    assert.ok(t, '没认出来');
    assert.equal(t.type, want);
  });
}

console.log('=== 牌型识别：该拒的 ===');
const rejects = [
  ['单张 2 带王？17,16', [16, 17]],                       // 这是王炸，得认
  ['JQKA2 顺子（2 不参与）', [11, 12, 13, 14, 15]],
  ['3456 顺子不够 5 张', [3, 4, 5, 6]],
  ['3344 连对不够 3 对', [3, 3, 4, 4]],
  ['333 444 6 飞机张数不对', [3, 3, 3, 4, 4, 4, 6]],
  ['33445+小王 凑不成连对', [3, 3, 4, 4, 5, 16]],
  ['四带一对 7777+33（不是四带二）', [7, 7, 7, 7, 3, 3]],
  ['三带三 999+333', [9, 9, 9, 3, 3, 3]],
  ['乱牌 3,5,8', [3, 5, 8]],
];
for (const [name, vs] of rejects) {
  T('拒绝：' + name, () => {
    const t = comboType(mk(...vs));
    // 第一例其实合法，单独放行
    if (vs.length === 2 && vs[0] === 16 && vs[1] === 17) { assert.equal(t && t.type, 'rocket'); return; }
    assert.equal(t, null, '不该认出来，却认成了 ' + (t && t.type));
  });
}

console.log('=== 比大小 ===');
const beat = [
  ['单张 5 压 4', [5], [4], true],
  ['单张 2 压 A', [15], [14], true],
  ['小王 压 2', [16], [15], true],
  ['大王 压 小王', [17], [16], true],
  ['对子 9 压 8', [9, 9], [8, 8], true],        // 占位，下面用真实布尔
  ['炸弹压顺子', [7, 7, 7, 7], [3, 4, 5, 6, 7], true],
  ['王炸压炸弹', [16, 17], [7, 7, 7, 7], true],
  ['小炸弹压不过大炸弹', [7, 7, 7, 7], [9, 9, 9, 9], false],
  ['王炸对王炸（一副牌只有一副王炸，实际不会出现；约定为可压）', [16, 17], [16, 17], true],
  ['顺子长度不同不能压', [4, 5, 6, 7, 8, 9], [3, 4, 5, 6, 7], false],
  ['三带一 9 压 8', [9, 9, 9, 3], [8, 8, 8, 4], true],
  ['三带二压三带一（牌型不同）', [9, 9, 9, 3, 3], [8, 8, 8, 4], false],
  ['连对 445566 压 334455', [4, 4, 5, 5, 6, 6], [3, 3, 4, 4, 5, 5], true],
];
for (const [name, a, b, want] of beat) {
  T(name, () => {
    const A = comboType(mk(...a)), B = comboType(mk(...b));
    assert.ok(A && B, '牌型没认出来');
    assert.equal(canBeat(A, B), want);
  });
}
T('领出时任何合法牌型都能出', () => {
  assert.equal(canBeat(comboType(mk(3)), null), true);
  assert.equal(canBeat(null, null), false);
});

console.log('=== 随机模糊：不崩、不认错类 ===');
T('3000 组随机 1~8 张', () => {
  const deck = makeDeck();
  const known = new Set(['single', 'pair', 'triple', 'triple1', 'triple2', 'straight', 'pairs',
    'plane', 'plane1', 'plane2', 'four2single', 'four2pair', 'bomb', 'rocket']);
  for (let k = 0; k < 3000; k++) {
    const n = 1 + Math.floor(Math.random() * 8);
    const hand = shuffle(deck.slice(), Math.random).slice(0, n);
    const t = comboType(hand);
    if (t) assert.ok(known.has(t.type), '未知牌型 ' + t.type);
  }
});

console.log(`\n结果：${ok} 通过 / ${bad} 失败`);
process.exit(bad ? 1 : 0);
