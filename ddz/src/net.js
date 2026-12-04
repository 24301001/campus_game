/* 联机客户端。协议很薄：
   客户端 → 服务器：{t:'hi', room, name} / {t:'g', to, s}（房主发的状态） / {t:'act', s}（玩家动作）
   服务器 → 客户端：{t:'welcome', slot, room, peers:[{slot,name}]} / {t:'peer', ...} / {t:'g', from, to, s} / {t:'act', from, s}
   房主权威：只有 slot==1 跑规则、发状态；其他人只发动作、只画自己的视图。 */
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
    return 'ws://127.0.0.1:8130';
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ddz/ws/`;
})();

/* 排行榜：单独一条 WS，首帧 {t:'lb'}，之后收推送的 {t:'leaderboard'}。 */
export function leaderboard(onRows, onClose) {
  const ws = new WebSocket(WS_URL);
  ws.onopen = () => { try { ws.send(JSON.stringify({ t: 'lb' })); } catch (e) {} };
  ws.onmessage = (ev) => {
    let m; try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'leaderboard') onRows?.(m.rows || []);
    else if (m.t === 'err') onClose?.(m.msg);
  };
  ws.onclose = () => onClose?.();
  ws.onerror = () => onClose?.('排行榜连接失败');
  return { close: () => ws.close() };
}

/* 房间列表：单独一条 WS，只发 {t:'list'} 并收 {t:'rooms'}；不占座位。 */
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
