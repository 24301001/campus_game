/* 教室斗地主 · 第一版（第一人称 / 单机：你 + 2 个机器人）
   ------------------------------------------------------------------
   教室和桌椅来自「教室单间」，规则、状态机、AI 来自服务器上那套 ddz。
   这一版只做画面：三个人坐在八角桌三边，中间的牌悬浮在桌心，
   自己的牌握在手里（挂在相机下），点牌、甩出去。 */

import * as THREE from 'three';
import { scene as mapScene, world, mergeStatic, setMapRenderer, ceilLamps } from './room.js?v=14';
import { buildFurniture } from './furniture.js?v=14';
import { loadCardTextures, makeCardMesh, makeBackMesh, handLayout, pileLayout, CARD_W } from './cards3d.js?v=15';
import { makeAvatar } from './avatar.js?v=14';
import { newGame, bid, double, act, settle } from './ddz/game.js?v=14';
import { aiBid, aiDouble, aiPlay, allPlays } from './ddz/ai.js?v=20261204-hint-fix';
import { canBeat, comboType, comboLabel, sortHand, V_LABEL, SUITS } from './ddz/cards.js?v=14';
import { connect, WS_URL } from './net.js?v=15';
import { lookFromName, accentOf } from './looks.js?v=15';

/* ── 三张桌：品字形摆在同一间教室里 ────────────────────────────────
   房间号就是桌号：301 / 302 / 303。玩家坐在自己那张桌，转头能看到
   另外两张桌上的人（谁坐哪、椅子转到哪、谁走了，由中继的 stage 广播）。 */
const TABLES = [
  { code: '301', x: 8.15, z: -0.30, label: '左前桌' },
  { code: '302', x: 9.90, z: -2.95, label: '中间桌' },
  { code: '303', x: 11.75, z: -0.30, label: '右前桌' },
];
const STAGE = 'yf301';               // 整间教室的舞台名：同 stage 的三张桌互相可见
let myTable = 0;                     // 我坐哪张桌（0/1/2），进房时按房间号定
let TABLE = TABLES[myTable];
const SEAT_A = [22.5, 142.5, 262.5].map((d) => (d * Math.PI) / 180);   // 跟 furniture.js 的三把椅子一致
const ME = 0;
const seatPos = (s, r, ti = myTable) => new THREE.Vector3(
  TABLES[ti].x + Math.cos(SEAT_A[s]) * r, 0, TABLES[ti].z + Math.sin(SEAT_A[s]) * r);
const tableOf = (code) => {
  const i = TABLES.findIndex((t) => t.code === String(code));
  return i < 0 ? 0 : i;
};

/* ── 场景：只留这一间教室 ─────────────────────────────────────────── */
const KEEP = new THREE.Box3(new THREE.Vector3(5.5, -0.2, -6.2), new THREE.Vector3(14.1, 3.25, 2.95));
mapScene.updateMatrixWorld(true);
{
  const box = new THREE.Box3(), kill = [];
  mapScene.traverse((o) => {
    if (!o.isMesh) return;
    box.setFromObject(o);
    if (!box.intersectsBox(KEEP)) kill.push(o);
  });
  for (const o of kill) o.parent && o.parent.remove(o);
  mergeStatic(world);
}
/* 三张桌各留头顶那盏灯，其余教室灯关掉 */
for (const L of ceilLamps) {
  L.visible = TABLES.some((t) => Math.abs(L.position.x - t.x) < 0.45 && Math.abs(L.position.z - t.z) < 0.45);
}

const root = new THREE.Scene();
root.background = new THREE.Color(0x0c0d0e);
root.add(mapScene);
const chairsByTable = [];             // chairsByTable[桌][0/1/2 号椅子]，各自能单独转
for (let i = 0; i < TABLES.length; i++) {
  const f = buildFurniture(TABLES[i].x, TABLES[i].z);
  chairsByTable.push(f.userData.chairs || []);
  root.add(f);
}
const chairsOf = (ti) => chairsByTable[ti] || [];

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
setMapRenderer(renderer);

/* ── 相机：坐在自己那张桌的 0 号椅子上，可以拖鼠标转头看 ─────────── */
const EYE_Y = 1.18;
const mobileUi = window.matchMedia('(max-width: 700px)');
const portraitView = () => mobileUi.matches && window.innerHeight > window.innerWidth;
let cameraRadius = portraitView() ? 1.4 : 0.80;
const cam = new THREE.PerspectiveCamera(portraitView() ? 85 : 64,
  window.innerWidth / window.innerHeight, 0.03, 60);
cam.rotation.order = 'YXZ';
let camYaw = 0, camPitch = 0, myRestYaw = 0;
const PITCH_MIN = -1.15, PITCH_MAX = 0.55;
function applyCam() { cam.rotation.set(camPitch, camYaw, 0); }
root.add(cam);

const handGroup = new THREE.Group();
cam.add(handGroup);

/* ── 桌心那摊牌的位置与朝向（跟着自己那张桌走） ───────────────────── */
const PILE_SCALE = 2.0;      // 桌心的牌比手里的放大 2 倍，隔着桌子也看得清
const UP = new THREE.Vector3(0, 1, 0);
let PILE, VIEW, RIGHT, PILE_LOCAL;

/* 换桌 / 首次进场都走这里：把相机、桌心、牌的基准方向全部搬到自己那张桌 */
function placeAtTable() {
  cam.position.copy(seatPos(ME, cameraRadius)).setY(EYE_Y);
  const home = new THREE.Vector3(TABLE.x - cam.position.x, 1.02 - cam.position.y,
                                 TABLE.z - cam.position.z).normalize();
  camYaw = Math.atan2(-home.x, -home.z);
  camPitch = Math.asin(home.y) - (portraitView() ? 0.22 : 0);
  applyCam();
  PILE = new THREE.Vector3(TABLE.x, 0.94, TABLE.z);
  VIEW = PILE.clone().sub(cam.position).setY(0).normalize();
  RIGHT = new THREE.Vector3().crossVectors(VIEW, UP).normalize();
  cam.updateMatrixWorld(true);
  PILE_LOCAL = cam.worldToLocal(PILE.clone());
  myRestYaw = camYaw;
}
placeAtTable();

const dummy = new THREE.Object3D();
function faceQuat(pos, tilt = 0) {
  dummy.position.copy(pos);
  dummy.up.set(0, 1, 0);
  dummy.lookAt(cam.position);
  const q = dummy.quaternion.clone();
  if (tilt) q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), tilt));
  return q;
}

/* ── 两个对手：体素小人（躲猫猫那套） ──────────────────────────────
   形象优先用玩家真实的 look（个人中心捏的那套，随 hi/peer/stage 从
   中继带过来）；拿不到才退回按昵称算（looks.js）。以前一律按昵称哈希，
   同一个人在地图上是自己捏的脸，进了教室却换了一张脸。 */
const avatars = [null, null, null];                      // 自己这张桌的 1/2 号位
const otherAvatars = TABLES.map(() => [null, null, null]);  // 别桌的三个座位
const otherYaw = TABLES.map(() => [0, 0, 0]);            // 别桌每个座位收到的转角
const peerLooks = [null, null, null];                    // 绝对座位 -> 真实 look（真人）
let myLook = null;                                       // 我自己的真实 look
let shownNames = '';
let mySeat = 0, isHost = false, peers = [], pending = false;  // 声明必须在下面的初始化调用之前
let inRoom = false;                      // 已连上某个房间（开局前名单要按 peers 显示）
let startRequestPending = false;

function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
    }
  });
}

/* 座位静止时朝桌心的角度 */
const restYaw = (s) => Math.atan2(-Math.cos(SEAT_A[s]), -Math.sin(SEAT_A[s]));

