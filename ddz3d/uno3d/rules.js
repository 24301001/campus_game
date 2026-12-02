/* =====================================================================
   uno/rules.js —— UNO 规则引擎（纯逻辑，node / 浏览器双环境）
   设计取向：状态 + 动作 → 事件 的确定性 reducer，宿主权威联机时房主跑这份
   引擎、把状态快照与事件广播给房客即可（M7 联机房间直接用，不另写一套）。
   随机量只有洗牌，全部走可注入种子的 makeRng（同种子同牌序，联机可复现）。

   规则口径（标准牌 108 张 + 三条简化，README 有记）：
     · 首张弃牌翻到数字牌为止（功能牌塞回重翻）；
     · 摸牌后只能出摸到的那张（官方口径），不可出则须过牌；
     · +2 / +4 不叠加：下家摸牌并跳过；
     · +4 仅在手牌无当前颜色时可出（不做质疑规则）；
     · 双人局 reverse / skip 等价于"自己再来一回"，+2 照旧打下家（=对手）；
     · UNO 报牌：剩 2 张时点亮申报；没申报就打到 1 张，立即罚摸 2 张。
   ===================================================================== */
(function (root) {
  "use strict";

  const COLORS = ["red", "yellow", "blue", "green"];

  function makeRng(seed) {                 // mulberry32
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function newDeck(rng) {
    const deck = [];
    let id = 0;
    for (const c of COLORS) {
      deck.push({ id: id++, c: c, v: "0" });
      for (let n = 1; n <= 9; n++) {
        deck.push({ id: id++, c: c, v: String(n) });
        deck.push({ id: id++, c: c, v: String(n) });
      }
      for (const v of ["skip", "reverse", "draw2"]) {
        deck.push({ id: id++, c: c, v: v });
        deck.push({ id: id++, c: c, v: v });
      }
    }
    for (let i = 0; i < 4; i++) deck.push({ id: id++, c: "wild", v: "wild" });
    for (let i = 0; i < 4; i++) deck.push({ id: id++, c: "wild", v: "wild4" });
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
    }
    return deck;
  }

  function createGame(names, seed) {
    const rng = makeRng(seed);
    const st = {
      seed: seed,
      names: names.slice(),
      hands: names.map(function () { return []; }),
      deck: [], discard: [],
      dir: 1, turn: 0, color: null,
      winner: -1,
      uno: names.map(function () { return false; }),
      lockTo: null,          // 摸牌后限定只能出这张（null = 不限）
      drewThisTurn: false,
      lastError: null,
      events: []
    };
    st.rng = rng;
    st.deck = newDeck(rng);
    for (let i = 0; i < names.length; i++) st.hands[i] = st.deck.splice(0, 7);
    for (;;) {                              // 首张翻到数字牌为止
      const c = st.deck.shift();
      if (/^[0-9]$/.test(c.v)) { st.discard.push(c); st.color = c.c; break; }
      st.deck.push(c);
    }
    st.events.push({ t: "deal", n: 7, first: st.discard[0], color: st.color });
    return st;
  }

  function nextIdx(st, i) {
    const n = st.hands.length;
    return (i + st.dir + n) % n;
  }

  function reshuffle(st) {
    if (st.discard.length <= 1) return;
    const top = st.discard.pop();
    st.deck = st.discard.splice(0, st.discard.length);
    st.discard.push(top);
    for (let i = st.deck.length - 1; i > 0; i--) {   // 同一条 rng 流，保持可复现
      const j = Math.floor(st.rng() * (i + 1));
      const t = st.deck[i]; st.deck[i] = st.deck[j]; st.deck[j] = t;
    }
  }

  function drawCards(st, idx, n) {
    const out = [];
    for (let k = 0; k < n; k++) {
      if (st.deck.length === 0) reshuffle(st);
      if (st.deck.length === 0) break;      // 牌全在手里，摸无可摸
      const c = st.deck.shift();
      st.hands[idx].push(c);
      out.push(c);
    }
    if (st.hands[idx].length !== 1) st.uno[idx] = false;
    return out;
  }

  function canPlay(st, card) {
    if (st.winner >= 0) return false;
    if (st.lockTo != null) return card.id === st.lockTo;
    if (card.v === "wild") return true;
    if (card.v === "wild4") return !st.hands[st.turn].some(function (h) { return h.c === st.color; });
    if (card.c === st.color) return true;
    const top = st.discard[st.discard.length - 1];
    return top.c !== "wild" && top.v === card.v;
  }

  function playableCards(st) {
    return st.hands[st.turn].filter(function (c) { return canPlay(st, c); });
  }

  function fail(st, msg) {
    st.lastError = msg;
    return null;
  }

  function callUno(st, idx) {
    if (st.winner >= 0 || idx !== st.turn) return fail(st, "not your turn");
    if (st.hands[idx].length !== 2) return fail(st, "uno callable at 2 cards");
    st.uno[idx] = true;
    const ev = [{ t: "unoCall", p: idx }];
    st.events.push.apply(st.events, ev);
    return ev;
  }

  function playCard(st, idx, cardId, chosenColor) {
    if (st.winner >= 0) return fail(st, "game over");
    if (idx !== st.turn) return fail(st, "not your turn");
    const hand = st.hands[idx];
    const at = hand.findIndex(function (c) { return c.id === cardId; });
    if (at < 0) return fail(st, "card not in hand");
    const card = hand[at];
    if (!canPlay(st, card)) return fail(st, "illegal card");
    if (card.c === "wild" && !chosenColor) return fail(st, "choose a color");
    hand.splice(at, 1);
    st.discard.push(card);
    st.color = card.c === "wild" ? chosenColor : card.c;
    st.lockTo = null;
    st.drewThisTurn = false;
    const ev = [{ t: "play", p: idx, card: card, color: st.color }];

    if (hand.length === 1) {
      if (!st.uno[idx]) {
        const pen = drawCards(st, idx, 2);
        ev.push({ t: "unoPenalty", p: idx, n: pen.length });
      } else {
        ev.push({ t: "uno", p: idx });
      }
      st.uno[idx] = false;
    }
    if (hand.length === 0) {
      st.winner = idx;
      ev.push({ t: "win", p: idx });
      st.events.push.apply(st.events, ev);
      return ev;
    }

    const n = st.hands.length;
    if (card.v === "draw2") {
      const v = nextIdx(st, idx);
      const got = drawCards(st, v, 2);
      ev.push({ t: "draw2", p: v, n: got.length });
      st.turn = n === 2 ? idx : nextIdx(st, v);
    } else if (card.v === "skip") {
      ev.push({ t: "skip", p: nextIdx(st, idx) });
      st.turn = n === 2 ? idx : nextIdx(st, nextIdx(st, idx));
    } else if (card.v === "reverse") {
      st.dir = -st.dir;
      ev.push({ t: "reverse" });
      st.turn = n === 2 ? idx : nextIdx(st, idx);
    } else {
      st.turn = nextIdx(st, idx);
    }
    st.events.push.apply(st.events, ev);
    return ev;
  }

  function drawOne(st, idx) {
    if (st.winner >= 0) return fail(st, "game over");
    if (idx !== st.turn) return fail(st, "not your turn");
    if (st.drewThisTurn) return fail(st, "already drew");
    const got = drawCards(st, idx, 1);
    st.drewThisTurn = true;
    const ev = [{ t: "draw", p: idx, n: got.length }];
    const card = got[0] || null;
    st.lockTo = card && canPlay(st, card) ? card.id : null;
    if (st.lockTo == null) ev.push({ t: "noPlay", p: idx });
    st.events.push.apply(st.events, ev);
    return ev;
  }

  function passTurn(st, idx) {
    if (st.winner >= 0) return fail(st, "game over");
    if (idx !== st.turn) return fail(st, "not your turn");
    if (!st.drewThisTurn) return fail(st, "draw before passing");
    if (st.lockTo != null) return fail(st, "drawn card is playable");
    st.drewThisTurn = false;
    st.lockTo = null;
    const ev = [{ t: "pass", p: idx }];
    st.turn = nextIdx(st, idx);
    st.events.push.apply(st.events, ev);
    return ev;
  }

  const API = {
    COLORS: COLORS,
    makeRng: makeRng,
    newDeck: newDeck,
    createGame: createGame,
    canPlay: canPlay,
    playableCards: playableCards,
    playCard: playCard,
    drawOne: drawOne,
    passTurn: passTurn,
    callUno: callUno,
    nextIdx: nextIdx
  };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  root.UNORules = API;
})(typeof window !== "undefined" ? window : globalThis);
