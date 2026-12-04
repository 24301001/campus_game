/* 像素校园 · 宿舍（六人间）
   ------------------------------------------------------------------
   照着「宿舍」文件夹里那六张照片还原：
     左墙两组上下铺，靠门一头是三层栏杆铁架；右墙只有一组上下铺靠窗，
     床脚到门之间是灰色立柜（6 门，靠门那扇开着），柜前塞一大一小两个拉杆箱；
     窗前一张灰色铁课桌（长边顺 z），两侧各一把无靠背凳；
     三组上铺挂蓝色床帘，右墙下铺多一层白帘；
     蓝窗帘 + 窗上空调；白门 + 配电箱 + 明装线管；一根吸顶灯管。
   做法沿用「教室斗地主」那套：
     程序化贴图（不下载素材）+ 全部静态几何按材质合批
     + 假接触阴影（blob，不做实时阴影）+ 不同材质十余个 draw call。
   性能：静止时完全不重绘；没有镜子、没有逐帧动画、没有阴影贴图。
   ------------------------------------------------------------------ */
import * as THREE from '/dorm3d/vendor/three.module.js';
import { mergeGeometries } from '/dorm3d/vendor/BufferGeometryUtils.js?v=senior1';

/* 这一份是「学长宿舍」：复用同一套六人间，换掉序章道具，加学长和竞赛物品。 */
const SENIOR_ROOM = true;

/* ============================== 尺寸 ============================== */
const W = 3.6;              // 房间内宽（x）
const D = 6.4;              // 房间内长（z）
const H = 2.85;             // 层高
const X0 = -W / 2, X1 = W / 2;
const Z0 = -D / 2, Z1 = D / 2;   // 窗在 Z0 一侧，门在 Z1 一侧

const QS = new URLSearchParams(location.search);
const showStats = QS.has('stats');

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x14171a);

const camera = new THREE.PerspectiveCamera(68, innerWidth / innerHeight, 0.05, 60);
camera.rotation.order = 'YXZ';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
document.body.appendChild(renderer.domElement);

/* ============================== 程序化贴图 ============================== */
function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return t;
}

/* 木地板：8 条板、错缝、木纹 */
function makeFloorTex() {
  return canvasTex(512, (g, S) => {
    const planks = 8, pw = S / planks;
    const tones = ['#bd8e5c', '#b78a58', '#c39563', '#ba8c5a', '#c69a68', '#b88957', '#c09261', '#bc8f5d'];
    for (let i = 0; i < planks; i++) {
      g.fillStyle = tones[i % tones.length];
      g.fillRect(i * pw, 0, pw, S);
      // 板缝
      g.fillStyle = 'rgba(120,86,50,.55)';
      g.fillRect(i * pw, 0, 1.6, S);
      // 随机横向接缝
      const cuts = 2 + (i % 2);
      for (let k = 0; k < cuts; k++) {
        const y = ((i * 137 + k * 211 + 40) % S);
        g.fillStyle = 'rgba(110,78,44,.5)';
        g.fillRect(i * pw, y, pw, 1.5);
      }
      // 木纹
      for (let k = 0; k < 26; k++) {
        const x = i * pw + 4 + Math.random() * (pw - 8);
        g.strokeStyle = `rgba(${110 + Math.random() * 30},${80 + Math.random() * 22},${48 + Math.random() * 18},${0.06 + Math.random() * 0.09})`;
        g.lineWidth = 0.8 + Math.random() * 1.2;
        g.beginPath();
        g.moveTo(x, 0);
        for (let y = 0; y <= S; y += 32) g.lineTo(x + Math.sin(y * 0.02 + k) * 2.2, y);
        g.stroke();
      }
    }
    // 整体明暗
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, 'rgba(255,255,255,.05)');
    gr.addColorStop(0.5, 'rgba(0,0,0,0)');
    gr.addColorStop(1, 'rgba(80,50,20,.08)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
  });
}

/* 墙面：极淡的乳胶漆颗粒 */
function makeWallTex() {
  return canvasTex(256, (g, S) => {
    g.fillStyle = '#f2f1ee'; g.fillRect(0, 0, S, S);
    const img = g.getImageData(0, 0, S, S);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 5;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
  });
}

/* 床垫：浅灰绗缝 */
function makeQuiltTex() {
  return canvasTex(256, (g, S) => {
    g.fillStyle = '#d2d1cb'; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(158,156,148,.30)'; g.lineWidth = 1;
    for (let i = -S; i < S * 2; i += 42) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + S, S); g.stroke();
      g.beginPath(); g.moveTo(i + S, 0); g.lineTo(i, S); g.stroke();
    }
    // 细噪点当织物
    const img = g.getImageData(0, 0, S, S);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 7;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
  });
}

/* 接触阴影（家具底下的黑晕，假阴影） */
function makeBlobTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  gr.addColorStop(0, 'rgba(0,0,0,.70)');
  gr.addColorStop(0.5, 'rgba(0,0,0,.32)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const floorTex = makeFloorTex();
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping;
floorTex.repeat.set(2.4, 3);

const wallTex = makeWallTex();
wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;
wallTex.repeat.set(2, 2);

const quiltTex = makeQuiltTex();
const blobTex = makeBlobTex();

/* ============================== 材质 ============================== */
const MAT = {
  wall:     new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.96, metalness: 0.0 }),
  ceil:     new THREE.MeshStandardMaterial({ color: 0xf3f3f0, roughness: 1.0 }),
  floor:    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.62, metalness: 0.02 }),
  skirt:    new THREE.MeshStandardMaterial({ color: 0xe3e0da, roughness: 0.85 }),
  frame:    new THREE.MeshStandardMaterial({ color: 0xf1f0ec, roughness: 0.5 }),
  glass:    new THREE.MeshStandardMaterial({ color: 0xa9c0d4, roughness: 0.18, metalness: 0.30,
              transparent: true, opacity: 0.82 }),
  curtain:  new THREE.MeshStandardMaterial({ color: 0x3f72b8, roughness: 0.9, side: THREE.DoubleSide }),
  metal:    new THREE.MeshStandardMaterial({ color: 0xc7cac9, roughness: 0.5, metalness: 0.38 }),
  iron:     new THREE.MeshStandardMaterial({ color: 0x565a5e, roughness: 0.42, metalness: 0.68 }),
  mattress: new THREE.MeshStandardMaterial({ map: quiltTex, color: 0xd6d4ce, roughness: 0.95 }),
  locker:   new THREE.MeshStandardMaterial({ color: 0xbfc3c6, roughness: 0.6, metalness: 0.16 }),
  lockerIn: new THREE.MeshStandardMaterial({ color: 0xaaafb2, roughness: 0.75, metalness: 0.06 }),
  white:    new THREE.MeshStandardMaterial({ color: 0xeeede9, roughness: 0.58 }),
  door:     new THREE.MeshStandardMaterial({ color: 0xf2f1ee, roughness: 0.4, metalness: 0.02 }),
  dark:     new THREE.MeshStandardMaterial({ color: 0x2c2f31, roughness: 0.6, metalness: 0.1 }),
  chrome:   new THREE.MeshStandardMaterial({ color: 0xd4d8db, roughness: 0.2, metalness: 0.92 }),
  emit:     new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff,
              emissiveIntensity: 2.4, roughness: 0.4 }),
  cardboard:new THREE.MeshStandardMaterial({ color: 0xb98a56, roughness: 0.95 }),
  blue:     new THREE.MeshStandardMaterial({ color: 0x2f6fbd, roughness: 0.5 }),
  paper:    new THREE.MeshStandardMaterial({ color: 0xe9e2c6, roughness: 0.9 }),
  caseA:    new THREE.MeshStandardMaterial({ color: 0x4b525a, roughness: 0.38, metalness: 0.08 }),
  caseB:    new THREE.MeshStandardMaterial({ color: 0x4c6680, roughness: 0.42, metalness: 0.08 }),
  bedclothA:new THREE.MeshStandardMaterial({ color: 0xa89e8c, roughness: 1.0, metalness: 0, side: THREE.DoubleSide }),
  bedclothB:new THREE.MeshStandardMaterial({ color: 0x607e99, roughness: 1.0, metalness: 0, side: THREE.DoubleSide }),
  bedclothC:new THREE.MeshStandardMaterial({ color: 0x334f78, roughness: 1.0, metalness: 0, side: THREE.DoubleSide }),
  bedclothW:new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 1.0, metalness: 0, side: THREE.DoubleSide }),
  deskTop:  new THREE.MeshStandardMaterial({ color: 0x8d9193, roughness: 0.58, metalness: 0.12 }),
  deskFrame:new THREE.MeshStandardMaterial({ color: 0x6f7376, roughness: 0.45, metalness: 0.5 }),
  stoolSeat:new THREE.MeshStandardMaterial({ color: 0xb0a596, roughness: 0.72 }),
  laptop:   new THREE.MeshStandardMaterial({ color: 0xc3c7ca, roughness: 0.35, metalness: 0.55 }),
  lapdark:  new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.6, metalness: 0.15 }),
  screen:   new THREE.MeshStandardMaterial({ color: 0x0d1722, roughness: 0.2, metalness: 0.2,
              emissive: 0x1b3a5c, emissiveIntensity: 0.55 }),
  mouse:    new THREE.MeshStandardMaterial({ color: 0xe7e8e7, roughness: 0.5, metalness: 0.05 }),
  tagRed:   new THREE.MeshStandardMaterial({ color: 0xb8433b, roughness: 0.55 }),
  tagBlue:  new THREE.MeshStandardMaterial({ color: 0x3f6fbb, roughness: 0.55 }),
  tagYellow:new THREE.MeshStandardMaterial({ color: 0xc9a23c, roughness: 0.55 }),
  bag:      new THREE.MeshStandardMaterial({ color: 0x3d4a44, roughness: 0.88 }),
  seam:     new THREE.MeshStandardMaterial({ color: 0x9c9d99, roughness: 0.8 }),
  shadow:   new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.5,
              depthWrite: false }),

  /* 学长宿舍专用 */
  skin:     new THREE.MeshStandardMaterial({ color: 0xe7b995, roughness: 0.86 }),
  skinD:    new THREE.MeshStandardMaterial({ color: 0xbd8a67, roughness: 0.9 }),
  hair:     new THREE.MeshStandardMaterial({ color: 0x1c1a1f, roughness: 0.82 }),
  hoodie:   new THREE.MeshStandardMaterial({ color: 0x2f4f6f, roughness: 0.92 }),
  hoodieD:  new THREE.MeshStandardMaterial({ color: 0x1c3348, roughness: 0.95 }),
  hoodieL:  new THREE.MeshStandardMaterial({ color: 0x456c91, roughness: 0.9 }),
  pant:     new THREE.MeshStandardMaterial({ color: 0x252b35, roughness: 0.94 }),
  shoe:     new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.7 }),
  glasses:  new THREE.MeshStandardMaterial({ color: 0x0f1114, roughness: 0.42, metalness: 0.3 }),
  pack:     new THREE.MeshStandardMaterial({ color: 0x3a4a5c, roughness: 0.88 }),
  packD:    new THREE.MeshStandardMaterial({ color: 0x26323f, roughness: 0.9 }),
  badge:    new THREE.MeshStandardMaterial({ color: 0xf2f4f7, roughness: 0.7 }),
  mug:      new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.55 }),
  markerB:  new THREE.MeshStandardMaterial({ color: 0x3f6fbb, roughness: 0.55 }),
  markerR:  new THREE.MeshStandardMaterial({ color: 0xb8433b, roughness: 0.55 }),
  can:      new THREE.MeshStandardMaterial({ color: 0xc9d3d8, roughness: 0.25, metalness: 0.72 }),
  canRed:   new THREE.MeshStandardMaterial({ color: 0xa53a32, roughness: 0.4 }),
  board:    new THREE.MeshStandardMaterial({ color: 0xb9bdc2, roughness: 0.55, metalness: 0.25 }),
};

/* ============================== 合批工具 ============================== */
const bag = {};
function put(key, geo) { (bag[key] || (bag[key] = [])).push(geo); }

