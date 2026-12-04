/* UNO 教室的桌椅 —— 桌子换成红木圆桌，椅子沿用斗地主教室那一版。
   ------------------------------------------------------------------
   圆桌：红木桌面（程序化年轮贴图）+ 深木包边 + 中间一根柱脚 + 底盘，
         桌心留一块空位放牌堆和弃牌。
   椅子：和 furniture.js 完全同一套几何（白色一体壳 + 黑坐垫 + 五爪底盘），
         只在四个角各摆一把；椅子是独立 Group，人转头时跟着转。
   四把椅子用 45° / 135° / 225° / 315°，和 main.js 的 SEAT_A 一一对应。 */

import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

const D2R = Math.PI / 180;
export const UNO_SEAT_DEG = [45, 135, 225, 315];

/* ── 程序贴图：桌面年轮、地面阴影 ───────────────────────────────────── */
function woodTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(256, 256, 18, 256, 256, 330);
  grd.addColorStop(0, '#9a5439');
  grd.addColorStop(0.45, '#7c3d29');
  grd.addColorStop(1, '#57261a');
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 512);
  /* 年轮：固定种子的抖动，每次刷新同一张图 */
  let s = 20261113;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let i = 0; i < 54; i++) {
    g.strokeStyle = 'rgba(52,20,12,' + (0.05 + rnd() * 0.07).toFixed(3) + ')';
    g.lineWidth = 0.8 + rnd() * 1.8;
    g.beginPath();
    const r = 6 + i * 6.2 + rnd() * 3;
    g.ellipse(256 + (rnd() - 0.5) * 5, 256 + (rnd() - 0.5) * 5, r, r * (0.94 + rnd() * 0.05), 0, 0, Math.PI * 2);
    g.stroke();
  }
  /* 木纹射线 */
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2;
    g.strokeStyle = 'rgba(45,18,10,' + (0.03 + rnd() * 0.05).toFixed(3) + ')';
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(256 + Math.cos(a) * 30, 256 + Math.sin(a) * 30);
    g.lineTo(256 + Math.cos(a) * (250 + rnd() * 8), 256 + Math.sin(a) * (250 + rnd() * 8));
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function blobTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 6, 64, 64, 62);
  gr.addColorStop(0, 'rgba(0,0,0,0.62)');
  gr.addColorStop(0.55, 'rgba(0,0,0,0.30)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ── 材质 ──────────────────────────────────────────────────────────── */
const matWoodTop = new THREE.MeshStandardMaterial({
  map: woodTexture(), color: 0xffffff, roughness: 0.42, metalness: 0.03 });
const matWoodRim = new THREE.MeshStandardMaterial({ color: 0x4a1f15, roughness: 0.40, metalness: 0.08 });
const matWoodDark = new THREE.MeshStandardMaterial({ color: 0x3a1811, roughness: 0.52, metalness: 0.04 });
const matBrass = new THREE.MeshStandardMaterial({ color: 0xb08a3e, roughness: 0.28, metalness: 0.86 });
const matSteel = new THREE.MeshStandardMaterial({ color: 0xb5b9be, roughness: 0.36, metalness: 0.78 });
const matRubber = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.82, metalness: 0.03 });
const matShell = new THREE.MeshStandardMaterial({ color: 0xf4f5f4, roughness: 0.40, metalness: 0.03, side: THREE.DoubleSide });
const matCush = new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.66, metalness: 0.02 });
const matChrome = new THREE.MeshStandardMaterial({ color: 0xd8dcdf, roughness: 0.15, metalness: 0.95 });
const matShadow = new THREE.MeshBasicMaterial({
  map: blobTexture(), transparent: true, opacity: 0.9, depthWrite: false, color: 0xffffff });

