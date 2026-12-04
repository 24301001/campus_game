/* 桌椅 —— 照「桌椅图片」那四张图还原
   ------------------------------------------------------------------
   八角桌：8 块梯形桌面拼成一圈，中间留八边形洞；洞里立一圈冲孔挡板，
           每块桌面下有书斗、两根腿，腿到底往外撇、带黑胶脚。
   椅　子：白色一体壳 + 黑坐垫 + 五爪镀铬底盘带轮，正对桌心。
   全部按材质合批，最后只剩十来个 draw call。 */

import * as THREE from 'three';
import { mergeGeometries } from './vendor/BufferGeometryUtils.js';

const D2R = Math.PI / 180;
const V2 = (x, y) => new THREE.Vector2(x, y);

/* ── 两个程序贴图：冲孔挡板、地面阴影 ───────────────────────────────── */
function perfTexture() {                       // node 里没有 document，返回 null 走纯色
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#8c9195'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#eef1f2';
  for (let i = 0; i < 6; i++)
    for (let j = 0; j < 9; j++)
      g.fillRect(14 + i * 40, 12 + j * 26, 16, 15);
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
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ── 材质 ──────────────────────────────────────────────────────────── */
/* 桌面两种色块：暖黄 5 块、乳白 3 块（分布照俯视图数出来的，不是交替） */
const matTopA   = new THREE.MeshStandardMaterial({ color: 0xe6b545, roughness: 0.66, metalness: 0.02 });
const matTopB   = new THREE.MeshStandardMaterial({ color: 0xf4f4ef, roughness: 0.62, metalness: 0.02 });
const matEdge   = new THREE.MeshStandardMaterial({ color: 0x6a6e73, roughness: 0.52, metalness: 0.38 });
const matSteel  = new THREE.MeshStandardMaterial({ color: 0xb5b9be, roughness: 0.36, metalness: 0.78 });
const matRubber = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.82, metalness: 0.03 });
const matTray   = new THREE.MeshStandardMaterial({ color: 0x83888d, roughness: 0.58, metalness: 0.30 });
const matPerf   = new THREE.MeshStandardMaterial({ map: perfTexture(), color: 0xffffff,
                    roughness: 0.55, metalness: 0.30, side: THREE.DoubleSide });
const matShell  = new THREE.MeshStandardMaterial({ color: 0xf4f5f4, roughness: 0.40,
                    metalness: 0.03, side: THREE.DoubleSide });
const matCush   = new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.66, metalness: 0.02 });
const matChrome = new THREE.MeshStandardMaterial({ color: 0xd8dcdf, roughness: 0.15, metalness: 0.95 });
const matShadow = new THREE.MeshBasicMaterial({ map: blobTexture(), transparent: true,
                    opacity: 0.9, depthWrite: false, color: 0xffffff });

/* ── 小工具 ────────────────────────────────────────────────────────── */
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/* 带圆角的多边形轮廓（pts 是 x-z 平面上的点，r 是倒角半径） */
function poly2D(pts, r = 0.016) {
  const s = new THREE.Shape();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const v0 = V2(a.x - p.x, a.y - p.y).normalize();
    const v1 = V2(b.x - p.x, b.y - p.y).normalize();
    const p0 = V2(p.x + v0.x * r, p.y + v0.y * r);
    const p1 = V2(p.x + v1.x * r, p.y + v1.y * r);
    if (i === 0) s.moveTo(p0.x, p0.y); else s.lineTo(p0.x, p0.y);
    s.quadraticCurveTo(p.x, p.y, p1.x, p1.y);
  }
  s.closePath();
  return s;
}

/* 把 x-z 平面的轮廓竖着挤出成板：形状 y → 世界 z，向下挤出 t */
function slab(shape, t) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false, curveSegments: 2 });
  g.rotateX(Math.PI / 2);
  return g;
}

/* 沿两点曲线拉一根管子（腿） */
function tube(pts, r, seg = 16) {
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  return new THREE.TubeGeometry(c, seg, r, 7, false);
}

