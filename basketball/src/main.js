/* 像素校园 · 1v1 篮球
   2D 横版全场、一条水平地面、夸张滞空、没有大招。
   规则：先进 11 分或 2 分钟；两分/三分；进球后对方底线发球；10 秒进攻时限。 */

import { connect, listRooms, WS_URL } from './net.js?v=bball12';

const cvs = document.getElementById('game');
const ctx = cvs.getContext('2d');
ctx.imageSmoothingEnabled = false;

const W = 1280, H = 720, GROUND = 600;
const GRAV = 1900, BALL_G = 1600, JUMP = -1120, SPEED = 340;
const HOOPS = {
  left:  { x: 126,  y: 332, backX: 92,  poleX: 82  },
  right: { x: 1154, y: 332, backX: 1188, poleX: 1198 },
};
const THREE_DIST = 430;
const DIFF = {
  easy:   { speed: 250, err: 0.15, delay: 0.85, steal: 0.18 },
  normal: { speed: 300, err: 0.08, delay: 0.55, steal: 0.28 },
  hard:   { speed: 352, err: 0.035, delay: 0.32, steal: 0.42 },
};
const $ = (id) => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const S = {
  mode: 'menu', difficulty: 'normal',
  score: [0, 0], time: 120, shotClock: 10, overtime: 0,
  freeze: 0, afterScore: null,
  charging: null, shake: 0, winner: null, dunk: null, paused: false, fx: [],
  names: { left: '你', right: '电脑' }, mySide: 'right',
};

function body(who) {
  return {
    who, x: who === 'p' ? 320 : 960, y: GROUND, vx: 0, vy: 0,
    onGround: true, dir: who === 'p' ? 1 : -1,
    charge: 0, chargeDir: 1, charging: false, stealCD: 0, hitCD: 0, blockT: 0,
    aiCharge: 0, hasBall: false, dribble: 0, anim: '', animT: 0, animDir: 1, landT: 0,
  };
}
const P = body('p');
const AI = body('ai');
const ball = {
  x: 640, y: 260, vx: 0, vy: 0, r: 9,
  heldBy: null, lastShooter: null, pickupCD: 0, shotZone: 'two', miss: false,
};

let net = null, netMode = null, mySlot = 0, peers = [], isHost = false, roomCode = '';
let myName = '玩家', roomsSock = null, guestMove = 0, snapAcc = 0, lastSnap = 0, inSent = 0, inGot = 0, snapTarget = null;
let snapSent = 0, snapGot = 0, simAcc = 0;

/* ── 工具 ── */
function hoopFor(who) { return who === 'p' ? HOOPS.right : HOOPS.left; }
function ownHoop(who) { return who === 'p' ? HOOPS.left : HOOPS.right; }
function idealPower(p, h) {
  const d = Math.abs(h.x - p.x);
  return clamp(0.26 + d / 1250, 0.28, 0.96);
}
function halfDist(h) { return Math.abs(640 - h.x); }
function greenHalf(dist, h) {
  const half = halfDist(h);
  if (dist >= half) return 0;                 // 中线及以后：没有绿区
  if (dist <= THREE_DIST) return 0.11;        // 三分线内略宽
  const t = (dist - THREE_DIST) / (half - THREE_DIST);
  return 0.08 * (1 - t);                      // 三分线外越远越窄，到中线消失
}
function shotChance(dist, h, green) {
  if (dist >= halfDist(h)) return 0;          // 中线后 0
  if (dist <= THREE_DIST) return green ? 0.60 : 0.40;
  return green ? 0.40 : 0.10;
}
function flash(msg, sec = 1.2) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(flash._t);
  flash._t = setTimeout(() => el.classList.remove('show'), sec * 1000);
}
function addFx(type, x, y, dir = 1) {
  S.fx.push({ type, x, y, dir, born: performance.now(), dur: type === 'dunk' ? 0.55 : 0.36 });
  if (S.fx.length > 24) S.fx.shift();
}
function jump(p) {
  if (!p.onGround || S.mode !== 'play' || S.freeze > 0) return;
  p.vy = JUMP;
  p.onGround = false;
  addFx('dust', p.x, GROUND - 6, p.dir);
}

/* ── 开局 / 结束 ── */
function resetBodies() {
  Object.assign(P, { x: 320, y: GROUND, vx: 0, vy: 0, onGround: true, dir: 1, charge: 0, chargeDir: 1, charging: false, stealCD: 0, hitCD: 0, blockT: 0, hasBall: false, dribble: 0, anim: '', animT: 0, animDir: 1, landT: 0 });
  Object.assign(AI, { x: 960, y: GROUND, vx: 0, vy: 0, onGround: true, dir: -1, charge: 0, chargeDir: 1, charging: false, stealCD: 0, hitCD: 0, blockT: 0, aiCharge: 0, hasBall: false, dribble: 0, anim: '', animT: 0, animDir: 1, landT: 0 });
  Object.assign(ball, { x: 640, y: 250, vx: 0, vy: 0, heldBy: null, lastShooter: null, pickupCD: 0.5, shotZone: 'two', miss: false });
}
function resetMatchState() {
  S.mode = 'play';
  S.score = [0, 0];
  S.time = 120;
  S.shotClock = 10;
  S.overtime = 0;
  S.freeze = 0.9;
  S.afterScore = null;
  S.charging = null;
  S.shake = 0;
  S.winner = null;
  S.dunk = null;
  S.paused = false;
  S.fx = [];
  $('help').classList.add('hidden');
  resetBodies();
}
function startGame() {
  if (net) { try { net.close(); } catch (e) {} net = null; }
  netMode = null; isHost = false; mySlot = 0; peers = []; guestMove = 0;
  S.names = { left: '你', right: '电脑' };
  S.mySide = 'right';
  resetMatchState();
  $('menu').classList.add('hidden');
  $('online').classList.add('hidden');
  $('rooms').classList.add('hidden');
  $('lobby').classList.add('hidden');
  $('result').classList.add('hidden');
  $('again').style.display = '';
  $('quit').textContent = '返回校园';
  flash('跳球！', 1.0);
}
function endGame() {
  if (S.mode !== 'play') return;
  if (S.score[0] === S.score[1] && S.overtime < 1) {
    S.overtime++;
    S.time = 30;
    flash('平分，加时 30 秒！', 1.8);
    return;
  }
  S.mode = 'over';
  S.charging = null;
  P.charging = AI.charging = false;
  showResultPanel();
}
function showResultPanel() {
  const [a, b] = S.score;
  const guest = netMode === 'guest';
  const mine = guest ? b : a;
  const opp = guest ? a : b;
  S.winner = mine > opp ? 'p' : mine < opp ? 'ai' : 'draw';
  $('resTitle').textContent = mine > opp ? '你赢了！' : mine < opp ? '你输了' : '打平了';
  $('resBody').innerHTML = `最终比分　${S.names.left} ${a} : ${b} ${S.names.right}<br>` +
    (guest ? '等房主再开一局，或退出房间。' : (mine > opp ? '再赢一场？' : mine < opp ? '再来一局？' : '势均力敌。'));
  $('again').style.display = guest ? 'none' : '';
  $('quit').textContent = guest ? '退出房间' : '返回校园';
  $('result').classList.remove('hidden');
}
function showMenu() {
  S.mode = 'menu';
  S.dunk = null;
  S.paused = false;
  S.charging = null;
  for (const id of ['result', 'lobby', 'rooms', 'online']) $(id).classList.add('hidden');
  $('menu').classList.remove('hidden');
}
function leaveGame() {
  if (net) {
    try { net.send({ t: 'quit' }); } catch (e) {}
    try { net.close(); } catch (e) {}
    net = null; netMode = null; isHost = false; mySlot = 0; peers = []; guestMove = 0;
    showMenu();
    return;
  }
  if (window.parent !== window) {
    try { window.parent.postMessage({ px: 'bball-exit' }, '*'); } catch (e) {}
  } else showMenu();
}

