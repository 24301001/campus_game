/* 掼蛋联机客户端：房间服务只分座位/转发，规则在房主。 */
export const WS_URL = (() => {
  const q = new URLSearchParams(location.search);
  if (q.get('ws')) return q.get('ws');
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost' || location.port === '3000' || location.port === '3002') {
    return `ws://${location.hostname}:8134`;
  }
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/guandan/ws/';
})();

export function connect({ room, name, create, onOpen, onMsg, onClose }) {
  let ws;
  try { ws = new WebSocket(WS_URL); } catch (e) { onClose?.('WebSocket 被拦截'); return null; }
  const q = [];
  const send = (o) => (ws.readyState === 1 ? ws.send(JSON.stringify(o)) : q.push(o));
  ws.onopen = () => {
    ws.send(JSON.stringify({ t: 'hi', room, name, create: !!create }));
    while (q.length) ws.send(JSON.stringify(q.shift()));
    onOpen?.();
  };
  ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } onMsg?.(m); };
  ws.onclose = () => onClose?.();
  ws.onerror = () => onClose?.('连接失败');
  return { send, close: () => ws.close(), get open() { return ws.readyState === 1; } };
}

export function listRooms(onRooms, onClose) {
  const ws = new WebSocket(WS_URL);
  ws.onopen = () => { try { ws.send(JSON.stringify({ t: 'list' })); } catch (e) {} };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'rooms') onRooms?.(m.rooms || []);
  };
  ws.onclose = () => onClose?.();
  ws.onerror = () => {};
  return {
    refresh: () => { try { ws.send(JSON.stringify({ t: 'list' })); } catch (e) {} },
    close: () => ws.close(),
    get open() { return ws.readyState === 1; },
  };
}
