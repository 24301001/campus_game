/* 教室掼蛋 · 3D 版（本地：你 + 3 个机器人）
   场景/桌椅/体素人/3D 牌复用 /ddz3d/；规则/牌型/升级换成掼蛋。 */
import * as THREE from 'three';
import { scene as mapScene, world, mergeStatic, setMapRenderer, ceilLamps } from './room.js?v=14';
import { buildFurniture } from './furniture.js?v=14';
import { loadCardTextures, makeCardMesh, makeBackMesh, handLayout, pileLayout, CARD_W } from './cards3d.js?v=15';
import { makeAvatar } from './avatar.js?v=14';
import { lookFromName, accentOf } from './looks.js?v=14';
import { newMatch, startDeal, play, pass, activeSeats, TEAM_NAMES, teamOf } from './src/game.js';
import { comboType, comboLabel, sortHand, levelText, findPlays } from './src/cards.js';
import { aiChoose } from './src/ai.js';
import { connect, WS_URL } from './net.js';

const $ = (id) => document.getElementById(id);
const on = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
const TABLES = [
  { code: '301', x: 8.15, z: -0.30, label: '左前桌' },
  { code: '302', x: 9.90, z: -2.95, label: '中间桌' },
  { code: '303', x: 11.75, z: -0.30, label: '右前桌' },
];
let myTable = 0;
let TABLE = TABLES[myTable];
let mode = 'local', mySeat = 0, isHost = true, net = null, peers = [], roomCode = '', myName = '你';
const SEAT_A = [22.5, 112.5, 202.5, 292.5].map((d) => (d * Math.PI) / 180);
const ME = 0;
const seatPos = (s, r, ti = myTable) => new THREE.Vector3(
  TABLES[ti].x + Math.cos(SEAT_A[s]) * r, 0, TABLES[ti].z + Math.sin(SEAT_A[s]) * r);
const restYaw = (s) => Math.atan2(-Math.cos(SEAT_A[s]), -Math.sin(SEAT_A[s]));

await loadCardTextures();

/* 场景 */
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
for (const L of ceilLamps) {
  L.visible = TABLES.some((t) => Math.abs(L.position.x - t.x) < 0.45 && Math.abs(L.position.z - t.z) < 0.45);
}
const root = new THREE.Scene();
root.background = new THREE.Color(0x0c0d0e);
root.add(mapScene);
for (let i = 0; i < TABLES.length; i++) root.add(buildFurniture(TABLES[i].x, TABLES[i].z));

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);
setMapRenderer(renderer);

const EYE_Y = 1.18;
const mobileUi = window.matchMedia('(max-width: 700px)');
const portraitView = () => mobileUi.matches && window.innerHeight > window.innerWidth;
let cameraRadius = portraitView() ? 1.4 : 0.80;
const cam = new THREE.PerspectiveCamera(portraitView() ? 85 : 64, window.innerWidth / window.innerHeight, 0.03, 60);
cam.rotation.order = 'YXZ';
let camYaw = 0, camPitch = 0, myRestYaw = 0;
const PITCH_MIN = -1.15, PITCH_MAX = 0.55;
const applyCam = () => cam.rotation.set(camPitch, camYaw, 0);
root.add(cam);
const handGroup = new THREE.Group();
cam.add(handGroup);
const PILE_SCALE = 2.0;
const UP = new THREE.Vector3(0, 1, 0);
let PILE, VIEW, RIGHT, PILE_LOCAL;

function placeAtTable() {
  cam.position.copy(seatPos(mySeat, cameraRadius)).setY(EYE_Y);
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
function disposeGroup(g) {
  g.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of ms) { if (m.map) m.map.dispose(); m.dispose(); }
    }
  });
}

