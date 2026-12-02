/* 老体育馆入口 + 羽毛球房间大厅 */
const cvs = document.getElementById("scene");
const ctx = cvs.getContext("2d");
const W = 1280, H = 720;
const RENDER = 2;
cvs.width = W * RENDER;
cvs.height = H * RENDER;
ctx.setTransform(RENDER, 0, 0, RENDER, 0, 0);

const ui = {
  fade: document.getElementById("fade"),
  placeSub: document.getElementById("placeSub"),
  prompt: document.getElementById("prompt"),
  promptText: document.getElementById("promptText"),
  walkHint: document.getElementById("walkHint"),
  lobby: document.getElementById("lobby"),
  me: document.getElementById("me"),
  backHint: document.getElementById("backHint"),
  closeBtn: document.getElementById("closeBtn"),
  rooms: document.getElementById("rooms"),
  listHint: document.getElementById("listHint"),
  listCol: document.getElementById("listCol"),
  roomCol: document.getElementById("roomCol"),
  roomTitle: document.getElementById("roomTitle"),
  seats: document.getElementById("seats"),
  readyBtn: document.getElementById("readyBtn"),
  startBtn: document.getElementById("startBtn"),
  enterBtn: document.getElementById("enterBtn"),
  endBtn: document.getElementById("endBtn"),
  leaveBtn: document.getElementById("leaveBtn"),
  roomHint: document.getElementById("roomHint"),
  nameIn: document.getElementById("nameIn"),
  passIn: document.getElementById("passIn"),
  createBtn: document.getElementById("createBtn"),
  countdown: document.getElementById("countdown"),
  cdNum: document.getElementById("cdNum"),
  cdSub: document.getElementById("cdSub"),
};

const params = new URLSearchParams(location.search);
const EMBED = params.get("embed") === "1";
const APP_BASE = new URL("./", location.href);
/* 挂在反向代理的子路径下时（线上 /badminton/），WS 走同源 /badminton/ws；
   本地直接开 8400 时 pathname 是 "/"，仍走 8401 端口。 */
const WS_PATH = APP_BASE.pathname === "/" ? "" : APP_BASE.pathname.replace(/\/$/, "") + "/ws";
const TABLE = { x: 292, y: 608, r: 168 };
const keys = Object.create(null);
let mode = "outside";
let lobbyOpen = false;
let nearTable = false;
let busy = false;
let transition = 0;
let player = { x: 438, y: 654, dir: -1, walk: 0, moving: 0 };
let last = performance.now();
let startAt = last;

const cid = (() => {
  let v = "";
  try { v = localStorage.getItem("bdm_cid") || ""; } catch (e) {}
  if (!v) {
    v = (crypto.randomUUID ? crypto.randomUUID() : "p" + Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/[^A-Za-z0-9_-]/g, "");
    try { localStorage.setItem("bdm_cid", v); } catch (e) {}
  }
  return v;
})();
let playerName = (() => {
  try { return localStorage.getItem("bdm_name") || ""; } catch (e) { return ""; }
})() || ("球友" + (1000 + Math.floor(Math.random() * 9000)));

let wsPort = 8401;
let me = null;
let rooms = [];
let myRoom = null;
let pollTimer = null;
let pollBusy = false;
let countdownTimer = null;
let entered = false;
let backMode = !!params.get("room");
let forceEnter = false;
let resumeStarted = false;

function setText(el, t) { if (el && el.textContent !== t) el.textContent = t; }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

