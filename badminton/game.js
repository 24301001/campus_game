import { initNet, netSendInput, netSendState, netSendRestart, netInfo } from "./net.js";

const $ = (id) => document.getElementById(id);
const canvas = $("game");
let ctx = canvas.getContext("2d");
const centerEl = $("centerMsg");
const serveInfoEl = $("serveInfo");
const gameLabelEl = $("gameLabel");
const ruleEl = document.querySelector("#scoreboard .rule");
const scoreCards = { 0: $("scoreLeft"), 1: $("scoreRight") };
const helpOverlay = $("helpOverlay");
const helpBtn = $("helpBtn");

const W = 1280, H = 720;
/* 画布按屏幕实际像素升高分辨率，逻辑坐标仍是 1280×720。 */
let maxRenderScale = 3;
function fitCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const scale = Math.min(maxRenderScale,
    Math.max(2, Math.max(innerWidth / W, innerHeight / H) * dpr));
  const cw = Math.round(W * scale), ch = Math.round(H * scale);
  if (canvas.width === cw && canvas.height === ch) return;
  canvas.width = cw;
  canvas.height = ch;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}
fitCanvas();
addEventListener("resize", fitCanvas);
const GROUND = 655;
const FLOOR_BACK = 600;
const COURT_LEFT = 96, COURT_RIGHT = 1184;
const SHORT_LEFT = 350, SHORT_RIGHT = 930;
const NET_X = 640, NET_TOP = 551;
const GRAVITY = 1180, DRAG = 0.26;
const MOVE_SPEED = 430, JUMP_V = 790, PLAYER_GRAVITY = 1900;
const SWING_TIME = 0.32, SWING_CD = 0.4, HIT_RADIUS = 76;
const RACKET_LEN = 92;
const WALL_LEFT = COURT_LEFT, WALL_RIGHT = COURT_RIGHT;
const WALL_BOUNCE = 0.78, SHUTTLE_R = 7;
/* 地板透视：越靠后越窄。玩法仍在一条直线上，只有绘制时把 x 收一点，
   人、球、球场线就都站在同一块斜着铺开的木地板上。 */
const GROUND_T = (GROUND - FLOOR_BACK) / (H - FLOOR_BACK);
const SCENE_SCALE = 0.86 + 0.14 * GROUND_T;
const BACK_SCALE = 0.86;
function sx(x, scale = SCENE_SCALE) {
  return W / 2 + (x - W / 2) * scale;
}
function floorScale(y) {
  return BACK_SCALE + (1 - BACK_SCALE) * ((y - FLOOR_BACK) / (H - FLOOR_BACK));
}
const P_COLORS = ["#f0b55a", "#5fd6c4"];
const P_NAMES = ["橙方", "青方"];

const KEYMAP = { KeyA: "l", KeyD: "r", Space: "jp", KeyJ: "j", KeyK: "k" };
const inputSources = new Map();
const localInput = { l: false, r: false, jp: false, j: false, k: false };
const remoteInput = { l: false, r: false, jp: false, j: false, k: false };
let prevLocal = { ...localInput };
let prevRemote = { ...remoteInput };

let host = false;
let myPlayer = -1;
let players = [newPlayer(), newPlayer()];
let shuttle = newShuttle();
let M = newMatch();
let trail = [];
let remote = null;
let view = { ready: false, players: [], shuttle: { x: 0, y: 0, vx: 0, vy: 0, active: false, held: false } };
let lastRemoteHit = 0;
let lastRemotePoint = 0;
let localWait = "正在连接…";
let stateTimer = 0;
let lastFrame = performance.now();

const effects = {
  flash: 0, flashPos: null, smash: 0, smashPos: null, shake: 0, net: 0, netPos: null,
  wall: 0, wallPos: null, wallSide: 0,
};

const room = netInfo().room;
$("roomCode").textContent = room;

/* ---------------- 规则与状态 ---------------- */
function newPlayer() {
  return {
    x: 0, y: 0, vy: 0, onGround: true, moving: 0, runPhase: 0,
    swing: 0, swingType: "", swingHit: false, cooldown: 0,
  };
}

function newShuttle() {
  return { x: W / 2, y: GROUND - 120, vx: 0, vy: 0, active: false, held: true, rot: 0 };
}

function newMatch() {
  return {
    mode: "wait", timer: 0,
    scores: [0, 0], games: [0, 0], game: 1,
    sides: [0, 1], server: 0, receiver: 1,
    serveSide: "right", serveDepth: "back", receiveDepth: "front",
    serveTarget: null, serveInFlight: false,
    message: "", subMessage: "",
    matchWinner: -1, gameWinner: -1,
    pendingGameWin: false, pendingMatchWin: false,
    pointSeq: 0, hitSeq: 0,
    lastHitter: -1, lastHitBy: -1, lastHitType: "",
    lastShotX: 0, lastShotY: 0, lastShotVx: 0, lastShotVy: 0,
    lastReason: "",
  };
}

function zoneRange(side, depth) {
  if (side === 0) {
    return depth === "back"
      ? { x0: COURT_LEFT, x1: SHORT_LEFT }
      : { x0: SHORT_LEFT, x1: NET_X };
  }
  return depth === "front"
    ? { x0: NET_X, x1: SHORT_RIGHT }
    : { x0: SHORT_RIGHT, x1: COURT_RIGHT };
}

function zoneCenter(side, depth) {
  const r = zoneRange(side, depth);
  return (r.x0 + r.x1) / 2;
}

function nameOf(p) {
  return P_NAMES[p] || "?";
}

function clampPlayer(p) {
  const pl = players[p];
  const side = M.sides[p];
  if (side === 0) pl.x = Math.max(COURT_LEFT + 16, Math.min(NET_X - 46, pl.x));
  else pl.x = Math.max(NET_X + 46, Math.min(COURT_RIGHT - 16, pl.x));
}

function racketPoseFor(x, jumpY, side, swing, swingType) {
  const dir = side === 0 ? 1 : -1;
  const base = { x: x + dir * 10, y: GROUND - jumpY - 96 };
  let a = -0.95;                 // 待机：拍头举在身前上方
  let len = RACKET_LEN;
  if (swing > 0) {
    const t = Math.max(0, Math.min(1, 1 - swing / SWING_TIME));
    const e = t * t * (3 - 2 * t);          // 起拍慢、中段快、收拍稳
    if (swingType === "smash") {
      a = -1.98 + e * 3.02;                 // 头顶后方 -> 身前下方，约 173°
      len = RACKET_LEN + Math.sin(e * Math.PI) * 10;
    } else {
      a = 0.92 - e * 2.82;                  // 身前贴地 -> 头顶后方，约 162°
      len = RACKET_LEN + Math.sin(e * Math.PI) * 6;
    }
  }
  return {
    x: base.x + dir * Math.cos(a) * len,
    y: base.y + Math.sin(a) * len,
    base, angle: a, dir, len,
  };
}

function racketTip(p) {
  return racketPoseFor(players[p].x, players[p].y, M.sides[p],
                       players[p].swing, players[p].swingType);
}

