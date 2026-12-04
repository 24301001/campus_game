/* =====================================================================
   uno/uno.js —— 「UNO 牌局」模块 · 地图侧接线与牌桌壳
   接入口径与 cat-dex 同源：地图只留 link/script 两行，逻辑全在本文件夹；
   需要引擎行为的地方走 wrapFn 猴子补丁缝（只换顶层函数，不改地图一个字节）。

   模块1 职责：
     1) 学活下沉广场中心摆一张圆牌桌（运行时 addProp 小道具；地面装配早于本
        脚本加载，烘进地面画的缝赶不上，道具每帧画、两种高度都自适应）；
     2) 广场世界坐标从地面道具反推（props 里 432 宽的画布 + fwPlazaLayout），
        走近给提示；
     3) U 键开牌桌壳面板、Esc / 按钮关闭；开着时吞掉移动键，背后人物不乱走；
     4) 对外出口 window.MPUno { openPanel, closePanel, near, plaza, ver }。
   模块2 职责：接 rules.js 规则引擎，面板里跑一整局自检（事件流滚出来），
     证明纯逻辑在浏览器与 node 两边一致；联机房间沿用同一份引擎。
   后续模块在这个壳里长：M3 3D 圆桌座位 / M4 手牌出牌 / M5 AI 对手 /
   M6 结算收尾 / M7 联机开房（照 duo1 的中继口径）。
   ===================================================================== */
