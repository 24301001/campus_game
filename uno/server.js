/* UNO room service. Rules run only here; each client receives only its own cards. */
'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');
const R = require('./rules.js');

const host = process.env.UNO_HOST || '127.0.0.1';
const port = Number(process.env.UNO_PORT || process.argv[2] || 8132);
const authUrl = process.env.UNO_AUTH_URL || 'http://127.0.0.1:3000/api/mp/profile/me';
const rooms = new Map();
const clients = new Set();
const COLORS = new Set(R.COLORS);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_ROOMS = 100;
let timer = null;

function send(ws, payload) {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(payload));
}
function error(ws, message) { send(ws, { t: 'err', message }); }
function code() {
  for (let attempt = 0; attempt < 20; attempt++) {
    let result = '';
    for (const byte of crypto.randomBytes(6)) result += CODE_CHARS[byte % CODE_CHARS.length];
    if (!rooms.has(result)) return result;
  }
  throw new Error('房间码暂时不可用');
}
function profile(token) {
  return new Promise((resolve, reject) => {
    if (typeof token !== 'string' || token.length < 12 || token.length > 512) return reject(new Error('请先登录校园'));
    const target = new URL(authUrl);
    const request = http.get(target, { headers: { Authorization: 'Bearer ' + token }, timeout: 4000 }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', part => {
        body += part;
        if (body.length > 20000) request.destroy(new Error('登录响应过大'));
      });
      response.on('end', () => {
        if (response.statusCode !== 200) return reject(new Error('校园登录已失效，请重新登录'));
        try {
          const value = JSON.parse(body);
          if (!Number.isSafeInteger(value.id) || value.id < 1 || typeof value.nickname !== 'string') throw new Error('bad profile');
          resolve({ id: value.id, name: value.nickname.slice(0, 20), look: value.look || null });
        } catch (_) { reject(new Error('无法读取校园账号')); }
      });
    });
    request.on('timeout', () => request.destroy(new Error('校园登录服务超时')));
    request.on('error', reject);
  });
}
function roomInfo(room) {
  return { code: room.code, host: room.seats.find(s => s && s.id === room.hostId)?.name || '', count: room.seats.filter(s => s && !s.bot && s.ws).length,
    seats: room.seats.filter(s => s && !s.bot).length, started: !!room.game };
}
function list(ws) { send(ws, { t: 'rooms', rooms: [...rooms.values()].filter(r => !r.game).map(roomInfo) }); }
function broadcastList() { for (const ws of clients) if (ws.user) list(ws); }
function seatInfo(room) {
  return room.seats.map((s, i) => s ? { seat: i, name: s.name, online: !!s.ws || !!s.bot,
    bot: !!s.bot, look: s.look || null, yaw: Number(s.yaw) || 0 } : null);
}
/* ── 教室舞台：同一 stage 的三张桌互相看得见 ─────────────────────────
   2D 版不带 stage，行为完全不变；3D 教室的桌号固定 UNO301/302/303。 */
