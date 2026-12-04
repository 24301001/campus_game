/* 联机客户端。协议跟网页版斗地主是同一条中继（服务器 /ddz/ws/ → 8131），
   所以两边能进同一个房间、互相看见。

   客户端 → 服务器：{t:'hi', room, name, stage, look} / {t:'g', views}（房主发的三份视图）
                    / {t:'act', s} / {t:'seats', seats}（房主上报，含机器人）
   服务器 → 客户端：{t:'welcome', slot, room, peers} / {t:'peer', peers}
                    / {t:'g', from, views} / {t:'act', from|to, s} / {t:'stage', rooms}
   stage 是 3D 教室的「整间教室」编号：同一 stage 的三个房间互相看得见。
   网页版斗地主不带 stage，行为不变。 */
export function connect({ url, room, name, stage, look, onOpen, onMsg, onClose }) {
  let ws;
  try {
    ws = new WebSocket(url);
  } catch (e) {
    onClose?.('WebSocket 被浏览器拦截：' + ((e && e.message) || url));
    return null;
  }
  const q = [];
  const send = (o) => (ws.readyState === 1 ? ws.send(JSON.stringify(o)) : q.push(o));
  ws.onopen = () => {
    send({ t: 'hi', room, name, stage, look: look || null });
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

/* ── 房间列表 ────────────────────────────────────────────────────
   单独一条连接，只发 {t:'list'} 收 {t:'rooms'}，**不占座位**。
   服务器那边房主一开局、或人满了，这个房间就不再出现在列表里。 */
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
  return {
    refresh: () => { try { ws.send(JSON.stringify({ t: 'list' })); } catch (e) {} },
    close: () => ws.close(),
    get open() { return ws.readyState === 1; },
  };
}

/* 线上：和网页版同源，走 nginx 的 /ddz/ws/ 转发；
   本地调试：?ws=ws://127.0.0.1:8131 直接指过去。 */
export const WS_URL = (() => {
  const q = new URLSearchParams(location.search);
  if (q.get('ws')) return q.get('ws');
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost' ||
      location.port === '3000' || location.port === '3002') {
    return `ws://${location.hostname}:8131`;
  }
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${location.host}/ddz/ws/`;
})();