/* ---------------- 场景绘制 ---------------- */
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function drawTree(x, y, s, tone) {
  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.25)";
  ctx.beginPath(); ctx.ellipse(x, y + 4 * s, 30 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#4b3526";
  ctx.fillRect(x - 4 * s, y - 36 * s, 8 * s, 38 * s);
  const blobs = [[0, -76, 34], [-22, -56, 26], [24, -58, 28], [-12, -92, 22], [16, -88, 22]];
  for (const [dx, dy, r] of blobs) {
    ctx.fillStyle = tone;
    ctx.beginPath(); ctx.arc(x + dx * s, y + dy * s, r * s, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.06)";
    ctx.beginPath(); ctx.arc(x + dx * s - r * s * .26, y + dy * s - r * s * .26, r * s * .46, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function drawAvatar(x, y, dir, walk, t) {
  const bob = Math.sin(t * 4) * 1.2;
  const step = Math.sin(walk) * 10;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.scale(dir < 0 ? -1 : 1, 1);
  ctx.fillStyle = "rgba(0,0,0,.28)";
  ctx.beginPath(); ctx.ellipse(0, 4, 26, 8, 0, 0, Math.PI * 2); ctx.fill();

  // 腿
  ctx.strokeStyle = "#d8b184"; ctx.lineWidth = 7; ctx.lineCap = "round";
  ctx.beginPath(); ctx.moveTo(-6, -34); ctx.lineTo(-8 + step * .55, -2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -34); ctx.lineTo(8 - step * .55, -2); ctx.stroke();
  ctx.fillStyle = "#f2eadc";
  ctx.fillRect(-14 + step * .55, -5, 12, 6);
  ctx.fillRect(3 - step * .55, -5, 12, 6);

  // 短裤
  ctx.fillStyle = "#2b3a44";
  rr(-13, -58, 26, 25, 4); ctx.fill();
  // 上衣
  const jersey = ctx.createLinearGradient(0, -96, 0, -54);
  jersey.addColorStop(0, "#f0b55a"); jersey.addColorStop(1, "#d88b32");
  ctx.fillStyle = jersey;
  rr(-16, -98, 32, 45, 6); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.25)";
  ctx.fillRect(-15, -94, 4, 36);
  ctx.fillStyle = "#20313b";
  ctx.font = "800 12px ui-monospace,Consolas,monospace";
  ctx.textAlign = "center";
  ctx.fillText("1", 0, -68);

  // 手臂 + 球拍
  ctx.strokeStyle = "#e1b98a"; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(13, -86); ctx.lineTo(24, -65); ctx.stroke();
  ctx.strokeStyle = "#d9a63f"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(25, -66); ctx.lineTo(34, -51); ctx.stroke();
  ctx.strokeStyle = "rgba(230,245,236,.85)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(39, -44, 10, 14, .5, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#e1b98a";
  ctx.beginPath(); ctx.moveTo(-13, -84); ctx.lineTo(-23, -64); ctx.stroke();

  // 头
  ctx.fillStyle = "#e1b98a";
  ctx.beginPath(); ctx.arc(0, -112, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#3a261d";
  ctx.beginPath(); ctx.arc(0, -116, 16.5, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f0b55a";
  ctx.fillRect(-16, -114, 32, 4);
  ctx.fillStyle = "#2a1b16";
  ctx.beginPath(); ctx.arc(6, -111, 2.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.75)";
  ctx.beginPath(); ctx.arc(5, -112, .8, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawOutside(t) {
  const sky = ctx.createLinearGradient(0, 0, 0, 620);
  sky.addColorStop(0, "#0a1522");
  sky.addColorStop(.46, "#1d3b45");
  sky.addColorStop(1, "#587166");
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

  // 云和远景
  ctx.fillStyle = "rgba(225,238,230,.07)";
  for (const [x, y, s] of [[180, 120, 1.2], [470, 82, .8], [900, 130, 1.05], [1110, 78, .7]]) {
    ctx.beginPath(); ctx.ellipse(x, y, 120 * s, 20 * s, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "#162a29";
  ctx.beginPath();
  ctx.moveTo(0, 520); ctx.lineTo(0, 430); ctx.lineTo(90, 405); ctx.lineTo(160, 455);
  ctx.lineTo(250, 420); ctx.lineTo(330, 480); ctx.lineTo(420, 445); ctx.lineTo(520, 505);
  ctx.lineTo(760, 480); ctx.lineTo(880, 430); ctx.lineTo(990, 465); ctx.lineTo(1110, 410);
  ctx.lineTo(1280, 455); ctx.lineTo(1280, 620); ctx.closePath(); ctx.fill();

  // 地面
  const ground = ctx.createLinearGradient(0, 520, 0, H);
  ground.addColorStop(0, "#334b3e"); ground.addColorStop(1, "#15241e");
  ctx.fillStyle = ground; ctx.fillRect(0, 520, W, H - 520);

  // 道路
  const path = ctx.createLinearGradient(0, 540, 0, H);
  path.addColorStop(0, "#8f8a77"); path.addColorStop(1, "#565b4d");
  ctx.fillStyle = path;
  ctx.beginPath();
  ctx.moveTo(548, 552); ctx.lineTo(736, 552); ctx.lineTo(910, H); ctx.lineTo(360, H);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.12)";
  ctx.fillRect(632, 570, 4, H - 570);
  ctx.fillRect(612, 610, 4, 42);
  ctx.fillRect(640, 680, 4, 40);

  // 两侧树
  drawTree(96, 620, 1.25, "#244c39");
  drawTree(1190, 650, 1.5, "#1f4433");
  drawTree(170, 690, .9, "#2b5941");
  drawTree(1090, 700, .85, "#2b5941");

  drawGym(t);

  // 门前暖光
  const glow = ctx.createRadialGradient(640, 552, 10, 640, 552, 230);
  glow.addColorStop(0, "rgba(255,207,120,.24)");
  glow.addColorStop(1, "rgba(255,207,120,0)");
  ctx.fillStyle = glow; ctx.fillRect(380, 360, 520, 360);

  drawAvatar(462, 672, 1, 0.6, t);

  const vg = ctx.createRadialGradient(640, 380, 260, 640, 380, 820);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.48)");
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}

function drawGym(t) {
  const x0 = 236, x1 = 1044, top = 270, bottom = 570;

  // 屋顶
  ctx.fillStyle = "#3d3a32";
  ctx.beginPath();
  ctx.moveTo(x0 - 22, top);
  ctx.quadraticCurveTo(640, 92, x1 + 22, top);
  ctx.lineTo(x1 + 22, 300);
  ctx.quadraticCurveTo(640, 122, x0 - 22, 300);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(255,238,200,.12)"; ctx.lineWidth = 2;
  for (let i = 0; i <= 8; i++) {
    const x = lerp(x0 - 12, x1 + 12, i / 8);
    const yTop = 270 - Math.sin((i / 8) * Math.PI) * 128;
    ctx.beginPath(); ctx.moveTo(x, yTop + 8); ctx.lineTo(x, yTop + 50); ctx.stroke();
  }
  ctx.fillStyle = "#504b40"; ctx.fillRect(x0 - 30, top - 8, x1 - x0 + 60, 12);
  ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(x0 - 30, top - 8, x1 - x0 + 60, 3);

  // 砖墙
  const wall = ctx.createLinearGradient(0, top, 0, bottom);
  wall.addColorStop(0, "#9c604b"); wall.addColorStop(1, "#774535");
  ctx.fillStyle = wall; ctx.fillRect(x0, top, x1 - x0, bottom - top);
  ctx.strokeStyle = "rgba(50,26,20,.25)"; ctx.lineWidth = 1;
  for (let y = top + 18; y < bottom; y += 18) {
    ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    const off = ((y / 18) % 2) * 34;
    for (let x = x0 + 18 + off; x < x1; x += 68) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, Math.min(bottom, y + 18)); ctx.stroke();
    }
  }
  ctx.fillStyle = "rgba(255,255,255,.07)"; ctx.fillRect(x0, top, x1 - x0, 6);
  ctx.fillStyle = "#514238"; ctx.fillRect(x0, bottom - 12, x1 - x0, 12);

  // 高窗
  for (const wx of [320, 438, 806, 924]) drawGymWindow(wx, 352, 74, 130);

  // 中央门洞
  const dx = 548, dw = 184, db = 570, dt = 336;
  ctx.fillStyle = "#2b1e18";
  ctx.beginPath();
  ctx.moveTo(dx, db); ctx.lineTo(dx, dt + 58);
  ctx.quadraticCurveTo(dx, dt, dx + 48, dt);
  ctx.lineTo(dx + dw - 48, dt);
  ctx.quadraticCurveTo(dx + dw, dt, dx + dw, dt + 58);
  ctx.lineTo(dx + dw, db); ctx.closePath(); ctx.fill();
  // 门内暖光
  const inner = ctx.createLinearGradient(0, dt, 0, db);
  inner.addColorStop(0, "#75522f"); inner.addColorStop(.6, "#c18a4c"); inner.addColorStop(1, "#3a2a1d");
  ctx.fillStyle = inner;
  ctx.beginPath();
  ctx.moveTo(dx + 12, db - 4); ctx.lineTo(dx + 12, dt + 62);
  ctx.quadraticCurveTo(dx + 12, dt + 12, dx + 56, dt + 12);
  ctx.lineTo(dx + dw - 56, dt + 12);
  ctx.quadraticCurveTo(dx + dw - 12, dt + 12, dx + dw - 12, dt + 62);
  ctx.lineTo(dx + dw - 12, db - 4); ctx.closePath(); ctx.fill();
  // 双门
  ctx.fillStyle = "rgba(46,30,21,.86)";
  ctx.fillRect(dx + 18, dt + 20, 68, db - dt - 24);
  ctx.fillRect(dx + 98, dt + 20, 68, db - dt - 24);
  ctx.fillStyle = "rgba(255,226,172,.32)";
  ctx.fillRect(dx + 30, dt + 36, 44, 102);
  ctx.fillRect(dx + 110, dt + 36, 44, 102);
  ctx.fillStyle = "#d9b46a";
  ctx.fillRect(dx + 82, dt + 150, 4, 16);
  ctx.fillRect(dx + 98, dt + 150, 4, 16);

  // 门楣
  ctx.fillStyle = "#273c33";
  rr(dx - 18, dt - 38, dw + 36, 34, 4); ctx.fill();
  ctx.strokeStyle = "#c49a54"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#f5dfae";
  ctx.font = "800 20px 'Microsoft YaHei',sans-serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("老 体 育 馆", dx + dw / 2, dt - 21);
  ctx.fillStyle = "rgba(245,223,174,.62)";
  ctx.font = "700 8px ui-monospace,Consolas,monospace";
  ctx.letterSpacing = "2px";
  ctx.fillText("CAMPUS GYMNASIUM", dx + dw / 2, dt - 7);
  ctx.letterSpacing = "0px";

  // 侧面条幅
  for (const [bx, txt] of [[286, "羽 毛 球"], [994, "以 球 会 友"]]) {
    ctx.fillStyle = "#1f493b";
    ctx.fillRect(bx - 22, 370, 44, 150);
    ctx.strokeStyle = "rgba(245,223,174,.35)"; ctx.lineWidth = 1; ctx.strokeRect(bx - 22, 370, 44, 150);
    ctx.fillStyle = "#f3ddb0";
    ctx.font = "800 13px 'Microsoft YaHei',sans-serif";
    for (let i = 0; i < txt.length; i++) ctx.fillText(txt[i], bx, 390 + i * 17);
  }

  // 台阶
  ctx.fillStyle = "#8d8877";
  ctx.fillRect(dx - 16, db, dw + 32, 10);
  ctx.fillStyle = "#787464"; ctx.fillRect(dx - 28, db + 10, dw + 56, 10);

  // 灯
  for (const lx of [196, 1084]) {
    ctx.fillStyle = "#222a25"; ctx.fillRect(lx - 3, 448, 6, 122);
    ctx.fillStyle = "#3b4840"; ctx.fillRect(lx - 18, 442, 36, 10);
    const lg = ctx.createRadialGradient(lx, 450, 1, lx, 450, 74);
    lg.addColorStop(0, "rgba(255,212,126,.58)"); lg.addColorStop(1, "rgba(255,212,126,0)");
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(lx, 450, 74, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffe1a1"; ctx.beginPath(); ctx.arc(lx, 450, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawGymWindow(x, y, w, h) {
  ctx.fillStyle = "#4b382d";
  ctx.beginPath();
  ctx.moveTo(x - 4, y + h); ctx.lineTo(x - 4, y + 18);
  ctx.quadraticCurveTo(x - 4, y - 4, x + w / 2, y - 4);
  ctx.quadraticCurveTo(x + w + 4, y - 4, x + w + 4, y + 18);
  ctx.lineTo(x + w + 4, y + h); ctx.closePath(); ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "#a7c3c4"); g.addColorStop(.55, "#789a9d"); g.addColorStop(1, "#4c6b6d");
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + h - 2); ctx.lineTo(x + 2, y + 20);
  ctx.quadraticCurveTo(x + 2, y + 2, x + w / 2, y + 2);
  ctx.quadraticCurveTo(x + w - 2, y + 2, x + w - 2, y + 20);
  ctx.lineTo(x + w - 2, y + h - 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = "rgba(38,50,45,.7)"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + w / 2, y + 3); ctx.lineTo(x + w / 2, y + h - 2);
  ctx.moveTo(x + 2, y + h / 2); ctx.lineTo(x + w - 2, y + h / 2); ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,.18)";
  ctx.beginPath(); ctx.moveTo(x + 8, y + h - 4); ctx.lineTo(x + w - 10, y + 18); ctx.lineTo(x + w - 10, y + 34); ctx.lineTo(x + 8, y + h - 18); ctx.closePath(); ctx.fill();
}

function drawInside(t) {
  // 天花
  ctx.fillStyle = "#101916"; ctx.fillRect(0, 0, W, 116);
  ctx.fillStyle = "rgba(255,255,255,.04)";
  for (let x = 0; x < W; x += 120) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 60, 116); ctx.lineTo(x + 68, 116); ctx.lineTo(x + 8, 0); ctx.fill();
  }
  ctx.strokeStyle = "#3a4a41"; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(0, 92); ctx.lineTo(W, 92); ctx.stroke();
  for (let x = 110; x < W; x += 220) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + 44, 92); ctx.stroke();
  }
  for (let x = 180; x < W; x += 340) {
    const lg = ctx.createRadialGradient(x, 116, 2, x, 116, 90);
    lg.addColorStop(0, "rgba(255,236,180,.42)"); lg.addColorStop(1, "rgba(255,236,180,0)");
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(x, 116, 90, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ffe7b1"; ctx.fillRect(x - 24, 104, 48, 8);
    ctx.fillStyle = "#3f4e45"; ctx.fillRect(x - 27, 100, 54, 4);
  }

  // 后墙
  const wall = ctx.createLinearGradient(0, 116, 0, 390);
  wall.addColorStop(0, "#cfc6b1"); wall.addColorStop(1, "#a89c86");
  ctx.fillStyle = wall; ctx.fillRect(0, 116, W, 274);
  ctx.fillStyle = "#274d3e"; ctx.fillRect(0, 352, W, 38);
  ctx.fillStyle = "rgba(255,255,255,.32)"; ctx.fillRect(0, 352, W, 3);
  ctx.fillStyle = "#6d4c39"; ctx.fillRect(0, 390, W, 18);

  // 高窗
  for (let x = 84; x < W; x += 190) drawGymWindow(x, 176, 120, 126);

  // 墙面标语
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255,248,228,.08)";
  ctx.font = "900 60px 'Microsoft YaHei',sans-serif";
  ctx.fillText("老 体 育 馆", 640, 160);
  ctx.fillStyle = "#315b48";
  ctx.fillRect(300, 312, 190, 30);
  ctx.fillRect(790, 312, 190, 30);
  ctx.fillStyle = "#f0e4c6";
  ctx.font = "800 14px 'Microsoft YaHei',sans-serif";
  ctx.fillText("友 谊 第 一", 395, 328);
  ctx.fillText("比 赛 第 二", 885, 328);

  // 计分牌
  ctx.fillStyle = "#20251f"; rr(1046, 298, 132, 58, 6); ctx.fill();
  ctx.strokeStyle = "#665e4b"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#ff7b55"; ctx.font = "900 25px ui-monospace,Consolas,monospace";
  ctx.fillText("0 : 0", 1112, 328);

  // 木地板
  const floor = ctx.createLinearGradient(0, 390, 0, H);
  floor.addColorStop(0, "#a4774d"); floor.addColorStop(.55, "#8a603c"); floor.addColorStop(1, "#5f4028");
  ctx.fillStyle = floor; ctx.fillRect(0, 390, W, H - 390);
  ctx.strokeStyle = "rgba(54,32,18,.25)"; ctx.lineWidth = 1;
  for (let y = 398; y < H; y += 22) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(255,230,190,.06)";
  for (let x = 0; x < W; x += 160) {
    ctx.beginPath(); ctx.moveTo(x, 390); ctx.lineTo(x * 1.2 - 128, H); ctx.stroke();
  }

  drawCourtScene(t);

  // 看台
  drawBleachers(64, 420, "left");
  drawBleachers(1216, 420, "right");

  // 登记桌 + 玩家（按脚底 y 排序）
  const items = [
    { y: 652, draw: drawTable },
    { y: player.y, draw: () => drawAvatar(player.x, player.y, player.dir, player.walk, t) },
  ].sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();

  // 前景暗角
  const vg = ctx.createRadialGradient(640, 480, 300, 640, 480, 840);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.42)");
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);

  // 馆内浮尘
  ctx.fillStyle = "rgba(255,244,200,.22)";
  for (let i = 0; i < 18; i++) {
    const x = 140 + ((i * 193 + t * 9) % 1000);
    const y = 150 + ((i * 97 + t * 17) % 420);
    ctx.beginPath(); ctx.arc(x, y, 1.1, 0, Math.PI * 2); ctx.fill();
  }
}