function makeSeatAvatar(seat, name, ti = myTable, opts = {}) {
  const look = opts.look || lookFromName(name);
  const av = makeAvatar({ name, look, accent: look.cloth || accentOf(name),
                          tag: opts.ai ? '电脑' : '' });
  const p = seatPos(seat, 0.72, ti);
  av.group.position.set(p.x, 0, p.z);
  av.group.rotation.y = restYaw(seat);
  root.add(av.group);
  av.faceCamera(cam.position);
  return av;
}

function rebuildOpponents(n1, n2, ai = [false, false]) {
  for (const s of [1, 2]) {
    const old = avatars[s];
    if (old) { root.remove(old.group); disposeGroup(old.group); }
    const abs = (mySeat + s) % 3;
    avatars[s] = makeSeatAvatar(s, s === 1 ? n1 : n2, myTable,
      { ai: ai[s - 1], look: peerLooks[abs] });
  }
}
rebuildOpponents('左家 · 机器人', '右家 · 机器人', [true, true]);
/* 我左右两家是不是机器人（相对座位 1/2 → 绝对座位） */
function botFlags() { return [isBot((mySeat + 1) % 3), isBot((mySeat + 2) % 3)]; }

/* ── 别桌：按中继发来的整间教室座位表增删小人 ─────────────────────
   只显示「人」：谁坐着、叫什么、椅子转到哪、谁走了。
   别桌的牌局细节（手牌、出的牌）不显示。 */
function syncOtherTable(ti, seats) {
  if (ti === myTable) return;
  for (let seat = 0; seat < 3; seat++) {
    const info = (seats || []).find((s) => Number(s.slot) === seat + 1);
    let av = otherAvatars[ti][seat];
    if (!info) {
      if (av) { root.remove(av.group); disposeGroup(av.group); otherAvatars[ti][seat] = null; }
      continue;
    }
    const wantName = String(info.name || '玩家');
    const wantLook = info.look || null;
    const lookKey = wantLook ? JSON.stringify(wantLook) : '';
    if (!av || av._name !== wantName || av._ai !== !!info.ai || av._lookKey !== lookKey) {
      if (av) { root.remove(av.group); disposeGroup(av.group); }
      av = makeSeatAvatar(seat, wantName, ti, { ai: info.ai, look: wantLook });
      av._name = wantName; av._ai = !!info.ai; av._lookKey = lookKey;
      otherAvatars[ti][seat] = av;
    }
    const yaw = Number(info.yaw) || 0;
    otherYaw[ti][seat] = yaw;
    av.group.rotation.y = restYaw(seat) + yaw;
    av.faceCamera(cam.position);
  }
  kick();
}

function applyOtherLook(ti, seat, yaw) {
  if (ti === myTable || !Number.isFinite(yaw)) return;
  otherYaw[ti][seat] = yaw;
  const av = otherAvatars[ti][seat];
  if (av) { av.group.rotation.y = restYaw(seat) + yaw; av.faceCamera(cam.position); kick(); }
}

/* 自己转头时，让所有名牌/气泡重新正对镜头（否则侧着看不清楚） */
function faceAllAvatars() {
  for (const av of avatars) if (av) av.faceCamera(cam.position);
  for (const row of otherAvatars) for (const av of row) if (av) av.faceCamera(cam.position);
}

/* ── 转头同步：椅子 + 人一起转 ─────────────────────────────────────
   拖鼠标转头时，把「相对座位的转角」发给别人；别人收到后把他的椅子和小人
   一起转过去 —— 所以你在别人眼里是坐在椅子上转身看教室，而不是一颗钉死的头。
   椅子在 furniture.js 里已经是独立组，原点落在椅心，转的就是朝向。 */
const lookDelta = [0, 0, 0];            // 绝对座位 → 转角（弧度，正＝向右）
const slotOf = (abs) => (abs - mySeat + 3) % 3;

function applyLook(absSeat, delta) {
  if (!Number.isFinite(delta)) return;
  lookDelta[absSeat] = delta;
  const slot = slotOf(absSeat);
  const c = chairsOf(myTable)[slot];
  if (c) c.rotation.y = restYaw(slot) + delta;
  if (slot === 0) return;               // 自己那颗头就是相机，只有椅子看得见
  const av = avatars[slot];
  if (av) { av.group.rotation.y = restYaw(slot) + delta; av.faceCamera(cam.position); }
  kick();
}

function myLookDelta() {
  let d = camYaw - myRestYaw;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/* 120ms 一次就够：肉眼看到的转身本来就是连续的，再密只是费流量 */
let sentLook = 0;
setInterval(() => {
  const d = myLookDelta();
  const mine = chairsOf(myTable)[0];
  if (mine) mine.rotation.y = restYaw(0) + d;
  if (mode !== 'net' || !net || !net.open) return;
  if (Math.abs(d - sentLook) < 0.03) return;
  sentLook = d;
  net.send({ t: 'act', s: { kind: 'look', yaw: +d.toFixed(3) } });
}, 120);

/* 机器人面前的牌背扇子：剩几张就摆几张。
   ⚠ 别贴着人摆：小人胳膊往前伸到手心正好落在 r≈0.48，牌摆在 0.50 会被两只手压住，
     自己也看不清剩几张。往前挪到 0.40（手心前面、桌子内圈 0.32 之外），谁也挡不着。 */
const fanGroups = [null, new THREE.Group(), new THREE.Group()];
for (let s = 1; s <= 2; s++) root.add(fanGroups[s]);
const fanMeshes = [[], [], []];

function buildFan(seat, n) {
  const g = fanGroups[seat];
  while (g.children.length) g.remove(g.children[0]);
  fanMeshes[seat] = [];
  const base = seatPos(seat, 0.40);
  const dir = new THREE.Vector3(Math.cos(SEAT_A[seat]), 0, Math.sin(SEAT_A[seat]));
  const tang = new THREE.Vector3(-dir.z, 0, dir.x);
  for (let i = 0; i < n; i++) {
    const m = makeBackMesh();
    const t = n === 1 ? 0 : (i / (n - 1)) * 2 - 1;
    m.position.copy(base).addScaledVector(tang, t * 0.155).setY(0.752 + i * 0.0004);
    m.rotation.set(-Math.PI / 2, 0, 0);
    m.rotateZ(-t * 0.10);
    m.scale.setScalar(0.62);
    g.add(m);
    fanMeshes[seat].push(m);
  }
}

/* ── 动画 ─────────────────────────────────────────────────────────── */
const anims = [];
let dirty = true, rafId = 0;

function animateTo(obj, to, toQ, toS, dur, delay = 0, arc = 0, done = null) {
  const p0 = obj.position.clone(), q0 = obj.quaternion.clone(), s0 = obj.scale.x;
  anims.push({ o: obj, p0, p1: to.clone(), q0, q1: toQ ? toQ.clone() : q0.clone(),
    s0, s1: toS, t: -delay, dur, arc, done });
  kick();
}

function tickAnims(dt) {
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i];
    a.t += dt;
    if (a.t < 0) continue;
    const k = Math.min(1, a.t / a.dur);
    const e = 1 - Math.pow(1 - k, 3);
    a.o.position.lerpVectors(a.p0, a.p1, e);
    if (a.arc) a.o.position.y += Math.sin(Math.PI * e) * a.arc;
    if (a.q1) a.o.quaternion.slerpQuaternions(a.q0, a.q1, e);
    a.o.scale.setScalar(a.s0 + (a.s1 - a.s0) * e);
    if (k >= 1) {
      anims.splice(i, 1);
      if (a.done) a.done();
    }
  }
  return anims.length > 0;
}

/* ── 渲染：要动才画，画完等下一帧 ─────────────────────────────────── */
let last = 0;
function frame(now) {
  rafId = 0;
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
  last = now;
  const moving = tickAnims(dt);
  if (dirty || moving) {
    dirty = false;
    renderer.render(root, cam);
    if (moving) rafId = requestAnimationFrame(frame);
    else last = 0;
  } else {
    last = 0;
  }
}
function kick() {
  dirty = true;
  if (!rafId) rafId = requestAnimationFrame(frame);
}

