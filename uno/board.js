/* =====================================================================
   uno/board.js —— UNO 局内真牌桌（M3 桌与座位 / M4 手牌出牌 / M5 AI 对手）
   视觉照参考图（外观优化图片素材/参考.jpg）做 3D 透视视角：木地板场景里一张
   红面木沿大圆桌，左/右/对家三个座位是 pixel-3d 体素小人坐在桌旁，桌面中央
   是金色转向环箭 + 躺平的弃牌顶牌 + 牌堆，每家面前摊一小扇牌背；自己第一
   人称坐底部：大扇形手牌 + 右下出牌/摸牌/过牌/喊UNO，左下是自己的名牌。
   牌面花色全部可见：手牌、桌面顶牌都是真牌面。

   状态机只认 window.UNORules（rules.js）：所有动作收敛成 act
   { k:"play"|"draw"|"pass"|"uno", p, cardId?, color? }，走 doAct() 一个口：
     · 单机：本地跑规则 + AI 自动出手；
     · 房主（M7）：本地跑规则，跑完把状态广播给房客；
     · 房客（M7）：把 act 发给房主，等房主回状态。
   所以联机接入只换 doAct 的传输层，牌桌渲染一个字不用改。

   ⚠️ 本文件里所有按钮一律 type="button"：面板挂在大厅 #mpRoot 里，绝不能
   让点击冒泡成任何形式的 submit（会触发浏览器"请填写该字段"校验气泡）。
   ===================================================================== */
