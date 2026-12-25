/* basketball-bridge.js —— 像素校园 · 篮球场南侧的 1v1 球场入口
   靠近球架按 F，在地图抽屉里打开篮球游戏（本地预览 8129，线上 /basketball/）。
   牌桌/公告栏那套抽屉逻辑复用：CENTER.plat + #ctrP/#ctrF + Esc + postMessage。 */
(function () {
  "use strict";
  var T = { x: 3560, y: 1470, w: 56, h: 52, near: 62, tip: "按 F 打篮球" };
  var out = { status: "init", court: T, near: false, opened: "" };
  window.pxBball = out;
  try {
    if (typeof props === "undefined" || typeof player === "undefined" || typeof CENTER === "undefined") {
      throw new Error("地图的 props/player/CENTER 取不到");
    }
    var c = document.createElement("canvas");
    c.width = 56; c.height = 52;
    var g = c.getContext("2d");
    g.imageSmoothingEnabled = false;
    g.fillStyle = "rgba(14,18,28,0.28)";
    g.beginPath(); g.ellipse(28, 48, 24, 4, 0, 0, 7); g.fill();
    /* 支架 */
    g.fillStyle = "#39404d";
    g.fillRect(25, 18, 5, 28);
    g.fillRect(27, 44, 18, 4);
    /* 篮板 */
    g.fillStyle = "#e9e5d8"; g.fillRect(14, 6, 30, 18);
    g.strokeStyle = "#20262f"; g.lineWidth = 2; g.strokeRect(14, 6, 30, 18);
    g.fillStyle = "#ee822f"; g.fillRect(24, 14, 10, 7);
    g.strokeStyle = "#c0392b"; g.lineWidth = 1; g.strokeRect(24, 14, 10, 7);
    /* 篮筐 + 网 */
    g.fillStyle = "#ee822f"; g.fillRect(9, 24, 22, 3);
    g.strokeStyle = "rgba(233,229,216,.85)"; g.lineWidth = 1;
    for (var i = 0; i < 4; i++) {
      g.beginPath(); g.moveTo(11 + i * 6, 27); g.lineTo(16 + i * 3, 35); g.stroke();
    }
    /* 球架上的两个球 */
    g.fillStyle = "#e67e22";
    g.beginPath(); g.arc(14, 45, 5, 0, 7); g.fill();
    g.beginPath(); g.arc(22, 46, 4, 0, 7); g.fill();
    g.strokeStyle = "#5a2d0c"; g.lineWidth = 1;
    g.beginPath(); g.arc(14, 45, 5, 0, 7); g.stroke();
    g.beginPath(); g.arc(22, 46, 4, 0, 7); g.stroke();

    props.push({ img: c, ax: 28, ay: 52, x: T.x, y: T.y, baseY: T.y, tag: "bball" });
    solids.push({ x: T.x - 24, y: T.y - 12, w: 48, h: 12 });

    var tip = document.createElement("div");
    tip.id = "bballTip";
    tip.textContent = T.tip;
    tip.style.cssText = "position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:60;" +
      "background:#39404d;color:#ffd76e;border:2px solid #20262f;padding:5px 10px;" +
      "font:bold 13px 'Courier New',monospace;letter-spacing:1px;display:none;pointer-events:none";
    document.body.appendChild(tip);

    function loop() {
      var near = false;
      try { near = !CENTER.active && !CENTER.plat && Math.hypot(player.x - T.x, player.y - T.y) < T.near; } catch (e) {}
      if (near !== out.near) {
        out.near = near;
        tip.style.display = near ? "block" : "none";
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    function gameUrl() {
      var local = (location.hostname === "127.0.0.1" || location.hostname === "localhost") && location.port === "8123";
      return local ? "http://127.0.0.1:8129/" : "/basketball/";
    }
    function drawer() { return document.getElementById("ctrP"); }
    function frame() { return document.getElementById("ctrF"); }
    function bindEsc() {
      var f = frame();
      if (!f) return;
      try {
        var d = f.contentDocument;
        if (!d || d.__bballEsc) return;
        d.__bballEsc = 1;
        d.addEventListener("keydown", function (e) {
          if (e.key === "Escape") { close(); e.preventDefault(); e.stopPropagation(); }
        }, true);
      } catch (err) { /* 跨源时用父页 Esc */ }
    }
    function openDrawer(url) {
      var p = drawer(), f = frame();
      if (!p || !f) return false;
      f.setAttribute("title", "像素校园 · 1v1 篮球");
      f.setAttribute("src", url);
      p.hidden = false;
      CENTER.plat = true;
      out.opened = url;
      f.addEventListener("load", bindEsc);
      bindEsc();
      return true;
    }
    function close() {
      var p = drawer(), f = frame();
      if (f) { try { f.setAttribute("src", "about:blank"); } catch (e) {} }
      if (p) p.hidden = true;
      CENTER.plat = false;
      out.opened = "";
    }
    function zloop() {
      var root = document.getElementById("mpRoot");
      if (root) {
        var want = CENTER.plat ? "15" : "50";
        if (root.style.zIndex !== want) root.style.zIndex = want;
        var pe = CENTER.plat ? "none" : "";
        if (root.style.pointerEvents !== pe) root.style.pointerEvents = pe;
      }
      requestAnimationFrame(zloop);
    }
    requestAnimationFrame(zloop);
    window.addEventListener("message", function (e) {
      if (e.data && e.data.px === "bball-exit") close();
    });
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && CENTER.plat && out.opened) close();
    }, true);
    window.addEventListener("keydown", function (e) {
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if ((e.key || "").toLowerCase() !== "f") return;
      if (!out.near || CENTER.active || CENTER.plat) return;
      e.preventDefault(); e.stopImmediatePropagation();
      out.opened = gameUrl();
      if (!openDrawer(out.opened)) {
        tip.textContent = "地图抽屉 #ctrP 不可用，开不了篮球";
        tip.style.display = "block";
      }
    }, true);

    out.status = "mounted";
    if (window.console) console.log("[basketball-bridge] 球场入口已挂上", T.x, T.y);
  } catch (err) {
    out.status = "no-mounted";
    out.error = String(err && err.message || err);
    if (window.console) console.warn("[basketball-bridge]", out.error);
  }
})();