function box(w, h, d, x = 0, y = 0, z = 0, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

/* 圆柱：axis = 'x' | 'y' | 'z' */
function cyl(r, len, x, y, z, axis = 'y', seg = 10) {
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return g;
}

/* ============================== 房间壳体 ============================== */
function buildShell() {
  // 地板 / 天花板
  const f = new THREE.PlaneGeometry(W, D); f.rotateX(-Math.PI / 2); put('floor', f);
  const c = new THREE.PlaneGeometry(W, D); c.rotateX(Math.PI / 2); c.translate(0, H, 0); put('ceil', c);

  // 左右两面长墙
  put('wall', box(0.1, H, D, X0 - 0.05, H / 2, 0));
  put('wall', box(0.1, H, D, X1 + 0.05, H / 2, 0));

  // 窗墙（Z0）：留出 2.2 × 1.55 的窗洞
  const winW = 2.2, sill = 0.9, winTop = 2.45;
  const pier = (W - winW) / 2;
  put('wall', box(W, sill, 0.1, 0, sill / 2, Z0 - 0.05));
  put('wall', box(W, H - winTop, 0.1, 0, (H + winTop) / 2, Z0 - 0.05));
  put('wall', box(pier, winTop - sill, 0.1, X0 + pier / 2, (sill + winTop) / 2, Z0 - 0.05));
  put('wall', box(pier, winTop - sill, 0.1, X1 - pier / 2, (sill + winTop) / 2, Z0 - 0.05));

  // 门墙（Z1）：门洞 0.86 × 2.05，靠右
  const doorW = 0.86, doorH = 2.05, doorX = 0.30;
  const dl = doorX - doorW / 2, dr = doorX + doorW / 2;
  put('wall', box(dl - X0, H, 0.1, (X0 + dl) / 2, H / 2, Z1 + 0.05));
  put('wall', box(X1 - dr, H, 0.1, (dr + X1) / 2, H / 2, Z1 + 0.05));
  put('wall', box(doorW, H - doorH, 0.1, doorX, (H + doorH) / 2, Z1 + 0.05));

  // 踢脚线（门洞处断开）
  const sk = 0.085, sd = 0.018, sy = sk / 2;
  put('skirt', box(0.02, sk, D, X0 + sd / 2, sy, 0));
  put('skirt', box(0.02, sk, D, X1 - sd / 2, sy, 0));
  put('skirt', box(W, sk, 0.02, 0, sy, Z0 + sd / 2));
  put('skirt', box(dl - X0, sk, 0.02, (X0 + dl) / 2, sy, Z1 - sd / 2));
  put('skirt', box(X1 - dr, sk, 0.02, (dr + X1) / 2, sy, Z1 - sd / 2));

  // 窗框 + 玻璃 + 窗台
  const wz = Z0 + 0.02;
  put('glass', new THREE.PlaneGeometry(winW - 0.04, winTop - sill - 0.04)
      .translate(0, (sill + winTop) / 2, Z0 + 0.01));
  put('frame', box(0.06, winTop - sill, 0.12, -winW / 2, (sill + winTop) / 2, wz));
  put('frame', box(0.06, winTop - sill, 0.12, winW / 2, (sill + winTop) / 2, wz));
  put('frame', box(winW + 0.06, 0.06, 0.12, 0, sill, wz));
  put('frame', box(winW + 0.06, 0.06, 0.12, 0, winTop, wz));
  put('frame', box(0.045, winTop - sill, 0.08, 0, (sill + winTop) / 2, wz)); // 中梃
  put('frame', box(winW + 0.12, 0.035, 0.10, 0, sill - 0.02, Z0 + 0.05));    // 内窗台（不穿过窗帘）

  // 窗帘杆 + 挂环
  if (!new URLSearchParams(location.search).has('norod')) {
    put('chrome', cyl(0.013, 2.10, 0, 2.55, Z0 + 0.16, 'x', 12));
    for (let i = 0; i < 13; i++) {
      const x = -0.94 + i * (1.88 / 12);
      const ring = new THREE.TorusGeometry(0.022, 0.004, 5, 10);
      ring.rotateY(Math.PI / 2);
      ring.translate(x, 2.545, Z0 + 0.16);
      put('chrome', ring);
    }
  }

  // 一整片蓝窗帘：宽 1.9 m（原来的 70%）、高 2.0 m（原来的 80%），
  // 上端挂在杆上，所以底边离地约 0.54 m
  {
    const w = 1.90, h = 2.0;
    const g = new THREE.PlaneGeometry(w, h, 72, 6);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i);
      const t = (x + w / 2) / w;
      const amp = 0.75 + 0.35 * (0.5 - y / h);
      const z = (Math.sin(t * Math.PI * 2 * 13 + 0.4) * 0.030
               + Math.sin(t * Math.PI * 2 * 5 + 1.7) * 0.016) * amp;
      p.setZ(i, z);
    }
    g.computeVertexNormals();
    g.translate(0, 2.54 - h / 2, Z0 + 0.15);
    put('curtain', g);
  }

  // 空调（窗上方）
  const acY = 2.66, acZ = Z0 + 0.20;
  put('white', box(0.90, 0.27, 0.20, 0, acY, acZ));
  put('white', box(0.86, 0.22, 0.04, 0, acY - 0.01, acZ + 0.115));   // 前面板
  put('dark', box(0.76, 0.020, 0.012, 0, acY - 0.105, acZ + 0.137)); // 出风口
  put('blue', box(0.055, 0.038, 0.004, -0.30, acY + 0.03, acZ + 0.138)); // 能效标
  put('frame', cyl(0.018, 0.30, 0.50, acY + 0.03, acZ, 'x'));        // 冷媒管
  put('frame', cyl(0.018, 0.22, 0.635, acY + 0.14, acZ, 'y'));

  // 吸顶灯：灯座 + 灯管 + 两个圆帽
  put('frame', box(1.34, 0.05, 0.15, 0, H - 0.025, 0.15));
  put('emit', box(1.26, 0.026, 0.055, 0, H - 0.058, 0.15));
  put('chrome', cyl(0.038, 0.02, -0.42, H - 0.046, 0.15, 'y'));
  put('chrome', cyl(0.038, 0.02, 0.42, H - 0.046, 0.15, 'y'));

  // 门（门框 + 门扇 + 把手 + 合页 + 猫眼）
  const dz = Z1 + 0.02;
  put('frame', box(0.055, doorH + 0.05, 0.14, dl - 0.012, (doorH + 0.05) / 2, dz));
  put('frame', box(0.055, doorH + 0.05, 0.14, dr + 0.012, (doorH + 0.05) / 2, dz));
  put('frame', box(doorW + 0.11, 0.06, 0.14, doorX, doorH + 0.03, dz));
  put('door', box(doorW - 0.02, doorH - 0.02, 0.045, doorX, doorH / 2, Z1 - 0.01));
  // 门缝：让白门和白框分得开
  put('seam', box(0.006, doorH - 0.02, 0.004, dl + 0.001, doorH / 2, Z1 - 0.030));
  put('seam', box(0.006, doorH - 0.02, 0.004, dr - 0.001, doorH / 2, Z1 - 0.030));
  put('seam', box(doorW, 0.006, 0.004, doorX, doorH - 0.008, Z1 - 0.030));
  put('seam', box(doorW - 0.06, 0.003, 0.002, doorX, 1.02, Z1 - 0.035));  // 装饰横线
  put('seam', box(doorW - 0.06, 0.003, 0.002, doorX, 1.56, Z1 - 0.035));
  put('chrome', cyl(0.030, 0.018, doorX + 0.30, 1.03, Z1 - 0.040, 'z'));    // 执手底座
  put('chrome', box(0.115, 0.018, 0.020, doorX + 0.25, 1.03, Z1 - 0.047));  // 执手
  put('dark', cyl(0.014, 0.012, doorX + 0.30, 0.92, Z1 - 0.040, 'z'));      // 锁芯
  put('chrome', cyl(0.012, 0.010, doorX, 1.55, Z1 - 0.040, 'z'));           // 猫眼
  put('chrome', box(0.018, 0.10, 0.012, dl + 0.01, 1.55, Z1 - 0.012));
  put('chrome', box(0.018, 0.10, 0.012, dl + 0.01, 0.62, Z1 - 0.012));

  // 配电箱 + 明装线管 + 开关插座
  put('locker', box(0.30, 0.22, 0.065, 1.45, 2.17, Z1 - 0.045));
  put('lockerIn', box(0.27, 0.19, 0.008, 1.45, 2.17, Z1 - 0.082));
  put('dark', box(0.022, 0.05, 0.004, 1.57, 2.17, Z1 - 0.088));   // 小锁扣
  put('paper', box(0.09, 0.035, 0.003, 1.45, 2.10, Z1 - 0.088));
  put('frame', cyl(0.013, 0.55, 1.45, 2.56, Z1 - 0.055, 'y'));
  put('frame', cyl(0.013, 0.90, 0.92, 2.80, Z1 - 0.055, 'x'));
  put('frame', cyl(0.013, 0.85, -0.45, 2.42, Z1 - 0.055, 'y'));
  put('frame', box(0.06, 0.06, 0.05, -0.45, 2.02, Z1 - 0.05));
  put('white', box(0.085, 0.085, 0.012, -0.45, 1.32, Z1 - 0.035));
  put('dark', box(0.016, 0.030, 0.010, -0.45, 1.32, Z1 - 0.044));
  put('white', box(0.085, 0.085, 0.012, -0.45, 0.30, Z1 - 0.035));
  put('dark', box(0.012, 0.012, 0.002, -0.465, 0.30, Z1 - 0.043));
  put('dark', box(0.012, 0.012, 0.002, -0.427, 0.30, Z1 - 0.043));

  // 天花板四周压条
  put('frame', box(W, 0.032, 0.032, 0, H - 0.016, Z0 + 0.02));
  put('frame', box(W, 0.032, 0.032, 0, H - 0.016, Z1 - 0.02));
  put('frame', box(0.032, 0.032, D, X0 + 0.02, H - 0.016, 0));
  put('frame', box(0.032, 0.032, D, X1 - 0.02, H - 0.016, 0));
}

/* ============================== 上下铺 ============================== */
/* inner = +1 表示护栏在 +x 面（床贴左墙时朝房间的一侧），-1 反之 */
function buildBunk(cx, cz, inner = 1) {
  const hx = 0.46, hz = 0.96;
  const x0 = cx - hx, x1 = cx + hx, z0 = cz - hz, z1 = cz + hz;

  // 四根立柱（一直通到帘架顶）
  for (const x of [x0 + 0.025, x1 - 0.025])
    for (const z of [z0 + 0.025, z1 - 0.025])
      put('metal', box(0.05, 2.64, 0.05, x, 1.32, z));

  // 上下两层床框
  for (const y of [0.30, 1.56]) {
    put('metal', box(0.05, 0.055, hz * 2, x0 + 0.025, y, cz));
    put('metal', box(0.05, 0.055, hz * 2, x1 - 0.025, y, cz));
    put('metal', box(hx * 2, 0.055, 0.05, cx, y, z0 + 0.025));
    put('metal', box(hx * 2, 0.055, 0.05, cx, y, z1 - 0.025));
    for (const dz of [-0.52, 0, 0.52])
      put('metal', box(hx * 2 - 0.10, 0.028, 0.04, cx, y + 0.03, cz + dz));
  }

  // 两层床垫
  put('mattress', box(hx * 2 - 0.09, 0.13, hz * 2 - 0.08, cx, 0.395, cz));
  put('mattress', box(hx * 2 - 0.09, 0.13, hz * 2 - 0.08, cx, 1.635, cz));

  // 上铺护栏：朝房间的长边 + 两端
  const gx = cx + inner * (hx - 0.028);
  put('metal', cyl(0.019, hz * 2 - 0.06, gx, 1.96, cz, 'z'));
  for (const dz of [-hz + 0.12, 0, hz - 0.12])
    put('metal', box(0.032, 0.30, 0.032, gx, 1.81, cz + dz));
  for (const z of [z0 + 0.02, z1 - 0.02])
    put('metal', box(hx * 2 - 0.06, 0.030, 0.030, cx, 1.96, z));

  // 床头加高扶手（z0 端）
  for (const x of [x0 + 0.03, x1 - 0.03])
    put('metal', cyl(0.018, 0.49, x, 1.945, z0 + 0.02, 'y'));
  put('metal', cyl(0.018, hx * 2 - 0.06, cx, 2.19, z0 + 0.02, 'x'));

  // 爬梯（z1 端）
  for (const x of [cx - 0.18, cx + 0.18])
    put('metal', cyl(0.017, 1.75, x, 0.875, z1 + 0.03, 'y'));
  for (const y of [0.42, 0.78, 1.14, 1.50])
    put('metal', box(0.36, 0.028, 0.10, cx, y, z1 + 0.03));

  // 上铺横梁上的蓝色标签
  put('blue', box(0.008, 0.030, 0.10, gx + inner * 0.026, 1.57, cz + 0.36));
}

/* ============================== 床帘 ============================== */
/* 一块带竖褶的布：先在 XY 平面做褶皱，再转到要挂的那一面 */
function cloth(w, h, x, y, z, ry, folds = 13, amp = 0.025) {
  const g = new THREE.PlaneGeometry(w, h, Math.max(10, Math.round(w * 36)), 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const lx = p.getX(i);
    const t = (lx + w / 2) / w;
    p.setZ(i, Math.sin(t * Math.PI * 2 * folds + 0.6) * amp);
  }
  g.computeVertexNormals();
  g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

/* 床帘＝以床面为底的「布盒子」：四面 + 顶。上下铺共用一个函数，保证帘高一致 */
function bedBox(cx, cz, inner, matKey, top, bottom, railY = 0) {
  const hx = 0.46, hz = 0.96;

  // 上铺的帘架横杆（立柱已经在床架上通到顶了）
  if (railY) {
    for (const x of [cx - hx + 0.03, cx + hx - 0.03])
      put('metal', cyl(0.010, hz * 2 - 0.06, x, railY, cz, 'z', 8));
    for (const z of [cz - hz + 0.03, cz + hz - 0.03])
      put('metal', cyl(0.010, hx * 2 - 0.06, cx, railY, z, 'x', 8));
  }

  const h = top - bottom, cy = (top + bottom) / 2;
  const ix = cx + inner * (hx + 0.09);     // 靠房间一侧，在床架外
  const ox = cx - inner * (hx + 0.015);    // 靠墙一侧，也在床架外（离墙 1.5 cm，褶皱压小）
  const headZ = cz - hz + 0.09;            // 床头：立在立柱内侧
  const footZ = cz + hz + 0.02;            // 脚端：包到立柱外面，把柱子收进盒子里
  const sideL = footZ - headZ;
  const sideCz = (headZ + footZ) / 2;
  const bx = (ix + ox) / 2;                // 盒子中心
  const bw = ix - ox;                      // 盒子宽

  // 四面
  put(matKey, cloth(sideL, h, ix, cy, sideCz, inner * Math.PI / 2));
  put(matKey, cloth(sideL, h, ox, cy, sideCz, -inner * Math.PI / 2, 15, 0.008));
  put(matKey, cloth(bw, h, bx, cy, headZ, 0));
  put(matKey, cloth(bw / 2 + 0.005, h, bx - bw / 4, cy, footZ, Math.PI));
  put(matKey, cloth(bw / 2 + 0.005, h, bx + bw / 4, cy, footZ, Math.PI));

  // 顶（中间微微下垂）
  const rw = bw, rd = sideL;
  const g = new THREE.PlaneGeometry(rw, rd, 12, 12);
  g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, -0.035 * Math.sin(Math.PI * (x / rw + 0.5)) * Math.sin(Math.PI * (z / rd + 0.5)));
  }
  g.computeVertexNormals();
  g.translate(bx, top, sideCz);
  put(matKey, g);
}