function drawCourtScene(t) {
  const yFar = 438, yNear = 682;
  const xFarL = 302, xFarR = 978, xNearL = 168, xNearR = 1112;
  const leftAt = (y) => lerp(xFarL, xNearL, (y - yFar) / (yNear - yFar));
  const rightAt = (y) => lerp(xFarR, xNearR, (y - yFar) / (yNear - yFar));
  const line = (x1, y1, x2, y2, w, a) => {
    ctx.strokeStyle = `rgba(247,255,248,${a})`; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };

  // 地胶
  const mat = ctx.createLinearGradient(0, yFar, 0, yNear);
  mat.addColorStop(0, "#2d7554"); mat.addColorStop(1, "#3e8c64");
  ctx.fillStyle = mat;
  ctx.beginPath();
  ctx.moveTo(xFarL, yFar); ctx.lineTo(xFarR, yFar);
  ctx.lineTo(xNearR, yNear); ctx.lineTo(xNearL, yNear); ctx.closePath(); ctx.fill();

  // 边线
  line(xFarL, yFar, xFarR, yFar, 3, .9);
  line(xFarL, yFar, xNearL, yNear, 2.4, .9);
  line(xFarR, yFar, xNearR, yNear, 2.4, .9);
  line(xNearL, yNear, xNearR, yNear, 3, .9);
  // 发球线
  for (const f of [.3, .7]) {
    const y = lerp(yFar, yNear, f);
    line(leftAt(y), y, rightAt(y), y, 1.7, .75);
  }
  // 中线
  ctx.setLineDash([8, 9]);
  line((leftAt(620) + rightAt(620)) / 2, 620, (leftAt(yNear) + rightAt(yNear)) / 2, yNear, 1.5, .5);
  ctx.setLineDash([]);

  // 球网
  const ny = 572;
  const nl = leftAt(ny), nr = rightAt(ny);
  ctx.fillStyle = "rgba(0,0,0,.2)";
  ctx.beginPath(); ctx.ellipse(640, ny + 6, (nr - nl) / 2, 12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#efeee0"; ctx.lineWidth = 3;
  for (const px of [nl, nr]) {
    ctx.beginPath(); ctx.moveTo(px, ny + 4); ctx.lineTo(px, ny - 42); ctx.stroke();
    ctx.fillStyle = "#d7ac5a"; ctx.beginPath(); ctx.arc(px, ny - 44, 4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = "rgba(245,250,244,.5)"; ctx.lineWidth = .6;
  for (let x = nl; x <= nr; x += 6) {
    ctx.beginPath(); ctx.moveTo(x, ny - 37); ctx.lineTo(x, ny); ctx.stroke();
  }
  for (let y = ny - 37; y <= ny; y += 5) {
    ctx.beginPath(); ctx.moveTo(nl, y); ctx.lineTo(nr, y); ctx.stroke();
  }
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(nl, ny - 39); ctx.lineTo(nr, ny - 39); ctx.stroke();

  // 场上的球和拍
  ctx.save();
  ctx.translate(735, 620);
  ctx.rotate(-.4);
  ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(0, 3, 8, 3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f7f5e8"; ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#d7d0bd";
  ctx.beginPath(); ctx.moveTo(-5, -2); ctx.lineTo(-12, -13); ctx.lineTo(-3, -8); ctx.lineTo(0, -5); ctx.closePath(); ctx.fill();
  ctx.restore();

  // 场边阴影
  const sh = ctx.createRadialGradient(640, 690, 40, 640, 690, 520);
  sh.addColorStop(0, "rgba(0,0,0,.18)"); sh.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = sh; ctx.fillRect(0, 600, W, 120);
}

function drawBleachers(x, y, side) {
  ctx.save();
  const dir = side === "left" ? 1 : -1;
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  for (let i = 0; i < 3; i++) {
    const w = 150 - i * 22;
    ctx.fillStyle = i % 2 ? "#5c4634" : "#6d533c";
    ctx.fillRect(0, i * 30, w, 24);
    ctx.fillStyle = "rgba(255,255,255,.1)";
    ctx.fillRect(0, i * 30, w, 3);
    ctx.fillStyle = "#29342e";
    ctx.fillRect(8, i * 30 + 7, w - 18, 3);
  }
  ctx.restore();
}

function drawTable() {
  const x = 210, y = 576, w = 164, h = 72;
  // 靠近提示光圈
  if (nearTable) {
    const g = ctx.createRadialGradient(TABLE.x, TABLE.y + 22, 8, TABLE.x, TABLE.y + 22, 110);
    g.addColorStop(0, "rgba(255,205,105,.26)"); g.addColorStop(1, "rgba(255,205,105,0)");
    ctx.fillStyle = g; ctx.fillRect(TABLE.x - 110, TABLE.y - 90, 220, 170);
  }
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); ctx.ellipse(x + w / 2, y + h + 5, w * .52, 11, 0, 0, Math.PI * 2); ctx.fill();
  // 桌腿
  ctx.fillStyle = "#4c3322";
  ctx.fillRect(x + 12, y + h - 6, 9, 32);
  ctx.fillRect(x + w - 21, y + h - 6, 9, 32);
  // 台面
  ctx.fillStyle = "#8d633c"; ctx.fillRect(x, y + 20, w, 52);
  ctx.fillStyle = "#a77a4c"; ctx.fillRect(x, y + 20, w, 8);
  ctx.fillStyle = "rgba(255,235,200,.16)"; ctx.fillRect(x + 3, y + 23, w - 6, 3);
  // 绿牌
  ctx.fillStyle = "#1f4b3c"; ctx.fillRect(x + 18, y - 24, w - 36, 44);
  ctx.strokeStyle = "#c8a55f"; ctx.lineWidth = 2; ctx.strokeRect(x + 18, y - 24, w - 36, 44);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffe4ae"; ctx.font = "800 13px 'Microsoft YaHei',sans-serif";
  ctx.fillText("球 场 登 记", x + w / 2, y - 8);
  ctx.fillStyle = "rgba(255,228,174,.7)"; ctx.font = "700 8px ui-monospace,Consolas,monospace";
  ctx.fillText("COURT DESK", x + w / 2, y + 9);
  // 桌上的球拍
  ctx.strokeStyle = "#d7a84b"; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x + 36, y + 64); ctx.lineTo(x + 58, y + 40); ctx.stroke();
  ctx.strokeStyle = "#e7f2ea"; ctx.lineWidth = 1.7;
  ctx.beginPath(); ctx.ellipse(x + 64, y + 34, 10, 14, -.7, 0, Math.PI * 2); ctx.stroke();
  // 桌上羽毛球
  ctx.fillStyle = "#f7f4e7"; ctx.beginPath(); ctx.arc(x + 118, y + 48, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#d9d0ba";
  ctx.beginPath(); ctx.moveTo(x + 118, y + 45); ctx.lineTo(x + 108, y + 34); ctx.lineTo(x + 119, y + 38); ctx.lineTo(x + 128, y + 33); ctx.closePath(); ctx.fill();
  // 小旗
  ctx.fillStyle = "#d7a84b"; ctx.fillRect(x + w - 22, y - 52, 3, 38);
  ctx.fillStyle = "#f0b55a"; ctx.beginPath(); ctx.moveTo(x + w - 19, y - 52); ctx.lineTo(x + w + 10, y - 43); ctx.lineTo(x + w - 19, y - 34); ctx.closePath(); ctx.fill();
}

function drawScene(t) {
  if (mode === "outside") drawOutside(t);
  else drawInside(t);
  if (transition > 0) {
    ctx.fillStyle = `rgba(4,8,7,${transition})`;
    ctx.fillRect(0, 0, W, H);
  }
}

/* ---------------- 场景交互 ---------------- */
function updatePrompt() {
  if (lobbyOpen) { ui.prompt.hidden = true; return; }
  if (mode === "outside") {
    ui.prompt.hidden = false;
    setText(ui.promptText, "进入体育馆");
    setText(ui.placeSub, "按 F 进入体育馆");
    setText(ui.walkHint, "F 进入体育馆");
  } else {
    const near = Math.hypot(player.x - TABLE.x, player.y - TABLE.y) < TABLE.r;
    nearTable = near;
    ui.prompt.hidden = !near;
    setText(ui.promptText, "打开球场大厅");
    setText(ui.placeSub, near ? "球场登记处 · 按 F 开房" : "老体育馆 · 羽毛球场");
    setText(ui.walkHint, near ? "按 F 打开球场大厅 · Esc 回馆外" : "WASD / 方向键 走到登记球桌 · Esc 回馆外");
  }
}
function enterInside() {
  if (busy) return;
  busy = true;
  transition = 1;
  setTimeout(() => {
    mode = "inside";
    player = { x: 438, y: 654, dir: -1, walk: 0, moving: 0 };
    transition = 0;
    busy = false;
    updatePrompt();
    if (backRoomId() && !myRoom) resumeRoom();
  }, 220);
}
function goOutside() {
  if (busy) return;
  busy = true;
  transition = 1;
  setTimeout(() => {
    mode = "outside";
    transition = 0;
    busy = false;
    updatePrompt();
  }, 220);
}

function updatePlayer(dt, t) {
  if (mode !== "inside" || lobbyOpen || busy) return;
  let dx = 0, dy = 0;
  if (keys["a"] || keys["arrowleft"]) dx -= 1;
  if (keys["d"] || keys["arrowright"]) dx += 1;
  if (keys["w"] || keys["arrowup"]) dy -= 1;
  if (keys["s"] || keys["arrowdown"]) dy += 1;
  const len = Math.hypot(dx, dy);
  if (len) {
    dx /= len; dy /= len;
    player.x = clamp(player.x + dx * 270 * dt, 130, 1150);
    player.y = clamp(player.y + dy * 210 * dt, 410, 686);
    if (dx) player.dir = dx > 0 ? 1 : -1;
    player.walk += dt * 11;
    player.moving = 1;
  } else {
    player.moving = 0;
  }
  const near = Math.hypot(player.x - TABLE.x, player.y - TABLE.y) < TABLE.r;
  if (near !== nearTable) {
    nearTable = near;
    updatePrompt();
  }
}

/* ---------------- 房间 API ---------------- */
function pid() { return cid; }
async function api(path, body) {
  const opt = { headers: { "Content-Type": "application/json", "X-Player-Id": cid,
                           "X-Player-Name": encodeURIComponent(playerName) }, cache: "no-store" };
  if (body) { opt.method = "POST"; opt.body = JSON.stringify(body); }
  const r = await fetch(new URL(String(path).replace(/^\//, ""), APP_BASE), opt);
  const d = await r.json().catch(() => ({ error: "服务器无响应" }));
  if (!r.ok) throw new Error(d.error || ("HTTP " + r.status));
  return d;
}
function setHint(el, text, err) {
  el.textContent = text || "";
  el.className = "hint" + (err ? " err" : "");
}
function updateMe() {
  setText(ui.me, "我：" + playerName);
  try { localStorage.setItem("bdm_name", playerName); } catch (e) {}
}
function openLobby() {
  if (lobbyOpen) return;
  lobbyOpen = true;
  ui.lobby.hidden = false;
  document.body.classList.add("lobby-open");
  updatePrompt();
  startPolling();
  poll();
}
function closeToMap() {
  if (window.parent && window.parent !== window) {
    try { window.parent.postMessage({ px: "badminton-close" }, "*"); return; } catch (e) {}
  }
  location.href = APP_BASE.toString();
}
function closeLobby() {
  if (!lobbyOpen || countdownTimer) return;
  lobbyOpen = false;
  ui.lobby.hidden = true;
  document.body.classList.remove("lobby-open");
  if (EMBED) { closeToMap(); return; }
  updatePrompt();
  if (!myRoom) stopPolling();
}
function startPolling() {
  if (pollTimer) return;
  poll();
  pollTimer = setInterval(poll, 1500);
}
function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

function resumeRoom() {
  const rid = backRoomId();
  if (!rid || resumeStarted) return;
  resumeStarted = true;
  api("/api/join", { id: rid }).then((d) => {
    myRoom = d.room;
    ui.roomCol.hidden = false;
    renderRoom();
    startPolling();
    openLobby();
  }).catch((e) => {
    setHint(ui.listHint, e.message, true);
    openLobby();
  });
}
function backRoomId() { return params.get("room") || ""; }

async function poll() {
  if (pollBusy) return;
  pollBusy = true;
  try {
    const d = await api("/api/rooms");
    me = d.me;
    rooms = d.rooms || [];
    updateMe();
    if (myRoom) {
      const still = rooms.find((r) => r.id === myRoom.id);
      if (!still) {
        myRoom = null;
        ui.roomCol.hidden = true;
        setHint(ui.listHint, "房间已经关闭了。", true);
        setHint(ui.roomHint, "");
      } else {
        myRoom = still;
        ui.roomCol.hidden = false;
        renderRoom();
        if (still.status !== "playing") { backMode = false; forceEnter = false; }
        if (still.status === "playing" && still.code && !backMode && !forceEnter) scheduleEnter();
        else if (still.status === "playing" && still.code && forceEnter) enterGame(still);
      }
    }
    renderList();
    setHint(ui.listHint, "每 1.5 秒刷新 · 共 " + rooms.length + " 间球场");
  } catch (e) {
    setHint(ui.listHint, e.message, true);
  } finally {
    pollBusy = false;
  }
}

function renderList() {
  const ul = ui.rooms;
  if (!rooms.length) {
    ul.innerHTML = '<li class="empty">还没有人开房。你开一间，等对手进来。</li>';
    ui.createBtn.disabled = !!myRoom;
    return;
  }
  const kept = {}, focusId = null;
  let caret = 0;
  Array.from(ul.querySelectorAll("input.rowpw")).forEach((i) => { kept[i.id] = i.value; });
  if (document.activeElement && document.activeElement.classList && document.activeElement.classList.contains("rowpw")) {
    focusId = document.activeElement.id;
    try { caret = document.activeElement.selectionStart; } catch (e) {}
  }
  ul.innerHTML = rooms.map((r) => {
    const st = r.status === "playing" ? '<span class="tag play">比赛中</span>'
      : r.full ? '<span class="tag full">满</span>'
      : '<span class="tag wait">等人</span>';
    const iAmIn = !!(me && r.members.some((m) => m.id === me.id));
    const needPw = !!r.locked && !iAmIn;
    const tag = (needPw ? '<span class="tag play">锁</span>' : "") + st;
    const btn = iAmIn
      ? '<button data-join="' + esc(r.id) + '">' + (myRoom && myRoom.id === r.id ? "你在里面" : "回到球场") + "</button>"
      : (r.full || r.status === "playing") ? "<button disabled>进不去</button>"
      : '<button data-join="' + esc(r.id) + '">' + (needPw ? "输密码进" : "进入") + "</button>";
    const pw = needPw ? '<input class="rowpw" id="pw-' + esc(r.id) + '" type="password" maxlength="16" placeholder="密码">' : "";
    return '<li class="room"><span class="rname">' + esc(r.name) + "</span>" +
      '<span class="rmeta">房主 ' + esc(r.owner.nickname) + " · " + r.members.length + "/" + r.capacity + "</span>" +
      tag + pw + btn + "</li>";
  }).join("");
  Array.from(ul.querySelectorAll("input.rowpw")).forEach((i) => { if (kept[i.id] !== undefined) i.value = kept[i.id]; });
  if (focusId) {
    const keep = document.getElementById(focusId);
    if (keep) { keep.focus(); try { keep.setSelectionRange(caret, caret); } catch (e) {} }
  }
  ul.querySelectorAll("[data-join]").forEach((b) => {
    b.onclick = () => {
      const id = b.getAttribute("data-join");
      const p = document.getElementById("pw-" + id);
      join(id, p ? p.value : "");
    };
  });
  const iHave = !!(myRoom || (me && rooms.some((r) => r.members.some((m) => m.id === me.id))));
  ui.createBtn.disabled = iHave;
  ui.createBtn.title = iHave ? "你已经在球场里了，先离开或结束本局" : "";
}

function renderRoom() {
  const r = myRoom;
  if (!r) return;
  setText(ui.roomTitle, "球场 · " + r.name + "（" + r.id + "）");
  const rows = r.members.map((m) => {
    const badge = m.isOwner ? "房主" : "挑战者";
    const state = m.ready ? '<span class="state" style="color:#2f7d3a">已准备</span>'
      : '<span class="state" style="color:#6b5a44">没准备</span>';
    return '<div class="seat on"><div class="mrow"><span class="nm">' + esc(m.nickname) + "</span>" +
      '<span class="rmeta">' + badge + "</span>" + state + "</div></div>";
  });
  if (r.members.length < r.capacity) rows.push('<div class="seat"><span style="color:#6b5a44">空位 · 等对手进来</span></div>');
  ui.seats.innerHTML = rows.join("");

  const mine = me && r.members.find((m) => m.id === me.id);
  const iAmOwner = !!(me && r.owner.id === me.id);
  const playing = r.status === "playing";
  ui.readyBtn.hidden = iAmOwner || playing;
  ui.readyBtn.textContent = mine && mine.ready ? "取消准备" : "准备";
  ui.readyBtn.disabled = !mine || playing;
  ui.startBtn.hidden = playing;
  ui.startBtn.disabled = !r.canStart || !r.guestReady;
  ui.enterBtn.hidden = !(playing && mine);
  ui.endBtn.hidden = !(playing && iAmOwner);

  if (playing) {
    if (iAmOwner) {
      setHint(ui.roomHint, "球队已经开赛 · 点「进入比赛」回到球场；比赛结束后可点「结束本局」，下一局重新准备。");
    } else {
      setHint(ui.roomHint, "房主已开始 · 点「进入比赛」回到球场。");
    }
    return;
  }
  if (iAmOwner) {
    const lockTip = r.locked ? "（好友房，密码只有你知道，口头告诉对手即可）" : "";
    setHint(ui.roomHint, (r.members.length < 2 ? "还差一个人。等对手进场。"
      : (r.guestReady ? "对手已准备，可以开始比赛。" : "等对手点「准备」，开始按钮才会亮。")) + lockTip);
  } else {
    setHint(ui.roomHint, mine && mine.ready ? "已准备，等房主开始。" : "点「准备」，房主就能开始。");
  }
}

function scheduleEnter() {
  if (countdownTimer || !myRoom || !myRoom.code) return;
  let n = 3;
  ui.countdown.hidden = false;
  setText(ui.cdSub, "即将进入球场…");
  const tick = () => {
    setText(ui.cdNum, String(n));
    n -= 1;
    if (n < 0) {
      clearInterval(countdownTimer);
      countdownTimer = null;
      enterGame(myRoom);
    }
  };
  tick();
  countdownTimer = setInterval(tick, 1000);
}

function enterGame(room) {
  if (!room || !room.code || entered) return;
  entered = true;
  const u = new URL("index.html", APP_BASE);
  u.searchParams.set("room", room.code);
  if (WS_PATH) u.searchParams.set("wsPath", WS_PATH);
  else u.searchParams.set("wsPort", wsPort);
  u.searchParams.set("lobby", room.id);
  u.searchParams.set("name", playerName);
  if (EMBED) u.searchParams.set("embed", "1");
  location.href = u.pathname + u.search;
}

async function act(path, body, btn) {
  if (btn) btn.disabled = true;
  try {
    const d = await api(path, body);
    if (d.dissolved) { myRoom = null; ui.roomCol.hidden = true; setHint(ui.listHint, "房主离开了，房间已关闭。", true); }
    else if (d.left) { myRoom = null; ui.roomCol.hidden = true; setHint(ui.listHint, "已离开球场。", false); }
    else if (d.room) {
      myRoom = d.room;
      me = d.me;
      ui.roomCol.hidden = false;
      renderRoom();
      if (myRoom.status !== "playing") { backMode = false; forceEnter = false; }
      if (myRoom.status === "playing" && myRoom.code && !backMode) scheduleEnter();
    }
    poll();
  } catch (e) {
    setHint(ui.roomHint, e.message, true);
    setHint(ui.listHint, e.message, true);
  } finally {
    if (btn) btn.disabled = false;
  }
}
function join(id, pass) { act("/api/join", { id, pass: pass || "" }, null); }

ui.me.onclick = () => {
  if (myRoom) { setHint(ui.roomHint, "离开房间后可以改昵称。"); return; }
  const v = window.prompt("你的球场昵称", playerName);
  if (v && v.trim()) { playerName = v.trim().slice(0, 24); updateMe(); poll(); }
};
ui.createBtn.onclick = () => {
  act("/api/create", { name: ui.nameIn.value.trim(), pass: ui.passIn.value.trim() }, ui.createBtn);
};
ui.readyBtn.onclick = () => {
  if (!myRoom) return;
  const mine = myRoom.members.find((m) => m.id === me.id);
  act(mine && mine.ready ? "/api/unready" : "/api/ready", { id: myRoom.id }, ui.readyBtn);
};
ui.startBtn.onclick = () => { if (myRoom) act("/api/start", { id: myRoom.id }, ui.startBtn); };
ui.leaveBtn.onclick = () => { if (myRoom) act("/api/leave", { id: myRoom.id }, ui.leaveBtn); };
ui.endBtn.onclick = () => { if (myRoom) act("/api/end", { id: myRoom.id }, ui.endBtn); };
ui.closeBtn.onclick = () => closeLobby();
ui.enterBtn.onclick = () => {
  if (myRoom && myRoom.code) {
    backMode = true;
    forceEnter = true;
    enterGame(myRoom);
  }
};

/* ---------------- 输入与主循环 ---------------- */
const moveKeys = new Set(["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"]);
addEventListener("keydown", (e) => {
  if (lobbyOpen) {
    if (e.key === "Escape" && !countdownTimer) { e.preventDefault(); closeLobby(); }
    return;
  }
  if (e.repeat) return;
  const k = (e.key || "").toLowerCase();
  if (k === "f") {
    e.preventDefault();
    if (mode === "outside") enterInside();
    else if (nearTable) openLobby();
    return;
  }
  if (e.key === "Escape" && mode === "inside") { e.preventDefault(); goOutside(); return; }
  if (moveKeys.has(k)) { keys[k] = true; e.preventDefault(); }
});
addEventListener("keyup", (e) => {
  const k = (e.key || "").toLowerCase();
  if (moveKeys.has(k)) keys[k] = false;
});
addEventListener("blur", () => { for (const k of Object.keys(keys)) keys[k] = false; });
ui.prompt.onclick = () => {
  if (mode === "outside") enterInside();
  else if (nearTable) openLobby();
};

async function loadConfig() {
  try {
    const r = await fetch(new URL("api/config", APP_BASE), { cache: "no-store" });
    const d = await r.json();
    if (d && d.wsPort) wsPort = d.wsPort;
  } catch (e) {}
}

function frame(t) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (t - last) / 1000);
  last = t;
  if (transition > 0) transition = Math.max(0, transition - dt * 4.5);
  updatePlayer(dt, t / 1000);
  drawScene(t / 1000);
}

updateMe();
if (EMBED) {
  document.body.classList.add("embed");
  ui.closeBtn.hidden = false;
  if (ui.backHint) ui.backHint.innerHTML = '按 <kbd>Esc</kbd> 关闭大厅';
  mode = "inside";
  lobbyOpen = false;
  openLobby();
  if (backMode) setTimeout(() => { resumeRoom(); }, 100);
  loadConfig().then(() => { if (backMode) resumeRoom(); });
} else {
  updatePrompt();
  if (backMode) {
    mode = "inside";
    player = { x: 438, y: 654, dir: -1, walk: 0, moving: 0 };
    lobbyOpen = false;
    updatePrompt();
    setTimeout(() => { resumeRoom(); }, 120);
  }
  loadConfig().then(() => { if (backMode && !lobbyOpen) resumeRoom(); });
  requestAnimationFrame(frame);
}
