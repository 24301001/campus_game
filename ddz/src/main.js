/* 总装：菜单 → 单机 / 联机，然后把 state 变成 view 交给 ui.js。
   单机：座位 1、2 是 AI，走定时器。
   联机：房主（slot 1）跑规则，每次变化给三家各发一份"只含自己手牌"的视图；
        其他人只发动作。空座位补 AI，所以 2 个人也能开。
   ⚠ 已知让步：中继是广播，房主把三份视图一起发出去，客户端自己挑自己那份 ——
     改一下控制台就能看到别人的手牌。要真防作弊得让服务端持牌（本项目没做）。 */
import { newGame, bid, double, act, settle } from './game.js?v=ddzlobby9';
import { aiBid, aiDouble, aiPlay, allPlays } from './ai.js?v=ddzlobby9';
import { createUI } from './ui.js?v=ddzlobby9';
import { sceneCanvas, preloadArt } from './pixelart.js?v=ddzlobby9';
import { comboType, canBeat } from './cards.js?v=ddzlobby9';
import { connect, WS_URL, listRooms, leaderboard } from './net.js?v=ddzlobby9';

const $ = (id) => document.getElementById(id);
const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
{ const qn = new URLSearchParams(location.search).get('name'); if (qn) $('inpName').value = qn; }
let st = null, mySeat = 0, mode = 'local', net = null, roomCode = '', myName = '你';
let aiSeats = [1, 2], busy = false, isHost = false, peers = [], V = null, pending = false;
let robots = [false, false, false], lobbyOpen = false, roomsSock = null;
let againVotes = new Set(), againPending = false;
let turnDeadline = 0, turnTimer = 0, announcedLandlord = -1, reportedRound = false, lbSock = null;

await preloadArt();

// 背景
{
  const bg = $('bg');
  bg.width = 1920; bg.height = 1080;
  bg.getContext('2d').drawImage(sceneCanvas(1920, 1080), 0, 0);
}

let toastT = 0;
function toast(msg, ms = 1700) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastT);
  toastT = setTimeout(() => el.classList.remove('show'), ms);
}

/* 提示语也必须是"我"的视角：v.seat / v.names 已经在 viewFor 里旋转过了 */
function defaultTip(v) {
  if (!v) return '';
  if (v.phase === 'over') return '本局结束';
  if (v.phase === 'bid') return v.canAct ? '轮到你叫地主' : v.names[v.seat] + ' 在想叫不叫…';
  if (v.phase === 'dbl') return v.canAct ? '轮到你选加倍' : v.names[v.seat] + ' 在想加不加倍…';
  if (v.canAct) return v.leading ? '轮到你领出' : '轮到你，压得过就出，压不过就不出';
  return v.names[v.seat] + ' 出牌中…';
}

/* ⚠ 视角必须按"我"旋转，不能用绝对座位号。
   第一版 UI 里把"我是 0 号位"写死了，结果 2 号位的队友看到自己是地主、手里却只有 17 张，
   名字还是房主的 —— 界面要的是 me/下家/上家 三格，不是 0/1/2 三格。 */
function viewFor(state, seat, extra = {}) {
  const rot = (x) => (x < 0 ? -1 : (x - seat + 3) % 3);
  const leadingNow = !state.table || state.table.seat === seat;
  const sc = state.phase === 'over' ? settle(state) : null;
  const v = {
    mode, room: roomCode ? '房 ' + roomCode : '单机',
    names: [0, 1, 2].map((i) => state.names[(seat + i) % 3]),
    phase: state.phase,
    seat: state.phase === 'over' ? -1 : rot(state.seat),
    landlord: rot(state.landlord),
    mult: state.mult,
    over: state.over ? { ...state.over, scores: [0, 1, 2].map((i) => sc[(seat + i) % 3]) } : null,
    counts: [0, 1, 2].map((i) => state.hands[(seat + i) % 3].length),
    hand: state.hands[seat],
    bottom: state.landlord >= 0 ? state.bottom : null,
    table: state.table ? { ...state.table, seat: rot(state.table.seat) } : null,
    bidder: rot(state.bidder),
    bidMult: state.bidMult,
    totals: [0, 1, 2].map((i) => state.totals[(seat + i) % 3]),
    played: state.played,
    lastPlays: [0, 1, 2].map((i) => state.lastPlays ? state.lastPlays[(seat + i) % 3] : null),
    bidChoice: [0, 1, 2].map((i) => state.bidChoice ? state.bidChoice[(seat + i) % 3] : null),
    dblChoice: [0, 1, 2].map((i) => state.dblChoice ? state.dblChoice[(seat + i) % 3] : null),
    log: (state.log || []).slice(-5),
    deadline: turnDeadline,
    canAct: (state.phase === 'bid' || state.phase === 'dbl' || state.phase === 'play') && state.seat === seat,
    leading: leadingNow,
    tip: '',
    tipBad: !!extra.tipBad,
  };
  v.tip = extra.tip ?? defaultTip(v);
  return v;
}