/* ── 持球 / 抢断 / 投篮 ── */
function giveBall(who) {
  ball.heldBy = who;
  ball.lastShooter = null;
  ball.pickupCD = 0;
  ball.shotZone = 'two';
  ball.miss = false;
  P.hasBall = who === 'p';
  AI.hasBall = who === 'ai';
  S.shotClock = 10;
  const p = who === 'p' ? P : AI;
  ball.x = p.x + p.dir * 20;
  ball.y = p.y - 64;
  ball.vx = ball.vy = 0;
  S.charging = null;
  p.charge = 0;
  p.charging = false;
}
function knockLoose(from) {
  ball.heldBy = null;
  P.hasBall = AI.hasBall = false;
  ball.x = from.x;
  ball.y = from.y - 64;
  ball.vx = (from.x < 640 ? 1 : -1) * 260;
  ball.vy = -320;
  ball.pickupCD = 0.25;
  ball.lastShooter = null;
  S.charging = null;
  from.charging = false;
}
function trySteal(who) {
  const me = who === 'p' ? P : AI;
  const opp = who === 'p' ? AI : P;
  if (me.stealCD > 0 || S.freeze > 0 || S.mode !== 'play') return;
  me.stealCD = 0.9;
  me.blockT = 0.4;
  me.animDir = opp.x >= me.x ? 1 : -1;
  me.anim = me.onGround ? 'steal' : 'block';
  me.animT = 0.32;
  addFx(me.anim, me.x + me.animDir * 30, me.y - 58, me.animDir);
  if (ball.heldBy === opp.who && Math.abs(me.x - opp.x) < 62 && Math.abs(me.y - opp.y) < 100) {
    const chance = who === 'p' ? 0.62 : DIFF[S.difficulty].steal;
    if (Math.random() < chance) { knockLoose(opp); flash('抢断！', 1.0); }
    else flash('没断到', 0.7);
    return;
  }
  if (!ball.heldBy && Math.abs(ball.x - me.x) < 52 && Math.abs(ball.y - (me.y - 60)) < 70) {
    ball.vx *= -0.5;
    ball.vy = -240;
    ball.lastShooter = null;
    flash('碰到球！', 0.7);
  }
}
function startCharge(who) {
  if (ball.heldBy !== who || S.freeze > 0 || S.mode !== 'play') return;
  const p = who === 'p' ? P : AI;
  p.charging = true;
  p.charge = 0.08;
  p.chargeDir = 1;
  S.charging = who;
}
function releaseShot(who) {
  const p = who === 'p' ? P : AI;
  if (S.charging !== who) return;
  p.charging = false;
  S.charging = null;
  if (ball.heldBy !== who) { p.charge = 0; return; }
  if (!tryDunk(who)) shoot(who, p.charge, 0);
  p.charge = 0;
}
function tryDunk(who) {
  const p = who === 'p' ? P : AI;
  const h = hoopFor(who);
  if (S.dunk || S.freeze > 0 || S.mode !== 'play' || p.onGround) return false;
  if (Math.abs(p.x - h.x) < 150 && p.y < h.y + 150) {
    const dir = Math.sign(h.x - p.x) || p.dir;
    ball.heldBy = null;
    p.hasBall = false;
    ball.lastShooter = null;
    ball.vx = ball.vy = 0;
    ball.x = p.x + dir * 18;
    ball.y = p.y - 72;
    S.charging = null;
    p.charging = false;
    const def = who === 'p' ? AI : P;
    const front = (def.x - p.x) * dir > 0;
    const close = Math.abs(def.x - p.x) < 110 && Math.abs(def.y - p.y) < 140;
    const missChance = front && close ? ((def.blockT > 0 || !def.onGround) ? 0.68 : 0.46) : 0;
    S.dunk = {
      who, t: 0, h, dir,
      px: p.x, py: p.y, targetX: h.x - dir * 52,
      startBallX: ball.x, startBallY: ball.y,
      willMiss: Math.random() < missChance,
    };
    p.anim = 'dunk';
    p.animT = 0.6;
    addFx('dunk', h.x, h.y, dir);
    return true;
  }
  return false;
}

/* 扣篮动画：球先到筐上，再穿过网，最后才计分 */
function updateDunk(dt) {
  const d = S.dunk;
  const p = d.who === 'p' ? P : AI;
  d.t += dt;
  const move = Math.min(1, d.t / 0.22);
  p.x = d.px + (d.targetX - d.px) * move;
  p.y = d.py;
  p.vx = p.vy = 0;
  p.onGround = false;
  if (d.t < 0.22) {
    const u = d.t / 0.22;
    ball.x = d.startBallX + (d.h.x - d.startBallX) * u;
    ball.y = d.startBallY + (d.h.y - 16 - d.startBallY) * u;
  } else if (d.willMiss) {
    const u = Math.min(1, (d.t - 0.22) / 0.26);
    ball.x = d.h.x + d.dir * (6 + 12 * u);
    ball.y = d.h.y - 12 + 18 * u;
  } else {
    const u = Math.min(1, (d.t - 0.22) / 0.26);
    ball.x = d.h.x;
    ball.y = d.h.y - 16 + 52 * u;
  }
  if (d.t >= 0.48) {
    S.dunk = null;
    if (d.willMiss) {
      // 被前方近处的人干扰，扣飞：球从筐沿弹出，不判分
      ball.heldBy = null;
      P.hasBall = AI.hasBall = false;
      ball.x = d.h.x - d.dir * 8;
      ball.y = d.h.y - 6;
      ball.vx = -d.dir * (210 + Math.random() * 80);
      ball.vy = -260;
      ball.pickupCD = 0.4;
      ball.miss = true;
      ball.lastShooter = null;
      S.shake = 0.3;
      addFx('rim', d.h.x, d.h.y, -d.dir);
      flash('被干扰，扣飞了！', 1.3);
      return;
    }
    scoreBasket(d.who, 2, '扣篮！');
  }
}
function shoot(who, power, errExtra) {
  const p = who === 'p' ? P : AI;
  const h = hoopFor(who);
  const dist = Math.abs(h.x - p.x);
  const ideal = idealPower(p, h);
  const dir = Math.sign(h.x - p.x) || p.dir;
  let aimX;
  if (who === 'p' || netMode === 'host') {
    // 玩家按“距离 + 是否在绿区”结算概率，绿区只是提高命中率，不是必进
    const raw = power - ideal;
    const gh = greenHalf(dist, h);
    const green = gh > 0 && Math.abs(power - ideal) <= gh;
    const chance = shotChance(dist, h, green);
    const made = Math.random() < chance;
    if (made) aimX = h.x + (Math.random() * 2 - 1) * 5;
    else {
      // 打铁也要打在筐上：短了打前沿、长了打后沿/篮板，绿区失手打筐边
      const off = 26 + Math.random() * 4;
      if (raw < -0.03) aimX = h.x - dir * off;
      else if (raw > 0.03) aimX = h.x + dir * off;
      else aimX = h.x + (Math.random() < 0.5 ? -1 : 1) * off;
    }
    ball.miss = !made;
    if (dist >= halfDist(h)) flash(who === 'p' ? '半场外出手，太难了' : '对手半场外出手', 0.8);
    else flash((who === 'p' ? '' : '对手') + (green ? '绿区出手' : '没进绿区'), 0.65);
  } else {
    const raw = (power - ideal) + (errExtra || 0);
    aimX = h.x + dir * raw * 330;
    ball.miss = false;
  }
  const startX = p.x + dir * 18;
  const startY = p.y - 72;
  const t = 0.92 + Math.min(0.22, dist / 2600);
  const vx = (aimX - startX) / t;
  const vy = (h.y - 26 - startY - 0.5 * BALL_G * t * t) / t;
  ball.heldBy = null;
  p.hasBall = false;
  ball.lastShooter = who;
  ball.x = startX;
  ball.y = startY;
  ball.vx = vx;
  ball.vy = vy;
  ball.pickupCD = 0.5;
  ball.shotZone = dist > THREE_DIST ? 'three' : 'two';
  S.charging = null;
  p.charging = false;
  p.anim = 'shoot';
  p.animT = 0.32;
}