/* ============================== 灰色立柜（右墙一整排，8 门） ============================== */
function buildLocker(zA, zB, n = 8) {
  const xb = 1.79;              // 背板（贴右墙）
  const xf = 1.24;              // 门面（朝房间）
  const cz = (zA + zB) / 2;
  const L = zB - zA;

  // 柜体
  put('locker', box(0.02, 2.00, L, xb, 1.00, cz));                         // 背
  put('locker', box(0.55, 2.00, 0.02, (xb + xf) / 2, 1.00, zA));           // 侧
  put('locker', box(0.55, 2.00, 0.02, (xb + xf) / 2, 1.00, zB));           // 侧
  put('locker', box(0.55, 0.02, L, (xb + xf) / 2, 1.99, cz));              // 顶
  put('locker', box(0.55, 0.02, L, (xb + xf) / 2, 0.02, cz));              // 底
  put('dark', box(0.53, 0.055, L - 0.04, (xb + xf) / 2, 0.028, cz));       // 底座阴影带

  // 一排 8 扇门；最靠窗的一扇开着
  const gap = 0.015;
  const dw = (L - 0.04 - gap * (n - 1)) / n;
  const z0 = zA + 0.02;

  // 开着的最后一格（靠门那一端）：竖隔板 + 三层隔板
  const openEnd = zB - 0.02, openStart = openEnd - dw;
  put('lockerIn', box(0.51, 1.96, 0.02, (xb + xf) / 2, 0.99, openStart - gap / 2));
  for (const y of [0.62, 1.20, 1.68])
    put('lockerIn', box(0.49, 0.02, dw - 0.02, (xb + xf) / 2, y, (openStart + openEnd) / 2));

  // 中间分柜的竖缝
  put('seam', box(0.006, 1.96, 0.012, xf - 0.004, 1.00, cz));

  // 其余门：1/2/3 号柜的三扇门单独建模（能开），这里只留柜内隔板和灯条
  for (let i = 0; i < n - 1; i++) {
    const zc = z0 + i * (dw + gap) + dw / 2;
    if (i >= 1 && i <= 3) {
      put('lockerIn', box(0.46, 0.02, dw - 0.03, 1.52, 1.00, zc)); // 隔板
      put('emit', box(0.30, 0.008, 0.02, 1.52, 1.88, zc));        // 柜内灯条
      continue;
    }
    put('locker', box(0.018, 1.90, dw, xf - 0.002, 1.00, zc));
    put('chrome', cyl(0.008, 0.10, xf - 0.014, 1.02, zc + dw / 2 - 0.07, 'y', 8));
    put('dark', cyl(0.009, 0.006, xf - 0.016, 0.93, zc + dw / 2 - 0.07, 'x', 8));
  }
  put('paper', box(0.002, 0.045, 0.07, xf - 0.012, 1.38, z0 + 4 * (dw + gap) + dw / 2));

  // 1/2/3 号柜之间的竖隔板：开一扇门只看到自己柜里的东西
  for (const i of [1, 2, 3])
    put('lockerIn', box(0.52, 1.96, 0.02, 1.51, 0.99, z0 + i * (dw + gap) - gap / 2));
  put('lockerIn', box(0.52, 1.96, 0.02, 1.51, 0.99, z0 + 3 * (dw + gap) + dw + gap / 2));

  // 开着的那扇门（铰链在靠门端，往房间里摆）
  const open = new THREE.BoxGeometry(0.018, 1.90, dw - 0.02);
  open.translate(0, 0, -(dw - 0.02) / 2);
  open.rotateY(0.62);
  open.translate(xf - 0.002, 1.00, openEnd - 0.01);
  put('locker', open);
  const hx = xf - 0.002 - Math.sin(0.62) * (dw - 0.12);
  const hz = openEnd - 0.01 - Math.cos(0.62) * (dw - 0.12);
  put('chrome', cyl(0.008, 0.10, hx - 0.012, 1.02, hz, 'y', 8));
}

/* ============================== 铁架（三层栏杆平台，左墙靠门） ============================== */
function buildRack(zA, zB) {
  const xb = -1.79, xf = -1.16;   // 深度 0.63 m（原来 0.52，太窄了）
  const cz = (zA + zB) / 2, L = zB - zA;
  const Ht = 1.72;

  // 四根立柱
  for (const x of [xb + 0.025, xf - 0.025])
    for (const z of [zA + 0.025, zB - 0.025])
      put('iron', box(0.035, Ht, 0.035, x, Ht / 2, z));

  // 三层平台：边框 + 一排带缝的横杆
  for (const y of [0.40, 0.95, 1.50]) {
    put('iron', cyl(0.011, L, xb + 0.03, y, cz, 'z', 8));
    put('iron', cyl(0.011, L, xf - 0.03, y, cz, 'z', 8));
    put('iron', cyl(0.011, xf - xb - 0.06, (xb + xf) / 2, y, zA + 0.03, 'x', 8));
    put('iron', cyl(0.011, xf - xb - 0.06, (xb + xf) / 2, y, zB - 0.03, 'x', 8));
    for (let z = zA + 0.12; z < zB - 0.05; z += 0.11)
      put('iron', cyl(0.0065, xf - xb - 0.08, (xb + xf) / 2, y + 0.012, z, 'x', 6));
  }

  // 顶上再拉一圈栏杆，看着更像「很高的床头架」
  put('iron', cyl(0.010, L, xb + 0.03, Ht - 0.02, cz, 'z', 8));
  put('iron', cyl(0.010, L, xf - 0.03, Ht - 0.02, cz, 'z', 8));
  put('iron', cyl(0.010, xf - xb - 0.06, (xb + xf) / 2, Ht - 0.02, zA + 0.03, 'x', 8));
  put('iron', cyl(0.010, xf - xb - 0.06, (xb + xf) / 2, Ht - 0.02, zB - 0.03, 'x', 8));
}

/* ============================== 拉杆行李箱（床和立柜之间的空当） ============================== */
function buildCase(cx, cz, w, h, d, matKey) {
  const y0 = 0.078;                     // 轮子把箱体垫起来
  const cy = y0 + h / 2;
  const top = y0 + h;

  put(matKey, box(d, h, w, cx, cy, cz));                          // 箱体
  // 正面的两道竖筋 + 一圈接缝
  for (const k of [-0.24, 0.24])
    put(matKey, box(0.006, h - 0.10, 0.020, cx - d / 2 - 0.002, cy, cz + k * w));
  put('dark', box(0.004, 0.008, w - 0.02, cx - d / 2 - 0.002, cy + h * 0.16, cz));
  put('paper', box(0.002, 0.040, 0.062, cx - d / 2 - 0.008, cy + h * 0.29, cz)); // 行李贴纸（避开竖筋）
  // 四个轮子
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      put('dark', cyl(0.032, 0.022, cx + sx * (d / 2 - 0.05), 0.034, cz + sz * (w / 2 - 0.06), 'z', 8));
  // 拉杆：两根管 + 握把
  const hx = cx + d / 2 - 0.055;
  for (const sz of [-1, 1])
    put('chrome', cyl(0.010, 0.30, hx, top + 0.15, cz + sz * w * 0.28, 'y', 8));
  put('dark', box(0.038, 0.032, w * 0.64, hx, top + 0.30, cz));
  // 顶上布提手
  put('dark', box(0.09, 0.018, 0.032, cx, top + 0.012, cz));
}

/* ============================== 灰色铁课桌 + 无靠背凳子 ============================== */
/* 课桌长边沿 z（窗户 → 门），两人位 */
function buildClassDesk(cx, cz) {
  const L = 1.30, Wd = 0.55, Ht = 0.76;

  put('deskTop', box(Wd, 0.030, L, cx, Ht, cz));                        // 台面
  put('deskFrame', box(Wd + 0.02, 0.012, 0.020, cx, Ht - 0.006, cz - L / 2)); // 包边
  put('deskFrame', box(Wd + 0.02, 0.012, 0.020, cx, Ht - 0.006, cz + L / 2));
  put('deskFrame', box(0.020, 0.012, L, cx - Wd / 2, Ht - 0.006, cz));
  put('deskFrame', box(0.020, 0.012, L, cx + Wd / 2, Ht - 0.006, cz));

  // 书斗
  put('deskFrame', box(Wd - 0.10, 0.020, L - 0.12, cx, Ht - 0.12, cz));
  put('deskFrame', box(0.020, 0.070, L - 0.12, cx - Wd / 2 + 0.06, Ht - 0.09, cz));
  put('deskFrame', box(0.020, 0.070, L - 0.12, cx + Wd / 2 - 0.06, Ht - 0.09, cz));

  // 四条腿 + 两端横撑
  for (const sx of [-1, 1])
    for (const sz of [-1, 1])
      put('deskFrame', box(0.032, Ht - 0.015, 0.032,
        cx + sx * (Wd / 2 - 0.05), (Ht - 0.015) / 2, cz + sz * (L / 2 - 0.05)));
  for (const sz of [-1, 1])
    put('deskFrame', box(Wd - 0.10, 0.025, 0.025, cx, 0.16, cz + sz * (L / 2 - 0.05)));
}

/* 学校最常见的无靠背凳：两片腿架 + 顶上一块板 */
function buildStool(cx, cz) {
  const s = 0.32, Ht = 0.44;
  put('stoolSeat', box(s, 0.030, s, cx, Ht, cz));
  for (const sz of [-1, 1]) {
    const z = cz + sz * (s / 2 - 0.03);
    for (const sx of [-1, 1])
      put('deskFrame', box(0.024, Ht - 0.02, 0.024,
        cx + sx * (s / 2 - 0.03), (Ht - 0.02) / 2, z));
    put('deskFrame', box(s - 0.06, 0.022, 0.022, cx, 0.10, z));   // 底部横撑
  }
  put('deskFrame', box(0.022, 0.022, s - 0.10, cx, 0.40, cz));    // 两片腿架之间的连接
}

/* ============================== 笔记本 + 鼠标（桌上的细节） ============================== */
/* faceDir = -1 屏幕朝 -x（左边凳子的人用）；+1 朝 +x
   注意：笔记本的「宽」是 z 方向（0.32），「深」是 x 方向（0.22） */
function buildLaptop(cx, cz, faceDir) {
  const depth = 0.22, width = 0.32, th = 0.014;
  const y0 = 0.7755;                       // 桌面上表面（0.76 + 0.03/2）
  const hingeX = cx - faceDir * (depth / 2 - 0.02);

  put('laptop', box(depth, th, width, cx, y0 + th / 2, cz));
  // 键盘：占满宽度，前端留掌托
  put('lapdark', box(depth - 0.08, 0.002, width - 0.04, cx - faceDir * 0.025, y0 + th + 0.001, cz));
  // 触控板：靠近使用者那一侧
  put('laptop', box(0.055, 0.0015, 0.085, cx + faceDir * 0.075, y0 + th + 0.0025, cz));

  // 屏幕（铰链在远端，往后仰）
  const panel = new THREE.BoxGeometry(0.012, 0.21, width);
  panel.translate(0, 0.105, 0);
  panel.rotateZ(faceDir * 0.22);
  panel.translate(hingeX, y0 + th, cz);
  put('laptop', panel);

  const face = new THREE.BoxGeometry(0.002, 0.19, width - 0.02);
  face.translate(faceDir * 0.007, 0.105, 0);
  face.rotateZ(faceDir * 0.22);
  face.translate(hingeX, y0 + th, cz);
  put('screen', face);
}

function buildMouse(mx, mz) {
  const g = new THREE.SphereGeometry(0.05, 14, 10);
  g.scale(0.62, 0.36, 1.0);                // ≈ 6 cm × 3.6 cm × 10 cm
  g.translate(mx, 0.7935, mz);
  put('mouse', g);
  put('lapdark', cyl(0.008, 0.013, mx, 0.8105, mz - 0.015, 'x', 8)); // 滚轮
}