/* ── 手牌 ─────────────────────────────────────────────────────────── */
const handMesh = new Map();       // card.id -> mesh
const selected = new Set();
let st = null;                    // 只有单机 / 房主有真状态
let V = null;                     // 统一视图：单机/房主由 st 算，队友从网络收
let busy = false;
let handNeedsFan = false;         // 甩牌后手牌要重新排一次扇形
let mode = 'local';               // 'local' | 'net'
let aiSeats = [1, 2];
let myName = '你', roomCode = '', net = null;

function clearHand() {
  while (handGroup.children.length) handGroup.remove(handGroup.children[0]);
  handMesh.clear();
  selected.clear();
}

function buildHand(cardsIn, deal = false) {
  const cards = sortHand(cardsIn.slice());
  // 记住每张牌现在的位置，重新排扇的时候从原地滑过去，不要"啪"地跳一下
  const prev = new Map();
  for (const m of handGroup.children) {
    const id = m.userData.card && m.userData.card.id;
    if (id !== undefined) prev.set(id, { p: m.position.clone(), q: m.quaternion.clone(), s: m.scale.x });
  }
  clearHand();
  const lay = handLayout(cards.length, handMaxW());
  cards.forEach((c, i) => {
    const m = makeCardMesh(c);
    handMesh.set(c.id, m);
    handGroup.add(m);
    const L = lay[i];
    const to = new THREE.Quaternion().setFromEuler(L.rot);
    if (deal) {
      m.position.copy(PILE_LOCAL).add(new THREE.Vector3((Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.1, 0));
      m.rotation.set(0, 0, (Math.random() - 0.5) * 2);
      m.scale.setScalar(0.9);
      animateTo(m, L.pos, to, 1, 0.42, i * 0.035, 0.04);
    } else {
      const old = prev.get(c.id);
      if (old) { m.position.copy(old.p); m.quaternion.copy(old.q); m.scale.setScalar(old.s); }
      else m.position.copy(L.pos);
      animateTo(m, L.pos, to, 1, 0.18, 0, 0);
    }
  });
}

function refreshSelection() {
  const cards = V ? sortHand(V.hand.slice()) : [];
  const lay = handLayout(cards.length, handMaxW());
  cards.forEach((c, i) => {
    const m = handMesh.get(c.id);
    if (!m) return;
    const L = lay[i];
    const p = L.pos.clone();
    if (selected.has(c.id)) p.y += 0.05;
    animateTo(m, p, new THREE.Quaternion().setFromEuler(L.rot), 1, 0.12);
  });
  renderMobileHand();
}

/* 鼠标：按住拖动＝转头看四周；没拖动＝点牌。
   手牌挂在相机下，所以转头时牌不动，跟在手里一样。 */
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
let drag = null;

/* 按下就选牌（不用等松手，少一次误判的机会）；
   按住往外拖就是转头。 */
renderer.domElement.addEventListener('pointerdown', (e) => {
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, mx: 0, my: 0 };
  if (!mobileUi.matches) pickCard(e);
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  drag.x = e.clientX; drag.y = e.clientY;
  drag.mx += Math.abs(dx); drag.my += Math.abs(dy);
  if (!drag.moved && drag.mx + drag.my > 5) drag.moved = true;
  if (!drag.moved) return;
  camYaw -= dx * 0.0034;
  camPitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, camPitch - dy * 0.0034));
  applyCam();
  faceAllAvatars();
  kick();
});

window.addEventListener('pointerup', () => { drag = null; });
window.addEventListener('pointercancel', () => { drag = null; });
window.addEventListener('blur', () => { drag = null; });

function pickCard(e) {
  if (!V || !V.canAct || V.phase !== 'play') return;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, cam);
  const hit = ray.intersectObjects(handGroup.children, false)[0];
  if (!hit) return;
  const id = hit.object.userData.card.id;
  if (selected.has(id)) selected.delete(id); else selected.add(id);
  refreshSelection();
}

/* 页面上直接报错，省得黑屏了还找不到原因 */
window.addEventListener('error', (ev) => {
  try { toast('出错：' + (ev.message || '未知')); } catch (_) {}
});
window.addEventListener('unhandledrejection', (ev) => {
  try {
    const r = ev.reason;
    toast('出错：' + ((r && r.message) || r || '未知'));
  } catch (_) {}
});

/* ── 桌心的牌堆 ───────────────────────────────────────────────────── */
let pileMeshes = [];

/* 上一轮打出的牌直接清掉，不跟新牌叠在一起 */
function clearPile() {
  for (const m of pileMeshes) if (m.parent) m.parent.remove(m);
  pileMeshes = [];
}

/* 屏幕在某个距离上有多宽（米），用来卡住牌摊开的宽度，任何窗口比例都不顶出去 */
function maxWidthAt(d, k) {
  const tanV = Math.tan((cam.fov * Math.PI) / 360);
  return 2 * d * tanV * cam.aspect * k;
}
const HAND_D = 0.42;
const handMaxW = () => Math.max(0.34, maxWidthAt(HAND_D, 0.80));
const pileMaxW = () => Math.max(0.40, maxWidthAt(cam.position.distanceTo(PILE), 0.60));

function addToPile(cards, instant = false) {
  clearPile();
  const lay = pileLayout(cards.length, PILE, RIGHT, cam.position, pileMaxW(), PILE_SCALE);
  cards.forEach((c, i) => {
    const m = makeCardMesh(c);
    const L = lay[i];
    const q = L.quat;
    if (instant) {
      m.position.copy(L.pos); m.quaternion.copy(q); m.scale.setScalar(2);
    } else {
      m.position.copy(L.pos).setY(L.pos.y - 0.10);
      m.scale.setScalar(1.4);
      animateTo(m, L.pos, q, PILE_SCALE, 0.20, delayOf(i), 0.02);
    }
    root.add(m);
    pileMeshes.push(m);
  });
}
const delayOf = (i) => i * 0.02;

/* 从手里甩到桌心 */
function throwFromHand(ids) {
  clearPile();
  const list = ids.map((id) => handMesh.get(id)).filter(Boolean)
    .sort((a, b) => a.userData.card.v - b.userData.card.v || a.userData.card.suit - b.userData.card.suit);
  const lay = pileLayout(list.length, PILE, RIGHT, cam.position, pileMaxW());
  list.forEach((m, i) => {
    if (!m) return;
    handMesh.delete(m.userData.card.id);
    selected.delete(m.userData.card.id);
    handNeedsFan = true;
    const wp = new THREE.Vector3(), wq = new THREE.Quaternion();
    m.getWorldPosition(wp);
    m.getWorldQuaternion(wq);
    m.parent.remove(m);
    root.add(m);
    m.position.copy(wp);
    m.quaternion.copy(wq);
    m.scale.setScalar(1);
    pileMeshes.push(m);            // ⚠ 必须登记，否则下一手清堆时漏掉自己出的牌
    const L = lay[i];
    animateTo(m, L.pos, L.quat, PILE_SCALE, 0.42, i * 0.05, 0.16);
  });
}

/* 机器人出牌：从他面前飞过来 */
function botThrow(seat, cards) {
  if (!cards || !cards.length) return;
  clearPile();
  const sorted = cards.slice().sort((a, b) => a.v - b.v || a.suit - b.suit);
  const lay = pileLayout(sorted.length, PILE, RIGHT, cam.position, pileMaxW(), PILE_SCALE);
  const from = seatPos(seat, 0.55).setY(0.95);
  sorted.forEach((c, i) => {
    const m = makeCardMesh(c);
    m.position.copy(from).add(new THREE.Vector3((i - 1) * 0.03, 0.02, 0));
    m.scale.setScalar(1.6);
    root.add(m);
    pileMeshes.push(m);
    animateTo(m, lay[i].pos, lay[i].quat, PILE_SCALE, 0.45, i * 0.06, 0.10);
  });
}