/* ── 计分 ── */
function scoreBasket(side, pts, label) {
  if (S.mode !== 'play') return;
  S.score[side === 'p' ? 0 : 1] += pts;
  S.shake = 0.4;
  S.dunk = null;
  S.freeze = 1.35;
  S.afterScore = side === 'p' ? 'ai' : 'p';
  S.charging = null;
  P.charging = AI.charging = false;
  ball.heldBy = null;
  P.hasBall = AI.hasBall = false;
  ball.x = 640; ball.y = -200; ball.vx = ball.vy = 0;
  ball.lastShooter = null;
  ball.pickupCD = 1;
  if (side === 'p') { P.x = 360; P.dir = 1; AI.x = 1040; AI.dir = -1; }
  else { P.x = 240; P.dir = 1; AI.x = 920; AI.dir = -1; }
  for (const p of [P, AI]) { p.y = GROUND; p.vx = p.vy = 0; p.onGround = true; }
  flash(label || (pts === 3 ? '三分命中！' : '进球！'), 1.2);
  if (S.score[0] >= 11 || S.score[1] >= 11) S.freeze = 1.7;
}
function turnover() {
  const to = ball.heldBy === 'p' ? 'ai' : ball.heldBy === 'ai' ? 'p' : (Math.abs(P.x - 640) < Math.abs(AI.x - 640) ? 'ai' : 'p');
  ball.heldBy = null;
  P.hasBall = AI.hasBall = false;
  ball.x = 640; ball.y = 300; ball.vx = 0; ball.vy = 0; ball.lastShooter = null;
  S.shotClock = 10;
  flash('进攻超时，交换球权', 1.5);
  // 直接把球交给对方，避免全场再抢一次
  giveBall(to);
}

/* ── 每帧更新 ── */
function update(dt) {
  if (S.mode !== 'play' || S.paused) return;
  if (netMode === 'guest') {
    const left = keys.KeyA || keys.ArrowLeft;
    const right = keys.KeyD || keys.ArrowRight;
    const want = ((right ? 1 : 0) - (left ? 1 : 0)) * SPEED * (AI.charging ? 0.45 : 1);
    AI.vx += (want - AI.vx) * Math.min(1, dt * 13);
    AI.x = clamp(AI.x + AI.vx * dt, 110, 1170);
    if (left) AI.dir = -1;
    if (right) AI.dir = 1;
    return;
  }
  S.shake = Math.max(0, S.shake - dt);
  S.time -= dt;
  if (S.time <= 0) { S.time = 0; endGame(); return; }

  if (S.dunk) { updateDunk(dt); return; }

  if (S.freeze > 0) {
    S.freeze -= dt;
    if (S.freeze <= 0) {
      S.freeze = 0;
      if (S.afterScore) {
        const who = S.afterScore;
        S.afterScore = null;
        if (S.score[0] >= 11 || S.score[1] >= 11) { endGame(); return; }
        giveBall(who);
        flash(who === 'p' ? '你发球' : '电脑发球', 0.8);
      }
    }
    return;
  }

  if (S.charging) {
    const p = S.charging === 'p' ? P : AI;
    p.charge = Math.min(1, p.charge + dt / 0.8);
  }

  const left = keys.KeyA || keys.ArrowLeft;
  const right = keys.KeyD || keys.ArrowRight;
  moveBody(P, left, right, dt, S.charging === 'p' ? 0.45 : 1);
  if (netMode === 'host') moveBody(AI, guestMove < 0, guestMove > 0, dt, AI.charging ? 0.45 : 1);
  else aiTick(dt);
  resolveBodies();

  if (ball.heldBy) {
    const p = ball.heldBy === 'p' ? P : AI;
    const dribbling = p.onGround && !p.charging;
    if (dribbling) {
      const bounce = Math.abs(Math.sin(p.dribble));
      ball.x = p.x + p.dir * (24 + 5 * Math.cos(p.dribble));
      ball.y = p.y - (18 + 50 * bounce);
    } else {
      ball.x = p.x + p.dir * 20;
      ball.y = p.y - (p.charging ? 78 : 64);
    }
    ball.vx = ball.vy = 0;
    S.shotClock -= dt;
    if (S.shotClock <= 0) { S.shotClock = 0; turnover(); }
  } else {
    updateBall(dt);
  }
  S.time = Math.max(0, S.time);
  if (S.time <= 0) endGame();
}

function moveBody(p, left, right, dt, mult = 1) {
  const want = ((right ? 1 : 0) - (left ? 1 : 0)) * SPEED * mult;
  const k = p.onGround ? 13 : 6;
  p.vx += (want - p.vx) * Math.min(1, dt * k);
  p.x = clamp(p.x + p.vx * dt, 110, 1170);
  p.vy += GRAV * dt;
  p.y += p.vy * dt;
  if (p.y >= GROUND) {
    if (p.vy > 520) {
      p.landT = 0.16;
      addFx('dust', p.x, GROUND - 6, p.dir);
    }
    p.y = GROUND; p.vy = 0; p.onGround = true;
  } else p.onGround = false;
  if (left) p.dir = -1;
  if (right) p.dir = 1;
  p.stealCD = Math.max(0, p.stealCD - dt);
  p.hitCD = Math.max(0, p.hitCD - dt);
  p.blockT = Math.max(0, p.blockT - dt);
  p.animT = Math.max(0, p.animT - dt);
  if (!p.animT) p.anim = '';
  p.landT = Math.max(0, p.landT - dt);
  if (p.hasBall && p.onGround) p.dribble += dt * (Math.abs(p.vx) > 25 ? 13 : 9);
  else p.dribble += dt * 2;
}

function resolveBodies() {
  if (Math.abs(P.y - AI.y) < 90) {
    const gap = Math.abs(P.x - AI.x);
    const min = 46;
    if (gap < min) {
      const dir = P.x <= AI.x ? -1 : 1;
      const push = (min - gap) / 2;
      P.x = clamp(P.x + dir * push, 110, 1170);
      AI.x = clamp(AI.x - dir * push, 110, 1170);
    }
  }
}

