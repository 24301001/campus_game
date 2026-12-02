/* 掼蛋开房页：三张桌 301/302/303，4 人/桌。 */
(function () {
  'use strict';
  var TABLES = [{ code: '301' }, { code: '302' }, { code: '303' }];
  function wsUrl() {
    var q; try { q = new URLSearchParams(location.search); } catch (e) { q = { get: function () { return null; } }; }
    var forced = q.get('ws');
    if (forced) return forced;
    var h = location.hostname;
    if (h === '127.0.0.1' || h === 'localhost' || location.port === '3000' || location.port === '3002')
      return 'ws://' + h + ':8134';
    return (location.protocol === 'https:' ? 'wss:' : 'ws:') + '//' + location.host + '/guandan/ws/';
  }
  var sock = null, rows = new Map(), latest = [], retry = 0, timer = 0, sig = '';
  function hint(t) { var e = document.getElementById('netHint'); if (e) e.textContent = t; }
  function build() {
    var box = document.getElementById('roomList'); if (!box || rows.size) return;
    box.textContent = '';
    TABLES.forEach(function (t) {
      var b = document.createElement('button'); b.className = 'room-row'; b.type = 'button';
      var n = document.createElement('b'); n.textContent = '牌桌 · ' + t.code;
      var s = document.createElement('span'); s.textContent = '空闲';
      b.append(n, s);
      b.onclick = function () {
        var inp = document.getElementById('inpRoom'); if (inp) inp.value = t.code;
        var go = document.getElementById('btnNet'); if (go) go.click();
      };
      box.appendChild(b); rows.set(t.code, s);
    });
  }
  function render(list) {
    build(); var by = new Map();
    (list || []).forEach(function (r) { by.set(String(r.room), r); });
    var next = JSON.stringify(TABLES.map(function (t) {
      var r = by.get(t.code); return r ? [r.count, r.max, r.started, r.names || []] : null;
    }));
    if (next === sig) return; sig = next;
    TABLES.forEach(function (t) {
      var e = rows.get(t.code); if (!e) return;
      var r = by.get(t.code);
      if (!r) e.textContent = '空闲 · 可开房';
      else if (r.started) e.textContent = '游戏中 · ' + (r.count + '/' + (r.max || 4)) + ' 人';
      else if (r.count >= (r.max || 4)) e.textContent = '满员 · 等待开局';
      else e.textContent = r.count + '/' + (r.max || 4) + ' 人' + ((r.names || []).length ? ' · ' + r.names.join('、') : ' · 等待入座');
    });
  }
  function connect() {
    if (sock && (sock.readyState === 0 || sock.readyState === 1)) return;
    var ws; try { ws = new WebSocket(wsUrl()); } catch (e) { return retryLater(); }
    sock = ws;
    ws.onopen = function () { retry = 0; try { ws.send(JSON.stringify({ t: 'list' })); } catch (e) {} };
    ws.onmessage = function (ev) {
      var m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (m && m.t === 'rooms') { latest = m.rooms || []; render(latest); }
    };
    ws.onclose = function () { if (sock === ws) { sock = null; retryLater(); } };
    ws.onerror = function () { try { ws.close(); } catch (e) {} };
  }
  function retryLater() { clearTimeout(timer); retry = Math.min(retry + 1, 6); timer = setTimeout(connect, 800 * retry); }
  function refresh() { if (!sock || sock.readyState !== 1) connect(); else try { sock.send(JSON.stringify({ t: 'list' })); } catch (e) {} }
  window.GDNRooms = { latest: latest, refresh: refresh, show: refresh };
  if (document.getElementById('roomList')) connect();
  else document.addEventListener('DOMContentLoaded', connect);
})();