const avatars = [null, null, null, null];
function makeSeatAvatar(seat, name, team) {
  const look = lookFromName(name);
  const av = makeAvatar({ name, look, accent: look.cloth || accentOf(name),
    tag: TEAM_NAMES[team] });
  const p = seatPos(seat, 0.72);
  av.group.position.set(p.x, 0, p.z);
  av.group.rotation.y = restYaw(seat);
  root.add(av.group);
  av.faceCamera(cam.position);
  return av;
}
let avatarSig = '';
function rebuildOpponents(names) {
  const sig = names.join('|') + '|' + mySeat;
  if (sig !== avatarSig) {
    for (let s = 0; s < 4; s++) {
      if (avatars[s]) { root.remove(avatars[s].group); disposeGroup(avatars[s].group); avatars[s] = null; }
    }
    for (let s = 0; s < 4; s++) {
      if (s === mySeat) continue;
      avatars[s] = makeSeatAvatar(s, names[s] || '空位', teamOf(s));
    }
    avatarSig = sig;
  }
}
function faceAllAvatars() {
  for (const av of avatars) if (av) av.faceCamera(cam.position);
}

const fanGroups = [null, new THREE.Group(), new THREE.Group(), new THREE.Group()];
for (let s = 0; s < 4; s++) root.add(fanGroups[s]);
function buildFan(seat, n) {
  const g = fanGroups[seat];
  if (!g) return;
  if (seat === mySeat) { while (g.children.length) g.remove(g.children[0]); return; }
  while (g.children.length) g.remove(g.children[0]);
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
  }
}

/* 动画 */
const anims = [];
let dirty = true, rafId = 0;
function animateTo(obj, to, toQ, toS, dur, delay = 0, arc = 0, done = null) {
  anims.push({ o: obj, p0: obj.position.clone(), p1: to.clone(), q0: obj.quaternion.clone(),
    q1: toQ ? toQ.clone() : obj.quaternion.clone(), s0: obj.scale.x, s1: toS,
    t: -delay, dur, arc, done });
  kick();
}
function tickAnims(dt) {
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i];
    a.t += dt;
    if (a.t < 0) continue;
    const k = Math.min(1, a.t / a.dur), e = 1 - Math.pow(1 - k, 3);
    a.o.position.lerpVectors(a.p0, a.p1, e);
    if (a.arc) a.o.position.y += Math.sin(Math.PI * e) * a.arc;
    a.o.quaternion.slerpQuaternions(a.q0, a.q1, e);
    a.o.scale.setScalar(a.s0 + (a.s1 - a.s0) * e);
    if (k >= 1) { anims.splice(i, 1); if (a.done) a.done(); }
  }
  return anims.length > 0;
}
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
  } else last = 0;
}
function kick() { dirty = true; if (!rafId) rafId = requestAnimationFrame(frame); }

/* 手牌 */
const handMesh = new Map();
const selected = new Set();
let handSig = '';
function clearHand() {
  while (handGroup.children.length) handGroup.remove(handGroup.children[0]);
  handMesh.clear();
  selected.clear();
}
const HAND_D = 0.42;
const maxWidthAt = (d, k) => 2 * d * Math.tan((cam.fov * Math.PI) / 360) * cam.aspect * k;
const handMaxW = () => Math.max(0.34, maxWidthAt(HAND_D, 0.80));
const pileMaxW = () => Math.max(0.40, maxWidthAt(cam.position.distanceTo(PILE), 0.60));
function buildHand(cardsIn, level, deal = false) {
  const cards = sortHand(cardsIn.slice(), level);
  clearHand();
  handSig = cards.map((c) => c.id).join(',');
  const lay = handLayout(cards.length, handMaxW());
  cards.forEach((c, i) => {
    const m = makeCardMesh(c);
    handMesh.set(c.id, m);
    handGroup.add(m);
    const L = lay[i];
    const to = new THREE.Quaternion().setFromEuler(L.rot);
    if (deal) {
      m.position.copy(PILE_LOCAL).add(new THREE.Vector3((Math.random() - .5) * .1, (Math.random() - .5) * .1, 0));
      m.rotation.set(0, 0, (Math.random() - .5) * 2);
      m.scale.setScalar(0.9);
      animateTo(m, L.pos, to, 1, 0.42, i * 0.02, 0.04);
    } else {
      m.position.copy(L.pos);
      animateTo(m, L.pos, to, 1, 0.18, 0, 0);
    }
  });
}
function refreshSelection(level) {
  const cards = sortHand(m.hands[mySeat].slice(), level);
  const lay = handLayout(cards.length, handMaxW());
  cards.forEach((c, i) => {
    const mesh = handMesh.get(c.id);
    if (!mesh) return;
    const p = lay[i].pos.clone();
    if (selected.has(c.id)) p.y += 0.05;
    animateTo(mesh, p, new THREE.Quaternion().setFromEuler(lay[i].rot), 1, 0.12);
  });
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let drag = null;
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
  applyCam(); faceAllAvatars(); kick();
});
window.addEventListener('pointerup', () => { drag = null; });
function pickCard(e) {
  if (!m || m.phase !== 'play' || m.turn !== mySeat || m.finish.includes(mySeat)) return;
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, cam);
  const hit = ray.intersectObjects(handGroup.children, false)[0];
  if (!hit) return;
  const id = hit.object.userData.card.id;
  if (selected.has(id)) selected.delete(id); else selected.add(id);
  refreshSelection(m.level);
}