(function () {
  "use strict";
  if (window.MPUno) return;

  const U = window.MPUno = {
    ver: "20261113-uno5",
    plaza: null,                 // { x, y } 下沉广场中心世界坐标，fwPlazaGrove 缝填
    open: false
  };
  const TALK_R = 46;             // 开局提示的触发半径（世界像素）

  function wrapFn(name, make) {
    if (typeof window[name] !== "function") return false;
    window[name] = make(window[name]);
    return true;
  }
  function el(tag, cls, txt) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (txt != null) n.textContent = txt;
    return n;
  }

  /* --- 1. 广场中心的圆牌桌（运行时小道具）------------------------------
     参考图里局内是一张红面圆桌；广场上先摆一张"没开局"的同款小圆桌当入口。
     ⚠️ 用 addProp 而不是烘进地面画：地面装配在主脚本里就跑完了，本脚本排在
        cat-dex 之后加载，fwGroundsDraw 的缝赶不上；道具每帧绘制，还能按 baseY
        和玩家正确排序（站在桌北边会被桌面挡住脚，像坐在桌后）。
     半径 12 正好落在下沉广场中心圆盘（r=14）里，不碰 r=39/57 的摊位圈。 */
  function disc(g, cx, cy, r, col) {
    g.fillStyle = col;
    for (let dy = -r; dy <= r; dy++) {
      const w = Math.floor(Math.sqrt(r * r - dy * dy) + 0.5);
      g.fillRect(Math.round(cx) - w, Math.round(cy) + dy, w * 2, 1);
    }
  }
  function drawTable(g, cx, cy) {
    disc(g, cx, cy + 2, 13, "rgba(30,34,40,0.22)");   // 接地影
    disc(g, cx, cy, 12, "#6b4a33");                   // 木桌沿
    disc(g, cx, cy, 10, "#a83236");                   // 红桌面
    disc(g, cx, cy - 1, 9, "#b8434a");                // 桌面受光
    g.fillStyle = "#e8c33a";                          // 四张扣牌：左右黄
    g.fillRect(Math.round(cx) - 7, Math.round(cy) - 2, 4, 5);
    g.fillRect(Math.round(cx) + 3, Math.round(cy) - 2, 4, 5);
    g.fillStyle = "#3f7fc0";                          // 上下蓝
    g.fillRect(Math.round(cx) - 2, Math.round(cy) - 6, 4, 5);
    g.fillRect(Math.round(cx) - 2, Math.round(cy) + 2, 4, 5);
  }
  let tableOn = false;
  function putTable(pl) {
    if (tableOn || typeof addProp !== "function") return;
    const cv = document.createElement("canvas");
    cv.width = 26; cv.height = 30;
    drawTable(cv.getContext("2d"), 13, 14);
    addProp({ canvas: cv, ax: 13, ay: 16, x: pl.x, y: pl.y });
    props[props.length - 1].baseY = pl.y + 12;
    tableOn = true;
  }

  /* --- 2. 广场世界坐标：从地面道具反推 ---------------------------------
     地面画是 props 里 432 宽的画布，但**不止一块**（多个地块同宽），得先按
     学活占地锁定：addProp 记的 x 是占地中线、baseY 被压到地块顶边 top =
     round(R.y) - FW_N_EXT，两个都对上才是学活那块；再配合 fwPlazaLayout(H)
     算广场中心，单机 H=260 / 联机 H=510 同一套算式。 */
  function findPlaza() {
    if (U.plaza || typeof props === "undefined" || typeof fwPlazaLayout !== "function")
      return U.plaza;
    let cx = null, top = null;
    if (typeof CAMPUS !== "undefined" && typeof zoneRect === "function") {
      for (let i = 0; i < CAMPUS.length; i++) {
        const e = CAMPUS[i];
        /* 仓库里这行叫「学生服务中心」，线上被别人改成了「学生活动服务中心」，
           两个前缀都认，否则 cx 取不到会退化匹配到中部地块、牌桌摆错地方。 */
        if (Array.isArray(e) && typeof e[0] === "string" &&
            (e[0].indexOf("学生服务") === 0 || e[0].indexOf("学生活动") === 0)) {
          const R = zoneRect(e);
          cx = R.x + R.w / 2;
          top = Math.round(R.y) - (typeof FW_N_EXT === "number" ? FW_N_EXT : 84);
          break;
        }
      }
    }
    for (let i = 0; i < props.length; i++) {
      const cv = props[i].img;
      if (!cv || cv.width !== 432 || cv.height <= 200) continue;
      /* 认不出学活占地时只信远端西侧那块 510 高的地坪画布，绝不猜中部地块。 */
      if (cx == null ? cv.height < 400
                     : (Math.abs(props[i].x - cx) > 0.6 || Math.abs(props[i].baseY - top) > 1))
        continue;
      const L = fwPlazaLayout(cv.height);
      U.plaza = { x: props[i].x - 216 + L.CX, y: props[i].baseY + L.CY };
      return U.plaza;
    }
    return null;
  }

  /* --- 3. 走近提示 + 牌桌壳面板 --------------------------------------- */
  let shade = null, tip = null;
  function near() {
    return false;
  }
  function tick() {
    if (!U.plaza) findPlaza();
    // 学活广场的实体入口暂时关闭；UNO 由传送门和手机玩法菜单直接打开。
    if (tip) tip.hidden = true;
  }
  if (!wrapFn("occlTick", function (orig) {
    return function () { const r = orig.apply(null, arguments); tick(); return r; };
  })) setInterval(tick, 200);

  /* --- 4. 牌桌内容交给 board.js（M3-M5 真牌桌） ------------------------
     本文件只管地图接线与面板壳；牌面/座位/手牌/AI 全在 uno/board.js，
     联机传输在 uno/net.js（M7）。壳与内容分离，换内容不动地图一个字节。 */
  function buildUI() {
    if (shade) return;
    const root = document.getElementById("mpRoot") || document.body;
    tip = el("div", "uno-tip");
    tip.id = "unoTip";
    tip.hidden = true;
    tip.appendChild(el("b", null, "U"));
    tip.appendChild(document.createTextNode(" 在下沉广场来一局 UNO"));
    root.appendChild(tip);

    shade = el("div", "uno-shade");
    shade.id = "unoShade";
    shade.hidden = true;
    const panel = el("section", "uno-panel");
    const head = el("header", "uno-head");
    head.appendChild(el("h2", null, "UNO 牌局"));
    const close = el("button", "uno-close", "离开牌桌（Esc）");
    close.type = "button";
    close.addEventListener("click", closePanel);
    head.appendChild(close);
    const body = el("div", "uno-body");
    body.id = "unoBody";
    if (window.MPUnoBoard) window.MPUnoBoard.mount(body);
    else body.appendChild(el("p", "uno-note", "牌桌脚本没加载到（uno/board.js）。"));
    panel.appendChild(head);
    panel.appendChild(body);
    shade.appendChild(panel);
    root.appendChild(shade);
  }
  function openPanel() {
    buildUI();
    shade.hidden = false;
    U.open = true;
    tick();
    if (window.MPUnoNet) window.MPUnoNet.onPanelOpen();
  }
  function closePanel() {
    if (!shade) return;
    shade.hidden = true;
    U.open = false;
    if (window.MPUnoNet) window.MPUnoNet.onPanelClose();
    tick();
  }

  /* ⚠️ 捕获阶段挂：地图自己的 window keydown 比本脚本早注册，Esc 会被它
     stopImmediatePropagation 截胡（实测 U 能开、Esc 关不掉）；捕获阶段先跑，
     牌桌开着时顺手把移动键也截住，地图那侧完全无感。 */
  window.addEventListener("keydown", function (e) {
    if (e.isComposing || e.keyCode === 229) return;
    const k = (e.key || "").toLowerCase();
    if (U.open) {
      if (k === "escape") { closePanel(); return; }
      /* 牌桌开着时背后地图不吃移动键，人物不会自己乱走 */
      if (k === "w" || k === "a" || k === "s" || k === "d" ||
          k.indexOf("arrow") === 0 || k === " ") {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      return;
    }
    if (k === "u" && !e.repeat && near()) {
      e.preventDefault();
      e.stopImmediatePropagation();
      openPanel();
    }
  }, true);

  /* --- 5. 3D 教室入口 -------------------------------------------------
     三张红木圆桌 / 每桌一局 / 转头看得见别桌，页面在 /ddz3d/uno3d/。
     优先塞进地图抽屉（和斗地主同一个 #ctrP/#ctrF），抽屉不可用才开新标签；
     开之前先关掉 2D 面板，别叠两层。 */
  function open3D() {
    const url = "/ddz3d/uno3d/";
    const d = document.getElementById("ctrP");
    const f = document.getElementById("ctrF");
    if (d && f) {
      closePanel();
      f.setAttribute("title", "像素校园 · 教室 UNO");
      f.setAttribute("src", url);
      d.hidden = false;
      if (typeof CENTER !== "undefined") CENTER.plat = true;
      try {
        f.contentWindow.addEventListener("keydown", function (e) {
          if (e.key !== "Escape") return;
          d.hidden = true;
          if (typeof CENTER !== "undefined") CENTER.plat = false;
        }, true);
      } catch (e) { /* 跨源时用父页 Esc */ }
      return true;
    }
    window.open(url, "_blank", "noopener");
    return false;
  }
  window.addEventListener("message", function (e) {
    if (!e.data || e.data.px !== "uno-exit") return;
    const d = document.getElementById("ctrP");
    if (d) d.hidden = true;
    if (typeof CENTER !== "undefined") CENTER.plat = false;
  });
  U.open3D = open3D;

  U.openPanel = openPanel;
  U.closePanel = closePanel;
  U.near = near;
  U.board = window.MPUnoBoard || null;   // 局内牌桌（board.js）
  buildUI();                     // 提示气泡要在走近之前就挂好，tick 才有的切
})();