function stageSnapshot(stage) {
  const out = {};
  for (const r of rooms.values()) {
    if (r.stage !== stage) continue;
    out[r.code] = { code: r.code, started: !!r.game, seats: seatInfo(r) };
  }
  return { t: 'stage', stage, rooms: out };
}
function publishStage(stage) {
  if (!stage) return;
  const payload = stageSnapshot(stage);
  for (const r of rooms.values()) {
    if (r.stage !== stage) continue;
    for (const s of r.seats) if (s && s.ws) send(s.ws, payload);
  }
  for (const ws of clients) if (ws.watchStage === stage) send(ws, payload);
}
function view(room, seat) {
  const st = room.game;
  return {
    names: room.seats.map(s => s.name),
    hands: st.hands.map((hand, i) => i === seat ? hand : Array(hand.length).fill(null)),
    deck: Array(st.deck.length).fill(null),
    discard: st.discard.slice(-2).map((card, i, a) => i === a.length - 1 ? card : null),
    dir: st.dir, turn: st.turn, color: st.color, winner: st.winner,
    uno: st.uno, lockTo: st.turn === seat ? st.lockTo : null,
    drewThisTurn: st.drewThisTurn, events: st.events.slice(-6), moves: room.moves
  };
}
function publish(room) {
  const seats = seatInfo(room);
  for (let i = 0; i < room.seats.length; i++) {
    const member = room.seats[i];
    if (!member?.ws) continue;
    send(member.ws, { t: 'room', code: room.code, host: room.hostId, you: i, seats, started: !!room.game });
    if (room.game) send(member.ws, { t: 'state', code: room.code, you: i, seats, state: view(room, i) });
  }
  broadcastList();
}
function start(room) {
  const humans = room.seats.filter(s => s && !s.bot && s.ws);
  /* 教室里的桌：一个人也能开，空位由电脑补齐；老网页房仍要两个人。 */
  if (humans.length < (room.stage ? 1 : 2)) {
    throw new Error(room.stage ? '请先坐下再开局' : '至少需要两位在线玩家');
  }
  room.seats = room.seats.filter(s => s && !s.bot);
  while (room.seats.length < 4) {
    const n = room.seats.length;
    room.seats.push({ id: null, name: ['学霸姐', '算法哥', '老丁'][n - humans.length] || '电脑玩家',
      bot: true, ws: null, look: null, yaw: 0 });
  }
  room.game = R.createGame(room.seats.map(s => s.name), crypto.randomBytes(4).readUInt32BE());
  room.moves = 0;
  room.created = Date.now();
  publish(room);
  publishStage(room.stage);
  pump(room);
}
function apply(room, seat, action) {
  if (!room.game || room.game.winner >= 0) throw new Error('牌局尚未开始或已经结束');
  if (room.game.turn !== seat) throw new Error('还没轮到你');
  let result;
  if (action.k === 'uno') result = R.callUno(room.game, seat);
  else if (action.k === 'draw') result = R.drawOne(room.game, seat);
  else if (action.k === 'pass') result = R.passTurn(room.game, seat);
  else if (action.k === 'play') {
    if (!Number.isSafeInteger(action.cardId) || !COLORS.has(action.color) && action.color != null) throw new Error('出牌参数无效');
    const card = room.game.hands[seat].find(c => c.id === action.cardId);
    if (!card) throw new Error('这张牌不在手里');
    if (card.c === 'wild' && !COLORS.has(action.color)) throw new Error('请先选择颜色');
    result = R.playCard(room.game, seat, action.cardId, action.color);
  } else throw new Error('未知操作');
  if (!result) throw new Error(room.game.lastError || '这个动作现在做不了');
  room.moves++;
  publish(room);
  pump(room);
}
function botAction(room) {
  const st = room.game;
  if (!st || st.winner >= 0) return;
  const p = st.turn;
  const member = room.seats[p];
  if (!member || (!member.bot && member.ws)) return;
  try {
    if (st.hands[p].length === 2 && !st.uno[p]) return apply(room, p, { k: 'uno' });
    const playable = R.playableCards(st);
    if (playable.length) {
      playable.sort((a, b) => Number(/^[0-9]$/.test(b.v)) - Number(/^[0-9]$/.test(a.v)));
      const card = playable[0];
      const colors = Object.fromEntries(R.COLORS.map(c => [c, 0]));
      st.hands[p].forEach(c => { if (colors[c.c] != null) colors[c.c]++; });
      const chosen = card.c === 'wild' ? R.COLORS.reduce((a, b) => colors[b] > colors[a] ? b : a) : null;
      return apply(room, p, { k: 'play', cardId: card.id, color: chosen });
    }
    if (!st.drewThisTurn) return apply(room, p, { k: 'draw' });
    if (st.lockTo == null) return apply(room, p, { k: 'pass' });
    return apply(room, p, { k: 'play', cardId: st.lockTo, color: 'red' });
  } catch (cause) { console.error('UNO bot:', cause); }
}
function pump(room) {
  clearTimeout(room.botTimer);
  if (!room.game || room.game.winner >= 0) return;
  const seat = room.seats[room.game.turn];
  if (seat?.bot) room.botTimer = setTimeout(() => botAction(room), 650);
  else if (seat && !seat.ws) room.botTimer = setTimeout(() => botAction(room), 15000);
}
function leave(ws, hard = false) {
  const room = ws.room;
  if (!room) return;
  ws.room = null;
  const stage = room.stage;
  const seat = room.seats.findIndex(s => s && s.id === ws.user?.id);
  if (seat < 0 || room.seats[seat].ws !== ws) return;
  if (!hard) {
    room.seats[seat].ws = null;
    room.seats[seat].offlineAt = Date.now();
  } else if (room.game) {
    room.seats[seat] = { id: null, name: room.seats[seat].name + '（托管）', bot: true, ws: null, look: null,
      yaw: room.seats[seat].yaw || 0 };
  } else {
    room.seats.splice(seat, 1);
  }
  if (!room.seats.some(s => s && !s.bot)) { clearTimeout(room.botTimer); rooms.delete(room.code); }
  else {
    if (hard && room.hostId === ws.user.id) room.hostId = room.seats.find(s => s && !s.bot)?.id;
    publish(room);
    pump(room);
  }
  if (stage) publishStage(stage);
}
function join(ws, room) {
  const existing = room.seats.findIndex(s => s && s.id === ws.user.id);
  if (existing >= 0) {
    room.seats[existing].ws = ws;
    room.seats[existing].look = ws.user.look;
  } else {
    if (room.game) throw new Error('牌局已经开始');
    if (room.seats.length >= 4) throw new Error('房间已满');
    room.seats.push({ ...ws.user, ws, bot: false, yaw: 0 });
  }
  ws.room = room;
  publish(room);
  publishStage(room.stage);
  pump(room);
}
function cleanup() {
  const now = Date.now();
  const stages = new Set();
  for (const [code, room] of [...rooms.entries()]) {
    const hostSeat = room.seats.find(s => s && s.id === room.hostId);
    if (hostSeat && !hostSeat.ws && hostSeat.offlineAt && now - hostSeat.offlineAt > 120000) {
      const next = room.seats.find(s => s && !s.bot && s.ws);
      if (next) { room.hostId = next.id; publish(room); }
    }
    /* 教室里的桌：人都走了 90 秒就整桌撤掉，别让一张"托管牌局"长期占着桌号 */
    if (room.stage && !room.seats.some(s => s && s.ws)) {
      const offline = room.seats.filter(s => s && !s.bot && s.offlineAt).map(s => s.offlineAt);
      if (!offline.length || now - Math.max(...offline) > 90000) {
        rooms.delete(code);
        stages.add(room.stage);
        continue;
      }
    }
    if (room.game) {
      if (room.game.winner >= 0 && now - room.created > 4 * 3600000) {
        rooms.delete(code);
        if (room.stage) stages.add(room.stage);
      }
    } else if (!room.seats.some(s => s.ws) && now - room.created > 5 * 60000) {
      rooms.delete(code);
      if (room.stage) stages.add(room.stage);
    }
  }
  for (const stage of stages) publishStage(stage);
}

