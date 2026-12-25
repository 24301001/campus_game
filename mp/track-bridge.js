/* track-bridge.js —— 像素校园 · 操场的「跑步之星」入口
   ----------------------------------------------------------------
   在操场南侧立一座起跑门，走到跟前点它（或按 F）在地图抽屉里打开
   /track/ 的双人房间大厅（Esc 回地图，与躲猫猫同一套 #ctrP/#ctrF）。
   坐标不再写死：按 CAMPUS 里「操场」zone 的南侧找一块能站的地方。 */
// 整体自执行：在操场南侧立「跑步之星」起跑门，并在抽屉 iframe 中打开 /track/ 房间大厅
(function () {
  "use strict";

  var TX = 4073, TY = 1441;    // 兜底坐标（会按 zone 重算）
  var NEAR = 95;               // 靠近判定半径（世界像素）
  var BAND = null;             // 南沿步道触发带：整条边走都能看到提示
  var near = false;
  /* 剧情模式不立普通跑步门：跑步之星改由操场 NPC 阿凯在剧情里开启。
     但 trackGate.openStory 仍要在这个文件里定义，所以 IIFE 不能整个跳过。 */
  var STORY_MODE = /[?&]story=1\b/.test(location.search);

  // 生成起跑门的画布贴图：门柱、写着「跑步之星」的横牌和起跑线
  function gateSprite() {
    var c = document.createElement("canvas");
    c.width = 120; c.height = 112;
    var g = c.getContext("2d");

    // 影子
    g.fillStyle = "rgba(14,18,28,0.22)";
    g.beginPath(); g.ellipse(60, 104, 44, 6, 0, 0, Math.PI * 2); g.fill();

    // 两根门柱
    g.fillStyle = "#39404d";
    g.fillRect(16, 34, 9, 68);
    g.fillRect(95, 34, 9, 68);
    g.fillStyle = "#565d69";
    g.fillRect(16, 34, 3, 68);

    // 横牌
    g.fillStyle = "#1f6feb";
    g.fillRect(8, 12, 104, 28);
    g.fillStyle = "#2b7cf6";
    g.fillRect(8, 12, 104, 4);
    g.fillStyle = "#ffffff";
    g.font = "bold 15px 'Microsoft YaHei', system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("跑步之星", 60, 27);

    // 脚下起跑线
    g.fillStyle = "rgba(255,255,255,0.55)";
    g.fillRect(8, 101, 104, 3);
    return c;
  }

  // 主流程：先确认地图的 props / player 可用，失败则打印警告后退出
  try {
    if (typeof props === "undefined" || typeof player === "undefined") {
      throw new Error("地图的 props / player 取不到");
    }

    // 按「操场」zone 的南侧找一块能站的地方立门。旧坐标 (625,711) 离操场很远。
    try {
      /* 两个操场：东半（逸夫楼北边，红道、带围网）、西半（老体育馆旁，蓝道、带看台，
         就是 /track/ 3D 跑道的样子）。地图自己用 stdTarget() 判「西半蓝道」，
         这里跟着它选；取不到就退化成「中心 x 最小的那个操场」。 */
      var zone = null;
      for (var zi = 0; zi < CAMPUS.length; zi++) {
        if (CAMPUS[zi][0] !== "操场") continue;
        if (!zone) { zone = CAMPUS[zi]; continue; }
        var west = false;
        try {
          if (typeof stdTarget === "function") west = stdTarget(CAMPUS[zi]);
          else {
            var ra = zoneRect(zone), rb = zoneRect(CAMPUS[zi]);
            west = (rb.x + rb.w / 2) < (ra.x + ra.w / 2);
          }
        } catch (e) { west = false; }
        if (west) zone = CAMPUS[zi];
      }
      if (zone) {
        var r = zoneRect(zone), cx = r.x + r.w / 2, y0 = r.y + r.h, spot = null;
        var dys = [24, 40, 56, 74, 96], dxs = [0, 26, -26, 52, -52, 84, -84];
        for (var di = 0; di < dys.length && !spot; di++)
          for (var xi = 0; xi < dxs.length; xi++) {
            var x = cx + dxs[xi], y = y0 + dys[di];
            if ((typeof blocked !== "function" || !blocked(x, y)) &&
                (typeof canWalk !== "function" || canWalk(x, y))) { spot = { x: x, y: y }; break; }
          }
        if (spot) { TX = spot.x; TY = spot.y; }
        /* 南沿是操场围网（y≈1407）到逸夫楼判定圈（y≈1480）之间的窄步道：只给
           95px 圆的话偏西/偏东走就看不到提示。改成整条带子；上界故意停在 1477，
           不跟逸夫楼的「按 F 进入」抢按键。 */
        BAND = { x0: cx - 250, x1: cx + 250, y0: y0 - 40, y1: y0 + 70 };
      }
    } catch (e) { }

    var img = gateSprite();
    if (!STORY_MODE) props.push({ img: img, ax: img.width / 2, ay: img.height - 5, x: TX, y: TY, baseY: TY });

    // 创建屏幕底部的入口提示按钮（玩家走到起跑门附近时才显示）
    var tip = document.createElement("button");
    tip.type = "button";
    tip.id = "trackGateTip";
    tip.textContent = "按 F 进入跑步之星 · 房间大厅";
    tip.style.cssText =
      "position:fixed;left:50%;bottom:112px;transform:translateX(-50%);z-index:60;" +
      "background:#1f6feb;color:#fff;border:0;padding:9px 16px;border-radius:10px;" +
      "font:bold 13px 'Microsoft YaHei',system-ui;display:none;cursor:pointer;" +
      "box-shadow:0 6px 18px rgba(31,111,235,.45)";
    document.body.appendChild(tip);

    /* 抽屉（与躲猫猫同一套 #ctrP/#ctrF）：F 直接在地图里开大厅，Esc 回地图 */
    // 取大厅抽屉容器 #ctrP（与躲猫猫共用同一套）
    function drawer() { return document.getElementById("ctrP"); }
    // 取抽屉里的 iframe #ctrF
    function frameEl() { return document.getElementById("ctrF"); }

    // 拼出进入跑步大厅的 URL：带时间戳防缓存，本地有昵称时一并带上
    function enterUrl() {
      var name = "";
      try { name = localStorage.getItem("mpNickname") || ""; } catch (e) { }
      return "/track/?online=1&v=" + Date.now() + (name ? "&name=" + encodeURIComponent(name) : "");
    }

    // 打开跑步大厅：优先塞进地图抽屉 iframe，抽屉不存在时退回整页跳转
    function openTrack(url) {
      if (typeof url !== "string") url = enterUrl();     // 点击事件也会走到这里
      var p = drawer(), f = frameEl();
      if (!p || !f) { window.location.href = url; return; }   // 抽屉没了才退回整页进
      f.setAttribute("allow", "pointer-lock; fullscreen; autoplay");
      f.setAttribute("title", "跑步之星");
      f.setAttribute("src", url);
      p.hidden = false;
      if (typeof CENTER !== "undefined") CENTER.plat = true;
      if (typeof ctrBindFrameEsc === "function") ctrBindFrameEsc();
      f.addEventListener("load", function () { try { f.contentWindow.focus(); } catch (e) { } });
      tip.style.display = "none";
    }

    // 关闭跑步大厅：优先复用地图的 ctrClosePlatform，否则手动隐藏抽屉并清空 iframe
    function closeTrack() {
      if (typeof ctrClosePlatform === "function") ctrClosePlatform();
      else {
        var p = drawer();
        if (p) p.hidden = true;
        var f = frameEl();
        if (f) f.setAttribute("src", "about:blank");
        if (typeof CENTER !== "undefined") CENTER.plat = false;
      }
    }

    /* 传送门面板（mp/lobby.js 的「操场竞赛」）复用同一个抽屉入口；
       剧情跑用 openStory：同一个抽屉，只换 URL。 */
    window.trackGate = {
      open: openTrack,
      close: closeTrack,
      // 以剧情模式打开跑步（带 story=runner&run=1 参数）
      openStory: function () {
        openTrack("/track/?story=runner&run=1&v=" + Date.now());
      }
    };

    /* 跑步页自己的「退出跑步 / Esc」会发这条消息，抽屉里就关回地图 */
    window.addEventListener("message", function (e) {
      if (e.origin !== location.origin) return;
      var d = e.data;
      if (d && d.px === "track-exit") closeTrack();
    }, false);

    tip.addEventListener("click", openTrack);

    // 捕获阶段拦 F：地图自己那个 F（进屋）在 window 上也监听，不拦会冲突
    window.addEventListener("keydown", function (e) {
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if ((e.key || "").toLowerCase() !== "f") return;
      if (!near) return;
      if (typeof CENTER !== "undefined" && (CENTER.active || CENTER.plat)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      openTrack();
    }, true);

    // 每帧判断玩家是否在起跑门触发范围内，并切换提示按钮显隐
    function loop() {
      if (STORY_MODE) { near = false; tip.style.display = "none"; requestAnimationFrame(loop); return; }
      var inRoom = typeof CENTER !== "undefined" && (CENTER.active || CENTER.plat);
      var inBand = BAND && player.x >= BAND.x0 && player.x <= BAND.x1 &&
                   player.y >= BAND.y0 && player.y <= BAND.y1;
      var n = !inRoom && (BAND ? inBand : Math.hypot(player.x - TX, player.y - TY) < NEAR);
      if (n !== near) {
        near = n;
        tip.style.display = n ? "block" : "none";
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    if (window.console) console.log("[track-bridge] 操场起跑门已挂上", TX, TY);
  } catch (err) {
    if (window.console) console.warn("[track-bridge]", String((err && err.message) || err));
  }
})();
/* story-bridge.js —— 像素校园 · 16 号楼宿舍「校园故事」入口
   ----------------------------------------------------------------
   在 16 号楼宿舍南侧立一座门，走到跟前点它（或按 F）进入 /dorm3d/。
   坐标不写死：按 CAMPUS 里「16宿舍楼」的南侧找一块能站的地方。 */
// 末尾内嵌的 story-bridge：16 号楼宿舍「校园故事」入口门（带继续/重开存档面板）
(function () {
  "use strict";

  var TX = 3244, TY = 340;     // 兜底坐标（会按 zone 重算）
  var NEAR = 95;               // 靠近判定半径（世界像素）
  var near = false;
  /* 已经进了单机剧情（?story=1）就不再显示「进入校园故事 · 点这里」按钮；
     门本身和按 F 进宿舍保留。 */
  var STORY_MODE = /[?&]story=1\b/.test(location.search);

  // 生成「校园故事」入口门的画布贴图
  function gateSprite() {
    var c = document.createElement("canvas");
    c.width = 120; c.height = 112;
    var g = c.getContext("2d");

    // 影子
    g.fillStyle = "rgba(14,18,28,0.22)";
    g.beginPath(); g.ellipse(60, 104, 44, 6, 0, 0, Math.PI * 2); g.fill();

    // 两根门柱
    g.fillStyle = "#39404d";
    g.fillRect(16, 34, 9, 68);
    g.fillRect(95, 34, 9, 68);
    g.fillStyle = "#565d69";
    g.fillRect(16, 34, 3, 68);

    // 横牌
    g.fillStyle = "#6a4bc4";
    g.fillRect(8, 12, 104, 28);
    g.fillStyle = "#7d5ce0";
    g.fillRect(8, 12, 104, 4);
    g.fillStyle = "#ffffff";
    g.font = "bold 15px 'Microsoft YaHei', system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("校园故事", 60, 27);

    // 门口一盏小灯
    g.fillStyle = "#ffd76e";
    g.beginPath(); g.arc(60, 74, 4, 0, Math.PI * 2); g.fill();

    // 脚下门线
    g.fillStyle = "rgba(255,255,255,0.55)";
    g.fillRect(8, 101, 104, 3);
    return c;
  }

  try {
    if (typeof props === "undefined" || typeof player === "undefined") {
      throw new Error("地图的 props / player 取不到");
    }

    try {
      var zone = null;
      for (var zi = 0; zi < CAMPUS.length; zi++)
        if (CAMPUS[zi][0] === "16宿舍楼") { zone = CAMPUS[zi]; break; }
      if (zone) {
        var r = zoneRect(zone), cx = r.x + r.w / 2, y0 = r.y + r.h, spot = null;
        var dys = [24, 40, 56, 74, 96], dxs = [0, 26, -26, 52, -52, 84, -84];
        for (var di = 0; di < dys.length && !spot; di++)
          for (var xi = 0; xi < dxs.length; xi++) {
            var x = cx + dxs[xi], y = y0 + dys[di];
            if ((typeof blocked !== "function" || !blocked(x, y)) &&
                (typeof canWalk !== "function" || canWalk(x, y))) { spot = { x: x, y: y }; break; }
          }
        if (spot) { TX = spot.x; TY = spot.y; }
      }
    } catch (e) { }

    var img = gateSprite();
    props.push({ img: img, ax: img.width / 2, ay: img.height - 5, x: TX, y: TY, baseY: TY });

    // 剧情入口状态：防止重复弹面板，并集中存放各章节跳转地址与章节中文名
    var storyOpening = false;
    var STORY_NEW = '/dorm3d/index.html?v=20261127-stick3';
    var STORY_MAP = '/?story=1&night=1';
    var STORY_CH = { start: '宿舍（序章）', guard: '保安室', runner: '操场',
      senior: '学长宿舍', card: '逸夫楼', challenge: '计算机中心', final: '逸夫楼', done: '已通关' };
    // 读取本地剧情存档，返回章节、线索数和更新时间；没有有效存档时返回 null
    function readSave() {
      try {
        var s = JSON.parse(localStorage.getItem('campusStoryV1') || 'null');
        if (!s || s.v !== 1 || !s.chapter) return null;
        var flags = s.flags || {}, n = 0;
        for (var k in flags) if (flags[k]) n++;
        var started = +s.startedAt || 0, updated = +s.updatedAt || 0;
        if (s.chapter === 'start' && !n && updated <= started + 3000) return null;
        return { chapter: s.chapter, clues: n, updated: updated };
      } catch (e) { return null; }
    }
    // 清除全部剧情存档（localStorage 和 sessionStorage 里的相关记录）
    function clearStory() {
      try { localStorage.removeItem('campusStoryV1'); } catch (e) { }
      try { localStorage.removeItem('dormStoryStart'); } catch (e) { }
      try {
        for (var si = sessionStorage.length - 1; si >= 0; si--) {
          var sk = sessionStorage.key(si);
          if (sk && sk.indexOf('campusStoryCardSeen:') === 0) sessionStorage.removeItem(sk);
        }
      } catch (e) { }
    }
    // 打开校园故事入口：弹出面板显示上次进度，可继续、重新开始或取消
    function openStory() {
      if (storyOpening) return;
      storyOpening = true;
      var save = readSave();
      var when = '';
      if (save && save.updated) {
        var d = new Date(save.updated);
        when = ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) +
          ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
      }
      var info = save
        ? ('上次进度：' + (STORY_CH[save.chapter] || save.chapter) + ' · ' + save.clues + ' 条线索' + (when ? ' · ' + when : ''))
        : '还没有存档，将从序章开始。';
      var overlay = document.createElement('div');
      overlay.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;' +
        'justify-content:center;background:rgba(7,16,27,.78);padding:16px;' +
        'font:14px/1.6 system-ui,"Microsoft YaHei",sans-serif;color:#eaf1f8';
      overlay.innerHTML = '<div style="width:min(380px,100%);background:#172436;border:1px solid #657487;' +
        'border-radius:14px;padding:22px;box-shadow:0 20px 70px #0009">' +
        '<h2 style="margin:0 0 6px;color:#ffe4a0;font-size:20px">校园故事</h2>' +
        '<p style="margin:8px 0 16px;color:#d6e0ea">' + info + '</p>' +
        '<div style="display:flex;flex-direction:column;gap:10px">' +
        (save ? '<button data-act="continue" style="min-height:46px;border:0;border-radius:9px;' +
          'background:#ffe4a0;color:#172436;font:700 14px system-ui;cursor:pointer">继续上次</button>' : '') +
        '<button data-act="new" style="min-height:46px;border:1px solid #a5b5c8;border-radius:9px;' +
        'background:#283b54;color:#fff;font:700 14px system-ui;cursor:pointer">' +
        (save ? '重新开始（清除进度）' : '开始新故事') + '</button>' +
        '<button data-act="cancel" style="min-height:40px;border:1px solid #657487;border-radius:9px;' +
        'background:transparent;color:#c7d3e1;font:600 13px system-ui;cursor:pointer">取消</button>' +
        '</div></div>';
      document.body.appendChild(overlay);
      // 关闭面板并解除「正在打开」的防重入标记
      function close() { overlay.remove(); storyOpening = false; }
      overlay.addEventListener('click', function (e) {
        if (e.target === overlay) { close(); return; }
        var b = e.target.closest ? e.target.closest('button[data-act]') : null;
        if (!b) return;
        var act = b.dataset.act;
        if (act === 'cancel') { close(); return; }
        if (act === 'new') { clearStory(); window.location.href = STORY_NEW; return; }
        if (act === 'continue') {
          if (!save || save.chapter === 'start') {
            /* 序章（宿舍）没有细分存档；重进时把剧情钟归零，避免被 30 秒规则直接跳到保安室 */
            try { localStorage.removeItem('dormStoryStart'); } catch (e) { }
            window.location.href = STORY_NEW;
          } else {
            window.location.href = STORY_MAP;
          }
        }
      });
      // 捕获阶段监听 Esc 键来关闭面板
      document.addEventListener('keydown', function esc(e) {
        if (e.key === 'Escape') { document.removeEventListener('keydown', esc, true); close(); }
      }, true);
    }

    /* 只有**联机地图**才挂「进入校园故事 · 点这里」按钮；
       进了单机剧情之后这个按钮不许出现，靠门 + 按 F 进入。 */
    // 只有联机地图才挂「进入校园故事 · 点这里」按钮，单机剧情里只靠门 + 按 F
    var tip = null;
    if (!STORY_MODE) {
      tip = document.createElement("button");
      tip.type = "button";
      tip.textContent = "进入校园故事 · 点这里";
      tip.style.cssText =
        "position:fixed;left:50%;bottom:150px;transform:translateX(-50%);z-index:99999;" +
        "background:#6a4bc4;color:#fff;border:0;padding:12px 22px;border-radius:12px;" +
        "font:700 15px 'Microsoft YaHei',system-ui;display:none;cursor:pointer;" +
        "box-shadow:0 8px 24px rgba(106,75,196,.55);pointer-events:auto;touch-action:manipulation;";
      document.body.appendChild(tip);
      tip.addEventListener("click", openStory);
      tip.addEventListener("pointerup", function (e) {
        e.preventDefault(); e.stopPropagation(); openStory();
      }, true);
    }

    // 捕获阶段拦 F：地图自己那个 F（进屋）在 window 上也监听，不拦会冲突
    // 捕获阶段拦 F：靠近门时打开故事面板，阻止地图自己的进屋按键
    window.addEventListener("keydown", function (e) {
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if ((e.key || "").toLowerCase() !== "f") return;
      if (!near) return;
      if (typeof CENTER !== "undefined" && CENTER.active) return;
      /* 单机剧情里只有序章还能从这道门进宿舍；过了序章就别重复进了。 */
      if (STORY_MODE) {
        var _ch = 'start';
        try { _ch = (window.Story && Story.state && Story.state.chapter) || 'start'; } catch (err) { }
        if (_ch !== 'start') return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      openStory();
    }, true);

    // 每帧检查玩家是否靠近宿舍门，控制故事入口按钮显隐
    function loop() {
      var inRoom = typeof CENTER !== "undefined" && CENTER.active;
      var n = !inRoom && Math.hypot(player.x - TX, player.y - TY) < NEAR;
      near = n;
      if (tip) tip.style.display = n ? "block" : "none";
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    if (window.console) console.log("[story-bridge] 16 号楼宿舍门已挂上", TX, TY);
  } catch (err) {
    if (window.console) console.warn("[story-bridge]", String((err && err.message) || err));
  }
})();