/* ── 椅子壳：一张纸沿"座位→靠背"的剖面扫出来，两侧往上兜 ───────────── */
function shellGeo() {
  const prof = [[0.215, 0.442], [0.120, 0.424], [0.000, 0.417], [-0.105, 0.428],
                [-0.175, 0.458], [-0.205, 0.516], [-0.224, 0.610], [-0.233, 0.720],
                [-0.231, 0.815], [-0.220, 0.862]];              // [z, y]
  const wid  = [0.225, 0.236, 0.239, 0.231, 0.212, 0.192, 0.194, 0.203, 0.214, 0.226];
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

/* ── 主入口 ────────────────────────────────────────────────────────── */
/* 返回一个 Group：桌子 + 四把椅子（正对桌心） + 脚下阴影，已按材质合批 */
export function buildFurniture(cx, cz) {
  const bucket = new Map();
  let SP = new THREE.Matrix4();                 // 当前部件 → 世界

  const put = (mat, geo) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(SP);
    let a = bucket.get(mat);
    if (!a) bucket.set(mat, a = []);
    a.push(g);
  };

  /* ══ 八角桌 ═══════════════════════════════════════════════════════ */
  const R_OUT = 0.82, R_IN = 0.32;              // 外接圆 / 中间洞的外接圆
  const TOP_Y = 0.745, TOP_T = 0.022;           // 桌面高度与板厚
  const APO = R_IN * Math.cos(22.5 * D2R);      // 内八边形的边心距

  SP = new THREE.Matrix4().makeTranslation(cx, 0, cz);

  /* 八块桌面的颜色，按俯视图数出来的顺序排：Y Y Y Y W Y W W 绕一圈。
     也就是「四块黄连成一片 + 一块黄夹在两块白中间 + 两块白并排」。 */
  const PANEL = [matTopA, matTopA, matTopB, matTopA, matTopB, matTopB, matTopA, matTopA];

  for (let k = 0; k < 8; k++) {
    const a0 = (k * 45 - 22.5) * D2R, a1 = (k * 45 + 22.5) * D2R;
    const P = (r, a) => V2(r * Math.cos(a), r * Math.sin(a));

    // 1) 桌面：8 块梯形板，黄白交替，两块之间留 0.45° 的缝（底下是深灰包边，缝就成一道线）
    const quad = pts => poly2D(pts, 0.016);
    const g = 0.45 * D2R;
    const top = quad([P(R_IN, a0 + g), P(R_OUT, a0 + g), P(R_OUT, a1 - g), P(R_IN, a1 - g)]);
    put(PANEL[k], slab(top, TOP_T).translate(0, TOP_Y, 0));

    // 2) 桌面下面那圈深灰包边（比桌面大一圈，露出来的就是照片里的黑边）
    const rim = quad([P(R_IN - 0.012, a0), P(R_OUT + 0.012, a0),
                      P(R_OUT + 0.012, a1), P(R_IN - 0.012, a1)]);
    put(matEdge, slab(rim, 0.010).translate(0, TOP_Y - TOP_T, 0));

    // 3) 书斗：开口朝上的浅盒子，藏在桌面下
    const TW = 0.26, TD = 0.30, TH = 0.115, TT = 0.011, TR = 0.55;
    const ty = TOP_Y - TOP_T - 0.045 - TH;
    put(matTray, box(TW, TT, TD, TR, ty + TT / 2, 0).rotateY(k * 45 * D2R));
    put(matTray, box(TT, TH, TD, TR + TW / 2 - TT / 2, ty + TH / 2, 0).rotateY(k * 45 * D2R));
    put(matTray, box(TT, TH, TD, TR - TW / 2 + TT / 2, ty + TH / 2, 0).rotateY(k * 45 * D2R));
    put(matTray, box(TW, TH, TT, TR, ty + TH / 2, TD / 2 - TT / 2).rotateY(k * 45 * D2R));
    put(matTray, box(TW, TH, TT, TR, ty + TH / 2, -(TD / 2 - TT / 2)).rotateY(k * 45 * D2R));

    // 4) 两条腿：外腿到底往外撇，内腿贴着中间那圈挡板
    const rota = k * 45 * D2R;
    put(matSteel, tube([[0.695, TOP_Y - 0.075], [0.712, 0.42], [0.752, 0.055]], 0.021).rotateY(rota));
    put(matRubber, new THREE.CylinderGeometry(0.024, 0.026, 0.022, 10)
      .translate(0.752, 0.024, 0).rotateY(rota));
    put(matSteel, tube([[0.325, TOP_Y - 0.045], [0.320, 0.40], [0.318, 0.032]], 0.019).rotateY(rota));
    put(matRubber, new THREE.CylinderGeometry(0.022, 0.024, 0.020, 10)
      .translate(0.318, 0.022, 0).rotateY(rota));

    // 5) 中间一圈冲孔挡板 + 上下横档
    const rota2 = k * 45 * D2R;
    const CH = 0.40, CY = 0.30 + CH / 2;
    put(matPerf, box(0.010, CH, 0.2296, APO, CY, 0).rotateY(rota2));
    put(matEdge, box(0.026, 0.030, 0.238, APO, 0.712, 0).rotateY(rota2));
    put(matEdge, box(0.020, 0.016, 0.238, APO, 0.296, 0).rotateY(rota2));
  }

  /* ══ 四把椅子（各自独立成组，人转头时要跟着一起转） ═══════════════
     ⚠ 椅子不能并进桌子那批合批里 —— 合完就成了一整块，谁也转不了。
       所以每把椅子单独合批、单独成组，原点落在椅心，rest 角度朝桌心。 */
  const CHAIR_R = 0.72;                                   // 椅心到桌心的距离
  const chairs = [];
  for (const deg of [22.5, 112.5, 202.5, 292.5]) {          // 掼蛋四人：两对家相对
    const th = deg * D2R;
    const px = cx + CHAIR_R * Math.cos(th);
    const pz = cz + CHAIR_R * Math.sin(th);
    const ry = Math.atan2(-Math.cos(th), -Math.sin(th));  // 面朝桌心

    const cb = new Map();
    const putChair = (mat, geo) => {
      const g = geo.index ? geo.toNonIndexed() : geo;
      let a = cb.get(mat);
      if (!a) cb.set(mat, a = []);
      a.push(g);
    };
    buildChair(putChair);                                 // 几何体本来就是椅子局部坐标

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
  }

  /* ══ 脚下的影子 ═══════════════════════════════════════════════════ */
  SP = new THREE.Matrix4();                     // 影子直接写世界坐标，别再乘椅子矩阵
  if (matShadow.map) {
    const mkBlob = (x, z, r) => new THREE.PlaneGeometry(r * 2, r * 2)
      .rotateX(-Math.PI / 2).translate(x, 0.004, z);
    put(matShadow, mkBlob(cx, cz, 1.15));
    for (const deg of [22.5, 112.5, 202.5, 292.5]) {
      const th = deg * D2R;
      put(matShadow, mkBlob(cx + CHAIR_R * Math.cos(th), cz + CHAIR_R * Math.sin(th), 0.36));
    }
  }

  /* ══ 合批 ═════════════════════════════════════════════════════════ */
  const g = new THREE.Group();
  g.name = 'furniture';
  for (const c of chairs) g.add(c);
  g.userData.chairs = chairs;          // 0/1/2/3 对应 SEAT_A 的 0/1/2/3 号位
  for (const [mat, list] of bucket) {
    const merged = mergeGeometries(list, false);
    if (!merged) { console.warn('[furniture] 合批失败：', mat.color && mat.color.getHexString()); continue; }
    merged.computeBoundingSphere();
    const m = new THREE.Mesh(merged, mat);
    m.frustumCulled = false;
    g.add(m);
  }
  return g;
}