function updateBall(dt) {
  const prevY = ball.y;
  ball.vy += BALL_G * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.pickupCD = Math.max(0, ball.pickupCD - dt);

  if (ball.x < 92) { ball.x = 92; ball.vx = Math.abs(ball.vx) * 0.6; }
  if (ball.x > 1188) { ball.x = 1188; ball.vx = -Math.abs(ball.vx) * 0.6; }
  if (ball.y < 40) { ball.y = 40; ball.vy = Math.abs(ball.vy) * 0.5; }
  if (ball.y > GROUND - ball.r) {
    ball.y = GROUND - ball.r;
    ball.vy = -Math.abs(ball.vy) * 0.55;
    ball.vx *= 0.86;
    if (Math.abs(ball.vy) < 70) ball.vy = 0;
  }

  for (const [side, h] of [['p', HOOPS.right], ['ai', HOOPS.left]]) {
    // 从上方穿过篮筐 → 得分
    if (ball.vy > 0 && prevY < h.y - 2 && ball.y >= h.y - 2 && Math.abs(ball.x - h.x) < 30 && ball.lastShooter && !ball.miss) {
      scoreBasket(side, ball.shotZone === 'three' ? 3 : 2);
      return;
    }
    // 篮筐边缘：球心正对筐口且在下落时放过去，别在筐沿上提前弹走
    if (Math.abs(ball.x - h.x) < 30 && Math.abs(ball.y - h.y) < 9) {
      const droppingIn = ball.vy > 0 && Math.abs(ball.x - h.x) < 24;
      if (!droppingIn) {
        ball.vy = -Math.abs(ball.vy) * 0.5 - 70;
        ball.vx += (ball.x < h.x ? -1 : 1) * 110;
        addFx('rim', ball.x, ball.y, ball.x < h.x ? -1 : 1);
        S.shake = Math.max(S.shake, 0.12);
      }
    }
    // 篮板
    if (Math.abs(ball.y - (h.y - 40)) < 62) {
      const nearBoard = h.x < 640 ? ball.x < h.backX + 10 && ball.x > h.backX - 10 && ball.vx < 0
        : ball.x > h.backX - 10 && ball.x < h.backX + 10 && ball.vx > 0;
      if (nearBoard) { ball.vx *= -0.65; addFx('rim', ball.x, ball.y, ball.x < h.x ? -1 : 1); }
    }
  }

  // 盖帽：球在上升段经过防守人头顶
  for (const [who, p] of [['p', P], ['ai', AI]]) {
    const canBlock = p.blockT > 0;
    if (ball.lastShooter && ball.lastShooter !== who && p.hitCD <= 0 && canBlock &&
        Math.abs(ball.x - p.x) < 44 && ball.y > p.y - 140 && ball.y < p.y - 8 && ball.vy < 0) {
      ball.vy = Math.abs(ball.vy) * 0.4;
      ball.vx *= -0.55;
      ball.lastShooter = null;
      p.hitCD = 0.8;
      p.anim = 'block';
      p.animT = 0.45;
      addFx('block', ball.x, ball.y, p.dir);
      flash('盖帽！', 1.0);
      break;
    }
  }

  if (ball.pickupCD <= 0) {
    for (const [who, p] of [['p', P], ['ai', AI]]) {
      // 投篮上升段速度很快，不能站着“捡”下来；只有落下的球/篮板球能接
      const reach = p.onGround ? 82 : 135;
      const catchable = ball.vy > -260;
      const oppShot = ball.lastShooter && ball.lastShooter !== who;
      // 空中不按盖帽/抢断，不能自动把对手的球“吸”下来
      if (!p.onGround && oppShot && p.blockT <= 0) continue;
      if (catchable && Math.abs(ball.x - p.x) < 46 && ball.y > p.y - reach && ball.y < p.y + 10) {
        giveBall(who);
        flash(who === 'p' ? '你拿到球' : (netMode ? '对手拿到球' : '电脑拿到球'), 0.6);
        break;
      }
    }
  }
}

function aiTick(dt) {
  const d = DIFF[S.difficulty];
  AI.stealCD = Math.max(0, AI.stealCD - dt);
  AI.hitCD = Math.max(0, AI.hitCD - dt);

  if (ball.heldBy === 'ai') {
    const h = HOOPS.left;
    const dist = Math.abs(h.x - AI.x);
    if (!AI.onGround && dist < 155 && AI.y < h.y + 150) {
      if (tryDunk('ai')) return;
    }
    if (dist > 320) {
      moveBody(AI, true, false, dt, d.speed / SPEED);
      AI.aiCharge = 0;
    } else {
      moveBody(AI, dist > 150, false, dt, (d.speed / SPEED) * 0.5);
      AI.aiCharge += dt;
      if (AI.onGround && dist < 150) jump(AI);
      if (AI.aiCharge > d.delay) {
        const ideal = idealPower(AI, h);
        const err = (Math.random() * 2 - 1) * d.err;
        shoot('ai', clamp(ideal + err, 0.12, 1), 0);
        AI.aiCharge = 0;
      }
    }
    return;
  }

  if (ball.heldBy === 'p') {
    const own = HOOPS.right;
    const guard = clamp(P.x + (P.x < own.x ? 78 : -78), 140, 1140);
    moveBody(AI, guard < AI.x - 8, guard > AI.x + 8, dt, d.speed / SPEED);
    if (Math.abs(P.x - AI.x) < 96 && P.y < GROUND - 40 && AI.onGround && Math.random() < 0.06) { jump(AI); AI.blockT = 0.5; }
    if (Math.abs(P.x - AI.x) < 58 && AI.onGround) trySteal('ai');
    return;
  }

  // 无球：追球
  const dx = ball.x - AI.x;
  if (Math.abs(dx) > 24) moveBody(AI, dx < 0, dx > 0, dt, d.speed / SPEED);
  else AI.vx *= 0.8;
  if (ball.y < GROUND - 130 && Math.abs(dx) < 70 && AI.onGround && ball.vy > 0) jump(AI);
}