function pointSegmentDistance(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

function wouldWinGame(s, o) {
  return (s >= 21 && s - o >= 2) || s >= 30;
}

/* ---------------- 发球 / 得分 ---------------- */
function prepareServe(server) {
  M.server = server;
  M.receiver = 1 - server;
  M.serveSide = M.scores[server] % 2 === 0 ? "right" : "left";
  M.serveDepth = M.serveSide === "right" ? "back" : "front";
  M.receiveDepth = M.serveDepth === "back" ? "front" : "back";
  const sSide = M.sides[server];
  const rSide = M.sides[M.receiver];
  players[server].x = zoneCenter(sSide, M.serveDepth);
  players[M.receiver].x = zoneCenter(rSide, M.receiveDepth);
  for (const pl of players) {
    pl.y = 0; pl.vy = 0; pl.onGround = true; pl.moving = 0;
    pl.swing = 0; pl.swingType = ""; pl.swingHit = false; pl.cooldown = 0;
  }
  const zr = zoneRange(rSide, M.receiveDepth);
  M.serveTarget = { side: rSide, depth: M.receiveDepth, x0: zr.x0, x1: zr.x1 };
  shuttle.active = false;
  shuttle.held = true;
  shuttle.vx = 0; shuttle.vy = 0; shuttle.rot = 0;
  const tip = racketTip(server);
  shuttle.x = tip.x; shuttle.y = tip.y;
  trail = [];
  M.serveInFlight = false;
  M.mode = "serve";
  M.timer = 0;
  M.message = "";
  M.subMessage = `${nameOf(server)}发球 · ${M.serveSide === "right" ? "右发球区" : "左发球区"}`;
  M.pendingGameWin = false;
  M.pendingMatchWin = false;
}

function startNewMatch() {
  if (!host) return;
  M = newMatch();
  players = [newPlayer(), newPlayer()];
  shuttle = newShuttle();
  trail = [];
  remoteInput.l = remoteInput.r = remoteInput.jp = remoteInput.j = remoteInput.k = false;
  prevLocal = { ...localInput };
  prevRemote = { ...remoteInput };
  prepareServe(0);
  M.mode = "count";
  M.timer = 3.0;
  M.message = "";
  resetEffects();
  sendStateNow();
}

function waitForPeer() {
  M = newMatch();
  M.mode = "wait";
  players = [newPlayer(), newPlayer()];
  M.sides = [0, 1];
  players[0].x = zoneCenter(0, "back");
  players[1].x = zoneCenter(1, "back");
  shuttle = newShuttle();
  shuttle.held = true;
  const tip = racketTip(0);
  shuttle.x = tip.x; shuttle.y = tip.y;
  trail = [];
  resetEffects();
}

function awardPoint(winner, reason) {
  if (!host || M.mode === "matchover") return;
  M.scores[winner] += 1;
  M.server = winner;
  M.pointSeq += 1;
  M.lastReason = reason;
  const s = M.scores[winner], o = M.scores[1 - winner];
  const gameWon = wouldWinGame(s, o);
  M.pendingGameWin = gameWon;
  M.pendingMatchWin = gameWon && M.games[winner] + 1 >= 2;
  if (gameWon) {
    M.games[winner] += 1;
    M.gameWinner = winner;
  }
  shuttle.active = false;
  shuttle.held = false;
  M.serveInFlight = false;
  M.mode = "point";
  M.timer = gameWon ? 2.0 : 1.3;
  M.message = `${nameOf(winner)} 得分`;
  if (M.pendingMatchWin) M.subMessage = `${reason} · 赛点拿下`;
  else if (gameWon) M.subMessage = `${reason} · 第 ${M.game} 局结束`;
  else M.subMessage = reason;
  if (gameWon) effects.shake = Math.max(effects.shake, 0.18);
  sendStateNow();
}

function updateTimers(dt) {
  if (M.mode === "count") {
    M.timer -= dt;
    if (M.timer <= 0) {
      M.mode = "serve";
      M.timer = 0;
    }
  } else if (M.mode === "point") {
    M.timer -= dt;
    if (M.timer <= 0) {
      if (M.pendingMatchWin) {
        M.mode = "matchover";
        M.matchWinner = M.server;
        M.message = `${nameOf(M.server)} 获胜`;
        M.subMessage = `${M.games[0]} : ${M.games[1]}`;
        M.pendingMatchWin = false;
        sendStateNow();
      } else if (M.pendingGameWin) {
        M.mode = "gameover";
        M.timer = 2.2;
        M.message = `${nameOf(M.server)} 赢得第 ${M.game} 局`;
        M.subMessage = `${M.scores[0]} : ${M.scores[1]} · 下一局换边`;
        M.pendingGameWin = false;
        sendStateNow();
      } else {
        prepareServe(M.server);
        sendStateNow();
      }
    }
  } else if (M.mode === "gameover") {
    M.timer -= dt;
    if (M.timer <= 0) {
      M.sides = [M.sides[1], M.sides[0]];
      M.game += 1;
      M.scores = [0, 0];
      M.gameWinner = -1;
      prepareServe(M.server);
      sendStateNow();
    }
  }
}

/* ---------------- 发球与击球 ---------------- */
function simulateShot(x0, y0, vx, vy, duration) {
  let x = x0, y = y0, netY = null;
  const steps = 180;
  const dt = duration / steps;
  for (let i = 0; i < steps; i++) {
    const px = x;
    vx *= Math.exp(-DRAG * dt);
    vy += GRAVITY * dt;
    vy *= Math.exp(-DRAG * dt);
    x += vx * dt;
    y += vy * dt;
    if ((px < NET_X && x >= NET_X) || (px > NET_X && x <= NET_X)) netY = y;
    if (y >= GROUND) {
      y = GROUND;
      break;
    }
  }
  return { x, y, netY, vx, vy };
}

function aimShot(x0, y0, targetX, time, preferHigh) {
  let vx = (targetX - x0) / time;
  let vy = (GROUND - y0 - 0.5 * GRAVITY * time * time) / time;
  for (let k = 0; k < 6; k++) {
    const sim = simulateShot(x0, y0, vx, vy, time);
    vx += (targetX - sim.x) / time * 0.9;
    vy += (GROUND - sim.y) / time * 0.6;
  }
  let sim = simulateShot(x0, y0, vx, vy, time);
  const netOK = sim.netY == null || sim.netY <= NET_TOP - 10;
  if (Math.abs(sim.x - targetX) < 70 && netOK) return { vx, vy, valid: true };

  let best = null;
  const times = preferHigh
    ? [1.5, 1.7, 1.3, 1.9, 1.1, 2.1]
    : [0.75, 0.6, 0.9, 0.5, 1.05];
  for (const T of times) {
    let ax = (targetX - x0) / T;
    let ay = (GROUND - y0 - 0.5 * GRAVITY * T * T) / T;
    for (let k = 0; k < 5; k++) {
      const s = simulateShot(x0, y0, ax, ay, T);
      ax += (targetX - s.x) / T * 0.9;
      ay += (GROUND - s.y) / T * 0.6;
    }
    const s = simulateShot(x0, y0, ax, ay, T);
    const ok = s.netY == null || s.netY <= NET_TOP - 10;
    const err = Math.abs(s.x - targetX);
    if (ok && err < 90) {
      const score = err + (preferHigh ? Math.abs(T - 1.5) * 20 : Math.abs(T - 0.75) * 20);
      if (!best || score < best.score) best = { vx: ax, vy: ay, valid: true, score };
    }
  }
  if (best) return best;

  const T = 1.9;
  return {
    vx: (targetX - x0) / T,
    vy: (GROUND - y0 - 0.5 * GRAVITY * T * T) / T - 60,
    valid: false,
  };
}

function aimFlat(x0, y0, targetX, times, clearance) {
  /* 贴网快球：在给定时间里找一条“过网高度尽量低、落点尽量准”的弹道。
     和 aimShot 的区别是它明确拒绝“过不了网”的解，并且把“比要求高多少”
     算进代价 —— 所以不会为了落到后场而自动挑成高球。 */
  let best = null;
  for (const T of times) {
    let vx = (targetX - x0) / T;
    let vy = (GROUND - y0 - 0.5 * GRAVITY * T * T) / T;
    for (let k = 0; k < 5; k++) {
      const sim = simulateShot(x0, y0, vx, vy, T);
      vx += (targetX - sim.x) / T * 0.9;
      vy += (GROUND - sim.y) / T * 0.6;
    }
    const sim = simulateShot(x0, y0, vx, vy, T);
    if (sim.netY == null || sim.netY > NET_TOP - clearance) continue;
    const err = Math.abs(sim.x - targetX);
    if (err > 120) continue;
    const above = (NET_TOP - clearance) - sim.netY;
    const score = err * 0.6 + above * 1.4 + T * 90;
    if (!best || score < best.score) {
      best = { vx, vy, valid: true, score, netY: sim.netY };
    }
  }
  return best;
}

function doServe(p) {
  if (!host || M.mode !== "serve" || p !== M.server) return;
  const rSide = M.sides[M.receiver];
  const targetX = zoneCenter(rSide, M.receiveDepth);
  const start = racketTip(p);
  /* 发球只允许高远球：K 在发球阶段不再出平球，避免一上来就是扣杀。 */
  const shot = aimShot(start.x, start.y, targetX, 1.55, true);
  shuttle.x = start.x;
  shuttle.y = start.y;
  shuttle.vx = shot.vx;
  shuttle.vy = shot.vy;
  shuttle.rot = Math.atan2(shot.vy, shot.vx);
  shuttle.active = true;
  shuttle.held = false;
  M.lastShotX = start.x; M.lastShotY = start.y;
  M.lastShotVx = shot.vx; M.lastShotVy = shot.vy;
  M.mode = "rally";
  M.serveInFlight = true;
  M.lastHitter = p;
  M.lastHitBy = p;
  M.lastHitType = "serve-high";
  M.hitSeq += 1;
  M.message = "";
  M.subMessage = "";
  spawnHit(start.x, start.y, "serve");
  sendStateNow();
}

function startSwing(p, type) {
  const pl = players[p];
  if (pl.cooldown > 0 || pl.swing > 0) return;
  pl.swing = SWING_TIME;
  pl.swingType = type;
  pl.swingHit = false;
  pl.cooldown = SWING_CD;
}

function tryHit(p, type) {
  if (M.mode !== "rally" || !shuttle.active || M.lastHitter === p) return;
  if ((shuttle.x < NET_X ? 0 : 1) !== M.sides[p]) return;
  /* 不是只看“这一帧拍头在哪”：大挥拍时拍头一帧能扫过几十像素，
     取最近几帧的拍头轨迹一起判定，动作幅度加大后也不会反而更难打到球。 */
  let near = false;
  for (let i = 0; i < 5 && !near; i++) {
    const s = Math.min(SWING_TIME, players[p].swing + i * 0.022);
    const pose = racketPoseFor(players[p].x, players[p].y, M.sides[p], s, players[p].swingType);
    const d = pointSegmentDistance(shuttle.x, shuttle.y,
                                   pose.base.x, pose.base.y, pose.x, pose.y);
    near = d <= HIT_RADIUS;
  }
  if (!near) return;

  const opponent = 1 - p;
  const oSide = M.sides[opponent];
  const backWall = oSide === 1 ? WALL_RIGHT : WALL_LEFT;
  const inward = oSide === 1 ? -1 : 1;
  const canSmash = shuttle.y < NET_TOP - 24;
  let hitType = "";
  let shot = null;
  if (type === "lob") {
    /* 高远球直接冲对方后墙：先撞墙反弹，再落进对方半场。
       这是这次“增加飞行距离 + 前后墙反弹”的主要体现。 */
    hitType = "lob";
    shot = aimShot(shuttle.x, shuttle.y, backWall - inward * 150, 1.6, true);
  } else if (canSmash) {
    const flat = aimFlat(shuttle.x, shuttle.y, backWall + inward * 240,
                         [0.46, 0.5, 0.54, 0.58, 0.62, 0.66], 10);
    if (flat) {
      hitType = "smash";
      shot = flat;
    }
  }
  if (!shot) {
    /* 球在网口以下时，K 仍然是一记贴网平抽，不再为了过网而挑成高球。 */
    hitType = hitType || "drive";
    shot = aimFlat(shuttle.x, shuttle.y, backWall + inward * 35,
                   [0.6, 0.65, 0.7, 0.75, 0.8, 0.85], 12)
        || aimShot(shuttle.x, shuttle.y, backWall + inward * 35, 0.9, false);
  }
  shuttle.vx = shot.vx;
  shuttle.vy = shot.vy;
  shuttle.rot = Math.atan2(shot.vy, shot.vx);
  shuttle.active = true;
  M.lastShotX = shuttle.x; M.lastShotY = shuttle.y;
  M.lastShotVx = shot.vx; M.lastShotVy = shot.vy;
  M.serveInFlight = false;
  M.lastHitter = p;
  M.lastHitBy = p;
  M.lastHitType = hitType;
  M.hitSeq += 1;
  players[p].swingHit = true;
  spawnHit(shuttle.x, shuttle.y, hitType);
  if (hitType === "smash") effects.shake = Math.max(effects.shake, 0.22);
  sendStateNow();
}

function resolveLanding(x) {
  const last = M.lastHitter;
  if (last < 0) return;
  const lastSide = M.sides[last];
  let winner, reason;
  if (x < COURT_LEFT || x > COURT_RIGHT) {
    winner = 1 - last;
    reason = "出界";
  } else {
    const landSide = x < NET_X ? 0 : 1;
    if (M.serveInFlight) {
      const z = M.serveTarget;
      if (!z || landSide !== z.side || x < z.x0 || x > z.x1) {
        winner = 1 - last;
        reason = "发球失误";
      } else {
        winner = last;
        reason = "发球得分";
      }
    } else if (landSide === lastSide) {
      winner = 1 - last;
      reason = "未过网";
    } else {
      winner = last;
      reason = "落地得分";
    }
  }
  M.serveInFlight = false;
  awardPoint(winner, reason);
}

/* ---------------- 主机物理 ---------------- */
function updatePlayerPhysics(p, dt) {
  const pl = players[p];
  if (!pl.onGround) {
    pl.y += pl.vy * dt;
    pl.vy -= PLAYER_GRAVITY * dt;
    if (pl.y <= 0) {
      pl.y = 0;
      pl.vy = 0;
      pl.onGround = true;
    }
  }
  pl.cooldown = Math.max(0, pl.cooldown - dt);
  if (pl.swing > 0) {
    pl.swing = Math.max(0, pl.swing - dt);
    if (pl.swing > 0 && !pl.swingHit) tryHit(p, pl.swingType);
    if (pl.swing === 0) pl.swingType = "";
  }
}

function applyPlayerInput(p, curr, prev, dt) {
  const pl = players[p];
  if (M.mode === "rally") {
    const dir = (curr.r ? 1 : 0) - (curr.l ? 1 : 0);
    pl.moving = dir;
    if (dir) {
      pl.x += dir * MOVE_SPEED * dt;
      pl.runPhase += dt * 12;
    }
    if (curr.jp && !prev.jp && pl.onGround) {
      pl.vy = JUMP_V;
      pl.onGround = false;
    }
    if (curr.j && !prev.j) startSwing(p, "lob");
    else if (curr.k && !prev.k) startSwing(p, "smash");
  } else {
    pl.moving = 0;
    if (M.mode === "serve" && p === M.server) {
      if (curr.j && !prev.j) doServe(p);
    }
  }
  clampPlayer(p);
}

function updateShuttle(dt) {
  if (M.mode !== "rally" || !shuttle.active) return;
  const prevX = shuttle.x;
  shuttle.vx *= Math.exp(-DRAG * dt);
  shuttle.vy += GRAVITY * dt;
  shuttle.vy *= Math.exp(-DRAG * dt);
  shuttle.x += shuttle.vx * dt;
  shuttle.y += shuttle.vy * dt;

  const crossed = (prevX < NET_X && shuttle.x >= NET_X) || (prevX > NET_X && shuttle.x <= NET_X);
  if (crossed && shuttle.y > NET_TOP) {
    const dir = prevX < NET_X ? -1 : 1;
    shuttle.x = NET_X + dir * 4;
    shuttle.vx = dir * Math.abs(shuttle.vx) * 0.16;
    shuttle.vy = Math.abs(shuttle.vy) * 0.2 + 80;
    shuttle.rot = Math.atan2(shuttle.vy, shuttle.vx);
    effects.net = 0.2;
    effects.netPos = { x: NET_X, y: NET_TOP + 30 };
  }

  /* 前后墙：只反弹，不结束回合。回合只在球落地时结算。 */
  let wallSide = 0;
  if (shuttle.x < WALL_LEFT + SHUTTLE_R && shuttle.vx < 0) {
    shuttle.x = WALL_LEFT + SHUTTLE_R;
    shuttle.vx = Math.abs(shuttle.vx) * WALL_BOUNCE;
    wallSide = -1;
  } else if (shuttle.x > WALL_RIGHT - SHUTTLE_R && shuttle.vx > 0) {
    shuttle.x = WALL_RIGHT - SHUTTLE_R;
    shuttle.vx = -Math.abs(shuttle.vx) * WALL_BOUNCE;
    wallSide = 1;
  }
  if (wallSide) {
    shuttle.vy *= 0.98;
    shuttle.rot = Math.atan2(shuttle.vy, shuttle.vx);
    effects.wall = 0.24;
    effects.wallPos = { x: wallSide < 0 ? WALL_LEFT + 4 : WALL_RIGHT - 4, y: shuttle.y };
    effects.wallSide = wallSide;
  }

  if (shuttle.y >= GROUND) {
    shuttle.y = GROUND;
    shuttle.active = false;
    const landX = shuttle.x;
    resolveLanding(landX);
  }
}

function hostUpdate(dt) {
  if (!host) return;
  applyPlayerInput(0, localInput, prevLocal, dt);
  applyPlayerInput(1, remoteInput, prevRemote, dt);
  prevLocal = { ...localInput };
  prevRemote = { ...remoteInput };
  updatePlayerPhysics(0, dt);
  updatePlayerPhysics(1, dt);
  updateShuttle(dt);
  updateTimers(dt);

  stateTimer += dt;
  if (stateTimer >= 1 / 60) {
    stateTimer = 0;
    sendStateNow();
  }
}

/* ---------------- 状态同步 ---------------- */
function buildState() {
  return {
    t: "g",
    m: M.mode, tm: +M.timer.toFixed(2),
    sc: M.scores, gm: M.games, g: M.game, sd: M.sides,
    sv: M.server, ss: M.serveSide, sdp: M.serveDepth, rdp: M.receiveDepth,
    tf: M.serveTarget,
    hs: M.hitSeq, ps: M.pointSeq, lht: M.lastHitType,
    msg: M.message, sub: M.subMessage,
    mw: M.matchWinner, gw: M.gameWinner,
    pend: M.pendingGameWin ? 1 : 0,
    pendm: M.pendingMatchWin ? 1 : 0,
    sh: {
      x: +shuttle.x.toFixed(1), y: +shuttle.y.toFixed(1),
      vx: Math.round(shuttle.vx), vy: Math.round(shuttle.vy),
      a: shuttle.active ? 1 : 0, h: shuttle.held ? 1 : 0,
    },
    pl: players.map((p) => ({
      x: +p.x.toFixed(1), y: +p.y.toFixed(1),
      og: p.onGround ? 1 : 0, sw: +p.swing.toFixed(3),
      st: p.swingType, mv: p.moving ? 1 : 0, rp: +p.runPhase.toFixed(1),
    })),
  };
}

function sendStateNow() {
  if (!host) return;
  netSendState(buildState());
}

function receiveState(d) {
  if (host) return;
  localWait = "";
  const first = !view.ready;
  if (first) {
    view.players = d.pl.map((p) => ({
      x: p.x, y: p.y, og: !!p.og, sw: p.sw || 0, st: p.st || "",
      mv: p.mv || 0, rp: p.rp || 0,
    }));
    view.shuttle = {
      x: d.sh.x, y: d.sh.y, vx: d.sh.vx || 0, vy: d.sh.vy || 0,
      active: !!d.sh.a, held: !!d.sh.h,
    };
    view.ready = true;
    lastRemoteHit = d.hs || 0;
    lastRemotePoint = d.ps || 0;
  }
  remote = d;
  if (d.hs !== lastRemoteHit) {
    lastRemoteHit = d.hs;
    const type = d.lht || "";
    if (type === "smash") {
      effects.shake = Math.max(effects.shake, 0.16);
      effects.smash = 0.55;
      effects.smashPos = { x: d.sh.x, y: d.sh.y };
    }
    effects.flash = 0.12;
    effects.flashPos = { x: d.sh.x, y: d.sh.y };
  }
  lastRemotePoint = d.ps;
}

function updateView(dt) {
  if (host || !remote || !view.ready) return;
  const k = 1 - Math.exp(-dt * 32);
  const ks = 1 - Math.exp(-dt * 45);
  const rally = remote.m === "rally";
  const me = myPlayer >= 0 && myPlayer < 2 ? myPlayer : -1;
  for (let i = 0; i < 2; i++) {
    const target = remote.pl[i];
    const v = view.players[i];
    if (i === me && rally) {
      /* 客机自己的角色本地预测，按键立刻有反应 */
      const dir = (localInput.r ? 1 : 0) - (localInput.l ? 1 : 0);
      v.mv = dir;
      if (dir) {
        v.x += dir * MOVE_SPEED * dt;
        v.rp += dt * 12;
      }
      const side = remote.sd[i];
      const minX = side === 0 ? COURT_LEFT + 16 : NET_X + 46;
      const maxX = side === 0 ? NET_X - 46 : COURT_RIGHT - 16;
      v.x = Math.max(minX, Math.min(maxX, v.x));
      if (Math.abs(v.x - target.x) > 180) v.x = target.x;
      else if (!dir) v.x += (target.x - v.x) * (1 - Math.exp(-dt * 8));
      v.y += (target.y - v.y) * k;
      v.og = !!target.og;
      v.sw = target.sw || 0;
      v.st = target.st || "";
    } else if (i === me) {
      /* 发球/得分重置阶段直接跟随主机，避免慢半拍 */
      v.x = target.x;
      v.y = target.y;
      v.og = !!target.og;
      v.sw = target.sw || 0;
      v.st = target.st || "";
      v.mv = 0;
      v.rp = target.rp || 0;
    } else {
      const dx = target.x - v.x;
      if (Math.abs(dx) > 180) v.x = target.x;
      else v.x += dx * k;
      v.y += (target.y - v.y) * k;
      v.og = !!target.og;
      v.sw = target.sw || 0;
      v.st = target.st || "";
      v.mv = target.mv || 0;
      v.rp = target.rp || 0;
    }
  }
  view.shuttle.x += (remote.sh.x - view.shuttle.x) * ks;
  view.shuttle.y += (remote.sh.y - view.shuttle.y) * ks;
  view.shuttle.vx = remote.sh.vx || 0;
  view.shuttle.vy = remote.sh.vy || 0;
  view.shuttle.active = !!remote.sh.a;
  view.shuttle.held = !!remote.sh.h;
}

/* ---------------- 视角快照 ---------------- */
function getSnap() {
  if (host) {
    return {
      mode: M.mode, timer: M.timer,
      scores: M.scores, games: M.games, game: M.game, sides: M.sides,
      server: M.server, serveSide: M.serveSide, serveDepth: M.serveDepth,
      receiveDepth: M.receiveDepth, serveTarget: M.serveTarget,
      message: M.message, subMessage: M.subMessage,
      matchWinner: M.matchWinner, gameWinner: M.gameWinner,
      pendingGameWin: M.pendingGameWin, pendingMatchWin: M.pendingMatchWin,
      players, shuttle, hitSeq: M.hitSeq, pointSeq: M.pointSeq,
      lastHitType: M.lastHitType,
    };
  }
  if (!remote || !view.ready) return null;
  return {
    mode: remote.m, timer: remote.tm,
    scores: remote.sc, games: remote.gm, game: remote.g, sides: remote.sd,
    server: remote.sv, serveSide: remote.ss, serveDepth: remote.sdp,
    receiveDepth: remote.rdp, serveTarget: remote.tf,
    message: remote.msg, subMessage: remote.sub,
    matchWinner: remote.mw, gameWinner: remote.gw,
    pendingGameWin: !!remote.pend, pendingMatchWin: !!remote.pendm,
    players: view.players, shuttle: view.shuttle,
    hitSeq: remote.hs, pointSeq: remote.ps, lastHitType: remote.lht,
  };
}

function playerView(snap, p) {
  const pl = snap.players[p];
  if (host) {
    return {
      x: pl.x, y: pl.y, onGround: pl.onGround, swing: pl.swing,
      swingType: pl.swingType, moving: pl.moving, runPhase: pl.runPhase,
    };
  }
  return {
    x: pl.x, y: pl.y, onGround: !!pl.og, swing: pl.sw || 0,
    swingType: pl.st || "", moving: pl.mv || 0, runPhase: pl.rp || 0,
  };
}

/* ---------------- 渲染 ---------------- */
function drawBackground() {
  /* 顶棚 */
  const ceil = ctx.createLinearGradient(0, 0, 0, 150);
  ceil.addColorStop(0, "#0a0e12");
  ceil.addColorStop(0.55, "#1c262c");
  ceil.addColorStop(1, "#344148");
  ctx.fillStyle = ceil;
  ctx.fillRect(0, 0, W, 150);

  ctx.strokeStyle = "rgba(190,205,215,.14)";
  ctx.lineWidth = 2;
  for (let x = -90; x < W + 90; x += 150) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 90, 150);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 90, 0);
    ctx.lineTo(x, 150);
    ctx.stroke();
  }
  ctx.strokeStyle = "rgba(190,205,215,.10)";
  ctx.lineWidth = 1;
  for (let y = 38; y < 150; y += 34) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  /* 顶灯 */
  for (let x = 90; x < W; x += 185) {
    const g = ctx.createRadialGradient(x, 92, 4, x, 92, 82);
    g.addColorStop(0, "rgba(255,250,228,.55)");
    g.addColorStop(0.25, "rgba(255,246,214,.16)");
    g.addColorStop(1, "rgba(255,246,214,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, 92, 82, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff8e2";
    ctx.fillRect(x - 18, 86, 36, 7);
    ctx.fillStyle = "rgba(255,255,255,.4)";
    ctx.fillRect(x - 18, 86, 36, 2);
  }

  /* 上部白墙 */
  const upper = ctx.createLinearGradient(0, 150, 0, 380);
  upper.addColorStop(0, "#ced8dc");
  upper.addColorStop(0.55, "#b8c5ca");
  upper.addColorStop(1, "#96a7ad");
  ctx.fillStyle = upper;
  ctx.fillRect(0, 150, W, 230);
  ctx.strokeStyle = "rgba(92,112,120,.26)";
  ctx.lineWidth = 1;
  for (let x = 40; x < W; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, 150);
    ctx.lineTo(x, 380);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(255,255,255,.28)";
  ctx.fillRect(0, 150, W, 2);

  /* 高处采光窗 */
  const winY = 286, winH = 82;
  for (const wx of [246, 478, 652, 884]) {
    const ww = 150;
    ctx.fillStyle = "rgba(70,88,96,.55)";
    ctx.fillRect(wx - 5, winY - 5, ww + 10, winH + 10);
    const glass = ctx.createLinearGradient(0, winY, 0, winY + winH);
    glass.addColorStop(0, "#7e9fb2");
    glass.addColorStop(0.55, "#a9c4d3");
    glass.addColorStop(1, "#d6e5eb");
    ctx.fillStyle = glass;
    ctx.fillRect(wx, winY, ww, winH);
    ctx.fillStyle = "rgba(255,255,255,.22)";
    ctx.beginPath();
    ctx.moveTo(wx + 8, winY + winH);
    ctx.lineTo(wx + 52, winY);
    ctx.lineTo(wx + 80, winY);
    ctx.lineTo(wx + 36, winY + winH);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "rgba(72,92,100,.75)";
    ctx.fillRect(wx + ww / 2 - 2, winY, 4, winH);
    ctx.fillRect(wx, winY + winH / 2 - 2, ww, 4);
    ctx.fillStyle = "rgba(226,236,240,.9)";
    ctx.fillRect(wx - 7, winY + winH + 5, ww + 14, 5);
    ctx.fillStyle = "rgba(60,78,84,.22)";
    ctx.fillRect(wx - 7, winY + winH + 10, ww + 14, 2);
  }

  ctx.fillStyle = "rgba(60,78,84,.2)";
  ctx.fillRect(0, 378, W, 2);

  /* 下部深绿护墙 */
  const lower = ctx.createLinearGradient(0, 380, 0, FLOOR_BACK);
  lower.addColorStop(0, "#0d5b47");
  lower.addColorStop(0.55, "#0a4a3a");
  lower.addColorStop(1, "#07362c");
  ctx.fillStyle = lower;
  ctx.fillRect(0, 380, W, FLOOR_BACK - 380);
  ctx.fillStyle = "#1e8a68";
  ctx.fillRect(0, 380, W, 6);
  ctx.fillStyle = "rgba(255,255,255,.14)";
  ctx.fillRect(0, 380, W, 1);
  ctx.strokeStyle = "rgba(255,255,255,.05)";
  for (let x = 60; x < W; x += 160) {
    ctx.beginPath();
    ctx.moveTo(x, 388);
    ctx.lineTo(x, FLOOR_BACK);
    ctx.stroke();
  }
  ctx.fillStyle = "rgba(238,255,248,.45)";
  ctx.fillRect(0, 490, W, 3);
  ctx.fillStyle = "rgba(238,255,248,.12)";
  ctx.fillRect(0, 493, W, 1);

  /* 赞助横幅：只铺在两侧墙之间 */
  ctx.fillStyle = "rgba(6,29,23,.55)";
  ctx.fillRect(0, 420, W, 54);
  ctx.fillStyle = "rgba(255,255,255,.06)";
  ctx.fillRect(0, 420, W, 1);
  ctx.fillRect(0, 473, W, 1);
  ctx.font = "700 15px ui-monospace,Consolas,monospace";
  ctx.textAlign = "center";
  for (const bx of [328, 640, 952]) {
    ctx.fillStyle = "rgba(236,244,240,.58)";
    ctx.fillText("像素校园 · CAMPUS BADMINTON", bx, 454);
  }
  ctx.fillStyle = "rgba(240,181,90,.5)";
  for (const bx of [484, 796]) ctx.fillRect(bx, 441, 5, 18);

  /* 场号牌 */
  ctx.fillStyle = "rgba(186,42,36,.88)";
  ctx.beginPath();
  ctx.roundRect(1020, 396, 42, 48, 4);
  ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.font = "800 28px 'Segoe UI',sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("5", 1041, 432);

  /* 墙脚 */
  ctx.fillStyle = "rgba(4,20,16,.7)";
  ctx.fillRect(0, FLOOR_BACK - 9, W, 9);
  ctx.fillStyle = "rgba(255,255,255,.07)";
  ctx.fillRect(0, FLOOR_BACK - 9, W, 1);
}