/* 单把椅子：原点在地面、正前方是 +z */
function buildChair(put) {
  // 壳
  put(matShell, shellGeo());

  // 坐垫：圆角厚垫
  const rr = new THREE.Shape();
  const w = 0.178, d = 0.158, cr = 0.085;
  rr.moveTo(-w + cr, -d);
  rr.lineTo(w - cr, -d);  rr.quadraticCurveTo(w, -d, w, -d + cr);
  rr.lineTo(w, d - cr);   rr.quadraticCurveTo(w, d, w - cr, d);
  rr.lineTo(-w + cr, d);  rr.quadraticCurveTo(-w, d, -w, d - cr);
  rr.lineTo(-w, -d + cr); rr.quadraticCurveTo(-w, -d, -w + cr, -d);
  const cush = new THREE.ExtrudeGeometry(rr, {
    depth: 0.028, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.010,
    bevelSegments: 2, curveSegments: 4 });
  cush.rotateX(Math.PI / 2).translate(0, 0.462, -0.005);
  put(matCush, cush);

  // 气压杆 + 五爪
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
    // 脚轮
    put(matChrome, new THREE.CylinderGeometry(0.012, 0.012, 0.040, 8).translate(0.278, 0.060, 0).rotateY(a));
    put(matSteel, box(0.030, 0.030, 0.034, 0.278, 0.045, 0).rotateY(a));
    put(matRubber, new THREE.CylinderGeometry(0.025, 0.025, 0.030, 12)
      .rotateX(Math.PI / 2).translate(0.278, 0.026, 0).rotateY(a));
  }

  // 侧面的升降扳手
  put(matRubber, new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.022, 0.352, 0.010),
      new THREE.Vector3(0.105, 0.378, 0.022),
      new THREE.Vector3(0.150, 0.398, 0.028)]), 8, 0.0075, 6, false));
  put(matRubber, box(0.040, 0.016, 0.014, 0.166, 0.400, 0.030));
}