/* 桌心牌 */
let pileMeshes = [];
function clearPile() {
  for (const mesh of pileMeshes) if (mesh.parent) mesh.parent.remove(mesh);
  pileMeshes = [];
}
function throwFromHand(ids) {
  clearPile();
  const list = ids.map((id) => handMesh.get(id)).filter(Boolean)
    .sort((a, b) => a.userData.card.v - b.userData.card.v || a.userData.card.suit - b.userData.card.suit);
  const lay = pileLayout(list.length, PILE, RIGHT, cam.position, pileMaxW());
  list.forEach((mesh, i) => {
    handMesh.delete(mesh.userData.card.id);
    selected.delete(mesh.userData.card.id);
    const wp = new THREE.Vector3(), wq = new THREE.Quaternion();
    mesh.getWorldPosition(wp); mesh.getWorldQuaternion(wq);
    mesh.parent.remove(mesh); root.add(mesh);
    mesh.position.copy(wp); mesh.quaternion.copy(wq); mesh.scale.setScalar(1);
    pileMeshes.push(mesh);
    animateTo(mesh, lay[i].pos, lay[i].quat, PILE_SCALE, 0.42, i * 0.05, 0.16);
  });
}
function botThrow(seat, cards) {
  if (!cards || !cards.length) return;
  clearPile();
  const sorted = cards.slice().sort((a, b) => a.v - b.v || a.suit - b.suit);
  const lay = pileLayout(sorted.length, PILE, RIGHT, cam.position, pileMaxW(), PILE_SCALE);
  const from = seatPos(seat, 0.55).setY(0.95);
  sorted.forEach((c, i) => {
    const mesh = makeCardMesh(c);
    mesh.position.copy(from).add(new THREE.Vector3((i - 1) * 0.03, 0.02, 0));
    mesh.scale.setScalar(1.6);
    root.add(mesh); pileMeshes.push(mesh);
    animateTo(mesh, lay[i].pos, lay[i].quat, PILE_SCALE, 0.45, i * 0.06, 0.10);
  });
}

/* 状态与视图 */
let m = newMatch({ names: ['你', '左家', '对家', '右家'] });
let V = null, shownTableKey = '', botEnabled = true, botTimer = 0, hintIdx = 0;
rebuildOpponents(m.names);