/* ── 界面（HTML 覆盖层） ──────────────────────────────────────────── */
const $ = (id) => document.getElementById(id);
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('on'), 1500);
}

function setActs(list) {
  const box = $('acts');
  box.innerHTML = '';
  for (const [label, fn, cls] of list) {
    const b = document.createElement('button');
    b.textContent = label;
    b.className = 'act ' + (cls || '');
    b.onclick = fn;
    box.appendChild(b);
  }
}

/* 竖屏里 17 张 3D 扇牌太密，给每张牌一块可点按的手牌区。 */
function renderMobileHand() {
  const tray = $('mobileHand');
  if (!tray) return;
  const hand = V && V.hand ? sortHand(V.hand) : [];
  tray.hidden = !mobileUi.matches || !hand.length || $('cover').classList.contains('on');
  if (tray.hidden) return;
  const cards = $('mobileHandCards');
  const scroll = cards.scrollLeft;
  const canPick = V.phase === 'play' && V.canAct;
  cards.style.gridTemplateColumns = `repeat(${Math.ceil(hand.length / 2)}, 44px)`;
  const fragment = document.createDocumentFragment();
  hand.forEach((card) => {
    const button = document.createElement('button');
    const joker = card.v >= 16;
    const rank = V_LABEL[card.v] || String(card.v);
    const suit = joker ? '' : SUITS[card.suit];
    button.type = 'button';
    button.className = 'mobile-card' + ((joker ? card.v === 17 : card.suit === 1 || card.suit === 3) ? ' red' : '');
    button.textContent = joker ? rank : rank + suit;
    button.setAttribute('aria-label', joker ? rank : rank + ' ' + suit);
    button.setAttribute('aria-pressed', String(selected.has(card.id)));
    button.disabled = !canPick;
    button.onclick = () => {
      if (selected.has(card.id)) selected.delete(card.id); else selected.add(card.id);
      refreshSelection();
    };
    fragment.appendChild(button);
  });
  cards.replaceChildren(fragment);
  cards.scrollLeft = scroll;
  $('mobileHandStatus').textContent = canPick ? `已选 ${selected.size} 张 · 横向滑动查看更多` : `${hand.length} 张 · 等待轮到你`;
}

/* ── 视图：单机 / 房主由 st 算出来，队友从网络收 ─────────────────────
   ⚠ 一律先按"我"转一遍（rot）：0 号永远是自己、1 号下家、2 号上家。
      这样三把椅子、手牌、按钮只有一套写法，2 号位的队友也不会看到自己是地主却拿着 17 张。 */
function viewFor(state, seat) {
  const rot = (x) => (x < 0 ? -1 : (x - seat + 3) % 3);
  const sc = state.phase === 'over' ? settle(state) : null;
  return {
    names: [0, 1, 2].map((i) => state.names[(seat + i) % 3]),
    phase: state.phase,
    seat: state.phase === 'over' ? -1 : rot(state.seat),
    landlord: rot(state.landlord),
    bidder: rot(state.bidder),
    mult: state.mult,
    over: state.over ? { ...state.over, scores: [0, 1, 2].map((i) => sc[(seat + i) % 3]) } : null,
    counts: [0, 1, 2].map((i) => state.hands[(seat + i) % 3].length),
    hand: state.hands[seat],
    table: state.table ? { ...state.table, seat: rot(state.table.seat) } : null,
    lastPlays: [0, 1, 2].map((i) => (state.lastPlays ? state.lastPlays[(seat + i) % 3] : null)),
    bidChoice: [0, 1, 2].map((i) => (state.bidChoice ? state.bidChoice[(seat + i) % 3] : null)),
    dblChoice: [0, 1, 2].map((i) => (state.dblChoice ? state.dblChoice[(seat + i) % 3] : null)),
    dbl: [0, 1, 2].map((i) => (state.double ? state.double[(seat + i) % 3] : 1)),
    deadline: state.deadline || 0,
    canAct: (state.phase === 'bid' || state.phase === 'dbl' || state.phase === 'play') && state.seat === seat,
    leading: !state.table || state.table.seat === seat,
  };
}

let shownPileKey = '', shownHandSig = '';

/* 桌心：只认"当前这一手"。换了一手就整摊换掉，没换就一动不动。 */
function applyPile(v) {
  const t = v.table;
  if (!t) { if (shownPileKey) { clearPile(); shownPileKey = ''; } return; }
  const key = t.seat + '|' + t.cards.map((c) => c.id).join(',');
  if (key === shownPileKey) return;
  shownPileKey = key;
  if (t.seat === 0) throwFromHand(t.cards.map((c) => c.id));
  else botThrow(t.seat, t.cards);
}

/* 对手说话：叫地主 / 加倍 / 牌型 / 不出 */
function speakForView(v, prev) {
  if (!prev) return;
  for (const s of [1, 2]) {
    const sig = (x) => (!x ? '' : x.pass ? 'pass' : 'c' + x.cards.map((c) => c.id).join(','));
    const a = v.lastPlays && v.lastPlays[s], b = prev.lastPlays && prev.lastPlays[s];
    if (sig(a) && sig(a) !== sig(b)) {
      if (a.pass) avatars[s].speak('不出');
      else { const t = comboType(a.cards); avatars[s].speak(t ? comboLabel(a.cards) : '出牌'); }
    }
    const bc = v.bidChoice && v.bidChoice[s], pbc = prev.bidChoice && prev.bidChoice[s];
    if (bc !== null && bc !== undefined && bc !== pbc) avatars[s].speak(bc ? '叫地主' : '不叫');
    const dc = v.dblChoice && v.dblChoice[s], pdc = prev.dblChoice && prev.dblChoice[s];
    if (dc !== null && dc !== undefined && dc !== pdc) avatars[s].speak(dc ? '加倍' : '不加倍');
    clearTimeout(avatars[s]._t);
    avatars[s]._t = setTimeout(() => avatars[s].speak(''), 2000);
  }
}

/* ── 换桌：进房时按房间号把自己挪到对应那张桌 ──────────────────── */
function setMyTable(ti) {
  if (ti === myTable) return;
  myTable = ti;
  TABLE = TABLES[ti];
  shownNames = '';               // 换桌后对手的位置变了，强制重建
  shownPileKey = ''; shownHandSig = '';
  placeAtTable();
  sentLook = 0;
  for (let s = 1; s <= 2; s++) {
    while (fanGroups[s].children.length) fanGroups[s].remove(fanGroups[s].children[0]);
    fanMeshes[s] = [];
  }
  if (V) {
    rebuildOpponents(V.names[1], V.names[2], botFlags());
    for (const s of [1, 2]) {
      avatars[s].setCount(V.counts[s]);
      buildFan(s, V.counts[s]);
    }
  }
  kick();
}

/* ── 别桌：按中继的整间教室座位表同步 ──────────────────────────── */
function syncStage(rooms) {
  for (let ti = 0; ti < TABLES.length; ti++) {
    if (ti === myTable) continue;
    const info = rooms && rooms[TABLES[ti].code];
    syncOtherTable(ti, info ? info.seats : []);
  }
}

/* 房主上报本桌座位（含机器人）：别桌靠这个知道「那张桌上坐着谁」 */
function reportSeats() {
  if (mode !== 'net' || !isHost || !net || !net.open) return;
  const seats = [];
  for (const s of [0, 1, 2]) {
    const p = peers.find((x) => x.slot === s + 1);
    if (p) seats.push({ slot: s + 1, name: p.name, ai: false, look: p.look || null });
    else if (st) {
      const nm = s === 1 ? '左家 · 机器人' : '右家 · 机器人';
      seats.push({ slot: s + 1, name: nm, ai: true, look: lookFromName(nm) });
    }
  }
  net.send({ t: 'seats', seats });
}