/* ============================== 装配 ============================== */
buildShell();
buildBunk(-1.30, -2.05, +1);   // 左墙靠窗
buildBunk(-1.30, -0.02, +1);   // 左墙中间
buildBunk(+1.30, -2.22, -1);   // 右墙靠窗（这一侧只有一组床）

// 上铺布盒子：底压到 1.53（正好接住下铺盒子顶），顶 2.60，帘高仍 1.07
bedBox(-1.30, -2.05, +1, 'bedclothA', 2.60, 1.53, 2.62);  // 米灰
bedBox(-1.30, -0.02, +1, 'bedclothB', 2.60, 1.53, 2.62);  // 灰蓝
bedBox(+1.30, -2.22, -1, 'bedclothC', 2.60, 1.53, 2.62);  // 深蓝

// 下铺布盒子：顶 1.53 / 底 0.46，帘高 1.07；上下两个盒子在 1.53 处严丝合缝
bedBox(-1.30, -2.05, +1, 'bedclothW', 1.53, 0.46);        // 左墙靠窗
bedBox(-1.30, -0.02, +1, 'bedclothW', 1.53, 0.46);        // 左墙中间
bedBox(+1.30, -2.22, -1, 'bedclothW', 1.53, 0.46);        // 右墙

buildLocker(-0.14, 3.04, 6);   // 右墙：6 门灰立柜（离床最近的两门已砍掉）
buildRack(1.06, 2.42);         // 左墙靠门：三层栏杆铁架

// 窗前：灰色铁课桌（长边沿 z），两侧各一把无靠背凳
buildClassDesk(0, -2.28);
buildStool(-0.56, -2.28);
buildStool(0.56, -2.28);

// 第二张同样的课桌：沿 z 往门的方向接着排
buildClassDesk(0, -0.93);
buildStool(-0.56, -0.93);
buildStool(0.56, -0.93);

// 桌上的笔记本（屏幕朝左边的凳子）和鼠标
buildLaptop(0, -2.10, -1);
buildMouse(-0.02, -2.42);


// 床和立柜之间塞两个拉杆箱：一大一小
buildCase(1.58, -0.75, 0.40, 0.68, 0.30, 'caseA');
buildCase(1.58, -0.33, 0.34, 0.52, 0.26, 'caseB');

// 笔：放在铁架最上层
put('dark', cyl(0.005, 0.14, -1.58, 1.532, 1.47, 'z', 6));

// 铁架中层：两本书
put('paper', box(0.19, 0.030, 0.13, -1.54, 0.985, 1.28));
put('blue', box(0.17, 0.026, 0.12, -1.53, 1.015, 1.30, 0.10));

// 门边左角的纸箱
put('cardboard', box(0.40, 0.30, 0.36, -1.55, 0.15, 2.74, 0.10));
put('cardboard', box(0.32, 0.26, 0.30, -1.55, 0.43, 2.72, -0.06));

/* ======================= 学长宿舍：竞赛桌细节 ======================= */
// 第二张桌子上的笔记本，屏幕朝 +x（学长站在右边）
buildLaptop(0, -0.78, +1);
buildMouse(0.16, -0.98);

// 桌上的保温杯
put('mug', cyl(0.035, 0.115, 0.22, 0.798, -0.55, 'y', 14));
{
  const h = new THREE.TorusGeometry(0.028, 0.007, 8, 14);
  h.translate(0.258, 0.822, -0.55);
  put('mug', h);
}
// 两罐能量饮料
put('canRed', cyl(0.032, 0.105, 0.18, 0.795, -1.24, 'y', 12));
put('can', cyl(0.032, 0.012, 0.18, 0.853, -1.24, 'y', 12));
put('can', cyl(0.032, 0.105, 0.24, 0.795, -1.12, 'y', 12));
put('canRed', cyl(0.032, 0.012, 0.24, 0.853, -1.12, 'y', 12));

// 一摞竞赛书 + 摊开的打印题
put('blue', box(0.21, 0.036, 0.16, -0.11, 0.793, -1.42, 0.12));
put('paper', box(0.20, 0.032, 0.15, -0.11, 0.827, -1.42, -0.05));
put('hoodieD', box(0.19, 0.028, 0.14, -0.11, 0.857, -1.42, 0.08));
put('paper', box(0.22, 0.005, 0.30, 0.06, 0.781, -0.37, 0.16));
put('paper', box(0.20, 0.004, 0.27, 0.08, 0.786, -0.40, 0.28));

// 桌角的电脑包（放在第二张桌子下面）
put('pack', box(0.34, 0.12, 0.26, 0.10, 0.075, -1.40, -0.10));
put('packD', box(0.30, 0.035, 0.22, 0.10, 0.145, -1.40, -0.10));
put('packD', box(0.12, 0.055, 0.02, 0.10, 0.16, -1.27, -0.10));

// 桌上摊着的蓝色文件夹
put('blue', box(0.24, 0.024, 0.32, -0.08, 0.786, -1.48, 0.18));
put('paper', box(0.20, 0.004, 0.27, -0.08, 0.800, -1.48, 0.10));

// 假接触阴影（一次合并，一张贴图）
function blob(x, z, w, d) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  g.translate(x, 0.004, z);
  put('shadow', g);
}
blob(-1.30, -2.05, 1.10, 2.06);
blob(-1.30, -0.02, 1.10, 2.06);
blob(+1.30, -2.22, 1.10, 2.06);
blob(1.50, 1.45, 0.78, 3.24);
blob(-1.47, 1.74, 0.84, 1.42);
blob(-1.55, 2.73, 0.48, 0.44);
blob(1.58, -0.55, 0.40, 0.95);
blob(0, -2.28, 0.62, 1.36);
blob(-0.56, -2.28, 0.38, 0.38);
blob(0.56, -2.28, 0.38, 0.38);
blob(0, -0.93, 0.62, 1.36);
blob(-0.56, -0.93, 0.38, 0.38);
blob(0.56, -0.93, 0.38, 0.38);

/* 合并：每个材质一个网格 */
const staticRoot = new THREE.Group();
for (const [key, arr] of Object.entries(bag)) {
  const geo = mergeGeometries(arr, false);
  if (!geo) { console.warn('合批失败：', key); continue; }
  const mesh = new THREE.Mesh(geo, MAT[key]);
  mesh.matrixAutoUpdate = false;
  mesh.frustumCulled = true;
  staticRoot.add(mesh);
  for (const g of arr) g.dispose();
}
scene.add(staticRoot);

/* ======================= 竞赛白板（挂在右墙空档） ======================= */
function makeBoardTex() {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#f4f4ee'; g.fillRect(0, 0, 768, 512);
  // 淡淡的白板网格
  g.strokeStyle = 'rgba(110,135,160,.10)'; g.lineWidth = 1;
  for (let x = 40; x < 768; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 512); g.stroke(); }
  for (let y = 36; y < 512; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(768, y); g.stroke(); }
  // 标题
  g.fillStyle = '#275f9e';
  g.font = 'bold 37px "Microsoft YaHei", system-ui, sans-serif';
  g.fillText('校赛集训 · 图论 & DP', 38, 62);
  g.strokeStyle = '#275f9e'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(38, 78); g.lineTo(455, 78); g.stroke();

  // 左：一张图
  const nodes = [[95, 172], [185, 138], [265, 190], [155, 245], [300, 285], [205, 338]];
  const edges = [[0, 1], [1, 2], [0, 3], [2, 3], [2, 4], [3, 5], [4, 5]];
  g.strokeStyle = '#3d5870'; g.lineWidth = 4;
  for (const [a, b] of edges) {
    g.beginPath(); g.moveTo(nodes[a][0], nodes[a][1]); g.lineTo(nodes[b][0], nodes[b][1]); g.stroke();
  }
  for (let i = 0; i < nodes.length; i++) {
    g.fillStyle = i === 4 ? '#c4553f' : '#ffffff';
    g.strokeStyle = i === 4 ? '#a33f2c' : '#3d5870'; g.lineWidth = 4;
    g.beginPath(); g.arc(nodes[i][0], nodes[i][1], 24, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = i === 4 ? '#fff' : '#26384a';
    g.font = 'bold 24px "Microsoft YaHei", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(i + 1), nodes[i][0], nodes[i][1] + 1);
  }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = '#b04632'; g.font = 'bold 26px "Microsoft YaHei", sans-serif';
  g.fillText('最短路', 78, 392);
  g.fillStyle = '#4b5a68'; g.font = '22px "Microsoft YaHei", sans-serif';
  g.fillText('Dijkstra / 堆优化', 58, 426);
  g.fillText('O((n+m) log n)', 72, 458);

  // 右：DP 公式和代码
  g.fillStyle = '#2b3a47'; g.font = '22px "Consolas", "Microsoft YaHei", monospace';
  const code = [
    'dp[i][j] = min(',
    '  dp[i-1][j],',
    '  dp[i][j-1]',
    ') + a[i][j]',
    '',
    'for (int i = 1; i <= n; i++)',
    '  for (int j = 1; j <= m; j++)',
    '    dp[i][j] = ...',
  ];
  code.forEach((t, i) => g.fillText(t, 390, 118 + i * 34));
  g.strokeStyle = '#c4553f'; g.lineWidth = 3;
  g.strokeRect(380, 92, 340, 260);
  g.fillStyle = '#c4553f'; g.font = 'bold 24px "Microsoft YaHei", sans-serif';
  g.fillText('边界！先初始化', 430, 398);

  // 右下：三张便利贴
  function sticky(x, y, w, h, col, text, colText) {
    g.fillStyle = col; g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(x + 4, y + h - 8, w - 8, 6);
    g.fillStyle = colText; g.font = 'bold 19px "Microsoft YaHei", sans-serif';
    text.forEach((t, i) => g.fillText(t, x + 12, y + 30 + i * 24));
  }
  sticky(40, 404, 210, 86, '#f2dc75', ['周三 19:00', '逸夫楼 305'], '#5b4a12');
  sticky(270, 404, 180, 86, '#f0a9b7', ['带电脑', '充电器'], '#67283a');
  sticky(470, 410, 250, 80, '#a9d7e8', ['305 办公桌', '卡在桌上'], '#1f4c5e');

  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  return t;
}
{
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.76, 1.10), MAT.board);
  frame.position.set(1.790, 1.56, -0.70);
  scene.add(frame);
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 0.68),
    new THREE.MeshStandardMaterial({ map: makeBoardTex(), roughness: 0.92, metalness: 0.0 })
  );
  board.rotation.y = -Math.PI / 2;
  board.position.set(1.771, 1.56, -0.70);
  scene.add(board);
  // 笔槽 + 三支白板笔
  const tray = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.035, 1.04), MAT.board);
  tray.position.set(1.758, 1.145, -0.70);
  scene.add(tray);
  const penCols = [MAT.markerB, MAT.markerR, MAT.dark];
  [-0.34, -0.20, -0.04].forEach((z, i) => {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.15, 8), penCols[i]);
    p.rotation.x = Math.PI / 2;
    p.position.set(1.742, 1.172, z);
    scene.add(p);
  });
}

/* ======================= 学长 · 周航（低多边形小人） ======================= */
const SENIOR_POS = { x: 0.94, z: -0.52 };
const senior = new THREE.Group();
senior.position.set(SENIOR_POS.x, 0, SENIOR_POS.z);
senior.rotation.y = 0.06;                 // 面向门（+z）
scene.add(senior);