/* ── 联机：房主权威，队友只发输入、收快照 ── */
function sendIn(obj) {
  inSent++;
  if (net && net.open) net.send({ t: 'in', s: obj });
}
function hostName() {
  const p = peers.find((x) => x.slot === 1);
  return (p && p.name) || (isHost ? myName : '房主');
}
function guestName() {
  const p = peers.find((x) => x.slot === 2);
  return (p && p.name) || '';
}
function renderLobby() {
  const h = hostName();
  const g = guestName();
  $('seatName1').textContent = h || '---';
  $('seatName2').textContent = g || '等待加入…';
  $('lobbyRoom').textContent = roomCode || '---';
  $('lobbyStart').style.display = isHost ? '' : 'none';
  $('lobbyStart').disabled = !g;
  $('lobbyHint').textContent = isHost
    ? (g ? '人齐了，点开始比赛' : '把房间码告诉队友，等他加入')
    : (g === myName ? '等房主开始…' : '等待房主开始…');
}
function closeNet() {
  snapTarget = null;
  simAcc = 0;
  if (!net) { netMode = null; return; }
  const n = net;
  net = null;
  try { n.send({ t: 'quit' }); } catch (e) {}
  try { n.close(); } catch (e) {}
  netMode = null; isHost = false; mySlot = 0; peers = []; guestMove = 0;
}
function netClosed() {
  snapTarget = null;
  if (!net) return;
  net = null; netMode = null; isHost = false; mySlot = 0; peers = []; guestMove = 0;
  flash('连接断开', 1.5);
  showMenu();
}
function netMsg(m) {
  if (m.t === 'welcome') {
    mySlot = m.slot;
    peers = m.peers || [];
    roomCode = m.room;
    isHost = mySlot === 1;
    $('lobbyRoom').textContent = roomCode;
    renderLobby();
  } else if (m.t === 'peer') {
    peers = m.peers || [];
    renderLobby();
    if (isHost && S.mode === 'play') sendSnap();
  } else if (m.t === 'start') {
    $('lobby').classList.add('hidden');
    if (mySlot === 1) startOnlineHost();
    else startGuestMatch();
  } else if (m.t === 'in' && netMode === 'host') {
    inGot++;
    const s = m.s || {};
    if (typeof s.move === 'number') guestMove = s.move;
    if (s.jump) jump(AI);
    if (s.steal) trySteal('ai');
    if (s.shoot === 'down') startCharge('ai');
    else if (s.shoot === 'up') releaseShot('ai');
    sendSnap();
  } else if (m.t === 'st' && netMode === 'guest') {
    applySnap(m.s);
  } else if (m.t === 'closed') {
    closeNet();
    flash(m.reason || '对手离开了', 1.8);
    showMenu();
  } else if (m.t === 'err') {
    flash(m.msg || '房间不可用', 1.8);
    closeNet();
    showMenu();
  }
}
function startOnlineHost() {
  netMode = 'host';
  simAcc = 0;
  isHost = true;
  S.names = { left: myName, right: guestName() || '挑战者' };
  S.mySide = 'right';
  resetMatchState();
  for (const id of ['menu', 'online', 'rooms', 'lobby', 'result']) $(id).classList.add('hidden');
  $('again').style.display = '';
  $('quit').textContent = '返回校园';
  flash('跳球！', 1.0);
  sendSnap();
}
function startGuestMatch() {
  netMode = 'guest';
  snapTarget = null;
  simAcc = 0;
  S.names = { left: hostName() || '房主', right: myName };
  S.mySide = 'left';
  S.mode = 'play';
  S.score = [0, 0];
  S.time = 120;
  S.shotClock = 10;
  S.freeze = 0;
  S.afterScore = null;
  S.dunk = null;
  S.paused = false;
  S.charging = null;
  S.fx = [];
  for (const id of ['menu', 'online', 'rooms', 'lobby', 'result']) $(id).classList.add('hidden');
  $('again').style.display = 'none';
  $('quit').textContent = '退出房间';
  flash('比赛开始！', 1.0);
}
function packBody(p) {
  return {
    x: p.x, y: p.y, vx: p.vx, vy: p.vy, onGround: p.onGround, dir: p.dir,
    charge: p.charge, charging: p.charging, hasBall: p.hasBall,
    anim: p.anim, animT: p.animT, animDir: p.animDir, landT: p.landT, dribble: p.dribble,
  };
}
function sendSnap() {
  if (!net || !net.open || netMode !== 'host') return;
  net.send({
    t: 'st',
    s: {
      P: packBody(P), A: packBody(AI),
      ball: { x: ball.x, y: ball.y, vx: ball.vx, vy: ball.vy, heldBy: ball.heldBy },
      score: S.score.slice(), time: S.time, shotClock: S.shotClock,
      freeze: S.freeze, mode: S.mode, shake: S.shake,
      dunk: S.dunk ? { who: S.dunk.who } : null,
    },
  });
  snapSent++;
}
function applySnap(s) {
  if (!s) return;
  snapGot++;
  if (!snapTarget) {
    Object.assign(P, s.P);
    Object.assign(AI, s.A);
    if (s.ball) {
      ball.x = s.ball.x; ball.y = s.ball.y;
      ball.vx = s.ball.vx || 0; ball.vy = s.ball.vy || 0;
      ball.heldBy = s.ball.heldBy;
    }
  }
  snapTarget = s;
  S.score = s.score || S.score;
  S.time = s.time ?? S.time;
  S.shotClock = s.shotClock ?? S.shotClock;
  S.freeze = s.freeze ?? 0;
  S.shake = s.shake || 0;
  S.dunk = s.dunk ? { who: s.dunk.who } : null;
  if (s.mode === 'over') {
    if (S.mode !== 'over') { S.mode = 'over'; showResultPanel(); }
  } else {
    S.mode = 'play';
  }
}
function smoothGuest(dt) {
  if (netMode !== 'guest' || !snapTarget) return;
  const k = 1 - Math.exp(-dt * 30);
  const kb = 1 - Math.exp(-dt * 50);
  const kOwn = 1 - Math.exp(-dt * 6);
  const pull = (b, t, own) => {
    if (!t) return;
    const dx = t.x - b.x, dy = t.y - b.y;
    if (Math.abs(dx) > 160 || Math.abs(dy) > 160) { b.x = t.x; b.y = t.y; }
    else { b.x += dx * (own ? kOwn : k); b.y += dy * k; }
    if (!own) b.vx = t.vx;
    b.vy = t.vy;
    b.onGround = t.onGround; b.dir = t.dir;
    b.charge = t.charge; b.charging = t.charging; b.hasBall = t.hasBall;
    b.anim = t.anim; b.animT = t.animT; b.animDir = t.animDir;
    b.landT = t.landT; b.dribble = t.dribble;
  };
  pull(P, snapTarget.P, false);
  pull(AI, snapTarget.A, true);
  if (snapTarget.ball) {
    const tb = snapTarget.ball;
    const dx = tb.x - ball.x, dy = tb.y - ball.y;
    if (Math.abs(dx) > 180 || Math.abs(dy) > 180) { ball.x = tb.x; ball.y = tb.y; }
    else {
      ball.x += dx * kb + (tb.vx || 0) * dt * 0.5;
      ball.y += dy * kb + (tb.vy || 0) * dt * 0.5;
    }
    ball.vx = tb.vx || 0; ball.vy = tb.vy || 0;
    ball.heldBy = tb.heldBy;
  }
}
function connectRoom(host, roomArg) {
  roomCode = String(roomArg || ($('inpRoom').value || '101')).trim().slice(0, 3) || '101';
  $('inpRoom').value = roomCode;
  myName = (($('inpNick').value || '玩家').trim().slice(0, 6)) || '玩家';
  isHost = host;
  mySlot = 0;
  peers = [];
  $('online').classList.add('hidden');
  $('rooms').classList.add('hidden');
  $('menu').classList.add('hidden');
  $('lobby').classList.remove('hidden');
  $('lobbyRoom').textContent = roomCode;
  $('lobbyHint').textContent = '连接中…';
  net = connect({
    url: WS_URL, room: roomCode, name: myName,
    onOpen: () => { $('lobbyHint').textContent = '已连上，等待对手…'; },
    onMsg: netMsg,
    onClose: netClosed,
  });
  if (!net) {
    $('lobby').classList.add('hidden');
    $('online').classList.remove('hidden');
    $('netHint').textContent = '连接失败：请刷新页面后重试';
    return;
  }
}
function showOnlinePanel() {
  closeNet();
  $('menu').classList.add('hidden');
  $('rooms').classList.add('hidden');
  $('lobby').classList.add('hidden');
  $('online').classList.remove('hidden');
  $('netHint').textContent = '房间码由房主定；加入会自动列出当前开着的房间。';
}
function closeRooms(showOnline = true) {
  $('rooms').classList.add('hidden');
  if (roomsSock) { try { roomsSock.close(); } catch (e) {} roomsSock = null; }
  if (showOnline) $('online').classList.remove('hidden');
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
      roomCode = r.room;
      closeRooms(false);
      connectRoom(false, r.room);
    };
    box.appendChild(b);
  }
  $('roomsHint').textContent = '点一个房间加入；列表会实时更新';
}
function openRooms() {
  $('online').classList.add('hidden');
  $('rooms').classList.remove('hidden');
  $('roomRows').innerHTML = '';
  $('roomsHint').textContent = '正在获取房间…';
  if (roomsSock) { try { roomsSock.close(); } catch (e) {} }
  roomsSock = listRooms(renderRooms, (msg) => { if (msg) $('roomsHint').textContent = String(msg); });
}