/* 把中继带来的 peers look 归到绝对座位；拿不到就留空，退回昵称哈希 */
function syncPeerLooks() {
  for (let s = 0; s < 3; s++) peerLooks[s] = null;
  for (const p of peers) {
    const s = Number(p.slot) - 1;
    if (s >= 0 && s < 3) peerLooks[s] = p.look || null;
  }
  if (mySeat >= 0 && mySeat < 3) peerLooks[mySeat] = myLook;
}

function applyView(v, opts = {}) {
  if (!v) return;
  const prev = V;
  V = v;
  const playing = v.phase !== 'over';
  document.documentElement.classList.toggle('ddz-playing', playing);
  const inviteOverlay = document.getElementById('campusInviteOverlay');
  if (playing && inviteOverlay) inviteOverlay.hidden = true;
  const sig = v.names[1] + '|' + v.names[2] + '|' + JSON.stringify(peerLooks);
  if (sig !== shownNames) {
    shownNames = sig;
    rebuildOpponents(v.names[1], v.names[2], botFlags());
    // 新小人默认朝桌心，把已经收到的转身角补上，别让刚进来的人"回正"
    for (const s of [1, 2]) applyLook((mySeat + s) % 3, lookDelta[(mySeat + s) % 3]);
  }
  for (const s of [1, 2]) {
    avatars[s].setCount(v.counts[s]);
    avatars[s].setName(v.names[s]);
    avatars[s].setTag(roleTagOf(v, s));
    if (fanMeshes[s].length !== v.counts[s]) buildFan(s, v.counts[s]);
  }
  applyPile(v);
  speakForView(v, prev);
  const hs = v.hand.map((c) => c.id).join(',');
  if (hs !== shownHandSig || opts.forceHand) {
    shownHandSig = hs;
    buildHand(v.hand, !!opts.deal && v.phase === 'bid');
  } else if (selected.size) {
    // 手牌没变，但刚点过牌：把抬起的高度按最新一手重排一次
    refreshSelection();
  }
  updateHUD(v);
  kick();
  if (v.phase === 'over') showResult(v);
}

/* 身份：地主 / 农民（还没定地主就留空） */
function roleTagOf(v, i) {
  if (!v || v.landlord < 0) return '';
  return v.landlord === i ? '地主' : '农民';
}

function updateHUD(v) {
  if (!v) return;
  const phase = { bid: '叫地主', dbl: '加倍', play: '出牌', over: '本局结束', redeal: '重发' }[v.phase] || '';
  $('phase').textContent = `底分 ×${v.mult}　·　${phase}`;
  const myRole = v.landlord < 0 ? '' : (v.landlord === 0 ? ' · 地主' : ' · 农民');
  $('me').textContent = `${v.names[0]}${myRole}　手牌 ${v.hand.length} 张`;
  $('hint').textContent = v.phase === 'over' ? '本局结束'
    : v.canAct ? '点牌选中 · 出牌后自动甩到桌心'
    : `${v.names[v.seat] || ''} ${v.phase === 'play' ? '出牌中…' : '在想…'}`;
  renderRoster(v);
  tickTimer(v);
  renderMobileHand();
  if (v.phase === 'over') { setActs([]); return; }
  if (!v.canAct) { setActs([]); return; }
  if (v.phase === 'bid') {
    const robbing = v.bidder >= 0;
    setActs([[robbing ? '抢地主' : '叫地主', () => humanCall(true), 'primary'],
             [robbing ? '不抢' : '不叫', () => humanCall(false)]]);
  } else if (v.phase === 'dbl') {
    setActs([['加倍', () => humanCall(true), 'primary'], ['不加倍', () => humanCall(false)]]);
  } else if (v.phase === 'play') {
    setActs([['出牌', humanPlay, 'primary'], ...(v.leading ? [] : [['不出', humanPass]]), ['提示', humanHint]]);
  }
}

/* ── 右上角玩家表：谁坐着、地主还是农民、几张牌、加没加倍 ─────────── */
let rosterSig = '';
function roleChip(text) {
  const s = document.createElement('span');
  s.className = 'r-role ' + (text === '地主' ? 'land' : text === '农民' ? 'farm' : 'none');
  s.textContent = text || '—';
  return s;
}

function renderRoster(v) {
  const box = $('roster');
  /* 还没开局：按中继给的同房间名单显示，别让人以为房间里只有自己 */
  const seats = [];
  if (v) {
    for (let i = 0; i < 3; i++) {
      seats.push({
        name: (i === 0 && v.names[0] !== '你' ? '你 · ' : '') + (v.names[i] || '—'),
        me: i === 0,
        role: roleTagOf(v, i),
        dbl: v.dblChoice && v.dblChoice[i] === '加倍',
        num: v.counts[i] + ' 张',
        turn: (v.phase === 'bid' || v.phase === 'dbl' || v.phase === 'play') && v.seat === i,
      });
    }
  } else if (mode === 'net' && inRoom) {
    for (let s = 0; s < 3; s++) {
      const p = peers.find((x) => x.slot === s + 1);
      seats.push({
        name: (s === mySeat ? '你 · ' : '') + (p ? p.name : '等待玩家'),
        me: s === mySeat,
        role: '', dbl: false, num: p ? (p.ready ? '已准备' : '未准备') : 'AI 可补位', turn: false,
      });
    }
  } else {
    box.hidden = true;
    rosterSig = '';
    return;
  }
  const sig = JSON.stringify(seats);
  if (sig === rosterSig && !box.hidden) return;
  rosterSig = sig;
  box.textContent = '';
  seats.forEach((r) => {
    const row = document.createElement('div');
    row.className = 'r-row' + (r.turn ? ' turn' : '') + (r.me ? ' me' : '');
    const nm = document.createElement('span');
    nm.className = 'r-name';
    nm.textContent = r.name;
    row.appendChild(nm);
    row.appendChild(roleChip(r.role));
    if (r.dbl) {
      const x = document.createElement('em');
      x.className = 'r-x2';
      x.textContent = '×2';
      row.appendChild(x);
    }
    const num = document.createElement('span');
    num.className = 'r-num';
    num.textContent = r.num;
    row.appendChild(num);
    box.appendChild(row);
  });
  box.hidden = false;
}

/* ── 30 秒计时：只剩最后几秒才变红，超时由房主强制执行 ─────────────── */
const TURN_MS = 30000;
function tickTimer(v) {
  const el = $('timer');
  if (!v || !v.deadline || v.phase === 'over' || v.phase === 'redeal') { el.hidden = true; return; }
  const left = Math.max(0, Math.ceil((v.deadline - Date.now()) / 1000));
  el.hidden = false;
  el.textContent = `${v.names[v.seat] || ''} · ${left} 秒`;
  el.classList.toggle('hot', left <= 5);
}

/* ── 对局流程 ─────────────────────────────────────────────────────── */
function isBot(s) { return aiSeats.includes(s); }

function newRound(names) {
  st = newGame({ names });
  busy = false;
  $('result').classList.remove('on');
  resultShown = '';
  clearPile();
  shownPileKey = '';
  shownHandSig = '';
  avatars[1].speak('');
  avatars[2].speak('');
  afterChange(true);          // deal: 手牌从桌心飞过来
}

function redeal() {
  toast('三家都不叫，重发');
  const names = st ? st.names.slice() : ['你', '左家 · 机器人', '右家 · 机器人'];
  setTimeout(() => newRound(names), 700);
}

function broadcast() {
  if (!net || !st) return;
  net.send({ t: 'g', views: [0, 1, 2].map((s) => viewFor(st, s)) });
}

function afterChange(deal) {
  if (!st) return;
  armTurnTimer();
  if (mode === 'net' && isHost) broadcast();
  applyView(viewFor(st, 0), { deal });
  scheduleAI();
}