const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/* ── 椅子壳（照抄 furniture.js） ─────────────────────────────────────── */
function shellGeo() {
  const prof = [[0.215, 0.442], [0.120, 0.424], [0.000, 0.417], [-0.105, 0.428],
                [-0.175, 0.458], [-0.205, 0.516], [-0.224, 0.610], [-0.233, 0.720],
                [-0.231, 0.815], [-0.220, 0.862]];
  const wid = [0.225, 0.236, 0.239, 0.231, 0.212, 0.192, 0.194, 0.203, 0.214, 0.226];
  const bowl = [0.030, 0.040, 0.046, 0.056, 0.070, 0.082, 0.086, 0.082, 0.070, 0.050];
  const curve = new THREE.CatmullRomCurve3(
    prof.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const NT = 26, NS = 14;
  const pos = [], uv = [], idx = [];
  const p = new THREE.Vector3();
  const n1 = prof.length - 1;
  for (let i = 0; i <= NT; i++) {
    const t = i / NT;
    curve.getPoint(t, p);
    const f = t * n1, i0 = Math.min(n1 - 1, Math.floor(f)), fr = f - i0;
    const W = wid[i0] * (1 - fr) + wid[i0 + 1] * fr;
    const B = bowl[i0] * (1 - fr) + bowl[i0 + 1] * fr;
    for (let j = 0; j <= NS; j++) {
      const s = (j / NS) * 2 - 1, k = s * s;
      pos.push(W * s, p.y + B * k, p.z - B * k * 0.85);
      uv.push(j / NS, i / NT);
    }
  }
  for (let i = 0; i < NT; i++)
    for (let j = 0; j < NS; j++) {
      const a = i * (NS + 1) + j, b = a + NS + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* 单把椅子：原点在地面、正前方是 +z */
function buildChair(put) {
  put(matShell, shellGeo());
  const rr = new THREE.Shape();
  const w = 0.178, d = 0.158, cr = 0.085;
  rr.moveTo(-w + cr, -d);
  rr.lineTo(w - cr, -d); rr.quadraticCurveTo(w, -d, w, -d + cr);
  rr.lineTo(w, d - cr); rr.quadraticCurveTo(w, d, w - cr, d);
  rr.lineTo(-w + cr, d); rr.quadraticCurveTo(-w, d, -w, d - cr);
  rr.lineTo(-w, -d + cr); rr.quadraticCurveTo(-w, -d, -w + cr, -d);
  const cush = new THREE.ExtrudeGeometry(rr, {
    depth: 0.028, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.010,
    bevelSegments: 2, curveSegments: 4 });
  cush.rotateX(Math.PI / 2).translate(0, 0.462, -0.005);
  put(matCush, cush);

  put(matChrome, new THREE.CylinderGeometry(0.026, 0.030, 0.235, 14).translate(0, 0.300, 0));
  put(matChrome, new THREE.CylinderGeometry(0.036, 0.042, 0.170, 14).translate(0, 0.205, 0));
  put(matChrome, new THREE.CylinderGeometry(0.052, 0.060, 0.048, 16).translate(0, 0.118, 0));
  for (let i = 0; i < 5; i++) {
    const a = i * 72 * D2R;
    put(matChrome, new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.020, 0.118, 0),
        new THREE.Vector3(0.150, 0.132, 0),
        new THREE.Vector3(0.262, 0.070, 0)]), 12, 0.016, 8, false).rotateY(a));
    put(matChrome, new THREE.CylinderGeometry(0.012, 0.012, 0.040, 8).translate(0.278, 0.060, 0).rotateY(a));
    put(matSteel, box(0.030, 0.030, 0.034, 0.278, 0.045, 0).rotateY(a));
    put(matRubber, new THREE.CylinderGeometry(0.025, 0.025, 0.030, 12)
      .rotateX(Math.PI / 2).translate(0.278, 0.026, 0).rotateY(a));
  }
  put(matRubber, new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.022, 0.352, 0.010),
      new THREE.Vector3(0.105, 0.378, 0.022),
      new THREE.Vector3(0.150, 0.398, 0.028)]), 8, 0.0075, 6, false));
  put(matRubber, box(0.040, 0.016, 0.014, 0.166, 0.400, 0.030));
}