/* ── 输入 ── */
const keys = {};
const inputSources = new Map();
function moveValue() {
  return ((keys.KeyD || keys.ArrowRight) ? 1 : 0) - ((keys.KeyA || keys.ArrowLeft) ? 1 : 0);
}
function guestKey(e) {
  if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) sendIn({ move: moveValue() });
  else if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') sendIn({ jump: 1 });
  else if (e.code === 'KeyJ') sendIn({ shoot: 'down' });
  else if (e.code === 'KeyK') sendIn({ steal: 1 });
}
function pressGameKey(e, source = 'keyboard') {
  if (['KeyA', 'KeyD', 'KeyW', 'KeyJ', 'KeyK', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  if (S.mode !== 'play') return;
  const sources = inputSources.get(e.code) || new Set();
  const wasDown = sources.size > 0;
  sources.add(source); inputSources.set(e.code, sources);
  keys[e.code] = true;
  if (wasDown) return;
  if (e.code === 'KeyH') { toggleHelp(); return; }
  if (S.paused || S.dunk) return;
  if (netMode === 'guest') { guestKey(e); return; }
  if (e.code === 'KeyW' || e.code === 'ArrowUp' || e.code === 'Space') jump(P);
  if (e.code === 'KeyJ') startCharge('p');
  if (e.code === 'KeyK') trySteal('p');
}
function releaseGameKey(e, source = 'keyboard') {
  const sources = inputSources.get(e.code);
  if (sources) { sources.delete(source); if (sources.size) return; }
  inputSources.delete(e.code);
  keys[e.code] = false;
  if (netMode === 'guest') {
    if (['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'].includes(e.code)) sendIn({ move: moveValue() });
    if (e.code === 'KeyJ') sendIn({ shoot: 'up' });
    return;
  }
  if (e.code === 'KeyJ') releaseShot('p');
}
addEventListener('keydown', e => pressGameKey(e));
addEventListener('keyup', e => releaseGameKey(e));
addEventListener('blur', () => {
  inputSources.clear();
  for (const k in keys) keys[k] = false;
  if (netMode === 'guest') { sendIn({ move: 0 }); sendIn({ shoot: 'up' }); }
  else releaseShot('p');
});

function toggleHelp() {
  const el = $('help');
  if (el.classList.contains('hidden')) {
    el.classList.remove('hidden');
    if (S.mode === 'play') S.paused = true;
  } else {
    el.classList.add('hidden');
    if (S.mode === 'play') S.paused = false;
  }
}
$('helpClose').onclick = () => {
  $('help').classList.add('hidden');
  if (S.mode === 'play') S.paused = false;
};

$('start').onclick = startGame;
$('onlineBtn').onclick = showOnlinePanel;
$('hostBtn').onclick = () => connectRoom(true);
$('joinBtn').onclick = openRooms;
const inviteRoom = new URLSearchParams(location.search).get('room');
if (inviteRoom && /^[A-Za-z0-9_-]{2,3}$/.test(inviteRoom)) connectRoom(false, inviteRoom);
$('onlineBack').onclick = () => { closeNet(); $('online').classList.add('hidden'); $('menu').classList.remove('hidden'); };
$('roomsClose').onclick = () => closeRooms(true);
$('lobbyStart').onclick = () => {
  if (!isHost) return;
  if (!peers.some((p) => p.slot === 2)) { flash('还在等对手加入', 1.2); return; }
  $('lobbyStart').disabled = true;
  if (net && net.open) net.send({ t: 'start' });
};
$('lobbyExit').onclick = () => {
  closeNet();
  $('lobby').classList.add('hidden');
  $('online').classList.remove('hidden');
};
$('again').onclick = () => {
  if (netMode === 'host') {
    $('result').classList.add('hidden');
    if (net && net.open) net.send({ t: 'start' });
  } else if (netMode !== 'guest') startGame();
};
$('exit').onclick = leaveGame;
$('quit').onclick = leaveGame;
document.querySelectorAll('#diff button').forEach((b) => {
  b.onclick = () => {
    S.difficulty = b.dataset.d;
    document.querySelectorAll('#diff button').forEach((x) => x.classList.toggle('sel', x === b));
  };
});

/* ── 绘制 ── */
function draw() {
  ctx.save();
  if (S.shake > 0) ctx.translate((Math.random() - 0.5) * 10 * S.shake, (Math.random() - 0.5) * 8 * S.shake);
  drawCourt();
  drawHoop(HOOPS.left, 'left');
  drawHoop(HOOPS.right, 'right');
  drawGuy(AI, '#c0392b', true);
  drawGuy(P, '#4874cb', false);
  drawBall();
  drawFx();
  if (P.charging) drawMeter(P, 'p');
  if (AI.charging) drawMeter(AI, 'ai');
  drawHud();
  ctx.restore();
}

function drawCourt() {
  ctx.fillStyle = '#1b2430';
  ctx.fillRect(0, 0, W, H);
  // 远处看台 / 围网
  ctx.fillStyle = '#25303c';
  ctx.fillRect(0, 0, W, 210);
  for (let x = 0; x < W; x += 46) {
    ctx.fillStyle = x % 92 ? '#2c3947' : '#324150';
    ctx.fillRect(x + 4, 34, 34, 120);
  }
  ctx.fillStyle = 'rgba(159,180,208,.14)';
  for (let x = 0; x < W; x += 32) ctx.fillRect(x, 150, 2, 100);
  for (let y = 160; y < 260; y += 22) ctx.fillRect(0, y, W, 2);
  // 场地
  ctx.fillStyle = '#2d6f96';
  ctx.fillRect(0, GROUND, W, H - GROUND);
  ctx.fillStyle = '#276380';
  for (let y = GROUND; y < H; y += 24) ctx.fillRect(0, y, W, 2);
  for (let x = 0; x < W; x += 24) ctx.fillRect(x, GROUND, 2, H - GROUND);
  // 线
  ctx.fillStyle = '#e9e5d8';
  ctx.fillRect(0, GROUND - 4, W, 4);
  ctx.fillRect(640, GROUND, 4, H - GROUND);
  ctx.fillRect(90, GROUND - 120, 4, 120);
  ctx.fillRect(1186, GROUND - 120, 4, 120);
  // 三分线标记（横版只能画一条竖虚线）
  ctx.fillStyle = 'rgba(233,229,216,.75)';
  for (let y = GROUND - 120; y < GROUND; y += 14) {
    ctx.fillRect(HOOPS.left.x + THREE_DIST, y, 4, 8);
    ctx.fillRect(HOOPS.right.x - THREE_DIST, y, 4, 8);
  }
  // 禁区
  ctx.strokeStyle = 'rgba(233,229,216,.6)';
  ctx.lineWidth = 3;
  ctx.strokeRect(90, GROUND - 170, 190, 170);
  ctx.strokeRect(1000, GROUND - 170, 190, 170);
  // 场边广告
  ctx.fillStyle = '#20262f';
  ctx.fillRect(220, GROUND + 30, 260, 22);
  ctx.fillRect(800, GROUND + 30, 260, 22);
  ctx.fillStyle = '#ffd76e';
  ctx.font = "bold 14px 'Courier New', monospace";
  ctx.textAlign = 'center';
  ctx.fillText('BJTU · 1v1', 350, GROUND + 46);
  ctx.fillText('像素校园', 930, GROUND + 46);
  ctx.textAlign = 'left';
}

function drawHoop(h, side) {
  const dir = side === 'left' ? 1 : -1;
  ctx.fillStyle = '#39404d';
  ctx.fillRect(h.poleX - 6, h.y - 150, 12, GROUND - (h.y - 150));
  ctx.fillRect(h.poleX - 6, h.y - 150, dir * 40, 8);
  ctx.fillStyle = '#e9e5d8';
  ctx.fillRect(h.backX - 8, h.y - 120, 16, 120);
  ctx.strokeStyle = '#20262f';
  ctx.lineWidth = 3;
  ctx.strokeRect(h.backX - 8, h.y - 120, 16, 120);
  ctx.strokeStyle = '#ee822f';
  ctx.lineWidth = 2;
  ctx.strokeRect(h.backX - 6, h.y - 68, 12, 28);
  ctx.fillStyle = '#ee822f';
  const rimX = h.x - 22;
  ctx.fillRect(rimX, h.y - 4, 44, 5);
  ctx.font = "bold 12px 'Courier New', monospace";
  ctx.textAlign = 'center';
  const mine = side === S.mySide;
  ctx.fillStyle = mine ? '#a8c4f0' : '#e8a0a0';
  ctx.fillText(mine ? '你的篮筐' : (netMode ? '对手篮筐' : '电脑篮筐'), h.x, h.y - 132);
  ctx.textAlign = 'left';
  // 网
  ctx.strokeStyle = 'rgba(233,229,216,.8)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= 4; i++) {
    const x = rimX + i * 11;
    ctx.beginPath(); ctx.moveTo(x, h.y); ctx.lineTo(x + (h.x - x) * 0.35, h.y + 34); ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(rimX, h.y + 34); ctx.lineTo(rimX + 44, h.y + 34); ctx.stroke();
}

function drawGuy(p, jersey, isAi) {
  const x = Math.round(p.x), y = Math.round(p.y);
  ctx.save();
  ctx.fillStyle = 'rgba(8,12,18,.35)';
  ctx.beginPath(); ctx.ellipse(x, GROUND + 5, 22, 6, 0, 0, 7); ctx.fill();
  ctx.translate(x, y);
  ctx.scale(p.dir, p.landT > 0 ? 1 - p.landT * 1.2 : 1);

  const t = performance.now() / 1000;
  const running = p.onGround && Math.abs(p.vx) > 25;
  const dunking = S.dunk && S.dunk.who === p.who;
  const pose = dunking ? 'dunk' : p.anim === 'shoot' ? 'shoot' : p.charging ? 'charge'
    : p.anim === 'steal' ? 'steal' : p.anim === 'block' ? 'block'
    : !p.onGround ? 'jump' : p.hasBall ? 'dribble' : 'normal';
  const ph = running ? Math.sin(t * 15) * 8 : 0;
  const lbx = p.hasBall ? (ball.x - p.x) * p.dir : 0;
  const lby = p.hasBall ? ball.y - p.y : -64;
  const lunge = pose === 'steal' ? 7 : 0;
  ctx.translate(lunge, 0);

  const limb = (sx, sy, mx, my, ex, ey, w, color) => {
    ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my); ctx.lineTo(ex, ey); ctx.stroke();
  };
  const shoe = (fx, fy) => { ctx.fillStyle = '#20262f'; ctx.fillRect(fx - 5, fy - 3, 12, 6); };
  const arm = (far) => {
    ctx.strokeStyle = far ? '#c99a76' : '#e0ae87';
    ctx.lineWidth = 6; ctx.lineCap = 'round';
    let sx = far ? -9 : 9, sy = -64, mx, my, hx, hy;
    if (pose === 'dribble' && !far) {
      mx = far ? -16 : 16; my = -52; hx = lbx; hy = lby + 3;
    } else if (pose === 'charge') {
      mx = far ? -2 : 16; my = far ? -76 : -74; hx = far ? 7 : 19; hy = far ? -82 : -80;
    } else if (pose === 'shoot') {
      mx = far ? 0 : 16; my = far ? -78 : -82; hx = far ? 7 : 22; hy = far ? -90 : -100;
    } else if (pose === 'steal') {
      mx = far ? -16 : 20; my = far ? -54 : -62; hx = far ? -24 : 34; hy = far ? -46 : -58;
    } else if (pose === 'block') {
      mx = far ? -14 : 14; my = -84; hx = far ? -10 : 10; hy = -102;
    } else if (pose === 'dunk') {
      mx = far ? -16 : 18; my = far ? -72 : -84; hx = far ? -20 : 30; hy = far ? -60 : -102;
    } else if (pose === 'jump') {
      mx = far ? -13 : 13; my = -82; hx = far ? -9 : 9; hy = -96;
    } else {
      const sw = far ? -ph : ph;
      mx = sx + sw * 0.35; my = -52; hx = sx + sw * 0.8; hy = -38;
    }
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(mx, my); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.fillStyle = far ? '#c99a76' : '#e0ae87';
    ctx.beginPath(); ctx.arc(hx, hy, 3.5, 0, 7); ctx.fill();
  };

  // 远侧手臂
  arm(true);

  // 腿
  const pant = '#252d3a';
  if (pose === 'jump' || pose === 'block') {
    limb(-6, -38, -14, -26, -4, -18, 9, pant); shoe(-4, -18);
    limb(6, -38, 15, -30, 7, -20, 9, pant); shoe(7, -20);
  } else if (pose === 'dunk') {
    limb(-6, -40, -16, -30, -18, -16, 9, pant); shoe(-18, -16);
    limb(6, -40, 18, -28, 16, -14, 9, pant); shoe(16, -14);
  } else if (pose === 'steal') {
    limb(-5, -38, -12, -20, -16, -3, 9, pant); shoe(-16, -3);
    limb(6, -38, 18, -20, 26, -3, 9, pant); shoe(26, -3);
  } else {
    limb(-5, -38, -4 + ph * 0.5, -21, -8 + ph, -3, 9, pant); shoe(-8 + ph, -3);
    limb(5, -38, 4 - ph * 0.5, -21, 8 - ph, -3, 9, pant); shoe(8 - ph, -3);
  }
  ctx.strokeStyle = pant; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-10, -44); ctx.lineTo(10, -44); ctx.stroke();

  // 躯干（跑动/抢断带一点前倾）
  ctx.save();
  ctx.translate(pose === 'steal' ? 3 : 0, 0);
  if (pose === 'shoot' || pose === 'charge') ctx.rotate(-0.06);
  else if (running) ctx.rotate(0.03);
  ctx.fillStyle = jersey;
  ctx.fillRect(-15, -72, 30, 38);
  ctx.fillStyle = 'rgba(255,255,255,.22)';
  ctx.fillRect(-15, -72, 30, 5);
  ctx.fillStyle = '#f6f1e2';
  ctx.fillRect(-4, -72, 8, 38);
  ctx.fillStyle = jersey === '#4874cb' ? '#ffd76e' : '#f6f1e2';
  ctx.font = "bold 15px 'Courier New', monospace";
  ctx.textAlign = 'center';
  ctx.fillText(isAi ? '2' : '1', 0, -48);
  ctx.restore();

  // 头
  ctx.fillStyle = '#e0ae87';
  ctx.fillRect(-10, -96, 20, 22);
  ctx.fillStyle = '#2b211b';
  ctx.fillRect(-11, -98, 22, 8);
  ctx.fillRect(7, -93, 5, 7);
  ctx.fillStyle = '#20262f';
  ctx.fillRect(3, -88, 3, 3);
  ctx.fillRect(-4, -82, 8, 2);

  // 近侧手臂（最后画，压住身体）
  arm(false);
  ctx.restore();

  if (!p.onGround && p.y < GROUND - 70) {
    ctx.strokeStyle = 'rgba(233,229,216,.18)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(x - 14 + i * 12, p.y + 16);
      ctx.lineTo(x - 14 + i * 12, p.y + 42);
      ctx.stroke();
    }
  }
  const label = p === P ? (S.names.left || '你') : (S.names.right || '电脑');
  ctx.font = "bold 12px 'Courier New', monospace";
  ctx.textAlign = 'center';
  const tw = ctx.measureText(label).width + 10;
  ctx.fillStyle = isAi ? 'rgba(192,57,43,.9)' : 'rgba(72,116,203,.9)';
  ctx.fillRect(x - tw / 2, y - 126, tw, 16);
  ctx.fillStyle = '#f6f1e2';
  ctx.fillText(label, x, y - 114);
  ctx.textAlign = 'left';
}