const ui = createUI({
  onBid: (call) => humanBid(call),
  onPass: () => humanAct({ pass: true }),
  onPlay: (ids) => {
    if (!V) return;
    const cards = V.hand.filter((c) => ids.has(c.id));
    humanAct({ cards });
  },
  onHint: () => {
    if (!V) return [];
    const legal = allPlays(V.hand).filter((cs) => {
      const t = comboType(cs);
      return t && (V.leading || canBeat(t, V.table.combo));
    });
    legal.sort((a, b) => a.length - b.length || comboType(a).main - comboType(b).main);
    if (!legal.length) toast(V.leading ? '没有能出的牌了' : '没有压得过的牌，点「不出」');
    return legal;
  },
});

function draw(extra) {
  if (!st) return;
  V = viewFor(st, mySeat, extra);
  ui.render(V);
  announceLandlord(V);
  if (st.phase === 'over') showResult();
}

function dealNew() {
  st = newGame({
    names: st ? st.names : ['你', '左家', '右家'],
    first: Math.floor(Math.random() * 3),
    totals: st ? st.totals : [0, 0, 0],      // 跨局累计分跟着走
  });
  announcedLandlord = -1;
  reportedRound = false;
  resetTurnClock();
  draw();
  scheduleAI();
}

/* 三家都不叫：必须由房主重发并广播，否则队友端会停在旧牌面 */
function redeal() {
  toast('三家都不叫，重新发牌');
  dealNew();
  if (mode === 'net' && isHost) broadcast();
}

/* ── 30 秒出牌倒计时：房主计时并代操作，其他人只按视图里的 deadline 显示 ── */
function resetTurnClock() {
  clearTimeout(turnTimer);
  turnTimer = 0;
  const live = st && (st.phase === 'bid' || st.phase === 'dbl' || st.phase === 'play');
  turnDeadline = live ? Date.now() + 30000 : 0;
  if (!live) return;
  if (mode === 'net' && !isHost) return;     // 队友端不跑钟，等房主同步
  const seat = st.seat;
  turnTimer = setTimeout(() => autoTimeout(seat), 30000);
}

function autoTimeout(seat) {
  if (!st || st.seat !== seat) return;
  if (st.phase !== 'bid' && st.phase !== 'dbl' && st.phase !== 'play') return;
  let what = '';
  if (st.phase === 'bid') {
    const r = bid(st, seat, false);
    if (r.ok && r.redeal) { redeal(); return; }
    what = st.bidChoice[seat] || '不叫';
  } else if (st.phase === 'dbl') { double(st, seat, false); what = st.dblChoice[seat] || '不加倍'; }
  else {
    const leading = !st.table || st.table.seat === seat;
    if (leading) {
      const hand = st.hands[seat];
      const r = hand.length ? act(st, seat, { cards: [hand[0]] }) : { ok: false };
      if (r.ok) what = '出最小牌';
      else { act(st, seat, { pass: true }); what = '不出'; }
    } else {
      act(st, seat, { pass: true });
      what = '不出';
    }
  }
  toast(`${st.names[seat]} 超时，自动${what}`, 2200);
  afterChange();
}

