/* 手机端控件（主地图用）：左侧虚拟摇杆 + 右下互动按钮 / 玩法快捷入口 / 逗猫 / 退出建筑。 */
(() => {
  'use strict';
  const action = document.getElementById('mobileAction');
  const exit = document.getElementById('mobileExit');
  const cat = document.getElementById('mobileCat');
  const roomBar = document.getElementById('mobileRoomBar');
  const roomName = document.getElementById('mobileRoomName');
  const playToggle = document.getElementById('mobilePlayToggle');
  const playPanel = document.getElementById('mobilePlayPanel');
  const platformBack = document.getElementById('mobilePlatformBack');
  const platformOpen = document.getElementById('mobilePlatformOpen');
  const move = document.getElementById('mobileMove');
  const thumb = document.getElementById('mobileMoveThumb');
  const settings = document.getElementById('mobileControlSettingsToggle');
  const options = document.getElementById('mobileControlOptions');
  const styleSelect = document.getElementById('mobileStickStyle');
  const colorInput = document.getElementById('mobileStickColor');
  const controls = document.getElementById('mobileControls');
  const stickStyles = new Set(['classic', 'minimal', 'cross']);
  // 设置摇杆外观：样式（classic 圆环 / minimal 极简 / cross 方块）+ 颜色，通过 CSS 变量 --control-accent 生效，并记进 localStorage。
  function setAppearance(style, color) {
    controls.dataset.stickStyle = stickStyles.has(style) ? style : 'classic';
    document.documentElement.dataset.controlStyle = controls.dataset.stickStyle;
    styleSelect.value = controls.dataset.stickStyle;
    const chosen = /^#[0-9a-fA-F]{6}$/.test(color) ? color : '#ffd76e';
    colorInput.value = chosen;
    document.documentElement.style.setProperty('--control-accent', chosen);
    try { localStorage.setItem('campusStickStyle', controls.dataset.stickStyle); localStorage.setItem('campusStickColor', chosen); } catch {}
  }
  try { setAppearance(localStorage.getItem('campusStickStyle'), localStorage.getItem('campusStickColor')); }
  catch { setAppearance('classic', '#ffd76e'); }
  // 点齿轮按钮：展开或收起摇杆外观设置面板。
  settings.addEventListener('click', () => {
    options.hidden = !options.hidden;
    settings.setAttribute('aria-expanded', String(!options.hidden));
  });
  // 改摇杆样式 / 颜色时立即应用。
  styleSelect.addEventListener('change', () => setAppearance(styleSelect.value, colorInput.value));
  colorInput.addEventListener('input', () => setAppearance(styleSelect.value, colorInput.value));
  const stick = { x: 0, y: 0, active: false };
  window.CampusMobileStick = stick;
  let movePointer = null;
  // 模拟按一次键盘：给主地图已有的键盘逻辑派发 keydown 事件（如 E / F / C / Escape），手机按钮不必重复实现一套。
  const keyEvent = (type, key) => document.dispatchEvent(new KeyboardEvent(type, {
    key, bubbles: true, cancelable: true
  }));
  // 根据手指位置算摇杆偏移：离圆心 5px 内算没推，超过后按距离换算 0~1 的力度（最多推 32px），更新全局方向 window.CampusMobileStick 和摇杆帽位置。
  function setStick(event) {
    const box = move.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    const distance = Math.hypot(dx, dy);
    const power = distance < 5 ? 0 : Math.min(1, (distance - 5) / 32);
    const nx = distance ? dx / distance : 0;
    const ny = distance ? dy / distance : 0;
    stick.x = nx * power;
    stick.y = ny * power;
    stick.active = power > 0;
    const travel = Math.min(distance, 32);
    thumb.style.transform = `translate(${nx * travel}px, ${ny * travel}px)`;
    move.classList.toggle('active', stick.active);
  }
  // 松开摇杆：方向向量归零、摇杆帽回中间。
  function releaseStick() {
    movePointer = null;
    stick.x = 0; stick.y = 0; stick.active = false;
    thumb.style.transform = 'translate(0,0)';
    move.classList.remove('active');
  }
  // 手指（或鼠标）按到摇杆上：记录这根手指的指针 id 并开始计算方向。
  move.addEventListener('pointerdown', event => {
    if (movePointer !== null) return;
    event.preventDefault();
    movePointer = event.pointerId;
    move.setPointerCapture(event.pointerId);
    setStick(event);
  });
  // 拖动中：只跟最初按下的那根手指，持续更新摇杆方向。
  move.addEventListener('pointermove', event => {
    if (event.pointerId !== movePointer) return;
    event.preventDefault();
    setStick(event);
  });
  // 抬起 / 取消 / 失去指针捕获时松开摇杆。
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    move.addEventListener(type, event => { if (event.pointerId === movePointer) releaseStick(); });
  }
  // 窗口失焦或切到后台时松开摇杆，防止角色一直走。
  window.addEventListener('blur', releaseStick);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseStick(); });

  // 小工具：判断页面上某个 id 的元素是否处于显示状态（存在且没 hidden）。
  const visible = id => {
    const el = document.getElementById(id);
    return el && !el.hidden;
  };
  // 每 200ms 同步一次状态：按当前场景（对话中 / 建筑内 / 牌桌旁 / NPC 旁 / 门口提示等）设置右下角“互动”按钮的文字与用途，同时显示/隐藏房间栏、逗猫、玩法按钮。
  function syncAction() {
    if (window.MPFbwg?.open) {
      if (movePointer !== null) releaseStick();
      if (!playPanel.hidden) closePlayPanel();
      return;
    }
    const platform = typeof CENTER !== 'undefined' && CENTER.plat;
    const indoor = typeof CENTER !== 'undefined' && CENTER.active;
    if (platform || !move.getClientRects().length) releaseStick();
    let key = '', label = '';
    if (!platform) {
      if (visible('dlg')) { key = 'Escape'; label = '关闭对话'; }
      else if (indoor && window.pxDDZ?.near) { key = 'ddz'; label = '打斗地主'; }
      else if (indoor && window.pxGame?.near) { key = 'duo1'; label = '玩躲猫猫'; }
      else if (indoor && CENTER.nearNpc) { key = 'c'; label = '和' + (CENTER.room?.npc?.name || '角色') + '交流'; }
      else if (visible('dtip')) { key = 'f'; label = '进入建筑'; }
      else if (visible('atip')) { key = 'c'; label = '进食堂'; }
      else if (visible('ctip')) { key = 'c'; label = '和老丁说话'; }
      else if (visible('tip')) { key = 'e'; label = '问小北'; }
    }
    action.hidden = !key;
    action.dataset.key = key;
    action.textContent = label;
    roomBar.hidden = !indoor || !!platform;
    roomName.textContent = indoor ? (CENTER.room?.name || '建筑内') : '';
    cat.hidden = !!indoor || !!platform;
    playToggle.hidden = !!indoor || !!platform;
    if (indoor || platform) closePlayPanel();
    const frameSrc = document.getElementById('ctrF')?.getAttribute('src') || '';
    const gamePath = frameSrc ? new URL(frameSrc, location.href).pathname : '';
    const canOpenDirect = !!platform && (/^\/ddz3d\//.test(gamePath) || /^\/game\/duo1\//.test(gamePath) || /^\/duo1\//.test(gamePath));
    platformOpen.hidden = !canOpenDirect;
    if (canOpenDirect) platformOpen.href = frameSrc;
  }
  // 关闭“玩法”快捷入口面板并把按钮的 aria-expanded 复位。
  function closePlayPanel() {
    playPanel.hidden = true;
    playToggle.setAttribute('aria-expanded', 'false');
  }
  // 打开一个小游戏或平台：fbwg 森林冰火人 / agent 算法哥 / ddz 斗地主 / guandan3d 掼蛋 / uno3d UNO 3D / duo1 躲猫猫。
  function openGame(kind) {
    closePlayPanel();
    if (kind === 'fbwg') {
      releaseStick();
      window.MPFbwg?.openPanel();
      return;
    }
    if (typeof CENTER === 'undefined') return;
    if (kind === 'agent') {
      if (typeof ctrOpenPlatform === 'function' && typeof ROOMS !== 'undefined' && ROOMS.center) {
        releaseStick();
        if(window.visitComputerCenter7)window.visitComputerCenter7();
        else ctrOpenPlatform(ROOMS.center);
      }
      return;
    }
    const drawer = document.getElementById('ctrP');
    const frame = document.getElementById('ctrF');
    if (!drawer || !frame) return;
    if (CENTER.plat && typeof ctrClosePlatform === 'function') ctrClosePlatform();
    frame.setAttribute('allow', 'pointer-lock; fullscreen; autoplay; clipboard-write; web-share');
    frame.title = kind === 'ddz' ? '像素校园 · 斗地主'
      : kind === 'guandan3d' ? '像素校园 · 教室掼蛋'
      : kind === 'uno3d' ? '像素校园 · UNO 3D' : '躲猫猫 · 房间大厅';
    frame.src = kind === 'ddz' ? '/ddz3d/'
      : kind === 'guandan3d' ? '/guandan/'
      : kind === 'uno3d' ? '/ddz3d/uno3d/' : '/game/duo1/';
    drawer.hidden = false;
    CENTER.plat = true;
  }
  // 对外暴露 CampusMobile.openGame，供联机大厅 lobby.js 在手机上直接拉起某个小游戏。
  window.CampusMobile = Object.freeze({ openGame });
  // 点“互动”按钮：斗地主 / 躲猫猫直接开游戏，其余转成对应的按键事件交给主地图处理。
  action.addEventListener('click', () => {
    const key = action.dataset.key;
    if (key === 'ddz' || key === 'duo1') openGame(key);
    else if (key) keyEvent('keydown', key);
  });
  // 点“退出建筑”：调用地图的 roomLeave() 离开当前建筑。
  exit.addEventListener('click', () => { if (typeof roomLeave === 'function') roomLeave(); });
  // 点“逗猫”：模拟按 G 键。
  cat.addEventListener('click', () => keyEvent('keydown', 'g'));
  // 点“玩法”：展开或收起快捷入口面板。
  playToggle.addEventListener('click', () => {
    playPanel.hidden = !playPanel.hidden;
    if (!playPanel.hidden) playPanel.scrollTop = 0;
    playToggle.setAttribute('aria-expanded', String(!playPanel.hidden));
  });
  // 点快捷入口面板的 ×：关闭面板。
  document.getElementById('mobilePlayClose')?.addEventListener('click', closePlayPanel);
  // 点面板外面的任何地方：自动收起快捷入口面板。
  document.addEventListener('pointerdown', event => {
    if (!playPanel.hidden && !playPanel.contains(event.target) && !playToggle.contains(event.target)) closePlayPanel();
  }, true);
  // 给快捷入口面板里每个小游戏按钮绑定点击：按 data-mobile-game 打开对应游戏。
  for (const button of document.querySelectorAll('#mobilePlayPanel [data-mobile-game]')) {
    button.addEventListener('click', () => openGame(button.dataset.mobileGame));
  }
  // 点“返回地图”：关闭全屏平台抽屉，回到地图。
  platformBack.addEventListener('click', () => {
    if (typeof ctrClosePlatform === 'function') ctrClosePlatform();
  });
  // 启动：先同步一次按钮状态，之后每 200ms 自动刷新。
  syncAction();
  setInterval(syncAction, 200);
})();