/* 只在轮到真人时计时；机器人本来就 1 秒内出手 */
function armTurnTimer() {
  if (!st) return;
  const acting = st.phase === 'bid' || st.phase === 'dbl' || st.phase === 'play';
  st.deadline = acting && !isBot(st.seat) ? Date.now() + TURN_MS : 0;
}

/* 超时：叫/加倍一律选"不要"，出牌阶段能过就过，领出就甩最小的一张 */
function enforceTimeout() {
  if (!st || !st.deadline || Date.now() < st.deadline) return;
  const seat = st.seat;
  st.deadline = 0;
  const smallest = (hand) => hand.reduce((a, c) => (!a || c.v < a.v ? c : a), null);
  if (st.phase === 'bid') {
    toast(`${st.names[seat]} 超时，不叫`);
    const r = bid(st, seat, false);
    if (r.ok && r.redeal) return redeal();
  } else if (st.phase === 'dbl') {
    toast(`${st.names[seat]} 超时，不加倍`);
    double(st, seat, false);
  } else if (st.phase === 'play') {
    const lead = !st.table || st.table.seat === seat;
    if (lead) {
      const c = smallest(st.hands[seat]);
      toast(`${st.names[seat]} 超时，自动出最小的一张`);
      act(st, seat, { cards: [c] });
    } else {
      toast(`${st.names[seat]} 超时，自动不出`);
      act(st, seat, { pass: true });
    }
  } else {
    return;
  }
  afterChange();
}

setInterval(() => {
  if (!st || (mode === 'net' && !isHost)) return;
  if (st.deadline && Date.now() >= st.deadline) enforceTimeout();
}, 400);
setInterval(() => { if (V) tickTimer(V); }, 500);

function scheduleAI() {
  if (busy || !st) return;
  if (!['bid', 'dbl', 'play'].includes(st.phase)) return;
  if (!isBot(st.seat)) return;
  if (mode === 'net' && !isHost) return;      // 队友只发动作，规则一律由房主跑
  busy = true;
  const seat = st.seat;
  const delay = st.phase === 'play' ? 900 : 700;
  setTimeout(() => {
    busy = false;
    if (!st || st.seat !== seat) return;
    // 甩牌、气泡全部交给 applyView 按视图做，这里只改状态
    if (st.phase === 'bid') {
      const r = bid(st, seat, aiBid(st.hands[seat], st.bidder >= 0));
      if (r.ok && r.redeal) return redeal();
      afterChange();
    } else if (st.phase === 'dbl') {
      double(st, seat, aiDouble(st, seat));
      afterChange();
    } else if (st.phase === 'play') {
      const mv = aiPlay(st, seat);
      act(st, seat, mv.act === 'play' ? { cards: mv.cards } : { pass: true });
      afterChange();
    }
  }, delay);
}

/* 队友端：动作发给房主，按钮先锁住，等新视图回来再解锁 */
function guestSend(s) {
  if (pending || !net) return;
  pending = true;
  net.send({ t: 'act', s });
  setActs([]);
  $('hint').textContent = '已提交，等房主确认…';
  setTimeout(() => { pending = false; }, 4000);   // 丢包兜底
}

function humanCall(yes) {
  if (mode === 'net' && !isHost) {
    const doubling = V && V.phase === 'dbl';
    if (doubling) toast(yes ? '已选加倍，等房主确认…' : '已选不加倍');
    return guestSend(doubling ? { kind: 'dbl', yes } : { kind: 'bid', call: yes });
  }
  if (!st || st.seat !== ME) return;
  const doubling = st.phase === 'dbl';
  const r = doubling ? double(st, ME, yes) : bid(st, ME, yes);
  if (!r.ok) return toast(r.err);
  if (doubling) toast(yes ? '你加倍了（这局按 ×2 结算）' : '你选择了不加倍');
  if (r.redeal) return redeal();
  afterChange();
}

function humanPlay() {
  if (mode === 'net' && !isHost) {
    if (!V) return;
    const cards = V.hand.filter((c) => selected.has(c.id));
    if (!cards.length) return toast('先点几张牌');
    const t = comboType(cards);
    if (!t) return toast('不成牌型');
    if (!V.leading && !canBeat(t, V.table.combo)) return toast('压不过上家');
    return guestSend({ kind: 'play', ids: cards.map((c) => c.id) });
  }
  if (!st || st.seat !== ME || st.phase !== 'play') return;
  const cards = st.hands[ME].filter((c) => selected.has(c.id));
  if (!cards.length) return toast('先点几张牌');
  const t = comboType(cards);
  if (!t) return toast('不成牌型');
  const lead = !st.table || st.table.seat === ME;
  if (!lead && !canBeat(t, st.table.combo)) return toast('压不过上家');
  const r = act(st, ME, { cards });
  if (!r.ok) return toast(r.err);
  afterChange();          // 甩出去的动画由 applyPile 统一做
}

function humanPass() {
  if (mode === 'net' && !isHost) return guestSend({ kind: 'pass' });
  if (!st || st.seat !== ME) return;
  const r = act(st, ME, { pass: true });
  if (!r.ok) return toast(r.err);
  afterChange();
}

function humanHint() {
  const mine = mode === 'net' && !isHost;
  const hand = mine ? (V ? V.hand : []) : (st ? st.hands[ME] : []);
  if (!hand.length) return;
  const lead = mine ? V.leading : (!st.table || st.table.seat === ME);
  const tableCombo = mine ? (V.table && V.table.combo) : (st.table && st.table.combo);
  const cands = allPlays(hand).filter((cards) => {
    const t = comboType(cards);
    return t && (lead || (tableCombo && canBeat(t, tableCombo)));
  });
  if (!cands.length) return toast(lead ? '没有找到可出的牌' : '没有找到能压过的牌，可点「不出」');
  cands.sort((a, b) => {
    const ta = comboType(a), tb = comboType(b);
    const bombA = ta.type === 'bomb' || ta.type === 'rocket';
    const bombB = tb.type === 'bomb' || tb.type === 'rocket';
    return Number(bombA) - Number(bombB) || ta.main - tb.main || a.length - b.length;
  });
  const current = [...selected].sort((a,b) => a-b).join(',');
  const currentIndex = cands.findIndex((cards) => cards.map(c => c.id).sort((a,b) => a-b).join(',') === current);
  const pick = cands[(currentIndex + 1) % cands.length].map((c) => c.id);
  selected.clear();
  for (const id of pick) selected.add(id);
  refreshSelection();
}

function showResult(v) {
  const o = v.over;
  const mine = o.scores[0];
  const key = `${o.landlordWin}|${o.mult}|${mine}`;
  if (key !== resultShown) {
    resultShown = key;
    $('result').classList.add('on');
    /* 结算分里含各自的加倍，这里把加倍明写出来，别让人以为加倍没生效 */
    const L = v.landlord;
    const dblTxt = L < 0 ? '' :
      `地主 ${v.dbl[L] > 1 ? '加倍 ×2' : '没加倍'} · ` +
      [0, 1, 2].filter((i) => i !== L).map((i, k) => `农民${k + 1} ${v.dbl[i] > 1 ? '×2' : '×1'}`).join(' / ');
    $('result').innerHTML =
      `<b>${o.landlordWin ? '地主赢' : '农民赢'}</b>　底分 × ${o.mult}<br>` +
      (dblTxt ? `<span style="font-size:13px;color:#93a6bd">${dblTxt}</span><br>` : '') +
      `你这局 <span class="${mine >= 0 ? 'up' : 'down'}">${mine >= 0 ? '+' : ''}${mine}</span> 分`;
  }
  /* 剧情模式：赢了才能去查记录；输了可以再来一局。嵌在地图的 iframe 里时用 postMessage
     告诉地图「关掉牌桌、打开记录本」——地图不用重新加载，返回是瞬间的。 */
  if (STORY) {
    const leave = (msg) => {
      try {
        if (window.parent !== window) { parent.postMessage(msg, location.origin); return; }
      } catch (e) { }
      location.href = msg === 'story-guard-win' ? '/?story=1&guardWin=1' : '/?story=1';
    };
    if (mine > 0) {
      setActs([['赢了 · 去查阅记录', () => leave('story-guard-win'), 'primary']]);
    } else {
      setActs([['再来一局', () => newRound(V.names.slice()), 'primary'],
               ['先不打了', () => leave('story-guard-quit')]]);
    }
    return;
  }
  const again = mode !== 'net' || isHost;
  setActs([[again ? '再来一局' : '等房主再来一局',
    again ? () => newRound(V.names.slice()) : () => toast('等房主开局'),
    again ? 'primary' : '']]);
}

