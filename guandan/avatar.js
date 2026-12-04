/* 机器人形象：直接用服务器上躲猫猫那套体素小人（voxel.js，一行没改），
   只把它摆成坐姿——两条腿往前平放、两只胳膊往前伸到桌面上。
   头顶还要挂名牌和"叫地主 / 不出"的气泡。 */
import * as THREE from 'three';
import { buildVoxelFigure } from './voxel.js?v=11';

/* 体素小人的关键高度（格）：胯 9.5、肩 19.5、头顶 28.8，身高基准 28.8 */
const HIP_VOX = 9.5;
const SHOULDER_VOX = 19.5;
const TOP_VOX = 28.8;
const SEAT_Y = 0.46;          // 椅子座面高度

/* 名牌：一条圆角底 + 名字 + 「N 张」 */
function plateCanvas() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 72;
  return c;
}
function drawPlate(cv, name, count, accent, tag) {
  const g = cv.getContext('2d');
  const w = cv.width, h = cv.height, r = 16;
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(16,20,28,0.80)';
  g.beginPath();
  g.moveTo(r, 0); g.lineTo(w - r, 0); g.quadraticCurveTo(w, 0, w, r);
  g.lineTo(w, h - r); g.quadraticCurveTo(w, h, w - r, h);
  g.lineTo(r, h); g.quadraticCurveTo(0, h, 0, h - r);
  g.lineTo(0, r); g.quadraticCurveTo(0, 0, r, 0);
  g.fill();
  g.fillStyle = accent; g.fillRect(14, 15, 6, 42);
  g.textBaseline = 'middle';
  g.font = 'bold 27px "Microsoft YaHei", system-ui, sans-serif';
  g.fillStyle = '#eef2f7';
  g.fillText(name.slice(0, 7), 32, 24);
  g.font = 'bold 24px "Microsoft YaHei", system-ui, sans-serif';
  g.fillStyle = '#ffd76e';
  const sub = [];
  if (count >= 0) sub.push(count + ' 张');
  if (tag) sub.push(tag);
  g.fillText(sub.join(' · '), 32, 52);
}

export function makeAvatar({ name, look, accent, height = 0.95, tag = '' }) {
  const g = new THREE.Group();

  /* ── 体素小人 ── */
  const refs = buildVoxelFigure(look);
  const S = height / refs.height;
  const body = refs.root;
  body.scale.setScalar(S);

  // 坐姿：腿往前平放（绕胯转 90°），胳膊往前伸、缩到刚好搭在桌面上
  for (const { leg } of refs.legs) { leg.rotation.x = -Math.PI / 2; leg.scale.y = 0.90; }
  const shoulderY = SHOULDER_VOX * S;
  const armLen = 9 * S;                                   // 肩膀到手心
  const handY = 0.80 - (SEAT_Y - HIP_VOX * S);            // 桌面高度换算到模型坐标
  const drop = shoulderY - handY;
  const reach = 0.24;
  const need = Math.min(armLen, Math.hypot(drop, reach));
  for (const { arm } of refs.arms) {
    arm.rotation.x = -Math.atan2(reach, Math.max(0.02, drop));
    arm.scale.y = need / armLen;
  }
  body.position.y = SEAT_Y - HIP_VOX * S;
  g.add(body);

  /* ── 名牌 ── */
  const cv = plateCanvas();
  let curName = name, curCount = -1, curTag = tag;
  drawPlate(cv, curName, curCount, accent, curTag);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  /* ⚠ 名牌/气泡要抬到**发型顶上**再留半张牌的位置。
     头顶是 28.8 格，但丸子头到 32.7、帽子到 30.6，原来写 +0.075 会把「不叫/不出」
     直接埋进头发里。统一改成头顶往上 6 格。 */
  const plateY = (TOP_VOX + 6) * S + body.position.y;
  const plate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.40, 0.113),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  plate.position.set(0, plateY, 0.02);
  plate.renderOrder = 5;
  g.add(plate);

  /* ── 气泡：说话时把名牌顶掉，位置不打架 ── */
  const bcv = document.createElement('canvas');
  bcv.width = 256; bcv.height = 88;
  const btex = new THREE.CanvasTexture(bcv);
  btex.colorSpace = THREE.SRGBColorSpace;
  const bubble = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.145),
    new THREE.MeshBasicMaterial({ map: btex, transparent: true, depthWrite: false }));
  bubble.position.set(0, plateY, 0.02);
  bubble.renderOrder = 6;
  bubble.visible = false;
  g.add(bubble);

  function drawBubble(text) {
    const c = bcv.getContext('2d');
    c.clearRect(0, 0, 256, 88);
    const r = 22;
    c.fillStyle = 'rgba(255,252,244,0.96)';
    c.beginPath();
    c.moveTo(r, 4); c.lineTo(256 - r, 4); c.quadraticCurveTo(256, 4, 256, 4 + r);
    c.lineTo(256, 84 - r); c.quadraticCurveTo(256, 84, 256 - r, 84);
    c.lineTo(r, 84); c.quadraticCurveTo(0, 84, 0, 84 - r);
    c.lineTo(0, 4 + r); c.quadraticCurveTo(0, 4, r, 4);
    c.fill();
    c.fillStyle = '#232733';
    c.font = 'bold 36px "Microsoft YaHei", system-ui, sans-serif';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text.slice(0, 6), 128, 46);
    btex.needsUpdate = true;
  }

  return {
    group: g,
    plate,
    bubble,
    headY: plateY,
    faceCamera(pos) {
      plate.lookAt(pos);
      bubble.lookAt(pos);
    },
    /* 值没变就不重画贴图：每个视图都会调一次，白画会掉帧 */
    setCount(n) {
      if (n === curCount) return;
      curCount = n; drawPlate(cv, curName, curCount, accent, curTag); tex.needsUpdate = true;
    },
    setName(n) {
      if (n === curName) return;
      curName = n; drawPlate(cv, curName, curCount, accent, curTag); tex.needsUpdate = true;
    },
    setTag(t) {
      if (t === curTag) return;
      curTag = t; drawPlate(cv, curName, curCount, accent, curTag); tex.needsUpdate = true;
    },
    speak(text) {
      if (!text) { bubble.visible = false; plate.visible = true; return; }
      drawBubble(text);
      bubble.visible = true;
      plate.visible = false;
    },
  };
}