function drawBall() {
  const x = ball.x, y = ball.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#e67e22';
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill();
  ctx.strokeStyle = '#5a2d0c';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(9, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(0, 9); ctx.stroke();
  ctx.beginPath(); ctx.arc(-7, 0, 7, -1.2, 1.2); ctx.stroke();
  ctx.restore();
}

function drawFx() {
  const now = performance.now();
  for (const f of S.fx) {
    const age = (now - f.born) / (f.dur * 1000);
    if (age >= 1) continue;
    const a = 1 - age;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(f.x, f.y);
    if (f.type === 'dust') {
      ctx.fillStyle = '#9fb4d0';
      for (let i = 0; i < 4; i++) {
        const dx = (i - 1.5) * 8 * (f.dir || 1);
        ctx.fillRect(dx - 2, 6 - age * 14 - i * 2, 5, 3);
      }
    } else if (f.type === 'steal') {
      ctx.strokeStyle = '#f6f1e2';
      ctx.lineWidth = 3;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, 12 + i * 7 + age * 18, -0.8, 0.5);
        ctx.stroke();
      }
    } else if (f.type === 'block') {
      ctx.strokeStyle = '#ffd76e';
      ctx.lineWidth = 3;
      for (let i = 0; i < 6; i++) {
        const ang = i * Math.PI / 3;
        const r1 = 6 + age * 10, r2 = 20 + age * 26;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
        ctx.stroke();
      }
    } else if (f.type === 'rim') {
      ctx.strokeStyle = '#f6f1e2';
      ctx.lineWidth = 2;
      for (let i = 0; i < 5; i++) {
        const ang = -1.2 + i * 0.6;
        const r1 = 4 + age * 6, r2 = 14 + age * 20;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
        ctx.stroke();
      }
    } else if (f.type === 'dunk') {
      ctx.strokeStyle = '#ffd76e';
      ctx.lineWidth = 4;
      for (let i = 0; i < 8; i++) {
        const ang = i * Math.PI / 4;
        const r1 = 10 + age * 16, r2 = 30 + age * 40;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
        ctx.lineTo(Math.cos(ang) * r2, Math.sin(ang) * r2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#f6f1e2';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 0, 18 + age * 34, 0, 7); ctx.stroke();
    }
    ctx.restore();
  }
  S.fx = S.fx.filter((f) => now - f.born < f.dur * 1000);
}

function drawMeter(p, who) {
  const ideal = idealPower(p, hoopFor(who));
  const gh = greenHalf(Math.abs(hoopFor(who).x - p.x), hoopFor(who));
  const w = 132, x = p.x - w / 2, y = p.y - 146;
  ctx.fillStyle = 'rgba(16,22,28,.92)';
  ctx.fillRect(x - 5, y - 19, w + 10, 37);
  ctx.fillStyle = '#9fb4d0';
  ctx.font = "bold 10px 'Courier New', monospace";
  ctx.textAlign = 'center';
  ctx.fillText(gh > 0 ? '绿区松手' : '过半场 · 无绿区', p.x, y - 7);
  ctx.fillStyle = '#39404d';
  ctx.fillRect(x, y, w, 14);
  ctx.fillStyle = 'rgba(76,175,120,.62)';
  if (gh > 0) {
    const gx = Math.max(0, ideal - gh) * w;
    ctx.fillRect(x + gx, y, Math.max(5, gh * 2 * w), 14);
  }
  ctx.fillStyle = '#ffd76e';
  ctx.fillRect(x + p.charge * w - 3, y - 3, 6, 20);
  ctx.textAlign = 'left';
}

function drawHud() {
  ctx.save();
  ctx.fillStyle = 'rgba(16,22,28,.88)';
  ctx.fillRect(410, 14, 460, 72);
  ctx.strokeStyle = '#ffd76e';
  ctx.lineWidth = 3;
  ctx.strokeRect(410, 14, 460, 72);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#9fb4d0';
  ctx.font = "bold 15px 'Courier New', monospace";
  ctx.fillText((S.names.left || '你').slice(0, 6), 470, 40);
  ctx.fillText((S.names.right || '电脑').slice(0, 6), 810, 40);
  ctx.fillStyle = '#ffd76e';
  ctx.font = "bold 34px 'Courier New', monospace";
  ctx.fillText(String(S.score[0]), 470, 74);
  ctx.fillText(String(S.score[1]), 810, 74);
  ctx.fillStyle = '#e9e5d8';
  ctx.font = "bold 22px 'Courier New', monospace";
  ctx.fillText(`${String(Math.floor(S.time / 60)).padStart(2, '0')}:${String(Math.floor(S.time % 60)).padStart(2, '0')}`, 640, 55);
  ctx.font = "12px 'Courier New', monospace";
  ctx.fillStyle = '#9fb4d0';
  ctx.fillText(`进攻 ${Math.ceil(S.shotClock)}s · 先到 11 分`, 640, 76);
  ctx.restore();
}

/* ── 主循环 ── */
let last = performance.now();
const SIM_STEP = 1 / 60;
function frame(now) {
  const rawDt = Math.min(0.1, (now - last) / 1000);
  const dt = Math.min(0.033, rawDt);
  last = now;
  // 单帧异常不能让整个 rAF 循环停掉（之前就是渲染报错后按键全“失灵”）
  try {
    if (netMode === 'host' && S.mode === 'play' && !S.paused) {
      simAcc = Math.min(0.2, simAcc + rawDt);
      let steps = 0;
      while (simAcc >= SIM_STEP && steps < 6 && S.mode === 'play' && !S.paused) {
        update(SIM_STEP);
        simAcc -= SIM_STEP;
        steps++;
        if (S.mode === 'play' || S.mode === 'over') sendSnap();
      }
    } else {
      update(dt);
      if (netMode === 'guest') smoothGuest(dt);
    }
    draw();
  } catch (err) { console.error('[bball]', err); }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// 调试/测试钩子：只读状态 + 少量可直接调用的规则函数
window.__bball = {
  S, P, AI, ball, startGame, shoot, giveBall, scoreBasket, tryDunk,
  get netMode() { return netMode; }, get mySlot() { return mySlot; }, get inSent() { return inSent; }, get inGot() { return inGot; }, get guestMove() { return guestMove; },
  get peers() { return peers; }, get net() { return net; }, get snapSent() { return snapSent; }, get snapGot() { return snapGot; },
};

/* Touch buttons share the keyboard input path, including guest network input. */
function installTouchControls(buttons, press, release, enabled, hint) {
  const media = matchMedia('(any-pointer: coarse), (max-width: 900px)');
  const bar = document.createElement('nav');
  bar.className = 'campus-touch-controls';
  bar.setAttribute('aria-label', '触屏游戏操作');
  bar.hidden = true;
  const note = document.createElement('div');
  note.className = 'touch-note'; note.textContent = hint;
  bar.append(note);
  const pointers = new Map(), held = new Map();
  function releasePointer(id) {
    const entry = pointers.get(id);
    if (!entry) return;
    pointers.delete(id);
    const count = (held.get(entry.code) || 1) - 1;
    if (count) held.set(entry.code, count);
    else { held.delete(entry.code); entry.button.classList.remove('pressed'); release(entry.code); }
  }
  function clear() { for (const id of [...pointers.keys()]) releasePointer(id); }
  for (const group of buttons) {
    const row = document.createElement('div'); row.className = 'touch-group';
    for (const [code, label] of group) {
      const button = document.createElement('button');
      button.type = 'button'; button.textContent = label;
      button.setAttribute('aria-label', label); button.dataset.code = code;
      button.addEventListener('pointerdown', e => {
        if (e.button !== 0 || !enabled() || pointers.has(e.pointerId)) return;
        e.preventDefault(); button.setPointerCapture(e.pointerId);
        pointers.set(e.pointerId, { code, button });
        const count = held.get(code) || 0;
        held.set(code, count + 1); button.classList.add('pressed');
        if (!count) press(code);
      });
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        button.addEventListener(type, e => { e.preventDefault(); releasePointer(e.pointerId); });
      }
      row.append(button);
    }
    bar.append(row);
  }
  document.body.append(bar);
  function sync() {
    const visible = media.matches && enabled() && !document.hidden;
    if (!visible) clear();
    bar.hidden = !visible;
  }
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', sync);
  media.addEventListener('change', sync);
  setInterval(sync, 120);
  sync();
}

installTouchControls(
  [[['KeyA', '向左'], ['KeyD', '向右']], [['KeyW', '跳跃'], ['KeyJ', '投篮'], ['KeyK', '抢断']]],
  code => pressGameKey({code, repeat:false, preventDefault(){}}, 'touch'),
  code => releaseGameKey({code}, 'touch'),
  () => S.mode === 'play' && !S.paused,
  '按住投篮蓄力，松开出手 · 可同时移动和跳跃'
);