/* ── 联机：中继只分座位和转发，规则全在房主（1 号位）手里 ────────── */
let resultShown = '';

function hideCover() {
  const cover = $('cover');
  cover.classList.remove('on');
  cover.inert = true;
  cover.setAttribute('aria-hidden', 'true');
  $('btnQuit').hidden = false;
  renderMobileHand();
}
function showCover() {
  const cover = $('cover');
  cover.inert = false;
  cover.removeAttribute('aria-hidden');
  cover.classList.add('on');
  $('btnQuit').hidden = true;
  renderMobileHand();
}

/* 退出牌局：先跟中继说一声（房主一走，其他人会被通知回开房页），再断开 */
function leaveRoom() {
  try { if (net && net.open) net.send({ t: 'leave' }); } catch (e) {}
  backToCover('');
}

function onRoster() {
  const n = peers.length;
  const ready = peers.filter((p) => p.ready).length;
  const me = peers.find((p) => p.slot === mySeat + 1);
  const others = peers.filter((p) => p.slot !== mySeat + 1).map((p) => p.name);
  $('netHint').textContent = `房间 ${roomCode} · ${n}/3 人 · 已准备 ${ready}/${n}` +
    (others.length ? `（${others.join('、')}）` : ' · 等待队友…') +
    (n < 2 ? ' · 至少再来一人；可先点准备' : ready < n ? ' · 等所有人准备' : n === 2 ? ' · 房主可开局，空位由 AI 补齐' : ' · 房主可开局');
  if (!V) renderRoster(null);        // 还没开局：先把进房间的人列出来
  const waiting = mode === 'net' && inRoom && !st && !V;
  $('btnReady').hidden = !waiting;
  $('btnReady').textContent = me?.ready ? '取消准备' : '准备';
  $('btnReady').classList.toggle('ready', !!me?.ready);
  $('btnStart').hidden = !(waiting && isHost);
  $('btnStart').disabled = n < 2 || ready !== n || startRequestPending;
  $('btnStart').textContent = n === 2 ? '开始对局（AI 补一位）' : '开始对局';
}

function startOnline() {
  if (!isHost || mode !== 'net' || startRequestPending || peers.length < 2 ||
      !peers.every((p) => p.ready)) return;
  startRequestPending = true;
  $('btnStart').disabled = true;
  net.send({ t: 'start' });
}

function launchOnline() {
  if (!isHost || mode !== 'net' || st) return;
  const nameOf = (seat) => {
    const p = peers.find((x) => x.slot === seat + 1);
    return p ? p.name : (seat === 1 ? '左家 · 机器人' : '右家 · 机器人');
  };
  const names = [0, 1, 2].map(nameOf);
  aiSeats = [0, 1, 2].filter((s) => !peers.some((p) => p.slot === s + 1));
  hideCover();
  newRound(names);
  reportSeats();                     // 开局后把机器人也报给别桌
}

function backToCover(msg) {
  document.documentElement.classList.remove('ddz-playing');
  try { net && net.close(); } catch (e) {}
  net = null; st = null; V = null; pending = false; inRoom = false;
  startRequestPending = false;
  shownPileKey = ''; shownHandSig = ''; resultShown = '';
  clearPile();
  clearHand();
  for (let ti = 0; ti < TABLES.length; ti++) if (ti !== myTable) syncOtherTable(ti, []);
  $('result').classList.remove('on');
  setActs([]);
  $('roster').hidden = true;
  $('timer').hidden = true;
  $('btnReady').hidden = true;
  $('btnStart').hidden = true;
  if (msg) toast(msg);
  showCover();
  openRoomList();                    // 回开房页顺手把房间列表接回来
}

function onlineMsg(m) {
  if (m.t === 'start-denied') { startRequestPending = false; onRoster(); toast(m.msg || '还不能开局'); return; }
  if (m.t === 'started') { startRequestPending = false; launchOnline(); return; }
  if (m.t === 'err') { backToCover(m.msg || '房间不可用'); return; }
  if (m.t === 'closed') { backToCover(m.reason || '有人退出，对局结束'); return; }
  if (m.t === 'welcome') {
    mySeat = m.slot - 1;
    isHost = mySeat === 0;           // 1 号位＝房主：先连上的人拿它
    peers = m.peers || [];
    syncPeerLooks();
    onRoster();
    reportSeats();
    return;
  }
  if (m.t === 'peer') {
    peers = m.peers || [];
    syncPeerLooks();
    onRoster();
    if (isHost && st) broadcast();   // 开局后有人进来，补发当前视图
    else if (V) rebuildOpponents(V.names[1], V.names[2], botFlags());
    reportSeats();
    return;
  }
  /* 整间教室的座位表：别桌坐着谁、椅子转到哪、谁走了 */
  if (m.t === 'stage') { syncStage(m.rooms); return; }
  /* 转身：同房间的用作本桌对手，别房间的用作别桌的人 */
  if (m.t === 'act' && m.s && m.s.kind === 'look') {
    const ti = tableOf(m.room || roomCode);
    if (ti === myTable) applyLook(m.from - 1, Number(m.s.yaw) || 0);
    else applyOtherLook(ti, m.from - 1, Number(m.s.yaw) || 0);
    return;
  }
  if (m.t === 'act' && isHost && m.from !== 1) {
    const seat = m.from - 1, s = m.s;
    // ⚠ 不是他的回合必须回一句并重发视图，否则队友拿着过期视图一直重试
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
      act(st, seat, { pass: true });
      afterChange();
    } else {
      const cards = st.hands[seat].filter((c) => s.ids.includes(c.id));
      const r = act(st, seat, { cards });
      if (!r.ok) net.send({ t: 'act', to: m.from, s: { kind: 'err', msg: r.err } });
      afterChange();
    }
    return;
  }
  if (m.t === 'act' && m.to === mySeat + 1 && m.s && m.s.kind === 'err') {
    toast('被房主拒绝：' + m.s.msg);
    pending = false;
    return;
  }
  if (m.t === 'g') {
    const v = m.views[mySeat];
    if (!v) return;
    pending = false;
    hideCover();
    applyView(v);
  }
}

/* ── 房间列表 ─────────────────────────────────────────────────────
   列表由 rooms.js（普通脚本）先连、先画，比这里的三维模块早出结果；
   这里只负责"回到开房页时确认它还在刷新"，自己是房主也不再开第二条连接。 */
function closeRoomList() { /* 列表连接归 rooms.js 管，进房不用关 */ }

function openRoomList() {
  if (window.DDZRooms && window.DDZRooms.show) window.DDZRooms.show();
}

