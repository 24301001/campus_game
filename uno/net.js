/* UNO lobby and private-state WebSocket client. The server owns the deck and rules. */
(function () {
  'use strict';
  if (window.MPUnoNet) return;
  let board = null, start = null, socket = null, user = null, room = null;
  let rooms = [], wantOnline = false, connected = false, notice = '', retry = 0, retryTimer = 0;
  const remembered = () => { try { return sessionStorage.getItem('unoRoom') || ''; } catch (_) { return ''; } };
  const remember = code => { try { if (code) sessionStorage.setItem('unoRoom', code); else sessionStorage.removeItem('unoRoom'); } catch (_) {} };
  function el(tag, cls, value) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value != null) node.textContent = value;
    return node;
  }
  function button(label, onClick, primary) {
    const node = el('button', 'ub-btn' + (primary ? ' ub-btn-play' : ''), label);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }
  function send(message) {
    if (!socket || socket.readyState !== WebSocket.OPEN || !connected) {
      notice = '连接还没恢复，请稍等';
      render();
      return false;
    }
    socket.send(JSON.stringify(message));
    return true;
  }
  function url() {
    const override = new URLSearchParams(location.search).get('unoWs');
    if (override && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return override;
    return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/uno/ws/';
  }
  function connect() {
    clearTimeout(retryTimer);
    if (socket && socket.readyState <= WebSocket.OPEN) return;
    let token = '';
    try { token = localStorage.getItem('mpToken') || ''; } catch (_) {}
    if (!token) { notice = '先在校园大厅登录，再来联机开房'; render(); return; }
    notice = '正在连接 Uno 房间服务…';
    render();
    const ws = new WebSocket(url());
    socket = ws;
    ws.onopen = () => ws.send(JSON.stringify({ t: 'auth', token }));
    ws.onmessage = event => {
      let message;
      try { message = JSON.parse(event.data); } catch (_) { return; }
      if (message.t === 'ready') {
        connected = true; retry = 0; user = message.user; notice = '';
        render();
      } else if (message.t === 'rooms') {
        rooms = Array.isArray(message.rooms) ? message.rooms : [];
        if (!room) render();
      } else if (message.t === 'room') {
        room = message;
        remember(room.code);
        if (!room.started) render();
      } else if (message.t === 'state') {
        if (!room || room.code !== message.code) return;
        const names = message.seats.map(seat => seat.name);
        board.adopt(message.state, message.you, room.host === user.id ? 'host' : 'guest', names, message.seats);
      } else if (message.t === 'err') {
        notice = message.message || '操作失败';
        if (room?.started && board.state()) board.toast(notice);
        else render();
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null; connected = false; user = null;
      if (!wantOnline) return;
      notice = '连接中断，正在重连…';
      if (board) board.showLobby();
      render();
      retryTimer = setTimeout(connect, Math.min(8000, 1000 * Math.pow(2, retry++)));
    };
    ws.onerror = () => {};
  }
  function render() {
    if (!start || !wantOnline) return;
    board.showLobby();
    start.textContent = '';
    start.classList.add('ub-online');
    start.appendChild(el('h3', null, 'UNO 联机房间'));
    if (notice) start.appendChild(el('p', 'ub-net-notice', notice));
    if (!connected) {
      if (!localStorage.getItem('mpToken')) {
        start.appendChild(button('返回校园登录', () => {
          window.MPUno?.closePanel();
          if (window.MP?.requireLogin) window.MP.requireLogin();
        }, true));
      } else start.appendChild(button('重新连接', connect, true));
      start.appendChild(button('返回单机入口', () => { wantOnline = false; board.clear(); }));
      return;
    }
    if (room) {
      const host = room.seats.find(seat => seat && seat.seat === 0);
      start.appendChild(el('p', 'ub-room-code', '房间码 ' + room.code));
      start.appendChild(el('p', 'ub-note', room.started ? '正在恢复牌局…' : '把房间码发给朋友；至少两位在线玩家即可开局，空位由电脑补齐。'));
      const seats = el('div', 'ub-room-seats');
      room.seats.forEach((seat, index) => {
        seats.appendChild(el('div', 'ub-room-seat', (index + 1) + ' · ' + (seat ? seat.name + (seat.online ? '' : '（离线）') : '等待加入')));
      });
      start.appendChild(seats);
      const actions = el('div', 'ub-net-actions');
      if (!room.started && user?.id === room.host) {
        const players = room.seats.filter(seat => seat && !seat.bot && seat.online).length;
        const launch = button('开始联机对局', () => send({ t: 'start' }), true);
        launch.disabled = players < 2;
        actions.appendChild(launch);
      }
      actions.appendChild(button('退出房间', () => {
        if (send({ t: 'leave' })) { room = null; remember(''); board.clear(); render(); }
      }));
      start.appendChild(actions);
      return;
    }
    start.appendChild(el('p', 'ub-note', '与朋友一起打 UNO。开房后分享 6 位房间码，或加入已有房间。'));
    const controls = el('div', 'ub-net-actions');
    controls.appendChild(button('创建房间', () => send({ t: 'create' }), true));
    const input = el('input', 'ub-code-input');
    input.type = 'text'; input.maxLength = 6; input.placeholder = '输入房间码';
    input.autocapitalize = 'characters'; input.autocomplete = 'off'; input.spellcheck = false;
    controls.appendChild(input);
    controls.appendChild(button('加入房间', () => send({ t: 'join', code: input.value.trim().toUpperCase() })));
    start.appendChild(controls);
    const listing = el('div', 'ub-room-list');
    if (!rooms.length) listing.appendChild(el('p', 'ub-note', '暂无等待中的房间，可以先创建一个。'));
    rooms.forEach(item => {
      const row = el('div', 'ub-room-row');
      row.appendChild(el('span', null, item.host + ' · ' + item.count + '/4 人 · ' + item.code));
      row.appendChild(button('加入', () => send({ t: 'join', code: item.code })));
      listing.appendChild(row);
    });
    start.appendChild(listing);
    const footer = el('div', 'ub-net-actions');
    footer.appendChild(button('刷新房间', () => send({ t: 'list' })));
    footer.appendChild(button('返回单机入口', () => { wantOnline = false; board.clear(); }));
    start.appendChild(footer);
  }
  window.MPUnoNet = {
    bind(value, overlay) { board = value; start = overlay; },
    openLobby() { wantOnline = true; room = null; render(); connect(); },
    onPanelOpen() { if (remembered() || wantOnline) { wantOnline = true; render(); connect(); } },
    onPanelClose() {
      clearTimeout(retryTimer);
      wantOnline = false;
      if (socket) { const old = socket; socket = null; old.close(); }
      connected = false;
    },
    sendAct(action) { send({ t: 'act', k: action.k, cardId: action.cardId, color: action.color }); },
    again() { send({ t: 'again' }); },
    status() { return { connected, room: room?.code || '', user: user?.id || null }; }
  };
})();