function seniorPart(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

/* 鞋、腿、身体（都面向 +z） */
seniorPart(senior, new THREE.BoxGeometry(0.15, 0.075, 0.26), MAT.shoe, -0.105, 0.038, 0.035, 0, 0.04, 0);
seniorPart(senior, new THREE.BoxGeometry(0.15, 0.075, 0.26), MAT.shoe, 0.105, 0.038, 0.035, 0, -0.04, 0);
seniorPart(senior, new THREE.BoxGeometry(0.155, 0.66, 0.18), MAT.pant, -0.105, 0.405, 0);
seniorPart(senior, new THREE.BoxGeometry(0.155, 0.66, 0.18), MAT.pant, 0.105, 0.405, 0);
seniorPart(senior, new THREE.BoxGeometry(0.49, 0.56, 0.29), MAT.hoodie, 0, 0.99, 0);
/* 连帽衫帽子堆在脖子后面 */
seniorPart(senior, new THREE.BoxGeometry(0.43, 0.13, 0.17), MAT.hoodieD, 0, 1.285, -0.115);
seniorPart(senior, new THREE.BoxGeometry(0.24, 0.16, 0.08), MAT.hoodieL, 0, 1.225, -0.185);
/* 口袋、拉链、抽绳 */
seniorPart(senior, new THREE.BoxGeometry(0.30, 0.145, 0.016), MAT.hoodieD, 0, 0.865, 0.151);
seniorPart(senior, new THREE.BoxGeometry(0.012, 0.43, 0.010), MAT.hoodieL, 0, 1.02, 0.152);
seniorPart(senior, new THREE.BoxGeometry(0.012, 0.155, 0.010), MAT.badge, -0.052, 1.16, 0.154);
seniorPart(senior, new THREE.BoxGeometry(0.012, 0.155, 0.010), MAT.badge, 0.052, 1.16, 0.154);
/* 胸口校赛证件 */
seniorPart(senior, new THREE.BoxGeometry(0.018, 0.23, 0.012), MAT.markerB, 0.115, 1.145, 0.157);
seniorPart(senior, new THREE.BoxGeometry(0.078, 0.105, 0.014), MAT.badge, 0.115, 1.00, 0.158);
seniorPart(senior, new THREE.BoxGeometry(0.050, 0.010, 0.015), MAT.markerB, 0.115, 1.035, 0.160);
/* 手臂 + 手 */
seniorPart(senior, new THREE.BoxGeometry(0.135, 0.50, 0.165), MAT.hoodie, -0.312, 0.965, 0, 0, 0, 0.05);
seniorPart(senior, new THREE.BoxGeometry(0.135, 0.50, 0.165), MAT.hoodie, 0.312, 0.965, 0, 0, 0, -0.05);
seniorPart(senior, new THREE.BoxGeometry(0.105, 0.10, 0.12), MAT.skin, -0.326, 0.665, 0.01);
seniorPart(senior, new THREE.BoxGeometry(0.105, 0.10, 0.12), MAT.skin, 0.326, 0.665, 0.01);
/* 脖子 */
seniorPart(senior, new THREE.BoxGeometry(0.13, 0.10, 0.13), MAT.skinD, 0, 1.305, 0);
/* 电脑包：背在身后 + 一条斜挎带 */
seniorPart(senior, new THREE.BoxGeometry(0.38, 0.39, 0.13), MAT.pack, 0, 1.035, -0.205);
seniorPart(senior, new THREE.BoxGeometry(0.40, 0.12, 0.035), MAT.packD, 0, 1.195, -0.252);
seniorPart(senior, new THREE.BoxGeometry(0.12, 0.05, 0.04), MAT.packD, 0, 1.255, -0.245);
seniorPart(senior, new THREE.BoxGeometry(0.055, 0.64, 0.018), MAT.packD, 0.02, 1.02, 0.155, 0, 0, -0.62);
seniorPart(senior, new THREE.BoxGeometry(0.055, 0.16, 0.03), MAT.packD, -0.185, 1.245, -0.02, 0.32, 0, 0);

/* 头单独成组，可以转头看玩家 */
const seniorHead = new THREE.Group();
seniorHead.position.set(0, 1.335, 0);
senior.add(seniorHead);
seniorPart(seniorHead, new THREE.BoxGeometry(0.27, 0.30, 0.255), MAT.skin, 0, 0.155, 0);
/* 耳朵 */
seniorPart(seniorHead, new THREE.BoxGeometry(0.035, 0.065, 0.06), MAT.skinD, -0.150, 0.155, -0.005);
seniorPart(seniorHead, new THREE.BoxGeometry(0.035, 0.065, 0.06), MAT.skinD, 0.150, 0.155, -0.005);
/* 头发：顶、后脑、鬓角、刘海 */
seniorPart(seniorHead, new THREE.BoxGeometry(0.295, 0.105, 0.285), MAT.hair, 0, 0.325, -0.005);
seniorPart(seniorHead, new THREE.BoxGeometry(0.295, 0.235, 0.060), MAT.hair, 0, 0.190, -0.130);
seniorPart(seniorHead, new THREE.BoxGeometry(0.045, 0.185, 0.225), MAT.hair, -0.143, 0.225, -0.025);
seniorPart(seniorHead, new THREE.BoxGeometry(0.045, 0.185, 0.225), MAT.hair, 0.143, 0.225, -0.025);
seniorPart(seniorHead, new THREE.BoxGeometry(0.285, 0.070, 0.035), MAT.hair, 0, 0.292, 0.128);
/* 眉毛、眼睛、嘴 */
seniorPart(seniorHead, new THREE.BoxGeometry(0.075, 0.014, 0.010), MAT.hair, -0.068, 0.225, 0.130);
seniorPart(seniorHead, new THREE.BoxGeometry(0.075, 0.014, 0.010), MAT.hair, 0.068, 0.225, 0.130);
seniorPart(seniorHead, new THREE.BoxGeometry(0.024, 0.018, 0.006), MAT.glasses, -0.068, 0.185, 0.130);
seniorPart(seniorHead, new THREE.BoxGeometry(0.024, 0.018, 0.006), MAT.glasses, 0.068, 0.185, 0.130);
seniorPart(seniorHead, new THREE.BoxGeometry(0.060, 0.012, 0.008), MAT.skinD, 0, 0.075, 0.130);
/* 黑框眼镜：只做细框，别把眼睛糊成一块黑 */
{
  const fw = 0.100, fh = 0.082, bar = 0.010, zf = 0.139;
  for (const sx of [-1, 1]) {
    const cx = sx * 0.068;
    seniorPart(seniorHead, new THREE.BoxGeometry(fw, bar, 0.010), MAT.glasses, cx, 0.226, zf);
    seniorPart(seniorHead, new THREE.BoxGeometry(fw, bar, 0.010), MAT.glasses, cx, 0.146, zf);
    seniorPart(seniorHead, new THREE.BoxGeometry(bar, fh, 0.010), MAT.glasses, cx - fw / 2 + bar / 2, 0.186, zf);
    seniorPart(seniorHead, new THREE.BoxGeometry(bar, fh, 0.010), MAT.glasses, cx + fw / 2 - bar / 2, 0.186, zf);
  }
  seniorPart(seniorHead, new THREE.BoxGeometry(0.040, 0.010, 0.010), MAT.glasses, 0, 0.188, zf);
  seniorPart(seniorHead, new THREE.BoxGeometry(0.012, 0.012, 0.125), MAT.glasses, -0.128, 0.190, 0.068);
  seniorPart(seniorHead, new THREE.BoxGeometry(0.012, 0.012, 0.125), MAT.glasses, 0.128, 0.190, 0.068);
}
/* 镜片（半透明） */
const lensMat = new THREE.MeshStandardMaterial({
  color: 0xbfd8ea, roughness: 0.15, metalness: 0.15,
  transparent: true, opacity: 0.34, depthWrite: false
});
seniorPart(seniorHead, new THREE.BoxGeometry(0.088, 0.070, 0.003), lensMat, -0.068, 0.186, 0.143);
seniorPart(seniorHead, new THREE.BoxGeometry(0.088, 0.070, 0.003), lensMat, 0.068, 0.186, 0.143);

/* 学长脚下的假阴影 */
{
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.42), MAT.shadow);
  sh.rotation.x = -Math.PI / 2;
  sh.position.set(SENIOR_POS.x, 0.005, SENIOR_POS.z);
  scene.add(sh);
}

/* 头顶的问号：告诉玩家这个人可以说话（静止，不额外重绘） */
{
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(18,24,34,.92)';
  g.beginPath(); g.arc(64, 64, 50, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#ffd76e'; g.lineWidth = 7;
  g.beginPath(); g.arc(64, 64, 46, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#ffe49a';
  g.font = 'bold 76px "Microsoft YaHei", system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('?', 64, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthTest: true, depthWrite: false
  }));
  sp.scale.set(0.25, 0.25, 1);
  sp.position.set(SENIOR_POS.x, 2.00, SENIOR_POS.z);
  scene.add(sp);
}

/* ============================== 三把不同的柜子钥匙 ============================== */
/* 单独成组，拿到就隐藏；1=红签 2=蓝签（你的） 3=黄签 */
function makeKey(x, y, z, tagMat, ry = 0) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0024, 6, 12), MAT.chrome);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.0024, -0.036);
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.003, 0.05), MAT.chrome);
  shaft.position.set(0, 0.002, 0);
  const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.003, 0.006), MAT.chrome);
  tooth.position.set(0.006, 0.002, 0.018);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.0025, 0.038), tagMat);
  tag.position.set(0, 0.001, -0.062);
  g.add(ring, shaft, tooth, tag);
  g.position.set(x, y, z);
  g.rotation.y = ry;
  scene.add(g);
  return g;
}
const key1 = makeKey(0.18, 0.776, -1.75, MAT.tagRed, 0.45);    // 桌上，红签
const key2 = makeKey(0.18, 0.776, -0.40, MAT.tagBlue, -0.30);  // 第二张桌，蓝签（你的）
const key3 = makeKey(-1.50, 1.526, 2.02, MAT.tagYellow, 0.90); // 铁架上，黄签
/* 学长宿舍不是序章那间：钥匙、笔记本、手机都收起来，换成竞赛道具。 */
key1.visible = key2.visible = key3.visible = false;

/* ============================== 笔记本 / 手机实物 ============================== */
const notebookProp = new THREE.Group();
const nbCover = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.016, 0.29), MAT.blue);
const nbPages = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.012, 0.275), MAT.paper);
nbPages.position.y = 0.013;
notebookProp.add(nbCover, nbPages);
notebookProp.position.set(-1.52, 1.528, 1.62);
notebookProp.rotation.y = 0.16;
scene.add(notebookProp);

const phoneProp = new THREE.Group();
const phoneBody = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.008, 0.15), MAT.dark);
const phoneScr = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.002, 0.135), MAT.screen);
phoneScr.position.y = 0.006;
phoneProp.add(phoneBody, phoneScr);
phoneProp.position.set(0.12, 0.7795, -0.75);
phoneProp.rotation.y = 0.12;
phoneProp.visible = false;
scene.add(phoneProp);
notebookProp.visible = false;

/* ============================== 1/2/3 号柜门（能开） ============================== */
const LK_Z0 = -0.12;
const LK_GAP = 0.015;
const LK_DW = ((3.04 + 0.14) - 0.04 - 5 * LK_GAP) / 6;
const lockerDoorZ = i => LK_Z0 + i * (LK_DW + LK_GAP) + LK_DW / 2;

function makeLockerDoor(i, tagMat) {
  const zc = lockerDoorZ(i);
  const g = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.018, 1.90, LK_DW), MAT.locker);
  panel.position.set(0, 0, LK_DW / 2);
  g.add(panel);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.10, 8), MAT.chrome);
  handle.position.set(-0.014, 0.02, LK_DW - 0.07);
  g.add(handle);
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 8), MAT.dark);
  hole.rotation.z = Math.PI / 2;
  hole.position.set(-0.012, -0.07, LK_DW - 0.07);
  g.add(hole);
  const tag = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.05, 0.06), tagMat);
  tag.position.set(-0.012, 0.45, LK_DW / 2);
  g.add(tag);
  g.position.set(1.229, 1.0, zc - LK_DW / 2);
  scene.add(g);
  return g;
}

const lockerDoors = {
  1: makeLockerDoor(1, MAT.tagRed),
  2: makeLockerDoor(2, MAT.tagBlue),
  3: makeLockerDoor(3, MAT.tagYellow),
};
const lockerOpen = { 1: false, 2: false, 3: false };
const lockerAnim = { 1: null, 2: null, 3: null };

/* 柜里的东西 */
function makeFlashlight(zc) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.15, 12), MAT.dark);
  body.rotation.x = Math.PI / 2;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.045, 12), MAT.locker);
  head.rotation.x = Math.PI / 2;
  head.position.z = 0.095;
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.004, 12), MAT.emit);
  lens.rotation.x = Math.PI / 2;
  lens.position.z = 0.119;
  g.add(body, head, lens);
  g.position.set(1.52, 1.035, zc);
  scene.add(g);
  return g;
}

function makeBackpack(zc) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.28, 0.11), MAT.bag);
  body.position.y = 0.15;
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.03), MAT.bag);
  pocket.position.set(0, 0.10, -0.07);
  const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.20, 0.012), MAT.dark);
  strapL.position.set(-0.07, 0.17, 0.062);
  const strapR = strapL.clone();
  strapR.position.x = 0.07;
  g.add(body, pocket, strapL, strapR);
  g.position.set(1.50, 1.01, zc);
  scene.add(g);
  return g;
}

const lockerItems = {
  1: { group: makeFlashlight(lockerDoorZ(1)), name: '手电筒', taken: false },
  2: { group: makeKey(1.52, 1.02, lockerDoorZ(2), MAT.tagBlue, 1.1), name: '逸夫楼门锁钥匙', taken: false },
  3: { group: makeBackpack(lockerDoorZ(3)), name: '背包', taken: false },
};

/* ============================== 灯光 ============================== */
scene.add(new THREE.HemisphereLight(0xffffff, 0xd6cbbd, 0.72));
scene.add(new THREE.AmbientLight(0xffffff, 0.10));

const sun = new THREE.DirectionalLight(0xfff4e6, 0.95);
sun.position.set(0.6, 2.4, -6);
sun.target.position.set(0, 0.9, 1.2);
scene.add(sun, sun.target);

const tubeLight = new THREE.PointLight(0xffffff, 9, 8, 2);
tubeLight.position.set(0, 2.52, 0.15);
scene.add(tubeLight);

// 先把着色器编译掉，别等点击「开始调查」那一下才编译（会卡半秒）
// 某些显卡/驱动上 compile 可能抛错，抛了也不能让整个模块停掉，否则按钮会没反应
try { renderer.compile(scene, camera); } catch (e) { console.warn('[dorm] compile', e); }

/* ============================== 行走与碰撞 ============================== */
const EYE = 1.62, R = 0.26;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

let px = 0.30, pz = 2.72, yaw = 0.05, pitch = -0.02;

/* 调试用：?x=&z=&yaw=&pitch= 可以直接把镜头放到指定位置 */
{
  const q = new URLSearchParams(location.search);
  if (q.has('x')) px = +q.get('x');
  if (q.has('z')) pz = +q.get('z');
  if (q.has('yaw')) yaw = +q.get('yaw');
  if (q.has('pitch')) pitch = +q.get('pitch');
}
let dragging = false, lastX = 0, lastY = 0, locked = false;
let dirty = true;

