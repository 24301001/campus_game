/* =============================================================================
   badminton-bridge.js —— 像素校园 · 老体育馆 羽毛球场
   -----------------------------------------------------------------------------
   部署位置：/opt/campus_portal/mp/badminton-bridge.js
   地图里只需要加一行（在 mp/duo1-bridge.js 之后）：
     <script src="mp/badminton-bridge.js?v=20261113-gym1"></script>
   大厅白名单（mp/server.py 的静态文件集合）要加上 "mp/badminton-bridge.js"。

   为什么能独立成文件：
   · 房间表、进出、走动、碰撞、绘制、B 出门全在 71b 的室内引擎里；
     本文件只调 `defRoom` 登记一间 `ROOMS.gym`，再补一个 capture 阶段的 F。
   · 地图室内那段 keydown 对房间内的按键调了 stopImmediatePropagation，
     但它只在 bubble 阶段拦；本文件的 capture 监听在它之前跑，且只在
     “人在老体育馆 + 站在登记台前” 时接管 F，其余一律放行。
   · 大厅/比赛页由独立服务提供（默认同主机 :8400），不依赖 wr 的 bridge/duo1。
   ========================================================================== */
(function () {
  "use strict";

  var out = {
    status: "init", room: null, opened: false, nearDesk: false, notes: []
  };
  window.badmintonBridge = out;

  function note(t) { out.notes.push(t); if (window.console) console.warn("[badminton-bridge] " + t); }

  try {
    if (typeof defRoom !== "function" || typeof ROOMS !== "object" || typeof CENTER === "undefined") {
      throw new Error("地图室内引擎不可用（defRoom / ROOMS / CENTER 取不到）");
    }
    if (typeof npcSprites !== "function" || typeof IDLE_BASE === "undefined") {
      throw new Error("角色精灵工厂不可用（npcSprites / IDLE_BASE 取不到）");
    }

    var HOST = location.hostname || "127.0.0.1";
    var LOCAL = /^(127\.0\.0\.1|localhost|\[::1\])$/i.test(HOST);
    /* 本地地图用 8400 直连；线上走 nginx 同源子路径 /badminton/，
       这样 8400/8401 不需要对外开端口，HTTPS 下 WS 也自动是 wss。 */
    var BASE = LOCAL ? location.protocol + "//" + HOST + ":8400/" : "/badminton/";
    var ORIGIN = LOCAL ? BASE.replace(/\/$/, "") : location.origin;
    var APP = BASE + "?embed=1&v=20261113gym1";

    var W = 720, H = 450, WALL = 14;
    var DESK = { x: 470, y: 350, w: 170, h: 52 };
    var DESK_AT = { x: 555, y: 376 };
    var SPAWN = { x: 360, y: 424 };
    var CLERK = { x: 555, y: 338 };

    var GYM_PAL = {
      skin:  "#e8bb8f", skinD: "#c49168", skinL: "#f6d3ac",
      hair:  "#2b211b", hairL: "#44352b", hairD: "#171310",
      coat:  "#1f6b52", coatD: "#124736", coatL: "#2e8a6a",
      pant:  "#2a3038", pantD: "#1b1f25", pantL: "#3d444e",
      shoe:  "#3a2a1f", shoeL: "#5a4232",
      pack:  "#1f6b52", packD: "#124736", packL: "#2e8a6a"
    };
    var clerkSprite = npcSprites(GYM_PAL);

    /* ── 1. 馆内画面：木地板 + 绿色场地 + 球网 + 登记台 ───────────────── */

    function wood(g) {
      g.fillStyle = "#b58551"; g.fillRect(0, 0, W, H);
      for (var y = 0; y < H; y += 18) {
        g.fillStyle = (y / 18) % 2 ? "#ae7d4b" : "#ba8b55";
        g.fillRect(0, y, W, 18);
        g.fillStyle = "rgba(70,42,20,.17)"; g.fillRect(0, y, W, 1);
      }
      g.fillStyle = "rgba(70,42,20,.10)";
      for (var x = 0; x < W; x += 90) g.fillRect(x, 0, 1, H);
    }

    function court(g) {
      /* 地胶外圈阴影，让绿场地从木地板上“贴”起来 */
      g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(92, 68, 536, 276);
      g.fillStyle = "#2d7554"; g.fillRect(96, 64, 528, 276);
      g.fillStyle = "#3a8963"; g.fillRect(102, 70, 516, 264);
      g.strokeStyle = "rgba(247,255,248,.92)"; g.lineWidth = 2;
      g.strokeRect(108, 76, 504, 252);
      g.lineWidth = 1.4;
      g.strokeRect(132, 76, 456, 252);
      g.beginPath();
      g.moveTo(108, 160); g.lineTo(612, 160);
      g.moveTo(108, 246); g.lineTo(612, 246);
      g.stroke();
      /* 中线：从发球线到球网，再镜像一段 */
      g.strokeStyle = "rgba(247,255,248,.55)"; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(360, 160); g.lineTo(360, 246); g.stroke();
      g.strokeStyle = "rgba(247,255,248,.22)"; g.lineWidth = 1;
      g.beginPath(); g.moveTo(108, 202); g.lineTo(612, 202); g.stroke();
    }

    function net(g) {
      /* 网面：球场中线上的一条浅色网带，两端是立柱 */
      g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(96, 207, 528, 8);
      g.fillStyle = "#f0efe3"; g.fillRect(96, 194, 528, 4);       // 上沿白带
      g.strokeStyle = "rgba(245,250,244,.55)"; g.lineWidth = 0.7;
      for (var x = 98; x <= 622; x += 7) {
        g.beginPath(); g.moveTo(x, 198); g.lineTo(x, 214); g.stroke();
      }
      for (var y = 198; y <= 214; y += 4) {
        g.beginPath(); g.moveTo(96, y); g.lineTo(624, y); g.stroke();
      }
      for (var px of [96, 618]) {
        g.fillStyle = "#d7ac5a"; g.fillRect(px, 190, 6, 30);
        g.fillStyle = "#f2d486"; g.fillRect(px, 188, 6, 4);
      }
      g.fillStyle = "rgba(255,255,255,.35)"; g.fillRect(102, 196, 516, 1);
    }

    function floorProps(g) {
      /* 场上的球拍 + 羽毛球：一眼看出这是羽毛球场 */
      g.save();
      g.translate(300, 300); g.rotate(-0.45);
      g.fillStyle = "rgba(0,0,0,.16)";
      g.beginPath(); g.ellipse(0, 4, 22, 6, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "#d7a84b"; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(26, 18); g.stroke();
      g.strokeStyle = "#e7f2ea"; g.lineWidth = 1.8;
      g.beginPath(); g.ellipse(-9, -7, 12, 17, -0.45, 0, Math.PI * 2); g.stroke();
      g.restore();

      g.save();
      g.translate(394, 286);
      g.fillStyle = "rgba(0,0,0,.14)";
      g.beginPath(); g.ellipse(0, 5, 9, 3, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#f7f4e7"; g.beginPath(); g.arc(0, 0, 5.5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#d9d0ba";
      g.beginPath(); g.moveTo(-4, -3); g.lineTo(-13, -14); g.lineTo(-2, -9); g.closePath(); g.fill();
      g.restore();
    }

    function gymFloor(g) {
      wood(g);
      court(g);
      floorProps(g);
    }

    function gymWalls(g) {
      /* 上墙是一条 58px 的看台墙：窗户、馆名、电子计分牌都在这里 */
      g.fillStyle = "#28473b"; g.fillRect(0, 0, W, 58);
      g.fillStyle = "#1b312a"; g.fillRect(0, 52, W, 6);
      g.fillStyle = "rgba(255,255,255,.07)"; g.fillRect(0, 0, W, 3);

      for (var wx of [54, 586]) {
        g.fillStyle = "#6b523b"; g.fillRect(wx - 4, 10, 88, 36);
        g.fillStyle = "#9fc4d8"; g.fillRect(wx, 13, 80, 30);
        g.fillStyle = "#6b523b"; g.fillRect(wx + 38, 13, 2, 30);
        g.fillRect(wx, 27, 80, 2);
        g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(wx + 3, 15, 24, 25);
      }

      function banner(x, w, title, sub) {
        g.fillStyle = "#1c5a45"; g.fillRect(x, 15, w, 34);
        g.strokeStyle = "rgba(245,223,174,.65)"; g.lineWidth = 1;
        g.strokeRect(x + 1.5, 16.5, w - 3, 31);
        g.fillStyle = "#f3ddb0";
        g.font = "800 12px 'Microsoft YaHei',sans-serif";
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(title, x + w / 2, 28);
        g.fillStyle = "rgba(245,223,174,.6)";
        g.font = "700 7px ui-monospace,Consolas,monospace";
        g.fillText(sub, x + w / 2, 40);
      }
      banner(166, 96, "羽 毛 球", "BADMINTON");
      banner(458, 96, "以 球 会 友", "CAMPUS GYM");

      /* 电子计分牌 */
      g.fillStyle = "#1c211d"; g.fillRect(330, 12, 60, 38);
      g.strokeStyle = "#665e4b"; g.lineWidth = 1.5; g.strokeRect(330, 12, 60, 38);
      g.fillStyle = "#ff7b55"; g.font = "900 18px ui-monospace,Consolas,monospace";
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("0:0", 360, 31);
      g.fillStyle = "rgba(255,123,85,.4)"; g.font = "6px ui-monospace,Consolas,monospace";
      g.fillText("COURT 1", 360, 44);

      /* 两侧墙 + 底部墙 */
      g.fillStyle = "#6e5238"; g.fillRect(0, 58, WALL, H - 58);
      g.fillRect(W - WALL, 58, WALL, H - 58);
      g.fillStyle = "#8a6a4a"; g.fillRect(0, 58, 3, H - 58);
      g.fillRect(W - WALL, 58, 3, H - 58);
      g.fillStyle = "#6e5238"; g.fillRect(0, H - WALL, W, WALL);
      g.fillStyle = "#8a6a4a"; g.fillRect(0, H - WALL, W, 3);
    }

    function bleacher(g, x, y, dir) {
      g.save();
      g.translate(x, y);
      g.scale(dir, 1);
      for (var i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? "#5c4634" : "#6d533c";
        g.fillRect(0, i * 26, 62, 21);
        g.fillStyle = "rgba(255,255,255,.10)"; g.fillRect(0, i * 26, 62, 2);
        g.fillStyle = "#2c352f"; g.fillRect(6, i * 26 + 6, 50, 2);
      }
      g.fillStyle = "#3b2a1d"; g.fillRect(0, 4, 5, 100);
      g.restore();
    }

    function desk(g) {
      g.fillStyle = "rgba(0,0,0,.25)";
      g.beginPath(); g.ellipse(DESK.x + DESK.w / 2, DESK.y + DESK.h + 4, 88, 9, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#4c3322"; g.fillRect(DESK.x + 12, DESK.y + DESK.h - 4, 9, 18);
      g.fillRect(DESK.x + DESK.w - 22, DESK.y + DESK.h - 4, 9, 18);
      g.fillStyle = "#8d633c"; g.fillRect(DESK.x, DESK.y + 16, DESK.w, DESK.h - 16);
      g.fillStyle = "#a77a4c"; g.fillRect(DESK.x, DESK.y + 16, DESK.w, 7);
      g.fillStyle = "rgba(255,235,200,.16)"; g.fillRect(DESK.x + 3, DESK.y + 19, DESK.w - 6, 2);
      g.fillStyle = "#1f4b3c"; g.fillRect(DESK.x + 20, DESK.y, DESK.w - 40, 24);
      g.strokeStyle = "#c8a55f"; g.lineWidth = 1.5; g.strokeRect(DESK.x + 20.5, DESK.y + 0.5, DESK.w - 41, 23);
      g.fillStyle = "#ffe4ae"; g.font = "800 12px 'Microsoft YaHei',sans-serif";
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("球 场 登 记", DESK.x + DESK.w / 2, DESK.y + 9);
      g.fillStyle = "rgba(255,228,174,.65)"; g.font = "700 6px ui-monospace,Consolas,monospace";
      g.fillText("COURT DESK", DESK.x + DESK.w / 2, DESK.y + 19);

      /* 桌上的球拍和球 */
      g.strokeStyle = "#d7a84b"; g.lineWidth = 2.2;
      g.beginPath(); g.moveTo(DESK.x + 40, DESK.y + 44); g.lineTo(DESK.x + 58, DESK.y + 28); g.stroke();
      g.strokeStyle = "#e7f2ea"; g.lineWidth = 1.4;
      g.beginPath(); g.ellipse(DESK.x + 63, DESK.y + 24, 8, 11, -0.65, 0, Math.PI * 2); g.stroke();
      g.fillStyle = "#f7f4e7"; g.beginPath(); g.arc(DESK.x + 128, DESK.y + 40, 5, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#d9d0ba";
      g.beginPath(); g.moveTo(DESK.x + 128, DESK.y + 37); g.lineTo(DESK.x + 119, DESK.y + 27);
      g.lineTo(DESK.x + 129, DESK.y + 31); g.lineTo(DESK.x + 137, DESK.y + 26); g.closePath(); g.fill();
    }

    function gymDecor(g) {
      net(g);
      bleacher(g, 18, 170, 1);
      bleacher(g, 638, 170, -1);
      desk(g);
      /* 登记台旁的小旗 */
      g.fillStyle = "#d7a84b"; g.fillRect(DESK.x + DESK.w - 8, DESK.y - 26, 2, 26);
      g.fillStyle = "#f0b55a";
      g.beginPath(); g.moveTo(DESK.x + DESK.w - 6, DESK.y - 26);
      g.lineTo(DESK.x + DESK.w + 16, DESK.y - 19);
      g.lineTo(DESK.x + DESK.w - 6, DESK.y - 12); g.closePath(); g.fill();
    }

    function gymDoor(g) {
      var y = H - WALL;
      g.fillStyle = "#5a4632"; g.fillRect(300, y - 34, 120, 34);
      g.fillStyle = "#73593d"; g.fillRect(306, y - 30, 51, 28);
      g.fillRect(363, y - 30, 51, 28);
      g.fillStyle = "rgba(255,238,205,.20)"; g.fillRect(306, y - 30, 51, 4);
      g.fillRect(363, y - 30, 51, 4);
      g.fillStyle = "#e8d6aa"; g.fillRect(355, y - 20, 3, 13);
      g.fillRect(362, y - 20, 3, 13);
      g.fillStyle = "#4a3b2a"; g.fillRect(310, y - 3, 100, 3);
    }

    /* ── 2. 碰撞表：只在本房间用，绝不进全局 solids ─────────────────────
       走道核算（玩家半宽 7、身体高 22）：登记台 x[470,640] y[350,402]，
       下方留 34px（脚点 y=424 时头顶正好 402）；看台与球场之间留 8px 只是装饰，
       玩家从下方绕过；门洞 x[300,420] 与出生点对齐。 */
    var GYM_SOLID = [
      [0, 0, W, 58],
      [0, 58, WALL, H - 58],
      [W - WALL, 58, WALL, H - 58],
      [0, H - WALL, W, WALL],
      [DESK.x, DESK.y, DESK.w, DESK.h],
      [18, 166, 68, 154],
      [634, 166, 68, 154],
      [96, 188, 8, 30],
      [616, 188, 8, 30]
    ];

    /* ── 3. 登记房间 ─────────────────────────────────────────────────── */
    var R = defRoom({
      key: "gym",
      bld: "老体育馆",
      pad: 95,
      name: "老体育馆 · 羽毛球场",
      sub: "球场登记处",
      hint: "← → / A D 左右移动　↑ ↓ / W S 前后移动<br>走到登记台前按 <b>F</b> 打开球场大厅　·　按 <b>B</b> 出门回地图",
      enterTip: "按 F 进入老体育馆",
      enterBubble: "<b>F</b> 进入老体育馆",
      floor: gymFloor,
      walls: gymWalls,
      decor: gymDecor,
      door: gymDoor,
      solid: GYM_SOLID,
      spawn: SPAWN,
      npc: {
        name: "球场管理员", x: CLERK.x, y: CLERK.y, dir: "down", step: IDLE_BASE,
        talkR: 105, spr: clerkSprite,
        ringCol: "rgba(255,213,110,0.80)",
        talkTip: "按 F 或 C 打开球场大厅"
      },
      /* 跨源 iframe：大厅服务在 8400；CTR 的探针只做一次 GET /api/config。 */
      app: APP,
      probe: BASE + "api/config",
      ensure: function () { return "ok"; },
      coldTip: "球场大厅服务没在跑 —— 请确认 8400 端口已启动。"
    });
    out.room = R;

    /* ── 4. 打开 / 关闭大厅 ─────────────────────────────────────────── */
    function nearDesk() {
      if (!CENTER.active || CENTER.room !== R) return false;
      var dx = CENTER.x - DESK_AT.x, dy = CENTER.y - DESK_AT.y;
      return Math.sqrt(dx * dx + dy * dy) < 112;
    }

    function focusFrame() {
      try {
        if (typeof ctrF !== "undefined" && ctrF) {
          ctrF.focus();
          if (ctrF.contentWindow) ctrF.contentWindow.focus();
        }
      } catch (err) {}
    }

    function openLobby() {
      if (CENTER.plat || !R) return false;
      out.opened = true;
      out.lastOpen = Date.now();
      try {
        if (typeof ctrF !== "undefined" && ctrF) {
          ctrF.setAttribute("allow", "fullscreen; autoplay");
        }
      } catch (err) {}
      if (typeof ctrOpenPlatform === "function") {
        ctrOpenPlatform(R);
        setTimeout(focusFrame, 180);
        return true;
      }
      out.opened = false;
      note("ctrOpenPlatform 不可用，开不了大厅");
      return false;
    }

    function closeLobby() {
      if (!out.opened && !CENTER.plat) return;
      if (typeof ctrClosePlatform === "function") ctrClosePlatform();
      else {
        try {
          if (typeof ctrP !== "undefined" && ctrP) ctrP.hidden = true;
        } catch (err) {}
        CENTER.plat = false;
      }
      out.opened = false;
    }
    out.openLobby = openLobby;
    out.closeLobby = closeLobby;

    /* capture：地图室内那段 keydown 在 bubble 里 stopImmediatePropagation，
       所以必须在它之前接管。只在“老体育馆 + 登记台前 + 没开大厅”时吃 F。 */
    window.addEventListener("keydown", function (e) {
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if ((e.key || "").toLowerCase() !== "f") return;
      if (!nearDesk() || CENTER.plat) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      openLobby();
    }, true);

    /* Esc 关抽屉：iframe 同源时 71b 会自己绑；这里给跨源 + 父页焦点兜底。 */
    window.addEventListener("keydown", function (e) {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key !== "Escape" || !out.opened || !CENTER.plat) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeLobby();
    }, true);

    window.addEventListener("message", function (e) {
      if (e.origin !== ORIGIN) return;
      var d = e.data;
      if (d && d.px === "badminton-close") closeLobby();
    }, false);

    /* 每帧只判一次坐标 + 压一下备案号：地图的 #icpFooter 是 z-index 60，
       比抽屉 #ctrP 的 20 高；不压会在全屏大厅/球场底下露一条。
       关闭后恢复空串，回到样式表里的 60。 */
    var icpEl = null;
    function pulse() {
      var near = nearDesk();
      if (near !== out.nearDesk) out.nearDesk = near;
      if (!icpEl) icpEl = document.getElementById("icpFooter");
      if (icpEl) {
        var wantZ = out.opened && CENTER.plat ? "15" : "";
        if (icpEl.style.zIndex !== wantZ) icpEl.style.zIndex = wantZ;
      }
      requestAnimationFrame(pulse);
    }
    requestAnimationFrame(pulse);

    out.status = "mounted";
    if (window.console) {
      console.log("[badminton-bridge] 老体育馆已挂上：", R.rect ? (R.rect.x | 0) + "," + (R.rect.y | 0) : "⚠️ 没找到楼",
                  "大厅:", APP);
    }
  } catch (err) {
    out.status = "no-mounted";
    out.error = String((err && err.message) || err);
    note(out.error);
  }
})();