function drawFloor() {
  const backY = FLOOR_BACK, frontY = H;

  /* 绿色塑胶地胶 */
  const mat = ctx.createLinearGradient(0, backY, 0, frontY);
  mat.addColorStop(0, "#1c513c");
  mat.addColorStop(0.32, "#22654b");
  mat.addColorStop(0.72, "#2a7a5a");
  mat.addColorStop(1, "#338a66");
  ctx.fillStyle = mat;
  ctx.fillRect(0, backY, W, frontY - backY);

  const shade = ctx.createLinearGradient(0, backY, 0, backY + 66);
  shade.addColorStop(0, "rgba(0,0,0,.4)");
  shade.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = shade;
  ctx.fillRect(0, backY, W, 66);

  /* 地胶卷材接缝：朝灭点收拢，保留纵深 */
  const vpY = -140;
  for (let x = -60; x <= W + 60; x += 128) {
    const farX = W / 2 + (x - W / 2) * ((backY - vpY) / (frontY - vpY));
    ctx.strokeStyle = "rgba(8,34,25,.22)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(farX, backY);
    ctx.lineTo(x, frontY);
    ctx.stroke();
    ctx.strokeStyle = "rgba(190,255,226,.05)";
    ctx.beginPath();
    ctx.moveTo(farX + 2, backY);
    ctx.lineTo(x + 2, frontY);
    ctx.stroke();
  }
  for (const t of [0.22, 0.5, 0.78]) {
    const y = backY + (frontY - backY) * t;
    ctx.strokeStyle = "rgba(8,34,25,.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  /* 顶灯在地胶上的反光 */
  for (let x = 90; x < W; x += 185) {
    for (const [cy, rx, ry, a] of [[600, 120, 12, 0.07], [640, 150, 16, 0.05]]) {
      const g = ctx.createRadialGradient(x, cy, 2, x, cy, rx);
      g.addColorStop(0, `rgba(255,252,236,${a})`);
      g.addColorStop(1, "rgba(255,252,236,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const sheen = ctx.createLinearGradient(0, backY, 0, backY + 60);
  sheen.addColorStop(0, "rgba(200,255,230,.12)");
  sheen.addColorStop(1, "rgba(200,255,230,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, backY, W, 60);
}

function drawWalls() {
  ctx.save();
  const farY = FLOOR_BACK + 10;
  const farScale = floorScale(farY);
  const backL = sx(COURT_LEFT, farScale);
  const backR = sx(COURT_RIGHT, farScale);
  const nearL = sx(COURT_LEFT, 1);
  const nearR = sx(COURT_RIGHT, 1);

  for (const side of [0, 1]) {
    const left = side === 0;
    const outer = left ? 0 : W;
    const backX = left ? backL : backR;
    const nearX = left ? nearL : nearR;
    const x0 = left ? 0 : backR;
    const x1 = left ? backL : W;
    const w = x1 - x0;
    const inward = left ? 1 : -1;
    const baseY = (x) => {
      const y = farY + (x - backX) * (H - farY) / (nearX - backX);
      return Math.min(H, y);
    };

    /* 上部灰色墙面 */
    const gray = ctx.createLinearGradient(outer, 0, backX, 0);
    gray.addColorStop(0, "#65777d");
    gray.addColorStop(0.42, "#8e9fa4");
    gray.addColorStop(0.82, "#b6c3c7");
    gray.addColorStop(1, "#cbd7da");
    ctx.fillStyle = gray;
    ctx.fillRect(x0, 150, w, 230);
    ctx.strokeStyle = "rgba(52,70,76,.2)";
    ctx.lineWidth = 1;
    for (let x = x0 + 52; x < x1 - 2; x += 52) {
      ctx.beginPath();
      ctx.moveTo(x, 150);
      ctx.lineTo(x, 380);
      ctx.stroke();
    }
    const topGlow = ctx.createLinearGradient(0, 150, 0, 248);
    topGlow.addColorStop(0, "rgba(255,250,232,.18)");
    topGlow.addColorStop(1, "rgba(255,250,232,0)");
    ctx.fillStyle = topGlow;
    ctx.fillRect(x0, 150, w, 98);

    /* 下部绿色软包：底边与球场底线同一条透视线 */
    const green = ctx.createLinearGradient(outer, 0, backX, 0);
    green.addColorStop(0, "#06241b");
    green.addColorStop(0.42, "#0b4a38");
    green.addColorStop(0.78, "#12624a");
    green.addColorStop(1, "#1c7d5e");
    ctx.fillStyle = green;
    ctx.beginPath();
    if (left) {
      ctx.moveTo(0, 380);
      ctx.lineTo(backL, 380);
      ctx.lineTo(backL, farY);
      ctx.lineTo(nearL, H);
      ctx.lineTo(0, H);
    } else {
      ctx.moveTo(backR, 380);
      ctx.lineTo(W, 380);
      ctx.lineTo(W, H);
      ctx.lineTo(nearR, H);
      ctx.lineTo(backR, farY);
    }
    ctx.closePath();
    ctx.fill();

    /* 软包分块：竖缝随地面斜线收口 */
    for (let x = x0 + 44; x < x1 - 4; x += 44) {
      ctx.strokeStyle = "rgba(3,20,15,.36)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, 384);
      ctx.lineTo(x, baseY(x) - 4);
      ctx.stroke();
      ctx.strokeStyle = "rgba(170,255,220,.08)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 2, 384);
      ctx.lineTo(x + 2, baseY(x) - 4);
      ctx.stroke();
    }
    for (let gy = 424; gy < 580; gy += 46) {
      ctx.fillStyle = "rgba(3,20,15,.32)";
      ctx.fillRect(x0, gy, w, 2);
      ctx.fillStyle = "rgba(170,255,220,.08)";
      ctx.fillRect(x0, gy + 2, w, 1);
    }

    /* 墙上白线 */
    ctx.fillStyle = "rgba(238,255,248,.7)";
    ctx.fillRect(x0, 490, w, 3);
    ctx.fillStyle = "rgba(238,255,248,.18)";
    ctx.fillRect(x0, 493, w, 1);

    /* 灰绿交界压条 */
    ctx.fillStyle = "#dce8e2";
    ctx.fillRect(x0, 377, w, 4);
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.fillRect(x0, 381, w, 2);

    /* 踢脚：沿球场底线方向 */
    ctx.beginPath();
    if (left) {
      ctx.moveTo(backL, farY - 12);
      ctx.lineTo(nearL, H - 12);
      ctx.lineTo(nearL, H);
      ctx.lineTo(backL, farY);
    } else {
      ctx.moveTo(backR, farY - 12);
      ctx.lineTo(nearR, H - 12);
      ctx.lineTo(nearR, H);
      ctx.lineTo(backR, farY);
    }
    ctx.closePath();
    ctx.fillStyle = "rgba(3,16,12,.82)";
    ctx.fill();
    ctx.strokeStyle = "rgba(170,255,220,.18)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (left) {
      ctx.moveTo(backL, farY - 12);
      ctx.lineTo(nearL, H - 12);
    } else {
      ctx.moveTo(backR, farY - 12);
      ctx.lineTo(nearR, H - 12);
    }
    ctx.stroke();

    /* 阴角：靠后墙一侧压暗 */
    const shade = ctx.createLinearGradient(backX - inward * 34, 0, backX, 0);
    shade.addColorStop(0, "rgba(0,0,0,0)");
    shade.addColorStop(0.72, "rgba(0,0,0,.15)");
    shade.addColorStop(1, "rgba(0,0,0,.34)");
    ctx.fillStyle = shade;
    ctx.fillRect(Math.min(backX, backX - inward * 34), 150, 34, farY - 150);
    ctx.fillStyle = "rgba(0,0,0,.45)";
    ctx.fillRect(backX - (inward > 0 ? 1 : 0), 150, 2, farY - 150);
    ctx.fillStyle = "rgba(255,255,255,.16)";
    ctx.fillRect(backX - (inward > 0 ? 3 : -1), 150, 1, farY - 150);

    /* 顶部压条 */
    ctx.fillStyle = "rgba(223,234,229,.85)";
    ctx.fillRect(x0, 148, w, 3);
    ctx.fillStyle = "rgba(0,0,0,.28)";
    ctx.fillRect(x0, 151, w, 2);
  }
  ctx.restore();
}

function drawCourt() {
  const farY = FLOOR_BACK + 10;
  const nearY = GROUND + 32;
  const fs = floorScale(farY), ns = floorScale(nearY);
  const lf = sx(COURT_LEFT, fs), rf = sx(COURT_RIGHT, fs);
  const ln = sx(COURT_LEFT, ns), rn = sx(COURT_RIGHT, ns);

  ctx.save();

  /* 场内略亮的绿色地胶 */
  const courtMat = ctx.createLinearGradient(0, farY, 0, nearY);
  courtMat.addColorStop(0, "rgba(120,230,180,.05)");
  courtMat.addColorStop(0.5, "rgba(120,230,180,.09)");
  courtMat.addColorStop(1, "rgba(150,245,200,.13)");
  ctx.fillStyle = courtMat;
  ctx.beginPath();
  ctx.moveTo(lf, farY);
  ctx.lineTo(rf, farY);
  ctx.lineTo(rn, nearY);
  ctx.lineTo(ln, nearY);
  ctx.closePath();
  ctx.fill();

  const line = (x1, y1, x2, y2, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };

  const outer = "rgba(248,255,252,.95)";
  const inner = "rgba(248,255,252,.8)";

  /* 场边线与底线 */
  line(lf, farY, rf, farY, outer, 2.6);
  line(ln, nearY, rn, nearY, outer, 3.4);
  line(lf, farY, ln, nearY, outer, 2.6);
  line(rf, farY, rn, nearY, outer, 2.6);

  /* 双打后发球线 */
  for (const s of [COURT_LEFT + 62, COURT_RIGHT - 62]) {
    line(sx(s, fs), farY, sx(s, ns), nearY, "rgba(248,255,252,.55)", 1.6);
  }

  /* 前发球线 */
  for (const s of [SHORT_LEFT, SHORT_RIGHT]) {
    line(sx(s, fs), farY, sx(s, ns), nearY, inner, 2);
  }

  /* 中线 */
  ctx.setLineDash([8, 10]);
  line(W / 2, farY, W / 2, nearY, "rgba(248,255,252,.4)", 1.4);
  ctx.setLineDash([]);

  /* 白色边线在地胶上的柔光 */
  ctx.globalAlpha = 0.12;
  line(lf, farY, ln, nearY, "#d9fff0", 6);
  line(rf, farY, rn, nearY, "#d9fff0", 6);
  ctx.globalAlpha = 1;

  ctx.restore();
}

function drawServeZone(snap) {
  if (!snap || (snap.mode !== "count" && snap.mode !== "serve")) return;
  const z = snap.serveTarget;
  if (!z) return;
  const p = snap.sides[0] === z.side ? 0 : 1;
  const accent = P_COLORS[p];
  const farY = FLOOR_BACK + 14;
  const nearY = GROUND + 26;
  const fs = floorScale(farY), ns = floorScale(nearY);
  const x0f = sx(z.x0, fs), x1f = sx(z.x1, fs);
  const x0n = sx(z.x0, ns), x1n = sx(z.x1, ns);
  ctx.save();
  ctx.fillStyle = p === 0 ? "rgba(240,181,90,.11)" : "rgba(95,214,196,.10)";
  ctx.beginPath();
  ctx.moveTo(x0f, farY);
  ctx.lineTo(x1f, farY);
  ctx.lineTo(x1n, nearY);
  ctx.lineTo(x0n, nearY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.7;
  ctx.setLineDash([7, 6]);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = accent;
  ctx.font = "700 11px ui-monospace,Consolas,monospace";
  ctx.textAlign = "center";
  ctx.fillText("接发球区", (x0n + x1n) / 2, GROUND + 17);
  ctx.restore();
}

function drawNet() {
  ctx.save();
  const nearX = NET_X + 7;
  const farX = NET_X - 7;
  const nearBase = GROUND + 32;
  const farBase = FLOOR_BACK + 10;
  const nearTop = nearBase - (GROUND - NET_TOP) * floorScale(nearBase);
  const farTop = farBase - (GROUND - NET_TOP) * floorScale(farBase);
  const netLift = 30;
  const nearBottom = nearBase - netLift;
  const farBottom = farBase - netLift * floorScale(farBase);
  const midTopY = (nearTop + farTop) / 2 + 1.2;
  const midBaseY = (nearBottom + farBottom) / 2 + 5;
  const sag = 5;

  const netPath = () => {
    ctx.beginPath();
    ctx.moveTo(nearX, nearTop);
    ctx.quadraticCurveTo(NET_X, midTopY, farX, farTop);
    ctx.lineTo(farX, farBottom);
    ctx.quadraticCurveTo(NET_X, midBaseY, nearX, nearBottom);
    ctx.closePath();
  };

  /* 网后落影 */
  ctx.save();
  ctx.translate(4, 5);
  netPath();
  ctx.fillStyle = "rgba(4,22,17,.24)";
  ctx.fill();
  ctx.restore();

  /* 远端网柱先画，让网面有一点前后层次 */
  const post = (x, baseY, topY, w) => {
    ctx.fillStyle = "rgba(0,0,0,.26)";
    ctx.beginPath();
    ctx.ellipse(x, baseY + 2, w * 1.7, w * 0.58, 0, 0, Math.PI * 2);
    ctx.fill();
    const gold = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    gold.addColorStop(0, "#7a5519");
    gold.addColorStop(0.35, "#f6d27c");
    gold.addColorStop(0.62, "#d9a63f");
    gold.addColorStop(1, "#6e4a15");
    ctx.fillStyle = gold;
    ctx.fillRect(x - w / 2, topY, w, baseY - topY);
    ctx.fillStyle = "rgba(255,240,180,.7)";
    ctx.fillRect(x - w * 0.22, topY + 3, w * 0.18, baseY - topY - 5);
    ctx.fillStyle = "#ffe1a1";
    ctx.beginPath();
    ctx.arc(x, topY - 1, w * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(90,62,20,.6)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "rgba(255,225,150,.5)";
    ctx.beginPath();
    ctx.ellipse(x, baseY - 1, w * 1.15, w * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
  };

  post(farX, farBase, farTop - 10, 3.8);

  /* 网面与细网孔 */
  ctx.save();
  netPath();
  ctx.clip();
  ctx.fillStyle = "rgba(238,248,242,.04)";
  ctx.fillRect(farX - 3, farTop - 2, nearX - farX + 6, nearBottom - farTop + 6);
  ctx.strokeStyle = "rgba(236,248,241,.38)";
  ctx.lineWidth = 0.65;
  for (let i = 1; i < 5; i++) {
    const t = i / 5;
    const x = farX + (nearX - farX) * t;
    ctx.beginPath();
    ctx.moveTo(x, farTop + (nearTop - farTop) * t);
    ctx.lineTo(x, farBottom + (nearBottom - farBottom) * t);
    ctx.stroke();
  }
  for (let j = 1; j < 23; j++) {
    const u = j / 23;
    ctx.beginPath();
    ctx.moveTo(farX, farTop + (farBottom - farTop) * u);
    ctx.lineTo(nearX, nearTop + (nearBottom - nearTop) * u);
    ctx.stroke();
  }
  ctx.restore();

  /* 中央白色网带 */
  const strapTop = (nearTop + farTop) / 2 + 1.2;
  const strapBottom = (nearBottom + farBottom) / 2 + 5;
  ctx.fillStyle = "rgba(250,253,250,.55)";
  ctx.fillRect(NET_X - 1, strapTop, 2, strapBottom - strapTop);
  ctx.fillStyle = "#2a3330";
  ctx.beginPath();
  ctx.roundRect(NET_X - 2.5, strapBottom - 5, 5, 4, 1.3);
  ctx.fill();

  /* 白色顶部网带 */
  ctx.lineCap = "round";
  ctx.strokeStyle = "#f4f8f5";
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(nearX, nearTop);
  ctx.quadraticCurveTo(NET_X, midTopY, farX, farTop);
  ctx.stroke();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(nearX, nearTop - 1);
  ctx.quadraticCurveTo(NET_X, midTopY - 1, farX, farTop - 1);
  ctx.stroke();
  ctx.strokeStyle = "rgba(96,118,110,.35)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(nearX, nearTop + 2);
  ctx.quadraticCurveTo(NET_X, midTopY + 2, farX, farTop + 2);
  ctx.stroke();

  /* 下网带 */
  ctx.strokeStyle = "#eef6f1";
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(nearX, nearBottom);
  ctx.quadraticCurveTo(NET_X, midBaseY, farX, farBottom);
  ctx.stroke();
  ctx.strokeStyle = "rgba(96,118,110,.35)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(nearX, nearBottom + 2);
  ctx.quadraticCurveTo(NET_X, midBaseY + 2, farX, farBottom + 2);
  ctx.stroke();

  /* 近端网柱 */
  post(nearX, nearBase, nearTop - 14, 5.2);

  /* 地面浅影，沿中线铺开 */
  const shadow = ctx.createRadialGradient(NET_X, GROUND + 5, 2, NET_X, GROUND + 5, 110);
  shadow.addColorStop(0, "rgba(0,0,0,.18)");
  shadow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = shadow;
  ctx.fillRect(NET_X - 110, GROUND - 10, 220, 30);
  ctx.restore();
}

function drawTrail() {
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    ctx.globalAlpha = Math.max(0, t.life / 0.35) * 0.35;
    ctx.fillStyle = "#fff1c9";
    ctx.beginPath();
    ctx.arc(sx(t.x), t.y, 2.2 + (i / trail.length) * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawRacket(pose, accent, opts = {}) {
  const ghost = !!opts.ghost;
  const base = pose.base;
  const hx = pose.x, hy = pose.y;
  const dx = hx - base.x, dy = hy - base.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const nx = -uy, ny = ux;
  const ang = Math.atan2(dy, dx);
  const rx = 25, ry = 15;

  ctx.save();
  ctx.lineCap = "round";

  if (ghost) {
    ctx.globalAlpha = opts.alpha != null ? opts.alpha : 0.18;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(hx, hy, rx, ry, ang, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  /* 拍柄 + 缠带 */
  const gripLen = Math.min(26, len * 0.36);
  ctx.strokeStyle = "#1d2429";
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(base.x, base.y);
  ctx.lineTo(base.x + ux * gripLen, base.y + uy * gripLen);
  ctx.stroke();
  ctx.strokeStyle = "rgba(235,240,245,.32)";
  ctx.lineWidth = 0.9;
  for (let i = 4; i < gripLen; i += 4.5) {
    ctx.beginPath();
    ctx.moveTo(base.x + ux * i + nx * 3.2, base.y + uy * i + ny * 3.2);
    ctx.lineTo(base.x + ux * i - nx * 3.2, base.y + uy * i - ny * 3.2);
    ctx.stroke();
  }

  /* 拍杆 */
  const shaftEnd = len - rx * 0.65;
  ctx.strokeStyle = "#cbd4da";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(base.x + ux * gripLen, base.y + uy * gripLen);
  ctx.lineTo(base.x + ux * shaftEnd, base.y + uy * shaftEnd);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.75)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(base.x + ux * gripLen + nx, base.y + uy * gripLen + ny);
  ctx.lineTo(base.x + ux * shaftEnd + nx, base.y + uy * shaftEnd + ny);
  ctx.stroke();

  /* 三通分叉 */
  const throatX = base.x + ux * (len - rx * 0.75);
  const throatY = base.y + uy * (len - rx * 0.75);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(throatX + ux * 2, throatY + uy * 2);
  ctx.lineTo(throatX + nx * 8, throatY + ny * 8);
  ctx.moveTo(throatX + ux * 2, throatY + uy * 2);
  ctx.lineTo(throatX - nx * 8, throatY - ny * 8);
  ctx.stroke();

  /* 拍框投影 */
  ctx.save();
  ctx.translate(hx + 1.5, hy + 2);
  ctx.rotate(ang);
  ctx.strokeStyle = "rgba(0,0,0,.25)";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  /* 拍框 + 拍线 */
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(ang);
  const frame = ctx.createLinearGradient(-rx, 0, rx, 0);
  frame.addColorStop(0, "#f7fbf8");
  frame.addColorStop(0.45, accent);
  frame.addColorStop(1, "#39434a");
  ctx.strokeStyle = frame;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(0, 0, rx - 1.8, ry - 1.8, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.strokeStyle = "rgba(250,252,248,.62)";
  ctx.lineWidth = 0.75;
  for (let i = -2; i <= 2; i++) {
    const ox = i * 6.2;
    ctx.beginPath();
    ctx.moveTo(ox, -ry);
    ctx.lineTo(ox, ry);
    ctx.stroke();
  }
  for (let i = -2; i <= 2; i++) {
    const oy = i * 5.2;
    ctx.beginPath();
    ctx.moveTo(-rx, oy);
    ctx.lineTo(rx, oy);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = "rgba(255,255,255,.8)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx - 1.2, ry - 1.2, 0, Math.PI * 1.08, Math.PI * 1.82);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.ellipse(rx - 1.2, 0, 2.8, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.beginPath();
  ctx.ellipse(rx - 1.8, -1.5, 1, 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

const PLAYER_THEMES = [
  { kit: "#f0a13c", light: "#ffd38c", dark: "#a95f16", shorts: "#1a2836", hair: "#2b1a11", skin: "#f3c9a0", skinShade: "#d6ac82", shoe: "#1a1d22", sole: "#f6f2e8" },
  { kit: "#57d7c0", light: "#a7f6e7", dark: "#1f8a76", shorts: "#172a33", hair: "#15211f", skin: "#f3c9a0", skinShade: "#d6ac82", shoe: "#152126", sole: "#f6f2e8" },
];

function drawPlayer(snap, p) {
  const pv = playerView(snap, p);
  const side = snap.sides[p];
  const accent = P_COLORS[p];
  const theme = PLAYER_THEMES[p] || PLAYER_THEMES[0];
  const dir = side === 0 ? 1 : -1;
  const px = sx(pv.x);
  const footY = GROUND - pv.y;
  const swingT = pv.swing > 0 ? Math.max(0, Math.min(1, 1 - pv.swing / SWING_TIME)) : 0;
  const swingK = pv.swing > 0 ? Math.sin(swingT * Math.PI) : 0;
  const isSmash = pv.swingType === "smash";
  const lean = pv.swing > 0 ? dir * (isSmash ? 3 + 13 * swingT : -5 * swingK) : 0;
  const hip = { x: px, y: footY - 55 };
  const neck = { x: px + lean * 0.55, y: footY - 101 };
  const shoulder = { x: px + lean * 0.55, y: footY - 95 };
  const head = { x: px + dir * 2 + lean * 0.9, y: footY - 119 };
  const moving = !!pv.moving;
  const phase = pv.runPhase || 0;
  const pose = racketPoseFor(px, pv.y, side, pv.swing, pv.swingType);

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.25)";
  ctx.beginPath();
  ctx.ellipse(px, GROUND + 7, pv.y > 0 ? 36 : 48, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const limb = (x1, y1, x2, y2, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const joint = (x, y, r, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const shoe = (fx, fy, color, sole) => {
    ctx.save();
    ctx.translate(fx, fy - 1);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-7, -5, 14, 7, 3);
    ctx.fill();
    ctx.fillStyle = sole;
    ctx.beginPath();
    ctx.roundRect(-6, -1, 12, 2.5, 1.2);
    ctx.fill();
    ctx.restore();
  };

  let legA, legB;
  if (!pv.onGround) {
    legA = { x: px - dir * 20, y: footY - 22 };
    legB = { x: px + dir * 12, y: footY - 30 };
  } else if (moving) {
    const stride = Math.sin(phase) * 17;
    legA = { x: px - stride, y: footY };
    legB = { x: px + stride, y: footY };
  } else {
    legA = { x: px - 13, y: footY };
    legB = { x: px + 13, y: footY };
  }

  /* 后面的腿 */
  const kneeA = { x: hip.x + (legA.x - hip.x) * 0.46, y: hip.y + (legA.y - hip.y) * 0.5 };
  limb(hip.x, hip.y, kneeA.x, kneeA.y, theme.skinShade, 6);
  limb(kneeA.x, kneeA.y, legA.x, legA.y, theme.skinShade, 5.5);
  joint(kneeA.x, kneeA.y, 2.8, theme.skinShade);
  ctx.strokeStyle = "rgba(240,242,238,.7)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(legA.x - 3.2, legA.y - 8);
  ctx.lineTo(legA.x + 3.2, legA.y - 8);
  ctx.stroke();
  shoe(legA.x, legA.y, "#2a2f35", "rgba(220,225,228,.55)");

  /* 前面的腿 */
  const kneeB = { x: hip.x + (legB.x - hip.x) * 0.46, y: hip.y + (legB.y - hip.y) * 0.5 };
  limb(hip.x, hip.y, kneeB.x, kneeB.y, theme.skin, 6);
  limb(kneeB.x, kneeB.y, legB.x, legB.y, theme.skin, 5.5);
  joint(kneeB.x, kneeB.y, 2.8, theme.skin);
  ctx.strokeStyle = "rgba(248,246,240,.95)";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(legB.x - 3.2, legB.y - 8);
  ctx.lineTo(legB.x + 3.2, legB.y - 8);
  ctx.stroke();
  shoe(legB.x, legB.y, theme.shoe, theme.sole);

  /* 短裤 */
  ctx.fillStyle = theme.shorts;
  ctx.beginPath();
  ctx.roundRect(px - 10, hip.y - 6, 20, 18, 5);
  ctx.fill();
  ctx.fillStyle = theme.kit;
  ctx.fillRect(px - 10, hip.y + 8, 20, 2.5);
  ctx.fillStyle = "rgba(255,255,255,.6)";
  ctx.fillRect(px - 1, hip.y - 5, 2, 11);

  /* 队服 */
  const jerseyTop = shoulder.y + 2;
  const jerseyBot = hip.y - 1;
  const jersey = ctx.createLinearGradient(0, jerseyTop, 0, jerseyBot);
  jersey.addColorStop(0, theme.light);
  jersey.addColorStop(0.55, theme.kit);
  jersey.addColorStop(1, theme.dark);
  ctx.fillStyle = jersey;
  ctx.beginPath();
  ctx.moveTo(px - 11, jerseyTop + 2);
  ctx.quadraticCurveTo(px, jerseyTop - 4, px + 11, jerseyTop + 2);
  ctx.lineTo(px + 9, jerseyBot);
  ctx.quadraticCurveTo(px, jerseyBot + 4, px - 9, jerseyBot);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "rgba(255,255,255,.72)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(px - 7.5, jerseyTop + 5);
  ctx.lineTo(px - 6.5, jerseyBot - 2);
  ctx.moveTo(px + 7.5, jerseyTop + 5);
  ctx.lineTo(px + 6.5, jerseyBot - 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(24,30,34,.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(px - 4, jerseyTop + 1.5);
  ctx.lineTo(px, jerseyTop + 5);
  ctx.lineTo(px + 4, jerseyTop + 1.5);
  ctx.stroke();

  ctx.fillStyle = "rgba(255,255,255,.9)";
  ctx.font = "800 9px 'Segoe UI',sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(p + 1), px, jerseyTop + 19);

  /* 非持拍手 */
  const offArm = {
    x: px - dir * (25 + (isSmash ? 18 * swingT : -6 * swingK)),
    y: footY - 70 + (isSmash ? -10 * swingK : -16 * swingK),
  };
  const elbowOff = {
    x: shoulder.x + (offArm.x - shoulder.x) * 0.55 + dir * 3,
    y: shoulder.y + (offArm.y - shoulder.y) * 0.55 + 6,
  };
  limb(shoulder.x, shoulder.y, elbowOff.x, elbowOff.y, theme.skin, 5.5);
  limb(elbowOff.x, elbowOff.y, offArm.x, offArm.y, theme.skin, 5);
  joint(offArm.x, offArm.y, 4, theme.skin);
  limb(offArm.x - dir * 3, offArm.y - 4, offArm.x - dir * 3, offArm.y + 4, "#f6f2e8", 2);

  /* 持拍手 */
  limb(shoulder.x, shoulder.y, pose.base.x, pose.base.y, theme.skin, 5.5);
  limb(pose.base.x - dir * 3, pose.base.y - 4, pose.base.x - dir * 3, pose.base.y + 4, "#f6f2e8", 2);

  /* 头、头发、头带、脸 */
  limb(neck.x, neck.y + 1, shoulder.x, shoulder.y + 3, theme.skinShade, 4);
  ctx.fillStyle = theme.skin;
  ctx.strokeStyle = "rgba(54,36,20,.55)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(head.x, head.y, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(head.x, head.y, 14.2, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = theme.hair;
  ctx.beginPath();
  ctx.arc(head.x, head.y, 15.5, Math.PI * 1.02, Math.PI * 2.02);
  ctx.lineTo(head.x + 13, head.y + 2);
  ctx.quadraticCurveTo(head.x + 4, head.y - 6, head.x - 13, head.y + 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(head.x, head.y - 1, 14, Math.PI * 1.06, Math.PI * 1.94);
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.6)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(head.x, head.y - 2.6, 14.2, Math.PI * 1.12, Math.PI * 1.88);
  ctx.stroke();
  ctx.restore();

  const flap = moving ? Math.sin(phase * 1.5) * 2 : 0;
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(head.x - dir * 13, head.y - 5);
  ctx.lineTo(head.x - dir * 23, head.y - 1 + flap);
  ctx.lineTo(head.x - dir * 14, head.y + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#1a2026";
  ctx.beginPath();
  ctx.ellipse(head.x + dir * 6, head.y + 1.5, 1.8, 2.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(40,28,18,.7)";
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(head.x + dir * 3.5, head.y - 4);
  ctx.lineTo(head.x + dir * 8.5, head.y - 3);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(head.x + dir * 4.5, head.y + 7, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  /* 挥拍残影 */
  if (pv.swing > 0) {
    for (let i = 3; i >= 1; i--) {
      const gp = racketPoseFor(px, pv.y, side, Math.min(SWING_TIME, pv.swing + i * 0.03), pv.swingType);
      drawRacket(gp, accent, { ghost: true, alpha: 0.2 - i * 0.045 });
    }
  }

  drawRacket(pose, accent);
  joint(pose.base.x, pose.base.y, 4.2, theme.skin);
  ctx.strokeStyle = "rgba(40,28,18,.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(pose.base.x, pose.base.y, 4.2, 0, Math.PI * 2);
  ctx.stroke();

  if (p === myPlayer) {
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.roundRect(px - 14, footY - 158, 28, 16, 4);
    ctx.fill();
    ctx.fillStyle = "#0a1018";
    ctx.font = "700 10px ui-monospace,Consolas,monospace";
    ctx.textAlign = "center";
    ctx.fillText("你", px, footY - 147);
  }
  ctx.restore();
}

function drawShuttle(snap) {
  if (!snap) return;
  const sh = snap.shuttle;
  if (!sh || (snap.mode === "wait" && !sh.active && !sh.held)) return;
  const x = sx(sh.x), y = sh.y;
  const vx = (sh.vx || 0) * SCENE_SCALE;
  const vy = sh.vy || 0;
  const speed = Math.hypot(vx, vy);
  const ang = speed > 24 ? Math.atan2(vy, vx) : 0;
  const ux = Math.cos(ang), uy = Math.sin(ang);
  const nx = -uy, ny = ux;

  if (sh.active) {
    const h = Math.max(0, GROUND - y);
    const shadow = ctx.createRadialGradient(x, GROUND + 5, 1, x, GROUND + 5, 26);
    shadow.addColorStop(0, `rgba(0,0,0,${0.26 * Math.max(0.16, 1 - h / 640)})`);
    shadow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = shadow;
    ctx.fillRect(x - 28, GROUND, 56, 16);
  }

  const corkR = 5.2;
  const tailX = x - ux * 17, tailY = y - uy * 17;

  /* 羽毛裙 */
  ctx.save();
  ctx.fillStyle = "rgba(249,251,247,.86)";
  ctx.beginPath();
  ctx.moveTo(x + nx * 3.2, y + ny * 3.2);
  ctx.lineTo(tailX + nx * 7.4, tailY + ny * 7.4);
  ctx.quadraticCurveTo(tailX + ux * 2.5, tailY + uy * 2.5, tailX - nx * 7.4, tailY - ny * 7.4);
  ctx.lineTo(x - nx * 3.2, y - ny * 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(118,112,98,.42)";
  ctx.lineWidth = 0.9;
  ctx.stroke();

  ctx.strokeStyle = "rgba(165,158,140,.45)";
  ctx.lineWidth = 0.8;
  for (const o of [-0.62, -0.2, 0.2, 0.62]) {
    ctx.beginPath();
    ctx.moveTo(x + nx * 2.6 * o, y + ny * 2.6 * o);
    ctx.lineTo(tailX + nx * 6.6 * o, tailY + ny * 6.6 * o);
    ctx.stroke();
  }

  /* 红色箍线 */
  ctx.strokeStyle = "rgba(198,72,52,.78)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x - ux * 2.6 + nx * 3.8, y - uy * 2.6 + ny * 3.8);
  ctx.lineTo(x - ux * 2.6 - nx * 3.8, y - uy * 2.6 - ny * 3.8);
  ctx.stroke();

  /* 软木球头 */
  const cork = ctx.createRadialGradient(x - 1.6, y - 1.6, 1, x, y, corkR);
  cork.addColorStop(0, "#fffaf0");
  cork.addColorStop(1, "#e6d3ae");
  ctx.fillStyle = cork;
  ctx.beginPath();
  ctx.arc(x, y, corkR, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(150,116,70,.65)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.strokeStyle = "rgba(255,255,255,.8)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(x, y, 3.2, Math.PI * 1.05, Math.PI * 1.62);
  ctx.stroke();
  ctx.restore();

  if (sh.held) {
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = "#f0b55a";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawEffects() {
  if (effects.flash > 0 && effects.flashPos) {
    const a = effects.flash / 0.14;
    ctx.globalAlpha = a * 0.8;
    ctx.strokeStyle = "#fff4cf";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx(effects.flashPos.x), effects.flashPos.y, 12 + (1 - a) * 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (effects.smash > 0 && effects.smashPos) {
    const a = Math.min(1, effects.smash / 0.55);
    ctx.globalAlpha = a;
    ctx.fillStyle = "#ffd98f";
    ctx.font = "800 22px 'Microsoft YaHei',sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("扣杀!", sx(effects.smashPos.x), effects.smashPos.y - 26 - (1 - a) * 18);
    ctx.globalAlpha = 1;
  }
  if (effects.net > 0 && effects.netPos) {
    ctx.globalAlpha = effects.net / 0.2;
    ctx.strokeStyle = "#e8f2ff";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(sx(effects.netPos.x), effects.netPos.y, 18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  if (effects.wall > 0 && effects.wallPos) {
    const a = effects.wall / 0.24;
    const dir = effects.wallSide;
    const wx = sx(effects.wallPos.x);
    ctx.globalAlpha = a * 0.85;
    ctx.strokeStyle = "#d6e8ff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(wx, effects.wallPos.y, 12 + (1 - a) * 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = a * 0.4;
    ctx.fillStyle = "#d6e8ff";
    ctx.fillRect(wx + (dir < 0 ? -2 : -6), effects.wallPos.y - 38, 8, 76);
    ctx.globalAlpha = 1;
  }
}

function updateVisual(dt, snap) {
  effects.flash = Math.max(0, effects.flash - dt);
  effects.smash = Math.max(0, effects.smash - dt);
  effects.net = Math.max(0, effects.net - dt);
  effects.wall = Math.max(0, effects.wall - dt);
  effects.shake = Math.max(0, effects.shake - dt);
  for (const t of trail) t.life -= dt;
  trail = trail.filter((t) => t.life > 0);
  if (snap && snap.shuttle && snap.shuttle.active) {
    const s = snap.shuttle;
    const last = trail[trail.length - 1];
    if (!last || Math.hypot(s.x - last.x, s.y - last.y) > 7) {
      trail.push({ x: s.x, y: s.y, life: 0.35 });
      if (trail.length > 16) trail.shift();
    }
  }
}

function resetEffects() {
  effects.flash = 0; effects.flashPos = null;
  effects.smash = 0; effects.smashPos = null;
  effects.shake = 0; effects.net = 0; effects.netPos = null;
  effects.wall = 0; effects.wallPos = null; effects.wallSide = 0;
}

function spawnHit(x, y, type) {
  effects.flash = 0.14;
  effects.flashPos = { x, y };
  if (type === "smash") {
    effects.smash = 0.55;
    effects.smashPos = { x, y };
    effects.shake = Math.max(effects.shake, 0.22);
  }
}

function draw() {
  requestAnimationFrame(draw);
  const now = performance.now();
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  if (host) hostUpdate(dt);
  else updateView(dt);

  const snap = getSnap();
  updateVisual(dt, snap);

  ctx.clearRect(0, 0, W, H);
  ctx.save();
  if (effects.shake > 0) {
    const s = effects.shake * 26;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  ctx.drawImage(bgCanvas, 0, 0, W, H);
  drawServeZone(snap);
  drawNet();
  if (snap) {
    const order = snap.sides[0] === 0 ? [0, 1] : [1, 0];
    for (const p of order) drawPlayer(snap, p);
  }
  drawTrail();
  drawShuttle(snap);
  drawEffects();
  ctx.restore();

  updateHUD(snap);
}

/* ---------------- HUD ---------------- */
let lastHud = {};

function setText(el, text) {
  if (el && el.textContent !== text) el.textContent = text;
}

const LED_SEGS = {
  "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc",
  "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abcdfg",
};

function renderPts(el, value) {
  if (!el) return;
  const str = String(value);
  if (el.dataset.v === str) return;
  el.dataset.v = str;
  let html = "";
  for (const ch of str) {
    const on = LED_SEGS[ch] || "";
    html += '<span class="led-digit">';
    for (const s of "abcdefg") {
      html += `<i class="${s}${on.includes(s) ? " on" : ""}"></i>`;
    }
    html += "</span>";
  }
  el.innerHTML = html;
}

function updateSideCard(card, side, snap) {
  if (!snap) return;
  const p = snap.sides[0] === side ? 0 : 1;
  const accent = P_COLORS[p];
  card.style.setProperty("--accent", accent);
  setText(card.querySelector(".name"), P_NAMES[p]);
  renderPts(card.querySelector(".pts"), snap.scores[p]);
  setText(card.querySelector(".games"), "局 " + snap.games[p]);
  const youEl = card.querySelector(".you");
  if (youEl) youEl.hidden = p !== myPlayer;
  const serveEl = card.querySelector(".serve");
  if (serveEl) {
    serveEl.hidden = !(snap.server === p && snap.mode !== "wait" && snap.mode !== "matchover");
  }
  const dot = card.querySelector(".dot");
  if (dot) dot.style.background = accent;
}

function gamePoint(snap, p) {
  if (!snap) return false;
  if (!["serve", "rally"].includes(snap.mode)) return false;
  return wouldWinGame(snap.scores[p] + 1, snap.scores[1 - p]);
}

function updateHUD(snap) {
  if (!snap) {
    updateSideCard(scoreCards[0], 0, { sides: [0, 1], scores: [0, 0], games: [0, 0], server: 0, mode: "wait" });
    updateSideCard(scoreCards[1], 1, { sides: [0, 1], scores: [0, 0], games: [0, 0], server: 0, mode: "wait" });
    setText(gameLabelEl, "等待对手");
    setText(ruleEl, "三局两胜 · 21 分");
    centerEl.hidden = false;
    setText(centerEl, localWait || "同步中…");
    setText(serveInfoEl, "");
    return;
  }

  updateSideCard(scoreCards[0], 0, snap);
  updateSideCard(scoreCards[1], 1, snap);
  setText(gameLabelEl, snap.mode === "matchover" ? "比赛结束" : `第 ${snap.game} 局`);

  let tag = "";
  if (snap.mode === "serve" || snap.mode === "rally") {
    for (const p of [0, 1]) {
      if (gamePoint(snap, p)) {
        tag = (snap.games[p] === 1 ? "赛点" : "局点") + " · " + P_NAMES[p];
        if (snap.games[p] === 1) break;
      }
    }
  }
  setText(ruleEl, tag || "三局两胜 · 21 分");

  let msg = "", sub = "";
  if (snap.mode === "wait") {
    msg = "等待对手进入";
    sub = "对手进入球场后自动开始";
  } else if (snap.mode === "count") {
    const n = Math.max(1, Math.ceil(snap.timer));
    msg = String(n);
    sub = "准备发球";
  } else if (snap.mode === "point" || snap.mode === "gameover" || snap.mode === "matchover") {
    msg = snap.message || "";
    sub = snap.subMessage || "";
    if (snap.mode === "matchover") sub += (sub ? "\n" : "") + "按 R 再来一局";
  }
  centerEl.hidden = !msg;
  setText(centerEl, msg + (sub ? "\n" + sub : ""));

  let info = "";
  if (snap.mode === "wait") {
    info = "";
  } else if (snap.mode === "count" || snap.mode === "serve") {
    const sideText = snap.serveSide === "right" ? "右发球区" : "左发球区";
    const action = snap.server === myPlayer
      ? "J 高远球发球"
      : "等待对方发球";
    info = `${nameOf(snap.server)}发球 · ${sideText} · ${action}`;
  } else if (snap.mode === "rally") {
    info = "回合中 · A/D 移动 · 空格 跳跃 · J 挑球 · K 扣杀";
  } else if (snap.mode === "point") {
    info = "下一球";
  } else if (snap.mode === "gameover") {
    info = "下一局交换场地";
  } else if (snap.mode === "matchover") {
    info = "按 R 再来一局";
  }
  setText(serveInfoEl, info);
}

/* ---------------- 网络与输入 ---------------- */
function handleRestart() {
  if (!netInfo().peerOnline) return;
  if (host) startNewMatch();
  else netSendRestart();
}

let helpOpen = false;

function setHelpOpen(open) {
  helpOpen = open;
  helpOverlay.hidden = !open;
  helpBtn.setAttribute("aria-expanded", String(open));
  if (open) {
    inputSources.clear();
    for (const k of Object.keys(localInput)) localInput[k] = false;
    prevLocal = { ...localInput };
    netSendInput(localInput);
    $("helpClose").focus();
  } else {
    helpBtn.focus();
  }
}

helpBtn.addEventListener("click", () => setHelpOpen(true));
$("helpClose").addEventListener("click", () => setHelpOpen(false));
helpOverlay.addEventListener("click", (e) => {
  if (e.target === helpOverlay) setHelpOpen(false);
});

function pressGameKey(e, source = "keyboard") {
  if (helpOpen) {
    if (e.code === "Escape") {
      e.preventDefault();
      setHelpOpen(false);
    }
    return;
  }
  if (e.code === "KeyR") {
    e.preventDefault();
    if (!e.repeat) handleRestart();
    return;
  }
  const k = KEYMAP[e.code];
  if (!k) return;
  e.preventDefault();
  if (e.repeat) return;
  const sources = inputSources.get(k) || new Set();
  sources.add(source); inputSources.set(k, sources);
  if (!localInput[k]) {
    localInput[k] = true;
    netSendInput(localInput);
  }
}

function releaseGameKey(e, source = "keyboard") {
  const k = KEYMAP[e.code];
  if (!k) return;
  e.preventDefault();
  const sources = inputSources.get(k);
  if (sources) { sources.delete(source); if (sources.size) return; }
  inputSources.delete(k);
  if (localInput[k]) {
    localInput[k] = false;
    netSendInput(localInput);
  }
}
document.addEventListener("keydown", e => pressGameKey(e));
document.addEventListener("keyup", e => releaseGameKey(e));

window.addEventListener("blur", () => {
  inputSources.clear();
  for (const k of Object.keys(localInput)) localInput[k] = false;
  netSendInput(localInput);
});

const LOBBY_ID = new URLSearchParams(location.search).get("lobby");
const EMBEDDED = new URLSearchParams(location.search).get("embed") === "1";
const APP_BASE = new URL("./", location.href);
function backToLobby() {
  const u = new URL("./", location.href);
  if (!LOBBY_ID) { location.href = u.toString(); return; }
  const q = new URLSearchParams();
  q.set("room", LOBBY_ID);
  if (EMBEDDED) q.set("embed", "1");
  u.search = q.toString();
  location.href = u.toString();
}
$("backBtn").addEventListener("click", backToLobby);
document.addEventListener("keydown", (e) => {
  if (e.code !== "Escape" || helpOpen || !LOBBY_ID) return;
  e.preventDefault();
  backToLobby();
}, true);

/* 房主在大厅点「结束本局」时，对局页的另一个人不会自己知道；每 3.5 秒问一次
   房间状态，房间回到 waiting 就退回大厅（房主自己也适用，反正他不在对局页）。 */
if (LOBBY_ID) {
  let leaving = false;
  const readLocal = (k) => { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
  const cid = readLocal("bdm_cid");
  const nm = readLocal("bdm_name") || "球友";
  setInterval(async () => {
    if (leaving || helpOpen || !cid) return;
    try {
      const r = await fetch(new URL("api/room?id=" + encodeURIComponent(LOBBY_ID), APP_BASE), {
        headers: { "X-Player-Id": cid, "X-Player-Name": encodeURIComponent(nm) },
        cache: "no-store",
      });
      if (r.status === 404) {
        leaving = true;
        localWait = "房间已关闭，正在返回球场大厅…";
        setTimeout(backToLobby, 1200);
        return;
      }
      if (!r.ok) return;
      const d = await r.json();
      if (d && d.room && d.room.status !== "playing") {
        leaving = true;
        localWait = "本局已结束，正在返回球场大厅…";
        setTimeout(backToLobby, 1200);
      }
    } catch (e) {}
  }, 3500);
}

$("restartBtn").addEventListener("click", (e) => {
  handleRestart();
  e.currentTarget.blur();
});

initNet({
  onWelcome(info) {
    host = info.isHost;
    myPlayer = info.slot - 1;
    if (!host) { maxRenderScale = 2; fitCanvas(); }
    if (host) {
      if (info.peerOnline) startNewMatch();
      else {
        waitForPeer();
        localWait = "等待对手进入";
      }
    } else {
      remote = null;
      view.ready = false;
      localWait = "正在同步比赛…";
    }
  },
  onPeerJoin() {
    host = true;
    startNewMatch();
  },
  onPeerLeave() {
    if (host) {
      M.mode = "wait";
      M.message = "对手已离开";
      M.subMessage = "等待对手重新加入";
      localWait = "等待对手重新加入";
      resetEffects();
    } else {
      remote = null;
      view.ready = false;
      localWait = "对手已离开 · 等待重新连接";
    }
  },
  onState(d) {
    if (!host) receiveState(d);
  },
  onInput(d) {
    if (!host) return;
    const before = `${remoteInput.l}${remoteInput.r}${remoteInput.jp}${remoteInput.j}${remoteInput.k}`;
    remoteInput.l = !!d.l;
    remoteInput.r = !!d.r;
    remoteInput.jp = !!d.jp;
    remoteInput.j = !!d.j;
    remoteInput.k = !!d.k;
    const after = `${remoteInput.l}${remoteInput.r}${remoteInput.jp}${remoteInput.j}${remoteInput.k}`;
    if (after !== before) sendStateNow();
  },
  onRestartRequest() {
    if (host) startNewMatch();
  },
  onDisconnect() {
    if (host) {
      M.mode = "wait";
      M.message = "连接断开";
      M.subMessage = "正在重连…";
    } else {
      remote = null;
      view.ready = false;
      localWait = "连接断开，正在重连…";
    }
  },
  onFull() {
    localWait = "房间已满，只能两个人";
  },
  onStatus(text) {
    setText($("netStatus"), text);
  },
});

/* ---------------- 调试接口 ---------------- */
window.__badminton = {
  info() {
    const snap = getSnap();
    const info = netInfo();
    return {
      room, slot: info.slot, host, myPlayer, peerOnline: info.peerOnline, open: info.open,
      mode: snap ? snap.mode : null,
      timer: snap ? +snap.timer.toFixed(2) : null,
      scores: snap ? [...snap.scores] : null,
      games: snap ? [...snap.games] : null,
      game: snap ? snap.game : null,
      sides: snap ? [...snap.sides] : null,
      server: snap ? snap.server : null,
      serveSide: snap ? snap.serveSide : null,
      serveDepth: snap ? snap.serveDepth : null,
      receiveDepth: snap ? snap.receiveDepth : null,
      positions: snap ? snap.players.map((p) => [+p.x.toFixed(1), +p.y.toFixed(1)]) : null,
      shuttle: snap ? [+snap.shuttle.x.toFixed(1), +snap.shuttle.y.toFixed(1)] : null,
      messages: snap ? [snap.message, snap.subMessage] : null,
    };
  },
  reset() {
    if (host) startNewMatch();
  },
  award(winner, reason) {
    if (host) awardPoint(winner, reason || "调试");
  },
  setScore(a, b, ga = 0, gb = 0, game = 1, server = 0) {
    if (!host) return "host only";
    M.scores = [a, b];
    M.games = [ga, gb];
    M.game = game;
    M.sides = [0, 1];
    M.matchWinner = -1;
    M.gameWinner = -1;
    M.pendingGameWin = false;
    M.pendingMatchWin = false;
    prepareServe(server);
    M.mode = "serve";
    sendStateNow();
    return "ok";
  },
  serve(server) {
    if (!host) return "host only";
    M.server = server;
    M.receiver = 1 - server;
    prepareServe(server);
    doServe(server);
    return "ok";
  },
  setLastHitter(p) {
    if (host) M.lastHitter = p;
  },
  drop(x) {
    if (!host) return "host only";
    shuttle.x = x;
    shuttle.y = GROUND;
    shuttle.active = false;
    resolveLanding(x);
    return "ok";
  },
  /* 调试用：把比赛直接摆成 rally，并把球放在指定位置，
     用来单独检查 J/K 的击球类型和出球弹道，不用等一整个回合。 */
  rallyAt(x, y, vx = 0, vy = 0) {
    if (!host) return "host only";
    M.mode = "rally";
    M.serveInFlight = false;
    M.lastHitter = -1;
    M.lastHitType = "debug";
    shuttle.x = x;
    shuttle.y = y;
    shuttle.vx = vx;
    shuttle.vy = vy;
    shuttle.active = true;
    shuttle.held = false;
    shuttle.rot = Math.atan2(vy, vx);
    M.lastShotX = x; M.lastShotY = y; M.lastShotVx = vx; M.lastShotVy = vy;
    sendStateNow();
    return "ok";
  },
  playerAt(p, x) {
    if (!host) return "host only";
    players[p].x = x;
    clampPlayer(p);
    sendStateNow();
    return players[p].x;
  },
  shot() {
    return {
      type: M.lastHitType,
      x: +shuttle.x.toFixed(1), y: +shuttle.y.toFixed(1),
      vx: +shuttle.vx.toFixed(1), vy: +shuttle.vy.toFixed(1),
      active: shuttle.active,
      contact: {
        x: +M.lastShotX.toFixed(1), y: +M.lastShotY.toFixed(1),
        vx: +M.lastShotVx.toFixed(1), vy: +M.lastShotVy.toFixed(1),
      },
    };
  },
  state() {
    return host ? buildState() : remote;
  },
};


/* 静态层缓存：背景/地板/墙/球场线都是常量，预渲染一次，每帧只贴图。 */
const bgScale = 1.5;
const bgCanvas = document.createElement("canvas");
bgCanvas.width = W * bgScale;
bgCanvas.height = H * bgScale;
const bgCtx = bgCanvas.getContext("2d");
(function buildStaticScene() {
  const keep = ctx;
  ctx = bgCtx;
  ctx.setTransform(bgScale, 0, 0, bgScale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  drawBackground();
  drawFloor();
  drawWalls();
  drawCourt();
  ctx = keep;
})();

requestAnimationFrame(draw);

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
  [[['KeyA', '向左'], ['KeyD', '向右']], [['Space', '跳跃'], ['KeyJ', '挑球/发球'], ['KeyK', '扣杀']]],
  code => pressGameKey({code, repeat:false, preventDefault(){}}, 'touch'),
  code => releaseGameKey({code, preventDefault(){}}, 'touch'),
  () => !helpOpen,
  '左右移动 · 跳跃 · 挑球发球 · 扣杀'
);
