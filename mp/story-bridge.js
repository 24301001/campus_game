/* story-bridge.js —— 像素校园 · 16 号楼宿舍「校园故事」入口
   ----------------------------------------------------------------
   在 16 号楼宿舍南侧立一座门，走到跟前点它（或按 F）进入 /dorm3d/。
   坐标不写死：按 CAMPUS 里「16宿舍楼」的南侧找一块能站的地方。 */
// 整体自执行：在地图上放置 16 号楼「校园故事」入口门，并处理点击/按 F 进入 /dorm3d/
(function () {
  "use strict";

  var TX = 3244, TY = 340;     // 兜底坐标（会按 zone 重算）
  var NEAR = 95;               // 靠近判定半径（世界像素）
  var near = false;

  // 生成入口门的画布贴图：门柱、写着「校园故事」的横牌、小灯和门线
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

  // 主流程：先确认地图的 props / player 可用，失败则打印警告后退出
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

    // 创建屏幕底部的入口提示按钮（玩家靠近门时才显示）
    var tip = document.createElement("button");
    tip.type = "button";
    tip.textContent = "进入校园故事 · 或按 F";
    tip.style.cssText =
      "position:fixed;left:50%;bottom:112px;transform:translateX(-50%);z-index:60;" +
      "background:#6a4bc4;color:#fff;border:0;padding:9px 16px;border-radius:10px;" +
      "font:bold 13px 'Microsoft YaHei',system-ui;display:none;cursor:pointer;" +
      "box-shadow:0 6px 18px rgba(106,75,196,.45)";
    document.body.appendChild(tip);

    // 进入校园故事页面 /dorm3d/
    function openStory() {
      window.location.href = "/dorm3d/";
    }

    tip.addEventListener("click", openStory);

    // 捕获阶段拦 F：地图自己那个 F（进屋）在 window 上也监听，不拦会冲突
    window.addEventListener("keydown", function (e) {
      if (e.isComposing || e.keyCode === 229 || e.repeat) return;
      if ((e.key || "").toLowerCase() !== "f") return;
      if (!near) return;
      if (typeof CENTER !== "undefined" && CENTER.active) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      openStory();
    }, true);

    // 每帧检查玩家是否走到门附近，据此显示或隐藏提示按钮
    function loop() {
      var inRoom = typeof CENTER !== "undefined" && CENTER.active;
      var n = !inRoom && Math.hypot(player.x - TX, player.y - TY) < NEAR;
      if (n !== near) {
        near = n;
        tip.style.display = n ? "block" : "none";
      }
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    if (window.console) console.log("[story-bridge] 16 号楼宿舍门已挂上", TX, TY);
  } catch (err) {
    if (window.console) console.warn("[story-bridge]", String((err && err.message) || err));
  }
})();