function toast(text, ms = 1700) {
  const el = $('toast'); el.textContent = text; el.classList.add('on');
  clearTimeout(toast._t); toast._t = setTimeout(() => el.classList.remove('on'), ms);
}
function ranksOf() {
  if (m.phase === 'over' && m.result) return m.result.ranks;
  return m.finish.map((s, i) => ({ seat: s, rank: i + 1, team: teamOf(s) }));
}
function updateRoster(v) {
  const box = $('roster');
  box.classList.add('on');
  box.innerHTML = '';
  for (let s = 0; s < 4; s++) {
    const row = document.createElement('div');
    row.className = 'r-row' + (v.turn === s && v.phase === 'play' ? ' turn' : '') + (s === mySeat ? ' me' : '');
    const nm = document.createElement('span'); nm.className = 'r-name'; nm.textContent = v.names[s];
    const tm = document.createElement('span'); tm.className = 'r-team ' + (teamOf(s) === 0 ? 'red' : 'blue');
    tm.textContent = TEAM_NAMES[teamOf(s)];
    const num = document.createElement('span'); num.className = 'r-num'; num.textContent = v.counts[s] + ' 张';
    const rk = document.createElement('span'); rk.className = 'r-rank';
    const f = v.ranks.find((x) => x.seat === s); if (f) rk.textContent = '第' + f.rank;
    row.append(nm, tm, num, rk);
    box.appendChild(row);
  }
}
function setActs() {
  const box = $('acts'); box.innerHTML = '';
  const add = (label, fn, primary = false, disabled = false) => {
    const b = document.createElement('button');
    b.className = 'act' + (primary ? ' primary' : '');
    b.textContent = label; b.onclick = fn; b.disabled = disabled;
    box.appendChild(b); return b;
  };
  if (m.phase === 'over') {
    if (mode === 'net') {
      if (isHost) add('下一局', nextDeal, true);
      add('退出', leaveRoom, false);
    } else {
      add('下一局', nextDeal, true);
      add('重开', restart, false);
    }
    return;
  }
  const mine = m.phase === 'play' && m.turn === mySeat && !m.finish.includes(mySeat);
  add('出牌', () => doPlay(mySeat, m.hands[mySeat].filter((c) => selected.has(c.id))), true, !mine);
  add('过', () => doPass(mySeat), false, !(mine && m.table && m.table.seat !== mySeat));
  add('提示', doHint, false, !mine);
  if (mode === 'net') add('退出', leaveRoom);
  else add('新一局', restart);
}
function updateHUD() {
  const nm = m.names[m.turn] || '';
  $('phase').textContent = `第 ${m.dealNo} 局 · 级牌 ${levelText(m.level)} · ${m.phase === 'over' ? '本局结束' : (m.turn === mySeat ? '轮到你' : nm + ' 出牌中')}`;
  $('me').textContent = `你 · ${TEAM_NAMES[teamOf(mySeat)]} · ${m.hands[mySeat].length} 张`;
  const hint = m.phase === 'over' ? '点“下一局”继续' :
    (m.turn === mySeat ? (m.table ? '压得过就出，压不过就过' : '轮到你领出') : '等其他人出牌…');
  $('hint').textContent = hint;
}
function applyView(deal = false) {
  const playing = m.phase === 'play';
  document.documentElement.classList.toggle('guandan-playing', playing);
  const inviteOverlay = document.getElementById('campusInviteOverlay');
  if (playing && inviteOverlay) inviteOverlay.hidden = true;
  const ranks = (m.phase === 'over' && m.result) ? m.result.ranks
    : m.finish.map((s, i) => ({ seat: s, rank: i + 1, team: teamOf(s) }));
  const counts = m.hands.map((h) => h.length);
  for (let s = 0; s < 4; s++) {
    if (s === mySeat) continue;
    const av = avatars[s];
    if (av) { av.setName(m.names[s] || '空位'); av.setCount(counts[s]); av.setTag(TEAM_NAMES[teamOf(s)]); }
    buildFan(s, counts[s]);
  }
  updateRoster({ names: m.names, counts, ranks, turn: m.turn, phase: m.phase });
  updateHUD(); setActs();
  const key = m.table ? m.table.seat + ':' + m.table.cards.map((c) => c.id).join(',') : '';
  if (!m.table) { clearPile(); shownTableKey = ''; }
  else if (key !== shownTableKey) { shownTableKey = key; botThrow(m.table.seat, m.table.cards); }
  const sig = m.hands[mySeat].map((c) => c.id).join(',');
  if (deal || sig !== handSig) buildHand(m.hands[mySeat], m.level, deal);
  else refreshSelection(m.level);
  if (m.phase === 'over') showResult();
  else $('result').classList.remove('on');
}
function showResult() {
  const r = m.result;
  if (!r) return;
  const box = $('result');
  box.innerHTML = `<b>${TEAM_NAMES[r.winTeam]}获胜</b><br>` +
    `<span class="up">升 ${r.upgrade} 级</span> · 下局级牌 ${levelText(r.level)}<br>` +
    [0, 1, 2, 3].map((s) => `${m.names[s]}：第 ${r.ranks.find((x) => x.seat === s).rank} 名`).join('　');
  box.classList.add('on');
}
function publishState(deal = false) {
  if (mode === 'net' && isHost && net && net.open) net.send({ t: 'state', m });
  applyView(deal);
}
function afterAction() {
  if (mode === 'net' && isHost) publishState();
  else applyView();
  if (m.phase === 'over') return;
  if (mode === 'local') scheduleBot();
}
function doPlay(seat, cards) {
  if (!cards || !cards.length) { toast('先选牌'); return { ok: false }; }
  if (mode === 'net' && !isHost) {
    net && net.send({ t: 'act', s: { kind: 'play', ids: cards.map((c) => c.id) } });
    return { ok: true };
  }
  const r = play(m, seat, cards);
  if (!r.ok) { toast(r.err, 1300); return r; }
  afterAction(); return r;
}
function doPass(seat) {
  if (mode === 'net' && !isHost) {
    net && net.send({ t: 'act', s: { kind: 'pass' } });
    return { ok: true };
  }
  const r = pass(m, seat);
  if (!r.ok) { toast(r.err, 1100); return r; }
  afterAction(); return r;
}
function doHint() {
  if (!m || m.turn !== mySeat || m.phase !== 'play') return;
  const target = m.table ? m.table.combo : null;
  let cs = findPlays(m.hands[mySeat], m.level, target);
  cs.sort((a, b) => a.cards.length - b.cards.length || a.combo.power - b.combo.power);
  if (!cs.length) { toast(target ? '没有压得过的牌，点“过”' : '没有可出的牌'); return; }
  const pick = cs[Math.min(hintIdx, cs.length - 1)];
  hintIdx = (hintIdx + 1) % cs.length;
  selected.clear();
  pick.cards.forEach((c) => selected.add(c.id));
  refreshSelection(m.level);
}
function scheduleBot() {
  clearTimeout(botTimer);
  if (mode !== 'local' || !botEnabled || m.phase !== 'play') return;
  if (m.turn === mySeat || m.finish.includes(m.turn)) return;
  const seat = m.turn;
  botTimer = setTimeout(() => {
    if (m.phase !== 'play' || m.turn !== seat) return;
    const r = aiChoose(m, seat);
    if (r.pass) doPass(seat); else doPlay(seat, r.cards);
  }, 620 + Math.random() * 420);
}
function hideCover() {
  $('cover').classList.remove('on');
  $('cover').inert = true;
  $('btnQuit').hidden = false;
}
function showCover() {
  document.documentElement.classList.remove('guandan-playing');
  $('cover').inert = false;
  $('cover').classList.add('on');
  $('btnQuit').hidden = true;
}
function startFirst() {
  clearTimeout(botTimer);
  mode = 'local'; isHost = true; mySeat = 0; myTable = 0; TABLE = TABLES[0];
  m = newMatch({ names: ['你', '左家', '对家', '右家'] });
  clearPile(); shownTableKey = ''; avatarSig = '';
  placeAtTable(); rebuildOpponents(m.names); startDeal(m, 0);
  hideCover(); applyView(true); scheduleBot();
}
function nextDeal() {
  if (mode === 'net' && !isHost) { toast('等房主开下一局'); return; }
  const first = m.result ? (m.result.ranks.find((x) => x.rank === 1)?.seat ?? 0) : 0;
  startDeal(m, first);
  clearPile(); shownTableKey = ''; $('result').classList.remove('on');
  if (mode === 'net' && isHost) publishState(true); else applyView(true);
  if (mode === 'local') scheduleBot();
}
function restart() {
  if (mode === 'net') return;
  startFirst();
}

