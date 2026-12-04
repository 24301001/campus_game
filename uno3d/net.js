/* 教室 UNO 的联机客户端。和 2D 版共用一条服务（nginx /uno/ws/ → 8132）。
   协议在 uno/server.js 基础上加了课堂需要的三样：
     · sit    —— 坐进固定课桌（UNO301/302/303），没有就顺手建一间；
     · stage  —— 整间教室三张桌的座位表（谁坐哪、椅子转到哪）；
     · look   —— 转头角度，同教室的人互相看得见。
   规则仍然全在服务器，客户端只收自己那份手牌。 */
export function unoUrl() {
  const override = new URLSearchParams(location.search).get('ws');
  if (override) return override;
  if (location.hostname === '127.0.0.1' || location.hostname === 'localhost' || location.port === '3000') {
    return `ws://${location.hostname}:8132`;
  }
  return (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/uno/ws/';
}

export function connectUno({ token, code, stage, onReady, onRoom, onState, onStage, onLook, onErr, onClose }) {
  let ws;
  try { ws = new WebSocket(unoUrl()); } catch (e) { onErr?.('连接失败：' + (e.message || '')); return null; }
  let ready = false;
  const queue = [];

  const flush = () => {
    while (queue.length && ws.readyState === 1) ws.send(JSON.stringify(queue.shift()));
  };

  ws.onopen = () => {
    ws.send(JSON.stringify({ t: 'auth', token }));
  };
  ws.onmessage = (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    if (m.t === 'ready') {
      /* 登录确认：先订阅整间教室座位表，再坐进自己的桌 */
      ready = true;
      ws.send(JSON.stringify({ t: 'watch', stage }));
      if (code) ws.send(JSON.stringify({ t: 'sit', code, stage }));
      onReady?.(m.user);
      flush();
      return;
    }
    switch (m.t) {
      case 'room': onRoom?.(m); break;
      case 'state': onState?.(m); break;
      case 'stage': onStage?.(m); break;
      case 'look': onLook?.(m); break;
      case 'err': onErr?.(m.message || '操作失败'); break;
      default: break;
    }
  };
  ws.onclose = () => { ready = false; onClose?.(); };
  ws.onerror = () => {};

  const send = (obj) => {
    if (ws.readyState === 1 && ready) ws.send(JSON.stringify(obj));
    else if (ws.readyState === 1 || !ready) queue.push(obj);
  };

  return {
    send,
    sit: (c) => send({ t: 'sit', code: c, stage }),
    watch: (st) => send({ t: 'watch', stage: st || stage }),
    act: (a) => send({ t: 'act', k: a.k, cardId: a.cardId, color: a.color }),
    start: () => send({ t: 'start' }),
    again: () => send({ t: 'again' }),
    look: (yaw) => send({ t: 'look', yaw }),
    leave: () => { send({ t: 'leave' }); },
    close: () => { try { ws.close(); } catch (e) {} },
    get open() { return ws.readyState === 1; },
  };
}