const blockers = [
  { x0: -1.76, x1: -0.84, z0: -3.01, z1: -1.09 },
  { x0: -1.76, x1: -0.84, z0: -0.98, z1: 0.94 },
  { x0: 0.84, x1: 1.76, z0: -3.18, z1: -1.26 },
  { x0: 1.22, x1: 1.80, z0: -0.14, z1: 3.04 },   // 右墙一排立柜
  { x0: 0.92, x1: 1.26, z0: 2.48, z1: 3.04 },    // 开着的那扇柜门
  { x0: -1.80, x1: -1.14, z0: 1.04, z1: 2.44 },  // 左墙三层铁架
  { x0: -1.75, x1: -1.35, z0: 2.54, z1: 2.94 },  // 纸箱
  { x0: 1.40, x1: 1.76, z0: -1.00, z1: -0.12 },  // 两个拉杆箱
  { x0: -0.30, x1: 0.30, z0: -2.95, z1: -1.61 },  // 窗前的课桌
  { x0: -0.73, x1: -0.39, z0: -2.45, z1: -2.11 }, // 左凳
  { x0: 0.39, x1: 0.73, z0: -2.45, z1: -2.11 },   // 右凳
  { x0: -0.30, x1: 0.30, z0: -1.60, z1: -0.26 },  // 第二张课桌
  { x0: -0.73, x1: -0.39, z0: -1.10, z1: -0.76 }, // 第二张的左凳
  { x0: 0.39, x1: 0.73, z0: -1.10, z1: -0.76 },   // 第二张的右凳
  { x0: 0.64, x1: 1.24, z0: -0.84, z1: -0.20 },   // 学长 · 周航
];

function collide(x, z) {
  x = clamp(x, X0 + R + 0.04, X1 - R - 0.04);
  z = clamp(z, Z0 + R + 0.04, Z1 - R - 0.04);
  for (let pass = 0; pass < 2; pass++) {
    for (const b of blockers) {
      if (x > b.x0 - R && x < b.x1 + R && z > b.z0 - R && z < b.z1 + R) {
        const d1 = x - (b.x0 - R), d2 = (b.x1 + R) - x;
        const d3 = z - (b.z0 - R), d4 = (b.z1 + R) - z;
        const m = Math.min(d1, d2, d3, d4);
        if (m === d1) x = b.x0 - R;
        else if (m === d2) x = b.x1 + R;
        else if (m === d3) z = b.z0 - R;
        else z = b.z1 + R;
      }
    }
  }
  return [x, z];
}

const keys = Object.create(null);
const mobileAxis = { x: 0, y: 0 };
addEventListener('keydown', e => {
  keys[e.code] = true;
  if (e.code === 'KeyR') { px = 0.30; pz = 2.72; yaw = 0.05; pitch = -0.02; dirty = true; }
  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { keys[e.code] = false; });

const canvas = renderer.domElement;
canvas.addEventListener('click', () => {
  if (window.matchMedia && matchMedia('(pointer:coarse)').matches) return;
  if (!locked && canvas.requestPointerLock) {
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(function () { });
    } catch (e) { }
  }
});

document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  document.getElementById('hint').classList.toggle('off', locked);
  document.getElementById('cross').classList.toggle('on', locked);
  dirty = true;
});

document.addEventListener('mousemove', e => {
  if (locked) {
    yaw -= e.movementX * 0.0022;
    pitch = clamp(pitch - e.movementY * 0.0022, -1.35, 1.35);
    dirty = true;
  } else if (dragging) {
    yaw -= (e.clientX - lastX) * 0.0035;
    pitch = clamp(pitch - (e.clientY - lastY) * 0.0035, -1.35, 1.35);
    lastX = e.clientX; lastY = e.clientY;
    dirty = true;
  }
});

canvas.addEventListener('mousedown', e => {
  if (!locked) { dragging = true; lastX = e.clientX; lastY = e.clientY; }
});
addEventListener('mouseup', () => { dragging = false; });

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  dirty = true;
});

/* ============================== 序章 · 剧情 ============================== */
const $ = s => document.querySelector(s);

const MSG_TEXT = '负责保管月考试卷的老师通知：一套月考试卷可能被人拿走，下落不明。明天若找不回，将启用难度更高的第二套卷子。';

const story = { msg: false, name: false, key2: false, locker2: false, done: false };
const backpack = ['宿舍钥匙'];
let hand = null;
const openedLockers = new Set();

const LOCKERS = {
  locker1: { n: 1, key: '1 号柜钥匙（红签）', item: '手电筒',
             text: '打开 1 号柜：里面是一个手电筒，收下了。' },
  locker2: { n: 2, key: '2 号柜钥匙（蓝签）', item: '逸夫楼门锁钥匙',
             text: '打开 2 号柜：里面是一把贴着「逸夫楼」标签的钥匙，收下了。' },
  locker3: { n: 3, key: '3 号柜钥匙（黄签）', item: '背包',
             text: '打开 3 号柜：里面是一个背包，收下了。' },
};

function isUIOpen() {
  return !!document.querySelector('.overlay:not(.hidden)') ||
         !!(window.StoryUI && window.StoryUI.isOpen && window.StoryUI.isOpen());
}
function markObj(k) { const li = document.querySelector(`[data-obj="${k}"]`); if (li) li.classList.add('done'); }

/* ---- 剧情时钟：23:00 开始，10 分钟现实时间走到 06:00 ---- */
const CLOCK_KEY = 'dormStoryStart';
const CLOCK_START = 23 * 60;   // 23:00
const CLOCK_SPAN = 420;        // 7 小时
const CLOCK_REAL = 600;        // 一场 10 分钟

function resetStoryStart() {
  try { localStorage.setItem(CLOCK_KEY, String(Date.now())); } catch (e) { }
}
function virtualMinutes() {
  if (SENIOR_ROOM) return 23 * 60 + 12;   // 第三章固定 23:12
  let t0 = 0;
  try { t0 = +localStorage.getItem(CLOCK_KEY) || 0; } catch (e) { }
  if (!t0) return CLOCK_START;
  const sec = Math.max(0, (Date.now() - t0) / 1000);
  return Math.min(CLOCK_START + (sec / CLOCK_REAL) * CLOCK_SPAN, CLOCK_START + CLOCK_SPAN);
}
function updateClock() {
  const v = virtualMinutes();
  const h = Math.floor(v / 60) % 24;
  const m = Math.floor(v % 60);
  const txt = document.getElementById('clockText');
  if (txt) txt.textContent = String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  const hh = document.getElementById('clockHour');
  const mm = document.getElementById('clockMin');
  if (hh) hh.setAttribute('transform', `rotate(${(h % 12) * 30 + m * 0.5} 50 50)`);
  if (mm) mm.setAttribute('transform', `rotate(${m * 6} 50 50)`);
}
setInterval(updateClock, 500);
updateClock();
function renderInv() {
  const hs = $('#handSlot');
  if (hand) {
    hs.innerHTML = `<span>${hand}</span><button type="button" id="handBack">放回背包</button>`;
    const hb = $('#handBack');
    if (hb) hb.onclick = () => { backpack.push(hand); hand = null; renderInv(); };
  } else {
    hs.textContent = '空手';
  }

  const bl = $('#bagList');
  if (!backpack.length) {
    bl.innerHTML = '<div class="inv-empty">（空）</div>';
  } else {
    bl.innerHTML = backpack.map((name, i) =>
      `<div class="inv-row"><span class="nm">${name}</span>` +
      `<button type="button" data-take="${i}">拿到手上</button>` +
      `<button type="button" class="drop" data-drop="${i}">丢弃</button></div>`).join('');
    bl.querySelectorAll('[data-take]').forEach(b => b.onclick = () => {
      const i = +b.dataset.take, name = backpack[i];
      backpack.splice(i, 1);
      if (hand) backpack.push(hand);
      hand = name;
      renderInv();
    });
    bl.querySelectorAll('[data-drop]').forEach(b => b.onclick = () => {
      const i = +b.dataset.drop, name = backpack[i];
      backpack.splice(i, 1);
      renderInv();
      toast(`丢弃了${name}。`);
    });
  }

  const ob = $('#openBook');
  if (ob) ob.classList.toggle('hidden', !(backpack.includes('笔记本') || hand === '笔记本'));
}

function addToBag(name) {
  backpack.push(name);
  renderInv();
}

let toastTimer = 0;
function toast(text, ms = 3000) {
  const t = $('#toast');
  t.innerHTML = text;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), ms);
}

function openOverlay(sel) {
  $(sel).classList.remove('hidden');
  if (document.pointerLockElement) document.exitPointerLock();
}
function closeOverlay(sel) { $(sel).classList.add('hidden'); }

