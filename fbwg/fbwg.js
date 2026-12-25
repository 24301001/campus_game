/* =====================================================================
   fbwg/fbwg.js —— 「森林冰火人 · 元素庙」模块 · 地图侧接线与面板壳
   接入口径与 uno/ 同源：地图只留 link/script 两行，逻辑全在本文件夹；
   需要引擎行为的地方走 wrapFn 猴子补丁缝（只换顶层函数，不改地图一个字节）。

   模块1 职责：
     1) 下沉广场圆盘北侧摆一座双元素门（火门+冰门并排，运行时 addProp）；
     2) 广场世界坐标与 uno 同口径反推（CAMPUS 行名线上/仓库两种都认）；
     3) I 键开面板壳、Esc / 按钮关闭；开着时吞掉移动键，背后人物不乱走；
     4) 对外出口 window.MPFbwg { openPanel, closePanel, near, plaza, ver }。
   后续模块在壳里长：M2 平台物理与双控 / M3 第一关与宝石双门 /
   M4 多关选关与计时结算 / M5 联机双人（照 duo1 中继口径）/ M6 部署口径。
   ⚠️ 键位与 UNO 错开：下沉广场 U=UNO 牌桌、I=元素庙，互不抢。
   ===================================================================== */
(function () {
  "use strict";
  if (window.MPFbwg) return;

  const F = window.MPFbwg = {
    ver: "20261214-touch1",
    plaza: null,                 // { x, y } 下沉广场中心世界坐标
    door: null,                  // { x, y } 双元素门世界坐标（圆盘北侧）
    open: false
  };
  const TALK_R = 46;             // 开门提示的触发半径（世界像素）
  const DOOR_DY = -66;           // 门摆在广场中心北边 66px 的空铺装上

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

  /* --- 1. 双元素门（运行时小道具）--------------------------------------
     左火门右冰门并排，门楣一道石拱；门缝里透各自元素的光。
     与 UNO 小圆桌（圆盘中心 r=12）和市集摊位圈（r=39/57）都不重叠。 */
  function doorLeaf(g, x, y, frame, glow, glyph) {
    g.fillStyle = "#3a3f47";                 // 门框石
    g.fillRect(x, y, 12, 22);
    g.fillStyle = glow;                      // 门内元素光
    g.fillRect(x + 2, y + 2, 8, 20);
    g.fillStyle = frame;                     // 门扇
    g.fillRect(x + 2, y + 2, 8, 18);
    g.fillStyle = glow;                      // 门扇上的元素纹
    for (let i = 0; i < glyph.length; i++) g.fillRect(x + 3 + glyph[i][0], y + 5 + glyph[i][1], 2, 2);
    g.fillStyle = "#e8c33a";                 // 门环
    g.fillRect(x + 8, y + 12, 2, 2);
  }
  function drawGate(g) {
    g.fillStyle = "rgba(30,34,40,0.22)";     // 接地影
    g.fillRect(2, 27, 36, 3);
    g.fillStyle = "#6b7078";                 // 石拱门楣
    g.fillRect(0, 0, 40, 4);
    g.fillRect(0, 0, 3, 27);
    g.fillRect(37, 0, 3, 27);
    doorLeaf(g, 5, 5, "#a83236", "#ff8b3d", [[1, 2], [3, 5], [1, 8], [3, 11]]);   // 火门：火苗纹
    doorLeaf(g, 23, 5, "#2b6ea8", "#8fe3ff", [[1, 3], [3, 3], [2, 6], [2, 9]]);   // 冰门：雪花纹
  }
  let gateOn = false;
  function putGate(d) {
    if (gateOn || typeof addProp !== "function") return;
    const cv = document.createElement("canvas");
    cv.width = 40; cv.height = 30;
    drawGate(cv.getContext("2d"));
    addProp({ canvas: cv, ax: 20, ay: 27, x: d.x, y: d.y });
    props[props.length - 1].baseY = d.y + 3;
    gateOn = true;
  }

  /* --- 2. 广场世界坐标：与 uno 同口径反推 ------------------------------
     线上 CAMPUS 行名被改成「学生活动服务中心」、仓库是「学生服务中心」，
     两个前缀都认；都认不出时只信远端西侧那块 ≥400 高的地坪画布，绝不猜。 */
  function findPlaza() {
    if (F.plaza) return F.plaza;
    let R = null, cx = null, top = null;
    if (typeof CAMPUS !== "undefined" && typeof zoneRect === "function") {
      for (let i = 0; i < CAMPUS.length; i++) {
        const e = CAMPUS[i];
        if (Array.isArray(e) && typeof e[0] === "string" &&
            (e[0].indexOf("学生服务") === 0 || e[0].indexOf("学生活动") === 0)) {
          R = zoneRect(e);
          cx = R.x + R.w / 2;
          top = Math.round(R.y) - (typeof FW_N_EXT === "number" ? FW_N_EXT : 84);
          break;
        }
      }
    }
    /* ① 单机版：学活地坪画布还在，按画布尺寸反推（最准）。 */
    if (R && typeof props !== "undefined" && typeof fwPlazaLayout === "function") {
      for (let i = 0; i < props.length; i++) {
        const cv = props[i].img;
        if (!cv || cv.width !== 432 || cv.height <= 200) continue;
        if (Math.abs(props[i].x - cx) > 0.6 || Math.abs(props[i].baseY - top) > 1) continue;
        const L = fwPlazaLayout(cv.height);
        F.plaza = { x: props[i].x - 216 + L.CX, y: props[i].baseY + L.CY };
        F.door = { x: F.plaza.x, y: F.plaza.y + DOOR_DY };
        return F.plaza;
      }
    }
    /* ② 联机版：那张地坪画布没搬过来，直接用占地矩形 + 与单机版同一组常量
          （CX−216 = +69，相对楼北沿 +54），落点与单机版一致，不靠猜像素。 */
    if (R) {
      F.plaza = { x: R.x + R.w / 2 + 69, y: Math.round(R.y) + 54 };
      F.door = { x: F.plaza.x, y: F.plaza.y + DOOR_DY };
    }
    return F.plaza;
  }

  /* --- 3. 走近提示 + 面板壳 ------------------------------------------- */
  let shade = null, tip = null;
  function near() {
    if (!F.door || typeof player === "undefined") return false;
    const dx = player.x - F.door.x, dy = player.y - F.door.y;
    return dx * dx + dy * dy < TALK_R * TALK_R;
  }
  function tick() {
    if (!F.plaza) findPlaza();
    if (F.door) putGate(F.door);
    if (tip) tip.hidden = !(near() && !F.open);
  }
  if (!wrapFn("occlTick", function (orig) {
    return function () { const r = orig.apply(null, arguments); tick(); return r; };
  })) setInterval(tick, 200);

  /* --- 4. 庙内游戏交给 game.js（M2 起） --------------------------------
     本文件只管地图接线与面板壳；平台物理/关卡/渲染全在 fbwg/game.js，
     联机传输在 fbwg/net.js（M5）。壳与内容分离，换内容不动地图一个字节。 */
  function buildUI() {
    if (shade) return;
    const root = document.getElementById("mpRoot") || document.body;
    tip = el("button", "fbwg-tip");
    tip.type = "button";
    tip.onclick = openPanel;
    tip.id = "fbwgTip";
    tip.hidden = true;
    tip.appendChild(el("b", null, "I"));
    tip.appendChild(document.createTextNode("进入森林冰火人"));
    root.appendChild(tip);

    shade = el("div", "fbwg-shade");
    shade.id = "fbwgShade";
    shade.setAttribute("role", "dialog");
    shade.setAttribute("aria-modal", "true");
    shade.setAttribute("aria-label", "森林冰火人");
    shade.tabIndex = -1;
    shade.hidden = true;
    const panel = el("section", "fbwg-panel");
    const head = el("header", "fbwg-head");
    head.appendChild(el("h2", null, "森林冰火人"));
    const close = el("button", "fbwg-close", "退出");
    close.type = "button";
    close.title = "离开元素庙 (Esc)";
    close.onclick = closePanel;
    head.appendChild(close);
    const body = el("div", "fbwg-body");
    body.id = "fbwgBody";
    if (window.MPFbwgBoard) window.MPFbwgBoard.mount(body, head);
    else body.appendChild(el("p", "fbwg-note",
      "游戏内核还没加载（fbwg/game.js，M2 起）。M1 先把入口与壳搭好。"));
    panel.appendChild(head);
    panel.appendChild(body);
    shade.appendChild(panel);
    // 放到地图的层叠上下文外，避免天气、剧情按钮和页脚盖住操作区。
    document.body.appendChild(shade);
    shade.addEventListener("wheel", function (e) { e.stopPropagation(); }, { passive:true });
  }
  let returnFocus = null;
  function openPanel() {
    if (F.open) return;
    buildUI();
    returnFocus = document.activeElement;
    if (typeof keys !== "undefined") for (const k in keys) keys[k] = 0;
    document.body.classList.add("fbwg-active");
    shade.hidden = false;
    F.open = true;
    shade.focus({preventScroll:true});
    if (window.MPFbwgBoard && window.MPFbwgBoard.open) window.MPFbwgBoard.open();
    tick();
  }
  function closePanel() {
    if (!shade) return;
    shade.hidden = true;
    F.open = false;
    document.body.classList.remove("fbwg-active");
    if (returnFocus && returnFocus.isConnected) returnFocus.focus({preventScroll:true});
    returnFocus = null;
    if (window.MPFbwgBoard && window.MPFbwgBoard.close) window.MPFbwgBoard.close();
    tick();
  }

  /* ⚠️ 捕获阶段挂：地图自己的 window keydown 比本脚本早注册，Esc 会被它
     stopImmediatePropagation 截胡；捕获阶段先跑。
     键位 I 与 UNO 的 U 错开，两个模块同在下沉广场互不抢。
     庙开着时按键不能简单吞掉——game.js 还要用 WASD/方向键控娃：这里统一
     截住并转发成 fbwg:key 合成事件（壳仲裁 DOM 按键，内核只吃合成事件），
     背后地图与浏览器默认行为都无感。 */
  function forward(e, down) {
    e.preventDefault();
    e.stopImmediatePropagation();
    window.dispatchEvent(new CustomEvent("fbwg:key", {
      detail: { k: (e.key || "").toLowerCase(), down: down }
    }));
  }
  window.addEventListener("keydown", function (e) {
    if (e.isComposing || e.keyCode === 229) return;
    const k = (e.key || "").toLowerCase();
    if (F.open) {
      if (k === "escape") {
        e.preventDefault(); e.stopImmediatePropagation();
        if (!window.MPFbwgBoard?.dismiss()) closePanel();
        return;
      }
      if (k === "tab") {
        const scope = window.MPFbwgBoard?.modal() || shade;
        const buttons = Array.from(scope.querySelectorAll("button:not(:disabled):not([tabindex='-1'])"))
          .filter(function (btn) { return btn.getClientRects().length; });
        const idx = buttons.indexOf(document.activeElement);
        if (buttons.length) buttons[idx < 0 ? 0 : (idx + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length].focus();
        e.preventDefault(); e.stopImmediatePropagation(); return;
      }
      if ((k === "enter" || k === " ") && e.target.tagName === "BUTTON") {
        e.stopImmediatePropagation(); return;
      }
      if (!e.repeat) forward(e, true);
      else { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if (k === "i" && !e.repeat && near() && !e.target.closest?.("input,textarea,[contenteditable=true]")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      openPanel();
    }
  }, true);
  window.addEventListener("keyup", function (e) {
    if (F.open && !e.isComposing && e.keyCode !== 229 && (e.key !== " " && e.key !== "Enter")) forward(e, false);
  }, true);

  F.openPanel = openPanel;
  F.closePanel = closePanel;
  F.near = near;
  F.board = window.MPFbwgBoard || null;   // 庙内游戏（game.js，M2 起）
  buildUI();                     // 提示气泡要在走近之前就挂好，tick 才有的切
  if (new URLSearchParams(location.search).get('game') === 'fbwg') {
    setTimeout(openPanel, 300);
  }
})();