/* 第一次看到地主确定：明确告诉所有人底牌已经并进地主手牌 */
function announceLandlord(v) {
  if (!v) return;
  if (v.landlord >= 0 && announcedLandlord < 0) {
    toast('地主拿走 3 张底牌，手牌变成 20 张', 2400);
  }
  announcedLandlord = v.landlord;
}

/* 本局真人得分上报服务器，累计进排行榜 */
function reportResult() {
  if (reportedRound || mode !== 'net' || !isHost || !net) return;
  if (!st || !st.over || !st.over.scores) return;
  reportedRound = true;
  const seats = [...new Set([0, ...peers.map((p) => p.slot - 1)])].filter((s) => s >= 0 && s < 3);
  const rows = seats.map((s) => ({ name: st.names[s], score: st.over.scores[s] || 0 }));
  if (rows.length) net.send({ t: 'result', rows });
}

/* ── 人操作 ── */
/* 队友端发动作前先上锁：房主的回包还没到就把按钮再点亮，会变成连点 ——
   同一个动作被发好几次，房主每收一次拒一次，看着像卡住。 */
function guestSend(s) {
  if (pending) return;
  pending = true;
  net.send({ t: 'act', s });
  if (V) ui.render({ ...V, canAct: false, tip: '已提交，等房主确认…' });
  // 丢包兜底：4 秒还没有新视图就自己解锁，免得永远卡在"等确认"
  setTimeout(() => { if (pending) { pending = false; if (V) ui.render(V); } }, 4000);
}

function humanBid(call) {
  const phase = mode === 'net' && !isHost ? (V && V.phase) : (st && st.phase);
  if (mode === 'net' && !isHost) {
    // 队友端没有 st，用视图里当前阶段决定是「叫/抢」还是「加倍」
    guestSend(phase === 'dbl' ? { kind: 'dbl', yes: call } : { kind: 'bid', call });
    return;
  }
  const r = phase === 'dbl' ? double(st, st.seat, call) : bid(st, st.seat, call);
  if (!r.ok) return draw({ tip: r.err, tipBad: true });
  if (r.redeal) return redeal();
  afterChange();
}
function humanAct(action) {
  if (mode === 'net' && !isHost) {
    guestSend({ kind: action.pass ? 'pass' : 'play', ids: action.cards ? action.cards.map((c) => c.id) : [] });
    return;
  }
  const r = act(st, st.seat, action);
  if (!r.ok) return draw({ tip: r.err, tipBad: true });
  afterChange();
}

function afterChange() {
  resetTurnClock();
  draw();
  if (st && st.phase === 'over') { persistTotals(); reportResult(); }
  if (mode === 'net' && isHost) broadcast();
  scheduleAI();
}

/* 跨局累计分：单机存在本机 localStorage 里；联机由房主持有、随视图同步 */
function persistTotals() {
  if (mode !== 'local' || !st) return;
  try { localStorage.setItem('ddz_totals', JSON.stringify(st.totals)); } catch (e) { /* 无痕模式写不进去，忽略 */ }
}
function loadTotals() {
  try {
    const v = JSON.parse(localStorage.getItem('ddz_totals') || '[0,0,0]');
    return Array.isArray(v) && v.length === 3 && v.every(Number.isFinite) ? v : [0, 0, 0];
  } catch (e) { return [0, 0, 0]; }
}

/* ── AI 驱动（单机 / 房主补位） ── */
function scheduleAI() {
  if (busy || !st || !aiSeats.includes(st.seat)) return;
  if (mode === 'net' && !isHost) return;
  if (st.phase !== 'bid' && st.phase !== 'dbl' && st.phase !== 'play') return;
  busy = true;
  const delay = st.phase === 'play' ? 850 : 650;
  setTimeout(() => {
    busy = false;
    if (!st) return;
    if (st.phase === 'bid') {
      const r = bid(st, st.seat, aiBid(st.hands[st.seat], st.bidder >= 0));
      if (r.ok && r.redeal) return redeal();
      // ⚠ 这里原来只 draw() 没广播 —— AI 叫完地主，队友端永远看不到，
      //   于是一直停在"等叫地主"，整局卡死。AI 的每一步也必须走 afterChange。
      afterChange();
    } else if (st.phase === 'dbl') {
      double(st, st.seat, aiDouble(st, st.seat));
      afterChange();
    } else if (st.phase === 'play') {
      const mv = aiPlay(st, st.seat);
      act(st, st.seat, mv.act === 'play' ? { cards: mv.cards } : { pass: true });
      afterChange();
    }
  }, delay);
}

