/* Shared, dependency-free invitation control for campus games. */
(() => {
  'use strict';
  // 剧情模式及其同源场景不创建邀请控件，也不绑定邀请事件。
  function isStoryContext() {
    let current = window;
    while (current) {
      try {
        const url = new URL(current.location.href);
        const story = url.searchParams.get('story');
        if (story && story !== '0' && story !== 'false') return true;
        if (url.pathname.startsWith('/duo1/') && url.searchParams.get('dark') === '1') return true;
        if (current === current.parent) break;
        current = current.parent;
      } catch (_) { break; }
    }
    return false;
  }
  if (isStoryContext()) return;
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
  const isCampusMap = path === "/" || path.startsWith("/像素校园_全校地图.html");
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
    #campusInviteToggle.campus-invite-under-weather{left:14px;right:auto;top:calc(440px + env(safe-area-inset-top))}
    @media(max-width:700px){#campusInviteToggle.campus-invite-under-weather{left:8px;top:calc(404px + env(safe-area-inset-top))}}
    @media(max-width:650px){#campusInviteToggle.campus-invite-under-weather{top:calc(376px + env(safe-area-inset-top))}}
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
    #campusInviteApps{display:flex;gap:8px;margin-top:12px;flex-wrap:wrap}
    #campusInviteApps button{flex:1;min-height:44px;border-radius:9px;border:1px solid #657487;
      background:#283b54;color:#fff;font:700 13px system-ui;cursor:pointer}
    #campusInviteApps button[data-app="wechat"]{background:#07c160;border-color:#07c160}
    #campusInviteApps button[data-app="qq"]{background:#12b7f5;border-color:#12b7f5}
    #campusInviteApps button[data-app="douyin"]{background:#161823;border-color:#3a3a44}
    #campusInviteApps button svg{width:18px;height:18px;flex:0 0 auto}
    #campusInviteApps button span{white-space:nowrap}
    #campusInviteQr{margin-top:14px;display:flex;flex-direction:column;align-items:center;gap:6px}
    #campusInviteQr svg{background:#fff;padding:8px;border-radius:10px;width:168px;height:168px}
    #campusInviteQr small{color:#9fb0c3;font-size:11px}
    @media(max-width:600px){#campusInviteOverlay{align-items:flex-end;padding:0}
      #campusInvitePanel{width:100%;max-height:85dvh;border-radius:18px 18px 0 0;padding:20px 18px calc(20px + env(safe-area-inset-bottom))}}
  `;
  document.head.appendChild(style);
  const toggle = document.createElement('button');
  toggle.id = 'campusInviteToggle'; toggle.type = 'button'; toggle.textContent = '邀请好友';
  if (isCampusMap) toggle.classList.add('campus-invite-under-weather');
  const overlay = document.createElement('div');
  overlay.id = 'campusInviteOverlay'; overlay.hidden = true;
  overlay.innerHTML = `<div id="campusInvitePanel" role="dialog" aria-modal="true" aria-labelledby="campusInviteTitle">
    <h2 id="campusInviteTitle">邀请好友一起玩</h2><p id="campusInviteHelp"></p>
    <label for="campusInviteUrl">邀请链接</label><input id="campusInviteUrl" readonly>
    <div id="campusInviteActions"><button type="button" class="primary" id="campusInviteCopy">复制链接</button>
    <button type="button" id="campusInviteShare">系统分享</button><button type="button" id="campusInviteClose">关闭</button></div>
    <div id="campusInviteApps" hidden>
      <button type="button" data-app="wechat" aria-label="微信"><svg width="18" height="18" aria-hidden="true" fill="#FFFFFF" role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M8.691 2.188C3.891 2.188 0 5.476 0 9.53c0 2.212 1.17 4.203 3.002 5.55a.59.59 0 0 1 .213.665l-.39 1.48c-.019.07-.048.141-.048.213 0 .163.13.295.29.295a.326.326 0 0 0 .167-.054l1.903-1.114a.864.864 0 0 1 .717-.098 10.16 10.16 0 0 0 2.837.403c.276 0 .543-.027.811-.05-.857-2.578.157-4.972 1.932-6.446 1.703-1.415 3.882-1.98 5.853-1.838-.576-3.583-4.196-6.348-8.596-6.348zM5.785 5.991c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178A1.17 1.17 0 0 1 4.623 7.17c0-.651.52-1.18 1.162-1.18zm5.813 0c.642 0 1.162.529 1.162 1.18a1.17 1.17 0 0 1-1.162 1.178 1.17 1.17 0 0 1-1.162-1.178c0-.651.52-1.18 1.162-1.18zm5.34 2.867c-1.797-.052-3.746.512-5.28 1.786-1.72 1.428-2.687 3.72-1.78 6.22.942 2.453 3.666 4.229 6.884 4.229.826 0 1.622-.12 2.361-.336a.722.722 0 0 1 .598.082l1.584.926a.272.272 0 0 0 .14.047c.134 0 .24-.111.24-.247 0-.06-.023-.12-.038-.177l-.327-1.233a.582.582 0 0 1-.023-.156.49.49 0 0 1 .201-.398C23.024 18.48 24 16.82 24 14.98c0-3.21-2.931-5.837-6.656-6.088V8.89c-.135-.01-.27-.027-.407-.03zm-2.53 3.274c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.97-.982zm4.844 0c.535 0 .969.44.969.982a.976.976 0 0 1-.969.983.976.976 0 0 1-.969-.983c0-.542.434-.982.969-.982z"/></svg><span>微信</span></button>
      <button type="button" data-app="qq" aria-label="QQ"><svg width="18" height="18" aria-hidden="true" fill="#FFFFFF" role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M21.395 15.035a40 40 0 0 0-.803-2.264l-1.079-2.695c.001-.032.014-.562.014-.836C19.526 4.632 17.351 0 12 0S4.474 4.632 4.474 9.241c0 .274.013.804.014.836l-1.08 2.695a39 39 0 0 0-.802 2.264c-1.021 3.283-.69 4.643-.438 4.673.54.065 2.103-2.472 2.103-2.472 0 1.469.756 3.387 2.394 4.771-.612.188-1.363.479-1.845.835-.434.32-.379.646-.301.778.343.578 5.883.369 7.482.189 1.6.18 7.14.389 7.483-.189.078-.132.132-.458-.301-.778-.483-.356-1.233-.646-1.846-.836 1.637-1.384 2.393-3.302 2.393-4.771 0 0 1.563 2.537 2.103 2.472.251-.03.581-1.39-.438-4.673"/></svg><span>QQ</span></button>
      <button type="button" data-app="douyin" aria-label="抖音"><svg width="18" height="18" aria-hidden="true" fill="#FFFFFF" role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg><span>抖音</span></button>
    </div>
    <div id="campusInviteQr" hidden></div>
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
    $('campusInviteApps').hidden = isWechat;
    renderQr(invite.url);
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
  async function copyInviteLink() {
    const value = $('campusInviteUrl').value;
    try { await navigator.clipboard.writeText(value); return true; }
    catch (_) {
      const field = $('campusInviteUrl'); field.focus(); field.select();
      try { return document.execCommand('copy'); } catch (_) { return false; }
    }
  }
  $('campusInviteCopy').onclick = async () => {
    if (syncInvitation()) return;
    const ok = await copyInviteLink();
    $('campusInviteStatus').textContent = ok
      ? '链接已复制，发给好友即可。'
      : '自动复制失败，请长按或选中上方链接后手动复制。';
  };
  $('campusInviteShare').onclick = async () => {
    if (syncInvitation()) return;
    try { await navigator.share({title:`像素校园 · ${title}`,text:`来和我一起玩${title}`,url:$('campusInviteUrl').value}); }
    catch (e) { if (e.name !== 'AbortError') $('campusInviteStatus').textContent = '系统分享未完成，可复制链接发送。'; }
  };
  const APPS = {
    wechat: { name: '微信', scheme: 'weixin://' },
    qq: { name: 'QQ', scheme: 'tencent://' },
    douyin: { name: '抖音', scheme: 'snssdk1128://' }
  };
  function openScheme(scheme) {
    const a = document.createElement('a');
    a.href = scheme; a.style.display = 'none';
    document.body.appendChild(a);
    try { a.click(); } catch (_) { }
    setTimeout(() => { try { a.remove(); } catch (_) { } }, 1000);
  }
  $('campusInviteApps').addEventListener('click', async e => {
    const btn = e.target.closest('button[data-app]');
    if (!btn || syncInvitation()) return;
    const app = APPS[btn.dataset.app];
    if (!app) return;
    const ok = await copyInviteLink();
    openScheme(app.scheme);
    $('campusInviteStatus').textContent = ok
      ? `链接已复制。若${app.name}没有自动打开，是浏览器限制或系统未安装/未注册该应用协议，请手动打开${app.name}粘贴发送。`
      : `自动复制失败，请选中链接手动复制后再打开${app.name}。`;
    setTimeout(() => {
      if (!overlay.hidden && document.visibilityState === 'visible') {
        $('campusInviteStatus').textContent =
          `没有检测到${app.name}被唤起（浏览器或系统协议限制），链接已复制，请手动打开${app.name}粘贴。`;
      }
    }, 1500);
  });

  let qrWaiters = null;
  function loadQrLib(cb) {
    if (window.qrcode) return cb(true);
    if (qrWaiters) { qrWaiters.push(cb); return; }
    qrWaiters = [cb];
    const sc = document.createElement('script');
    sc.src = '/ddz3d/qrcode.js';
    sc.onload = () => { const q = qrWaiters; qrWaiters = null; q.forEach(f => f(!!window.qrcode)); };
    sc.onerror = () => { const q = qrWaiters; qrWaiters = null; q.forEach(f => f(false)); };
    document.head.appendChild(sc);
  }
  function renderQr(url) {
    const box = $('campusInviteQr');
    if (!box) return;
    if (isWechat) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<small>二维码生成中…</small>';
    loadQrLib(ok => {
      if (!ok) { box.hidden = true; return; }
      try {
        const qr = window.qrcode(0, 'M');
        qr.addData(url); qr.make();
        box.innerHTML = qr.createSvgTag(4, 2) + '<small>手机扫码直接打开邀请链接</small>';
      } catch (_) { box.hidden = true; }
    });
  }

  const invited = clean(params.get('room'));
  if (valid(invited) && $('inpRoom')) {
    $('inpRoom').value = invited;
    $('inpRoom').dispatchEvent(new Event('input', {bubbles:true}));
  }
})();