(function () {
  "use strict";
  if (window.MPUnoBoard) return;
  const R = window.UNORules;

  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function btn(cls, txt) {
    const b = el("button", cls, txt);
    b.type = "button";
    return b;
  }
  const GLYPH = { skip: "⊘", reverse: "⇄", draw2: "+2", wild: "✦", wild4: "+4" };
  function glyph(v) { return GLYPH[v] || v; }
  const CN_COL = { red: "红", yellow: "黄", blue: "蓝", green: "绿", wild: "彩" };
  const CN_VAL = { skip: "跳过", reverse: "反转", draw2: "+2", wild: "变色", wild4: "+4" };
  function cardName(c) {
    return c.c === "wild" ? (CN_VAL[c.v] || "万能") : CN_COL[c.c] + " " + (CN_VAL[c.v] || c.v);
  }

  /* --- 座位形象 -------------------------------------------------------
     自己：登录了就拉大厅捏的形象（/api/mp/profile/me），没登录用默认配方；
     三家 NPC：地图立绘调色板（XBJ_PAL / ALG_PAL / GUARD_PAL）手工映射成
     look 配方，packColor 取衣服同色 = 不背包，与立绘口径一致。 */
  const NPC_LOOK = {
    "学霸姐": { skin: "#f0c9a6", hairStyle: "long", hairColor: "#2a2430", eye: "narrow", eyeColor: "#5b4a86", cloth: "#8b6cc0", clothAlt: "#63468f", clothPattern: "solid", pants: "#3b3f4d", acc: "none", accColor: "#b67a56", packColor: "#8b6cc0" },
    "算法哥": { skin: "#e9bb92", hairStyle: "short", hairColor: "#1b1a1c", eye: "narrow", eyeColor: "#238d9a", cloth: "#2b3038", clothAlt: "#171b21", clothPattern: "solid", pants: "#2a2e36", acc: "none", accColor: "#b67a56", packColor: "#2b3038" },
    "老丁": { skin: "#e8bd98", hairStyle: "short", hairColor: "#a8afb8", eye: "round", eyeColor: "#3a4a70", cloth: "#2b3a5e", clothAlt: "#1a2440", clothPattern: "solid", pants: "#26314d", acc: "none", accColor: "#b67a56", packColor: "#2b3a5e" }
  };
  const ME_LOOK = { skin: "#e0ae87", hairStyle: "short", hairColor: "#3c291f", eye: "round", eyeColor: "#238d9a", cloth: "#c94f4f", clothAlt: "#293944", clothPattern: "stripe", pants: "#3d5274", acc: "none", accColor: "#b67a56", packColor: "#b4552f" };
  function lookOf(name, i) {
    if (NPC_LOOK[name]) return NPC_LOOK[name];
    if (G && G.looks && G.looks[i]) return G.looks[i];
    return ME_LOOK;
  }
  /* 体素小人快照按 名字|座位|朝向|宽度 缓存：每帧重渲染不能重跑渲染器 */
  const AVC = {};
  function avatarURL(name, i, yaw, w, h) {
    const key = name + "|" + i + "|" + yaw + "|" + w;
    if (AVC[key] !== undefined) return AVC[key] || null;
    if (!window.Pixel3D || !window.Pixel3D.snapshot) return null;
    let u = null;
    try {
      u = window.Pixel3D.snapshot(lookOf(name, i),
        { width: w, height: h, yaw: yaw, pitch: 8, zoom: 1.05, shadow: true });
    } catch (e) { u = null; }
    AVC[key] = u || "";
    return u;
  }
  function fetchMyLook() {
    let tok = "";
    try { tok = localStorage.getItem("mpToken") || ""; } catch (e) { }
    if (!tok) return;
    fetch("/api/mp/profile/me", { headers: { Authorization: "Bearer " + tok } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        const raw = d && (d.look || d.look_json);
        const look = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (look && G) {
          G.looks[G.me] = window.Pixel3D.normLook(look);
          Object.keys(AVC).forEach(function (k) { if (k.indexOf("|" + G.me + "|") > 0) delete AVC[k]; });
          renderSeats();
        }
      })
      .catch(function () { });
  }

  /* --- 对局状态 ------------------------------------------------------- */
  let G = null;            // { st, me, mode, names, looks, sel, over, moves }
  let aiTimer = 0, root = null, refs = null;

  function newGame(names, me, mode) {
    const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
    G = {
      st: R.createGame(names, seed),
      me: me, mode: mode, names: names.slice(),
      looks: [null, null, null, null],
      sel: -1, over: false, seed: seed, moves: 0, overShown: false
    };
    return G;
  }

  /* --- 单机本地裁定；联机动作统一交给服务端 ----------------------------- */
  function doAct(act) {
    if (!G || G.over) return;
    if (G.mode !== "solo") {
      if (window.MPUnoNet) window.MPUnoNet.sendAct(act);
      return;
    }
    let ev = null;
    if (act.k === "play") ev = R.playCard(G.st, act.p, act.cardId, act.color);
    else if (act.k === "draw") ev = R.drawOne(G.st, act.p);
    else if (act.k === "pass") ev = R.passTurn(G.st, act.p);
    else if (act.k === "uno") ev = R.callUno(G.st, act.p);
    if (!ev) { flash(G.st.lastError || "这个动作现在做不了"); return; }
    G.sel = -1;
    G.moves++;
    render();
    pump();
  }

  /* --- AI：先打同色数字牌，功能牌次之，wild/+4 留到最后 ---------------- */
  function botPick(st) {
    const list = R.playableCards(st);
    if (!list.length) return null;
    const rank = function (c) {
      return c.v === "wild4" ? 0 : c.v === "wild" ? 1 : /^[0-9]$/.test(c.v) ? 3 : 2;
    };
    list.sort(function (a, b) { return rank(b) - rank(a) || a.id - b.id; });
    return list[0];
  }
  function botColor(st) {
    const n = { red: 0, yellow: 0, blue: 0, green: 0 };
    st.hands[st.turn].forEach(function (c) { if (n[c.c] != null) n[c.c]++; });
    let best = "red";
    R.COLORS.forEach(function (c) { if (n[c] > n[best]) best = c; });
    return best;
  }
  function aiStep() {
    if (!G || G.over || G.st.winner >= 0) return;
    const p = G.st.turn;
    if (p === G.me) return;
    if (G.st.hands[p].length === 2 && !G.st.uno[p]) { doAct({ k: "uno", p: p }); return; }
    const pick = botPick(G.st);
    if (pick) doAct({ k: "play", p: p, cardId: pick.id, color: pick.c === "wild" ? botColor(G.st) : null });
    else {
      doAct({ k: "draw", p: p });
      if (G && !G.over && G.st.turn === p && G.st.lockTo == null) doAct({ k: "pass", p: p });
    }
  }
  function pump() {
    clearTimeout(aiTimer);
    if (!G || G.over) return;
    if (G.st.winner >= 0) { G.over = true; render(); return; }
    if (G.mode === "solo" && G.st.turn !== G.me) aiTimer = setTimeout(aiStep, 700);
  }

  /* --- 牌面 DOM ------------------------------------------------------- */
  function cardEl(c, cls) {
    const d = el("div", "ucard uc-" + (c.c === "wild" ? "wild" : c.c) + (cls ? " " + cls : ""));
    d.title = cardName(c);
    d.appendChild(el("div", "ucard-face", glyph(c.v)));
    return d;
  }
  function cardBack(cls) {
    const d = el("div", "ucard ucard-back" + (cls ? " " + cls : ""));
    d.appendChild(el("div", "ucard-face", "UNO"));
    return d;
  }
  const DIR_SVG = '<svg viewBox="0 0 100 100" aria-hidden="true">' +
    '<g fill="none" stroke="#e8c33a" stroke-width="7" stroke-linecap="round">' +
    '<path d="M50 12 A38 38 0 0 1 88 50"/><path d="M50 88 A38 38 0 0 1 12 50"/></g>' +
    '<polygon points="88,60 80,46 96,46" fill="#e8c33a"/>' +
    '<polygon points="12,40 4,54 20,54" fill="#e8c33a"/></svg>';

  /* --- 骨架：3D 透视场景 ---------------------------------------------- */
  function makePlate(cls) {
    const p = el("div", "ub-plate" + (cls ? " " + cls : ""));
    const img = el("img");
    img.alt = "";
    const fb = el("span", "ub-av-fb", "?");
    const tag = el("div", "ub-tag");
    const name = el("span", "ub-name");
    const cnt = el("span", "ub-cnt");
    const badge = el("span", "ub-uno-badge", "UNO!");
    badge.hidden = true;
    tag.appendChild(name); tag.appendChild(cnt); tag.appendChild(badge);
    p.appendChild(img); p.appendChild(fb); p.appendChild(tag);
    return { root: p, img: img, fb: fb, name: name, cnt: cnt, badge: badge, key: "" };
  }
  function buildShell(body) {
    body.textContent = "";
    const wrap = el("div", "ub-board");
    const scene = el("div", "ub-scene");

    const status = el("div", "ub-status");
    const stMode = el("span", "ub-chip");
    const stMove = el("span", "ub-chip");
    const stTurn = el("span", "ub-chip");
    const stColor = el("span", "ub-chip");
    const stDir = el("span", "ub-chip");
    const stDeck = el("span", "ub-chip");
    [stMode, stMove, stTurn, stColor, stDir, stDeck].forEach(function (c) { status.appendChild(c); });

    const plateL = makePlate("ub-s-left");
    const plateT = makePlate("ub-s-top");
    const plateR = makePlate("ub-s-right");
    const plateMe = makePlate("ub-me-chip");

    const twrap = el("div", "ub-twrap");
    twrap.appendChild(el("div", "ub-t-side"));
    const tTop = el("div", "ub-t-top");
    tTop.appendChild(el("div", "ub-t-felt"));
    twrap.appendChild(tTop);
    const dir = el("div", "ub-dir");
    dir.innerHTML = DIR_SVG;
    const topCard = el("div", "ub-topcard");
    const pile = el("div", "ub-pile");
    const deck = el("div", "ub-deck");
    const deckLab = el("span", "ub-chip ub-decklab");
    twrap.appendChild(dir);
    twrap.appendChild(pile);
    twrap.appendChild(topCard);
    twrap.appendChild(deck);
    twrap.appendChild(deckLab);
    const fanL = el("div", "ub-fan ub-fan-left");
    const fanR = el("div", "ub-fan ub-fan-right");
    const fanT = el("div", "ub-fan ub-fan-top");
    twrap.appendChild(fanL); twrap.appendChild(fanR); twrap.appendChild(fanT);

    const hand = el("div", "ub-hand");
    const btns = el("div", "ub-btns");
    const bPlay = btn("ub-btn ub-btn-play", "出牌");
    const bDraw = btn("ub-btn", "摸牌");
    const bPass = btn("ub-btn", "过牌");
    const bUno = btn("ub-btn ub-btn-uno", "喊 UNO");
    btns.appendChild(bPlay); btns.appendChild(bDraw); btns.appendChild(bPass); btns.appendChild(bUno);
    const ticker = el("div", "ub-ticker");
    const toast = el("div", "ub-toast");
    toast.hidden = true;

    scene.appendChild(status);
    scene.appendChild(plateL.root); scene.appendChild(plateT.root); scene.appendChild(plateR.root);
    scene.appendChild(twrap);
    scene.appendChild(plateMe.root);
    scene.appendChild(hand);
    scene.appendChild(btns);
    scene.appendChild(ticker);
    scene.appendChild(toast);

    const colorPick = el("div", "ub-colorpick");
    colorPick.hidden = true;
    R.COLORS.forEach(function (c) {
      const b = btn("ub-csw ub-csw-" + c);
      b.title = CN_COL[c];
      b.addEventListener("click", function () {
        colorPick.hidden = true;
        const id = G.pendingWild;
        G.pendingWild = null;
        if (id != null) doAct({ k: "play", p: G.me, cardId: id, color: c });
      });
      colorPick.appendChild(b);
    });
    scene.appendChild(colorPick);
    const over = el("div", "ub-over");
    over.hidden = true;
    scene.appendChild(over);
    const start = el("div", "ub-start");
    scene.appendChild(start);

    wrap.appendChild(scene);
    body.appendChild(wrap);
    refs = {
      wrap: wrap, scene: scene,
      plates: { 0: plateMe, 1: plateR, 2: plateT, 3: plateL },
      fans: { 1: fanR, 2: fanT, 3: fanL },
      stMode: stMode, stMove: stMove, stTurn: stTurn, stColor: stColor, stDir: stDir, stDeck: stDeck,
      dir: dir, topCard: topCard, pile: pile, deck: deck, deckLab: deckLab,
      hand: hand, ticker: ticker, toast: toast,
      bPlay: bPlay, bDraw: bDraw, bPass: bPass, bUno: bUno,
      colorPick: colorPick, over: over, start: start
    };
    bPlay.addEventListener("click", onPlay);
    bDraw.addEventListener("click", function () { doAct({ k: "draw", p: G.me }); });
    bPass.addEventListener("click", function () { doAct({ k: "pass", p: G.me }); });
    bUno.addEventListener("click", function () { doAct({ k: "uno", p: G.me }); });
  }

  /* --- 渲染 ----------------------------------------------------------- */
  const SEAT_YAW = { 0: 0, 1: -30, 2: 0, 3: 30 };
  const SEAT_SIZE = { 0: [52, 66], 1: [132, 166], 2: [100, 126], 3: [132, 166] };
  function renderSeats() {
    if (!refs || !G) return;
    for (let i = 0; i < 4; i++) {
      const relative = (i - G.me + 4) % 4;
      const p = refs.plates[relative];
      const nm = G.names[i] + (i === G.me && G.names[i] !== "我" ? "（我）" : "");
      const sz = SEAT_SIZE[relative];
      const key = nm + "|" + sz[0];
      if (p.key !== key) {
        p.key = key;
        p.name.textContent = nm;
        const u = avatarURL(G.names[i], i, SEAT_YAW[relative], sz[0], sz[1]);
        if (u) { p.img.src = u; p.img.alt = G.names[i]; p.img.style.display = ""; p.fb.style.display = "none"; }
        else { p.img.style.display = "none"; p.fb.style.display = ""; p.fb.textContent = G.names[i].slice(0, 1); }
      }
      p.cnt.textContent = G.st.hands[i].length + " 张";
      p.badge.hidden = !G.st.uno[i];
      p.root.classList.toggle("ub-active", G.st.turn === i && G.st.winner < 0);
      const fan = refs.fans[relative];
      if (fan) {
        const show = Math.min(6, Math.max(1, Math.ceil(G.st.hands[i].length / 3)));
        if (fan.dataset.n !== String(show)) {
          fan.dataset.n = show;
          fan.textContent = "";
          for (let k = 0; k < show; k++) fan.appendChild(cardBack("uc-f"));
        }
      }
    }
  }

  function renderTable() {
    const st = G.st;
    refs.topCard.textContent = "";
    const top = st.discard[st.discard.length - 1];
    if (top) refs.topCard.appendChild(cardEl(top, "uc-t"));
    refs.pile.textContent = "";
    for (let k = 0; k < Math.min(3, Math.max(0, st.discard.length - 1)); k++)
      refs.pile.appendChild(cardBack("uc-f"));
    refs.pile.style.display = st.discard.length > 1 ? "" : "none";
    refs.dir.classList.toggle("ub-ccw", st.dir === -1);
    refs.deck.textContent = "";
    for (let k = 0; k < 3; k++) refs.deck.appendChild(cardBack("uc-f"));
    refs.deckLab.textContent = "牌堆 " + st.deck.length;
    refs.stMode.textContent = G.mode === "solo" ? "单机对局 · 进行中"
      : G.mode === "host" ? "房主 · 进行中" : "房客 · 进行中";
    refs.stTurn.textContent = st.winner >= 0 ? "本局结束 · 共 " + G.moves + " 手"
      : "第 " + G.moves + " 手 · 轮到 " + G.names[st.turn] + (st.turn === G.me ? "（你）" : "");
    refs.stColor.textContent = "当前色 " + CN_COL[st.color];
    refs.stDir.textContent = st.dir === 1 ? "顺时针" : "逆时针";
    refs.stMove.textContent = "";
    refs.stMove.style.display = "none";
    refs.stDeck.textContent = "";
    refs.stDeck.style.display = "none";
    const evs = st.events.slice(-3).map(function (e) { return evLine(e); }).filter(Boolean);
    refs.ticker.textContent = evs.join(" · ");
  }
  function evLine(e) {
    const who = e.p == null ? "" : (G.names[e.p] || "P" + e.p);
    switch (e.t) {
      case "play": return who + " 出 " + cardName(e.card) + (e.card.c === "wild" ? "（定" + CN_COL[e.color] + "）" : "");
      case "draw": return who + " 摸 " + e.n + " 张";
      case "noPlay": return who + " 摸到的出不了";
      case "pass": return who + " 过牌";
      case "draw2": return who + " 罚摸 " + e.n + " 张并跳过";
      case "skip": return who + " 被跳过";
      case "reverse": return "方向反转";
      case "unoCall": return who + " 喊 UNO";
      case "uno": return who + " 剩一张（已申报）";
      case "unoPenalty": return who + " 没申报罚摸 " + e.n + " 张";
      case "win": return who + " 出完，赢下这局";
      default: return "";
    }
  }

  function renderHand() {
    const st = G.st;
    refs.hand.textContent = "";
    const hand = st.hands[G.me];
    const n = hand.length;
    const my = st.turn === G.me && st.winner < 0;
    hand.forEach(function (c, i) {
      const d = cardEl(c, "uc-h ub-hcard");
      const mid = (n - 1) / 2;
      const ang = (i - mid) * Math.min(8, 52 / Math.max(1, n));
      if (window.innerWidth <= 700) {
        d.style.left = "";
        d.style.transform = "";
      } else {
        d.style.left = "calc(50% + " + ((i - mid) * 52).toFixed(0) + "px)";
        d.style.transform = "rotate(" + ang.toFixed(1) + "deg)" + (G.sel === i ? " translateY(-30px)" : "");
      }
      const playable = my && R.canPlay(st, c);
      d.classList.toggle("ub-dim", my && !playable);
      d.classList.toggle("ub-sel", G.sel === i);
      if (my) d.addEventListener("click", function () {
        G.sel = G.sel === i ? -1 : i;
        renderHand();
        syncButtons();
      });
      refs.hand.appendChild(d);
    });
    syncButtons();
  }
  function syncButtons() {
    const st = G.st;
    const my = st.turn === G.me && st.winner < 0 && !G.over;
    const sel = G.sel >= 0 ? st.hands[G.me][G.sel] : null;
    refs.bPlay.disabled = !(my && sel && R.canPlay(st, sel));
    refs.bDraw.disabled = !(my && !st.drewThisTurn);
    refs.bPass.disabled = !(my && st.drewThisTurn && st.lockTo == null);
    refs.bUno.disabled = !(my && st.hands[G.me].length === 2 && !st.uno[G.me]);
  }
  function onPlay() {
    const st = G.st;
    const c = st.hands[G.me][G.sel];
    if (!c) return;
    if (c.c === "wild") {
      G.pendingWild = c.id;
      refs.colorPick.hidden = false;
      return;
    }
    const id = c.id;
    G.sel = -1;
    doAct({ k: "play", p: G.me, cardId: id, color: null });
  }
  function renderOver() {
    const st = G.st;
    if (st.winner < 0) { refs.over.hidden = true; G.overShown = false; return; }
    refs.over.hidden = false;
    if (G.overShown) return;
    G.overShown = true;
    refs.over.textContent = "";
    const box = el("div", "ub-over-box");
    box.appendChild(el("h3", null, G.names[st.winner] + " 赢下这局"));
    box.appendChild(el("p", null, "剩余手牌：" + st.hands.map(function (h, i) {
      return G.names[i] + " " + h.length + " 张";
    }).join("　")));
    if (G.mode !== "guest") {
      const again = btn("ub-btn ub-btn-play ub-btn-big", "再来一局");
      again.addEventListener("click", function () {
        if (G.mode === "solo") startSolo();
        else if (window.MPUnoNet) window.MPUnoNet.again();
      });
      box.appendChild(again);
    } else box.appendChild(el("p", null, "等待房主开始下一局"));
    refs.over.appendChild(box);
  }
  let flashTimer = 0;
  function flash(msg) {
    if (!refs) return;
    refs.ticker.textContent = "⚠ " + msg;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(renderTable, 1400);
  }
  let toastTimer = 0;
  function toast(msg) {
    if (!refs) return;
    refs.toast.textContent = msg;
    refs.toast.hidden = false;
    refs.toast.classList.remove("ub-fade");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      refs.toast.classList.add("ub-fade");
      setTimeout(function () { if (refs) refs.toast.hidden = true; }, 450);
    }, 2400);
  }

  function render() {
    if (!refs || !G) return;
    renderSeats();
    renderTable();
    renderHand();
    renderOver();
  }

  /* --- 开局入口 ------------------------------------------------------- */
  function startSolo() {
    let me = "我";
    try { me = localStorage.getItem("mpNickname") || "我"; } catch (e) { }
    newGame([me, "学霸姐", "算法哥", "老丁"], 0, "solo");
    refs.over.hidden = true;
    refs.colorPick.hidden = true;
    refs.start.hidden = true;
    render();
    toast("牌局已开始：你坐 1 号位，对手 " + G.names.slice(1).join(" / "));
    fetchMyLook();
    pump();
  }
  function mountStart() {
    const box = refs.start;
    box.textContent = "";
    box.classList.remove('ub-online');
    box.hidden = false;
    box.appendChild(el("h3", null, "UNO 牌桌"));
    box.appendChild(el("p", "ub-note",
      "四人对局：你 + 学霸姐 / 算法哥 / 老丁。3D 牌桌上牌面花色全可见：点自己的手牌选中再「出牌」；" +
      "万能牌会弹四色选择；剩两张时记得「喊 UNO」，不然罚摸两张。"));
    const row = el("div", "ub-start-row");
    const av = el("div", "ub-start-avs");
    ["我", "学霸姐", "算法哥", "老丁"].forEach(function (nm, i) {
      const u = avatarURL(nm, i, 0, 84, 106);
      const c = el("div", "ub-start-av");
      if (u) { const img = el("img"); img.src = u; c.appendChild(img); }
      c.appendChild(el("span", null, nm));
      av.appendChild(c);
    });
    row.appendChild(av);
    const b = btn("ub-btn ub-btn-play ub-btn-big", "开始对局");
    b.addEventListener("click", startSolo);
    row.appendChild(b);
    box.appendChild(row);
    const online = btn("ub-btn ub-btn-big", "联机房间");
    online.addEventListener("click", function () {
      if (window.MPUnoNet) window.MPUnoNet.openLobby();
    });
    row.appendChild(online);
    /* 3D 教室：三张红木圆桌，和斗地主同一间教室 */
    const threeD = btn("ub-btn ub-btn-big", "3D 教室（三张红木桌）");
    threeD.addEventListener("click", function () {
      if (window.MPUno && window.MPUno.open3D) window.MPUno.open3D();
      else window.open("/ddz3d/uno3d/", "_blank", "noopener");
    });
    row.appendChild(threeD);
  }

  const B = {
    mount: function (body) {
      root = body;
      buildShell(body);
      mountStart();
      if (window.MPUnoNet) window.MPUnoNet.bind(B, refs.start);
    },
    /* M7 联机：房主/房客把牌桌切到已有对局 */
    adopt: function (st, me, mode, names, seats) {
      const previous = G;
      G = { st: st, me: me, mode: mode, names: names.slice(), looks: seats ? seats.map(s => s && s.look) : [null, null, null, null], sel: -1, over: st.winner >= 0, seed: st.seed, moves: st.moves || 0, overShown: false };
      if (!refs) buildShell(root);
      refs.start.hidden = true;
      refs.over.hidden = st.winner < 0;
      render();
      if (!previous || previous.mode === "solo") fetchMyLook();
      pump();
    },
    state: function () { return G; },
    rerender: function () { render(); pump(); },
    showLobby: function () { if (refs) refs.start.hidden = false; },
    clear: function () { clearTimeout(aiTimer); G = null; if (refs) { refs.over.hidden = true; mountStart(); } },
    startSolo: startSolo,
    toast: toast
  };
  window.addEventListener("resize", function () { if (G) renderHand(); });
  window.MPUnoBoard = B;
})();