/* ── 联机 ── */
function broadcast() {
  if (!net || !st) return;
  const views = [0, 1, 2].map((s) => viewFor(st, s));
  net.send({ t: 'g', views });
}

function startOnline(customNames, customAI) {
  const peerName = (seat) => peers.find((p) => p.slot === seat + 1)?.name;
  const names = customNames || [myName, peerName(1) || '左家(AI)', peerName(2) || '右家(AI)'];
  aiSeats = customAI || [];
  st = newGame({ names, first: 0 });
  isHost = true;
  roomCode = roomCode || '???';
  lobbyOpen = false;
  announcedLandlord = -1;
  reportedRound = false;
  resetAgain();
  resetTurnClock();
  document.getElementById('lobby').classList.add('hidden');
  document.body.classList.remove('lobbyMode');
  toast('开局！');
  if (net) net.send({ t: 'start' });
  broadcast();
  draw();
  scheduleAI();
}

function onlineMsg(m) {
  if (m.t === 'err') { toast(m.msg || '房间不可用'); leaveToMenu(false); return; }
  if (m.t === 'closed') {
    // 有人退出对局：所有人都退回开房页
    $('result').classList.add('hidden');
    resetAgain();
    leaveToMenu(false);
    toast(m.reason || '有玩家退出，已返回开房页');
    return;
  }
  if (m.t === 'vote') {
    if ($('resVote')) $('resVote').textContent = `再来一局：${m.n}/${m.total} 已同意`;
    return;
  }
  if (m.t === 'welcome') {
    mySeat = m.slot - 1;
    peers = m.peers || [];
    toast(`已进入房间 ${m.room}，你是 ${m.slot} 号位`);
    if (lobbyOpen) renderLobby();
  } else if (m.t === 'peer') {
    peers = m.peers || [];
    if (lobbyOpen) renderLobby();
    if (isHost && st) broadcast();       // 开局后有人进来：补发当前视图
  } else if (m.t === 'act' && isHost && m.from !== 1) {
    const seat = m.from - 1;
    const s = m.s;
    // 再来一局是投票，不是回合动作
    if (s && s.kind === 'again') { registerAgain(m.from); return; }
    // ⚠ 不是它的回合时**必须回一句**（并把当前视图重发）—— 原来这里直接 return，
    //   队友端永远收不到反馈，拿着过期视图一遍遍重试（实测 300 次点击只出了 4 张）。
    if (!st || st.seat !== seat) {
      net.send({ t: 'act', to: m.from, s: { kind: 'err', msg: '还没轮到你' } });
      broadcast();
      return;
    }
    if (s.kind === 'bid') {
      const r = bid(st, seat, s.call);
      if (r.ok && r.redeal) return redeal();
      afterChange();
    } else if (s.kind === 'dbl') {
      double(st, seat, !!s.yes);
      afterChange();
    } else if (s.kind === 'pass') {
      act(st, seat, { pass: true }); afterChange();
    } else {
      const cards = st.hands[seat].filter((c) => s.ids.includes(c.id));
      const r = act(st, seat, { cards });
      if (!r.ok) net.send({ t: 'act', to: m.from, s: { kind: 'err', msg: r.err } });
      afterChange();
    }
  } else if (m.t === 'act' && m.to === (mySeat + 1) && m.s?.kind === 'err') {
    // 被拒说明我这份视图已经过期了。**不能马上解锁** —— 否则会拿同一份旧视图
    // 反复重试（实测 150 秒里点了 297 次，只真出了 7 张）。保持锁定，等新状态。
    toast('被房主拒绝：' + m.s.msg);
    if (V) ui.render({ ...V, canAct: false, tip: '等待房主同步…' });
  } else if (m.t === 'g') {
    const v = m.views[mySeat];
    if (!v) return;
    V = v;
    pending = false;                 // 房主的回包到了，解锁按钮
    lobbyOpen = false;
    document.getElementById('lobby').classList.add('hidden');
    document.body.classList.remove('lobbyMode');
    // 别人的手牌在视图里本来就没有，这里只接自己那份
    ui.render(v);
    announceLandlord(v);
    if (v.phase === 'over') showResult(v);
    else { $('result').classList.add('hidden'); resetAgain(); }
  }
}