/* ── 主入口：红木圆桌 + 四把椅子 ─────────────────────────────────────
   返回 Group；userData.chairs[0..3] 是四把椅子，各自能单独转。 */
export function buildUnoFurniture(cx, cz) {
  const g = new THREE.Group();
  g.name = 'uno-furniture';

  const R_TOP = 0.95;
  const TOP_Y = 0.745;
  const TH = 0.048;
  const CHAIR_R = 1.10;
  const D = (r1, r2, h, seg, mat, y, x = 0, z = 0) =>
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), mat).translateX(x).translateY(y).translateZ(z));

  /* 桌面：柱面 + 圆角包边 */
  const top = new THREE.Mesh(new THREE.CylinderGeometry(R_TOP, R_TOP, TH, 56, 1, false), matWoodTop);
  top.position.set(0, TOP_Y, 0);
  g.add(top);
  /* 包边：一圈略大的深木环 */
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R_TOP + 0.008, 0.026, 10, 56), matWoodRim);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(0, TOP_Y, 0);
  g.add(rim);
  /* 桌面下沿：薄板，遮住桌板厚度 */
  D(R_TOP - 0.005, R_TOP - 0.045, 0.036, 56, matWoodDark, TOP_Y - TH / 2 - 0.018);

  /* 柱脚 + 底盘 + 铜环 */
  D(0.085, 0.115, 0.56, 20, matWoodDark, 0.36);
  D(0.30, 0.36, 0.042, 32, matWoodRim, 0.052);
  D(0.155, 0.175, 0.030, 24, matBrass, 0.078);
  D(0.125, 0.135, 0.026, 20, matBrass, 0.648);
  /* 四根斜撑：柱脚到底盘 */
  for (let i = 0; i < 4; i++) {
    const a = i * 90 * D2R + 45 * D2R;
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.085 * Math.cos(a), 0.30, 0.085 * Math.sin(a)),
        new THREE.Vector3(0.20 * Math.cos(a), 0.16, 0.20 * Math.sin(a)),
        new THREE.Vector3(0.29 * Math.cos(a), 0.075, 0.29 * Math.sin(a))]), 10, 0.014, 6, false),
      matWoodDark);
    g.add(mesh);
  }

  /* 四把椅子 */
  const chairs = [];
  for (let k = 0; k < 4; k++) {
    const th = UNO_SEAT_DEG[k] * D2R;
    const px = CHAIR_R * Math.cos(th);
    const pz = CHAIR_R * Math.sin(th);
    const ry = Math.atan2(-Math.cos(th), -Math.sin(th));
    const cb = new Map();
    const putChair = (mat, geo) => {
      const gg = geo.index ? geo.toNonIndexed() : geo;
      let a = cb.get(mat);
      if (!a) cb.set(mat, a = []);
      a.push(gg);
    };
    buildChair(putChair);
    const cg = new THREE.Group();
    cg.position.set(px, 0, pz);
    cg.rotation.y = ry;
    for (const [mat, list] of cb) {
      const merged = mergeGeometries(list, false);
      if (!merged) continue;
      merged.computeBoundingSphere();
      const m = new THREE.Mesh(merged, mat);
      m.frustumCulled = false;
      cg.add(m);
    }
    chairs.push(cg);
    g.add(cg);
  }
  g.userData.chairs = chairs;

  /* 地面阴影 */
  if (matShadow.map) {
    const blob = (x, z, r) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), matShadow);
      p.rotation.x = -Math.PI / 2;
      p.position.set(x, 0.004, z);
      g.add(p);
    };
    blob(0, 0, 1.35);
    for (const deg of UNO_SEAT_DEG) {
      const th = deg * D2R;
      blob(CHAIR_R * Math.cos(th), CHAIR_R * Math.sin(th), 0.36);
    }
  }

  g.position.set(cx, 0, cz);
  return g;
}
