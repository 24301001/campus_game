/* 篮球联机客户端：房主权威。队友只发输入（in），房主发快照（st）。 */
export function connect({ url, room, name, onOpen, onMsg, onClose }) {
  let ws;
  try {
    ws = new WebSocket(url);
  } catch (e) {
    onClose?.('WebSocket 被浏览器拦截：' + (e && e.message || url));
    return null;
  }
  const q = [];
  const send = (o) => (ws.readyState === 1 ? ws.send(JSON.stringify(o)) : q.push(o));
  ws.onopen = () => {
    send({ t: 'hi', room, name });
    while (q.length) ws.send(JSON.stringify(q.shift()));
    onOpen?.();
  };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    onMsg?.(m);
  };
  ws.onclose = () => onClose?.();
  ws.onerror = () => onClose?.('连接失败');
  return { send, close: () => ws.close(), get open() { return ws.readyState === 1; } };
}

export const WS_URL = (() => {
  const q = new URLSearchParams(location.search);
  if (q.get('ws')) return q.get('ws');
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost')
    return 'ws://127.0.0.1:8132';
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/basketball/ws/`;
})();

export function listRooms(onRooms, onClose) {
  const ws = new WebSocket(WS_URL);
  ws.onopen = () => { try { ws.send(JSON.stringify({ t: 'list' })); } catch (e) {} };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'rooms') onRooms?.(m.rooms || []);
    else if (m.t === 'err') onClose?.(m.msg);
  };
  ws.onclose = () => onClose?.();
  ws.onerror = () => onClose?.('列表连接失败');
  return { close: () => ws.close() };
}
