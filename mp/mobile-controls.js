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
  settings.addEventListener('click', () => {
    options.hidden = !options.hidden;
    settings.setAttribute('aria-expanded', String(!options.hidden));
  });
  styleSelect.addEventListener('change', () => setAppearance(styleSelect.value, colorInput.value));
  colorInput.addEventListener('input', () => setAppearance(styleSelect.value, colorInput.value));
  const stick = { x: 0, y: 0, active: false };
  window.CampusMobileStick = stick;
  let movePointer = null;
  const keyEvent = (type, key) => document.dispatchEvent(new KeyboardEvent(type, {
    key, bubbles: true, cancelable: true
  }));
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
  function releaseStick() {
    movePointer = null;
    stick.x = 0; stick.y = 0; stick.active = false;
    thumb.style.transform = 'translate(0,0)';
    move.classList.remove('active');
  }
  move.addEventListener('pointerdown', event => {
    if (movePointer !== null) return;
    event.preventDefault();
    movePointer = event.pointerId;
    move.setPointerCapture(event.pointerId);
    setStick(event);
  });
  move.addEventListener('pointermove', event => {
    if (event.pointerId !== movePointer) return;
    event.preventDefault();
    setStick(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    move.addEventListener(type, event => { if (event.pointerId === movePointer) releaseStick(); });
  }
  window.addEventListener('blur', releaseStick);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseStick(); });

  const visible = id => {
    const el = document.getElementById(id);
    return el && !el.hidden;
  };
  function syncAction() {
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
  function closePlayPanel() {
    playPanel.hidden = true;
    playToggle.setAttribute('aria-expanded', 'false');
  }
  function openGame(kind) {
    closePlayPanel();
    if (typeof CENTER === 'undefined') return;
    if (kind === 'agent') {
      if (typeof ctrOpenPlatform === 'function' && typeof ROOMS !== 'undefined' && ROOMS.center) {
        ctrOpenPlatform(ROOMS.center);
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
  window.CampusMobile = Object.freeze({ openGame });
  action.addEventListener('click', () => {
    const key = action.dataset.key;
    if (key === 'ddz' || key === 'duo1') openGame(key);
    else if (key) keyEvent('keydown', key);
  });
  exit.addEventListener('click', () => { if (typeof roomLeave === 'function') roomLeave(); });
  cat.addEventListener('click', () => keyEvent('keydown', 'g'));
  playToggle.addEventListener('click', () => {
    playPanel.hidden = !playPanel.hidden;
    playToggle.setAttribute('aria-expanded', String(!playPanel.hidden));
  });
  for (const button of document.querySelectorAll('#mobilePlayPanel [data-mobile-game]')) {
    button.addEventListener('click', () => openGame(button.dataset.mobileGame));
  }
  platformBack.addEventListener('click', () => {
    if (typeof ctrClosePlatform === 'function') ctrClosePlatform();
  });
  syncAction();
  setInterval(syncAction, 200);
})();