function joinNet(makeHost) {
  const room = ($('inpRoom').value || '101').trim().slice(0, 3);
  myName = ($('inpName').value || '玩家').trim().slice(0, 6) || '玩家';
  roomCode = room; mode = 'net'; isHost = makeHost;
  $('netHint').textContent = '连接中…';
  net = connect({
    url: WS_URL, room, name: myName,
    onOpen: () => { $('netHint').textContent = '已连上中继，等待队友…（房主：人齐自动开局，空位 AI）'; },
    onMsg: onlineMsg,
    onClose: (e) => { const t = '断开：' + (e || '中继没响应'); $('netHint').textContent = t; if (lobbyOpen && $('lobbyHint')) $('lobbyHint').textContent = t; },
  });
  if (!net) {
    lobbyOpen = false;
    $('lobby').classList.add('hidden');
    $('menu').classList.remove('hidden');
    document.body.classList.add('lobbyMode');
    toast('连接失败：浏览器拦截了联机地址，请刷新页面');
    return;
  }
  robots = [false, false, false];
  resetAgain();
  lobbyOpen = true;
  document.body.classList.add('lobbyMode');
  $('menu').classList.add('hidden');
  $('lobby').classList.remove('hidden');
  $('lobbyRoom').textContent = room || '---';
  renderLobby();
}

/* ── 联机牌桌大厅 ── */
function renderLobby() {
  const human = [myName || '你', null, null];
  for (const p of peers) {
    const s = p.slot - 1;
    if (s >= 0 && s < 3) human[s] = p.name;
  }
  for (let s = 1; s < 3; s++) if (human[s]) robots[s] = false;   // 真人优先，顶掉机器人
  for (let s = 0; s < 3; s++) {
    const el = $('ls' + s), nm = $('lname' + s), bot = $('lbot' + s);
    if (!el || !nm) continue;
    const isMe = s === mySeat;
    const isBot = !isMe && !human[s] && robots[s];
    nm.textContent = isMe ? (myName || '你') : (human[s] || (isBot ? '机器人' : '空位'));
    el.classList.toggle('taken', isMe || !!human[s] || isBot);
    if (bot) bot.hidden = !isBot;
    if (s > 0) {
      const canBot = isHost && !human[s];
      const addBtn = $('lbotAdd' + s), delBtn = $('lbotDel' + s);
      if (addBtn) addBtn.hidden = !(canBot && !robots[s]);
      if (delBtn) delBtn.hidden = !(canBot && robots[s]);
    }
  }
  const empty = [1, 2].filter((s) => !human[s] && !robots[s]);
  const roomEl = $('lobbyRoom'), startBtn = $('lobbyStart'), hintEl = $('lobbyHint');
  if (roomEl) roomEl.textContent = roomCode || '---';
  if (startBtn) { startBtn.style.display = isHost ? '' : 'none'; startBtn.disabled = empty.length > 0; }
  if (hintEl) hintEl.textContent = isHost
    ? (empty.length ? '还差 ' + empty.length + ' 个位置：等队友，或在座位上添加机器人' : '人齐了，点开始游戏')
    : '已进入房间，等待房主开始…';
}

function leaveToMenu(exitCampus) {
  if (net) { try { net.close(); } catch (e) {} net = null; }
  peers = []; isHost = false; roomCode = ''; st = null; V = null; lobbyOpen = false; robots = [false, false, false];
  clearTimeout(turnTimer); turnTimer = 0; turnDeadline = 0;
  announcedLandlord = -1; reportedRound = false;
  resetAgain();
  $('result').classList.add('hidden');
  $('lobby').classList.add('hidden');
  $('menu').classList.remove('hidden');
  document.body.classList.add('lobbyMode');
  if (exitCampus && window.parent !== window) {
    try { window.parent.postMessage({ px: 'ddz-exit' }, '*'); } catch (e) {}
  }
}