/* 笔记本：二十页，纸面 + 手写体；第二十页藏着名字 */
const PAGES = [
  { head: '9 月 18 日 · 晴', body: `高数：中值定理
拉格朗日：f(b)−f(a)=f′(ξ)(b−a)
<span class="u">ξ∈(a,b)</span>，先验闭区间连续、开区间可导
柯西：两个函数一起用，别漏 g′(ξ)≠0
错题 7 道：3、5、8 重点重做
3 题辅助函数构造错；5 题端点算错
8 题 ξ 范围没写
<span class="ink-red">（箭头：P37 例 4 再看一遍）</span>
明天早读前过一遍，别拖到晚上`,
    doodle: '<svg class="d-arrow" viewBox="0 0 130 70"><path d="M8 48 C 34 26, 66 24, 104 38" fill="none" stroke="#2f4f7f" stroke-width="1.6" stroke-linecap="round"/><path d="M104 38 l -12 -6 M104 38 l -8 11" fill="none" stroke="#2f4f7f" stroke-width="1.6" stroke-linecap="round"/><text x="64" y="66" font-size="14" fill="#2f4f7f" font-family="KaiTi,楷体,serif">P37</text></svg>' },
  { head: '9 月 19 日 · 阴', body: `线代：矩阵的秩
r(A)=行阶梯非零行数
初等行变换不改变秩
子式判定：最高阶非零子式的阶数
例题 4 道：P52 3-2 / 3-5 / 3-7 / 3-9
3-5 又错：把秩当成行列式的值
3-9 第二种解法没看懂，明天问
二次型先放一放，先把秩吃透
（红笔：秩 ≠ 行列式！）` },
  { head: '9 月 20 日', body: `英语 Unit 5 单词（第二遍）
abandon 放弃 / abnormal 反常的
absorb 吸收 / abstract 抽象的
academic 学术的 / accelerate 加速
access 进入 / accompany 陪伴
听力错 3 个：第 2、7、9 题
第 7 题连读没听出来
明天重听一遍，跟读三遍
作文模板：开头 / 结尾 / 转折` },
  { head: '物理笔记', body: `刚体转动惯量
J = Σ m_i r_i²
圆盘 J = ½ m R²
细杆（一端）J = ⅓ m L²
平行轴定理 J = J_c + m d²
习题 6 道：P88 4-1 ~ 4-6
4-4 用错轴，4-6 忘了加 m d²
公式贴在书桌前，睡前看一遍
（4-6 重做，画轴）` },
  { head: '错题本 · 极限', body: `sin x ~ x，tan x ~ x
1−cos x ~ x²/2
ln(1+x) ~ x，e^x−1 ~ x
等价替换只能在乘除里用
加减里替换要小心，先通分
第 12 题就是加减里乱替换
第 15 题忘了讨论 x→0⁻
<span class="ink-red">（红笔：再错就抄十遍）</span>`,
    doodle: '<svg class="d-x" viewBox="0 0 50 50"><path d="M8 8 C 18 20, 34 34, 43 44 M42 7 C 33 20, 16 33, 6 44" fill="none" stroke="#a33636" stroke-width="1.8" stroke-linecap="round"/></svg>' },
  { head: '课程表（本周）', body: `周一：高数 1-2 / 英语 3-4
周二：线代 1-2 / 物理 5-6
周三：高数 3-4 / 专业课 7-8
周四：英语 1-2 / 实验 5-8
周五：线代 3-4 / 体育 7-8
周三下午最后一节：专业课
地点：教学楼 305
周五交实验报告，别忘了打印
（体育课换操场，别穿错鞋）` },
  { head: '高数 · 级数', body: `比值法：lim |a_{n+1}/a_n| = ρ
ρ<1 收敛，ρ>1 发散，ρ=1 失效
根值法：lim ⁿ√|a_n| = ρ
交错级数：莱布尼茨，先看单调递减
错两道：P101 5-3、5-7
5-3 忘了 ρ=1 要另判
5-7 把绝对收敛当成条件收敛
明天问老师 5-7
（5-3 重做，写清判别链）` },
  { head: '英语 · 作文', body: `开头：With the development of …
第二段：First / What's more / Last
转折：However, every coin has two sides
结尾：In conclusion, we should …
万能句：It is high time that we …
别再用 very important，换 crucial
模板背三个：观点 / 现象 / 图表
考场上先列提纲，再动笔
字数控制在 150 左右` },
  { head: '线代 · 特征值', body: `|A−λI| = 0 求特征值
(A−λI)x = 0 求特征向量
不同特征值的特征向量线性无关
实对称矩阵：特征值全实，可正交对角化
例题 4 道：P66 5-1 ~ 5-4
5-2 重根只求出一个向量，漏了
5-4 正交化忘了单位化
明天重做 5-2
<span class="ink-red">（5-2 要写出两个线性无关向量）</span>` },
  { head: '随手记', body: `宿舍钥匙别再乱放！上次找半小时
充电宝借给对门，明天要回来
洗发水快没了，周末买
月考完去吃火锅（说好了）
妈让周末回电话
饭卡余额 42.5，记得充
快递在菜鸟，取件码 7-2-308
（旁边画了个钥匙的小图）
（钥匙——钥匙——别再忘）`,
    doodle: '<svg class="d-key" viewBox="0 0 86 40"><circle cx="15" cy="20" r="10" fill="none" stroke="#5b6b7a" stroke-width="1.8"/><path d="M25 20 L 72 20 M62 20 L 62 30 M72 20 L 72 29" fill="none" stroke="#5b6b7a" stroke-width="1.8" stroke-linecap="round"/></svg>' },
  { head: '高数 · 曲面', body: `椭球面 x²/a²+y²/b²+z²/c²=1
抛物面 z = x²/a² + y²/b²
双曲面：单叶 / 双叶，注意负号
马鞍面 z = x²/a² − y²/b²
画了两张图，马鞍面没画完
P120 例 3 的截痕法再看看
老师说要考一道曲面识图
截痕法：先让一个变量为常数
（马鞍面补画完）` },
  { head: '物理 · 动量', body: `m₁v₁ + m₂v₂ = m₁v₁′ + m₂v₂′
弹性碰撞：动能也守恒
完全非弹性：碰后同速
爆炸：动量守恒，动能增加
习题 6 道：P95 6-1 ~ 6-6
6-4 没判断碰撞类型
6-6 忘了矢量方向
明天把 6-4 重做一遍
（先判类型，再列方程）` },
  { head: '英语 · 听力阅读', body: `听力错 3 个：2、7、9
阅读错 2 个：第 3、5 篇
第 3 篇生词太多，先跳读
第 5 篇把作者态度看反了
生词：skeptical 怀疑的
optimistic 乐观的 / neutral 中立的
每天精听 10 分钟，跟读 3 遍
睡前再过一遍错题
（态度题：先找转折词）` },
  { head: '错题本 · 条件概率', body: `P(A|B) = P(AB)/P(B)
全概率：P(A)=ΣP(B_i)P(A|B_i)
贝叶斯：P(B_i|A)=P(B_i)P(A|B_i)/P(A)
先画树状图，再套公式
第 8 题把 P(A|B) 和 P(B|A) 弄反
第 11 题分母漏了 P(A)
（红笔：分清“已知”和“求”）
树状图 —— 先画再算` },
  { head: '线代 · 二次型', body: `f = xᵀAx，A 对称
配方法：先配 x₁，再配 x₂
正定：顺序主子式全 > 0
合同变换不改变正负惯性指数
例题：P78 7-2 / 7-4 / 7-6
7-4 配方符号错，重做
7-6 没判断正定就下结论
二次型考一道大题
（配方法步骤：提、配、换）` },
  { head: '随手记', body: `周五交实验报告（打印 + 装订）
图书馆借的《高数辅导》下周三到期
班群通知：月考座位表周四发
体育课换到操场，别穿错鞋
宿舍卫生检查：周三下午
买电池（手电筒用）
给老张带一份笔记
（座位表出来先看考场）
（电池！）` },
  { head: '高数 · 重积分', body: `直角坐标：先 y 后 x，画区域
极坐标：x=r cosθ，y=r sinθ
Jacobi：r（别漏！）
三重积分：先 z 后 xy
换序先画图，再看边界
练了 5 道：P140 8-1 ~ 8-5
8-3 雅可比漏了 r
8-5 积分限写反
（8-3、8-5 重做）` },
  { head: '英语 · 生词表', body: `skeptical 怀疑的
optimistic 乐观的
neutral 中立的
ambiguous 模棱两可的
inevitable 不可避免的
substantial 大量的
deteriorate 恶化
advocate 提倡
compromise 妥协
（每个抄三遍，明天默写）` },
  { head: '（涂鸦）', body: `画了一个歪歪扭扭的小人
旁边写着：加油！
<span class="hl">月考倒计时：3 天</span>
数学再提 10 分就稳了
英语作文别跑题
物理公式再背一遍
（画了一个笑脸）
（还有一只小猫）
（猫尾巴画歪了）`,
    doodle: '<svg class="d-cat" viewBox="0 0 120 100"><circle cx="50" cy="52" r="28" fill="none" stroke="#5b6b7a" stroke-width="1.8"/><path d="M28 32 L 34 10 L 50 28 M72 32 L 66 10 L 50 28" fill="none" stroke="#5b6b7a" stroke-width="1.8" stroke-linejoin="round"/><circle cx="40" cy="48" r="2.2" fill="#5b6b7a"/><circle cx="60" cy="48" r="2.2" fill="#5b6b7a"/><path d="M44 60 Q 50 66 56 60" fill="none" stroke="#5b6b7a" stroke-width="1.6" stroke-linecap="round"/><path d="M22 50 L 8 46 M22 58 L 8 60 M78 50 L 92 46 M78 58 L 92 60" stroke="#5b6b7a" stroke-width="1.4" stroke-linecap="round"/><path d="M70 76 Q 92 66 100 82 Q 104 92 92 92" fill="none" stroke="#5b6b7a" stroke-width="1.8" stroke-linecap="round"/></svg>' },
  { head: '最后一页', body: `<span class="strike">（上面几行被划掉了）</span>
几号柜？——忘了
问老张，他也不知道
翻到最后一页才想起来：
这次出题和负责保管卷子的老师是
<span class="circled">冯国臣<svg class="circle" viewBox="0 0 100 40" preserveAspectRatio="none"><ellipse cx="50" cy="20" rx="47" ry="16" fill="none" stroke="#a33636" stroke-width="2.2" stroke-linecap="round" transform="rotate(-5 50 20)"/></svg></span>。
<span class="ink-red">（红笔圈了两圈）</span>
（明天先去找他）` },
];

/* 每页再补几行，让纸面写满，别空着 */
const EXTRA = [
  ['作业：P38 习题 1–3', '下节课随堂测，提前看 4.1', '（ξ 在开区间内，别写成 [a,b]）'],
  ['作业：P53 3-6、3-8', '秩的几何意义：列空间的维数', '（明天带计算器）'],
  ['阅读：Unit 5 课文两遍', '生词本：10 个新词', '（听力原文在群里）'],
  ['作业：P89 4-7、4-8', '转动惯量单位：kg·m²', '（4-8 用平行轴）'],
  ['作业：P45 1-6 ~ 1-9', '第 18 题：先有理化', '（明天小测极限）'],
  ['周六：自习 / 洗衣服', '周日：休息，晚上复习', '（月考座位表周四发）'],
  ['作业：P102 5-4、5-8', '幂级数收敛半径 R = 1/ρ', '（下周讲傅里叶）'],
  ['作业：写一篇 150 词作文', '检查：时态、单复数、拼写', '（开头别用 I think）'],
  ['作业：P67 5-5、5-6', '相似 ⇔ 特征值相同（反之不成立）', '（5-5 用相似对角化）'],
  ['作业：无', '明天记得带钥匙！', '（钥匙挂回门后挂钩）'],
  ['作业：P121 9-2、9-4', '截痕法三句：定一个、看曲线、再组合', '（马鞍面要画鞍点）'],
  ['作业：P96 6-7、6-8', '动量是矢量，先规定正方向', '（6-8 用动量定理）'],
  ['作业：精听 Unit 5 一遍', '阅读：每天两篇，限时 15 分钟', '（错题标出转折词）'],
  ['作业：P70 2-3、2-5', '先分清“条件”与“联合”', '（树状图别省）'],
  ['作业：P79 7-7、7-8', '正定 ⇔ 所有特征值 > 0', '（配方法最后别忘换回）'],
  ['作业：实验报告正文 + 图表', '周四前打印，装订', '（借的书下周三到期）'],
  ['作业：P141 8-6、8-7', '极坐标面积元：r dr dθ', '（8-6 先画区域）'],
  ['作业：默写 10 个词', '错 3 个以上重抄', '（明天早读听写）'],
  ['（画了一只小猫）', '（还有一只更小的）', '（加油，考完吃火锅）'],
  ['（圈完又看了两遍，别记错）', '（明天 6 点前交给教务处）', '（钥匙在柜子里，别忘）'],
];
PAGES.forEach((p, i) => { p.body += '\n' + (EXTRA[i] || []).join('\n'); });

/* 再补一轮零碎笔记（第 1 页已经写满，不加） */
const EXTRA2 = [
  [],
  ['（秩的题先化阶梯）', '（计算器！）'],
  ['（单词卡片放书包）', '（睡前听 10 分钟）'],
  ['（轴画清楚）', '（单位别写错）'],
  ['（先通分再替换）', '（小测别慌）'],
  ['（周四看座位表）', '（周五交报告）'],
  ['（5-3 再算一遍）', '（别跳步）'],
  ['（模板默写一遍）', '（字写工整）'],
  ['（重根要小心）', '（5-2 重做）'],
  ['（快递别忘取）', '（充电宝周五还）'],
  ['（鞍点画出来）', '（截痕法）'],
  ['（先定正方向）', '（6-4 重做）'],
  ['（转折词圈出来）', '（每天两篇）'],
  ['（树状图）', '（分母别漏）'],
  ['（正定与特征值）', '（7-4 重做）', '（考前再看）'],
  ['（报告周四交）', '（书下周三到期）'],
  ['（8-6 画区域）', '（雅可比 r）'],
  ['（skeptical 最难）', '（默写三遍）'],
  ['（考完去打球）', '（别熬夜）', '（加油加油）'],
  ['（别慌，还能找回来）', '（先睡，明早再说）', '（闹钟 5:30）'],
];
PAGES.forEach((p, i) => { if (EXTRA2[i].length) p.body += '\n' + EXTRA2[i].join('\n'); });

let nbPage = 1;

function renderPage(n) {
  const p = PAGES[n - 1];
  $('#nbHead').textContent = p.head;
  // 每一行做一个很小的旋转/位移，像手写的，不是排版打印
  $('#nbText').innerHTML = p.body.split('\n').map((line, i) => {
    const rot = (((i * 37) % 9) - 4) * 0.09;
    const dx = (((i * 53) % 5) - 2) * 0.6;
    return `<div class="ln" style="transform:rotate(${rot.toFixed(2)}deg) translateX(${dx.toFixed(1)}px)">${line || '&nbsp;'}</div>`;
  }).join('');
  $('#nbDoodle').innerHTML = p.doodle || '';
  $('#nbNo').textContent = `— ${n} —`;
  $('#nbPos').textContent = `${n} / 20`;
  document.querySelectorAll('#nbThumbs button').forEach(b =>
    b.classList.toggle('cur', +b.textContent === n));
  if (n === 20 && !story.name) {
    story.name = true;
    markObj('name');
  }
}

let flipping = false;
function flipTo(n, dir) {
  if (flipping || n < 1 || n > 20 || n === nbPage) return;
  flipping = true;
  const base = $('#nbPageBase');

  // 第一段：把当前页翻到侧面（-90° / +90°）
  base.style.transition = 'transform .26s cubic-bezier(.45,.05,.55,.95), opacity .26s';
  base.style.transform = `perspective(1400px) rotateY(${dir > 0 ? -90 : 90}deg)`;
  base.style.opacity = '0.15';

  setTimeout(() => {
    nbPage = n;
    renderPage(n);
    // 第二段：新页从另一侧翻回来
    base.style.transition = 'none';
    base.style.transform = `perspective(1400px) rotateY(${dir > 0 ? 90 : -90}deg)`;
    base.style.opacity = '0.15';
    void base.offsetWidth;
    base.style.transition = 'transform .30s cubic-bezier(.2,.7,.3,1), opacity .30s';
    base.style.transform = 'perspective(1400px) rotateY(0deg)';
    base.style.opacity = '1';
    setTimeout(() => {
      base.style.transition = '';
      base.style.transform = '';
      base.style.opacity = '';
      flipping = false;
    }, 320);
  }, 270);
}

function initNotebook() {
  const thumbs = $('#nbThumbs');
  for (let i = 1; i <= 20; i++) {
    const b = document.createElement('button');
    b.textContent = i;
    b.onclick = () => flipTo(i, i > nbPage ? 1 : -1);
    thumbs.appendChild(b);
  }
  renderPage(1);
}

