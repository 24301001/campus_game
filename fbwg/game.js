/* =====================================================================
   fbwg/game.js —— 「森林冰火人 · 元素庙」游戏内核
   只吃 fbwg.js 转发来的 fbwg:key 合成事件，不直接碰 DOM 按键仲裁；
   对外出口 window.MPFbwgBoard { mount, open, close, ver, state }。

   平台解谜（参照真实森林冰火人系列的机制递进）：
     · 冰娃（WASD）怕岩浆，火娃（方向键）怕水，绿泥两个都怕；
     · 木箱（O）可推、可站、能填进液体当桥；
     · 机关按钮（x/y/z）踩住或压住时打开对应机关门（X/Y/Z），
       「latch」关卡里门一旦打开就永久解锁；
     · 移动平台（movers）按关卡时间往返，站上去会被带着走；
     · 各自吃本属性宝石（只影响结算星级）；
     · 两人**同时**站进各自的出口门才算过关。
   联机：uid 小的控冰娃当房主，关卡/木箱/机关门由房主裁决并随快照下发；
   移动平台是关卡时间的确定函数，两端共用房主时钟。
   ===================================================================== */
(function () {
  "use strict";
  if (window.MPFbwgBoard) return;

  const T = 24, COLS = 40, ROWS = 30;
  const GRAV = 0.55, JUMP = -10.0, SPEED = 2.8, MAXFALL = 11;
  const BW = 12, BH = 20;
  const BOX = 20, MOVER_H = 10;

  const LEVELS = [
    {"name":"神庙初见","hint":"踩左侧拉杆升起升降梯，上到上层石台；把石箱推下右侧、压住紫色按钮打开门闸。绿泥两人都不能碰。","map":["########################################","#......................................#","#......................................#","#......................................#","#...........................############","#...........................Z..........#","#......b....................Z....F..E..#","#.....####...............###############","#......................................#","#..........r........O.....b............#","#.........####...############..........#","#......................................#","#............................z.........#","#..........................#######.....#","#......................................#","#.r....................................#","#......................................#","#####..................................#","#......................................#","#.########.......##############........#","#................#.....................#","#........b.......#.....................#","#....#########.........................#","#..............................b.......#","####....................GGGGGGG........#","#......................#########.......#","#.####.................................#","#....................r......b..........#","#......f.i.........LLLLL..WWWWWW.......#","########################################"],"latch":true,"movers":[],"lplats":[{"c":14,"r":22,"w":3,"dist":-12,"speed":58,"style":"lift","shaft":12,"g":"a"}],"levers":[{"c":12,"r":21,"g":"a"}],"seesaws":[]},
    {"name":"双链吊桥","hint":"中央双吊链一上一下通向井底；右侧升降台由底层拉杆控制，可上到石桥与箱子高台。蓝门闸由紫钮开锁。","map":["########################################","#......................................#","#......................................#","#......................................#","#......................................#","#.......b.......r...r..................#","#......................................#","#.......f.i..LLLLLL....WWWWWW..........#","#.....############################.....#","#......................................#","#......................................#","#......................................#","#b.............................r.......#","########...............................#","#......................................#","#..............................#####...#","#..........x...........................#","#.......######............r............#","#........................#####.........#","#...E.X................................#","#########......b.......................#","#......................................#","#...r....###.............r.............#","#..F...................................#","#########..............................#","#.................................r....#","#................................#######","#.....b.........b...r..................#","#..WWWWWWWW.......LLLLLL....WWWWWWWW...#","########################################"],"latch":true,"movers":[{"c":14,"r":18,"w":4,"axis":"y","dist":8,"speed":26,"phase":0,"style":"chain","chain":{"c":15,"r":8}},{"c":24,"r":20,"w":4,"axis":"y","dist":6,"speed":26,"phase":1,"style":"chain","chain":{"c":26,"r":18}}],"lplats":[{"c":30,"r":26,"w":2,"dist":-8,"speed":34,"style":"lift","shaft":8,"g":"b"}],"levers":[{"c":36,"r":25,"g":"b"}],"seesaws":[]},
    {"name":"机关重门","hint":"两块紫色按钮分别开两道门闸；中层自动升降台从井口升到断桥带，再乘吊链上高层。绿酸两人都不能碰。","map":["########################################","#......................................#","#......................................#","#......................................#","#......................................#","#.F..E.XY..............................#","############...........................#","#...........###........................#","#......................................#","#......................................#","#..............###.....................#","#......................................#","#...........b.........b....r......r....#","#..........###..................####...#","#.............####.....................#","#.b.........br.....b.................r.#","#...GGGGGGG...............GGGGGGGGGG...#","#################.......################","#......................................#","#......................................#","#.......x......................y.......#","#....##############################....#","#......................................#","#......................................#","#####..............................#####","#......................................#","#.####............................####.#","#.........b...b...........r..r.........#","#.f.i...WWWWWWWWW.......LLLLLLLL.......#","########################################"],"latch":true,"movers":[{"c":21,"r":13,"w":3,"axis":"y","dist":3,"speed":24,"phase":1,"style":"chain","chain":{"c":22,"r":0}},{"c":25,"r":13,"w":4,"axis":"y","dist":2,"speed":24,"phase":0,"style":"chain","chain":{"c":26,"r":0}},{"c":19,"r":20,"w":2,"axis":"y","dist":-3,"speed":22,"phase":0,"style":"grate"}],"lplats":[],"levers":[],"seesaws":[]},
    {"name":"镜廊双梯","hint":"左右格栅升降梯沿光柱上下，光束里悬着宝石；中央石柱把红蓝门隔开，各走各的侧梯。","map":["########################################","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#.................####.................#","#.................####.................#","#b................####...............r.#","###.............#########............###","#.................####.................#","#...b.............####.............r...#","#.........LLLLL...####..WWWWW..........#","#...b.....######..####..######.....r...#","#.................####.................#","#...b.............####.............r...#","#...........F....######....E...........#","#........#####################.........#","#......................................#","#.....####....................####.....#","#......r..r..................b..b......#","#.f..LLLLLLLL..............WWWWWWWW..i.#","########################################"],"movers":[{"c":3,"r":23,"w":4,"axis":"y","dist":-7,"speed":20,"phase":0,"style":"grate"},{"c":33,"r":23,"w":4,"axis":"y","dist":-7,"speed":20,"phase":1,"style":"grate"}],"lplats":[],"levers":[],"seesaws":[]},
    {"name":"地宫长廊","hint":"右下蓝拉杆升起跨酸木桥；门廊紫钮开启门闸，东侧台角可直接跃上门廊。下降途中乘吊链可捡宝石。","map":["########################################","#......................................#","#......................................#","#......................................#","#.................................b....#","#....................................i.#","#...............................########","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#................................b.....#","#...............................####...#","#......................................#","#......................................#","#................................b.....#","#..............................######..#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#.r.......r............................#","#....F..E..Xx.........................b#","#.###########....................#######","#....r.................b...............#","#fLLLLLLL.......GGGGGGGGGGGGGGG........#","########################################"],"latch":true,"movers":[{"c":36,"r":15,"w":3,"axis":"y","dist":3,"speed":24,"phase":0,"style":"chain","chain":{"c":37,"r":6}}],"lplats":[{"c":16,"r":29,"w":15,"dist":-1,"speed":26,"style":"plank","g":"b"}],"levers":[{"c":36,"r":25,"g":"b"}],"seesaws":[]},
    {"name":"双门金梯","hint":"两座金梯从门廊降到井底；从上层断口跳到梯顶可直接翻上门台。绿钮升水桥、黄钮升火桥，井底散落着宝石。","map":["########################################","#......................................#","#......................................#","#......................................#","#.f..i.................................#","#########....b.....r....b..............#","#......................................#","#.........##################...........#","#................###...................#","#................###...................#","#................###...................#","#.............F..###..E................#","#.........#######...#######............#","#...............................r......#","#.............................#####....#","#......................................#","#......................................#","#............................#####.....#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#...........b...........r......b.......#","#.........WWWWWWc...dLLLLLL............#","########################################"],"latch":true,"movers":[{"c":8,"r":26,"w":2,"axis":"y","dist":-12,"speed":32,"phase":0,"style":"grate"},{"c":27,"r":26,"w":2,"axis":"y","dist":-12,"speed":32,"phase":1,"style":"grate"}],"lplats":[{"c":10,"r":29,"w":6,"dist":-1,"speed":26,"style":"plank","g":"c"},{"c":21,"r":29,"w":6,"dist":-1,"speed":26,"style":"plank","g":"d"}],"levers":[{"c":16,"r":28,"g":"c"},{"c":20,"r":28,"g":"d"}],"seesaws":[]},
    {"name":"吊链中厅","hint":"中央石阶上到平台，等顶部吊链小车滑到脚边再上去；平台两侧拉杆把抽拉桥放下，直通两边门台。","map":["########################################","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#...b.......b.................r....r...#","#.#####..........................#####.#","#......................................#","#...E...............ab..........F......#","#..#####..........######......#####....#","#......................................#","#......................................#","#...............####...................#","#......................................#","#......................................#","#...................####...............#","#...r...r.......................b..b...#","#.LLLLLLLLL.......f...i.......WWWWWWWW.#","########################################"],"movers":[{"c":8,"r":18,"w":4,"axis":"x","dist":18,"speed":30,"phase":0,"style":"trolley","chain":{"c":10,"r":3}}],"lplats":[{"c":8,"r":25,"w":10,"dist":-5,"speed":30,"style":"plank","g":"a"},{"c":24,"r":25,"w":6,"dist":-5,"speed":30,"style":"plank","g":"b"}],"levers":[{"c":20,"r":19,"g":"a"},{"c":21,"r":19,"g":"b"}],"seesaws":[]},
    {"name":"终局双门","hint":"上层跷跷板通往红门，蓝门在下层；两块紫钮各开一道门闸，箱子压住门边按钮更稳。吊链可下到酸沟边捡宝石。","map":["########################################","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#......................................#","#..........................b...........#","#..........................#######.....#","#.xf..i...O.z.....................X..F.#","#.#############...................######","#......................................#","#......................................#","#........b.......r.....................#","#.......#####..........................#","#...b........................#####.....#","#.........................b.......Z.E..#","#.......................####......######","#......................................#","#......................................#","#...........................####.r.....#","#.......r..............................#","#.............GGGGGGGGGGGGGGGGG........#","########################################"],"latch":true,"movers":[{"c":3,"r":19,"w":4,"axis":"y","dist":4,"speed":22,"phase":0,"style":"chain","chain":{"c":5,"r":16}},{"c":16,"r":20,"w":4,"axis":"y","dist":6,"speed":22,"phase":0,"style":"chain","chain":{"c":18,"r":0}}],"lplats":[],"levers":[],"seesaws":[{"c":20,"r":14,"len":10}]}
  ];

  const BTN_GATE = { x: "X", y: "Y", z: "Z" };

  /* --- 关卡解析 ------------------------------------------------------- */
  function parse(def) {
    const solid = [], haz = [], gems = [], doors = {}, buttons = [], gates = [];
    const spawns = {}, boxes = [];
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
        else if (ch === "O") {
          const bx = c * T + (T - BOX) / 2, by = r * T + T - BOX;
          boxes.push({ x: bx, y: by, sx: bx, sy: by, vx: 0, vy: 0, dx: 0, dy: 0 });
        }
        else if (BTN_GATE[ch]) buttons.push({ c: c, r: r, k: ch, on: false });
        else if (ch === "X" || ch === "Y" || ch === "Z") gates.push({ c: c, r: r, k: ch, open: false });
      }
    }
    const movers = (def.movers || []).map(function (m) {
      return { bx: m.c * T, by: m.r * T, w: m.w * T, h: MOVER_H,
               axis: m.axis, dist: m.dist * T, speed: m.speed, phase: m.phase || 0,
               style: m.style || "stone",
               chain: m.chain ? { x: m.chain.c * T + T / 2, y: m.chain.r * T + T } : null,
               x: m.c * T, y: m.r * T, dx: 0, dy: 0 };
    });
    const lplats = (def.lplats || []).map(function (p) {
      return { bx: p.c * T, by: p.r * T, w: p.w * T, h: MOVER_H,
               dist: (p.dist || 0) * T, speed: p.speed || 36,
               style: p.style || "plank", shaft: (p.shaft || 0) * T,
               grp: p.g, x: p.c * T, y: p.r * T, dx: 0, dy: 0 };
    });
    const lev = {};
    const levers = (def.levers || []).map(function (v) {
      lev[v.g] = 0;
      return { c: v.c, r: v.r, g: v.g, touch: false };
    });
    const seesaws = (def.seesaws || []).map(function (s) {
      return { px: s.c * T + T / 2, py: s.r * T + T / 2, L: s.len * T / 2, a: 0.09, w: 0 };
    });
    const lasers = (def.lasers || []).map(function (l) {
      return { c: l.c, r: l.r, dir: l.dir || -1, period: l.period || 3.2, on: l.on || 1.4, phase: l.phase || 0 };
    });
    return { solid: solid, haz: haz, gems: gems, doors: doors, spawns: spawns,
             grid: def.map, boxes: boxes, buttons: buttons, gates: gates, movers: movers,
             lplats: lplats, levers: levers, lev: lev, seesaws: seesaws, lasers: lasers,
             latch: !!def.latch };
  }

  let LV = null;
  let solidSet = null;      // 静态实心 + 关闭的机关门
  let baseSolid = null;

  const S = {
    level: 0,
    phase: "play",          // play | win
    deaths: 0,
    deathsBy: { ice: 0, fire: 0 },
    started: false,          // 第一次移动才开始计时，读提示/等同伴不算时间
    t: 0,                   // 秒（联机时跟房主时钟）
    frame: 0,
    keys: {},
    ice: null, fire: null,
    gems: { ice: 0, fire: 0 },
    total: { ice: 0, fire: 0 },
    toastT: 0,
    atDoor: { ice: false, fire: false }
  };

  /* --- 联机 -----------------------------------------------------------
     uid 小的控冰娃、当房主：关卡/木箱/机关门由房主裁决。
     快照约 60Hz，收端用「延迟播放 + 快照缓冲插值」把对面的娃补成连续轨迹。 */
  const NET = {
    on: false, partner: 0, local: "ice", reset: 0,
    lastRecv: 0, tick: 0, ignoreUntil: 0, lastEdge: 0, latency: -1,
    seq: 0, rxSeq: 0, peerSnt: 0,
    rx: { seen: false, x: 0, y: 0, vx: 0, vy: 0, face: 1, at: 0 },
    buf: [],                 // 对方快照缓冲（按本地接收时刻），渲染端延迟插值用
    /* 重开申请弹窗（联机时重来一次必须先问同伴）与信令序号 */
    ask: null, askTimer: 0, ctlSeq: 0,
    /* 联机匹配弹窗：players 是服务端推来的同场景可邀请名单 */
    players: [], matchOpen: false, matchMode: "", matchTarget: 0, matchName: "",
    incoming: null, matchTimer: 0, listTimer: 0
  };
  function netMod() { return window.MPFbwgNet || null; }
  function netUid() { const n = netMod(); return n ? (n.uid() | 0) : 0; }
  function netMuted() { return Date.now() < NET.ignoreUntil; }
  function coop() { return NET.on && NET.partner > 0; }
  function hostMe() { return netUid() < NET.partner; }
  function myChar() { return NET.local === "fire" ? S.fire : S.ice; }
  function otherChar() { return NET.local === "fire" ? S.ice : S.fire; }
  function gemIdx(kind) {
    const out = [];
    for (let i = 0; i < LV.gems.length; i++)
      if (LV.gems[i].kind === kind && LV.gems[i].got) out.push(i);
    return out;
  }

  function mkChar(kind, sp) {
    return { kind: kind, x: sp.x, y: sp.y, vx: 0, vy: 0, g: false, face: 1, spawn: sp, ride: null, queue: 0, grace: 0 };
  }

  function rebuildSolid() {
    solidSet = Object.create(null);
    for (let k = 0; k < baseSolid.length; k++) solidSet[baseSolid[k][0] + "," + baseSolid[k][1]] = 1;
    for (let k = 0; k < LV.gates.length; k++) {
      const gt = LV.gates[k];
      if (!gt.open) solidSet[gt.c + "," + gt.r] = 1;
    }
  }

  function loadLevel(i) {
    S.level = Math.max(0, Math.min(LEVELS.length - 1, i));
    LV = parse(LEVELS[S.level]);
    baseSolid = LV.solid;
    rebuildSolid();
    stat = null;
    S.ice = mkChar("ice", LV.spawns.ice);
    S.fire = mkChar("fire", LV.spawns.fire);
    S.deaths = 0; S.deathsBy = { ice: 0, fire: 0 }; S.t = 0; S.started = false; S.phase = "play";
    S.gems = { ice: 0, fire: 0 };
    S.total = { ice: 0, fire: 0 };
    for (let k = 0; k < LV.gems.length; k++) S.total[LV.gems[k].kind]++;
    S.atDoor = { ice: false, fire: false };
    clearInput();
    needsPaint = true;
    toastEl.hidden = true; S.toastT = 0;
    NET.buf.length = 0;
    askClear();
    paintChips();
    if (boxBtn) boxBtn.hidden = LV.boxes.length === 0;
    paintResult();
  }

  /* --- 碰撞工具 ------------------------------------------------------- */
  function solidAt(px, py) {
    const c = Math.floor(px / T), r = Math.floor(py / T);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true;
    return !!solidSet[c + "," + r];
  }
  function boxSolidAt(px, py) {
    const c = Math.floor(px / T), r = Math.floor(py / T);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return true;
    if (solidSet[c + "," + r]) return true;
    const row = LV.grid[r] || "";
    const ch = row[c] || ".";
    return ch === "W" || ch === "L" || ch === "G";   // 箱子浮在液面上
  }
  function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }
  function dynamics() {
    const out = [];
    for (let i = 0; i < LV.boxes.length; i++) {
      const b = LV.boxes[i];
      out.push({ x: b.x, y: b.y, w: BOX, h: BOX, box: b });
    }
    for (let i = 0; i < LV.movers.length; i++) {
      const m = LV.movers[i];
      out.push({ x: m.x, y: m.y, w: m.w, h: m.h, mover: m });
    }
    for (let i = 0; i < LV.lplats.length; i++) {
      const p = LV.lplats[i];
      out.push({ x: p.x, y: p.y, w: p.w, h: p.h, mover: p });
    }
    return out;
  }

  /* --- 物理：单轴扫掠，先横后竖 --------------------------------------- */
  function pushBox(b, dx) {
    const nx = b.x + dx;
    if (nx < 0 || nx + BOX > COLS * T) return false;
    const y0 = b.y + 1, y1 = b.y + BOX - 1;
    /* 液体只托住箱子（浮在面上），不挡横向推行 —— 箱子才能被推过池子 */
    if (dx > 0) {
      if (solidAt(nx + BOX, y0) || solidAt(nx + BOX, y1)) return false;
    } else {
      if (solidAt(nx, y0) || solidAt(nx, y1)) return false;
    }
    for (let i = 0; i < LV.boxes.length; i++) {
      const o = LV.boxes[i];
      if (o !== b && overlap(nx, b.y, BOX, BOX, o.x, o.y, BOX, BOX)) return false;
    }
    for (let i = 0; i < LV.movers.length; i++) {
      const m = LV.movers[i];
      if (overlap(nx, b.y, BOX, BOX, m.x, m.y, m.w, m.h)) return false;
    }
    b.x = nx; b.dx += dx;
    // 教学关的石箱重心越过台沿后自然翻落，避免必须精确停在最后两像素。
    const ledge = Math.floor((b.x + BOX/2)/T)*T;
    if (S.level === 0 && dx > 0 && b.x < ledge && solidAt(ledge-1,b.y+BOX+1) && !solidAt(ledge,b.y+BOX+1)) {
      b.dx += ledge - b.x;
      b.x = ledge;
    }
    return true;
  }
  function moveChar(ch) {
    const dyn = dynamics();
    const prevBottom = ch.y + BH;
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
    for (let i = 0; i < dyn.length; i++) {
      const d = dyn[i];
      if (!overlap(ch.x, ch.y, BW, BH, d.x, d.y, d.w, d.h)) continue;
      if (ch.vx > 0) {
        if (d.box && pushBox(d.box, ch.x + BW - d.x)) continue;
        ch.x = d.x - BW - 0.01; ch.vx = 0;
      } else if (ch.vx < 0) {
        if (d.box && pushBox(d.box, ch.x - (d.x + d.w))) continue;
        ch.x = d.x + d.w + 0.01; ch.vx = 0;
      }
    }
    const prevTop = ch.y;
    ch.y += ch.vy;
    ch.g = false; ch.ride = null;
    if (ch.vy > 0) {
      if (solidAt(ch.x + 1, ch.y + BH) || solidAt(ch.x + BW - 1, ch.y + BH)) {
        ch.y = Math.floor((ch.y + BH) / T) * T - BH - 0.01; ch.vy = 0; ch.g = true;
      }
    } else if (ch.vy < 0) {
      if (solidAt(ch.x + 1, ch.y) || solidAt(ch.x + BW - 1, ch.y)) {
        ch.y = (Math.floor(ch.y / T) + 1) * T + 0.01; ch.vy = 0;
      }
    }
    for (let i = 0; i < dyn.length; i++) {
      const d = dyn[i];
      if (!overlap(ch.x, ch.y, BW, BH, d.x, d.y, d.w, d.h)) continue;
      if (ch.vy > 0 && prevBottom <= d.y + 6) {
        ch.y = d.y - BH - 0.01; ch.vy = 0; ch.g = true;
        ch.ride = d.box || d.mover || null;
      } else if (ch.vy < 0 && prevTop >= d.y + d.h - 2) {
        /* 只有从下方顶到箱底/平台底才把头顶回去；贴着侧面起跳不能被按进液体 */
        ch.y = d.y + d.h + 0.01; ch.vy = 0;
      }
    }
    if (ch.y > ROWS * T) { ch.y = ch.spawn.y; ch.x = ch.spawn.x; ch.vy = 0; }
  }
  function updateBoxes() {
    for (let i = 0; i < LV.boxes.length; i++) {
      const b = LV.boxes[i];
      b.dx = 0; b.dy = 0;
      const prevBottom = b.y + BOX;
      b.vy = Math.min(MAXFALL, b.vy + GRAV);
      b.y += b.vy;
      if (b.vy > 0) {
        if (boxSolidAt(b.x + 2, b.y + BOX) || boxSolidAt(b.x + BOX - 2, b.y + BOX)) {
          b.y = Math.floor((b.y + BOX) / T) * T - BOX - 0.01; b.vy = 0;
        }
        for (let j = 0; j < LV.boxes.length; j++) {
          const o = LV.boxes[j];
          if (o !== b && overlap(b.x, b.y, BOX, BOX, o.x, o.y, BOX, BOX) && prevBottom <= o.y + 6) {
            b.y = o.y - BOX - 0.01; b.vy = 0;
          }
        }
        for (let j = 0; j < LV.movers.length; j++) {
          const m = LV.movers[j];
          if (overlap(b.x, b.y, BOX, BOX, m.x, m.y, m.w, m.h) && prevBottom <= m.y + 6) {
            b.y = m.y - BOX - 0.01; b.vy = 0;
          }
        }
      }
    }
  }
  /* 联机时客人的娃由快照驱动、不走 moveChar，房主这边单独补一次推箱判定，
     这样谁都能推箱子（否则只有房主能推，双人关卡会卡住）。 */
  function pushBoxByPeer() {
    const rc = otherChar(), vx = NET.rx.vx;
    if (Math.abs(vx) < 0.2) return;
    for (let i = 0; i < LV.boxes.length; i++) {
      const b = LV.boxes[i];
      if (!overlap(rc.x, rc.y, BW, BH, b.x, b.y, BOX, BOX)) continue;
      const dx = vx > 0 ? (rc.x + BW - b.x) : (rc.x - (b.x + BOX));
      if (Math.abs(dx) > 0.05) pushBox(b, dx);
    }
  }
  /* 对面那只娃的渲染：找 [rt-延迟] 两侧的快照做线性插值 */
  const REMOTE_DELAY = 72;   // ms：渲染落后最新快照，留出插值缓冲
  function driveRemote() {
    const rc = otherChar(), B = NET.buf;
    if (!B.length) return;
    const rt = performance.now() - REMOTE_DELAY;
    let a = null, b = null;
    for (let i = B.length - 1; i >= 0; i--) {
      if (B[i].at <= rt) { a = B[i]; b = B[i + 1] || null; break; }
    }
    let tx, ty, vx, vy, face;
    if (a && b) {
      const span = Math.max(1, b.at - a.at);
      const k = Math.min(1, Math.max(0, (rt - a.at) / span));
      tx = a.x + (b.x - a.x) * k;
      ty = a.y + (b.y - a.y) * k;
      vx = b.vx; vy = b.vy; face = b.face;
    } else if (a) {
      const age = Math.min(10, Math.max(0, (rt - a.at) / 16));
      tx = a.x + a.vx * age;
      ty = a.y + a.vy * age;
      vx = a.vx; vy = a.vy; face = a.face;
    } else {
      const f = B[0];
      tx = f.x; ty = f.y; vx = f.vx; vy = f.vy; face = f.face;
    }
    /* 距离太大视作瞬移（重生/切关）：直接贴过去，别让延迟攒成几秒 */
    rc.x = tx; rc.y = ty;
    rc.face = face;
    rc.vx = vx; rc.vy = vy;
    rc.g = Math.abs(vy) < 0.2;
    NET.rx.vx = vx; NET.rx.vy = vy;
  }
  function updateMovers() {
    for (let i = 0; i < LV.movers.length; i++) {
      const m = LV.movers[i];
      const span = Math.abs(m.dist) || 1;
      let p = ((S.t * m.speed / span) + m.phase) % 2;
      if (p < 0) p += 2;
      const off = (p < 1 ? p : 2 - p) * m.dist;
      const nx = m.axis === "x" ? m.bx + off : m.bx;
      const ny = m.axis === "y" ? m.by + off : m.by;
      m.dx = nx - m.x; m.dy = ny - m.y;
      m.x = nx; m.y = ny;
    }
  }
  /* --- 拉杆平台：目标位由拉杆组状态决定，两端各算各的位移 ------------- */
  function updateLplats() {
    for (let i = 0; i < LV.lplats.length; i++) {
      const p = LV.lplats[i];
      // 首关的金梯先等人登梯，抵达上层后自动回程，方便轮流控制两名角色。
      if (S.level === 0 && LV.lev[p.grp] && (!coop() || hostMe())) {
        if (Math.abs(p.y - p.by - p.dist) < .5) {
          p.wait = (p.wait || 0) + 1;
          if (p.wait > 110) LV.lev[p.grp] = 0;
        }
      }
      if (!LV.lev[p.grp]) { p.wait = 0; p.delay = 0; }
      if (S.level === 0 && LV.lev[p.grp] && (p.delay || 0) < 48) {
        p.delay = (p.delay || 0) + 1; p.dx = 0; p.dy = 0; continue;
      }
      const target = p.by + (LV.lev[p.grp] ? p.dist : 0);
      p.dx = 0; p.dy = 0;
      const d = target - p.y;
      if (Math.abs(d) > .001) {
        const step = p.speed / 60;
        const mv = Math.max(-step, Math.min(step, d));
        p.y += mv; p.dy = mv;
      }
    }
  }
  /* --- 拉杆：踩上去的那一下翻转整组（房主/单人裁决） ------------------- */
  function leverTouch() {
    const chars = [S.ice, S.fire];
    for (let i = 0; i < LV.levers.length; i++) {
      const lv = LV.levers[i];
      const bx = lv.c * T, by = lv.r * T;
      let on = false;
      for (let j = 0; j < 2; j++) {
        const ch = chars[j];
        if (overlap(ch.x, ch.y, BW, BH, bx + 3, by + 4, T - 6, T - 4)) { on = true; break; }
      }
      if (on && !lv.touch) {
        LV.lev[lv.g] = LV.lev[lv.g] ? 0 : 1;
        chime(294,.17);
        toast(S.level === 0 ? (LV.lev[lv.g] ? "向右走上金梯，到顶后向右下梯" : "金梯正在回程") :
          (LV.lev[lv.g] ? "机关启动" : "机关复位"));
      }
      lv.touch = on;
    }
  }
  /* --- 跷跷板：按站在板上的重量算倾角，平台位置实时贴脚 ---------------- */
  function ssSurfaceY(ss, cx) {
    return ss.py - 5 - Math.sin(ss.a) * (cx - ss.px);
  }
  function onSeesaw(ch, ss) {
    const cx = ch.x + BW / 2;
    if (Math.abs(cx - ss.px) > ss.L + 2) return false;
    const sy = ssSurfaceY(ss, cx);
    return ch.vy >= -0.8 && ch.y + BH >= sy - 24 && ch.y + BH <= sy + 24;
  }
  function updateSeesaws() {
    for (let i = 0; i < LV.seesaws.length; i++) {
      const ss = LV.seesaws[i];
      const chars = [S.ice, S.fire];
      let bal = 0;
      const riders = [];
      for (let j = 0; j < 2; j++) {
        const ch = chars[j];
        if (onSeesaw(ch, ss)) { bal += (ch.x + BW / 2) - ss.px; riders.push(ch); }
      }
      if (!(coop() && !hostMe())) {
        if (riders.length) ss.w -= bal * 0.000008;
        ss.w *= 0.88;
        ss.a += ss.w;
        if (ss.a > 0.24) { ss.a = 0.24; ss.w = 0; }
        if (ss.a < -0.24) { ss.a = -0.24; ss.w = 0; }
      }
      for (let j = 0; j < riders.length; j++) {
        const ch = riders[j];
        ch.y = ssSurfaceY(ss, ch.x + BW / 2) - BH - 0.01;
        ch.vy = 0; ch.g = true; ch.ride = null;
      }
    }
  }
  /* --- 激光：按房主时钟周期开关，光束被石墙挡住 ------------------------ */
  function laserBeam(lz) {
    let ph = (S.t + lz.phase) % lz.period;
    if (ph < 0) ph += lz.period;
    if (ph >= lz.on) return null;
    const y = lz.r * T + T / 2;
    if (lz.dir < 0) {
      let x0 = 0;
      for (let c = lz.c - 1; c > 0; c--) {
        if (solidSet[c + "," + lz.r]) { x0 = (c + 1) * T; break; }
      }
      return { x0: x0, x1: lz.c * T + T / 2, y: y };
    }
    let x1 = COLS * T;
    for (let c = lz.c + 1; c < COLS - 1; c++) {
      if (solidSet[c + "," + lz.r]) { x1 = c * T; break; }
    }
    return { x0: lz.c * T + T / 2, x1: x1, y: y };
  }
  function laserHit() {
    const chars = coop() ? [myChar()] : [S.ice, S.fire];
    for (let i = 0; i < LV.lasers.length; i++) {
      const b = laserBeam(LV.lasers[i]);
      if (!b) continue;
      for (let j = 0; j < chars.length; j++) {
        const ch = chars[j];
        if (!overlap(ch.x + 3, ch.y + 2, BW - 6, BH - 4, b.x0, b.y - 3, b.x1 - b.x0, 6)) continue;
        S.deathsBy[ch.kind]++;
        S.deaths = S.deathsBy.ice + S.deathsBy.fire;
        toast("被激光扫到！回出生点重来。");
        ch.x = ch.spawn.x; ch.y = ch.spawn.y; ch.vx = 0; ch.vy = 0;
      }
    }
  }
  function updateButtons() {
    let changed = false;
    for (let i = 0; i < LV.buttons.length; i++) {
      const bt = LV.buttons[i];
      const bx = bt.c * T, by = bt.r * T;
      let on = overlap(S.ice.x, S.ice.y, BW, BH, bx + 2, by + 2, T - 4, T - 4)
            || overlap(S.fire.x, S.fire.y, BW, BH, bx + 2, by + 2, T - 4, T - 4);
      if (!on) for (let j = 0; j < LV.boxes.length; j++) {
        const b = LV.boxes[j];
        if (overlap(b.x, b.y, BOX, BOX, bx + 2, by + 2, T - 4, T - 4)) { on = true; break; }
      }
      bt.on = on;
    }
    for (let i = 0; i < LV.gates.length; i++) {
      const gt = LV.gates[i];
      let want = false;
      for (let j = 0; j < LV.buttons.length; j++) {
        const bt = LV.buttons[j];
        if (BTN_GATE[bt.k] === gt.k && bt.on) want = true;
      }
      const open = LV.latch ? (gt.open || want) : want;
      if (open !== gt.open) { gt.open = open; changed = true; }
    }
    if (changed) {
      rebuildSolid();
      chime(392,.18); chime(587,.25,.09);
      toast("机关已启动，门闸打开了");
      /* 门关上时若有人站在门格里，横向挤出去，别卡死在实心砖里 */
      const chars = [S.ice, S.fire];
      for (let i = 0; i < LV.gates.length; i++) {
        const gt = LV.gates[i];
        if (gt.open) continue;
        for (let j = 0; j < 2; j++) {
          const ch = chars[j];
          if (overlap(ch.x, ch.y, BW, BH, gt.c * T, gt.r * T, T, T)) {
            const left = gt.c * T - BW - 0.01, right = (gt.c + 1) * T + 0.01;
            ch.x = (ch.x + BW / 2 < gt.c * T + T / 2) ? left : right;
          }
        }
      }
    }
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
  // 键盘和每根手指分开记账。松开一个来源不影响还按着的另一个来源。
  const CTL_KEYS = { a: "ice", d: "ice", w: "ice", arrowleft: "fire", arrowright: "fire", arrowup: "fire" };
  const fingers = new Map(), keyboard = new Set(), pads = [];
  let padRole = "", soundBtn, audioCtx, sound = true;
  const touchScreen = matchMedia("(pointer:coarse), (max-width:760px)");
  try { sound = localStorage.getItem("fbwg.sound") !== "off"; } catch (_) {}
  function unlockAudio() {
    if (!sound) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!audioCtx && AC) audioCtx = new AC();
      if (audioCtx && audioCtx.state === "suspended") audioCtx.resume().catch(function () {});
    } catch (_) {}
  }
  function chime(hz, duration, offset = 0) {
    if (!sound || !audioCtx || audioCtx.state !== "running" || document.hidden) return;
    const t = audioCtx.currentTime + offset;
    const wave = audioCtx.createOscillator(), vol = audioCtx.createGain();
    wave.type = "sine"; wave.frequency.value = hz;
    vol.gain.setValueAtTime(0, t);
    vol.gain.linearRampToValueAtTime(0.055, t + .008);
    vol.gain.exponentialRampToValueAtTime(.0001, t + duration);
    wave.connect(vol); vol.connect(audioCtx.destination);
    wave.start(t); wave.stop(t + duration);
  }
  function modal() {
    return [askEl, matchEl, pickEl, recEl, resultEl].find(function (m) { return m && !m.hidden; });
  }
  function dismiss() {
    const top = modal();
    if (!top || top === resultEl) return false;
    if (top === askEl) {
      askCancel();
    } else if (top === matchEl) {
      if (NET.incoming) rejectInvite(); else closeMatch();
    } else top.hidden = true;
    return true;
  }
  function clearInput() {
    keyboard.clear(); fingers.clear(); S.keys = {};
    if (S.ice && S.fire) S.ice.queue = S.fire.queue = 0;
    for (const pad of pads) {
      for (const b of pad.querySelectorAll(".pressed")) b.classList.remove("pressed");
    }
  }
  function queueJump(kind) {
    if (kind && S[kind]) S[kind].queue = 7;
  }
  function applyInput() {
    if (modal() || !window.MPFbwg?.open) { clearInput(); return; }
    const next = {};
    for (const k of keyboard) next[k] = true;
    for (const f of fingers.values()) if (f.key) next[f.key] = true;
    let changed = false;
    for (const k of Object.keys(CTL_KEYS)) {
      if (coop() && CTL_KEYS[k] !== NET.local) delete next[k];
      if (!!next[k] === !!S.keys[k]) continue;
      changed = true;
      if (next[k]) {
        S.started = true;
        if (k === "w" || k === "arrowup") queueJump(CTL_KEYS[k]);
      }
    }
    if (!changed) return;
    S.keys = next;
    for (const pad of pads) {
      for (const btn of pad.querySelectorAll("[data-key]")) btn.classList.toggle("pressed", !!next[btn.dataset.key]);
    }
    if (coop() && Date.now() - NET.lastEdge > 16) { NET.lastEdge = Date.now(); sendState(); }
  }
  window.addEventListener("fbwg:key", function (e) {
    const { k, down } = e.detail;
    if (modal()) { clearInput(); return; }
    if (k === "r" && down) { restartLevel(); return; }
    if (!Object.prototype.hasOwnProperty.call(CTL_KEYS, k)) return;
    if (down) { unlockAudio(); keyboard.add(k); } else keyboard.delete(k);
    applyInput();
  });
  window.addEventListener("blur", clearInput);
  window.addEventListener("pagehide", clearInput);
  window.addEventListener("resize", clearInput);
  document.addEventListener("visibilitychange", clearInput);

  function wirePad(pad) {
    pad.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    pad.addEventListener("pointerdown", function (e) {
      const btn = e.target.closest("[data-key]");
      if (!btn || e.button !== 0 || modal()) return;
      e.preventDefault();
      unlockAudio();
      pad.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, { key:btn.dataset.key, startY:e.clientY, jump:btn.classList.contains("jump"), lifted:false });
      applyInput();
    });
    pad.addEventListener("pointermove", function (e) {
      const f = fingers.get(e.pointerId);
      if (!f || f.jump) return;
      const target = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-key]");
      if (target && pad.contains(target) && !target.classList.contains("jump") && target.dataset.key !== f.key) {
        f.key = target.dataset.key;
        applyInput();
      }
      // 方向键上划也能起跳，一根拇指就能走跳。回到底部才允许再划一次。
      const lift = f.startY - e.clientY;
      if (!f.lifted && lift > 20) { queueJump(CTL_KEYS[f.key]); f.lifted = true; }
      if (lift < 9) f.lifted = false;
    });
    function release(e) { if (fingers.delete(e.pointerId)) applyInput(); }
    for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) pad.addEventListener(ev, release);
  }
  function syncPads() {
    const role = coop() ? NET.local : "both";
    if (role === padRole || !pads.length) return;
    padRole = role;
    clearInput();
    pads.forEach(function (pad, idx) {
      const kind = coop() ? role : (idx ? "fire" : "ice");
      const ice = kind === "ice", name = ice ? "冰娃" : "火娃";
      const labels = ice ? ["A", "D", "W"] : ["←", "→", "↑"];
      const codes = ice ? ["a", "d", "w"] : ["arrowleft", "arrowright", "arrowup"];
      pad.className = "fw-pad " + kind + (coop() ? (idx ? " jump-only" : " move-only") : "");
      pad.replaceChildren();
      const legend = el("div", "fw-legend");
      legend.appendChild(el("strong", "", coop() ? (idx ? "跳跃" : name + " · 移动") : name));
      legend.appendChild(el("span", "fw-danger", ice ? "避开岩浆" : "避开水池"));
      pad.appendChild(legend);
      const controls = el("div", "fw-arrows");
      codes.forEach(function (code, i) {
        if (coop() && (idx === 0 ? i === 2 : i !== 2)) return;
        const act = ["左移", "右移", "跳跃"][i];
        const btn = el("button", ["left", "right", "jump"][i]);
        btn.type = "button"; btn.tabIndex = -1;
        btn.setAttribute("aria-label", name + act);
        btn.dataset.key = code;
        btn.appendChild(el("span", "fw-keycap", labels[i]));
        controls.appendChild(btn);
      });
      pad.appendChild(controls);
    });
  }
  function restartLevel() {
    if (!coop()) { loadLevel(S.level); toast("本关重开"); return; }
    /* 联机时先问同伴，同意后两边一起重开、角色回出生点 */
    askRestart(S.level);
  }
  /* 所有“换关/重开”的入口都走这里：单机直接切，联机先征得同伴同意 */
  function goLevel(lv, hint) {
    if (coop()) { askRestart(lv, hint); return; }
    loadLevel(lv);
  }
  function askRestart(lv, hint) {
    if (!coop()) { loadLevel(lv); if (hint) toast(hint); return; }
    if (NET.ask) { toast("正在等同伴回应重开申请"); return; }
    const n = netMod();
    if (!n || !n.ctl) { loadLevel(lv); if (hint) toast(hint); return; }
    NET.ask = { mode: "wait", rid: ++NET.ctlSeq, level: lv | 0, hint: hint || "" };
    S.keys = {};
    n.ctl({ act: "restart-req", rid: NET.ask.rid, level: NET.ask.level });
    paintAsk();
    clearTimeout(NET.askTimer);
    NET.askTimer = setTimeout(function () {
      if (NET.ask && NET.ask.mode === "wait") {
        NET.ask = null; paintAsk();
        toast("同伴没有回应，重开已取消");
      }
    }, 15000);
  }
  /* 同意之后由房主落锤：切关 + 新 reset 时间戳，客人跟快照一起重开 */
  function applyRestart(lv) {
    clearTimeout(NET.askTimer);
    const hint = NET.ask && NET.ask.hint;
    NET.ask = null;
    NET.reset = Date.now();
    loadLevel(typeof lv === "number" ? lv : S.level);
    if (!hint) toast("本关重开");
    paintAsk();
    sendState();
  }
  function askClear() {
    clearTimeout(NET.askTimer);
    if (NET.ask) { NET.ask = null; paintAsk(); }
  }
  function askReply(ok) {
    const a = NET.ask;
    if (!a || a.mode !== "incoming") return;
    const n = netMod();
    NET.ask = null;
    if (n && n.ctl) n.ctl({ act: "restart-reply", rid: a.rid, ok: ok ? 1 : 0 });
    if (!ok) {
      paintAsk();
      toast("已拒绝同伴的重开申请");
      return;
    }
    if (hostMe()) { applyRestart(a.level); return; }
    /* 客人同意了房主的申请：等房主的 reset 快照，2.5 秒没到就自己先重开兜底 */
    NET.ask = { mode: "sent", rid: a.rid, level: a.level, hint: a.hint };
    paintAsk();
    clearTimeout(NET.askTimer);
    NET.askTimer = setTimeout(function () {
      if (NET.ask && NET.ask.mode === "sent") applyRestart(NET.ask.level);
    }, 2500);
  }
  function askCancel() {
    const a = NET.ask;
    if (!a) return;
    if (a.mode === "incoming") { askReply(false); return; }
    if (a.mode === "wait") {
      const n = netMod();
      if (n && n.ctl) n.ctl({ act: "restart-cancel", rid: a.rid });
      askClear();
      toast("已取消重开申请");
      return;
    }
    askClear();
  }
  /* 同伴发来的重开信令：申请 / 应答 / 取消 */
  function onCtlAsk(m) {
    const rid = m.rid | 0;
    if (m.act === "restart-req") {
      if (NET.ask) {
        if (NET.ask.mode === "wait") {
          /* 两边同时按了重开：互相视为同意，房主直接落锤 */
          const n = netMod();
          if (n && n.ctl) n.ctl({ act: "restart-reply", rid: rid, ok: 1 });
          const lv = NET.ask.level;
          if (hostMe()) applyRestart(lv);
          else askClear();
          return;
        }
        /* 手上已有一个待应答的弹窗：新申请谢绝 */
        const n = netMod();
        if (n && n.ctl) n.ctl({ act: "restart-reply", rid: rid, ok: 0 });
        return;
      }
      NET.ask = { mode: "incoming", rid: rid, level: m.level | 0, who: playerName(m.from | 0) };
      S.keys = {};
      paintAsk();
      clearTimeout(NET.askTimer);
      NET.askTimer = setTimeout(function () {
        if (NET.ask && NET.ask.mode === "incoming") {
          const n = netMod();
          if (n && n.ctl) n.ctl({ act: "restart-reply", rid: NET.ask.rid, ok: 0 });
          askClear();
          toast("重开申请已超时");
        }
      }, 15000);
      return;
    }
    if (m.act === "restart-reply") {
      const a = NET.ask;
      if (!a || a.mode !== "wait" || a.rid !== rid) return;
      if (!m.ok) { askClear(); toast("同伴拒绝了重开申请"); return; }
      if (hostMe()) { applyRestart(a.level); return; }
      a.mode = "sent";
      paintAsk();
      clearTimeout(NET.askTimer);
      NET.askTimer = setTimeout(function () {
        if (NET.ask && NET.ask.mode === "sent") applyRestart(NET.ask.level);
      }, 2500);
      return;
    }
    if (m.act === "restart-cancel") {
      if (NET.ask && NET.ask.mode === "incoming" && NET.ask.rid === rid) {
        askClear();
        toast("同伴取消了重开申请");
      }
    }
  }
  /* 木箱推乱了/推进死角了，单独归位，不用整关重来（本关没有箱子时不显示按钮）。 */
  function resetBoxes() {
    if (!LV || !LV.boxes.length) return;
    if (coop() && !hostMe()) { toast("木箱由房主那边重置"); return; }
    for (let i = 0; i < LV.boxes.length; i++) {
      const b = LV.boxes[i];
      b.x = b.sx; b.y = b.sy;
      b.vx = 0; b.vy = 0; b.dx = 0; b.dy = 0;
    }
    if (coop()) sendState();
    toast("木箱已归位");
  }

  /* --- 更新 ----------------------------------------------------------- */
  function updateOnce() {
    if (S.phase !== "play") return;
    S.frame++;
    updateMovers();
    updateLplats();
    if (!coop() || hostMe()) leverTouch();
    const K = S.keys;
    const ctl = [
      [S.ice, K["a"], K["d"], K["w"]],
      [S.fire, K["arrowleft"], K["arrowright"], K["arrowup"]]
    ];
    for (let i = 0; i < 2; i++) {
      const ch = ctl[i][0];
      if (coop() && ch.kind !== NET.local) continue;   // 对面那只娃由网络驱动
      if (ch.ride) { ch.x += ch.ride.dx || 0; ch.y += ch.ride.dy || 0; }
      ch.vx = (ctl[i][2] ? SPEED : 0) - (ctl[i][1] ? SPEED : 0);
      if (ch.vx > 0) ch.face = 1; else if (ch.vx < 0) ch.face = -1;
      // 离台后保留 5 帧起跳机会，落地前 7 帧的轻触也会生效。
      if (ch.g) ch.grace = 5;
      else ch.grace = Math.max(0, ch.grace - 1);
      if (((ctl[i][3] && keyboard.has(i === 0 ? "w" : "arrowup")) || ch.queue > 0) && ch.grace > 0) {
        ch.vy = JUMP; ch.g = false; ch.grace = ch.queue = 0;
        chime(ch.kind === "ice" ? 530 : 375, .1);
      } else if (ch.queue > 0) ch.queue--;
      ch.vy = Math.min(MAXFALL, ch.vy + GRAV);
      moveChar(ch);
      const h = hazAt(ch);
      if (h && kills(ch.kind, h)) {
        S.deathsBy[ch.kind]++;
        S.deaths = S.deathsBy.ice + S.deathsBy.fire;
        toast(DIE_MSG[h]);
        chime(148, .34); ch.ride = null; ch.g = false; ch.grace = ch.queue = 0;
        ch.x = ch.spawn.x; ch.y = ch.spawn.y; ch.vx = 0; ch.vy = 0;
      }
    }
    /* 对面的娃：快照缓冲 + 延迟插值，把 60Hz 离散帧补成连续轨迹；
       断流时沿最后速度外推 ≤160ms，重生/切关这类瞬移直接贴过去 */
    if (coop() && NET.rx.seen) driveRemote();
    updateSeesaws();
    /* 木箱与机关：房主（或单人）裁决，客人只跟随快照 */
    if (!coop() || hostMe()) {
      if (coop() && NET.rx.seen) pushBoxByPeer();
      updateBoxes();
      updateButtons();
    }
    laserHit();
    /* 宝石 */
    for (let i = 0; i < LV.gems.length; i++) {
      const gm = LV.gems[i];
      if (gm.got) continue;
      if (coop() && gm.kind !== NET.local) continue;   // 别人那颗由他自己收
      const owner = gm.kind === "ice" ? S.ice : S.fire;
      const gx = gm.c * T + T / 2, gy = gm.r * T + T / 2;
      if (Math.abs(owner.x + BW / 2 - gx) < 12 && Math.abs(owner.y + BH / 2 - gy) < 16) {
        gm.got = true; S.gems[gm.kind]++;
        chime(gm.kind === "ice" ? 988 : 784, .23);
        chime(1319, .26, .07);
      }
    }
    if (coop()) {
      S.atDoor[NET.local] = atOwnDoor(myChar());
    } else {
      S.atDoor.ice = atOwnDoor(S.ice);
      S.atDoor.fire = atOwnDoor(S.fire);
    }
    if (S.atDoor.ice && S.atDoor.fire) finish();
  }
  function finish() {
    S.phase = "win";
    [523,659,784,1047].forEach(function (n,i) { chime(n,.4,i*.095); });
    const total = S.total.ice + S.total.fire;
    const got = S.gems.ice + S.gems.fire;
    const stars = total === 0 ? 3 : got === total ? 3 : got >= Math.ceil(total / 2) ? 2 : 1;
    const before = clearedCount(recLoad());
    saveRecord(stars, got, total);
    const allClear = markRunClear(before);
    const cleared = clearedCount(recLoad());
    paintChips();
    toast("两人都进门了！");
    paintResult(total, got, allClear, cleared);
  }

  /* --- 通关记录（localStorage，按账号分开） ---------------------------- */
  const RUN = { times: {}, deathsBy: {}, iceDeathsBy: {}, fireDeathsBy: {} };
  /* 「已通关 x/8」按账号的持久最佳记录算：中途关掉面板、换设备回来都算数，
     不会因为本局 RUN 里只记了几关就少报。 */
  function clearedCount(d) {
    let n = 0;
    for (let i = 0; i < LEVELS.length; i++) if (d.best[i]) n++;
    return n;
  }
  /* 八关全通有两种口径：
     ① 本局从第 1 关一路打到第 8 关（RUN 集齐，可重复刷榜）；
     ② 此前各关已有记录，这一关刚好补齐最后一关（持久记录集齐，只记一次）。 */
  function markRunClear(before) {
    RUN.times[S.level] = +S.t.toFixed(1);
    RUN.deathsBy[S.level] = S.deaths;
    RUN.iceDeathsBy[S.level] = S.deathsBy.ice;
    RUN.fireDeathsBy[S.level] = S.deathsBy.fire;
    const d = recLoad();
    let t = 0, deaths = 0, iceDeaths = 0, fireDeaths = 0, hit = false;
    if (Object.keys(RUN.times).length >= LEVELS.length) {
      for (let i = 0; i < LEVELS.length; i++) {
        t += RUN.times[i] || 0;
        deaths += RUN.deathsBy[i] || 0;
        iceDeaths += RUN.iceDeathsBy[i] || 0;
        fireDeaths += RUN.fireDeathsBy[i] || 0;
      }
      hit = true;
    } else if (before < LEVELS.length && clearedCount(d) >= LEVELS.length) {
      for (let i = 0; i < LEVELS.length; i++) {
        const b = d.best[i] || {};
        t += b.t || 0;
        deaths += b.deaths || 0;
        iceDeaths += b.iceDeaths || 0;
        fireDeaths += b.fireDeaths || 0;
      }
      hit = true;
    }
    if (!hit) return false;
    d.all.push({ at: Date.now(), t: +t.toFixed(1), deaths: deaths,
                 iceDeaths: iceDeaths, fireDeaths: fireDeaths, mode: coop() ? "coop" : "solo" });
    if (d.all.length > 100) d.all = d.all.slice(-100);
    recSave(d);
    publishAllClear(t, deaths);
    RUN.times = {}; RUN.deathsBy = {}; RUN.iceDeathsBy = {}; RUN.fireDeathsBy = {};
    return true;
  }

  /* --- 全服八关全通榜（服务端存，单人/双人分榜，按总用时升序） ----------- */
  const RANKS = { solo: [], coop: [], at: 0, wait: false };
  function publishAllClear(total, deaths) {
    const n = netMod();
    if (!n || !n.online() || !netUid() || !n.sendClear) return;
    n.sendClear({ t: +total.toFixed(1), deaths: deaths, mode: coop() ? "coop" : "solo" });
  }
  function readRanks(m) {
    if (Array.isArray(m.solo)) RANKS.solo = m.solo;
    if (Array.isArray(m.coop)) RANKS.coop = m.coop;
    RANKS.at = Date.now();
    RANKS.wait = false;
    if (recEl && !recEl.hidden) openRecords(true);
  }
  function recKey() { return "fbwg.records.v1." + (netUid() || "solo"); }
  function recLoad() {
    try {
      const raw = localStorage.getItem(recKey());
      if (raw) {
        const d = JSON.parse(raw);
        if (d && Array.isArray(d.runs)) { if (!Array.isArray(d.all)) d.all = []; return d; }
      }
    } catch (e) {}
    return { runs: [], best: {}, all: [] };
  }
  function recSave(d) {
    try { localStorage.setItem(recKey(), JSON.stringify(d)); } catch (e) {}
  }
  function saveRecord(stars, got, total) {
    const d = recLoad();
    const run = { at: Date.now(), lv: S.level, t: +S.t.toFixed(1), deaths: S.deaths,
                  iceDeaths: S.deathsBy.ice, fireDeaths: S.deathsBy.fire,
                  gems: got, total: total, stars: stars, mode: coop() ? "coop" : "solo" };
    d.runs.push(run);
    if (d.runs.length > 1000) d.runs = d.runs.slice(-1000);
    const b = d.best[S.level];
    if (!b || stars > b.stars || (stars === b.stars && run.t < b.t)) d.best[S.level] = run;
    recSave(d);
  }

  /* --- 联机收发 ------------------------------------------------------- */
  function sendState() {
    const n = netMod();
    if (!n || !n.online()) return;
    const ch = myChar();
    const msg = {
      level: S.level, t: +S.t.toFixed(2), reset: NET.reset,
      started: S.started ? 1 : 0,
      snt: Date.now(), seq: ++NET.seq, echo: NET.peerSnt || 0,
      self: { kind: NET.local, x: Math.round(ch.x * 10) / 10, y: Math.round(ch.y * 10) / 10,
              vx: +ch.vx.toFixed(2), vy: Math.round(ch.vy * 10) / 10, face: ch.face },
      gems: gemIdx(NET.local), door: !!S.atDoor[NET.local],
      deaths: [S.deathsBy.ice, S.deathsBy.fire],   /* 双方死亡数互换，结算才不偏科 */
      join: coop() ? 0 : 1
    };
    if (!coop() || hostMe()) {
      msg.boxes = LV.boxes.map(function (b) { return [Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10]; });
      msg.gates = LV.gates.filter(function (g) { return g.open; }).map(function (g) { return g.k; }).join("");
      msg.btns = LV.buttons.filter(function (b) { return b.on; }).map(function (b) { return b.k; }).join("");
      msg.lev = LV.lev;
      msg.ss = LV.seesaws.map(function (s) { return +s.a.toFixed(3); });
    }
    n.send(msg);
  }
  function applyGates(str) {
    let changed = false;
    for (let i = 0; i < LV.gates.length; i++) {
      const gt = LV.gates[i];
      const open = LV.latch ? (gt.open || str.indexOf(gt.k) >= 0) : str.indexOf(gt.k) >= 0;
      if (open !== gt.open) { gt.open = open; changed = true; }
    }
    if (changed) rebuildSolid();
  }
  function playerName(id) {
    for (let i = 0; i < NET.players.length; i++)
      if ((NET.players[i].id | 0) === id) return NET.players[i].nickname || ("玩家 #" + id);
    if (NET.matchTarget === id && NET.matchName) return NET.matchName;
    return "玩家 #" + id;
  }
  function onNet(m) {
    if (!m) return;
    const kind = m.type || "fbwg.state";
    if (kind === "fbwg.rank") { readRanks(m); return; }
    const from = m.from | 0, me = netUid();
    if (kind === "fbwg.players") {
      NET.players = Array.isArray(m.list)
        ? m.list.filter(function (p) { return p && (p.id | 0) !== me; }) : [];
      if (NET.matchOpen && !NET.incoming && NET.matchMode === "list") paintMatch();
      return;
    }
    if (kind === "fbwg.invite") {
      if (!from || !me || from === me) return;
      if (!(window.MPFbwg && window.MPFbwg.open)) return;
      if (coop()) { const n = netMod(); if (n && n.reply) n.reply(from, false); return; }
      showIncoming(from, m.fromName);
      return;
    }
    if (kind === "fbwg.reply") {
      if (!from || !me || from === me) return;
      if (m.ok) {
        if (!coop()) startCoop(from);
        else if (NET.partner !== from) {
          /* 同时收到两个人的同意时，先到的那位已经联机；后来者回一句离开，
             别让对方停在“以为已经联机”的状态。 */
          const n = netMod();
          if (n && n.leave) n.leave(from);
        }
        return;
      }
      if (NET.matchMode === "waiting" && NET.matchTarget === from) {
        clearTimeout(NET.matchTimer);
        NET.matchName = m.fromName || NET.matchName;
        NET.matchMode = m.offline ? "offline" : (m.busy ? "busy" : "rejected");
        paintMatch(); paintNet();
      }
      return;
    }
    if (kind === "fbwg.leave") {
      if (coop() && from === NET.partner)
        stopCoop((m.fromName || "对方") + " 已结束联机", false);
      return;
    }
    if (kind === "fbwg.ctl") {
      if (!from || !me || from === me) return;
      if (!coop() || from !== NET.partner) return;
      onCtlAsk(m);
      return;
    }
    if (kind !== "fbwg.state") return;
    if (!(window.MPFbwg && window.MPFbwg.open)) return;
    if (!from || !me || from === me) return;
    /* 双方同意之后才接受快照；不再见谁都自动配对 */
    if (!coop() || from !== NET.partner) return;
    const hostMeNow = me < from;
    NET.lastRecv = Date.now();
    NET.local = hostMeNow ? "ice" : "fire";
    if (typeof m.snt === "number") NET.peerSnt = m.snt;
    /* 真正的往返延迟：对方把收到的 snt 原样带回来，不依赖两台机器的系统时钟 */
    if (typeof m.echo === "number" && m.echo > 0) {
      const rtt = Date.now() - m.echo;
      if (rtt >= 0 && rtt < 2000) NET.latency = rtt;
    }
    /* 快照序号：乱序/迟到的那一帧直接丢，别让位置往回跳 */
    if (typeof m.seq === "number") {
      if (m.seq <= NET.rxSeq) return;
      NET.rxSeq = m.seq;
    }
    /* 关卡跟房主（uid 小的）走 */
    if (!hostMeNow && typeof m.level === "number" && m.level !== S.level) { loadLevel(m.level); return; }
    if (!hostMeNow && typeof m.reset === "number" && m.reset > NET.reset) {
      NET.reset = m.reset; loadLevel(S.level); return;
    }
    if (typeof m.level === "number" && m.level !== S.level) return;
    if (m.started) S.started = true;   // 同伴先动也算本关已开始，房主时钟跟着走
    if (!hostMeNow && typeof m.t === "number") {
      const dt = m.t - S.t;
      if (Math.abs(dt) > 2) S.t = m.t;
      else S.t += dt * 0.5;                              // 共用房主时钟，浮桥相位才一致
    }
    if (!hostMeNow && Array.isArray(m.boxes)) {
      for (let i = 0; i < LV.boxes.length && i < m.boxes.length; i++) {
        const b = LV.boxes[i], p = m.boxes[i];
        const dx = Number(p[0]) - b.x, dy = Number(p[1]) - b.y;
        if (Math.abs(dx) > 60 || Math.abs(dy) > 60) { b.x += dx; b.y += dy; }
        else { b.x += dx * 0.5; b.y += dy * 0.5; }
        b.vx = 0; b.vy = 0;
      }
    }
    if (!hostMeNow && typeof m.gates === "string") applyGates(m.gates);
    if (!hostMeNow && typeof m.btns === "string") {
      for (let i = 0; i < LV.buttons.length; i++) {
        const bt = LV.buttons[i];
        bt.on = m.btns.indexOf(bt.k) >= 0;
      }
    }
    if (!hostMeNow && m.lev && typeof m.lev === "object") {
      for (const k in LV.lev) if (k in m.lev) LV.lev[k] = m.lev[k] ? 1 : 0;
    }
    if (!hostMeNow && Array.isArray(m.ss)) {
      for (let i = 0; i < LV.seesaws.length && i < m.ss.length; i++)
        LV.seesaws[i].a = Math.max(-0.24, Math.min(0.24, Number(m.ss[i]) || 0));
    }
    const rcKind = NET.local === "ice" ? "fire" : "ice";
    /* 同伴的死亡数并进来：两边各自只模拟自己那只娃，不互换就会全记在一头 */
    if (Array.isArray(m.deaths)) {
      const di = Math.max(0, m.deaths[0] | 0), df = Math.max(0, m.deaths[1] | 0);
      const dPeer = rcKind === "ice" ? di : df;
      if (S.deathsBy[rcKind] !== dPeer) {
        S.deathsBy[rcKind] = dPeer;
        S.deaths = S.deathsBy.ice + S.deathsBy.fire;
      }
    }
    if (m.self && m.self.kind === rcKind) {
      NET.rx.seen = true;
      NET.rx.x = Number(m.self.x) || 0;
      NET.rx.y = Number(m.self.y) || 0;
      NET.rx.vx = Number(m.self.vx) || 0;
      NET.rx.vy = Number(m.self.vy) || 0;
      NET.rx.face = m.self.face === -1 ? -1 : 1;
      NET.rx.at = performance.now();
      /* 快照进缓冲，渲染端延迟 72ms 做两点插值 */
      NET.buf.push({ at: NET.rx.at, x: NET.rx.x, y: NET.rx.y,
                     vx: NET.rx.vx, vy: NET.rx.vy, face: NET.rx.face });
      const nowP = NET.rx.at;
      while (NET.buf.length > 60) NET.buf.shift();
      while (NET.buf.length > 2 && NET.buf[0].at < nowP - 800) NET.buf.shift();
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
    NET.tick++;
    if (NET.tick % 30 === 0) paintNet();
    /* 每 5 秒报一次“我还在庙里”，服务端据此维护匹配名单 */
    if (NET.tick % 300 === 0 && window.MPFbwg && window.MPFbwg.open) sendPresence();
    if (coop()) {
      sendState();                                          // 约 60 Hz
      if (Date.now() - NET.lastRecv > 4000) {
        NET.partner = 0; NET.on = false; NET.rx.seen = false; NET.rxSeq = 0;
        NET.buf.length = 0;
        askClear();
        toast("同伴掉线了，先回到单人双控");
        paintNet();
        sendPresence();
      }
    }
  }

  /* --- 联机匹配：名单 / 邀请 / 同意拒绝 / 角色提示 --------------------- */
  function sendPresence() {
    const n = netMod();
    if (!n || !n.presence) return;
    n.presence({ on: !!(window.MPFbwg && window.MPFbwg.open), busy: coop() ? NET.partner : 0 });
  }
  function startCoop(pid) {
    pid = pid | 0;
    if (pid <= 0) return;
    const me = netUid();
    if (!me) return;
    NET.on = true;
    NET.partner = pid;
    NET.local = me < pid ? "ice" : "fire";
    NET.reset = 0;
    NET.rx.seen = false; NET.rxSeq = 0; NET.peerSnt = 0;
    NET.buf.length = 0;
    askClear();
    NET.lastRecv = Date.now();
    NET.incoming = null;
    NET.players = NET.players.filter(function (p) { return (p.id | 0) !== pid; });
    closeMatch(true);
    sendPresence();
    sendState();
    paintNet();
    showMatchSuccess(pid);
  }
  function stopCoop(msg, notify) {
    const pid = NET.partner;
    if (notify && pid) { const n = netMod(); if (n && n.leave) n.leave(pid); }
    NET.on = false; NET.partner = 0;
    NET.rx.seen = false; NET.rxSeq = 0; NET.peerSnt = 0;
    NET.buf.length = 0;
    askClear();
    NET.incoming = null;
    if (NET.matchOpen) closeMatch();
    paintNet();
    if (msg) toast(msg);
    sendPresence();
  }
  function openMatch() {
    if (!matchEl) return;
    if (!(window.MPFbwg && window.MPFbwg.open)) return;
    NET.matchOpen = true;
    NET.matchMode = "list";
    NET.matchTarget = 0; NET.matchName = "";
    S.keys = {};
    matchEl.hidden = false;
    paintMatch();
    sendPresence();
    const n = netMod();
    if (n && n.list) n.list();
    clearInterval(NET.listTimer);
    NET.listTimer = setInterval(function () {
      if (!NET.matchOpen) { clearInterval(NET.listTimer); return; }
      const nn = netMod();
      if (nn && nn.list) nn.list();
    }, 2000);
    paintNet();
  }
  function closeMatch(keepOpen) {
    NET.matchOpen = !!keepOpen ? NET.matchOpen : false;
    if (!keepOpen) {
      NET.matchMode = ""; NET.matchTarget = 0; NET.matchName = "";
      if (matchEl) matchEl.hidden = true;
    }
    clearTimeout(NET.matchTimer);
    clearInterval(NET.listTimer);
    paintNet();
  }
  function showIncoming(from, name) {
    NET.returnToList = NET.matchOpen && !NET.incoming && NET.matchMode === "list";
    NET.incoming = { id: from, name: name || ("玩家 #" + from) };
    NET.matchOpen = true;
    NET.matchMode = "incoming";
    S.keys = {};
    matchEl.hidden = false;
    paintMatch();
    paintNet();
  }
  function acceptInvite() {
    const inv = NET.incoming;
    if (!inv) return;
    NET.incoming = null;
    const n = netMod();
    if (n && n.reply) n.reply(inv.id, true);
    startCoop(inv.id);
  }
  function rejectInvite() {
    const inv = NET.incoming;
    if (!inv) return;
    NET.incoming = null;
    const n = netMod();
    if (n && n.reply) n.reply(inv.id, false);
    toast("已拒绝 " + inv.name + " 的联机申请");
    if (NET.returnToList) { NET.matchMode = "list"; paintMatch(); }
    else closeMatch();
  }
  function invitePlayer(id, name) {
    if (!id) return;
    NET.matchMode = "waiting";
    NET.matchTarget = id | 0;
    NET.matchName = name || playerName(id);
    paintMatch();
    const n = netMod();
    if (n && n.invite) n.invite(NET.matchTarget);
    clearTimeout(NET.matchTimer);
    NET.matchTimer = setTimeout(function () {
      if (NET.matchMode === "waiting" && NET.matchTarget === (id | 0)) {
        NET.matchMode = "timeout";
        paintMatch();
      }
    }, 30000);
  }
  function showMatchSuccess(pid) {
    NET.matchOpen = true;
    NET.matchMode = "success";
    NET.matchTarget = pid | 0;
    NET.matchName = playerName(pid);
    matchEl.hidden = false;
    paintMatch();
    paintNet();
    clearTimeout(NET.matchTimer);
    NET.matchTimer = setTimeout(function () {
      if (NET.matchMode === "success") closeMatch();
    }, 8000);
  }
  /* 匹配弹窗：一个浮层复用在“匹配中 / 等待 / 被拒绝 / 收到邀请 / 联机成功” */
  function paintMatch() {
    if (!matchEl) return;
    if (!NET.matchOpen && !NET.incoming) { matchEl.hidden = true; return; }
    matchEl.hidden = false;
    matchEl.textContent = "";
    const box = el("div", "fw-win-box fw-match-box");
    const addBtn = function (parent, text, main, fn) {
      const b = el("button", "fw-btn" + (main ? " main" : ""), text);
      b.type = "button";
      b.style.pointerEvents = "auto";
      b.onclick = fn;
      parent.appendChild(b);
      return b;
    };
    const btns = el("div", "fw-win-btns");
    if (NET.incoming) {
      box.appendChild(el("h3", null, "收到联机申请"));
      box.appendChild(el("p", null, (NET.incoming.name || "对方") + " 想和你一起玩森林冰火人。"));
      box.appendChild(el("p", "fw-match-hint", "同意后你们分别操控冰娃和火娃。"));
      addBtn(btns, "同意联机", true, acceptInvite);
      addBtn(btns, "拒绝", false, rejectInvite);
    } else if (NET.matchMode === "success") {
      const ice = NET.local === "ice";
      box.appendChild(el("h3", null, "联机成功"));
      box.appendChild(el("p", "fw-match-role " + (ice ? "ice" : "fire"),
        "你操控：" + (ice ? "冰娃" : "火娃")));
      box.appendChild(el("p", "fw-match-hint",
        touchScreen.matches ? "左手控制方向，右手跳跃" : ice ? "移动 A / D　跳跃 W" : "移动 ← / →　跳跃 ↑"));
      box.appendChild(el("p", "fw-match-hint", "另一只娃由同伴操控，两人同时到各自的门才通关。"));
      addBtn(btns, "开始游戏", true, function () { closeMatch(); });
    } else if (NET.matchMode === "waiting") {
      box.appendChild(el("h3", null, "等待对方同意…"));
      box.appendChild(el("p", null, "已向 " + (NET.matchName || "对方") + " 发送联机申请，请稍候。"));
      addBtn(btns, "取消申请", false, function () { closeMatch(); });
    } else if (NET.matchMode === "rejected") {
      box.appendChild(el("h3", null, "联机申请被拒绝"));
      box.appendChild(el("p", null, (NET.matchName || "对方") + " 拒绝了你的联机申请。"));
      addBtn(btns, "重新匹配", true, function () { NET.matchMode = "list"; paintMatch(); });
      addBtn(btns, "关闭", false, function () { closeMatch(); });
    } else if (NET.matchMode === "offline") {
      box.appendChild(el("h3", null, "对方已离开"));
      box.appendChild(el("p", null, (NET.matchName || "对方") + " 已经不在元素庙里了。"));
      addBtn(btns, "重新匹配", true, function () { NET.matchMode = "list"; paintMatch(); });
      addBtn(btns, "关闭", false, function () { closeMatch(); });
    } else if (NET.matchMode === "busy") {
      box.appendChild(el("h3", null, "对方正在联机"));
      box.appendChild(el("p", null, (NET.matchName || "对方") + " 正在和别的玩家联机，稍后再试。"));
      addBtn(btns, "重新匹配", true, function () { NET.matchMode = "list"; paintMatch(); });
      addBtn(btns, "关闭", false, function () { closeMatch(); });
    } else if (NET.matchMode === "timeout") {
      box.appendChild(el("h3", null, "对方没有响应"));
      box.appendChild(el("p", null, "你可以换一位玩家再申请，或稍后再试。"));
      addBtn(btns, "重新匹配", true, function () { NET.matchMode = "list"; paintMatch(); });
      addBtn(btns, "关闭", false, function () { closeMatch(); });
    } else {
      box.appendChild(el("h3", null, "联机匹配中"));
      box.appendChild(el("p", "fw-match-hint", "选择一位同样打开了元素庙的玩家，向对方发送联机申请。"));
      const list = el("div", "fw-match-list");
      if (!NET.players.length) {
        list.appendChild(el("p", "fw-match-empty", "当前没有其他玩家打开元素庙。"));
      } else {
        for (let i = 0; i < NET.players.length; i++) {
          const p = NET.players[i];
          const row = el("div", "fw-match-row");
          row.appendChild(el("span", "fw-match-name", p.nickname || ("玩家 #" + p.id)));
          if (p.busy) row.appendChild(el("span", "fw-match-busy", "联机中"));
          else addBtn(row, "申请联机", true, (function (id, name) {
            return function () { invitePlayer(id, name); };
          })(p.id | 0, p.nickname));
          list.appendChild(row);
        }
      }
      box.appendChild(list);
      addBtn(btns, "刷新名单", false, function () {
        const n = netMod(); if (n && n.list) n.list();
      });
      addBtn(btns, "关闭", false, function () { closeMatch(); });
    }
    box.appendChild(btns);
    matchEl.appendChild(box);
  }
  /* 重开确认弹窗：等待 / 被申请 / 已同意等同步 */
  function paintAsk() {
    if (!askEl) return;
    if (!NET.ask) { askEl.hidden = true; askEl.textContent = ""; return; }
    askEl.hidden = false;
    askEl.textContent = "";
    const a = NET.ask;
    const box = el("div", "fw-win-box fw-ask-box");
    const btns = el("div", "fw-win-btns");
    const addBtn = function (text, main, fn) {
      const b = el("button", "fw-btn" + (main ? " main" : ""), text);
      b.type = "button";
      b.style.pointerEvents = "auto";
      b.onclick = fn;
      btns.appendChild(b);
    };
    const lvTxt = "第 " + ((a.level | 0) + 1) + " 关";
    if (a.mode === "incoming") {
      box.appendChild(el("h3", null, "同伴申请重开"));
      box.appendChild(el("p", null, (a.who || "同伴") + " 想"
        + ((a.level | 0) === S.level ? "重新开始本关" : "进入 " + lvTxt) + "。"));
      box.appendChild(el("p", "fw-match-hint", "同意后两边一起重开，两个角色都回到出生点。"));
      addBtn("同意重开", true, function () { askReply(true); });
      addBtn("拒绝", false, function () { askReply(false); });
    } else if (a.mode === "wait") {
      box.appendChild(el("h3", null, "等待同伴同意…"));
      box.appendChild(el("p", null, "重开申请（" + lvTxt + "）已发给同伴，同意后两边一起重开。"));
      addBtn("取消申请", false, askCancel);
    } else {
      box.appendChild(el("h3", null, "同伴已同意"));
      box.appendChild(el("p", null, "正在同步新一局，两个角色都会回到出生点…"));
    }
    box.appendChild(btns);
    askEl.appendChild(box);
  }

  /* --- 渲染 ----------------------------------------------------------- */
  let cv = null, g2 = null, toastEl = null, resultEl = null, pickEl = null, matchEl = null, askEl = null, pickBtn = null, netBtn = null, recBtn = null, recEl = null, boxBtn = null;
  let hud = {}, needsPaint = true, lastNet = 0;
  const ROUTES = [
    "向左跳上石阶，踩拉杆后走上金梯。推箱压住紫钮，各进同色门。",
    "跳下石桥，踩左侧紫钮。借吊桥进蓝门，火娃走下层。",
    "分踩两侧按钮，乘中间升降台，再从左侧上到双门。",
    "从两侧乘梯向上，越过异色池，落到中央门台。",
    "冰娃到右下踩拉杆，放桥过绿泥，再踩门前的紫钮。",
    "跳到两侧金梯上方，乘梯去门廊。井底拉杆可升桥。",
    "沿中央石阶向上，踩两根拉杆升起通往两侧的木桥。",
    "先踩两个紫钮，火娃从跷跷板上进红门，冰娃走下层。"
  ];

  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    S.toastT = 1800;
  }

  // 预烘焙柔光，移动的小物件每帧只需贴图。
  const lights = new Map();
  function bloom(x, y, radius, color, alpha) {
    let img = lights.get(color);
    if (!img) {
      img = document.createElement("canvas"); img.width = img.height = 96;
      const c = img.getContext("2d"), a = c.createRadialGradient(48,48,1,48,48,48);
      a.addColorStop(0,color); a.addColorStop(1,color + "00");
      c.fillStyle = a; c.fillRect(0,0,96,96); lights.set(color,img);
    }
    g2.globalAlpha = alpha; g2.drawImage(img,x-radius,y-radius,radius*2,radius*2); g2.globalAlpha = 1;
  }
  function poly(c, color, xy, outline, width = 2) {
    c.beginPath(); c.moveTo(xy[0],xy[1]);
    for (let k=2;k<xy.length;k+=2) c.lineTo(xy[k],xy[k+1]);
    c.closePath(); c.fillStyle = color; c.fill();
    if (outline) { c.strokeStyle = outline; c.lineWidth = width; c.stroke(); }
  }
  function drawChar(ch) {
    const fire = ch.kind === "fire", c = g2;
    const x = Math.round(ch.x+BW/2), y = Math.round(ch.y+BH);
    const accent = fire ? "#ff582e" : "#40dfff", shade = fire ? "#b3291a" : "#0873bd";
    const light = fire ? "#ffed7e" : "#e0ffff", ink = fire ? "#461225" : "#061e44";
    const air = ch.kind === NET.local || !coop() ? !ch.g : Math.abs(ch.vy) > .5;
    const run = !air && Math.abs(ch.vx) > .1;
    const bob = Math.sin(S.frame * .09 + (fire ? 1.5 : 0));
    const stride = run ? Math.sin(S.frame * .37)*4 : air ? 3 : 0;
    bloom(x, y-21, 36, accent, .45);
    c.save(); c.translate(x,y); c.scale(ch.face,1);
    c.lineJoin="round"; c.lineCap="round";
    c.fillStyle="#0008";c.beginPath();c.ellipse(0,-1,10,2,0,0,Math.PI*2);c.fill();
    function limb(ax,ay,bx,by) {
      c.beginPath();c.moveTo(ax,ay);c.lineTo(bx,by);
      c.lineWidth=5;c.strokeStyle=ink;c.stroke();c.lineWidth=3;c.strokeStyle=accent;c.stroke();
    }
    for (const d of [-1,1]) {
      limb(2*d,-8,4*d+stride*d,-2-(air && d>0 ? 3 : 0));
      limb(3*d,-13,d*(8-stride*.5),air?-16:-8);
    }
    c.translate(0,air?-1:run?-Math.abs(stride)*.45:bob*.75);
    poly(c,shade,[-5,-15,5,-15,6,-6,0,-5,-6,-6],ink);
    poly(c,accent,[-6,-15,6,-15,4,-7,-4,-7]);
    poly(c,light,[-3,-13,3,-13,0,-9]);
    const skin=c.createLinearGradient(0,-39,0,-12);
    skin.addColorStop(0,light);skin.addColorStop(.52,fire?"#ff7721":"#50eaff");skin.addColorStop(1,fire?"#f32f17":"#0a92ef");
    c.fillStyle=skin;c.strokeStyle=ink;c.lineWidth=2.2;c.beginPath();
    if(fire) {
      c.moveTo(-13,-24);c.quadraticCurveTo(-14,-29,-10,-39+bob*3);
      c.lineTo(-5,-32);c.quadraticCurveTo(1,-38,-1+bob*2,-46);
      c.quadraticCurveTo(8,-39,8,-31);c.lineTo(12,-36-bob*3);
      c.quadraticCurveTo(17,-20,9,-15);c.quadraticCurveTo(0,-9,-9,-15);c.quadraticCurveTo(-13,-18,-13,-24);
    } else {
      c.arc(0,-25,13,0,Math.PI*2);
    }
    c.closePath();c.fill();c.stroke();
    if(!fire){
      poly(c,"#55daff",[-6,-37,-3,-43,3,-44,7,-39,4,-35],ink,1.6);
      poly(c,light,[-4,-37,-2,-42,3,-42,1,-39]);
      for(const d of [-1,1]){
        poly(c,"#92f9ff",[0,-36,6*d,-37,12*d,-33,15*d,-27,6*d,-29],ink,1.5);
        poly(c,"#fff",[1*d,-35,7*d,-35,10*d,-32,6*d,-32]);
      }
      poly(c,light,[-3,-34,0,-37,3,-34,0,-28],ink,1.4);
    } else {
      poly(c,"#fff289",[-6,-30,0,-34,2,-40+bob,5,-31,2,-29]);
    }
    const blink = (S.frame + (fire ? 46 : 0)) % 198 < 6;
    for(const d of [-1,1]) {
      const ex=d*5+1;
      c.fillStyle=ink;c.beginPath();c.ellipse(ex,-23,2.45,blink?.65:3.35,0,0,Math.PI*2);c.fill();
      if(!blink){c.fillStyle="#fff";c.fillRect(ex-.6,-25,1.7,2);}
      c.fillStyle=light;c.fillRect(d*9-1,-20,3,1.6);
    }
    c.strokeStyle=ink;c.lineWidth=1.5;c.beginPath();c.moveTo(-1.5,-18.5);c.quadraticCurveTo(1,-16,3.5,-18.5);c.stroke();
    if (S.atDoor[ch.kind]) poly(c,light,[-6,-49,-4,-51,-1,-48,5,-55,7,-53,-1,-44],ink,1.3);
    c.restore();
  }

  /* --- 场景绘制：静态砖石层 + 动态元素 -------------------------------- */
  let stat = null;
  function hash2(a, b) {
    let h = (a * 374761393 + b * 668265263) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function vine(c, x, y, length, seed) {
    const bend = (n) => x + Math.sin(seed + n*.085)*4;
    c.beginPath(); c.moveTo(x,y);
    for(let n=3;n<length;n+=3) c.lineTo(bend(n),y+n);
    c.strokeStyle="#234127"; c.lineWidth=2; c.stroke();
    for(let n=3, d=1;n<length;n+=6,d*=-1){
      const xx=bend(n), yy=y+n, a=(5+hash2(seed,n)*6)*(1-n/length*.49)*d;
      poly(c,"#163727",[xx,yy,xx+a*.53,yy-2,xx+a,yy+6,xx+a*.35,yy+6]);
      poly(c,n%4===1?"#487f35":"#619638",[xx,yy,xx+a*.56,yy-2,xx+a,yy+5,xx+a*.34,yy+3]);
      poly(c,"#93b744",[xx,yy,xx+a*.5,yy-2,xx+a*.82,yy+2]);
    }
  }
  function stoneTile(c,x,y,rr,cc,edge) {
    const h=hash2(cc,rr), cap=LV.grid[rr-1]?.[cc] !== "#";
    const moss=hash2(cc+11,rr+6);
    c.fillStyle="#232a1e"; c.fillRect(x,y,T,T);
    const tone = edge ? ["#605d39","#565837","#656042"] : ["#89805a","#948962","#827951","#766e4d"];
    const side = tone[Math.floor(h*tone.length)%tone.length];
    c.fillStyle=side; c.fillRect(x+1,y+1,23,22);
    c.fillStyle="#ffffff20";c.fillRect(x+2,y+1,21,3);c.fillRect(x+2,y+3,2,15);
    c.fillStyle="#1f291e65";c.fillRect(x+1,y+19,23,4);c.fillRect(x+21,y+3,3,17);
    for(let n=0;n<11;n++){
      c.fillStyle=n%3?"#322a192f":"#e8d29b33";
      c.fillRect(x+Math.floor(hash2(cc+n,rr+6)*19),y+3+Math.floor(hash2(cc+21,n+rr)*16),2+n%4,1+n%3);
    }
    if(h>.74) poly(c,"#39382ea8",[x+10,y,x+15,y+8,x+11,y+11,x+14,y+17,x+8,y+10,x+12,y+7]);
    if (cap || edge || moss < .23) {
      c.fillStyle=cap?"#dfca88":"#9c9968";c.fillRect(x,y,T,2);
      if (moss>.30 || edge) {
        const w = 8+Math.floor(16*h);
        c.fillStyle="#3d602a"; c.fillRect(x,y+1,w,4);c.fillRect(x+3,y+3,Math.ceil(w/2),4);
        c.fillStyle="#76a636";c.fillRect(x,y,w-2,3);c.fillRect(x+4,y+2,4,3);
        c.fillStyle="#bdd665";c.fillRect(x,y,w-5,1);
        if (cap && !edge) for(let i=0;i<3;i++){
          const u=x+3+i*3;
          poly(c,i===1?"#93be46":"#638730",[u,y+2,u-4+i*3,y-1-6*hash2(cc+i,rr),u+2,y+2]);
        }
      }
    }
  }

  function ruinGarden(c) {
    // 墙后的三座拱廊与林间斜光只在换关时绘制一次。
    for (const x of [151,480,809]) {
      const y=x===480?130:204;
      c.save();
      c.beginPath();c.arc(x,y,102,Math.PI,2*Math.PI);
      c.lineTo(x+102,675);c.lineTo(x-102,675);c.closePath();
      c.lineWidth=27;c.strokeStyle="#141f19";c.stroke();
      c.lineWidth=21;c.strokeStyle="#293126";c.stroke();
      c.setLineDash([19,3]);c.lineWidth=17;c.strokeStyle="#363d2d";c.stroke();c.setLineDash([]);
      c.clip();
      const sky=c.createLinearGradient(x,y-98,x,630);
      sky.addColorStop(0,"#607745");sky.addColorStop(.28,"#2b4937");sky.addColorStop(1,"#0b211e");
      c.fillStyle=sky;c.fillRect(x-110,20,220,685);
      for(let k=0;k<9;k++){
        const tx=x-102+hash2(x,k)*208, lean=hash2(k,x)*80-40;
        const col=k<5?"#21392b85":"#12281ecd";
        poly(c,col,[tx-14,683,tx+lean-5,0,tx+lean+6,0,tx+15,683]);
        const ty=y+20+hash2(x,k+3)*300;
        poly(c,col,[tx+lean*.5,ty,tx+lean*.66-50,ty-60,tx+lean*.5,ty-16,tx+lean*.7+54,ty-87]);
      }
      for(let k=0;k<47;k++){
        const tx=x-115+hash2(k+8,x)*230, ty=y-90+hash2(k,x+71)*100;
        c.fillStyle=k%3?"#233c23bb":"#355533cc";
        c.beginPath();c.arc(tx,ty,7+hash2(x,k)*21,0,7);c.fill();
      }
      c.restore();
    }
    for(let i=0;i<10;i++){
      const x=hash2(i,344)*1010, w=10+hash2(i,204)*80;
      const light=c.createLinearGradient(0,10,0,630);
      light.addColorStop(0,"#f5fda21d");light.addColorStop(1,"#e6ffb400");
      poly(c,light,[x,0,x+w,0,x+w-140,650,x-260,650]);
    }
    for(let i=0;i<43;i++){
      const x=hash2(i,84)*960;
      vine(c,x,16,18+Math.pow(hash2(i,561),2)*124,i);
    }
  }
  function buildStatic() {
    if (!cv) return;
    stat = document.createElement("canvas");
    stat.width = cv.width; stat.height = cv.height;
    const c = stat.getContext("2d");
    const grd = c.createLinearGradient(0, 0, 0, stat.height);
    grd.addColorStop(0, "#1c1f15"); grd.addColorStop(0.55, "#20241a"); grd.addColorStop(1, "#171a12");
    c.fillStyle = grd; c.fillRect(0, 0, stat.width, stat.height);
    /* 地宫底：整屏错缝橄榄砖墙 */
    const BRW = 24, BRH = 12;
    for (let ry = 0, row = 0; ry < stat.height; ry += BRH, row++) {
      const off = (row % 2) * (BRW / 2);
      for (let bx = -BRW; bx < stat.width + BRW; bx += BRW) {
        const x = bx + off, y = ry;
        const hs = hash2(Math.floor(x / 7) + 40, Math.floor(y / 5) + 40);
        c.fillStyle = hs < 0.33 ? "#23261b" : hs < 0.66 ? "#262a1d" : "#212419";
        c.fillRect(x + 1, y + 1, BRW - 2, BRH - 2);
        c.fillStyle = "rgba(255,255,255,.028)";
        c.fillRect(x + 1, y + 1, BRW - 2, 1);
        c.fillStyle = "rgba(0,0,0,.16)";
        c.fillRect(x + 1, y + BRH - 2, BRW - 2, 1);
        if (hs > 0.8) { c.fillStyle = "rgba(92,122,60,.16)"; c.fillRect(x + 3, y + 3, 8 + Math.floor(hs * 10), 2); }
      }
    }
    ruinGarden(c);
    c.fillStyle = "#04151055"; c.fillRect(0,0,stat.width,stat.height);
    for(const [col,row] of LV.solid) {
      c.fillStyle="#050d0c70";c.fillRect(col*T-2,row*T+6,T+4,T+3);
      c.fillStyle="#0d181435";c.fillRect(col*T-4,row*T+10,T+8,T+5);
    }
    for (let rr = 0; rr < ROWS; rr++) {
      for (let cc = 0; cc < COLS; cc++) {
        const ch = (LV.grid[rr] || "")[cc] || ".";
        if (ch === "#") {
          const edge = cc === 0 || cc === COLS - 1 || rr === 0;
          stoneTile(c, cc * T, rr * T, rr, cc, edge);
        }
      }
    }
    for (const [cc,rr] of LV.solid) {
      if (!rr || rr===ROWS-1 || LV.grid[rr+1][cc]!=="." || hash2(cc,rr+19)>.28) continue;
      vine(c,cc*T+9,rr*T+T-4,9+hash2(cc,rr)*29,rr*40+cc);
    }
  }
  /* 三色池：在支撑石体里挖出凹槽、液面压到石面以下，两端留石唇——
     看起来是嵌进地宫石地的下沉水池，而不是浮在空中的色块。
     整段水池只在最左一格画一次（左邻同色则跳过），避免半透明叠加深浅不匀。 */
  function drawLiquid(c, r, ch) {
    const row = LV.grid[r] || "";
    if (row[c - 1] === ch) return;
    let e = c;
    while (row[e + 1] === ch) e++;
    const x0 = c * T, x1 = (e + 1) * T, f = S.frame;
    const gY = (r + 1) * T;                       // 池沿 = 支撑石体顶面
    const surf = gY + 3 + Math.sin(f * 0.055 + x0 * 0.05) * 1.1;
    const bot = gY + 18;
    const L = x0 + 3, R = x1 - 3;                 // 两端各留 3px 石唇
    /* 凹槽内腔（挖进支撑石体，开口压过地面高光线） */
    const cav = g2.createLinearGradient(0, gY - 3, 0, bot + 3);
    cav.addColorStop(0, "#17120c");
    cav.addColorStop(1, "#0a0806");
    g2.fillStyle = cav;
    g2.fillRect(L, gY - 3, R - L, bot + 3 - (gY - 3));
    /* 内腔两侧阴影与底沿 */
    g2.fillStyle = "rgba(0,0,0,.5)";
    g2.fillRect(L, gY - 3, 1, bot + 3 - (gY - 3));
    g2.fillRect(R - 1, gY - 3, 1, bot + 3 - (gY - 3));
    g2.fillRect(L, bot + 2, R - L, 1);
    /* 液面以上、内壁上的反光 */
    const glowCol = ch === "W" ? "rgba(110,200,255,.10)" : ch === "L" ? "rgba(255,120,60,.13)" : "rgba(160,230,90,.10)";
    g2.fillStyle = glowCol;
    g2.fillRect(L + 2, surf - 2, R - L - 4, 2);
    /* 液体主体：液面在地面以下，颜色分三型 */
    const P = ch === "W"
      ? { deep: "#105880", mid: "#129fcf", hi: "#4dd8f7", line: "#a8e2ff", spark: "rgba(170,230,255,.5)" }
      : ch === "L"
        ? { deep: "#c51f0b", mid: "#ff4812", hi: "#ffbf37", line: "#ffc07a", spark: "rgba(255,214,120,.55)" }
        : { deep: "#20430f", mid: "#4b8530", hi: "#8ec842", line: "#c8f08a", spark: "rgba(214,255,150,.5)" };
    const reflection = g2.createLinearGradient(0,surf-24,0,surf);
    reflection.addColorStop(0,P.mid+"00"); reflection.addColorStop(1,P.mid+"55");
    g2.fillStyle=reflection;g2.fillRect(L,surf-24,R-L,24);
    const lg = g2.createLinearGradient(0, surf, 0, bot);
    lg.addColorStop(0, P.mid); lg.addColorStop(1, P.deep);
    g2.fillStyle = lg;
    g2.fillRect(L + 1, surf + 1, R - L - 2, bot - surf - 1);
    /* 波峰：分小段起伏的亮线 */
    for (let sx = L + 1; sx < R - 1; sx += 6) {
      const wy = surf + Math.sin(f * 0.06 + sx * 0.12) * 0.8;
      const w = Math.min(6, R - 1 - sx);
      g2.fillStyle = P.hi; g2.fillRect(sx, wy, w, 2);
      g2.fillStyle = P.line; g2.fillRect(sx, wy, w, 1);
    }
    /* 液面下的气泡 / 火星，贴着液面漂 */
    g2.fillStyle = P.spark;
    const n = Math.max(1, Math.floor((R - L) / 30));
    for (let i = 0; i < n; i++) {
      const sx = L + 5 + ((i * 37 + Math.floor(f / 2)) % Math.max(8, R - L - 10));
      const sy = surf + 3 + ((i * 13 + Math.floor(f / 3)) % Math.max(4, bot - surf - 5));
      g2.fillRect(sx, sy, 2, 2);
    }
    /* 池沿两端的石唇：小石块压住开口两角 */
    g2.fillStyle = "#8d8268";
    g2.fillRect(L - 2, gY - 2, 4, 3);
    g2.fillRect(R - 2, gY - 2, 4, 3);
    g2.fillStyle = "#b7aa88";
    g2.fillRect(L - 2, gY - 2, 4, 1);
    g2.fillRect(R - 2, gY - 2, 4, 1);
    g2.fillStyle = "rgba(0,0,0,.35)";
    g2.fillRect(L - 2, gY + 1, 4, 1);
    g2.fillRect(R - 2, gY + 1, 4, 1);
  }
  function drawMotes() {
    for (let i = 0; i < 22; i++) {
      const px = (hash2(i, 21) * COLS * T + Math.sin(S.frame * 0.008 + i) * 18) % (COLS * T);
      const py = (hash2(i, 33) * ROWS * T - S.frame * (0.25 + hash2(i, 4) * 0.3)) % (ROWS * T);
      const y = py < 0 ? py + ROWS * T : py;
      const pulse = .5 + Math.sin(S.frame * .034 + i) * .38;
      bloom(px, y, 14 + 9*pulse, "#eeff85", pulse*.22);
      g2.fillStyle = "rgba(255,249,161," + pulse + ")";
      g2.fillRect(px, y, 2, 2);
    }
  }
  let vign = null;
  function drawVignette() {
    if (!vign) {
      vign = g2.createRadialGradient(cv.width / 2, cv.height / 2, cv.height * 0.35, cv.width / 2, cv.height / 2, cv.height * 0.82);
      vign.addColorStop(0, "rgba(0,0,0,0)");
      vign.addColorStop(1, "rgba(0,0,0,.24)");
    }
    g2.fillStyle = vign;
    g2.fillRect(0, 0, cv.width, cv.height);
  }
  function drawBox(b) {
    const x = Math.round(b.x), y = Math.round(b.y);
    g2.fillStyle="#151913";g2.fillRect(x-2,y-2,BOX+4,BOX+3);
    g2.fillStyle = "#d1d3ce"; g2.fillRect(x, y, BOX, BOX);
    g2.fillStyle = "#b3b8c0"; g2.fillRect(x + 1, y + 1, BOX - 2, 3);
    g2.fillStyle = "#5f646d"; g2.fillRect(x + 1, y + BOX - 3, BOX - 2, 2);
    g2.fillStyle = "#70757e"; g2.fillRect(x + 2, y + 4, 2, BOX - 8); g2.fillRect(x + BOX - 4, y + 4, 2, BOX - 8);
    g2.fillStyle = "#565b63";
    g2.fillRect(x + 5, y + 5, BOX - 10, 1); g2.fillRect(x + 5, y + BOX - 6, BOX - 10, 1);
    g2.fillStyle = "#ffda62";
    for(const dx of [0,BOX-5]) for(const dy of [0,BOX-5])g2.fillRect(x+dx,y+dy,5,5);
    g2.fillStyle = "rgba(255,255,255,.35)"; g2.fillRect(x + BOX / 2 - 2, y + BOX / 2 - 2, 2, 1);
  }
  function drawButton(bt) {
    const x = bt.c * T, y = bt.r * T;
    /* 石座 */
    g2.fillStyle = "#57503e"; g2.fillRect(x + 1, y + T - 8, T - 2, 8);
    g2.fillStyle = "#8a7f63"; g2.fillRect(x + 1, y + T - 8, T - 2, 2);
    /* 压力板 */
    g2.fillStyle = bt.on ? "#3f3358" : "#4a4238";
    g2.fillRect(x + 3, y + T - (bt.on ? 5 : 10), T - 6, bt.on ? 2 : 5);
    /* 紫色穹顶 */
    const cx = x + T / 2, base = y + T - 10;
    const r = bt.on ? 9 : 8;
    const dg = g2.createLinearGradient(cx - r, base - r, cx + r, base);
    dg.addColorStop(0, bt.on ? "#b596ff" : "#8468d8");
    dg.addColorStop(0.55, bt.on ? "#8a63e8" : "#6d54b8");
    dg.addColorStop(1, "#3c2c63");
    g2.fillStyle = dg;
    g2.beginPath(); g2.arc(cx, base, r, Math.PI, 0); g2.closePath(); g2.fill();
    g2.fillStyle = "rgba(255,255,255,.35)";
    g2.fillRect(cx - r + 3, base - r + 2, 3, 2);
    /* 金色尖钉 */
    g2.fillStyle = "#e8c33a";
    for (let i = -1; i <= 1; i++) {
      const sx = cx + i * 7;
      g2.beginPath(); g2.moveTo(sx - 2, base); g2.lineTo(sx, base - 6); g2.lineTo(sx + 2, base); g2.closePath(); g2.fill();
    }
    if (bt.on) {
      g2.fillStyle = "rgba(180,140,255,.22)";
      g2.beginPath(); g2.arc(cx, base, r + 5, Math.PI, 0); g2.closePath(); g2.fill();
    }
  }
  function drawGate(gt) {
    const x = gt.c * T, y = gt.r * T;
    if (gt.open) {
      g2.fillStyle = "#8a6d2a"; g2.fillRect(x + 1, y, 3, 6); g2.fillRect(x + T - 4, y, 3, 6);
      g2.fillStyle = "rgba(16,15,12,.22)"; g2.fillRect(x + 4, y, T - 8, T);
      g2.fillStyle = "#5b4a1e";
      for (let i = 0; i < 3; i++) g2.fillRect(x + 5 + i * 5, y, 2, 5);
      g2.fillStyle = "#c9a02f"; g2.fillRect(x + 1, y + 5, 2, 2); g2.fillRect(x + T - 3, y + 5, 2, 2);
    } else {
      g2.fillStyle = "#191712"; g2.fillRect(x, y, T, T);
      g2.fillStyle = "#8a6d2a"; g2.fillRect(x, y, 3, T); g2.fillRect(x + T - 3, y, 3, T);
      g2.fillStyle = "#2c2620";
      for (let i = 0; i < 3; i++) g2.fillRect(x + 6 + i * 6, y + 2, 3, T - 4);
      g2.fillStyle = "#c9a02f";
      g2.fillRect(x + 6 + ((Math.floor(S.frame / 8)) % 3) * 6, y + 2, 3, T - 4);
      g2.fillStyle = "#d9c27a"; g2.fillRect(x + 1, y + 3, 2, 2); g2.fillRect(x + T - 3, y + 3, 2, 2);
      g2.fillStyle = "rgba(255,220,130,.07)"; g2.fillRect(x, y, T, T);
    }
  }
  function woodPlank(x, y, w, h, tone) {
    const a = tone === "dark" ? "#6b4522" : "#7b4f28";
    const b = tone === "dark" ? "#8a5c30" : "#9a6a36";
    g2.fillStyle = a; g2.fillRect(x, y, w, h);
    g2.fillStyle = b; g2.fillRect(x, y, w, 2);
    g2.fillStyle = "#4e3214"; g2.fillRect(x, y + h - 2, w, 2);
    g2.fillStyle = "rgba(0,0,0,.18)";
    for (let i = 16; i < w - 4; i += 16) g2.fillRect(x + i, y + 2, 1, h - 4);
    g2.fillStyle = "#9aa0a8";
    g2.fillRect(x + 1, y + 2, 2, 3); g2.fillRect(x + w - 3, y + 2, 2, 3);
  }
  function drawMover(m) {
    const x = Math.round(m.x), y = Math.round(m.y);
    if (m.style === "trolley") {
      /* 顶梁 + 滑车 + 吊链 */
      const ay = m.chain ? m.chain.y : 72;
      g2.fillStyle = "#3a3428"; g2.fillRect(0, ay - 4, COLS * T, 5);
      g2.fillStyle = "#6e6450"; g2.fillRect(0, ay - 4, COLS * T, 1);
      g2.fillStyle = "#57503e";
      for (let i = 12; i < COLS * T; i += 48) g2.fillRect(i, ay - 3, 2, 3);
      const wx = x + m.w / 2;
      g2.strokeStyle = "#7a6a58"; g2.lineWidth = 2;
      g2.beginPath(); g2.moveTo(wx, ay); g2.lineTo(x + 6, y); g2.stroke();
      g2.beginPath(); g2.moveTo(wx, ay); g2.lineTo(x + m.w - 6, y); g2.stroke();
      g2.setLineDash([3, 3]); g2.strokeStyle = "#5b5342";
      g2.beginPath(); g2.moveTo(wx, ay); g2.lineTo(wx, ay + 10); g2.stroke();
      g2.setLineDash([]);
      g2.fillStyle = "#2c2620"; g2.beginPath(); g2.arc(wx, ay - 2, 6, 0, Math.PI * 2); g2.fill();
      g2.fillStyle = "#8a7f63"; g2.beginPath(); g2.arc(wx, ay - 2, 3, 0, Math.PI * 2); g2.fill();
      g2.fillStyle = "#8a6d2a";
      g2.fillRect(x, y, m.w, m.h);
      g2.fillStyle = "#c9a02f"; g2.fillRect(x, y, m.w, 2);
      g2.fillStyle = "#4c4636"; g2.fillRect(x, y + m.h - 2, m.w, 2);
      g2.fillStyle = "#e8c33a"; g2.fillRect(x + 2, y + 3, 2, 2); g2.fillRect(x + m.w - 4, y + 3, 2, 2);
    } else if (m.style === "grate") {
      /* 金色框格栅吊厢 */
      g2.fillStyle = "#14130f"; g2.fillRect(x, y, m.w, m.h);
      g2.fillStyle = "#8a6d2a";
      g2.fillRect(x, y, 2, m.h); g2.fillRect(x + m.w - 2, y, 2, m.h);
      g2.fillRect(x, y, m.w, 2); g2.fillRect(x, y + m.h - 2, m.w, 2);
      g2.fillStyle = "#f0d062"; g2.fillRect(x, y, m.w, 1);
      g2.fillStyle = "#6e5310";
      for (let i = 6; i < m.w - 3; i += 7) g2.fillRect(x + i, y + 2, 2, m.h - 4);
      g2.fillStyle = "#fff0b0"; g2.fillRect(x + 2, y + 2, 2, 2); g2.fillRect(x + m.w - 4, y + 2, 2, 2);
    } else if (m.style === "chain" && m.chain) {
      g2.strokeStyle = "#6b6252"; g2.lineWidth = 2;
      g2.setLineDash([4, 3]);
      g2.beginPath(); g2.moveTo(m.chain.x - 7, m.chain.y); g2.lineTo(x + 7, y); g2.stroke();
      g2.beginPath(); g2.moveTo(m.chain.x + 7, m.chain.y); g2.lineTo(x + m.w - 7, y); g2.stroke();
      g2.setLineDash([]);
      g2.fillStyle = "#4a443c"; g2.fillRect(m.chain.x - 10, m.chain.y - 4, 20, 6);
      g2.fillStyle = "#7a6a58"; g2.fillRect(m.chain.x - 10, m.chain.y - 4, 20, 2);
      g2.fillStyle = "#2f2b26"; g2.beginPath(); g2.arc(m.chain.x - 7, m.chain.y, 3, 0, Math.PI * 2); g2.fill();
      g2.beginPath(); g2.arc(m.chain.x + 7, m.chain.y, 3, 0, Math.PI * 2); g2.fill();
      woodPlank(x, y, m.w, m.h, "dark");
    } else if (m.style === "plank") {
      woodPlank(x, y, m.w, m.h, "dark");
      g2.fillStyle = "#d9c27a"; g2.fillRect(x + 3, y + 3, 2, 2); g2.fillRect(x + m.w - 5, y + 3, 2, 2);
    } else {
      g2.fillStyle = "#5d5147"; g2.fillRect(x, y, m.w, m.h);
      g2.fillStyle = "#7a6a58"; g2.fillRect(x, y, m.w, 3);
      g2.fillStyle = "#372f28"; g2.fillRect(x, y + m.h - 2, m.w, 2);
      g2.fillStyle = "#e8c33a";
      g2.fillRect(x + 2, y + 4, 2, 2); g2.fillRect(x + m.w - 4, y + 4, 2, 2);
    }
  }
  function drawLplat(p) {
    const x = Math.round(p.x), y = Math.round(p.y);
    if (p.style === "lift") {
      const top = Math.min(p.by + p.dist, p.by) - 6;
      const bot = Math.max(p.by + p.dist, p.by) + p.h + 6;
      /* 井道光柱 */
      const lg = g2.createLinearGradient(x, top, x, bot);
      lg.addColorStop(0, "rgba(255,235,170,.11)");
      lg.addColorStop(1, "rgba(255,235,170,.03)");
      g2.fillStyle = lg; g2.fillRect(x + 4, top, p.w - 8, bot - top);
      /* 井轨 */
      g2.fillStyle = "#3a3428"; g2.fillRect(x + 1, top, 3, bot - top); g2.fillRect(x + p.w - 4, top, 3, bot - top);
      g2.fillStyle = "#6e6450";
      for (let yy = top + 5; yy < bot - 4; yy += 16) { g2.fillRect(x, yy, 5, 2); g2.fillRect(x + p.w - 5, yy, 5, 2); }
      /* 金色平台 */
      g2.fillStyle = "#b8912a"; g2.fillRect(x, y, p.w, p.h);
      g2.fillStyle = "#f0d062"; g2.fillRect(x, y, p.w, 3);
      g2.fillStyle = "#6e5310"; g2.fillRect(x, y + p.h - 2, p.w, 2);
      g2.fillStyle = "#fff0b0"; g2.fillRect(x + 3, y + 4, 2, 2); g2.fillRect(x + p.w - 5, y + 4, 2, 2);
    } else {
      /* 黄白条纹抽桥 */
      g2.fillStyle = "#7a5a1e"; g2.fillRect(x, y, p.w, p.h);
      for (let i = 0; i < p.w; i += 12) {
        g2.fillStyle = (Math.floor(i / 12) % 2) ? "#e8dcc0" : "#c9a02f";
        g2.fillRect(x + i, y + 1, Math.min(10, p.w - i), p.h - 2);
      }
      g2.fillStyle = "rgba(255,255,255,.28)"; g2.fillRect(x, y + 1, p.w, 1);
      g2.fillStyle = "#3c2c10"; g2.fillRect(x, y + p.h - 1, p.w, 1);
      g2.fillStyle = "#9aa0a8";
      g2.fillRect(x + 1, y + 2, 2, 3); g2.fillRect(x + p.w - 3, y + 2, 2, 3);
    }
  }
  function drawLever(lv) {
    const bx = lv.c * T + T / 2, by = lv.r * T + T - 3;
    const on = !!LV.lev[lv.g];
    const COL = { a: "#e8c33a", b: "#5aa0e8", c: "#7fc94a", d: "#e0764a" };
    const dark = { a: "#8a6d1f", b: "#2f5f96", c: "#48792a", d: "#94422a" };
    const col = COL[lv.g] || "#e8c33a", dc = dark[lv.g] || "#8a6d1f";
    /* 石座 */
    g2.fillStyle = "#3a3428"; g2.fillRect(bx - 9, by - 6, 18, 7);
    g2.fillStyle = "#6e6450"; g2.fillRect(bx - 9, by - 6, 18, 2);
    g2.fillStyle = "#9a8f72"; g2.fillRect(bx - 9, by - 6, 2, 2); g2.fillRect(bx + 7, by - 6, 2, 2);
    g2.fillStyle = "#2a261f"; g2.fillRect(bx - 2, by - 5, 4, 3);
    const ang = on ? -0.85 : 0.65;
    const ex = bx + Math.sin(ang) * 14, ey = by - 4 - Math.cos(ang) * 14;
    g2.strokeStyle = dc; g2.lineWidth = 3;
    g2.beginPath(); g2.moveTo(bx, by - 4); g2.lineTo(ex, ey); g2.stroke();
    g2.strokeStyle = col; g2.lineWidth = 1.5;
    g2.beginPath(); g2.moveTo(bx - 1, by - 4); g2.lineTo(ex - 1, ey); g2.stroke();
    /* 拉杆球头 */
    g2.fillStyle = dc;
    g2.beginPath(); g2.arc(ex, ey, 4, 0, Math.PI * 2); g2.fill();
    g2.fillStyle = col;
    g2.beginPath(); g2.arc(ex - 1, ey - 1, 2.6, 0, Math.PI * 2); g2.fill();
    if (on) {
      g2.fillStyle = "rgba(255,255,255,.25)";
      g2.beginPath(); g2.arc(ex, ey, 7, 0, Math.PI * 2); g2.fill();
    }
  }
  function drawSeesaw(ss) {
    /* 石墩支座 */
    g2.fillStyle = "#332f28"; g2.fillRect(ss.px - 7, ss.py + 2, 14, 20);
    g2.fillStyle = "#4a443c"; g2.fillRect(ss.px - 7, ss.py + 2, 14, 3);
    g2.fillStyle = "#2a2622"; g2.fillRect(ss.px - 10, ss.py + 21, 20, 5);
    g2.fillStyle = "#57503e"; g2.fillRect(ss.px - 9, ss.py + 21, 18, 2);
    g2.fillStyle = "#1c1a17"; g2.fillRect(ss.px - 3, ss.py - 2, 6, 6);
    g2.save();
    g2.translate(ss.px, ss.py);
    g2.rotate(-ss.a);
    const L = ss.L;
    /* 深色金属桁架梁 */
    g2.fillStyle = "#26221e"; g2.fillRect(-L, -6, L * 2, 12);
    g2.fillStyle = "#3d362e"; g2.fillRect(-L, -6, L * 2, 2);
    /* 桁架斜撑 */
    g2.strokeStyle = "#4a4238"; g2.lineWidth = 1;
    for (let i = -L + 8; i < L - 4; i += 16) {
      g2.beginPath(); g2.moveTo(i, 5); g2.lineTo(i + 8, -5); g2.stroke();
    }
    g2.fillStyle = "#141210"; g2.fillRect(-L, 4, L * 2, 2);
    /* 端头金铆 */
    g2.fillStyle = "#c9a02f";
    g2.fillRect(-L, -6, 5, 12); g2.fillRect(L - 5, -6, 5, 12); g2.fillRect(-2, -6, 4, 12);
    g2.fillStyle = "#8a6d1f";
    g2.fillRect(-L, 3, 5, 2); g2.fillRect(L - 5, 3, 5, 2);
    g2.restore();
  }
  function drawGem(gm) {
    if (gm.got) return;
    const cx = gm.c * T + T / 2;
    const cy = gm.r * T + T / 2 + Math.round(Math.sin((S.frame + gm.c * 8) / 14) * 1.5);
    const ice = gm.kind === "ice";
    const main = ice ? "#23caff" : "#ff261d";
    bloom(cx,cy,23,main,.56);
    g2.save();g2.translate(cx,cy);g2.lineJoin="round";
    poly(g2,main,[-8,-9,8,-9,13,-3,0,11,-13,-3],"#0d1517",2.6);
    poly(g2,ice?"#116ad1":"#b10721",[-11,-2,-5,-2,0,9]);
    poly(g2,ice?"#a6ffff":"#ff7968",[-5,-2,5,-2,0,8]);
    poly(g2,ice?"#dbffff":"#ffb892",[-10,-4,-7,-8,7,-8,10,-4]);
    poly(g2,"#fff",[-7,-4,-4,-8,0,-8,-3,-4]);
    if ((S.frame+gm.c*8)%114 < 17) {
      g2.fillStyle="#fff";g2.fillRect(5,-12,2,9);g2.fillRect(2,-9,8,2);
    }
    g2.restore();
  }
  function drawDoor(kind) {
    const d = LV.doors[kind];
    if (!d) return;
    const cx = d.c * T + T / 2, base = d.r * T + T;
    const fire = kind === "fire";
    const W2 = 40, H2 = 56;
    const x0 = cx - W2 / 2, y0 = base - H2;
    const open = S.atDoor[kind];
    const glow = fire ? "rgba(255,80,30," : "rgba(30,192,255,";
    bloom(cx,base-25,open?59:43,fire?"#ff6e23":"#38dafa",open?.62:.30);
    /* 石框拱门 */
    g2.fillStyle = "#4c4636";
    g2.fillRect(x0 - 6, base - 14, 6, 14); g2.fillRect(x0 + W2, base - 14, 6, 14);
    g2.fillRect(x0 - 6, y0 + 8, 6, H2 - 22); g2.fillRect(x0 + W2, y0 + 8, 6, H2 - 22);
    g2.fillStyle = "#6e6450";
    g2.fillRect(x0 - 6, y0 + 8, 6, 2); g2.fillRect(x0 + W2, y0 + 8, 6, 2);
    g2.fillStyle = "#3a3428";
    g2.fillRect(x0 - 10, base - 4, W2 + 20, 4);
    g2.fillStyle = "#9a8f72"; g2.fillRect(x0 - 10, base - 4, W2 + 20, 1);
    /* 拱楣石 */
    g2.fillStyle = "#5b5342";
    g2.beginPath();
    g2.moveTo(x0 - 6, y0 + 8); g2.lineTo(x0 - 6, y0 + 4);
    g2.quadraticCurveTo(cx, y0 - 18, x0 + W2 + 6, y0 + 4);
    g2.lineTo(x0 + W2 + 6, y0 + 8);
    g2.quadraticCurveTo(cx, y0 - 10, x0 - 6, y0 + 8);
    g2.closePath(); g2.fill();
    g2.strokeStyle = "#2b261c"; g2.lineWidth = 1;
    g2.beginPath();
    g2.moveTo(x0 - 6, y0 + 8); g2.lineTo(x0 - 6, y0 + 4);
    g2.quadraticCurveTo(cx, y0 - 18, x0 + W2 + 6, y0 + 4);
    g2.lineTo(x0 + W2 + 6, y0 + 8);
    g2.quadraticCurveTo(cx, y0 - 10, x0 - 6, y0 + 8);
    g2.closePath(); g2.stroke();
    /* 内凹门洞 */
    g2.fillStyle = "#0b0e12";
    g2.beginPath();
    g2.moveTo(x0 + 2, base); g2.lineTo(x0 + 2, y0 + 18);
    g2.quadraticCurveTo(cx, y0 - 2, x0 + W2 - 2, y0 + 18);
    g2.lineTo(x0 + W2 - 2, base); g2.closePath(); g2.fill();
    const rg = g2.createRadialGradient(cx, base - 24, 2, cx, base - 24, 30);
    rg.addColorStop(0, glow + (open ? ".6)" : ".3)"));
    rg.addColorStop(1, glow + "0)");
    g2.fillStyle = rg;
    g2.beginPath();
    g2.moveTo(x0 + 5, base); g2.lineTo(x0 + 5, y0 + 20);
    g2.quadraticCurveTo(cx, y0 + 2, x0 + W2 - 5, y0 + 20);
    g2.lineTo(x0 + W2 - 5, base); g2.closePath(); g2.fill();
    /* 拱肩宝石饰 */
    g2.fillStyle = "#c9a02f"; g2.fillRect(cx - 5, y0 - 10, 10, 4);
    g2.fillStyle = fire ? "#ff9a5c" : "#7cd2ff";
    g2.beginPath(); g2.arc(cx, y0 - 12, 2.2, 0, Math.PI * 2); g2.fill();
    g2.fillStyle = fire ? "#ff7448" : "#60ecff";
    g2.font = "bold 26px Georgia, 'Times New Roman', serif";
    g2.textAlign = "center"; g2.textBaseline = "middle";
    g2.save();
    g2.shadowColor = fire ? "#ffb36a" : "#8fd8ff"; g2.shadowBlur = open ? 12 : 6;
    g2.fillText(fire ? "♂" : "♀", cx, base - 22);
    g2.restore();
    g2.fillStyle = "rgba(255,255,255,.14)";
    g2.fillRect(x0 + 2, base - 2, W2 - 4, 2);
  }
  function drawLaser(lz) {
    const x = lz.c * T, y = lz.r * T;
    const b = laserBeam(lz);
    g2.fillStyle = "#26282e"; g2.fillRect(x + 3, y + 5, T - 6, T - 10);
    g2.fillStyle = "#4b5058"; g2.fillRect(x + 3, y + 5, T - 6, 2);
    g2.fillStyle = "#101216"; g2.fillRect(x + 6, y + 9, T - 12, T - 18);
    let near = (S.t + lz.phase) % lz.period;
    if (near < 0) near += lz.period;
    const warn = !b && lz.period - near < 0.4;
    g2.fillStyle = b ? "#ff6a52" : warn ? (Math.floor(S.frame / 4) % 2 ? "#ffb36a" : "#7c2428") : "#5a2320";
    g2.beginPath(); g2.arc(x + (lz.dir < 0 ? 7 : T - 7), y + T / 2, 4, 0, Math.PI * 2); g2.fill();
    if (b) {
      const gy = b.y, len = b.x1 - b.x0;
      const grd = g2.createLinearGradient(0, gy - 7, 0, gy + 7);
      grd.addColorStop(0, "rgba(255,80,60,0)");
      grd.addColorStop(0.5, "rgba(255,90,60,.55)");
      grd.addColorStop(1, "rgba(255,80,60,0)");
      g2.fillStyle = grd; g2.fillRect(b.x0, gy - 7, len, 14);
      g2.fillStyle = "rgba(255,130,90,.85)"; g2.fillRect(b.x0, gy - 1, len, 3);
      g2.fillStyle = "rgba(255,245,225,.95)"; g2.fillRect(b.x0, gy, len, 1);
      g2.fillStyle = "rgba(255,255,255,.5)";
      for (let i = 0; i < 3; i++) {
        const sx = b.x0 + ((S.frame * 3 + i * 97) % len);
        g2.fillRect(sx, gy - 3 + (i % 2) * 3, 3, 1);
      }
    }
  }

  function render() {
    if (!stat) buildStatic();
    g2.drawImage(stat, 0, 0);
    for (let i = 0; i < LV.haz.length; i++) drawLiquid(LV.haz[i].c, LV.haz[i].r, LV.haz[i].t);
    drawDoor("ice"); drawDoor("fire");
    for (let i = 0; i < LV.levers.length; i++) drawLever(LV.levers[i]);
    for (let i = 0; i < LV.lplats.length; i++) drawLplat(LV.lplats[i]);
    for (let i = 0; i < LV.movers.length; i++) drawMover(LV.movers[i]);
    for (let i = 0; i < LV.seesaws.length; i++) drawSeesaw(LV.seesaws[i]);
    for (let i = 0; i < LV.gates.length; i++) drawGate(LV.gates[i]);
    for (let i = 0; i < LV.buttons.length; i++) drawButton(LV.buttons[i]);
    for (let i = 0; i < LV.boxes.length; i++) drawBox(LV.boxes[i]);
    for (let i = 0; i < LV.gems.length; i++) drawGem(LV.gems[i]);
    drawMotes();
    drawChar(S.ice); drawChar(S.fire);
    for (let i = 0; i < LV.lasers.length; i++) drawLaser(LV.lasers[i]);
    drawVignette();
  }

  // 物理固定 60 Hz，绘制跟随屏幕刷新。离开面板时完全停止循环。
  const frameMs = 1000 / 60;
  let remainder = 0, lastT = 0, loop = 0;
  function step(now) {
    if (!window.MPFbwg?.open) { loop = 0; return; }
    loop = requestAnimationFrame(step);
    const dt = lastT ? Math.max(0, Math.min(150, now - lastT)) : frameMs;
    lastT = now;
    const overlay = modal();
    const active = !document.hidden && document.hasFocus();
    if ((overlay || !active) && (keyboard.size || fingers.size || S.ice.queue || S.fire.queue)) clearInput();
    const running = coop() || (active && !overlay);
    remainder = running ? remainder + dt : 0;
    if (S.phase === "play" && S.started && running && (hostMe() || !coop())) S.t += dt / 1000;
    let changed = false;
    while (remainder >= frameMs - .001) {
      if (S.phase === "play") { updateOnce(); changed = true; }
      remainder -= frameMs;
    }
    // 联机心跳即使在弹窗下也继续，120 Hz 设备不重复发送快照。
    if (now - lastNet >= frameMs - .6 || !lastNet) { netTick(); lastNet = now; }
    if (S.toastT > 0 && (S.toastT -= dt) <= 0) {
      S.toastT = 0; toastEl.textContent = ""; toastEl.hidden = true;
    }
    if (changed || needsPaint) {
      paintHud();
      render();
      needsPaint = false;
    }
  }

  /* --- HUD / 选关 / 结算 / 记录（DOM 层） ------------------------------ */
  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }
  function setLabel(node, text) {
    if (node.textContent !== text) node.textContent = text;
  }
  function paintHud() {
    if (!hud.level) return;
    const pad = function (n) { return String(n).padStart(2, "0"); };
    setLabel(hud.level, pad(S.level + 1) + "  " + LEVELS[S.level].name);
    setLabel(hud.timer, pad(Math.floor(S.t / 60)) + ":" + pad(Math.floor(S.t % 60)));
    setLabel(hud.dead, "失误 " + S.deaths);
    setLabel(hud.gem, (S.gems.ice + S.gems.fire) + "/" + (S.total.ice + S.total.fire));
    if (coop()) setLabel(hud.sync, (NET.local === "ice" ? "冰娃" : "火娃") + (NET.latency >= 0 ? " · " + NET.latency + "ms" : " · 同步中"));
    if (hud.sync.hidden === coop()) hud.sync.hidden = !coop();
    if (hud.dead.hidden !== coop()) hud.dead.hidden = coop();
    const waiting = S.atDoor.ice !== S.atDoor.fire;
    setLabel(hud.guide, waiting ? (S.atDoor.ice ? "冰娃已到，等火娃进红门" : "火娃已到，等冰娃进蓝门") : ROUTES[S.level]);
  }
  function paintNet() {
    if (!netBtn) return;
    syncPads();
    const n = netMod();
    const on = !!(n && n.online());
    netBtn.disabled = !on;
    netBtn.classList.toggle("on", NET.on || NET.matchOpen);
    const label = !on ? "离线" : coop() ? "断开" : NET.matchOpen ? "取消" : "联机";
    setLabel(netBtn, label);
    netBtn.title = !on ? "连接大厅后可联机" : coop() ? "退出联机" : NET.matchOpen ? "取消匹配" : "联机双人";
    netBtn.setAttribute("aria-label", netBtn.title);
  }
  function toggleNet() {
    const n = netMod();
    if (!n || !n.online()) { toast("没连上大厅，只能单人双控"); return; }
    if (coop()) {
      stopCoop("已退出联机：回到单人双控", true);
      NET.ignoreUntil = Date.now() + 120000;
      return;
    }
    if (NET.matchOpen) {
      if (NET.incoming) {
        NET.incoming = null;
        closeMatch();
        toast("已关闭联机邀请");
        return;
      }
      closeMatch();
      toast("已取消联机匹配");
      return;
    }
    NET.ignoreUntil = 0;
    openMatch();
  }
  function firstMissingLevel(d) {
    for (let i = 0; i < LEVELS.length; i++) if (!d.best[i]) return i;
    return -1;
  }
  /* 选关口径：已通关的关卡随时能选；再放开「第一个没通关的」当下一关，
     之后还没碰过的仍然锁着（记录按账号存，联机时两边各自记自己那份）。 */
  function levelOpen(d, i) {
    return !!d.best[i] || i === firstMissingLevel(d);
  }
  /* 底栏的「选关」按钮：只显示进度，点开弹窗再挑关。 */
  function paintChips() {
    if (!pickBtn) return;
    pickBtn.title = "选关 · 已通关 " + clearedCount(recLoad()) + "/" + LEVELS.length;
  }

  /* --- 选关弹窗：列出八关，已通关 / 下一关可点，其余锁着 ----------------- */
  function openPicker() {
    if (!pickEl) return;
    S.keys = {};
    const d = recLoad();
    const gate = firstMissingLevel(d);
    pickEl.textContent = "";
    const box = el("div", "fw-rec-box fw-pick-box");
    const head = el("div", "fw-rec-head");
    head.appendChild(el("h3", null, "选择关卡 · 已通关 " + clearedCount(d) + "/" + LEVELS.length));
    const close = el("button", "fw-btn", "关闭");
    close.type = "button";
    close.style.pointerEvents = "auto";
    close.onclick = function () { pickEl.hidden = true; };
    head.appendChild(close);
    box.appendChild(head);
    box.appendChild(el("p", "fw-rec-note", "已通关的关卡随时能跳；下一个没通关的也算开放，再往后要先按顺序打通。"));
    const grid = el("div", "fw-pick-grid");
    for (let i = 0; i < LEVELS.length; i++) {
      const bb = d.best[i];
      const open = levelOpen(d, i) || i === S.level;
      const cell = el("button", "fw-pick-cell" + (i === S.level ? " on" : "") + (bb ? " done" : ""));
      cell.type = "button";
      cell.appendChild(el("b", null, String(i + 1)));
      cell.appendChild(el("span", "fw-pick-name", LEVELS[i].name));
      cell.appendChild(el("span", "fw-pick-meta",
        bb ? "★".repeat(bb.stars) + " " + bb.t + "秒" : open ? "可以挑战" : "未解锁"));
      if (open) {
        cell.style.pointerEvents = "auto";
        cell.title = LEVELS[i].name;
        cell.onclick = (function (lv) {
          return function () {
            pickEl.hidden = true;
            goLevel(lv, LEVELS[lv].hint);
          };
        })(i);
      } else {
        cell.disabled = true;
        cell.classList.add("locked");
        cell.title = "先通关第 " + (gate + 1) + " 关";
      }
      grid.appendChild(cell);
    }
    box.appendChild(grid);
    pickEl.appendChild(box);
    pickEl.hidden = false;
  }

  function paintResult(total, got, allClear, cleared) {
    if (!resultEl) return;
    if (S.phase !== "win") { resultEl.hidden = true; resultEl.textContent = ""; return; }
    resultEl.hidden = false;
    resultEl.textContent = "";
    const box = el("div", "fw-win-box");
    box.appendChild(el("h3", null, "第 " + (S.level + 1) + " 关 · " + LEVELS[S.level].name + " 通过"));
    const stars = total === 0 ? 3 : got === total ? 3 : got >= Math.ceil(total / 2) ? 2 : 1;
    box.appendChild(el("p", "fw-win-star", "★".repeat(stars) + "☆".repeat(3 - stars)));
    box.appendChild(el("p", null, "用时 " + S.t.toFixed(1) + " 秒 · 死亡 冰 " + S.deathsBy.ice + " 次 / 火 " + S.deathsBy.fire + " 次（共 " + S.deaths + " 次）· 宝石 " + got + "/" + total));
    const d = recLoad();
    const done = cleared == null ? clearedCount(d) : cleared;
    if (allClear) {
      box.appendChild(el("p", "fw-win-all", "🏆 八关全通！第 " + d.all.length + " 次全通已写入历史记录，随时可以再从头玩。"));
    } else if (S.level === LEVELS.length - 1) {
      box.appendChild(el("p", "fw-win-all", "第 8 关通关，已通关 " + done + "/" + LEVELS.length + " 关；补齐前面任意一关即可记录一次八关全通。"));
    } else {
      box.appendChild(el("p", null, "已通关 " + done + "/" + LEVELS.length + " 关，八关全通记录 " + d.all.length + " 次。"));
    }
    const row = el("div", "fw-win-btns");
    if (S.level < LEVELS.length - 1) {
      const nx = el("button", "fw-btn main", "下一关");
      nx.type = "button";
      nx.style.pointerEvents = "auto";
      nx.onclick = function () { goLevel(S.level + 1); };
      row.appendChild(nx);
    } else {
      const all = el("button", "fw-btn main", allClear ? "从头再玩" : "再玩一遍");
      all.type = "button";
      all.style.pointerEvents = "auto";
      all.onclick = function () { goLevel(0); };
      row.appendChild(all);
    }
    const again = el("button", "fw-btn", "重玩本关");
    again.type = "button";
    again.style.pointerEvents = "auto";
    again.onclick = function () { goLevel(S.level); };
    const pick = el("button", "fw-btn", "选关");
    pick.type = "button";
    pick.style.pointerEvents = "auto";
    pick.onclick = openPicker;
    const rec = el("button", "fw-btn", "通关记录");
    rec.type = "button";
    rec.style.pointerEvents = "auto";
    rec.onclick = function () { openRecords(); };
    row.appendChild(again); row.appendChild(pick); row.appendChild(rec);
    box.appendChild(row);
    resultEl.appendChild(box);
  }

  /* --- 通关记录面板 ---------------------------------------------------- */
  function openRecords(silent) {
    if (!recEl) return;
    const d = recLoad();
    const n = netMod();
    const online = !!(n && n.online() && netUid());
    if (!silent && online && n.requestRanks) {
      RANKS.wait = true;
      n.requestRanks();
      /* 服务端还是旧包时不会回 fbwg.rank；1.8 秒后自己收回"读取中"，别一直转圈。 */
      setTimeout(function () {
        if (!RANKS.wait) return;
        RANKS.wait = false;
        if (recEl && !recEl.hidden) openRecords(true);
      }, 1800);
    }
    recEl.textContent = "";
    const box = el("div", "fw-rec-box");
    const head = el("div", "fw-rec-head");
    head.appendChild(el("h3", null, "通关记录 · 单关 " + d.runs.length + " 次 · 八关全通 " + d.all.length + " 次"));
    const go0 = el("button", "fw-btn main", "从头开跑");
    go0.type = "button";
    go0.style.pointerEvents = "auto";
    go0.onclick = function () { recEl.hidden = true; goLevel(0, LEVELS[0].hint); };
    head.appendChild(go0);
    const close = el("button", "fw-btn", "关闭");
    close.type = "button";
    close.style.pointerEvents = "auto";
    close.onclick = function () { recEl.hidden = true; };
    head.appendChild(close);
    box.appendChild(head);

    const bestWrap = el("div", "fw-rec-best");
    bestWrap.appendChild(el("h4", null, "各关最佳"));
    for (let i = 0; i < LEVELS.length; i++) {
      const bb = d.best[i];
      const line = el("div", "fw-rec-line");
      line.appendChild(el("span", null, (i + 1) + " · " + LEVELS[i].name));
      const bd = bb ? (bb.iceDeaths == null ? "死" + bb.deaths : "死 冰" + bb.iceDeaths + "/火" + bb.fireDeaths) : "";
      line.appendChild(el("span", null, bb ? "★".repeat(bb.stars) + " " + bb.t + "秒 · " + bd + " · " + (bb.mode === "coop" ? "双人" : "单人") : "未通关"));
      const go = el("button", "fw-btn mini", "重玩");
      go.type = "button";
      if (levelOpen(d, i)) {
        go.style.pointerEvents = "auto";
        go.onclick = (function (lv) { return function () { recEl.hidden = true; goLevel(lv, LEVELS[lv].hint); }; })(i);
      } else {
        go.disabled = true;
        go.classList.add("locked");
        go.title = "先通关第 " + (firstMissingLevel(d) + 1) + " 关";
      }
      line.appendChild(go);
      bestWrap.appendChild(line);
    }
    box.appendChild(bestWrap);

    const pad2 = function (n) { return (n < 10 ? "0" : "") + n; };
    /* 全服榜：服务端按 mode 分榜、每人取最好、总用时升序；行里带拥有者账号 id。 */
    const rankBlock = function (title, items, notice) {
      const wrap = el("div", "fw-rec-best");
      wrap.appendChild(el("h4", null, title));
      if (notice) wrap.appendChild(el("p", "fw-rec-note", notice));
      if (!items.length) {
        if (!notice) wrap.appendChild(el("p", null, "还没有全服记录，第一个八关全通的就是你。"));
        return wrap;
      }
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const when = new Date(Number(it.at) * 1000);
        const line = el("div", "fw-rec-line");
        if (Number(it.id) === netUid()) line.classList.add("fw-me");
        line.appendChild(el("span", null, (i + 1) + " · ID " + it.id + (it.nickname ? " · " + it.nickname : "")));
        line.appendChild(el("span", null, "总用时 " + (+it.t).toFixed(1) + "秒 · 死" + (Number(it.deaths) || 0) + " 次 · "
          + pad2(when.getMonth() + 1) + "-" + pad2(when.getDate()) + " " + pad2(when.getHours()) + ":" + pad2(when.getMinutes())));
        wrap.appendChild(line);
      }
      return wrap;
    };
    const offNotice = online ? (RANKS.at ? "" : (RANKS.wait ? "正在读取全服榜…"
      : "服务端暂未开启全服榜，先看本地记录。"))
      : "未连上大厅，全服榜读不到；本地记录照常保存。";
    box.appendChild(rankBlock("全服八关全通榜 · 单人（每人最好，总用时升序）", RANKS.solo, offNotice));
    box.appendChild(rankBlock("全服八关全通榜 · 双人联机（每人最好，总用时升序）", RANKS.coop, offNotice));

    const allWrap = el("div", "fw-rec-best");
    allWrap.appendChild(el("h4", null, "八关全通记录（最新在前）"));
    const alls = d.all.slice(-50).reverse();
    if (!alls.length) allWrap.appendChild(el("p", null, "还没有八关全通记录；把 1-8 关都打通一次就会记在这里。"));
    for (let i = 0; i < alls.length; i++) {
      const a = alls[i];
      const when = new Date(a.at);
      const line = el("div", "fw-rec-line");
      line.appendChild(el("span", null,
        pad2(when.getMonth() + 1) + "-" + pad2(when.getDate()) + " " + pad2(when.getHours()) + ":" + pad2(when.getMinutes())
        + " · 八关全通"));
      const ad = a.iceDeaths == null ? "总死亡 " + a.deaths + " 次" : "总死亡 冰" + a.iceDeaths + " · 火" + a.fireDeaths + "（共" + a.deaths + "）";
      line.appendChild(el("span", null, "总用时 " + a.t + "秒 · " + ad + " · " + (a.mode === "coop" ? "双人" : "单人")));
      const go = el("button", "fw-btn mini", "重跑");
      go.type = "button";
      go.style.pointerEvents = "auto";
      go.onclick = function () { recEl.hidden = true; goLevel(0, LEVELS[0].hint); };
      line.appendChild(go);
      allWrap.appendChild(line);
    }
    box.appendChild(allWrap);

    box.appendChild(el("h4", null, "历史记录（最新在前）"));
    const list = el("div", "fw-rec-list");
    const runs = d.runs.slice(-100).reverse();
    if (!runs.length) list.appendChild(el("p", null, "还没有通关记录，先去闯一关吧。"));
    for (let i = 0; i < runs.length; i++) {
      const r = runs[i];
      const when = new Date(r.at);
      const pad = function (n) { return (n < 10 ? "0" : "") + n; };
      const line = el("div", "fw-rec-line");
      line.appendChild(el("span", null,
        pad(when.getMonth() + 1) + "-" + pad(when.getDate()) + " " + pad(when.getHours()) + ":" + pad(when.getMinutes())
        + " · 第" + (r.lv + 1) + "关 " + LEVELS[r.lv].name));
      const rd = r.iceDeaths == null ? "死" + r.deaths : "死 冰" + r.iceDeaths + "/火" + r.fireDeaths;
      line.appendChild(el("span", null, "★".repeat(r.stars) + " " + r.t + "秒 · " + rd + " · 宝石" + r.gems + "/" + r.total + " · " + (r.mode === "coop" ? "双人" : "单人")));
      const go = el("button", "fw-btn mini", "重玩");
      go.type = "button";
      if (levelOpen(d, r.lv)) {
        go.style.pointerEvents = "auto";
        go.onclick = (function (lv) { return function () { recEl.hidden = true; goLevel(lv, LEVELS[lv].hint); }; })(r.lv);
      } else {
        go.disabled = true;
        go.classList.add("locked");
        go.title = "先通关第 " + (firstMissingLevel(d) + 1) + " 关";
      }
      line.appendChild(go);
      list.appendChild(line);
    }
    box.appendChild(list);
    recEl.appendChild(box);
    recEl.hidden = false;
  }

  /* --- 挂载 ----------------------------------------------------------- */
  function mount(body, head) {
    body.textContent = "";
    const stage = el("div", "fw-stage");
    cv = document.createElement("canvas");
    cv.width = COLS * T; cv.height = ROWS * T;
    cv.setAttribute("aria-label", "元素庙关卡");
    g2 = cv.getContext("2d");
    stage.appendChild(cv);
    body.appendChild(stage);

    function button(parent, cls, text, label, action) {
      const b = el("button", cls, text);
      b.type = "button"; b.title = label; b.setAttribute("aria-label", label);
      b.onclick = action;
      parent.appendChild(b);
      return b;
    }
    soundBtn = button(head, "fw-sound", "", "音效", function () {
      sound = !sound;
      try { localStorage.setItem("fbwg.sound", sound ? "on" : "off"); } catch (_) {}
      soundBtn.setAttribute("aria-pressed", String(sound));
      unlockAudio(); chime(660, .18);
    });
    soundBtn.setAttribute("aria-pressed", String(sound));
    soundBtn.innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9H7L12 5V19L7 15H3Z" fill="currentColor"/><path class="waves" d="M16 8Q20 12 16 16M19 5Q26 12 19 19"/><path class="mute" d="m16 10 5 5m0-5-5 5"/></svg>';
    hud.wrap = el("div", "fw-hud");
    for (const field of ["level","timer","gem","dead","sync"]) {
      hud[field] = el("span", "fw-" + field);
      hud.wrap.appendChild(hud[field]);
    }
    hud.gem.title = "已收集宝石";
    body.appendChild(hud.wrap);
    const note = el("div", "fw-note");
    hud.guide = el("span", "fw-guide");
    toastEl = el("span", "fw-toast");
    toastEl.setAttribute("role", "status"); toastEl.hidden = true;
    note.append(toastEl, hud.guide);
    body.appendChild(note);

    for (const side of ["west", "east"]) {
      const pad = el("div");
      pad.dataset.side = side;
      pads.push(pad); wirePad(pad); body.appendChild(pad);
    }
    const help = el("div", "fw-help");
    help.append(el("span","fw-touch-help","方向键上滑可跳跃，也可同时按住方向和跳跃键"),
      el("span","fw-kb-help","两人各进同色门，绿泥都要躲开"));
    body.appendChild(help);
    const foot = el("div", "fw-levels");
    pickBtn = button(foot, "fw-net fw-pick-btn", "选关", "选择关卡", openPicker);
    button(foot, "fw-net fw-retry", "重来", "重新开始本关", restartLevel);
    recBtn = button(foot, "fw-net fw-rec-btn", "记录", "通关记录", function () { openRecords(); });
    boxBtn = button(foot, "fw-net fw-box-btn", "复位箱子", "箱子归位", resetBoxes);
    netBtn = button(foot, "fw-net fw-link", "联机", "联机双人", toggleNet);
    body.appendChild(foot);

    function layer(cls) {
      const div = el("div", "fw-result " + cls);
      div.hidden = true;
      body.appendChild(div);
      return div;
    }
    resultEl = layer("fw-finish"); recEl = layer("fw-rec"); pickEl = layer("fw-pick");
    matchEl = layer("fw-match"); askEl = layer("fw-ask");
    for (const div of [resultEl, recEl, pickEl, matchEl, askEl]) {
      new MutationObserver(function () {
        if (!div.hidden) clearInput();
      }).observe(div, { attributes:true, attributeFilter:["hidden"] });
    }
    loadLevel(0);
    if (window.MPFbwgNet && window.MPFbwgNet.onMessage) window.MPFbwgNet.onMessage(onNet);
    paintNet();
  }

  /* 调试观测：联机接收缓冲/延迟（隐藏标签页里定时器被节流时排查用） */
  Object.defineProperty(S, "net", {
    get: function () {
      return {
        on: NET.on, local: NET.local, partner: NET.partner,
        buf: NET.buf.length, lag: NET.lastRecv ? Date.now() - NET.lastRecv : -1,
        ask: NET.ask ? NET.ask.mode : "", incoming: !!NET.incoming
      };
    }
  });

  window.MPFbwgBoard = {
    ver: "20261214-touch1",
    modal, dismiss,
    mount: mount,
    state: S,
    levels: LEVELS,
    getLevel: function () { return LV; },
    go: function (i) { loadLevel(i | 0); },
    open: function () {
      clearInput();
      needsPaint = true;
      lastT = lastNet = remainder = 0;
      if (!loop) loop = requestAnimationFrame(step);
      sendPresence();
    },
    close: function () {
      clearInput();
      cancelAnimationFrame(loop); loop = 0;
      pickEl.hidden = recEl.hidden = toastEl.hidden = true; S.toastT = 0;
      askClear();
      if (coop()) stopCoop("", true);
      NET.incoming = null;
      closeMatch();
      sendPresence();
    }
  };
})();