function hostStart() {
  if (!isHost) return;
  const human = [myName || '你', null, null];
  for (const p of peers) {
    const s = p.slot - 1;
    if (s >= 0 && s < 3) human[s] = p.name;
  }
  for (let s = 1; s < 3; s++) if (human[s]) robots[s] = false;
  if ([1, 2].some((s) => !human[s] && !robots[s])) {
    toast('还有空位：等队友加入，或点「添加机器人」');
    return;
  }
  const names = [myName || '你',
    human[1] || '机器人1',
    human[2] || '机器人2'];
  const ai = [1, 2].filter((s) => robots[s] && !human[s]);
  startOnline(names, ai);
}

function setBot(seat, on) {
  if (!isHost) return;
  const human = [myName || '你', null, null];
  for (const p of peers) {
    const s = p.slot - 1;
    if (s >= 0 && s < 3) human[s] = p.name;
  }
  if (human[seat]) { toast('这个位置已经有真人'); return; }
  robots[seat] = on;
  renderLobby();
}

on('lobbyStart', hostStart);
on('lbotAdd1', () => setBot(1, true));
on('lbotDel1', () => setBot(1, false));
on('lbotAdd2', () => setBot(2, true));
on('lbotDel2', () => setBot(2, false));

/* ── 结算：再来一局要全员同意；有人退出则全员回开房页 ── */
function humanSlots() {
  // peers 里可能包含房主自己（服务器给新加入者的完整名单），去重
  return [...new Set([1, ...peers.map((p) => p.slot)])];
}
function resetAgain() {
  againVotes = new Set();
  againPending = false;
  const b = $('btnAgain');
  if (b) { b.disabled = false; b.textContent = '再来一局'; }
  const v = $('resVote');
  if (v) v.textContent = '';
}
function registerAgain(slot) {
  if (!st || st.phase !== 'over') return;
  againVotes.add(slot);
  if (net) net.send({ t: 'vote', n: againVotes.size, total: humanSlots().length });
  maybeStartNextRound();
}
function maybeStartNextRound() {
  const need = humanSlots();
  if (!need.every((s) => againVotes.has(s))) {
    const b = $('btnAgain');
    if (b && againVotes.has(1)) { b.disabled = true; b.textContent = '等待其他人同意…'; }
    if ($('resVote')) $('resVote').textContent = `再来一局：${againVotes.size}/${need.length} 已同意`;
    return;
  }
  $('result').classList.add('hidden');
  resetAgain();
  dealNew();
  broadcast();
  toast('全员同意，再来一局！');
}
function requestAgain() {
  if (mode !== 'net') { $('result').classList.add('hidden'); dealNew(); return; }
  // 队友端没有 st，结算状态在视图 V 里
  const over = isHost ? (st && st.phase === 'over') : (V && V.phase === 'over');
  if (!over) return;
  if (isHost) {
    againVotes.add(1);
    if (net) net.send({ t: 'vote', n: againVotes.size, total: humanSlots().length });
    maybeStartNextRound();
  } else if (!againPending) {
    againPending = true;
    net.send({ t: 'act', s: { kind: 'again' } });
    const b = $('btnAgain');
    if (b) { b.disabled = true; b.textContent = '已同意，等待其他人…'; }
    if ($('resVote')) $('resVote').textContent = '已同意再来一局，等待其他玩家…';
  }
}
function quitGame() {
  $('result').classList.add('hidden');
  resetAgain();
  if (mode === 'net' && net) {
    const n = net;
    try { n.send({ t: 'leave' }); } catch (e) {}
    setTimeout(() => { try { n.close(); } catch (e) {} }, 100);
    net = null;
  }
  leaveToMenu(false);
  toast('已退出对局，回到开房页');
}
on('btnAgain', requestAgain);
on('btnQuit', quitGame);
on('lobbyExit', () => leaveToMenu(true));
on('menuExit', () => leaveToMenu(true));
on('btnCampus', () => leaveToMenu(true));