const server = new WebSocketServer({ host, port, maxPayload: 8192, perMessageDeflate: false });
server.on('connection', ws => {
  clients.add(ws);
  ws.on('message', async data => {
    let msg;
    try { msg = JSON.parse(String(data)); } catch (_) { return error(ws, '消息格式错误'); }
    try {
      if (msg.t === 'auth') {
        if (ws.user || ws.authenticating) return;
        ws.authenticating = true;
        const user = await profile(msg.token);
        if (ws.readyState !== WebSocket.OPEN) return;
        ws.user = user;
        ws.authenticating = false;
        send(ws, { t: 'ready', user: { id: user.id, name: user.name } });
        const room = [...rooms.values()].find(r => r.seats.some(s => s && s.id === user.id));
        if (room) join(ws, room);
        else list(ws);
        return;
      }
      if (!ws.user) throw new Error('请先登录校园');
      if (msg.t === 'list') return list(ws);
      /* 只在门口看：订阅整间教室的座位表，不占座位 */
      if (msg.t === 'watch') {
        const stage = String(msg.stage || '').slice(0, 16);
        ws.watchStage = stage || null;
        if (stage) send(ws, stageSnapshot(stage));
        return;
      }
      /* 坐进固定课桌：没有这间就顺手建一间 */
      if (msg.t === 'sit') {
        if (ws.room) throw new Error('请先离开当前房间');
        const code = String(msg.code || '').toUpperCase().trim().slice(0, 8);
        if (!/^[A-Z0-9]{4,8}$/.test(code)) throw new Error('桌号无效');
        let room = rooms.get(code);
        if (!room) {
          if (rooms.size >= MAX_ROOMS) throw new Error('当前房间过多，请稍后再试');
          room = { code, hostId: ws.user.id, seats: [], game: null, moves: 0,
            created: Date.now(), botTimer: null,
            stage: String(msg.stage || code).slice(0, 16) };
          rooms.set(code, room);
        }
        if (!room.stage && msg.stage) room.stage = String(msg.stage).slice(0, 16);
        return join(ws, room);
      }
      if (msg.t === 'create') {
        if (ws.room) throw new Error('请先离开当前房间');
        if (rooms.size >= MAX_ROOMS) throw new Error('当前房间过多，请稍后再试');
        const room = { code: code(), hostId: ws.user.id, seats: [], game: null, moves: 0, created: Date.now(), botTimer: null };
        rooms.set(room.code, room);
        return join(ws, room);
      }
      if (msg.t === 'join') {
        if (ws.room) throw new Error('请先离开当前房间');
        const room = rooms.get(String(msg.code || '').toUpperCase().trim());
        if (!room) throw new Error('找不到这个房间');
        return join(ws, room);
      }
      if (msg.t === 'leave') { leave(ws, true); return list(ws); }
      if (!ws.room) throw new Error('请先加入房间');
      /* 转头：同教室的人都能看到（含同桌；别桌通过 stage 转发） */
      if (msg.t === 'look') {
        const seat = ws.room.seats.findIndex(s => s && s.id === ws.user.id && s.ws === ws);
        if (seat < 0) throw new Error('你不在这个牌局');
        const yaw = Number(msg.yaw);
        if (!Number.isFinite(yaw)) return;
        const stage = ws.room.stage || null;
        ws.room.seats[seat].yaw = Math.round(Math.max(-3.15, Math.min(3.15, yaw)) * 1000) / 1000;
        const payload = { t: 'look', code: ws.room.code, stage, seat,
          yaw: ws.room.seats[seat].yaw };
        for (const r of rooms.values()) {
          if (r !== ws.room && (!stage || r.stage !== stage)) continue;
          for (const s of r.seats) if (s && s.ws && s.ws !== ws) send(s.ws, payload);
        }
        for (const c of clients) {
          if (c !== ws && stage && c.watchStage === stage) send(c, payload);
        }
        return;
      }
      if (msg.t === 'start' || msg.t === 'again') {
        if (ws.room.hostId !== ws.user.id) throw new Error('只有房主可以开局');
        if (msg.t === 'start' && ws.room.game) throw new Error('牌局已经开始');
        if (msg.t === 'again' && (!ws.room.game || ws.room.game.winner < 0)) throw new Error('当前牌局尚未结束');
        return start(ws.room);
      }
      if (msg.t === 'act') {
        const seat = ws.room.seats.findIndex(s => s && s.id === ws.user.id && s.ws === ws);
        if (seat < 0) throw new Error('你不在这个牌局');
        return apply(ws.room, seat, msg);
      }
      throw new Error('未知消息');
    } catch (cause) { ws.authenticating = false; error(ws, cause.message || '操作失败'); }
  });
  ws.on('close', () => { clients.delete(ws); leave(ws); });
  ws.on('error', () => {});
});
server.on('listening', () => console.log(`UNO rooms on ${host}:${port}`));
timer = setInterval(cleanup, 60000);
process.on('SIGTERM', () => { clearInterval(timer); server.close(); });
