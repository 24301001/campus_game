/* ddz-bridge.js —— 像素校园 · 逸夫楼一楼大厅的斗地主牌桌
   ------------------------------------------------------------------
   2026-11-12 起：牌桌从「明湖南岸影壁前」搬进**逸夫楼一楼大厅**，
   按 F 打开 3D 版斗地主（/ddz3d/，和网页版共用一条中继 /ddz/ws/）。

   为什么不放在户外：逸夫楼本来就有室内场景（一楼大厅 + 咨询台 + 学霸姐），
   牌桌画进 `ROOMS.yifu.decor` 就行；`ctrDraw` 每帧都会重画 floor/walls/decor/door，
   所以直接往 decor 上接一段，不用改地图主体一个字节。

   位置：大厅正中偏下 (360, 306)，门厅动线（x 300..420 那条石带）的正前方。
   碰撞盒 [328,286,64,40] 两侧各留 100px 以上的过道，走到咨询台不受影响。 */
(function () {
  "use strict";

  var T = {
    x: 360, y: 306,            // 大厅逻辑坐标（720×450 那张画布）
    w: 64, h: 40,
    near: 66,
    tip: "按 F 打一局斗地主",
  };
  var out = { status: "init", table: T, near: false, opened: "" };
  window.pxDDZ = out;

  try {
    if (typeof props === "undefined" || typeof CENTER === "undefined") {
      throw new Error("地图的 props/CENTER 取不到");
    }
    if (typeof ROOMS === "undefined" || !ROOMS.yifu) {
      throw new Error("ROOMS.yifu 取不到");
    }

    var R = ROOMS.yifu;

    /* --- 画牌桌 ------------------------------------------------------ */
    /* 八块桌面按 3D 那张八角桌的顺序排：黄黄白黄白白黄黄
       （3D 里 PANEL = [A,A,B,A,B,B,A,A]），两处看起来是同一张桌子。 */
    var PANEL = ["#e6b545", "#e6b545", "#f4f4ef", "#e6b545",
                 "#f4f4ef", "#f4f4ef", "#e6b545", "#e6b545"];

    function drawTable(g) {
      var cx = T.x, cy = T.y;
      g.save();

      // 脚下影子
      g.fillStyle = "rgba(14,18,28,0.20)";
      g.beginPath(); g.ellipse(cx + 2, cy + 17, 34, 8, 0, 0, Math.PI * 2); g.fill();

      // 三张凳子：两张靠前、一张靠后（和 3D 的三把椅子同一个围法）
      var stools = [[cx - 33, cy + 13], [cx + 33, cy + 13], [cx, cy - 25]];
      for (var i = 0; i < stools.length; i++) {
        var sx = stools[i][0], sy = stools[i][1];
        g.fillStyle = "#2b2f36"; g.beginPath(); g.ellipse(sx, sy + 3, 8, 3, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#f4f5f4"; g.fillRect(sx - 6, sy - 6, 12, 9);
        g.fillStyle = "#1a1a1d"; g.fillRect(sx - 5, sy - 5, 10, 6);
        g.fillStyle = "#c9ced3"; g.fillRect(sx - 1, sy + 3, 2, 5);
      }

      // 八边形桌面：8 块梯形，中间留一个八边形洞
      var R_OUT = 27, R_IN = 9;
      var D2R = Math.PI / 180;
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

      // 中间那个洞（真桌子是冲孔挡板围起来的，这里画成深色八角）
      g.beginPath();
      for (var j = 0; j < 8; j++) {
        var a = (j * 45 - 22.5) * D2R;
        var px = cx + R_IN * Math.cos(a), py = cy + R_IN * Math.sin(a);
        if (j === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      g.fillStyle = "#4a4d52"; g.fill();

      // 桌面散着几张牌
      var cards = [[-11, -7, "#c0392b"], [-4, -10, "#39404d"], [3, -6, "#c0392b"], [10, -9, "#39404d"]];
      for (var c = 0; c < cards.length; c++) {
        var ox = cards[c][0], oy = cards[c][1];
        g.fillStyle = "#f6f1e2"; g.fillRect(cx + ox, cy + oy, 6, 8);
        g.fillStyle = cards[c][2]; g.fillRect(cx + ox + 1, cy + oy + 1, 3, 2);
      }

      // 走近了才出提示气泡（第一重提示；第二重是底下的浮字）
      if (out.near) {
        var label = T.tip;
        g.font = 'bold 12px "Microsoft YaHei", system-ui, sans-serif';
        var tw = g.measureText(label).width;
        var bx = cx - tw / 2 - 8, by = cy - 52, bw = tw + 16, bh = 20;
        g.fillStyle = "rgba(16,20,28,0.86)";
        g.fillRect(bx, by, bw, bh);
        g.strokeStyle = "rgba(255,215,110,0.85)"; g.lineWidth = 1;
        g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
        g.fillStyle = "#ffd76e";
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillText(label, cx, by + bh / 2 + 1);
        g.textAlign = "start"; g.textBaseline = "alphabetic";
      }

      g.restore();
    }

    /* 接在原来的 decor 后面：每帧重画都会带上牌桌 */
    var origDecor = R.decor;
    R.decor = function (g) { origDecor(g); drawTable(g); };

    /* 碰撞：桌子挡人，凳子不挡（和 3D 里椅子能坐是两回事，别抠） */
    R.solid.push([T.x - T.w / 2, T.y - 20, T.w, T.h]);

    /* --- 靠近判定 ---------------------------------------------------- */
    var tip = document.createElement("button");
    tip.id = "ddzTip";
    tip.type = "button";
    tip.textContent = "点击进入斗地主 · 或按 F";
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
        tip.textContent = "点击进入斗地主 · 或按 F";
        tip.style.display = near ? "block" : "none";
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    /* --- 抽屉（沿用地图那个 iframe 面板） ----------------------------- */
    function gameUrl() {
      var name = "";
      try { name = localStorage.getItem("mpNickname") || ""; } catch (e) {}
      var local = location.port === "3000" || location.port === "3002" ||
        location.hostname === "127.0.0.1" || location.hostname === "localhost";
      var base = "/ddz3d/";
      var qs = [];
      if (name) qs.push("name=" + encodeURIComponent(name));
      if (local) qs.push("ws=" + encodeURIComponent("ws://" + location.hostname + ":8131"));
      return base + (qs.length ? "?" + qs.join("&") : "");
    }

    function drawer() { return document.getElementById("ctrP"); }
    function frame() { return document.getElementById("ctrF"); }
    function bindEsc() {
      var f = frame();
      if (!f) return;
      try {
        var d = f.contentDocument;
        if (!d || d.__ddzEsc) return;
        d.__ddzEsc = 1;
        d.addEventListener("keydown", function (e) {
          if (e.key === "Escape") { close(); e.preventDefault(); e.stopPropagation(); }
        }, true);
      } catch (err) { /* 跨源时用父页 Esc */ }
    }
    function openDrawer(url) {
      var p = drawer(), f = frame();
      if (!p || !f) return false;
      f.setAttribute("title", "像素校园 · 斗地主");
      f.setAttribute("src", url);
      p.hidden = false;
      CENTER.plat = true;
      out.opened = url;
      f.addEventListener("load", bindEsc);
      bindEsc();
      return true;
    }
    tip.addEventListener("click", function () {
      if (out.near && !CENTER.plat) openDrawer(gameUrl());
    });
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
      if (e.data && e.data.px === "ddz-exit") close();
    });
    window.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && CENTER.plat && out.opened) close();
    }, true);

    /* ⚠️ 用捕获阶段 + stopImmediatePropagation：地图自己那个 F（进屋）也是挂在
       window 上的，不拦住的话站牌桌边上按 F 会变成"重新进一次逸夫楼"。 */
    window.addEventListener("keydown", function (e) {
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if ((e.key || "").toLowerCase() !== "f") return;
      if (!out.near || CENTER.plat) return;
      e.preventDefault(); e.stopImmediatePropagation();
      out.opened = gameUrl();
      if (!openDrawer(out.opened)) {
        tip.textContent = "地图抽屉 #ctrP 不可用，开不了游戏";
        tip.style.display = "block";
      }
    }, true);

    out.status = "mounted";
    if (window.console) console.log("[ddz-bridge] 逸夫楼大厅牌桌已挂上", T.x, T.y);
  } catch (err) {
    out.status = "no-mounted";
    out.error = String((err && err.message) || err);
    if (window.console) console.warn("[ddz-bridge]", out.error);
  }
})();