/* ── 结算 ── */
function showResult(v) {
  const o = (v && v.over) || (V && V.over);
  if (!o) return;
  // 队友端没有 st，分数和名字都从视图里取（房主算好后一起发过来的）
  const sc = o.scores || settle(st);
  const names = (v && v.names) || (V && V.names) || st.names;
  const iWin = sc[0] > 0;
  $('resTitle').textContent = iWin ? '你赢了！' : '这局输了';
  $('resBody').innerHTML =
    `${o.landlordWin ? '地主' : '农民'}获胜 · 倍数 ×${o.mult}<br>` +
    `本局得分：${sc.map((x, i) => (names[i] + ' ' + (x > 0 ? '+' : '') + x)).join('　')}`;
  if (!againVotes.size && !againPending && $('resVote')) $('resVote').textContent = '';
  $('result').classList.remove('hidden');
}

/* ── 菜单 ── */
on('mHost', () => joinNet(true));

/* ── 房间列表（加入） ── */
function closeRooms() {
  $('rooms').classList.add('hidden');
  if (roomsSock) { try { roomsSock.close(); } catch (e) {} roomsSock = null; }
  // 房间列表是从开房页打开的：关掉后必须回到开房页，不能只剩背景
  if (!lobbyOpen) {
    $('lobby').classList.add('hidden');
    $('menu').classList.remove('hidden');
    document.body.classList.add('lobbyMode');
  }
}
function renderRooms(list) {
  const box = $('roomRows');
  box.innerHTML = '';
  if (!list || !list.length) {
    $('roomsHint').textContent = '暂无开着的房间，先开一个吧';
    return;
  }
  for (const r of list) {
    const b = document.createElement('button');
    b.className = 'roomRow';
    b.innerHTML = `<b>房间 ${r.room}</b><span>${(r.names || []).join(' · ')}</span><em>${r.count}/${r.max}</em>`;
    b.onclick = () => {
      closeRooms();
      $('inpRoom').value = r.room;
      joinNet(false);
    };
    box.appendChild(b);
  }
  $('roomsHint').textContent = '点一个房间加入；列表会实时更新';
}
function openRooms() {
  if (!$('rooms') || !$('roomRows')) { toast('页面版本过旧，请刷新一次'); return; }
  document.body.classList.add('lobbyMode');
  $('menu').classList.add('hidden');
  $('rooms').classList.remove('hidden');
  $('roomRows').innerHTML = '';
  $('roomsHint').textContent = '正在获取房间…';
  if (roomsSock) { try { roomsSock.close(); } catch (e) {} }
  roomsSock = listRooms(renderRooms, (msg) => {
    if (msg) $('roomsHint').textContent = String(msg);
  });
}
/* ── 积分排行榜（开房页） ── */
function renderLB(rows) {
  const box = $('lbRows');
  if (!box) return;
  box.innerHTML = '';
  if (!rows || !rows.length) {
    box.innerHTML = '<div class="lbEmpty">还没有人上过榜，打一局就有了</div>';
    return;
  }
  rows.slice(0, 20).forEach((r, i) => {
    const d = document.createElement('div');
    d.className = 'lbRow' + (i === 0 ? ' top1' : i === 1 ? ' top2' : i === 2 ? ' top3' : '');
    const sc = Number(r.score) || 0;
    d.innerHTML = `<span class="rank">${i + 1}</span><span class="name"></span>` +
      `<span class="sc">${sc > 0 ? '+' : ''}${sc}</span>`;
    d.querySelector('.name').textContent = r.name || '匿名';
    box.appendChild(d);
  });
}
function openLB() {
  if (lbSock) return;
  lbSock = leaderboard(renderLB, () => {
    lbSock = null;
    setTimeout(() => { if (!lbSock) openLB(); }, 4000);
  });
}
openLB();

on('roomsClose', closeRooms);
on('mJoin', () => openRooms());
const inviteRoom = new URLSearchParams(location.search).get('room');
if (inviteRoom && /^[A-Za-z0-9_-]{2,3}$/.test(inviteRoom)) {
  $('inpRoom').value = inviteRoom;
  joinNet(false);
}
on('btnMenu', () => { $('result').classList.add('hidden'); leaveToMenu(false); });