const tableOf = (code) => {
  const i = TABLES.findIndex((t) => t.code === String(code));
  return i < 0 ? 0 : i;
};
function updateLobby() {
  const n = peers.length;
  const names = peers.slice().sort((a, b) => a.slot - b.slot).map((p) => p.name).join('、');
  $('netHint').textContent = roomCode
    ? `房间 ${roomCode} · ${n}/4 人` + (names ? `（${names}）` : ' · 等待玩家…')
    : '输入昵称和桌号，或点下面三张桌进入';
  $('btnStart').hidden = !(mode === 'net' && isHost && roomCode);
  $('btnStart').disabled = n < 4;
  $('btnStart').textContent = n < 4 ? `开始对局（还差 ${4 - n} 人）` : '开始对局';
  $('btnLeave').hidden = !(mode === 'net' && roomCode);
  $('btnHost').disabled = !!roomCode;
  $('btnNet').disabled = !!roomCode;
  for (const b of document.querySelectorAll('#roomList .room-row')) b.disabled = !!roomCode;
  $('btnReady').hidden = true;
}
function joinRoom(create = false) {
  myName = ($('inpName').value || '玩家').trim().slice(0, 8) || '玩家';
  let code = ($('inpRoom').value || '301').trim().slice(0, 3);
  if (!TABLES.some((t) => t.code === code)) code = TABLES[0].code;
  roomCode = code;
  myTable = tableOf(code); TABLE = TABLES[myTable];
  try { localStorage.setItem('gdn_name', myName); localStorage.setItem('gdn_room', code); } catch (e) {}
  try { net && net.close(); } catch (e) {}
  mode = 'net'; isHost = false; peers = []; V = null;
  $('netHint').textContent = '连接中…';
  net = connect({
    room: code, name: myName, create, onMsg: onlineMsg,
    onOpen: () => updateLobby(),
    onClose: (e) => {
      if (mode === 'net' && roomCode) {
        $('netHint').textContent = '断开：' + (e || '中继没响应');
        $('btnStart').hidden = true;
      }
    },
  });
}
function onlineMsg(msg) {
  if (msg.t === 'welcome') {
    mySeat = msg.slot - 1;
    isHost = mySeat === 0;
    peers = msg.peers || [];
    myTable = tableOf(roomCode); TABLE = TABLES[myTable];
    placeAtTable();
    const names = [0, 1, 2, 3].map((i) => (peers.find((p) => p.slot === i + 1) || {}).name || '空位');
    avatarSig = ''; rebuildOpponents(names);
    updateLobby();
    return;
  }
  if (msg.t === 'peer') {
    peers = msg.peers || [];
    updateLobby();
    if (!m || m.phase === 'idle') {
      const names = [0, 1, 2, 3].map((i) => (peers.find((p) => p.slot === i + 1) || {}).name || '空位');
      avatarSig = ''; rebuildOpponents(names);
    } else if (isHost) publishState();
    return;
  }
  if (msg.t === 'started') {
    if (isHost) launchOnline(); else $('netHint').textContent = '房主开局中…';
    return;
  }
  if (msg.t === 'state' && msg.m) {
    const fresh = !m || m.phase === 'idle' || m.dealNo !== msg.m.dealNo;
    m = msg.m;
    hideCover();
    applyView(fresh);
    return;
  }
  if (msg.t === 'act' && isHost) {
    const seat = (msg.from || 0) - 1;
    if (!m || m.phase !== 'play' || m.turn !== seat) {
      net && net.send({ t: 'act', to: msg.from, s: { kind: 'err', msg: '还没轮到你' } });
      publishState(); return;
    }
    const s = msg.s || {};
    if (s.kind === 'pass') pass(m, seat);
    else if (s.kind === 'play') {
      const cards = m.hands[seat].filter((c) => (s.ids || []).includes(c.id));
      const r = play(m, seat, cards);
      if (!r.ok) net && net.send({ t: 'act', to: msg.from, s: { kind: 'err', msg: r.err } });
    }
    publishState(); return;
  }
  if (msg.t === 'act' && msg.to === mySeat + 1 && msg.s && msg.s.kind === 'err') {
    toast('被房主拒绝：' + msg.s.msg); return;
  }
  if (msg.t === 'closed') { toast(msg.reason || '房间关闭'); leaveRoom(); return; }
  if (msg.t === 'err') { toast(msg.msg || '房间不可用'); leaveRoom(); return; }
}
function launchOnline() {
  if (!isHost || mode !== 'net') return;
  const names = [0, 1, 2, 3].map((i) => (peers.find((p) => p.slot === i + 1) || {}).name || '玩家');
  m = newMatch({ names });
  mySeat = 0;
  myTable = tableOf(roomCode); TABLE = TABLES[myTable];
  clearPile(); shownTableKey = ''; avatarSig = '';
  placeAtTable();
  startDeal(m, 0);
  hideCover(); publishState(true);
}
function startOnline() {
  if (!isHost || mode !== 'net') return;
  if (peers.length < 4) { toast('还差 ' + (4 - peers.length) + ' 人'); return; }
  net && net.send({ t: 'start' });
}
function tableRooms() {
  const list = (window.GDNRooms && window.GDNRooms.latest) || [];
  return new Map(list.map((r) => [String(r.room), r]));
}
function hostRoom() {
  const by = tableRooms();
  const free = TABLES.find((t) => !by.has(t.code));
  if (!free) { toast('三张桌都开着了，点下面的桌子加入'); return; }
  $('inpRoom').value = free.code;
  joinRoom(true);
}
function joinByCode() {
  if (!($('inpRoom').value || '').trim()) {
    const by = tableRooms();
    const spot = TABLES.find((t) => { const r = by.get(t.code); return !r || (r.count < 4 && !r.started); });
    if (!spot) { toast('三张桌都满了，点“开房”试试'); return; }
    $('inpRoom').value = spot.code;
  }
  joinRoom();
}
function leaveRoom() {
  clearTimeout(botTimer);
  try { net && net.open && net.send({ t: 'leave' }); } catch (e) {}
  try { net && net.close(); } catch (e) {}
  net = null; mode = 'local'; isHost = true; peers = []; roomCode = ''; mySeat = 0; V = null;
  m = newMatch({ names: ['你', '左家', '对家', '右家'] });
  clearHand(); clearPile(); shownTableKey = ''; avatarSig = '';
  $('result').classList.remove('on'); $('roster').classList.remove('on');
  updateLobby(); showCover();
}

