/* =====================================================================
   fbwg/game.js —— 「森林冰火人 · 元素庙」游戏内核（M2–M4）
   只吃 fbwg.js 转发来的 fbwg:key 合成事件，不直接碰 DOM 按键仲裁；
   对外出口 window.MPFbwgBoard { mount, open, close, ver, state }。

   三关平台解谜：
     · 冰娃（WASD）怕岩浆，火娃（方向键）怕水，绿泥两个都怕；
     · 各自吃本属性宝石（可选，只影响结算星级）；
     · 两人**同时**站进各自的出口门才算过关 —— 一个人先到得等着。
   ===================================================================== */
(function () {
  "use strict";
  if (window.MPFbwgBoard) return;

  const T = 24, COLS = 28, ROWS = 15;
  const GRAV = 0.55, JUMP = -10.0, SPEED = 2.8, MAXFALL = 11;
  const BW = 12, BH = 20;

  /* 图例： # 实心  . 空  W 水  L 岩浆  G 绿泥
           i 冰娃出生  f 火娃出生  E 冰门  F 火门
           b 蓝宝石（冰）  r 红宝石（火） */
  const LEVELS = [
    {
      name: "初入庙门",
      hint: "冰娃走水路、火娃走火路，各自从两头进自己的门。",
      map: [
        "############################",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#....b.............r.......#",
        "#...####..........####.....#",
        "#..........................#",
        "#E......i.......f.......F..#",
        "###WWWW####GGGG####LLLL#####",
        "############################",
        "############################"
      ]
    },
    {
      name: "双桥",
      hint: "先跳上矮台，再上高台取宝石；别为了宝石掉进绿泥。",
      map: [
        "############################",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#.......b.....r............#",
        "#......####..####..........#",
        "#..........................#",
        "#..........................#",
        "#..####............####....#",
        "#..........................#",
        "#E.......i........f.....F..#",
        "###WWW#####GGGG#####LLL#####",
        "############################",
        "############################"
      ]
    },
    {
      name: "分流",
      hint: "水池和岩浆都比上一关宽，谁也别贪对方那颗宝石。",
      map: [
        "############################",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#....b.............r.......#",
        "#...####..........####.....#",
        "#..........................#",
        "#E......i.......f.......F..#",
        "##WWWWW###GGGGG###LLLLL#####",
        "############################",
        "############################"
      ]
    },
    {
      name: "镜池",
      hint: "这一关左右调了个个儿：冰娃往右、火娃往左，别走反了。",
      map: [
        "############################",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#.......b......r...........#",
        "#......####..####..........#",
        "#..........................#",
        "#....b.............r.......#",
        "#...####..........####.....#",
        "#..........................#",
        "#F......f.......i.......E..#",
        "###LLLL####GGGG####WWWW#####",
        "############################",
        "############################"
      ]
    },
    {
      name: "高台",
      hint: "宝石全在高处，先踩矮台再上高台；高台只有一块，两人轮流上。",
      map: [
        "############################",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#.........b...r............#",
        "#........######............#",
        "#..........................#",
        "#....b.............r.......#",
        "#...####..........####.....#",
        "#..........................#",
        "#E......i.......f.......F..#",
        "###WWWW####GGGG####LLLL#####",
        "############################",
        "############################"
      ]
    },
    {
      name: "长廊",
      hint: "一路窄水窄火交替，跳的时候别贪快，落点看清楚。",
      map: [
        "############################",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#....b.............r.......#",
        "#...####..........####.....#",
        "#..........................#",
        "#E.....i..........f.....F..#",
        "###WW####LL####WW####LL#####",
        "############################",
        "############################"
      ]
    },
    {
      name: "回廊",
      hint: "三层平台连续跳，宝石越往高处越难拿；别贪心，先保证能进门。",
      map: [
        "############################",
        "#..........................#",
        "#.........b.....r..........#",
        "#........####..####........#",
        "#..........................#",
        "#.....b..........r.........#",
        "#....####........####......#",
        "#..........................#",
        "#..b....................r..#",
        "#.####..................####",
        "#..........................#",
        "#E.....i..........f.....F..#",
        "###WW####LL####WW####LL#####",
        "############################",
        "############################"
      ]
    },
    {
      name: "双塔",
      hint: "左右两座高塔，冰娃火娃各爬一座；中间的绿泥过不去，别想着串门。",
      map: [
        "############################",
        "#..........................#",
        "#....b................r....#",
        "#...####............####...#",
        "#..........................#",
        "#..........................#",
        "#..b....................r..#",
        "#.####..................####",
        "#..........................#",
        "#..........................#",
        "#..........................#",
        "#E.....i..........f.....F..#",
        "###WWWW####GGGG####LLLL#####",
        "############################",
        "############################"
      ]
    }
  ];

  const PAL = {
    fire: { H: "#ff8b3d", h: "#ffd766", E: "#20242b", B: "#a83236", b: "#7c2428", L: "#5a1a1d" },
    ice:  { H: "#8fe3ff", h: "#e6fbff", E: "#20242b", B: "#2b6ea8", b: "#1d4d78", L: "#163a5a" }
  };
  const SPRITE = [
    "..HHHH..",
    ".HHHHHH.",
    ".HEHHEH.",
    ".HHHHHH.",
    "..BBBB..",
    ".BBBBBB.",
    ".BBBBBB.",
    "..BBBB..",
    "..L..L..",
    "..L..L.."
  ];

  /* --- 关卡解析 ------------------------------------------------------- */
  function parse(def) {
    const solid = [], haz = [], gems = [], doors = {};
    const spawns = {};
    for (let r = 0; r < ROWS; r++) {
      const row = def.map[r] || "";
      for (let c = 0; c < COLS; c++) {
        const ch = row[c] || ".";
        if (ch === "#") solid.push([c, r]);
        else if (ch === "W" || ch === "L" || ch === "G") haz.push({ c: c, r: r, t: ch });
        else if (ch === "b" || ch === "r") gems.push({ c: c, r: r, kind: ch === "b" ? "ice" : "fire", got: false });
        else if (ch === "i") spawns.ice = { x: c * T + (T - BW) / 2, y: r * T + T - BH };
        else if (ch === "f") spawns.fire = { x: c * T + (T - BW) / 2, y: r * T + T - BH };
        else if (ch === "E") doors.ice = { c: c, r: r };
        else if (ch === "F") doors.fire = { c: c, r: r };
      }
    }
    return { solid: solid, haz: haz, gems: gems, doors: doors, spawns: spawns, grid: def.map };
  }

  let LV = null;
  let solidSet = null;

  const S = {
    level: 0,
    phase: "play",          // play | win
    deaths: 0,
    t: 0,                   // 秒
    frame: 0,
    keys: {},
    ice: null, fire: null,
    gems: { ice: 0, fire: 0 },
    total: { ice: 0, fire: 0 },
    toastT: 0,
    atDoor: { ice: false, fire: false }
  };

  /* --- 联机（M5） ------------------------------------------------------
     约定：uid 小的控冰娃、uid 大的控火娃，两端各自算，不用服务端裁决；
     关卡跟着 uid 小的走（房主）。服务端只转发快照，不存不改。 */
  const NET = {
    on: false, partner: 0, local: "ice", reset: 0,
    lastRecv: 0, tick: 0, ignoreUntil: 0,
    rx: { seen: false, x: 0, y: 0, face: 1 }
  };
  function netMod() { return window.MPFbwgNet || null; }
  function netUid() { const n = netMod(); return n ? (n.uid() | 0) : 0; }
  function netMuted() { return Date.now() < NET.ignoreUntil; }
  function coop() { return NET.on && NET.partner > 0; }
  function myChar() { return NET.local === "fire" ? S.fire : S.ice; }
  function otherChar() { return NET.local === "fire" ? S.ice : S.fire; }
  function gemIdx(kind) {
    const out = [];
    for (let i = 0; i < LV.gems.length; i++)
      if (LV.gems[i].kind === kind && LV.gems[i].got) out.push(i);
    return out;
  }

  function mkChar(kind, sp) {
    return { kind: kind, x: sp.x, y: sp.y, vx: 0, vy: 0, g: false, face: 1, spawn: sp };
  }

  function loadLevel(i) {
    S.level = Math.max(0, Math.min(LEVELS.length - 1, i));
    LV = parse(LEVELS[S.level]);
    solidSet = Object.create(null);
    for (let k = 0; k < LV.solid.length; k++) solidSet[LV.solid[k][0] + "," + LV.solid[k][1]] = 1;
    S.ice = mkChar("ice", LV.spawns.ice);
    S.fire = mkChar("fire", LV.spawns.fire);
    S.deaths = 0; S.t = 0; S.phase = "play";
    S.gems = { ice: 0, fire: 0 };
    S.total = { ice: 0, fire: 0 };
    for (let k = 0; k < LV.gems.length; k++) S.total[LV.gems[k].kind]++;
    S.atDoor = { ice: false, fire: false };
    S.keys = {};
    paintChips();
    paintResult();
  }

  /* --- 物理：单轴扫掠，先横后竖 --------------------------------------- */
  function solidAt(px, py) {
    const c = Math.floor(px / T), r = Math.floor(py / T);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true;
    return !!solidSet[c + "," + r];
  }
  function moveChar(ch) {
    ch.x += ch.vx;
    if (ch.vx > 0) {
      if (solidAt(ch.x + BW, ch.y + 1) || solidAt(ch.x + BW, ch.y + BH - 1)) {
        ch.x = Math.floor((ch.x + BW) / T) * T - BW - 0.01; ch.vx = 0;
      }
    } else if (ch.vx < 0) {
      if (solidAt(ch.x, ch.y + 1) || solidAt(ch.x, ch.y + BH - 1)) {
        ch.x = (Math.floor(ch.x / T) + 1) * T + 0.01; ch.vx = 0;
      }
    }
    ch.y += ch.vy;
    ch.g = false;
    if (ch.vy > 0) {
      if (solidAt(ch.x + 1, ch.y + BH) || solidAt(ch.x + BW - 1, ch.y + BH)) {
        ch.y = Math.floor((ch.y + BH) / T) * T - BH - 0.01; ch.vy = 0; ch.g = true;
      }
    } else if (ch.vy < 0) {
      if (solidAt(ch.x + 1, ch.y) || solidAt(ch.x + BW - 1, ch.y)) {
        ch.y = (Math.floor(ch.y / T) + 1) * T + 0.01; ch.vy = 0;
      }
    }
    if (ch.y > ROWS * T) { ch.y = ch.spawn.y; ch.x = ch.spawn.x; ch.vy = 0; }
  }
  function hazAt(ch) {
    const cx = ch.x + BW / 2, fy = ch.y + BH - 3;
    for (let i = 0; i < LV.haz.length; i++) {
      const h = LV.haz[i];
      if (cx >= h.c * T && cx < h.c * T + T && fy >= h.r * T && fy < h.r * T + T) return h.t;
    }
    return null;
  }
  function kills(kind, t) {
    if (t === "G") return true;
    if (t === "W") return kind === "fire";
    if (t === "L") return kind === "ice";
    return false;
  }
  const DIE_MSG = {
    W: "火娃踩进水里，滋——灭了！回出生点。",
    L: "冰娃趟进岩浆，化成了水蒸气！回出生点。",
    G: "绿泥双杀！谁踩进去都得回出生点。"
  };
  function tileOf(ch) {
    const c = Math.floor((ch.x + BW / 2) / T);
    const r = Math.floor((ch.y + BH - 1) / T);
    const row = LV.grid[r] || "";
    return { c: c, r: r, ch: row[c] || "." };
  }
  function atOwnDoor(ch) {
    const d = LV.doors[ch.kind];
    if (!d) return false;
    const t = tileOf(ch);
    return t.c === d.c && t.r === d.r;
  }

  /* --- 输入 ----------------------------------------------------------- */
  window.addEventListener("fbwg:key", function (e) {
    S.keys[e.detail.k] = e.detail.down;
    if (e.detail.down && e.detail.k === "r") restartLevel();
  });
  function restartLevel() {
    if (NET.on) NET.reset = Date.now();
    loadLevel(S.level);
    toast("本关重开");
  }

  /* --- 更新 ----------------------------------------------------------- */
  function updateOnce() {
    if (S.phase !== "play") return;
    S.frame++;
    const K = S.keys;
    const ctl = [
      [S.ice, K["a"], K["d"], K["w"]],
      [S.fire, K["arrowleft"], K["arrowright"], K["arrowup"]]
    ];
    for (let i = 0; i < 2; i++) {
      const ch = ctl[i][0];
      if (coop() && ch.kind !== NET.local) continue;   // 对面那只娃由网络驱动
      ch.vx = (ctl[i][2] ? SPEED : 0) - (ctl[i][1] ? SPEED : 0);
      if (ch.vx > 0) ch.face = 1; else if (ch.vx < 0) ch.face = -1;
      if (ctl[i][3] && ch.g) { ch.vy = JUMP; ch.g = false; }
      ch.vy = Math.min(MAXFALL, ch.vy + GRAV);
      moveChar(ch);
      const h = hazAt(ch);
      if (h && kills(ch.kind, h)) {
        S.deaths++;
        toast(DIE_MSG[h]);
        ch.x = ch.spawn.x; ch.y = ch.spawn.y; ch.vx = 0; ch.vy = 0;
      }
    }
    /* 对面的娃：位置来自网络，这里只做平滑跟随，不跑本地物理 */
    if (coop() && NET.rx.seen) {
      const rc = otherChar(), R = NET.rx;
      rc.x += (R.x - rc.x) * 0.4;
      rc.y += (R.y - rc.y) * 0.4;
      rc.face = R.face;
      rc.vx = 0; rc.vy = 0;
    }
    /* 宝石 */
    for (let i = 0; i < LV.gems.length; i++) {
      const gm = LV.gems[i];
      if (gm.got) continue;
      if (coop() && gm.kind !== NET.local) continue;   // 别人那颗由他自己收
      const owner = gm.kind === "ice" ? S.ice : S.fire;
      const gx = gm.c * T + T / 2, gy = gm.r * T + T / 2;
      if (Math.abs(owner.x + BW / 2 - gx) < 12 && Math.abs(owner.y + BH / 2 - gy) < 16) {
        gm.got = true; S.gems[gm.kind]++;
        toast(gm.kind === "ice" ? "冰娃收到一颗蓝宝石" : "火娃收到一颗红宝石");
      }
    }
    if (coop()) {
      /* 自己这只娃的门口标记本地算；对面那只的由 chat 快照捎过来 */
      S.atDoor[NET.local] = atOwnDoor(myChar());
    } else {
      S.atDoor.ice = atOwnDoor(S.ice);
      S.atDoor.fire = atOwnDoor(S.fire);
    }
    if (S.atDoor.ice && S.atDoor.fire) finish();
  }
  function finish() {
    S.phase = "win";
    const total = S.total.ice + S.total.fire;
    const got = S.gems.ice + S.gems.fire;
    toast("两人都进门了！");
    paintResult(total, got);
  }

  /* --- 联机收发 ------------------------------------------------------- */
  function sendState() {
    const n = netMod();
    if (!n || !n.online()) return;
    const ch = myChar();
    n.send({
      level: S.level, t: +S.t.toFixed(1), reset: NET.reset,
      self: { kind: NET.local, x: Math.round(ch.x * 10) / 10, y: Math.round(ch.y * 10) / 10, face: ch.face },
      gems: gemIdx(NET.local), door: !!S.atDoor[NET.local],
      join: coop() ? 0 : 1
    });
  }
  function onNet(m) {
    if (!m || (m.type && m.type !== "fbwg.state")) return;
    if (netMuted()) return;                                  // 主动退出后的冷静期
    const from = m.from | 0, me = netUid();
    if (!from || !me || from === me) return;
    if (!(window.MPFbwg && window.MPFbwg.open)) return;     // 面板没开就不理
    const hostMe = me < from;
    if (!NET.on) {
      NET.on = true;
      NET.local = hostMe ? "ice" : "fire";
      NET.partner = from;
      NET.rx.seen = false;
      toast("同伴来了：你控" + (hostMe ? "冰娃" : "火娃"));
      paintNet();
      return;
    }
    NET.partner = from;
    NET.lastRecv = Date.now();
    NET.local = hostMe ? "ice" : "fire";
    /* 关卡跟房主（uid 小的）走 */
    if (!hostMe && typeof m.level === "number" && m.level !== S.level) { loadLevel(m.level); return; }
    if (!hostMe && typeof m.reset === "number" && m.reset > NET.reset) {
      NET.reset = m.reset; loadLevel(S.level); return;
    }
    if (typeof m.level === "number" && m.level !== S.level) return;
    const rcKind = NET.local === "ice" ? "fire" : "ice";
    if (m.self && m.self.kind === rcKind) {
      NET.rx.seen = true;
      NET.rx.x = Number(m.self.x) || 0;
      NET.rx.y = Number(m.self.y) || 0;
      NET.rx.face = m.self.face === -1 ? -1 : 1;
      S.atDoor[rcKind] = !!m.door;
      if (Array.isArray(m.gems)) {
        for (let i = 0; i < m.gems.length; i++) {
          const gm = LV.gems[m.gems[i] | 0];
          if (gm && gm.kind === rcKind && !gm.got) { gm.got = true; S.gems[rcKind]++; }
        }
      }
    }
  }
  function netTick() {
    if (!netMod()) return;
    if (netMuted()) return;                                  // 冷静期内不发也不收
    NET.tick++;
    if (NET.tick % 30 === 0) paintNet();
    if (coop()) {
      if (NET.tick % 6 === 0) sendState();                  // 约 10 Hz
      if (Date.now() - NET.lastRecv > 4000) {
        NET.partner = 0; NET.rx.seen = false;
        toast("同伴掉线了，先单人双控");
        paintNet();
      }
    } else if (NET.tick % 60 === 0) {
      sendState();                                          // 单人时 1 Hz 打个招呼
    }
  }

  /* --- 渲染 ----------------------------------------------------------- */
  let cv = null, g2 = null, toastEl = null, resultEl = null, chipsEl = null, netBtn = null;
  let hud = {}, loop = 0, wasOpen = false, lastT = 0, lastNow = 0;

  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.remove("fw-fade");
    S.toastT = 150;
  }

  function drawChar(ch) {
    const pal = PAL[ch.kind], walking = Math.abs(ch.vx) > 0.1 && ch.g;
    const lift = walking && (Math.floor(S.frame / 7) % 2 === 0) ? 1 : 0;
    const bx = Math.round(ch.x + (T - BW) / 2 - 2);
    for (let r = 0; r < SPRITE.length; r++) {
      const row = SPRITE[r];
      for (let c = 0; c < 8; c++) {
        const px = row[ch.face === 1 ? c : 7 - c];
        if (px === ".") continue;
        let dy = r * 2;
        if (r >= 8 && lift && c >= 2 && c <= 3) dy -= 2;
        g2.fillStyle = pal[px] || "#fff";
        g2.fillRect(bx + c * 2, Math.round(ch.y) + dy, 2, 2);
      }
    }
    /* 站在自己门口时脚下亮一圈 */
    if (S.atDoor[ch.kind]) {
      g2.fillStyle = ch.kind === "fire" ? "rgba(255,139,61,.45)" : "rgba(143,227,255,.45)";
      g2.fillRect(Math.round(ch.x) - 2, Math.round(ch.y) + BH - 2, BW + 4, 3);
    }
  }

  function drawTile(c, r, ch) {
    const x = c * T, y = r * T;
    if (ch === "#") {
      g2.fillStyle = "#4a4038"; g2.fillRect(x, y, T, T);
      g2.fillStyle = "#5d5147"; g2.fillRect(x, y, T, 3);
      g2.fillStyle = "#372f28"; g2.fillRect(x, y + T - 3, T, 3);
      g2.fillStyle = "#3d352d"; g2.fillRect(x + 4, y + 8, 6, 4); g2.fillRect(x + 14, y + 14, 6, 4);
    } else if (ch === "W") {
      g2.fillStyle = "#1d4d78"; g2.fillRect(x, y, T, T);
      g2.fillStyle = "#3f8fd0"; g2.fillRect(x, y + ((S.frame / 6 | 0) % 2) * 2, T, 3);
      g2.fillStyle = "#8fd8ff"; g2.fillRect(x + 4, y + 6, 6, 1);
    } else if (ch === "L") {
      g2.fillStyle = "#7c2428"; g2.fillRect(x, y, T, T);
      g2.fillStyle = "#ff8b3d"; g2.fillRect(x, y + ((S.frame / 5 | 0) % 2) * 2, T, 3);
      g2.fillStyle = "#ffd766"; g2.fillRect(x + 6, y + 2, 4, 2);
    } else if (ch === "G") {
      g2.fillStyle = "#2f5d23"; g2.fillRect(x, y, T, T);
      g2.fillStyle = "#69b32c"; g2.fillRect(x, y + ((S.frame / 7 | 0) % 2) * 2, T, 3);
      g2.fillStyle = "#9fe05a"; g2.fillRect(x + 10, y + 4, 3, 3);
    }
  }

  function drawGem(gm) {
    if (gm.got) return;
    const cx = gm.c * T + T / 2, cy = gm.r * T + T / 2 + Math.round(Math.sin((S.frame + gm.c * 8) / 14) * 1.5);
    const main = gm.kind === "ice" ? "#5fc8ff" : "#ff6b5a";
    const lite = gm.kind === "ice" ? "#d7f6ff" : "#ffd766";
    for (let i = 0; i < 4; i++) {
      const w = 6 - i * 2;
      g2.fillStyle = i === 0 ? lite : main;
      g2.fillRect(cx - w / 2, cy - 4 + i * 2, w, 2);
      g2.fillRect(cx - w / 2, cy + 4 - i * 2, w, 2);
    }
    g2.fillStyle = "rgba(255,255,255,.7)";
    g2.fillRect(cx - 2, cy - 2, 2, 2);
  }

  function drawDoor(kind) {
    const d = LV.doors[kind];
    if (!d) return;
    const x = d.c * T, base = d.r * T + T, top = base - 44;
    const frame = kind === "fire" ? "#a83236" : "#2b6ea8";
    const glow = kind === "fire" ? "rgba(255,139,61," : "rgba(143,227,255,";
    const open = S.atDoor[kind];
    g2.fillStyle = "#3a3f47";
    g2.fillRect(x + 1, top, 22, 44);
    g2.fillStyle = "#12161c";
    g2.fillRect(x + 3, top + 3, 18, 41);
    g2.fillStyle = glow + (open ? ".55)" : ".28)");
    g2.fillRect(x + 4, top + 5, 16, 39);
    g2.fillStyle = frame;
    g2.fillRect(x + 1, top, 22, 3);
    g2.fillRect(x + 1, top, 3, 44);
    g2.fillRect(x + 20, top, 3, 44);
    g2.fillStyle = "#e8c33a";
    g2.fillRect(x + 19, top + 24, 2, 3);
  }

  function render() {
    g2.fillStyle = "#0d1117"; g2.fillRect(0, 0, cv.width, cv.height);
    g2.fillStyle = "#161c26";
    for (let y = 0; y < cv.height; y += 12) g2.fillRect(0, y, cv.width, 1);
    drawDoor("ice"); drawDoor("fire");
    for (let r = 0; r < ROWS; r++) {
      const row = LV.grid[r] || "";
      for (let c = 0; c < COLS; c++) {
        const ch = row[c] || ".";
        if (ch !== ".") drawTile(c, r, ch);
      }
    }
    for (let i = 0; i < LV.gems.length; i++) drawGem(LV.gems[i]);
    drawChar(S.ice); drawChar(S.fire);
  }

  function step() {
    const open = window.MPFbwg && window.MPFbwg.open;
    if (!open) { wasOpen = false; lastT = 0; return; }
    if (!wasOpen) { wasOpen = true; S.keys = {}; lastT = 0; lastNow = 0; }
    const now = performance.now();
    const n = lastT ? Math.min(40, Math.max(1, Math.round((now - lastT) / 16))) : 1;
    lastT = now;
    if (S.phase === "play") {
      if (lastNow) S.t += Math.min(0.2, (now - lastNow) / 1000);
      lastNow = now;
    }
    for (let s = 0; s < n; s++) updateOnce();
    netTick();
    if (S.toastT > 0 && --S.toastT === 0 && toastEl) toastEl.classList.add("fw-fade");
    paintHud();
    render();
  }

  /* --- HUD / 选关 / 结算（DOM 层） ------------------------------------ */
  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function paintHud() {
    if (!hud.level) return;
    hud.level.textContent = "第 " + (S.level + 1) + " 关 · " + LEVELS[S.level].name;
    hud.timer.textContent = "用时 " + S.t.toFixed(1) + " 秒";
    hud.dead.textContent = "死亡 " + S.deaths + " 次";
    hud.gem.textContent = "宝石 " + (S.gems.ice + S.gems.fire) + "/" + (S.total.ice + S.total.fire);
    if (coop()) {
      hud.ice.textContent = NET.local === "ice" ? "你控冰娃（WASD）" : "冰娃：同伴";
      hud.fire.textContent = NET.local === "fire" ? "你控火娃（方向键）" : "火娃：同伴";
    } else {
      hud.ice.textContent = "冰娃 WASD · 怕岩浆";
      hud.fire.textContent = "火娃 方向键 · 怕水";
    }
  }
  function paintNet() {
    if (!netBtn) return;
    const n = netMod();
    const on = !!(n && n.online());
    netBtn.disabled = !on;
    netBtn.classList.toggle("on", NET.on);
    netBtn.textContent = !on ? "联机不可用"
      : !NET.on ? "联机双人"
      : coop() ? "同玩中 · 点此退出"
      : "等同伴…";
  }
  function toggleNet() {
    const n = netMod();
    if (!n || !n.online()) { toast("没连上大厅，只能单人双控"); return; }
    NET.on = !NET.on;
    NET.partner = 0; NET.rx.seen = false; NET.tick = 0;
    if (NET.on) {
      NET.ignoreUntil = 0;
      toast("已开联机：同场景的同伴打开这个游戏会自动加入");
      sendState();
    } else {
      /* 主动退出要停一会儿：同伴 4 秒收不到快照就退回单人双控，
         自己这两分钟也不再被对方的快照自动拉回联机。 */
      NET.ignoreUntil = Date.now() + 120000;
      toast("已关联机：回到单人双控");
    }
    paintNet();
  }
  function paintChips() {
    if (!chipsEl) return;
    chipsEl.textContent = "";
    for (let i = 0; i < LEVELS.length; i++) {
      const b = el("button", "fw-lv" + (i === S.level ? " on" : ""), String(i + 1));
      b.type = "button";
      b.title = LEVELS[i].name;
      b.style.pointerEvents = "auto";
      b.onclick = function () {
        if (window.MPFbwg && window.MPFbwg.open) { loadLevel(i); toast(LEVELS[i].hint); }
      };
      chipsEl.appendChild(b);
    }
  }
  function paintResult(total, got) {
    if (!resultEl) return;
    if (S.phase !== "win") { resultEl.hidden = true; resultEl.textContent = ""; return; }
    resultEl.hidden = false;
    resultEl.textContent = "";
    const box = el("div", "fw-win-box");
    box.appendChild(el("h3", null, "第 " + (S.level + 1) + " 关 · " + LEVELS[S.level].name + " 通过"));
    const stars = total === 0 ? 3 : got === total ? 3 : got >= Math.ceil(total / 2) ? 2 : 1;
    box.appendChild(el("p", "fw-win-star", "★".repeat(stars) + "☆".repeat(3 - stars)));
    box.appendChild(el("p", null, "用时 " + S.t.toFixed(1) + " 秒 · 死亡 " + S.deaths + " 次 · 宝石 " + got + "/" + total));
    const row = el("div", "fw-win-btns");
    if (S.level < LEVELS.length - 1) {
      const nx = el("button", "fw-btn main", "下一关");
      nx.type = "button";
      nx.style.pointerEvents = "auto";
      nx.onclick = function () {
        console.log('[fbwg] 点击下一关, 当前:', S.level, '目标:', S.level + 1);
        loadLevel(S.level + 1);
      };
      row.appendChild(nx);
    } else {
      const all = el("button", "fw-btn main", "再玩一遍");
      all.type = "button";
      all.style.pointerEvents = "auto";
      all.onclick = function () {
        console.log('[fbwg] 点击再玩一遍');
        loadLevel(0);
      };
      row.appendChild(all);
    }
    const again = el("button", "fw-btn", "重玩本关");
    again.type = "button";
    again.style.pointerEvents = "auto";
    again.onclick = function () {
      console.log('[fbwg] 点击重玩本关:', S.level);
      loadLevel(S.level);
    };
    const pick = el("button", "fw-btn", "选关");
    pick.type = "button";
    pick.style.pointerEvents = "auto";
    pick.onclick = function () {
      console.log('[fbwg] 点击选关');
      loadLevel(0);
    };
    row.appendChild(again); row.appendChild(pick);
    box.appendChild(row);
    resultEl.appendChild(box);
  }

  /* --- 挂载 ----------------------------------------------------------- */
  function mount(body) {
    body.textContent = "";
    const stage = el("div", "fw-stage");
    cv = document.createElement("canvas");
    cv.width = COLS * T; cv.height = ROWS * T;
    cv.style.maxWidth = "100%"; cv.style.maxHeight = "100%";
    g2 = cv.getContext("2d");
    g2.imageSmoothingEnabled = false;
    stage.appendChild(cv);

    resultEl = el("div", "fw-result");
    resultEl.hidden = true;
    stage.appendChild(resultEl);
    body.appendChild(stage);

    hud.wrap = el("div", "fw-hud");
    hud.level = el("span", "fw-chip"); hud.timer = el("span", "fw-chip");
    hud.dead = el("span", "fw-chip"); hud.gem = el("span", "fw-chip");
    hud.ice = el("span", "fw-chip ice"); hud.fire = el("span", "fw-chip fire");
    hud.wrap.appendChild(hud.level); hud.wrap.appendChild(hud.timer);
    hud.wrap.appendChild(hud.dead); hud.wrap.appendChild(hud.gem);
    hud.wrap.appendChild(hud.ice); hud.wrap.appendChild(hud.fire);
    body.appendChild(hud.wrap);

    chipsEl = el("div", "fw-chips");
    const foot = el("div", "fw-levels");
    foot.appendChild(chipsEl);
    netBtn = el("button", "fw-net", "联机双人");
    netBtn.type = "button";
    netBtn.style.pointerEvents = "auto";
    netBtn.onclick = toggleNet;
    foot.appendChild(netBtn);
    body.appendChild(foot);

    toastEl = el("div", "fw-toast", LEVELS[0].hint);
    body.appendChild(toastEl);

    loadLevel(0);
    if (window.MPFbwgNet && window.MPFbwgNet.onMessage) window.MPFbwgNet.onMessage(onNet);
    paintNet();
    if (!loop) loop = setInterval(step, 16);
  }

  window.MPFbwgBoard = {
    ver: "20261113-fbwg4",
    mount: mount,
    state: S,
    open: function () { S.keys = {}; wasOpen = false; toast(LEVELS[S.level].hint); },
    close: function () { S.keys = {}; wasOpen = false; }
  };
})();
