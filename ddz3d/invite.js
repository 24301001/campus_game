/* Shared, dependency-free invitation control for campus games. */
(() => {
  'use strict';
  const path = location.pathname;
  const games = [
    [/^\/ddz3d\/uno3d\//, 'UNO 3D', '/ddz3d/uno3d/'],
    [/^\/ddz3d\//, '斗地主 3D', '/ddz3d/'],
    [/^\/guandan\//, '掼蛋', '/guandan/'],
    [/^\/uno3d\//, 'UNO 3D', '/uno3d/'],
    [/^\/ddz\//, '斗地主', '/ddz/'],
    [/^\/basketball\//, '篮球 1v1', '/basketball/'],
    [/^\/track\//, '操场竞赛', '/track/'],
    [/^\/badminton\//, '羽毛球', '/badminton/'],
    [/^\/game\/duo1\//, '躲猫猫', '/game/duo1/'],
    [/^\/duo1\//, '躲猫猫', '/duo1/'],
    [/^\/像素校园_全校地图\.html/, '像素校园', '/像素校园_全校地图.html'],
    [/^\/$/, '像素校园', '/像素校园_全校地图.html']
  ];
  const game = games.find(([re]) => re.test(path));
  if (!game) return;
  const [, title, target] = game;
  const $ = id => document.getElementById(id);
  const clean = value => String(value || '').trim();
  const valid = value => /^[A-Za-z0-9_-]{2,20}$/.test(value);
  const params = new URLSearchParams(location.search);
  const isWechat = /MicroMessenger/i.test(navigator.userAgent);

  function room() {
    if (path.startsWith('/badminton/')) {
      if (params.get('lobby')) return clean(params.get('lobby'));
      const text = clean($('roomTitle')?.textContent);
      const match = text.match(/（([^）]+)）/);
      return match ? match[1] : '';
    }
    if (path.startsWith('/game/duo1/')) {
      const match = clean($('roomTitle')?.textContent).match(/（([^）]+)）/);
      return match ? match[1] : '';
    }
    if (path.startsWith('/duo1/')) return clean(params.get('room'));
    if (path.startsWith('/track/')) {
      const match = clean($('roomCode')?.textContent).match(/[A-Za-z0-9_-]{3,20}/);
      return match ? match[0] : '';
    }
    if (path.startsWith('/uno3d/') || path.startsWith('/ddz3d/uno3d/')) {
      const match = clean($('netHint')?.textContent).match(/UNO30[1-3]/i);
      return match ? match[0].toUpperCase() : clean(params.get('room'));
    }
    const active = clean($('lobbyRoom')?.textContent);
    if (valid(active) && active !== '---') return active;
    const hint = clean($('netHint')?.textContent).match(/房间\s*([A-Za-z0-9_-]{2,20})/);
    if (hint) return hint[1];
    return clean($('inpRoom')?.value || params.get('room'));
  }

  const visible = el => !!el && !el.hidden && getComputedStyle(el).display !== 'none';
  function matchInProgress() {
    if (/^\/(?:ddz3d|uno3d|guandan)\//.test(path)) {
      const flag = path.includes('/uno3d/') ? 'uno-playing'
        : path.startsWith('/guandan/') ? 'guandan-playing' : 'ddz-playing';
      return document.documentElement.classList.contains(flag);
    }
    if (path.startsWith('/ddz/')) return !!$('menu') && !visible($('menu')) && !visible($('lobby')) && !visible($('rooms'));
    if (path.startsWith('/basketball/')) return ['play', 'over'].includes(window.__bball?.S?.mode);
    if (path.startsWith('/badminton/')) {
      const mode = window.__badminton?.info()?.mode;
      return !!mode && mode !== 'wait';
    }
    return false;
  }

  function link() {
    const inTemple = !!window.MPFbwg?.open;
    const u = new URL(inTemple ? '/像素校园_全校地图.html' : target, location.origin);
    if (inTemple) u.searchParams.set('game', 'fbwg');
    let code = room();
    if (path.startsWith('/duo1/') && params.get('preview') === '1') code = '';
    if (valid(code)) u.searchParams.set(path.startsWith('/game/duo1/') ? 'invite' : 'room', code);
    if (path.startsWith('/track/')) u.searchParams.set('online', '1');
    return { url: u.href, hasRoom: valid(code) };
  }

  const style = document.createElement('style');
  style.textContent = `
    #campusInviteToggle[hidden]{display:none!important}
    #campusInviteToggle.campus-invite-inline{position:static;box-shadow:none}
    #campusInviteToggle{position:fixed;top:calc(60px + env(safe-area-inset-top));right:8px;z-index:1000;
      min-height:44px;padding:8px 14px;border:1px solid #dcbf6b;border-radius:9px;background:#172436;
      color:#ffe4a0;font:700 14px/1.2 system-ui,"Microsoft YaHei",sans-serif;box-shadow:0 3px 14px #0006;cursor:pointer}
    #campusInviteToggle:hover,#campusInviteToggle:focus-visible{background:#24364d;outline:2px solid #ffe4a0;outline-offset:2px}
    #campusInviteOverlay[hidden]{display:none!important}
    #campusInviteOverlay{position:fixed;inset:0;z-index:1001;display:flex;align-items:center;justify-content:center;
      padding:16px;background:#07101bd9;font:14px/1.5 system-ui,"Microsoft YaHei",sans-serif;color:#f5f1e8}
    #campusInvitePanel{width:min(420px,100%);max-height:calc(100dvh - 32px);overflow:auto;padding:22px;
      border:1px solid #657487;border-radius:14px;background:#172436;box-shadow:0 20px 70px #0009}
    #campusInvitePanel h2{margin:0 0 8px;font-size:20px;line-height:1.3;color:#ffe4a0}
    #campusInvitePanel p{margin:8px 0 16px;color:#d6e0ea}
    #campusInvitePanel input{width:100%;min-height:46px;padding:10px;border:1px solid #73869d;border-radius:8px;
      background:#0d1827;color:white;font:14px system-ui;box-sizing:border-box}
    #campusInviteActions{display:flex;gap:10px;margin-top:16px;flex-wrap:wrap}
    #campusInvitePanel button{flex:1;min-height:46px;padding:10px;border:1px solid #a5b5c8;border-radius:8px;
      background:#283b54;color:white;font:700 14px system-ui;cursor:pointer}
    #campusInvitePanel button.primary{border-color:#ffe4a0;background:#ffe4a0;color:#172436}
    #campusInvitePanel button:focus-visible{outline:2px solid white;outline-offset:2px}
    #campusInviteStatus{min-height:20px;margin-top:12px!important;font-size:12px}
    @media(max-width:600px){#campusInviteOverlay{align-items:flex-end;padding:0}
      #campusInvitePanel{width:100%;max-height:85dvh;border-radius:18px 18px 0 0;padding:20px 18px calc(20px + env(safe-area-inset-bottom))}}
  `;
  document.head.appendChild(style);
  const toggle = document.createElement('button');
  toggle.id = 'campusInviteToggle'; toggle.type = 'button'; toggle.textContent = '邀请好友';
  const overlay = document.createElement('div');
  overlay.id = 'campusInviteOverlay'; overlay.hidden = true;
  overlay.innerHTML = `<div id="campusInvitePanel" role="dialog" aria-modal="true" aria-labelledby="campusInviteTitle">
    <h2 id="campusInviteTitle">邀请好友一起玩</h2><p id="campusInviteHelp"></p>
    <label for="campusInviteUrl">邀请链接</label><input id="campusInviteUrl" readonly>
    <div id="campusInviteActions"><button type="button" class="primary" id="campusInviteCopy">复制链接</button>
    <button type="button" id="campusInviteShare">系统分享</button><button type="button" id="campusInviteClose">关闭</button></div>
    <p id="campusInviteStatus" role="status" aria-live="polite"></p></div>`;
  document.body.append(toggle, overlay);
  if (path.startsWith('/badminton/')) {
    const toolbar = document.querySelector('#topbar .brand');
    if (toolbar) { toggle.classList.add('campus-invite-inline'); toolbar.append(toggle); }
  }
  const close = (restoreFocus = true) => { overlay.hidden = true; if (restoreFocus && !toggle.hidden) toggle.focus(); };
  function syncInvitation() {
    const active = matchInProgress();
    if (toggle.hidden !== active) toggle.hidden = active;
    if (active && !overlay.hidden) close(false);
    return active;
  }
  new MutationObserver(syncInvitation).observe(document.documentElement, {subtree:true, childList:true, attributes:true, attributeFilter:['class','hidden']});
  setInterval(syncInvitation, 150);
  syncInvitation();
  toggle.onclick = () => {
    if (syncInvitation()) return;
    const invite = link();
    $('campusInviteUrl').value = invite.url;
    const currentTitle = window.MPFbwg?.open ? '森林冰火人' : title;
    $('campusInviteHelp').textContent = invite.hasRoom
      ? `已带上${currentTitle}的房间信息，好友打开链接即可进入对应游戏。`
      : `把${currentTitle}入口发给好友；进入房间后再次邀请可带上房间号。`;
    $('campusInviteStatus').textContent = isWechat ? '微信内请复制上方邀请链接，再粘贴发送给好友。' : '';
    $('campusInviteShare').hidden = typeof navigator.share !== 'function' || isWechat;
    overlay.hidden = false; $('campusInviteCopy').focus();
  };
  $('campusInviteClose').onclick = () => close();
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
  document.addEventListener('keydown', e => {
    if (overlay.hidden) return;
    e.stopImmediatePropagation();
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key === 'Tab') {
      const focusable = [...overlay.querySelectorAll('input,button')].filter(el => !el.hidden && !el.disabled);
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, true);
  document.addEventListener('keyup', e => { if (!overlay.hidden) e.stopImmediatePropagation(); }, true);
  $('campusInviteCopy').onclick = async () => {
    if (syncInvitation()) return;
    const value = $('campusInviteUrl').value;
    try { await navigator.clipboard.writeText(value); $('campusInviteStatus').textContent = '链接已复制，发给好友即可。'; }
    catch { const field = $('campusInviteUrl'); field.focus(); field.select(); $('campusInviteStatus').textContent = '自动复制失败，请长按或选中上方链接后手动复制。'; }
  };
  $('campusInviteShare').onclick = async () => {
    if (syncInvitation()) return;
    try { await navigator.share({title:`像素校园 · ${title}`,text:`来和我一起玩${title}`,url:$('campusInviteUrl').value}); }
    catch (e) { if (e.name !== 'AbortError') $('campusInviteStatus').textContent = '系统分享未完成，可复制链接发送。'; }
  };
  const invited = clean(params.get('room'));
  if (valid(invited) && $('inpRoom')) {
    $('inpRoom').value = invited;
    $('inpRoom').dispatchEvent(new Event('input', {bubbles:true}));
  }
})();