on('btnLocal', startFirst);
on('btnNet', joinByCode);
on('btnHost', hostRoom);
on('btnLeave', leaveRoom);
on('btnStart', startOnline);
on('btnQuit', leaveRoom);
const Q = new URLSearchParams(location.search);
try { $('inpName').value = Q.get('name') || localStorage.getItem('gdn_name') || '玩家'; } catch (e) { $('inpName').value = Q.get('name') || '玩家'; }
try { $('inpRoom').value = Q.get('room') || localStorage.getItem('gdn_room') || '301'; } catch (e) { $('inpRoom').value = Q.get('room') || '301'; }
updateLobby();
if (Q.get('room')) joinRoom();
else applyView();

window.addEventListener('resize', () => {
  cam.aspect = window.innerWidth / window.innerHeight;
  cam.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  placeAtTable();
  if (m) applyView();
  kick();
});
window.addEventListener('error', (ev) => { try { toast('出错：' + (ev.message || '未知')); } catch (_) {} });
window.addEventListener('unhandledrejection', (ev) => { try { const r = ev.reason; toast('出错：' + ((r && r.message) || r)); } catch (_) {} });

/* 调试接口 */
window.__guandan3d = {
  get bot() { return botEnabled; },
  set bot(v) { botEnabled = !!v; if (!v) clearTimeout(botTimer); },
  netInfo() { return { mode, isHost, mySeat, roomCode, peers: peers.slice(), cover: $('cover').classList.contains('on'), hint: $('netHint').textContent }; },
  info() {
    return { phase: m.phase, turn: m.turn, level: m.level, dealNo: m.dealNo,
      counts: m.hands.map((h) => h.length), finish: m.finish.slice(),
      table: m.table ? { seat: m.table.seat, type: m.table.combo.type, main: m.table.combo.main, len: m.table.combo.len } : null,
      result: m.result, teams: m.teams.slice() };
  },
  get selected() { return [...selected]; },
  hand(seat) { return m.hands[seat].map((c) => ({ id: c.id, v: c.v, suit: c.suit })); },
  play(seat, ids) { return doPlay(seat, m.hands[seat].filter((c) => ids.includes(c.id))); },
  pass(seat) { return doPass(seat); },
  ai(seat = m.turn) { return aiChoose(m, seat); },
  hint(seat = 0) { return findPlays(m.hands[seat], m.level, m.table ? m.table.combo : null).slice(0, 12).map((x) => ({ ids: x.cards.map((c) => c.id), type: x.combo.type })); },
  deal(first = 0) { startDeal(m, first); clearPile(); applyView(true); scheduleBot(); return this.info(); },
  setLevel(n) { m.level = Math.max(2, Math.min(14, n)); applyView(); return m.level; },
};

applyView();
