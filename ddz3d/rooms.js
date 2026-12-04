/* 开房页的房间列表 —— 故意做成普通脚本，比 main.js（要拉 three + 整间教室）
   先跑起来：进页面 ~0.2 秒就能看到三张桌坐着谁，不用等 3D 素材下完。
   3D 模块加载好以后，列表仍然归这里管，main.js 不再自己开第二条连接。 */
(function () {
  'use strict';

  var TABLES = [
    { code: '301', label: '左前桌' },
    { code: '302', label: '中间桌' },
    { code: '303', label: '右前桌' },
  ];

  function wsUrl() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { q = { get: function () { return null; } }; }
    var forced = q.get('ws');
    if (forced) return forced;
    var h = location.hostname;
    if (h === '127.0.0.1' || h === 'localhost' || location.port === '3000' || location.port === '3002') {
      return 'ws://' + h + ':8131';
    }
    return (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/ddz/ws/';
  }

  var latest = [];
  var sock = null;
  var retry = 0;
  var retryTimer = 0;
  var sig = '';
  var rows = new Map();   // code -> {btn, name, info}

  function hint(text) {
    var el = document.getElementById('netHint');
    if (el) el.textContent = text;
  }

  /* ── 桌子行：建一次，之后只改文字 ───────────────────────────── */
  function buildRows() {
    var box = document.getElementById('roomList');
    if (!box || rows.size) return;
    box.textContent = '';
    TABLES.forEach(function (t) {
      var b = document.createElement('button');
      b.className = 'room-row';
      b.type = 'button';
      var n = document.createElement('b');
      n.textContent = t.label + ' · ' + t.code;
      var s = document.createElement('span');
      s.textContent = '空闲';
      b.appendChild(n);
      b.appendChild(s);
      b.onclick = function () {
        var inp = document.getElementById('inpRoom');
        if (inp) inp.value = t.code;
        var go = document.getElementById('btnNet');
        if (go) go.click();
      };
      box.appendChild(b);
      rows.set(t.code, { btn: b, info: s });
    });
  }

  function render(list) {
    buildRows();
    var by = new Map();
    (list || []).forEach(function (r) { by.set(String(r.room), r); });
    var next = JSON.stringify(TABLES.map(function (t) {
      var r = by.get(t.code);
      return r ? [r.room, r.count, r.max, r.started, r.names || []] : null;
    }));
    if (next === sig) return;      // 没变就别动 DOM，鼠标悬停不会每 4 秒闪一下
    sig = next;
    TABLES.forEach(function (t) {
      var row = rows.get(t.code);
      if (!row) return;
      var r = by.get(t.code);
      var text;
      if (!r) text = '空闲';
      else {
        var names = (r.names || []).filter(Boolean);
        text = r.count + '/' + (r.max || 3) + ' 人' +
          (r.started ? ' · 进行中' : '') +
          (names.length ? ' · ' + names.join('、') : ' · 等待入座');
      }
      row.info.textContent = text;
    });
    var tick = document.getElementById('roomTick');
    if (tick) tick.textContent = '';
  }

  function connect() {
    if (sock && (sock.readyState === 0 || sock.readyState === 1)) return;
    if (sock) { try { sock.close(); } catch (e) {} sock = null; }
    var ws;
    try { ws = new WebSocket(wsUrl()); } catch (e) { return scheduleRetry(); }
    sock = ws;
    ws.onopen = function () {
      retry = 0;
      try { ws.send(JSON.stringify({ t: 'list' })); } catch (e) {}
    };
    ws.onmessage = function (ev) {
      var m;
      try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m && m.t === 'rooms') {
        latest = m.rooms || [];
        render(latest);
      }
    };
    ws.onclose = function () {
      if (sock !== ws) return;
      sock = null;
      scheduleRetry();
    };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  }

  function scheduleRetry() {
    clearTimeout(retryTimer);
    retry = Math.min(retry + 1, 6);
    retryTimer = setTimeout(connect, 800 * retry);
  }

  function refresh() {
    if (!sock || sock.readyState !== 1) { connect(); return; }
    try { sock.send(JSON.stringify({ t: 'list' })); } catch (e) {}
  }

  /* ── 3D 还没加载好时，按钮先接住，别让人以为点了没反应 ─────────
     ⚠ 必须留后路：三维模块要是自己出错、ready 一直不来，最多挡 15 秒；
     页面只要报过错也立刻放行。宁可按钮点了报错，也不能让人一直点不动。 */
  var pending = null;
  var guardUntil = Date.now() + 15000;
  document.addEventListener('click', function (e) {
    if (window.__ddz3dReady || Date.now() > guardUntil) return;
    var el = e.target && e.target.closest && e.target.closest('#btnNet,#btnNew,#btnLocal,#btnUno,.room-row');
    if (!el) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    pending = el;
    hint('教室正在加载（第一次要下 3D 素材，之后走缓存）…');
  }, true);
  window.addEventListener('error', function () {
    guardUntil = 0;
    pending = null;
    hint('教室加载出错，可以直接点重试；还不行就刷新一下');
  });

  window.DDZRooms = {
    get latest() { return latest; },
    refresh: refresh,
    show: function () { refresh(); },
    ready: function () {
      window.__ddz3dReady = true;
      if (!pending) return;
      var el = pending;
      pending = null;
      try { el.click(); } catch (e) {}
    },
  };

  /* ⚠ 别挂 DOMContentLoaded：这个事件要等三维模块（含 top-level await）跑完才发，
     列表会跟着一起等六七秒。defer 脚本执行时 DOM 已经解析完，直接连。 */
  if (document.getElementById('roomList')) connect();
  else document.addEventListener('DOMContentLoaded', connect);
  /* 页面放后台时断掉，回来再接 —— 省电，也避免僵尸连接 */
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { clearTimeout(retryTimer); }
    else if (!sock) connect();
  });
})();