function joinRoom() {
  closeRoomList();
  clearInterval(openRoomList._t);
  myName = ($('inpName').value || '玩家').trim().slice(0, 8) || '玩家';
  let code = ($('inpRoom').value || '301').trim().slice(0, 6) || '301';
  /* 只有三张桌：填了别的号码就落在 301 */
  roomCode = TABLES.some((t) => t.code === code) ? code : TABLES[0].code;
  $('inpRoom').value = roomCode;
  setMyTable(tableOf(roomCode));     // 先把自己挪到这张桌，再连接
  try { localStorage.setItem('ddz_name', myName); localStorage.setItem('ddz_room', roomCode); } catch (e) {}
  try { net && net.close(); } catch (e) {}
  mode = 'net'; st = null; V = null; inRoom = true; startRequestPending = false;
  $('netHint').textContent = '连接中…';
  net = connect({
    url: WS_URL, room: roomCode, name: myName, stage: STAGE, look: myLook,
    onMsg: onlineMsg,
    onOpen: () => { $('netHint').textContent = `已连上房间 ${roomCode}，等队友…`; },
    onClose: (e) => {
      $('netHint').textContent = '断开：' + (e || '中继没响应');
      $('btnStart').hidden = true;
      $('btnReady').hidden = true;
    },
  });
}

/* ── 开张 ─────────────────────────────────────────────────────────── */
await loadCardTextures();
kick();

/* 剧情模式：不连中继，直接「你 + 两个保安机器人」开一局。 */

const Q = new URLSearchParams(location.search);
/* 剧情模式：从保安室对话进来，单人对老丁和值班员。 */
const STORY = Q.get('story') === 'guard';
if (STORY) {
  aiSeats = [1, 2];
  mode = 'local';
  rebuildOpponents('老丁', '值班员', [true, true]);
  newRound(['你', '老丁', '值班员']);
  /* 剧情里「退出」不回调开房页：iframe 内通知地图关掉牌桌，独立页才跳回地图。 */
  const quit = $('btnQuit');
  if (quit) quit.onclick = function () {
    try { if (window.parent !== window) { parent.postMessage('story-guard-quit', location.origin); return; } } catch (e) { }
    location.href = '/?story=1';
  };
  hideCover();
  /* 开房页由 rooms.js 兜底显示，这里再强制关一次（否则剧情里会看到「进入房间」那层）。 */
  const cov = $('cover');
  if (cov) cov.style.display = 'none';
  setTimeout(() => { if (cov) cov.style.display = 'none'; }, 1500);
}
function qs(key, fallback) {
  try { return (Q.get(key) || localStorage.getItem(key) || fallback).trim(); } catch (e) { return (Q.get(key) || fallback).trim(); }
}
/* 昵称优先级：地图传过来的 ?name= → 上次填的 → 玩家 */
$('inpName').value = (Q.get('name') || qs('ddz_name', '玩家')).slice(0, 8);
$('inpRoom').value = (Q.get('room') || qs('ddz_room', '301')).slice(0, 6);

/* 真实形象：优先 ?look=（地图可以直接塞），其次登录态的 /api/mp/profile/me。
   拿不到才退回按昵称算（lookFromName 仍然在保底）。
   iframe 和地图同源，localStorage 里的 mpToken 直接能用。 */
async function loadMyLook() {
  const raw = Q.get('look');
  if (raw) {
    try {
      const v = JSON.parse(raw);
      if (v && typeof v === 'object') return v;
    } catch (e) {}
  }
  let token = '';
  try { token = localStorage.getItem('mpToken') || ''; } catch (e) {}
  if (!token) return null;
  try {
    const r = await fetch('/api/mp/profile/me', { headers: { Authorization: 'Bearer ' + token } });
    if (!r.ok) return null;
    const d = await r.json();
    const v = d && (d.look || d.look_json);
    return typeof v === 'string' ? JSON.parse(v) : (v && typeof v === 'object' ? v : null);
  } catch (e) { return null; }
}
myLook = await loadMyLook();
if (myLook) peerLooks[mySeat] = myLook;

$('btnLocal').onclick = () => {
  hideCover();
  mode = 'local'; isHost = true; st = null; roomCode = TABLES[0].code; aiSeats = [1, 2];
  setMyTable(0);
  newRound(['你', '左家 · 机器人', '右家 · 机器人']);
};
$('btnNet').onclick = joinRoom;
$('btnStart').onclick = () => startOnline();
$('btnReady').onclick = () => {
  if (!net || !net.open || mode !== 'net' || V) return;
  const me = peers.find((p) => p.slot === mySeat + 1);
  net.send({ t: 'ready', ready: !me?.ready });
};
$('btnNew').onclick = () => {
  const t = TABLES[Math.floor(Math.random() * TABLES.length)];
  $('inpRoom').value = t.code;
  joinRoom();
};
/* 同一个教室的另一种牌：UNO 三张红木圆桌 */
$('btnUno').onclick = () => {
  location.href = './uno3d/?name=' + encodeURIComponent(myName || '玩家');
};
if (Q.get('room')) joinRoom();      // 带房间号的链接直接进
else openRoomList();

/* 局内「退出」：离开牌局回开房页。单机也走这里 */
$('btnQuit').onclick = () => leaveRoom();

/* 是不是被地图塞在抽屉 iframe 里 —— 是的话多给一条「返回地图」 */
const IN_DRAWER = (() => { try { return window.parent !== window; } catch (e) { return true; } })();
$('btnBack').hidden = !IN_DRAWER;
$('btnBack').onclick = () => { try { parent.postMessage({ px: 'ddz-exit' }, '*'); } catch (e) {} };

/* Esc：先退牌局；在地图抽屉里再让父页把抽屉也关掉 */
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (net || st) leaveRoom();
  if (IN_DRAWER) { try { parent.postMessage({ px: 'ddz-exit' }, '*'); } catch (err) {} }
});

window.addEventListener('resize', () => {
  const radius = portraitView() ? 1.4 : 0.80;
  if (radius !== cameraRadius) {
    const restPitch = (r) => Math.atan2(1.02 - EYE_Y, r) - (r > 1 ? 0.22 : 0);
    camPitch += restPitch(radius) - restPitch(cameraRadius);
    cameraRadius = radius;
    cam.position.copy(seatPos(ME, cameraRadius)).setY(EYE_Y);
    applyCam();
  }
  cam.fov = portraitView() ? 85 : 64;
  cam.aspect = window.innerWidth / window.innerHeight;
  cam.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (V) buildHand(V.hand, false);   // 窗口比例变了，手牌重排一次，别顶出屏幕
  renderMobileHand();
  kick();
});

window.__ddz = {
  get st() { return st; }, cam, root, handGroup, selected,
  freeze() { busy = true; st = null; },
  /* 调试用：把排队里的动画一步到位并立刻重画（无头浏览器里 rAF 跟不上） */
  finish() {
    for (const a of anims) {
      a.o.position.copy(a.p1);
      if (a.q1) a.o.quaternion.copy(a.q1);
      a.o.scale.setScalar(a.s1);
    }
    anims.length = 0;
    dirty = true;
    renderer.render(root, cam);
  },
  /* 调试用：直接往桌心摆 n 张牌，看叠的效果 */
  demoPile(n) {
    const list = [];
    let id = 0;
    for (let v = 3; v <= 15 && list.length < n; v++)
      for (let su = 0; su < 4 && list.length < n; su++) list.push({ id: id++, v, suit: su });
    botThrow(1, list);
    return list.length;
  },
  /* 调试用：按屏幕坐标点一下，返回选中了几张 */
  pick(x, y) { pickCard({ clientX: x, clientY: y }); return selected.size; },
  cardScreen(i) {
    const m = handGroup.children[i];
    if (!m) return null;
    const v = new THREE.Vector3();
    m.getWorldPosition(v); v.project(cam);
    const r = renderer.domElement.getBoundingClientRect();
    return { x: (v.x * 0.5 + 0.5) * r.width, y: (-v.y * 0.5 + 0.5) * r.height, ndc: [v.x, v.y, v.z] };
  },
};

/* 三维这边好了：告诉提前跑起来的 rooms.js 可以放行刚才被接住的点击 */
if (window.DDZRooms && window.DDZRooms.ready) window.DDZRooms.ready();
else window.__ddz3dReady = true;
