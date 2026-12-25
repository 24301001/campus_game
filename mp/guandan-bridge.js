/* guandan-bridge.js —— 像素校园 · 逸夫楼一楼大厅的掼蛋牌桌
   和 ddz-bridge.js 同款：走到桌前按 F，抽屉里打开 /guandan/。
   四把凳子、红蓝两队配色；位置在咨询台左下方，避开中央动线和斗地主桌。 */
(function () {
  "use strict";
  if (window.pxGuandan) return;

  var T = { x: 180, y: 330, w: 64, h: 40, near: 66, tip: "按 F 打一局掼蛋" };
  var out = { status: "init", table: T, near: false, opened: "" };
  window.pxGuandan = out;

  try {
    if (typeof props === "undefined" || typeof CENTER === "undefined") throw new Error("地图的 props/CENTER 取不到");
    if (typeof ROOMS === "undefined" || !ROOMS.yifu) throw new Error("ROOMS.yifu 取不到");

    var R = ROOMS.yifu;
    var PANEL = ["#c94f4f", "#4f6fc9", "#f4f4ef", "#c94f4f", "#4f6fc9", "#f4f4ef", "#c94f4f", "#4f6fc9"];

    function drawTable(g) {
      var cx = T.x, cy = T.y;
      g.save();

      g.fillStyle = "rgba(14,18,28,0.20)";
      g.beginPath(); g.ellipse(cx + 2, cy + 17, 34, 8, 0, 0, Math.PI * 2); g.fill();

      var stools = [[cx - 33, cy + 13], [cx + 33, cy + 13], [cx - 33, cy - 25], [cx + 33, cy - 25]];
      for (var i = 0; i < stools.length; i++) {
        var sx = stools[i][0], sy = stools[i][1];
        g.fillStyle = "#2b2f36"; g.beginPath(); g.ellipse(sx, sy + 3, 8, 3, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#f4f5f4"; g.fillRect(sx - 6, sy - 6, 12, 9);
        g.fillStyle = "#1a1a1d"; g.fillRect(sx - 5, sy - 5, 10, 6);
        g.fillStyle = "#c9ced3"; g.fillRect(sx - 1, sy + 3, 2, 5);
      }

      var R_OUT = 27, R_IN = 9, D2R = Math.PI / 180;
      for (var k = 0; k < 8; k++) {
        var a0 = (k * 45 - 22.5) * D2R, a1 = (k * 45 + 22.5) * D2R;
        g.beginPath();
        g.moveTo(cx + R_IN * Math.cos(a0), cy + R_IN * Math.sin(a0));
        g.lineTo(cx + R_OUT * Math.cos(a0), cy + R_OUT * Math.sin(a0));
        g.lineTo(cx + R_OUT * Math.cos(a1), cy + R_OUT * Math.sin(a1));
        g.lineTo(cx + R_IN * Math.cos(a1), cy + R_IN * Math.sin(a1));
        g.closePath();
        g.fillStyle = PANEL[k]; g.fill();
        g.strokeStyle = "rgba(60,50,40,0.32)"; g.lineWidth = 1; g.stroke();
      }

      g.beginPath();
      for (var j = 0; j < 8; j++) {
        var a = (j * 45 - 22.5) * D2R;
        var px = cx + R_IN * Math.cos(a), py = cy + R_IN * Math.sin(a);
        if (j === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.fillStyle = "#2f4a3a"; g.fill();
      g.fillStyle = "#ffd76e";
      g.font = 'bold 9px "Microsoft YaHei", system-ui, sans-serif';
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText("掼蛋", cx, cy + 1);
      g.textAlign = "start"; g.textBaseline = "alphabetic";

      var cards = [[-11, -7], [-4, -10], [3, -6], [10, -9]];
      for (var c = 0; c < cards.length; c++) {
        g.fillStyle = "#f6f1e2"; g.fillRect(cx + cards[c][0], cy + cards[c][1], 6, 8);
        g.fillStyle = c % 2 ? "#39404d" : "#c0392b";
        g.fillRect(cx + cards[c][0] + 1, cy + cards[c][1] + 1, 3, 2);
      }

      if (!out.near) {
        g.fillStyle = "rgba(16,20,28,0.72)";
        g.fillRect(cx - 18, cy - 48, 36, 15);
        g.fillStyle = "#ffd76e";
        g.font = 'bold 10px "Microsoft YaHei", system-ui, sans-serif';
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText("掼蛋", cx, cy - 40);
        g.textAlign = "start"; g.textBaseline = "alphabetic";
      } else {
        g.font = 'bold 12px "Microsoft YaHei", system-ui, sans-serif';
        var tw = g.measureText(T.tip).width;
        var bx = cx - tw / 2 - 8, by = cy - 52, bw = tw + 16, bh = 20;
        g.fillStyle = "rgba(16,20,28,0.86)"; g.fillRect(bx, by, bw, bh);
        g.strokeStyle = "rgba(255,215,110,0.85)"; g.lineWidth = 1;
        g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
        g.fillStyle = "#ffd76e";
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(T.tip, cx, by + bh / 2 + 1);
        g.textAlign = "start"; g.textBaseline = "alphabetic";
      }
      g.restore();
    }

    var origDecor = R.decor;
    R.decor = function (g) { origDecor(g); drawTable(g); };
    R.solid.push([T.x - T.w / 2, T.y - 20, T.w, T.h]);

    var tip = document.createElement("button");
    tip.id = "guandanTip";
    tip.type = "button";
    tip.textContent = "点击进入掼蛋 · 或按 F";
    tip.style.cssText = "position:fixed;left:50%;bottom:110px;transform:translateX(-50%);z-index:60;" +
      "background:#39404d;color:#ffd76e;border:2px solid #20262f;padding:5px 10px;" +
      "font:bold 13px 'Courier New',monospace;letter-spacing:1px;display:none;pointer-events:auto;cursor:pointer";
    document.body.appendChild(tip);

    function loop() {
      var near = false;
      try {
        near = !!CENTER.active && CENTER.room === R && !CENTER.plat &&
          Math.hypot(CENTER.x - T.x, CENTER.y - T.y) < T.near;
      } catch (e) {}
      if (near !== out.near) {
        out.near = near;
        tip.style.display = near ? "block" : "none";
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    function gameUrl() {
      var name = "";
      try { name = localStorage.getItem("mpNickname") || ""; } catch (e) {}
      var local = location.port === "3000" || location.port === "3002" ||
        location.hostname === "127.0.0.1" || location.hostname === "localhost";
      var base = "/guandan/";
      var qs = [];
      if (name) qs.push("name=" + encodeURIComponent(name));
      if (local) qs.push("ws=" + encodeURIComponent("ws://" + location.hostname + ":8134"));
      return base + (qs.length ? "?" + qs.join("&") : "");
    }

    function drawer() { return document.getElementById("ctrP"); }
    function frame() { return document.getElementById("ctrF"); }
    function bindEsc() {
      var f = frame();
      if (!f) return;
      try {
        var d = f.contentDocument;
        if (!d || d.__guandanEsc) return;
        d.__guandanEsc = 1;
        d.addEventListener("keydown", function (e) {
          if (e.key === "Escape") { close(); e.preventDefault(); e.stopPropagation(); }
        }, true);
      } catch (err) {}
    }
    function openDrawer(url) {
      var p = drawer(), f = frame();
      if (!p || !f) return false;
      f.setAttribute("title", "像素校园 · 教室掼蛋");
      f.setAttribute("src", url);
      p.hidden = false;
      CENTER.plat = true;
      out.opened = url;
      f.addEventListener("load", bindEsc);
      bindEsc();
      return true;
    }
    out.open = function () { out.opened = gameUrl(); return openDrawer(out.opened); };
    tip.addEventListener("click", function () { if (out.near && !CENTER.plat) out.open(); });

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
      if (e.data && e.data.px === "guandan-exit") close();
    });
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && CENTER.plat && out.opened) close();
    }, true);
    window.addEventListener("keydown", function (e) {
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if ((e.key || "").toLowerCase() !== "f") return;
      if (!out.near || CENTER.plat) return;
      e.preventDefault(); e.stopImmediatePropagation();
      out.open();
      if (!out.opened) tip.textContent = "地图抽屉 #ctrP 不可用，开不了游戏";
    }, true);

    out.status = "mounted";
    if (window.console) console.log("[guandan-bridge] 逸夫楼大厅掼蛋牌桌已挂上", T.x, T.y);
  } catch (err) {
    out.status = "no-mounted";
    out.error = String((err && err.message) || err);
    if (window.console) console.warn("[guandan-bridge]", out.error);
  }
})();