/* ============================== 学长对话 ============================== */
function makeSeniorPortrait() {
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 96);
  bg.addColorStop(0, '#1b2838'); bg.addColorStop(1, '#0c1219');
  g.fillStyle = bg; g.fillRect(0, 0, 96, 96);
  // 肩 / 连帽衫
  g.fillStyle = '#2f4f6f';
  g.beginPath(); g.moveTo(12, 96); g.quadraticCurveTo(14, 64, 48, 60);
  g.quadraticCurveTo(82, 64, 84, 96); g.closePath(); g.fill();
  g.fillStyle = '#1c3348';
  g.fillRect(36, 78, 24, 18);
  // 脖子
  g.fillStyle = '#bd8a67'; g.fillRect(40, 54, 16, 14);
  // 脸
  g.fillStyle = '#e7b995'; g.beginPath(); g.arc(48, 38, 21, 0, Math.PI * 2); g.fill();
  g.fillRect(29, 34, 38, 22);
  // 耳朵
  g.fillStyle = '#d3a27c'; g.fillRect(26, 35, 4, 9); g.fillRect(66, 35, 4, 9);
  // 头发
  g.fillStyle = '#1c1a1f';
  g.beginPath(); g.arc(48, 31, 23, Math.PI, 0); g.fill();
  g.fillRect(25, 29, 46, 8);
  g.fillRect(25, 30, 5, 18); g.fillRect(66, 30, 5, 18);
  g.fillStyle = '#38333d'; g.fillRect(34, 24, 18, 4);
  // 眼镜
  g.strokeStyle = '#0f1114'; g.lineWidth = 2.4;
  g.strokeRect(33, 33, 13, 11); g.strokeRect(50, 33, 13, 11);
  g.beginPath(); g.moveTo(46, 38); g.lineTo(50, 38); g.stroke();
  g.beginPath(); g.moveTo(33, 36); g.lineTo(27, 35); g.stroke();
  g.beginPath(); g.moveTo(63, 36); g.lineTo(69, 35); g.stroke();
  // 眼睛 / 眉毛 / 嘴
  g.fillStyle = '#14171b'; g.fillRect(38, 37, 3, 3); g.fillRect(55, 37, 3, 3);
  g.fillStyle = '#1c1a1f'; g.fillRect(35, 29, 9, 2); g.fillRect(52, 29, 9, 2);
  g.fillStyle = '#b57a62'; g.fillRect(44, 48, 8, 2);
  // 胸口证件
  g.fillStyle = '#3f6fbb'; g.fillRect(60, 72, 9, 16);
  g.fillStyle = '#f2f4f7'; g.fillRect(56, 80, 17, 14);
  g.fillStyle = '#3f6fbb'; g.fillRect(59, 84, 11, 2);
  // 金色边框
  g.strokeStyle = 'rgba(255,215,110,.65)'; g.lineWidth = 2; g.strokeRect(1, 1, 94, 94);
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1; g.strokeRect(3.5, 3.5, 89, 89);
  return c;
}
function makePlayerPortrait() {
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 96);
  bg.addColorStop(0, '#26303d'); bg.addColorStop(1, '#0e1218');
  g.fillStyle = bg; g.fillRect(0, 0, 96, 96);
  g.fillStyle = '#3c4653';
  g.beginPath(); g.moveTo(11, 96); g.quadraticCurveTo(15, 66, 48, 61);
  g.quadraticCurveTo(81, 66, 85, 96); g.closePath(); g.fill();
  g.fillStyle = '#2a313b'; g.fillRect(43, 60, 10, 12);
  g.fillStyle = '#e7b995'; g.beginPath(); g.arc(48, 39, 20, 0, Math.PI * 2); g.fill();
  g.fillRect(30, 36, 36, 20);
  g.fillStyle = '#20222a';
  g.beginPath(); g.arc(48, 33, 22, Math.PI, 0); g.fill();
  g.fillRect(26, 30, 44, 7);
  g.fillRect(26, 32, 4, 13); g.fillRect(66, 32, 4, 13);
  g.fillStyle = '#15171c'; g.fillRect(38, 40, 3, 3); g.fillRect(55, 40, 3, 3);
  g.fillStyle = '#b57a62'; g.fillRect(45, 51, 7, 2);
  g.strokeStyle = 'rgba(255,215,110,.65)'; g.lineWidth = 2; g.strokeRect(1, 1, 94, 94);
  g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1; g.strokeRect(3.5, 3.5, 89, 89);
  return c;
}

let seniorTalking = false;
function seniorTalk() {
  if (seniorTalking) return;
  if (!window.StoryUI || typeof StoryUI.talk !== 'function') {
    toast('对话界面还在加载，稍等一下再按 E。');
    return;
  }
  seniorTalking = true;
  document.body.classList.add('story-dlg-on');
  try { if (document.exitPointerLock) document.exitPointerLock(); } catch (e) { }
  const lines = [
    { who: 'you', text: '学长，能借一下计算机中心的卡吗？' },
    { who: 'npc', text: '计算机中心？今晚那边也上锁了。' },
    { who: 'you', text: '我们要进去拿个东西，很急。' },
    { who: 'npc', text: '卡我有。不过不在身上。' },
    { who: 'you', text: '在哪儿？' },
    { who: 'npc', text: '下午我在逸夫楼 305 帮冯老师搬卷子，卡可能落办公桌上了。' },
    { who: 'you', text: '逸夫楼？' },
    { who: 'npc', text: '嗯。今晚配电检修，走廊灯全灭。你有手电吗？' },
    { who: 'you', text: '有。' },
    { who: 'npc', text: '那就行。305 是冯老师的备课室，桌上有他的课表，别弄乱。' },
    { who: 'you', text: '你下午帮冯老师搬卷子？' },
    { who: 'npc', text: '搬了一摞去 306。他说是明天要用的。' },
    { who: 'you', text: '……明天要用的？' },
    { who: 'npc', text: '嗯。我没多问。' },
    { who: 'you', text: '好，我去拿卡。' }
  ];
  window.StoryUI.talk(lines, {
    npcPortrait: makeSeniorPortrait(),
    npcName: '学长 · 周航',
    tag: '16 号楼 · 另一间宿舍',
    playerName: '我',
    playerPortrait: makePlayerPortrait()
  }).then(function (v) {
    seniorTalking = false;
    document.body.classList.remove('story-dlg-on');
    if (v === 'cancel') return;
    toast('卡在逸夫楼 305。回地图，去逸夫楼。');
    setTimeout(function () {
      window.location.href = '/?story=1&night=1&seniorDone=1';
    }, 1100);
  });
}

/* 交互 */
function interact(id) {
  if (id === 'senior') { seniorTalk(); return; }
  if (id === 'whiteboard') {
    toast('白板上是校赛集训的笔记：图论、DP，还有周三 19:00 在逸夫楼 305 的集训。');
    return;
  }
  if (id === 'laptop') {
    toast('屏幕上是一道没写完的最短路。学长说，明天要交。');
    return;
  }
  if (id === 'door') {
    window.location.href = '/?story=1&night=1';
  }
}

/* 可交互点：按距离 + 朝向选最近的 */
const POIS = [
  { id: 'senior', x: SENIOR_POS.x, z: SENIOR_POS.z, r: 1.55, verb: '和学长说话' },
  { id: 'whiteboard', x: 1.52, z: -0.70, r: 1.20, verb: '看竞赛白板' },
  { id: 'laptop', x: 0.30, z: -0.82, r: 1.05, verb: '看学长的代码' },
  { id: 'door', x: 0.30, z: 3.14, r: 1.40, verb: '出门' },
];

function activePOI() {
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let best = null, bd = 1e9;
  for (const p of POIS) {
    const dx = p.x - px, dz = p.z - pz;
    const d = Math.hypot(dx, dz);
    if (d > p.r || d < 1e-4) continue;
    const dot = (dx / d) * fx + (dz / d) * fz;
    if (dot < 0.35) continue;
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}

function poiVerb(p) {
  return p.verb;
}

let lastPrompt = '';
function updatePrompt() {
  const el = $('#prompt');
  if (isUIOpen()) {
    if (lastPrompt) { lastPrompt = ''; el.classList.remove('on'); }
    return;
  }
  const p = activePOI();
  const text = p ? `<kbd>E</kbd>${poiVerb(p)}` : '';
  if (text !== lastPrompt) {
    lastPrompt = text;
    el.innerHTML = text;
    el.classList.toggle('on', !!p);
  }
}

addEventListener('keydown', e => {
  if (e.code === 'KeyE' && !isUIOpen()) {
    const p = activePOI();
    if (p) interact(p.id);
  }
});

/* 从按钮点击（用户手势）里直接锁鼠标，不用再点一次画面 */
function enterPlay() {
  dirty = true;
  if (window.matchMedia && matchMedia('(pointer:coarse)').matches) return;
  try {
    if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(function () { });
    }
  } catch (e) { }
}

let introStarted = false;
function startStory() {
  if (introStarted) return;
  introStarted = true;
  updateClock();
  closeOverlay('#intro');
  toast('学长还在改代码。走近他，按 E 说话。');
  enterPlay();
}
$('#btnIntro').onclick = startStory;
// 手机/触屏：click 偶尔被吃掉，pointerup 兜底
$('#btnIntro').addEventListener('pointerup', (e) => {
  e.preventDefault(); e.stopPropagation(); startStory();
}, true);
$('#nbClose').onclick = () => { closeOverlay('#notebook'); enterPlay(); };
$('#nbPrev').onclick = () => flipTo(Math.max(1, nbPage - 1), -1);
$('#nbNext').onclick = () => flipTo(Math.min(20, nbPage + 1), 1);
$('#openBook').onclick = () => openOverlay('#notebook');
$('#msgClose').onclick = () => {
  closeOverlay('#msg');
  phoneProp.visible = true;
  dirty = true;
  enterPlay();
};
$('#btnGoMap').onclick = () => { window.location.href = '/?story=1&night=1'; };
$('#btnReplay').onclick = () => location.reload();
window.__dormReady = true;
{
  const introBtn = $('#btnIntro');
  if (introBtn) { introBtn.disabled = false; introBtn.textContent = '推门进去'; }
}

// 调试：?nointro=1 跳过开场卡片
if (QS.has('nointro')) {
  closeOverlay('#intro');
  enterPlay();
}
if (QS.has('nb')) {
  openOverlay('#notebook');
  renderPage(Math.max(1, Math.min(20, +QS.get('nb') || 1)));
}

// 调试/验收口
window.__stage1 = { interact, story, get bag() { return backpack; }, get hand() { return hand; },
  renderPage, flipTo, activePOI,
  mobile: {
    move: (code, down) => { keys[code] = !!down; dirty = true; },
    moveAxis: (x, y) => { mobileAxis.x = clamp(x, -1, 1); mobileAxis.y = clamp(y, -1, 1); dirty = true; },
    look: (dx, dy) => { yaw -= dx * 0.0035; pitch = clamp(pitch - dy * 0.0035, -1.35, 1.35); dirty = true; },
    interact: () => { if (!isUIOpen()) { const p = activePOI(); if (p) interact(p.id); } }
  },
  setCam: (x, z, y = 0, p = 0) => { px = x; pz = z; yaw = y; pitch = p; dirty = true; } };

/* ============================== 主循环（静止不重绘） ============================== */
function update(dt) {
  if (isUIOpen()) return false;
  let fwd = 0, str = 0;
  if (keys.KeyW || keys.ArrowUp) fwd += 1;
  if (keys.KeyS || keys.ArrowDown) fwd -= 1;
  if (keys.KeyD || keys.ArrowRight) str += 1;
  if (keys.KeyA || keys.ArrowLeft) str -= 1;
  fwd += mobileAxis.y;
  str += mobileAxis.x;

  let moved = false;
  if (fwd || str) {
    const len = Math.hypot(fwd, str);
    fwd /= len; str /= len;
    const speed = (keys.ShiftLeft || keys.ShiftRight) ? 3.4 : 2.0;
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    const rx = Math.cos(yaw), rz = -Math.sin(yaw);
    px += (fx * fwd + rx * str) * speed * dt;
    pz += (fz * fwd + rz * str) * speed * dt;
    [px, pz] = collide(px, pz);
    moved = true;
  }

  camera.position.set(px, EYE, pz);
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  return moved;
}

/* 玩家走近时，学长的头会转过来看你 */
function updateSeniorHead() {
  const dx = px - SENIOR_POS.x, dz = pz - SENIOR_POS.z;
  const dist = Math.hypot(dx, dz);
  let target = 0;
  if (dist < 3.4) {
    target = Math.atan2(dx, dz) - senior.rotation.y;
    target = Math.max(-0.92, Math.min(0.92, target));
  }
  const d = target - seniorHead.rotation.y;
  if (Math.abs(d) > 0.003) {
    seniorHead.rotation.y += d * 0.18;
    dirty = true;
  }
}

let last = performance.now();
let booted = false;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  updatePrompt();
  const moved = update(dt);
  updateSeniorHead();

  // 柜门开合动画
  let doorMoving = false;
  for (const n of [1, 2, 3]) {
    const a = lockerAnim[n];
    if (a && a.t < 1) {
      a.t = Math.min(1, a.t + dt / 0.55);
      const e = 1 - Math.pow(1 - a.t, 3);
      lockerDoors[n].rotation.y = a.to * e;
      doorMoving = true;
    }
  }
  if (doorMoving) dirty = true;

  if (moved || dirty) {
    renderer.render(scene, camera);
    dirty = false;
    if (showStats) {
      document.getElementById('tip').textContent =
        `draw call ${renderer.info.render.calls} · 三角面 ${renderer.info.render.triangles} · 静止不重绘`;
    }
    if (!booted) {
      booted = true;
      document.getElementById('boot').classList.add('off');
    }
  }
}
requestAnimationFrame(tick);

/* 给后面接玩法留个口 */
window.__dorm = { scene, camera, renderer, blockers, senior, seniorTalk };
