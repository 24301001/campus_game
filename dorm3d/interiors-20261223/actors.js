(function(){const clamp=(n,a,b)=>Math.max(a,Math.min(n,b)), local={};
const campusOutfits = [
 {name:'绯红', top:'#b65547', trim:'#f0c58a', shirt:'#eee4cf', pants:'#3e5269', sole:'#d2c6b3', bag:'#805c47', cut:'zip', hair:'#42302a', hairShape:'sweep'},
 {name:'海军蓝', top:'#39576e', trim:'#e2ded1', shirt:'#f4eadd', pants:'#41444e', sole:'#c3baad', bag:'#60526c', cut:'knit', hair:'#2c2a2d', hairShape:'crop'},
 {name:'松绿', top:'#4c695a', trim:'#b99c70', shirt:'#e7ddc3', pants:'#595c47', sole:'#a3947c', bag:'#7a543c', cut:'field', cap:'#bc904d', hair:'#372b22', hairShape:'crop'},
 {name:'暖白', top:'#e1d5bb', trim:'#687681', shirt:'#fcf5df', pants:'#60534f', sole:'#cbbb9e', bag:'#55697a', cut:'varsity', hair:'#644430', hairShape:'waves'},
 {name:'牛仔夹克', top:'#496886', trim:'#cba482', shirt:'#eddfcf', pants:'#665d54', sole:'#ded1b6', bag:'#80564d', cut:'denim', hair:'#42332d', hairShape:'sweep'},
 {name:'连帽卫衣', top:'#7a5d87', trim:'#c7aece', shirt:'#f1d7c3', pants:'#484657', sole:'#f1e3cb', bag:'#738475', cut:'hood', hair:'#403338', hairShape:'waves'},
 {name:'针织开衫', top:'#a67355', trim:'#ecc8a4', shirt:'#f2e6cf', pants:'#4a5c52', sole:'#cab994', bag:'#7b4e39', cut:'cardigan', hair:'#52382d', hairShape:'waves'},
 {name:'学院衬衫', top:'#e0e7e3', trim:'#536779', shirt:'#f8ecdc', pants:'#4b536a', sole:'#cdc2b0', bag:'#855848', cut:'shirt', hair:'#352a27', hairShape:'sweep'},
 {name:'红马甲', top:'#a94643', trim:'#f0ce83', shirt:'#e9dec7', pants:'#4d5866', sole:'#c8bcaa', bag:'#725747', cut:'vest', hair:'#44322b', hairShape:'crop'},
];
const campusNPCs = [
 {name:'算法哥', place:'第九教学楼', site:[-37,1090], top:'#255d64', trim:'#dda656', shirt:'#fff0cf', pants:'#364354', sole:'#a8a496', bag:'#655540', cut:'tech', hue:'#71bda6', hair:'#2b2930', hairShape:'sweep', accessory:'glasses'},
 {name:'学霸姐', place:'逸夫教学楼', site:[309,949], top:'#f3dcc0', trim:'#ae5052', shirt:'#ffefd7', pants:'#384d62', sole:'#beab9b', bag:'#89574e', cut:'scholar', hue:'#d0a6d2', hair:'#503830', hairShape:'ponytail'},
 {name:'老丁', place:'南门', site:[-60,1130], top:'#2b3a5e', trim:'#d9b25c', shirt:'#eef0e6', pants:'#26314d', sole:'#3a4048', bag:'#2b3a5e', cut:'guard', hue:'#8fb4e8', hair:'#a8afb8', hairShape:'crop', accessory:'cap', accColor:'#222d4a'},
 {name:'食堂阿姨', place:'学生一食堂', site:[205,765], top:'#a35a50', trim:'#efe7d6', shirt:'#f6f0e2', pants:'#5a6570', sole:'#3a3f47', bag:'#efe7d6', cut:'canteen', hue:'#f0a94e', hair:'#3c302c', hairShape:'ponytail', accessory:'scarf', accColor:'#d9822b'},
];
const campusModels=[...campusOutfits,...campusNPCs];
const campusSprites=new Map();
const campusColors=new Map();
const CAMPUS_WALK_FRAMES=24,CAMPUS_RUN_START=4+CAMPUS_WALK_FRAMES;
const campusCats=[
 {id:'daju',name:'大橘',place:'学生一食堂',site:[205,737],range:9,hue:'#f0a94e',temper:2.9,cool:4000,
  plan:[['eat',7],['idle',3],['walk',4.5],['idle',2.5],['sleep',8],['idle',2.5]],
  fur:'#d98a3c',furL:'#f2ad5e',furD:'#a2601f',belly:'#f6e7d0',ear:'#e8a8a0',nose:'#c96f6a',eye:'#2b2a24',paw:'#f6e7d0',build:1.14,girth:1.08},
 {id:'guanzhang',name:'馆长',place:'图书馆',site:[178,886],range:5,hue:'#d7b8d9',temper:1.7,cool:8000,
  plan:[['sleep',10],['idle',4],['walk',3],['idle',3],['sleep',8]],
  fur:'#efe9dc',furL:'#fbf8f0',furD:'#bdb2a0',belly:'#fbf8f0',ear:'#e8a8a0',nose:'#c96f6a',eye:'#4a6a48',paw:'#fbf8f0',patch:'#4a4038',patch2:'#d98a3c',build:1.06,girth:1.0},
 {id:'zhima',name:'芝麻',place:'明湖',site:[99,888],range:6,hue:'#e8c96a',temper:2.1,cool:6000,
  plan:[['sleep',7],['idle',3.5],['walk',3.5],['idle',2.5],['eat',6],['idle',2.5],['sleep',7]],
  fur:'#3b3730',furL:'#585249',furD:'#221f1b',belly:'#4c4740',ear:'#7c5c58',nose:'#90706a',eye:'#d8c060',paw:'#4c4740',build:1.02,girth:.96},
 {id:'lihua',name:'狸花',place:'思源楼',site:[-57,910],range:12,hue:'#bfd0a0',temper:2.5,cool:5000,
  plan:[['walk',5],['idle',2.5],['walk',4.5],['idle',2],['walk',3.5],['sleep',7],['idle',2.5]],
  fur:'#8d826e',furL:'#ab9e86',furD:'#5f5646',belly:'#efe8da',ear:'#c09088',nose:'#b07a74',eye:'#4a6a48',paw:'#efe8da',stripe:'#463f34',build:1.08,girth:1.0}
];
const CAT_ACTS={idle:4,walk:12,sleep:4,eat:6,rub:6};
const catSprites=new Map();
// ===== 方块人渲染核心：搬自旧项目 pixel-3d/pixel-3d.js（微调：clothPattern 加 apron、导出 draw/fit/buildModel） =====
/* pixel-3d.js — 3D 像素小人查看器（我的世界画风）
   全部代码只在这个目录里；宿主引一个 <script> 就能用 local.Pixel3D。
   吃的输入是形象编辑器那 12 个字段的 look 配方（和 mp/look.js 同一份数据），
   给的是一块能按住拖动 360° 转体、滚轮缩放的方块人。 */
(() => {
  'use strict';
  const VERSION = "1.1.0";

  /* ---------- §1 颜色 ----------
     shade 的式子照抄 mp/look.js:14：高光往暖、阴影往冷。
     中性灰的加减在像素画里会让衣服发脏，两边共用同一条式子，
     同一个配方才不会在四视图里是暖的、在 3D 里是灰的。 */
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const hex = c => '#' + c.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  const shade = (h, k) => {
    const c = rgb(h);
    return hex(k >= 0
      ? [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k * 0.93, c[2] + (255 - c[2]) * k * 0.80]
      : [c[0] * (1 + k * 1.08), c[1] * (1 + k), c[2] * (1 + k * 0.86)]);
  };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  /* 收进 [-180, 180]。⚠️ 180 那端必须留着：写成 x>=180 归 -180 的话，
     转到正背面的最后一帧 wrap180(-180) 会变成 0 ⇒ 点"背面"人反而转回正面。 */
  const wrap180 = a => { const x = ((a % 360) + 360) % 360; return x > 180 ? x - 360 : x };
  const BLEED = 0.06;          // 每格外扩一点点：相邻像素块之间不留发丝缝
  const NONE = () => { };

  /* ---------- §2 look 配方规范化 ----------
     规则与 mp/look.js:17 的 norm 一致（8 个颜色 + 4 个枚举）。
     模块自带一份是为了这个文件夹能整体搬走；两边对同一配方的判定结果相同，
     不存在"谁的 norm 说了算"的分裂。 */
  const COLORS = ['skin', 'hairColor', 'eyeColor', 'cloth', 'clothAlt', 'pants', 'accColor', 'packColor'];
  const CHOICE = {
    hairStyle: ['short', 'mid', 'long', 'ponytail', 'bun', 'twintails'],
    eye: ['round', 'narrow', 'dot'],
    acc: ['none', 'glasses', 'cap', 'scarf', 'santa'],
    clothPattern: ['solid', 'stripe', 'apron']
  };
  const FALLBACK = { skin: '#e0ae87', hairStyle: 'short', hairColor: '#3c291f', eye: 'round', eyeColor: '#238d9a', cloth: '#f1f0ea', clothAlt: '#293944', clothPattern: 'stripe', pants: '#3d5274', acc: 'none', accColor: '#b67a56', packColor: '#b4552f' };
  function normLook(value) {
    const v = value && typeof value === 'object' ? value : {};
    const out = { ...FALLBACK };
    for (const k of COLORS) if (typeof v[k] === 'string' && /^#[0-9a-f]{6}$/i.test(v[k])) out[k] = v[k].toLowerCase();
    for (const k in CHOICE) if (CHOICE[k].includes(v[k])) out[k] = v[k];
    return out;
  }

  /* ---------- §3 调色板（档位与 mp/look.js:81 的 C 一致）----------
     鞋色/书包色沿用地图 A2 同款，转过去再转回来还是同一个人。 */
  function palette(v) {
    return {
      skin: v.skin, skinL: shade(v.skin, .14), skinD: shade(v.skin, -.20), skinD2: shade(v.skin, -.36),
      hair: v.hairColor, hairL: shade(v.hairColor, .22), hairM: shade(v.hairColor, -.15), hairXL: shade(v.hairColor, .42), hairD: shade(v.hairColor, -.34),
      coat: v.cloth, coatL: shade(v.cloth, .20), coatD: shade(v.cloth, -.26),
      alt: v.clothAlt, altD: shade(v.clothAlt, -.20),
      pant: v.pants, pantL: shade(v.pants, .18), pantD: shade(v.pants, -.23),
      shoe: '#26282e', shoeL: '#454a54',
      eye: v.eyeColor,
      /* 书包现在是配方里的一个字段（packColor）。默认值仍是地图 A2 那只书包的 #b4552f；
         高光/暗部改由 shade 现算 —— 原来写死的 #d1704a / #8a3f22 与算出来的
         #c2724d / #854125 差不到 5%，换来的是"染成什么书包就是什么明暗"。 */
      pack: v.packColor, packL: shade(v.packColor, .18), packD: shade(v.packColor, -.24),
      tie: shade(v.cloth, .30),
      acc: v.accColor, accL: shade(v.accColor, .16), accD: shade(v.accColor, -.22)
    };
  }

  /* ---------- §4 体素坐标与盒子
     x 向右、y 向上、z 朝镜头（正面 = +z）。1 体素 = 贴图上 1 格。
     身高 28.8：腿 9.5 + 躯干 10 + 颈 1.3 + 头 8 ⇒ 3.6 头身，和四视图那套
     （头 7 行 / 全身 26 行 = 3.7）是同一种人。手臂各 3 宽贴在躯干两侧，
     肩宽 14 = 躯干 8 的 1.75 倍，正好对上四视图"躯干 9 列 + 袖子各 2 列"。

     ⚠️ 这套尺寸是刻意留缝的：颈那 1.3 行空档是为了让围巾能套上脖子而不和
        头/躯干的方块互相插入。两个盒子一旦互相插入，画家算法就没法稳定排序，
        转到某些角度会看到头发从手臂里翻出来。现在所有盒子要么分开、要么恰好
        共面相邻，而相邻那两面里总有一面不带贴图（见 §5 的 NONE 位）。 */
  /* 11-25 新头：10 宽 × 10 深 × 9 高（旧版是 8×8×8）。
     尺寸和 mp/look.js 的 HW=10 / HH=9 对齐，贴图行号 0..3 发顶、4..7 脸、8 下巴。 */
  const HEAD_BOT = 20.8, HEAD_TOP = 29.8, TORSO_TOP = 19.5, TORSO_BOT = 9.5;
  const box = (kind, x, y, z, w, h, d) => ({ kind, x, y, z, w, h, d });

  /* 面定义：O = (u=0,v=0) 那个角点，Au/Av = 每走 1 体素的方向（Av 恒朝下 ⇒ 第 0 行是顶行）。
     贴图列表头约定：front/back = 正对着这张脸的人看到的左右；side = "朝左站"的侧脸像
     （第 0 列是鼻尖那侧）。-X 面按这个约定看过去人变成朝右转，所以标 flip。 */
  const FACES = [
    { id: 'front', n: [0, 0, 1], O: b => [b.x, b.y + b.h, b.z + b.d], Au: [1, 0, 0], Av: [0, -1, 0], nu: b => b.w, nv: b => b.h },
    { id: 'back', n: [0, 0, -1], O: b => [b.x + b.w, b.y + b.h, b.z], Au: [-1, 0, 0], Av: [0, -1, 0], nu: b => b.w, nv: b => b.h },
    { id: 'right', n: [1, 0, 0], O: b => [b.x + b.w, b.y + b.h, b.z + b.d], Au: [0, 0, -1], Av: [0, -1, 0], nu: b => b.d, nv: b => b.h },
    { id: 'left', n: [-1, 0, 0], O: b => [b.x, b.y + b.h, b.z], Au: [0, 0, 1], Av: [0, -1, 0], nu: b => b.d, nv: b => b.h, flip: true },
    { id: 'top', n: [0, 1, 0], O: b => [b.x, b.y + b.h, b.z], Au: [1, 0, 0], Av: [0, 0, 1], nu: b => b.w, nv: b => b.d },
    { id: 'bottom', n: [0, -1, 0], O: b => [b.x, b.y, b.z], Au: [1, 0, 0], Av: [0, 0, 1], nu: b => b.w, nv: b => b.d }
  ];

  /* ---------- §5 面贴图：每个面产出一串 [u, v, w, h, 颜色]
     行号口径全部对齐 mp/look.js 的 headFront/headSide/headBack：
     头 8 行里第 0..1 行是发顶/刘海，第 2..6 行是脸（FACE=5），
     眼睛第 4 行（EY = HY+4），嘴第 5 行，下颌第 6 行，第 7 行是颈。
     每个生成器都按传进来的 (nu,nv) 铺，不写死 8 —— 侧面的宽是"厚度"，
     躯干侧面只有 4 格，写死 8 会画到隔壁面去。 */
  function texSet(v, C) {
    const put = (t, x, y, w, h, c) => { if (c && w > 0 && h > 0) t.push([x, y, w, h, c]) };

    /* 11-25 新头：10 格脸，左眼列 2..3、右眼列 6..7，中间隔 2 格皮肤。
       每只眼 2×2：上排两格虹膜（外侧提亮），下排外侧纯白高光、内侧压暗瞳孔。
       行号由 headFront 传进来（6 = 上排、7 = 下排），和 mp/look.js 的 EY 对齐。 */
    function eyes(t, row) {
      const hi = shade(C.eye, .18), lo = shade(C.eye, -.22);
      put(t, 2, row, 1, 1, hi); put(t, 3, row, 1, 1, C.eye);
      put(t, 2, row + 1, 1, 1, '#ffffff'); put(t, 3, row + 1, 1, 1, lo);
      put(t, 6, row, 1, 1, C.eye); put(t, 7, row, 1, 1, hi);
      put(t, 6, row + 1, 1, 1, lo); put(t, 7, row + 1, 1, 1, '#ffffff');
    }
    /* 发顶 = 4 行色块阵（同 mp/look.js 的 hairMass）：第 0..1 行 8 格、第 2..3 行 10 格。
       3D 贴图不能留透明（留空会透出盒子背面），最外侧那两格用深色补齐，读成收窄的轮廓。 */
    function hairMass(t, W) {
      const T = [C.hairD, C.hairM, C.hair, C.hairL, C.hairXL];
      const top = [4, 3, 3, 2], low = [3, 2, 1, 2, 0];
      put(t, 0, 0, 1, 2, T[0]); put(t, W - 1, 0, 1, 2, T[0]);
      for (let pc = 0; pc < 4; pc++) put(t, 1 + pc * 2, 0, 2, 2, T[top[pc]]);
      for (let pc = 0; pc < 5; pc++) put(t, pc * 2, 2, 2, 2, T[low[pc]]);
      put(t, 2, 1, 1, 1, T[4]);
      put(t, 6, 0, 1, 1, T[3]);
      put(t, 1, 3, 1, 1, T[0]);
      put(t, 7, 2, 1, 2, T[0]);
    }

    function headFront(v2, C2, t, W, H) {
      hairMass(t, W);
      /* 脸：列 1..8，第 4..7 行；列 0 / 9 是左右鬓发。 */
      put(t, 1, 4, 8, 4, C.skin);
      put(t, 0, 4, 1, 4, C.hairL);
      put(t, 0, 6, 1, 1, C.hairM);
      put(t, 9, 4, 1, 4, C.hairD);
      put(t, 1, 6, 1, 1, C.skinL);
      put(t, 8, 6, 1, 1, C.skinD);
      /* 第 4、5 行是刘海，整宽铺发色；左眼外上方空 1 格脸色做非齐刘海。 */
      put(t, 0, 4, 10, 1, C.hair);
      put(t, 0, 4, 2, 1, C.hairL);
      put(t, 3, 4, 2, 1, C.hairL);
      put(t, 6, 4, 2, 1, C.hairM);
      put(t, 9, 4, 1, 1, C.hairD);
      put(t, 0, 5, 10, 1, C.hair);
      put(t, 0, 5, 2, 1, C.hairM);
      put(t, 2, 5, 2, 1, C.hairL);
      put(t, 4, 5, 1, 1, C.hairM);
      put(t, 5, 5, 2, 1, C.hair);
      put(t, 7, 5, 2, 1, C.hairD);
      put(t, 3, 5, 1, 1, '#4a4650');                  // 左眼上方眉块
      put(t, 6, 5, 1, 1, '#4a4650');                  // 右眼上方眉块
      put(t, 2, 5, 1, 1, C.skin);                     // 非齐刘海：空 1 格脸色
      put(t, 1, 8, 8, 1, C.skin);                     // 第 8 行：整条下巴是皮肤（辫子只挂在脑后）
      if (v.acc === 'glasses') {
        /* 上沿横贯脸宽，左右外框贴脸缘，鼻梁压在两眼之间；不画下沿（会糊住眼睛）。
           新眼的 2×2 上排在行 6，镜框上沿落在行 5。 */
        const gt = 5;
        put(t, 0, gt, 10, 1, C.acc);
        put(t, 2, gt + 1, 1, 1, C.acc);
        put(t, 5, gt + 1, 1, 1, C.acc);
        put(t, 9, gt + 1, 1, 1, C.acc);
      }
      eyes(t, 6);                                     // 眼睛必须最后画：镜框不能盖住它
    }
    /* 侧脸像：前面 6 列是脸，后 4 列是头发；刘海两行压住额头。
       鼻子 / 下巴不再单独画——新 2D 头就是方块轮廓，侧脸只保留受光边。 */
    function headSide(v2, C2, t, W, H) {
      hairMass(t, W);
      put(t, 0, 4, 6, 4, C.skin);                     // 前侧脸 6 格
      put(t, 6, 4, 4, 4, C.hair);                     // 后脑 4 格
      put(t, 6, 4, 1, 4, C.hairL);
      put(t, 9, 4, 1, 4, C.hairD);
      put(t, 8, 5, 2, 1, C.hairM);
      put(t, 0, 4, 6, 2, C.hair);                     // 刘海压前 6 格两行
      put(t, 0, 4, 2, 1, C.hairL);
      put(t, 0, 5, 2, 1, C.hairM);
      put(t, 2, 5, 1, 1, C.skin);                     // 非齐缺口
      put(t, 3, 5, 1, 1, '#4a4650');                  // 眉块
      put(t, 0, 6, 1, 1, C.skinL);                    // 前脸受光
      put(t, 0, 8, 6, 1, C.skin);                     // 第 8 行：前侧整段脸
      put(t, 6, 8, 4, 1, C.hair);
      if (v.acc === 'glasses') {
        const gt = 5;
        put(t, 0, gt, 3, 1, C.acc);
        put(t, 0, gt + 1, 1, 1, C.acc);
        put(t, 2, gt, 8, 1, C.accD);                  // 镜腿横过太阳穴
      }
      /* 侧面不画眼睛：3D 里侧面是实体平面，转体时正面的 2×2 眼一直可见；
         再画一只侧眼会读成"三只眼"（旧版实测结论，2D 侧视那只眼不适用于 3D）。 */
    }
    function headBack(v2, C2, t, W, H) {
      hairMass(t, W);
      put(t, 0, 4, 10, 4, C.hair);
      put(t, 0, 4, 1, 4, C.hairL);
      put(t, 9, 4, 1, 4, C.hairD);
      put(t, 2, 5, 3, 1, C.hairM);                    // 后脑暗块
      put(t, 3, 6, 2, 1, C.hairL);                    // 发旋小高光
      put(t, 1, 8, 8, 1, C.hair);                     // 第 8 行收到脖子
      put(t, 1, 8, 1, 1, C.hairL);
      put(t, 8, 8, 1, 1, C.hairD);
      /* 镜腿只到脑袋左右两角那两格：横贯后脑的那是一条头带，不是眼镜。 */
      if (v.acc === 'glasses') { put(t, 0, 5, 2, 1, C.accD); put(t, 8, 5, 2, 1, C.accD) }
    }
    function headTop(v2, C2, t, W, D) {
      put(t, 0, 0, W, D, C.hair);
      put(t, 0, 0, W, 2, C.hairD);                    // 靠后脑那两行压暗（顶光下的弧度）
      put(t, 2, D - 3, W - 4, 2, C.hairL);            // 发旋在靠前那侧
    }

    /* 躯干：肩顶受光 → 胸 → 胸腰分界 → 衣摆；正面有前襟和口袋线，背面有背带压肩。
       条纹按两行一切换 cloth/clothAlt（和四视图的横条纹同一节奏）。 */
    function torsoFace(face) {
      return (v2, C2, t, W, H) => {
        const stripe = v.clothPattern === 'stripe';
        put(t, 0, 0, W, 1, C.coatL);
        for (let r = 1; r < H - 1; r++) put(t, 0, r, W, 1, (stripe && ((r / 2 | 0) % 2 === 1)) ? C.alt : C.coat);
        put(t, 0, H - 1, W, 1, C.coatD);
        put(t, 0, 1, 1, H - 2, stripe ? C.altD : C.coatL);
        put(t, W - 1, 1, 1, H - 2, C.coatD);
        if (H > 6) put(t, 0, 4, W, 1, 'rgba(0,0,0,.13)');
        if (v.clothPattern === 'apron') {
          /* 校园版新增：围裙（食堂阿姨）。正面白围裙 + 两条肩带 + 口袋线，侧面只让出靠前两列，
             背面是腰后系带。底下的 coat 行照旧画（那是围裙下面的上衣）。 */
          if (face === 'front') {
            put(t, 1, 2, W - 2, H - 2, C.alt);
            put(t, 1, 2, W - 2, 1, shade(C.alt, .10));
            put(t, 1, H - 1, W - 2, 1, C.altD);
            put(t, 2, 0, 1, 2, C.alt); put(t, W - 3, 0, 1, 2, C.alt);
            put(t, 2, H - 4, W - 4, 1, C.altD);
          } else if (face === 'side') {
            const w = Math.max(1, W - 2);
            put(t, 0, 3, w, H - 3, C.alt);
            put(t, 0, 3, w, 1, shade(C.alt, .10));
            put(t, 0, H - 1, w, 1, C.altD);
          } else {
            put(t, 0, H - 4, W, 1, C.alt); put(t, 0, H - 4, W, 1, C.altD);
          }
        } else if (face === 'front' && W >= 6) {
          put(t, W >> 1, 1, 1, H - 2, C.coatD);                                // 前襟
          put(t, 1, H - 3, 2, 1, C.coatD); put(t, W - 3, H - 3, 2, 1, C.coatD); // 口袋线（关于中线镜像）
        } else if (face === 'back' && W >= 6) {
          put(t, 1, 0, 1, 2, C.packD); put(t, W - 2, 0, 1, 2, C.packD);         // 背带压肩
        }
      };
    }
    const torsoTop = (v2, C2, t, W, D) => { put(t, 0, 0, W, D, C.coatL); put(t, 0, 0, W, 1, shade(C.coatL, .12)) };

    /* 手臂：袖子（条纹跟躯干同一节奏）+ 袖口压暗 + 底下两行是手 */
    function armFace(v2, C2, t, W, H) {
      const stripe = v.clothPattern === 'stripe';
      for (let r = 0; r < H - 2; r++) put(t, 0, r, W, 1, (stripe && ((r / 2 | 0) % 2 === 1)) ? C.alt : C.coat);
      put(t, 0, H - 3, W, 1, C.coatD);
      put(t, 0, H - 2, W, 1, C.skin);
      put(t, 0, H - 1, W, 1, C.skinD);
    }
    /* 腿：裤子到底，最后两行鞋（鞋面那行受光）。顶面不画 —— 和躯干底面共面，画了会打架。 */
    function legFace(v2, C2, t, W, H) {
      put(t, 0, 0, W, H - 2, C.pant);
      put(t, 0, H - 3, W, 1, C.pantD);
      put(t, 0, H - 2, W, 1, C.shoeL);
      put(t, 0, H - 1, W, 1, C.shoe);
    }
    /* 附加块（书包/帽子/围巾/发束/扎带）三段：顶行受光、中间主色、底行压暗。
       ⚠️ 矮块（帽壳 1.8 / 围巾 1.1）不能再按"整行"分：三条各占 1 行的话，后画的
          暗行会把主色整个盖掉，配饰染色等于没染。按高度切比例，主色保证有活着的一带。 */
    const slab = (light, base, dark) => (v2, C2, t, W, H) => {
      if (H >= 3) { put(t, 0, 0, W, 1, light); put(t, 0, 1, W, H - 2, base); put(t, 0, H - 1, W, 1, dark); return }
      const top = Math.max(.34, H * .28), bot = Math.max(.3, H * .24);
      put(t, 0, 0, W, top, light);
      put(t, 0, top, W, Math.max(.18, H - top - bot), base);
      put(t, 0, H - bot, W, bot, dark);
    };
    const fill = c => (v2, C2, t, W, H) => { put(t, 0, 0, W, H, c) };
    const wrap = (face, top, bottom) => ({ front: face, back: face, side: face, top: top || face, bottom: bottom || NONE });

    return {
      head: { front: headFront, back: headBack, side: headSide, top: headTop, bottom: fill(C.skinD2) },
      torso: { front: torsoFace('front'), back: torsoFace('back'), side: torsoFace('side'), top: torsoTop, bottom: fill(C.pantD) },
      arm: wrap(armFace, fill(C.coatL), fill(C.skinD)),
      leg: wrap(legFace, NONE, fill(C.shoe)),
      neck: wrap(slab(C.skinL, C.skin, C.skinD), NONE, NONE),
      pack: wrap(slab(C.packL, C.pack, C.packD), slab(C.packL, C.pack, C.packD), NONE),
      fleece: wrap(slab('#fffdf3','#fff7e7','#ccdae3'),fill('#fffdf3'),fill('#adbfce')),
      berry: wrap(slab('#ff5146','#da233d','#af1731'),fill('#f23742'),fill('#961631')),
      acc: wrap(slab(C.accL, C.acc, C.accD), slab(C.accL, C.acc, C.accD), NONE),
      hair: wrap(slab(C.hairL, C.hair, C.hairD), fill(C.hair), NONE),
      tie: wrap(fill(C.tie), fill(C.tie), NONE)
    };
  }

  /* ---------- §6 装配：配方 → 盒子清单
     发型和配饰全部用实心方块，不做半透明片：半透明面在同深度里没法稳定排序，
     转体时就会闪。只有眼镜例外（它只有几根线宽，做成方块会糊脸），
     走 §5 的贴图路线：正面镜框 + 两侧镜腿 + 后脑一段。 */
  function buildModel(v) {
    const C = palette(v), tex = texSet(v, C);
    const B = [];
    const add = b => { b.tex = tex[b.kind]; B.push(b) };

    add(box('head', -5, HEAD_BOT, -5, 10, HEAD_TOP - HEAD_BOT, 10));
    /* 颈：4 宽 × 10 深（与脑袋同进深）。⚠️ 深度必须铺满 10 —— 比头浅的话，
       从侧面看脑袋底下会透出背景，像下巴掉了一块。
       宽度仍然只有 4，正面才读得出"脖子"而不是脑袋直接插在身体上。 */
    add(box('neck', -2, TORSO_TOP, -5, 4, HEAD_BOT - TORSO_TOP, 10));
    add(box('torso', -4, TORSO_BOT, -2, 8, TORSO_TOP - TORSO_BOT, 4));
    add(box('arm', -7, 10.5, -1.5, 3, 9, 3));
    add(box('arm', 4, 10.5, -1.5, 3, 9, 3));
    add(box('leg', -3.5, 0, -1.5, 3, TORSO_BOT, 3));
    add(box('leg', 0.5, 0, -1.5, 3, TORSO_BOT, 3));
    add(box('pack', -3, 12, -4, 6, 6, 2));          // 书包常驻：转到背面有东西读，才确认是同一个人在转

    /* 发型。束点全部落在头顶正中或耳后，和四视图口径一致
       （马尾正面只有束根那一小截 + 脑袋两侧各露一点边）。
       ⚠️ 垂下来的发束一律落在脑袋**侧面靠后**那一档（z ≤ -2.2）：挂到胸前就成"两缕头发糊脸"，
          贴到手臂那一列（x -7..-4、z -1.5..1.5）上又会和袖子互相插入 —— 一旦插入，
          画家算法在某个角度就会让头发从手臂里翻出来。 */
    if (v.hairStyle === 'mid' || v.hairStyle === 'long') {
      /* 中发/长发＝脑后**一根**辫子：中发短、长发长；头顶和短发完全一样。
         辫子挂在后脑中线（z=-6.4，头后 1.4 格），末端再压一小段发尾。 */
      const len = v.hairStyle === 'long' ? 12 : 7;
      add(box('hair', -1.2, HEAD_BOT - len, -6.4, 2.4, len, 1.4));
      add(box('hair', -1.0, HEAD_BOT - len - 1.2, -6.2, 2.0, 1.2, 1.2));
    }
    if (v.hairStyle === 'ponytail') {
      /* 束根压在头顶后沿，帽壳也坐在那一档 ⇒ 戴上帽子就不画束根，只留垂下来的辫子
         （辫子整段在帽壳后缘 z=-4.5 之外，转体时不会和帽子互相插入）。 */
      if (v.acc !== 'cap' && v.acc !== 'santa') add(box('tie', -1.7, 29.0, -6.6, 3.4, 1.6, 1.35));
      add(box('hair', -1.5, 23.4, -7.6, 3.0, 5.6, 1.6));
      add(box('hair', -1.2, 18.4, -7.3, 2.4, 5.0, 1.2));                        // 第二段垂到肩胛（和上一段首尾相接）
      add(box('hair', -1.1, 15.8, -7.0, 2.2, 2.6, 1.0));                        // 发梢
    }
    if (v.hairStyle === 'bun') {
      /* 丸子头是整个造型都在头顶上方的，和帽子占同一块地方 ⇒ 戴帽就收掉丸子，
         不然两者重叠 0.9 格，画家算法转到某些角度会看到发髻从帽子里翻出来。 */
      if (v.acc !== 'cap' && v.acc !== 'santa') {
        add(box('tie', -2.8, HEAD_TOP, -2.8, 5.6, 0.9, 5.6));                    // 扎带把球和发顶切开
        add(box('hair', -2.4, HEAD_TOP + 0.9, -2.4, 4.8, 3.0, 4.8));             // 球坐在扎带上
      }
    }
    if (v.hairStyle === 'twintails') {
      /* 双马尾扎在**脑后两侧**：束点落在耳后上方（y 25.2..26.7），两束贴着脑袋侧面往下垂，
         整块落在 z -4..-2 这一档（和书包同一进深）。从背面看两束正好接在后脑那片发的左右
         两个角上，读得出是一个整体；从侧面看是后脑垂下来的头发，不再糊在脸前面。
         ⚠️ x 收到 ±4 为止（贴着脑袋侧面的那一列），垂下的部分在书包（x -3..3）和
            手臂（z -1.5..1.5）之外，谁也不插谁。 */
      for (const s of [-1, 1]) {
        const xo = s < 0 ? -7.2 : 5.0;
        add(box('tie', xo, 26.2, -5.0, 2.2, 1.5, 2.0));                          // 扎带（耳后）
        add(box('hair', xo, 17.4, -5.0, 2.2, 8.8, 2.0));                         // 发束
        add(box('hair', xo + 0.2, 14.6, -4.8, 1.8, 2.8, 1.6));                   // 发梢
      }
    }

    if(v.acc==='santa'){
      const piece=(kind,x,y,z,w,h,d)=>add(box(kind,x,HEAD_TOP+y,z,w,h,d));
      piece('fleece',-5.65,0,-5.65,11.3,1.85,11.3);
      piece('berry',-5,1.85,-5,10,2.1,10);
      piece('berry',-4.1,3.95,-4,8.4,1.8,8.1);
      piece('berry',-2.7,5.75,-3,7.2,1.45,6);
      piece('berry',-.9,7.2,-1.9,6.8,1.3,4);
      piece('berry',4.5,5.75,-1.4,2.7,1.45,3.3);
      piece('berry',6,4.25,-.9,1.9,1.5,2.3);
      piece('fleece',5.65,1.65,-1.1,2.8,2.6,2.9);
    }
    if (v.acc === 'cap') {
      add(box('acc', -5.5, HEAD_TOP, -5.5, 11.0, 1.8, 11.0));                      // 帽身坐在头顶
      add(box('acc', -5.5, HEAD_TOP - 0.4, 5.5, 11.0, 0.9, 3.0));                  // 帽檐朝前，压在发际线那一档，不占额头行
    }
    if (v.acc === 'scarf') {
      /* 围巾套在那 1.3 行的颈空档里，四片围成一圈，全部贴在颈盒（4 宽 × 8 深）的外侧，
         谁也不插进谁 —— 插入会让画家算法在某个角度突然翻面。 */
      const y = 19.6, h = 1.1;
      add(box('acc', -2.4, y, 5.0, 4.8, h, 0.9));                                 // 喉结前那一圈
      /* 后颈那一圈：中长发/长发的后发帘就挂在这块地方（z 到 -5.0），再塞一片必然互相插入。
         头发本来也把它整个盖住 ⇒ 有后发帘时干脆不生成这一片。 */
      if (v.hairStyle !== 'mid' && v.hairStyle !== 'long') add(box('acc', -2.4, y, -5.9, 4.8, h, 0.9));
      add(box('acc', -2.9, y, -5, 0.9, h, 10));                                   // 左/右两片
      add(box('acc', 2.0, y, -5, 0.9, h, 10));
      add(box('acc', 0.6, 14.6, 5.05, 2.2, 5.0, 0.7));                            // 从前襟垂下来的巾尾
    }

    /* 包围盒：取景、旋转中心、会不会被画布切掉，全部由它算 */
    let minX = 9, maxX = -9, minY = 99, maxY = -99, minZ = 9, maxZ = -9;
    for (const b of B) {
      minX = Math.min(minX, b.x); maxX = Math.max(maxX, b.x + b.w);
      minY = Math.min(minY, b.y); maxY = Math.max(maxY, b.y + b.h);
      minZ = Math.min(minZ, b.z); maxZ = Math.max(maxZ, b.z + b.d);
    }
    return { boxes: B, look: v, C, minY, maxY, centerY: (minY + maxY) / 2, spanY: maxY - minY, spanH: 2 * Math.max(maxX - minX, maxZ - minZ) };
  }

  /* ---------- §7 渲染：正交投影 + 相机固定光 + 画家算法
     光固定在相机空间（左上前方）：模型转 ⇒ 各面明度跟着换，这是"转起来了"
     读得出来的关键（我的世界物品栏里的小人也是这个做法）。
     正交投影下轴对齐面的投影必是平行四边形 ⇒ 一次 setTransform 把整个
     "贴图坐标系"铺上去，每格 1 次 fillRect，比逐格算投影便宜且硬边。 */
  const LIGHT = (() => { const l = [-0.34, 0.86, 0.38], m = Math.hypot(l[0], l[1], l[2]); return l.map(x => x / m) })();
  const faceLight = n => clamp(-0.06 + 0.32 * (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]), -0.30, 0.22);
  const FACE_KEY = { front: 'front', back: 'back', right: 'side', left: 'side', top: 'top', bottom: 'bottom' };

  function draw(ctx, model, o) {
    const yaw = o.yaw * Math.PI / 180, pitch = o.pitch * Math.PI / 180;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const rot = (x, y, z) => {
      const rx = x * cy + z * sy, rz = -x * sy + z * cy;
      return [rx, y * cp - rz * sp, y * sp + rz * cp];
    };
    const S = o.scale, ox = o.cx, oy = o.cy, mid = model.centerY;
    const pt = p => { const r = rot(p[0], p[1] - mid, p[2]); return [ox + r[0] * S, oy - r[1] * S] };

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, o.W, o.H);
    ctx.imageSmoothingEnabled = false;

    /* 接地影：贴在 y=0 的水平"像素椭圆"，永远第一个画（方块都在它上面，
       所以任何俯角下画家顺序都对）。pitch=0 时它退化成一条线 ⇒ 默认给 12° 俯角。
       半径取 model.shadowR / shadowZ（默认 6.5 / 4.5 = 小人脚下一圈）；
       猫这种长条身子要自己报一个大一圈的数，否则影子和身子对不上。 */
    const shR = model.shadowR || 6.5, shZ = model.shadowZ || 4.5;
    ctx.fillStyle = '#0e121c';
    ctx.globalAlpha = o.shadow === undefined ? 0.32 : o.shadow;
    for (let row = -Math.ceil(shZ); row <= Math.ceil(shZ); row++) {
      const q = 1 - (row * row) / (shZ * shZ);
      if (q <= 0) continue;
      const dx = Math.round(shR * Math.sqrt(q));
      const A = pt([-dx - 0.5, 0.02, row - 0.5]), B2 = pt([dx + 0.5, 0.02, row - 0.5]), C2 = pt([-dx - 0.5, 0.02, row + 0.5]);
      ctx.setTransform(B2[0] - A[0], B2[1] - A[1], C2[0] - A[0], C2[1] - A[1], A[0], A[1]);
      ctx.fillRect(0, 0, 1, 1);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;

    /* 收集可见面：背面剔除（法线转完 z≤0 一律不要），深度取四角均值。
       校园版扩展：盒子可选 rot（绕 x 轴转，弧度）+ piv([关节y, 关节z]) —— 四肢挂在肩/髋上摆动。 */
    const quads = [];
    for (let bi = 0; bi < model.boxes.length; bi++) {
      const b = model.boxes[bi];
      const brot = b.rot || 0, bc = Math.cos(brot), bs = Math.sin(brot), bp = b.piv || [0, 0];
      const tp = brot ? (p => [p[0], bp[0] + (p[1] - bp[0]) * bc - (p[2] - bp[1]) * bs, bp[1] + (p[1] - bp[0]) * bs + (p[2] - bp[1]) * bc]) : (p => p);
      const tn = brot ? (v => [v[0], v[1] * bc - v[2] * bs, v[1] * bs + v[2] * bc]) : (v => v);
      for (const f of FACES) {
        const vn = tn(f.n);
        const n = rot(vn[0], vn[1], vn[2]);
        if (n[2] <= 0.0001) continue;
        const nu = f.nu(b), nv = f.nv(b);
        if (nu <= 0 || nv <= 0) continue;
        const O = tp(f.O(b)), A = tn(f.Au), V = tn(f.Av);
        const P0 = pt(O);
        const Pu = pt([O[0] + A[0], O[1] + A[1], O[2] + A[2]]);
        const Pv = pt([O[0] + V[0], O[1] + V[1], O[2] + V[2]]);
        const a = Pu[0] - P0[0], bb = Pu[1] - P0[1], c = Pv[0] - P0[0], dd = Pv[1] - P0[1];
        if (Math.abs(a * dd - bb * c) * nu * nv < 0.6) continue;            // 投影后不到一格的窄面不必画
        const cz = (du, dv) => rot(O[0] + A[0] * du + V[0] * dv, O[1] + A[1] * du + V[1] * dv, O[2] + A[2] * du + V[2] * dv)[2];
        quads.push({
          depth: (cz(0, 0) + cz(nu, 0) + cz(nu, nv) + cz(0, nv)) / 4,
          box: bi, face: f, a, bb, c, dd, x0: P0[0], y0: P0[1], nu, nv, k: faceLight(n), tex: b.tex
        });
      }
    }
    quads.sort((p, q) => p.depth - q.depth || p.box - q.box);

    for (const q of quads) {
      const gen = q.tex && q.tex[FACE_KEY[q.face.id]];
      ctx.setTransform(q.a, q.bb, q.c, q.dd, q.x0, q.y0);
      if (gen) {
        const cells = [];
        gen(model.look, model.C, cells, q.nu, q.nv);
        const flip = !!q.face.flip;
        for (const [u, vv, w, h, col] of cells) {
          if (u < 0 || vv < 0 || u >= q.nu || vv >= q.nv) continue;
          const ww = Math.min(w, q.nu - u), hh = Math.min(h, q.nv - vv);
          ctx.fillStyle = col;
          const uu = flip ? q.nu - u - ww : u;
          ctx.fillRect(uu - BLEED, vv - BLEED, ww + 2 * BLEED, hh + 2 * BLEED);
        }
      }
      if (q.k < 0) ctx.fillStyle = 'rgba(10,16,28,' + (-q.k).toFixed(3) + ')';
      else if (q.k > 0.004) ctx.fillStyle = 'rgba(255,238,200,' + (q.k * 0.55).toFixed(3) + ')';
      else continue;
      ctx.fillRect(-BLEED, -BLEED, q.nu + 2 * BLEED, q.nv + 2 * BLEED);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ---------- §8 取景：整圈转都不出画
     横向余量取 max(肩宽, 前后深)：侧过去时"前后深"会变成横向跨度，
     马尾/书包在头后 2.6 格，只按肩宽算的话正侧面会把尾巴切掉。
     W/H 一律传设备像素，缩放和 dpr 已经算在里面。 */
  function fit(model, W, H, zoom) {
    return Math.max(1, Math.min(H / (model.spanY + 1.6), W / (model.spanH + 1.6)) * 0.90 * (zoom || 1));
  }

  /* ---------- §9 查看器：按住拖动 360°、滚轮缩放、自转、四个视角快捷键 ---------- */
  const PITCH_MIN = -14, PITCH_MAX = 74;
  const VIEW = { front: [0, 12], left: [-90, 12], right: [90, 12], back: [180, 15] };
  const HUD = `<div class="p3d-stage"><canvas class="p3d-cv" role="img" aria-label="3D 像素小人"></canvas><span class="p3d-hint">按住拖动可 360° 观察</span></div>
    <div class="p3d-bar">
      <button type="button" class="p3d-v" data-v="front">正面</button>
      <button type="button" class="p3d-v" data-v="right">右侧</button>
      <button type="button" class="p3d-v" data-v="back">背面</button>
      <button type="button" class="p3d-v" data-v="left">左侧</button>
      <span class="p3d-gap"></span>
      <button type="button" class="p3d-t" data-a="out" title="缩小">−</button>
      <button type="button" class="p3d-t" data-a="in" title="放大">+</button>
      <button type="button" class="p3d-t p3d-spin" data-a="spin">自转</button>
      <button type="button" class="p3d-t" data-a="reset">复位</button>
    </div>`;

  function create(look, opts) {
    opts = opts || {};
    /* 自定义模型：不传就还是那 12 个字段的小人配方（老宿主一字不改）；传了就是一个
       (输入) => model 的函数，猫/道具/任何方块模型都能借这套相机、光照和画家算法。
       model 必须自带 look / C —— §7 的贴图生成器读的是这两个字段。
       见 cat-dex/cat-3d.js。 */
    const build = typeof opts.buildModel === 'function' ? opts.buildModel : x => buildModel(normLook(x));
    const el = document.createElement('div');
    el.className = 'p3d-root';
    el.innerHTML = HUD;
    const cv = el.querySelector('.p3d-cv');
    const spinBtn = el.querySelector('.p3d-spin');
    if (opts.label) cv.setAttribute('aria-label', opts.label);
    if (opts.hint) { const h = el.querySelector('.p3d-hint'); if (h) h.textContent = opts.hint }
    const live = opts.interactive !== false;
    if (!live) { el.querySelector('.p3d-bar').remove(); el.querySelector('.p3d-hint').remove(); el.classList.add('p3d-static') }

    const v = {
      dpr: 1, zoom: opts.zoom || 1,
      yaw: opts.yaw === undefined ? -24 : opts.yaw,
      pitch: opts.pitch === undefined ? 12 : opts.pitch,
      spin: live && opts.autoRotate !== false,
      look: null, model: null, tween: null, raf: 0, dirty: true, drag: null, ro: null, visible: true
    };

    function render() {
      const r = cv.getBoundingClientRect();
      if (!el.isConnected) { v.visible = false; return false }
      if (!r.width || !r.height) { v.visible = false; return false }   // 面板被 hidden：量不到尺寸
      v.visible = true;
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H }
      v.dpr = dpr;
      v.dirty = false;
      draw(cv.getContext('2d'), v.model, {
        W, H, cx: W / 2, cy: H / 2, scale: fit(v.model, W, H, v.zoom),
        yaw: v.yaw, pitch: v.pitch, shadow: opts.shadow
      });
      return true;
    }
    function setLook(next) { v.model = build(next); v.look = v.model.look; v.dirty = true; render(); return api }

    function loop() {
      v.raf = 0;
      if (!el.isConnected) return;                                  // 面板关掉 ⇒ 循环自己收摊，不留后台空转
      const now = performance.now();
      if (v.tween) {
        const t = clamp((now - v.tween.t0) / v.tween.dur, 0, 1);
        const e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        v.yaw = wrap180(v.tween.from + (v.tween.to - v.tween.from) * e);
        v.pitch = v.tween.p0 + (v.tween.p1 - v.tween.p0) * e;
        if (t >= 1) v.tween = null;
        v.dirty = true;
      }
      if (v.spin && !v.drag) { v.yaw = wrap180(v.yaw + 0.42); v.dirty = true }
      if (v.dirty) render();
      /* 面板收起来（hidden ⇒ 量不到尺寸）⇒ 循环收摊，别在背后空转 60fps。
         重新展开由 ResizeObserver 接管：尺寸从 0 变回来那一刻再 kick。 */
      if ((v.spin && v.visible) || v.tween || v.drag) v.raf = requestAnimationFrame(loop);
    }
    function kick() { if (!v.raf) v.raf = requestAnimationFrame(loop) }

    function setView(name) {
      const t = VIEW[name]; if (!t) return api;
      /* 补间走最短那条路：从 170° 回 0° 不该倒着绕一大圈。 */
      let from = v.yaw, to = t[0];
      while (to - from > 180) to -= 360;
      while (to - from < -180) to += 360;
      v.tween = { from, to, p0: v.pitch, p1: t[1], t0: performance.now(), dur: 320 };
      v.spin = false;
      if (spinBtn) spinBtn.classList.remove('on');
      kick();
      return api;
    }
    function reset() { v.zoom = 1; return setView('front') }

    if (live) {
      cv.style.touchAction = 'none';
      cv.tabIndex = 0;
      cv.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        v.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: v.yaw, pitch: v.pitch };
        v.tween = null;
        cv.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      cv.addEventListener('pointermove', e => {
        const d = v.drag;
        if (!d || e.pointerId !== d.id) return;
        v.yaw = wrap180(d.yaw + (e.clientX - d.x) * 0.45);
        v.pitch = clamp(d.pitch - (e.clientY - d.y) * 0.34, PITCH_MIN, PITCH_MAX);
        v.dirty = true; render();
      });
      const up = e => { if (v.drag && e.pointerId === v.drag.id) { v.drag = null; kick() } };
      cv.addEventListener('pointerup', up);
      cv.addEventListener('pointercancel', up);
      cv.addEventListener('lostpointercapture', () => { v.drag = null });
      cv.addEventListener('wheel', e => {
        e.preventDefault();
        v.zoom = clamp(v.zoom * (e.deltaY > 0 ? 0.9 : 1.1), 0.6, 2.6);
        v.dirty = true; render();
      }, { passive: false });
      cv.addEventListener('keydown', e => {
        const k = e.key;
        if (k === 'ArrowLeft') v.yaw = wrap180(v.yaw - 15);
        else if (k === 'ArrowRight') v.yaw = wrap180(v.yaw + 15);
        else if (k === 'ArrowUp') v.pitch = clamp(v.pitch + 8, PITCH_MIN, PITCH_MAX);
        else if (k === 'ArrowDown') v.pitch = clamp(v.pitch - 8, PITCH_MIN, PITCH_MAX);
        else if (k === '+' || k === '=') v.zoom = clamp(v.zoom * 1.12, 0.6, 2.6);
        else if (k === '-') v.zoom = clamp(v.zoom / 1.12, 0.6, 2.6);
        else if (k === 'r' || k === 'R') return void reset();
        else return;
        e.preventDefault(); v.tween = null; v.dirty = true; render();
      });
      el.addEventListener('click', e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.v) return setView(b.dataset.v);
        if (b.dataset.a === 'spin') { v.spin = !v.spin; b.classList.toggle('on', v.spin); kick(); return }
        if (b.dataset.a === 'in') v.zoom = clamp(v.zoom * 1.16, 0.6, 2.6);
        else if (b.dataset.a === 'out') v.zoom = clamp(v.zoom / 1.16, 0.6, 2.6);
        else if (b.dataset.a === 'reset') return reset();
        v.dirty = true; render();
      });
      spinBtn.classList.toggle('on', v.spin);
      /* 面板隐藏时量到 0，显示出来那一刻必须重画一次；ResizeObserver 正好管这件事，
         顺带把窗口缩放、面板改宽一起接上。 */
      if (window.ResizeObserver) v.ro = new ResizeObserver(() => { v.dirty = true; kick() }), v.ro.observe(cv);
    }

    const api = {
      el, canvas: cv,
      get state() { return { yaw: Math.round(v.yaw), pitch: Math.round(v.pitch), zoom: +v.zoom.toFixed(2), spin: v.spin, look: v.look } },
      setLook,
      render: () => { v.dirty = true; render(); return api },
      setView, reset,
      resize: () => { v.dirty = true; kick(); return api },
      snapshot: type => cv.toDataURL(type || 'image/png'),
      destroy: () => { if (v.raf) cancelAnimationFrame(v.raf); v.raf = 0; if (v.ro) v.ro.disconnect(); el.remove() },
      /* 记下用的是哪套模型：mount 复用同容器时，模型换了就必须重建，不能只换配方。 */
      __build: opts.buildModel || null
    };
    setLook(look);
    kick();
    return api;
  }

  /* mount：同一个容器只挂一个查看器。个人主页每改一个控件都会调 preview()，
     重建 DOM 会把拖动状态和 rAF 一起丢，所以这里认出容器上已有的实例。 */
  function mount(container, look, opts) {
    if (!container) return null;
    const want = (opts && opts.buildModel) || null;
    const prev = container.__p3d;
    if (prev && prev.el.parentNode === container && prev.__build === want) { prev.setLook(look); return prev }
    if (prev) { try { prev.destroy() } catch (e) { } }
    const viewer = create(look, opts);
    container.replaceChildren(viewer.el);
    container.__p3d = viewer;
    viewer.render();                                    // 挂进 DOM 之后再画一次：create 时还量不到尺寸
    return viewer;
  }
  function unmount(container) {
    const p = container && container.__p3d;
    if (p) { p.destroy(); delete container.__p3d }
    return !!p;
  }

  /* renderTo：给一块现成的 canvas 画一张静态 3D（导出图片、别人自己做缩略图用）。
     没有布局可量 ⇒ 尺寸按参数来，和 §9 走同一个 draw()。 */
  function renderTo(cv, look, opt) {
    opt = opt || {};
    const build = typeof opt.buildModel === 'function' ? opt.buildModel : x => buildModel(normLook(x));
    const model = build(look);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const W = Math.round((opt.width || 140) * dpr), H = Math.round((opt.height || 176) * dpr);
    cv.width = W; cv.height = H;
    draw(cv.getContext('2d'), model, {
      W, H, cx: W / 2, cy: H / 2, scale: fit(model, W, H, opt.zoom || 1),
      yaw: opt.yaw === undefined ? -20 : opt.yaw,
      pitch: opt.pitch === undefined ? 12 : opt.pitch, shadow: opt.shadow
    });
    return cv;
  }

  local.Pixel3D = {
    VERSION, FALLBACK, normLook, palette, FACES, draw, fit,
    model: look => buildModel(normLook(look)),
    buildModel: look => buildModel(normLook(look)),
    create, mount, unmount, renderTo,
    snapshot: (look, opt) => {                            // 无 DOM：离屏画一张再转 dataURL
      const cv = document.createElement('canvas');
      renderTo(cv, look, Object.assign({ width: 140, height: 176 }, opt));
      return cv.toDataURL('image/png');
    }
  };
})();
const Pixel3D=local.Pixel3D;
const blockModelCache=new Map();
function campusLook(index,wear){
 const m=campusModels[index];
 let a='none';
 if(wear==='default'||wear===undefined){a=m.accessory||(m.cap?'cap':'none');}
 else if(['glasses','cap','scarf','none'].includes(wear))a=wear;
 if(!['glasses','cap','scarf'].includes(a))a='none';
 const accColor=a==='glasses'?'#4b443e':a==='cap'?(m.accColor||m.cap||'#b08a5d'):a==='scarf'?(m.accColor||'#ad594b'):'#b67a56';
 const female=m.cut==='scholar'||m.cut==='canteen'||m.hairShape==='ponytail';
 const hairStyle=m.cut==='canteen'?'bun':m.cut==='guard'?'short':({crop:'short',sweep:'short',waves:'mid',ponytail:'ponytail'}[m.hairShape]||'short');
 const clothPattern=m.cut==='canteen'?'apron':(['knit','varsity','shirt','scholar','tech','cardigan'].includes(m.cut)?'stripe':'solid');
 return Pixel3D.normLook({
  skin:female?'#f2c7a3':'#eec29a',hairStyle,hairColor:m.hair,eye:female?'round':'narrow',
  eyeColor:female?'#4b3a33':'#332a2a',cloth:m.top,clothAlt:m.cut==='canteen'?'#efe7d6':m.trim,
  clothPattern,pants:m.pants,acc:a,accColor,packColor:m.bag
 });
}
function blockPose(model,frame,blend=1){
 if(model.kind==='special')return CampusSpecial3D.pose(model,frame,blend);
 const f=Math.max(0,frame|0),boxes=model.boxes,out=new Array(boxes.length);
 const moving=f>=4,running=f>=28;
 const k=moving?Math.max(0,Math.min(1,blend)):0;
 const p=moving?(f-(running?28:4))/24*Math.PI*2:0,sn=Math.sin(p);
 const swing=sn*k;
 const legA=(running?.62:.42)*swing,armA=(running?.66:.40)*swing;
 const dip=moving?9.5*(1-Math.cos(legA)):0;
 const bob=moving?(-dip+(running?.32:.22)*k*(.5+.5*Math.cos(2*p))):[0,.2,.35,.2][f];
 const lean=(running?.85:.42)*k;
 const sway=(moving?.16*k*sn:[0,.12,0,-.12][f]);
 const idleArm=moving?0:[0,.05,0,-.05][f];
 for(let i=0;i<boxes.length;i++){
  const b=boxes[i];let y=b.y,z=b.z,x=b.x,rot=0,piv=null;
  if(i===3){rot=armA+idleArm;piv=[19.5,0]}
  else if(i===4){rot=-armA-idleArm;piv=[19.5,0]}
  else if(i===5){rot=-legA;piv=[9.5,0]}
  else if(i===6){rot=legA;piv=[9.5,0]}
  else {y+=bob;z+=lean;x+=sway}
  if(rot)out[i]={kind:b.kind,x,y,z,w:b.w,h:b.h,d:b.d,tex:b.tex,rot,piv};
  else out[i]=(y===b.y&&z===b.z&&x===b.x)?b:{kind:b.kind,x,y,z,w:b.w,h:b.h,d:b.d,tex:b.tex};
 }
 return {boxes:out,look:model.look,C:model.C,minY:model.minY,maxY:model.maxY,centerY:model.centerY,spanY:model.spanY,spanH:model.spanH};
}
const BLOCK_SCALE=7.7,BLOCK_PITCH=21.4;
(function () {
  "use strict";

  var VERSION = "1.0.0";

  /* ---------- §1 颜色 ----------
     和 pixel-3d.js §1 同一条式子（高光往暖、阴影往冷）。CAT_PAL 里四只猫都自带
     furL/furD，正常走不到这里；只有狸花少了某个派生色、或脱离地图单开时才现算。 */
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16) }); }
  function hex(c) {
    return "#" + c.map(function (x) {
      return Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, "0");
    }).join("");
  }
  function shade(h, k) {
    var c = rgb(h);
    return hex(k >= 0
      ? [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k * 0.93, c[2] + (255 - c[2]) * k * 0.80]
      : [c[0] * (1 + k * 1.08), c[1] * (1 + k), c[2] * (1 + k * 0.86)]);
  }

  var PAL_KEY = {
    cat_daju: "DAJU", cat_guanzhang: "GUANZHANG",
    cat_zhima: "ZHIMA", cat_lihua: "LIHUA"
  };
  /* 脱离地图单开本模块时的兜底：一只灰猫。不拿它当第二份毛色表 ——
     只要主脚本在，毛色一律读 CAT_PAL。 */
  var FALLBACK_PAL = {
    fur: "#9a9184", furL: "#b9b0a1", furD: "#6c655b",
    belly: "#efe8da", ear: "#c09088", nose: "#b07a74", eye: "#4a6a48", paw: "#efe8da"
  };

  function palOf(catId) {
    var p = null;
    try { if (typeof CAT_PAL !== "undefined") p = CAT_PAL[PAL_KEY[catId]] || null; } catch (e) { }
    p = p || FALLBACK_PAL;
    return {
      fur: p.fur,
      furL: p.furL || shade(p.fur, 0.22),
      furD: p.furD || shade(p.fur, -0.28),
      belly: p.belly || p.furL || shade(p.fur, 0.30),
      ear: p.ear || p.nose || shade(p.fur, -0.05),
      nose: p.nose || shade(p.fur, -0.15),
      eye: p.eye || "#2b2a24",
      paw: p.paw || p.belly || shade(p.fur, 0.26),
      stripe: p.stripe || null,
      patch: p.patch || null,
      patch2: p.patch2 || null
    };
  }

  /* ---------- §2 盒子尺寸 ----------
     坐标口径与 pixel-3d §4 完全一致：x 右、y 上、z 朝镜头（猫脸朝 +z）。
     单位还是"贴图上的 1 格"，所以 8 宽的身子 = 2D 那只 18px 猫的一半左右，
     站起来 15.6 格高 —— 比小人（28.8）矮一截，正好是"猫到人膝盖上面一点"。

     尺寸全取整（除了耳朵/尾巴这类细件），是为了让贴图按"格"对齐：
     半格的错位在像素画里就是一条毛边。
     ⚠️ 盒子之间只许"贴面相邻"，不许互相插入 —— 插入后画家算法在某些角度会翻面，
        这条是 pixel-3d.js §4 的原话，猫这边照抄。 */
  var BODY = { x:-3.55,y:4,z:-7,w:7.1,h:6.2,d:11.5 };
  var HEAD = { x:-2.9,y:6.9,z:4.5,w:5.8,h:5.5,d:4.8 };
  var MUZZLE = { x:-1.35,y:7.55,z:9.3,w:2.7,h:1.65,d:.85 };

  /* ---------- §3 贴图 ----------
     每个盒子给出 front/back/side/top/bottom 五个生成器，签名同 pixel-3d §5：
       (look, C, cells, nu, nv) —— cells 收 [u, v, w, h, color]，v 是从顶行往下。
     侧面（right）的 u=0 是**脸那一侧**、u 到底边是尾巴那一侧，和 pixel-3d 一致。 */
  function catTex(v, C) {
    var put = function (t, x, y, w, h, c) { if (c && w > 0 && h > 0) t.push([x, y, w, h, c]) };
    var fill = function (c) { return function (a, b, t, W, H) { put(t, 0, 0, W, H, c) } };

    /* 一块皮毛的通用底：顶行受光、底行背光、左右各压一列暗边。
       窄面（耳朵 2.2 宽）不压边，否则整只耳朵都是一条暗线。 */
    function hide(t, W, H, base, light, dark) {
      put(t, 0, 0, W, H, base);
      put(t, 0, 0, W, 1, light);
      put(t, 0, H - 1, W, 1, dark);
      if (W >= 4) { put(t, 0, 0, 1, H, dark); put(t, W - 1, 0, 1, H, dark) }
    }

    /* 狸花的虎斑：竖条（顺着身子长），只刷在朝上的面和两侧。
       三花的两块色斑用同一套坐标，换成 patch/patch2。 */
    function marks(t, W, H, vertical) {
      if (C.stripe) {
        if (vertical) for (var u = 1; u < W - 0.5; u += 2) put(t, u, 1, 0.9, H - 2, C.stripe);
        else for (var r = 1; r < H - 0.5; r += 2) put(t, 0, r, W, 0.9, C.stripe);
      }
      if (C.patch) {
        put(t, W * 0.15, 1, W * 0.34, H * 0.5, C.patch);
        if (C.patch2) put(t, W * 0.55, H * 0.35, W * 0.3, H * 0.45, C.patch2);
      }
    }

    /* --- 身子 --------------------------------------------------------- */
    function bodyFront(a, b, t, W, H) {
      hide(t, W, H, C.fur, C.furL, C.furD);
      put(t, 1.5, H - 4, W - 3, 3.6, C.belly);          // 前胸白（脑袋一挡只剩下半截）
      marks(t, W, H, true);
    }
    function bodyBack(a, b, t, W, H) {
      hide(t, W, H, C.fur, C.furL, C.furD);
      put(t, W * 0.3, 0, W * 0.4, 1.4, C.furL);         // 背中线一道微光，转过去才不糊成一块
      marks(t, W, H, true);
    }
    function bodySide(a, b, t, W, H) {
      hide(t, W, H, C.fur, C.furL, C.furD);
      put(t, 0.5, H - 1.6, W * 0.34, 1.6, C.belly);     // 前腿那侧的肚皮白
      marks(t, W, H, true);
    }
    function bodyTop(a, b, t, W, H) {
      put(t, 0, 0, W, H, C.fur);
      put(t, W * 0.28, 0, W * 0.44, H, C.furL);         // 脊背受光
      marks(t, W, H, false);
    }

    /* --- 脑袋 --------------------------------------------------------- */
    /* 正面 7×7：第 0 行是头顶受光，第 2..3 行两只眼（1 列 × 2 行 + 1 格高光），
       第 4 行往下交给突出来的吻部盒子，所以这里只画眼睛和两颊。 */
    function headFront(a, b, t, W, H) {
      hide(t, W, H, C.fur, C.furL, C.furD);
      put(t, 1, 0, W - 2, 1, C.furL);                    // 额顶再提亮一行
      var ex = [1, W - 2];
      for (var i = 0; i < 2; i++) {
        put(t, ex[i], 1.55, 1, 1.7, C.eye);
        put(t, ex[i], 1.55, 1, .65, shade(C.eye, 0.62));      // 眼里的那格高光
      }
      put(t, W / 2 - 0.5, 1, 1, 1, C.furD);              // 眉心一点暗：两只眼才不像一张面具
    }
    function headSide(a, b, t, W, H) {
      hide(t, W, H, C.fur, C.furL, C.furD);
      put(t, 0, H * 0.42, 2, 2.4, C.belly);              // 侧脸的嘴套白
      if (C.stripe) put(t, 0, 1, 0.9, H - 2, C.stripe);  // 眼后那一道竖纹
    }
    function headBack(a, b, t, W, H) {
      hide(t, W, H, C.fur, C.furL, C.furD);
      marks(t, W, H, true);
    }
    function headTop(a, b, t, W, H) {
      put(t, 0, 0, W, H, C.fur);
      put(t, W * 0.3, 0, W * 0.4, H, C.furL);
      if (C.stripe) put(t, W * 0.45, 0, 0.9, H, C.stripe);
    }
    /* 耳背那一小块（bottom）：不画的话从上往下俯视能看到一个透光的洞 */
    function headBottom(a, b, t, W, H) { put(t, 0, 0, W, H, C.furD) }

    /* --- 耳朵：正面留一块粉的内耳，转过去就是一只纯毛的三角块 -------------- */
    function earFront(a, b, t, W, H) {
      put(t, 0, 0, W, H, C.fur);
      put(t, 0, 0, W, 1, C.furL);
      put(t, W * 0.22, H * 0.20, W * 0.56, H * 0.72, C.ear);
    }
    function earBack(a, b, t, W, H) { put(t, 0, 0, W, H, C.fur); put(t, 0, 0, W, 1, C.furL) }
    function earSide(a, b, t, W, H) { put(t, 0, 0, W, H, C.furD); put(t, 0, 0, W, 1, C.fur) }

    /* --- 吻部：白鼻梁 + 一颗粉鼻头 + 嘴线 --------------------------------- */
    function muzzleFront(a, b, t, W, H) {
      put(t, 0, 0, W, H, C.belly);
      put(t, (W - 1) / 2, 0, 1, 1, C.nose);
      put(t, (W - 1) / 2, 1, 1, 0.6, shade(C.nose, -0.32));
    }
    function muzzleSide(a, b, t, W, H) { put(t, 0, 0, W, H, C.belly); put(t, 0, 0, W, 1, shade(C.belly, -0.12)) }
    function muzzleTop(a, b, t, W, H) { put(t, 0, 0, W, H, C.fur) }

    /* --- 腿：主色毛 + 最下一行白脚掌 -------------------------------------- */
    function legFront(a, b, t, W, H) {
      put(t, 0, 0, W, H, C.fur);
      put(t, 0, 0, W, 1, C.furL);
      put(t, 0, H - 1, W, 1, C.paw);
    }
    function legSide(a, b, t, W, H) { put(t, 0, 0, W, H, C.furD); put(t, 0, H - 1, W, 1, C.paw) }
    function legBack(a, b, t, W, H) { put(t, 0, 0, W, H, C.furD); put(t, 0, H - 1, W, 1, C.paw) }

    /* --- 尾巴：三节都是毛，狸花画环纹（沿着尾巴长的那一头切） ---------------- */
    function tailFace(a, b, t, W, H) {
      put(t, 0, 0, W, H, C.fur);
      put(t, 0, 0, W, 1, C.furL);
      if (C.stripe) for (var u = 0; u < W; u += 1.6) put(t, u, 0, 0.8, H, C.stripe);
    }
    function tailTop(a, b, t, W, H) { put(t, 0, 0, W, H, C.furL) }

    /* --- 头饰：2D 那顶戴在头顶，3D 就摆在两耳中间那一格 --------------------- */
    var wearC = v.wearColor || C.furL;
    function wearFront(a, b, t, W, H) {
      put(t, 0, 0, W, H, wearC);
      put(t, 0, 0, W, 1, shade(wearC, 0.28));
      put(t, 0, H - 1, W, 1, shade(wearC, -0.25));
    }
    var wearSide = wearFront;

    return {
      body: { front: bodyFront, back: bodyBack, side: bodySide, top: bodyTop, bottom: fill(C.furD) },
      head: { front: headFront, back: headBack, side: headSide, top: headTop, bottom: headBottom },
      ear: { front: earFront, back: earBack, side: earSide, top: earBack, bottom: fill(C.furD) },
      muzzle: { front: muzzleFront, back: fill(C.belly), side: muzzleSide, top: muzzleTop, bottom: fill(C.furD) },
      leg: { front: legFront, back: legBack, side: legSide, top: fill(C.fur), bottom: fill(C.paw) },
      tail: { front: tailFace, back: tailFace, side: tailFace, top: tailTop, bottom: fill(C.furD) },
      wear: { front: wearFront, back: wearFront, side: wearSide, top: fill(shade(wearC, 0.2)), bottom: fill(shade(wearC, -0.2)) }
    };
  }

  var WEAR_COL = { bow: "#e8607f", hat: "#4f9c8f", flower: "#e0524f", crown: "#ffd76e" };

  /* ---------- §4 装配：一只猫 = 一块身子 + 一块脑袋 + 四个盒子 ---------- */
  function buildModel(input) {
    var catId = typeof input === "string" ? input : (input && input.catId) || "cat_daju";
    var wear = (input && typeof input === "object" && input.wear) || "none";
    var C = palOf(catId);
    var look = { catId: catId, wear: wear, C: C };
    var tex = catTex({ wear: wear, wearColor: WEAR_COL[wear] || null }, C);
    var B = [];
    var add = function (kind, x, y, z, w, h, d) {
      var b = { kind: kind, x: x, y: y, z: z, w: w, h: h, d: d };
      b.tex = tex[kind]; B.push(b);
    };

    /* 身子、脑袋、吻部 */
    add("body", BODY.x, BODY.y, BODY.z, BODY.w, BODY.h, BODY.d);
    add("head", HEAD.x, HEAD.y, HEAD.z, HEAD.w, HEAD.h, HEAD.d);
    add("muzzle", MUZZLE.x, MUZZLE.y, MUZZLE.z, MUZZLE.w, MUZZLE.h, MUZZLE.d);

    add("ear",-2.9,12.4,5,2.1,1.15,1.95);
    add("ear",-2.75,13.55,5.2,1.15,1.2,1.45);
    add("ear",.8,12.4,5,2.1,1.15,1.95);
    add("ear",1.6,13.55,5.2,1.15,1.2,1.45);
    add("leg",-2.95,0,2,1.95,4,2.15);
    add("leg",1,0,2,1.95,4,2.15);
    add("leg",-3.1,0,-6.75,2.15,4,2.4);
    add("leg",.95,0,-6.75,2.15,4,2.4);
    add("tail",-.93,7,-9.25,1.86,2.5,2.25);
    add("tail",-.78,9.5,-10.35,1.56,3.45,1.85);
    add("tail",-.65,12.95,-9.8,1.3,2.2,1.85);
    if (wear !== "none" && WEAR_COL[wear]) add("wear",-.8,12.4,5.5,1.6,1.8,1.8);

    /* 包围盒：取景、旋转中心、会不会被画布切掉，全由它算（同 pixel-3d §6） */
    var minX = 9, maxX = -9, minY = 99, maxY = -99, minZ = 9, maxZ = -9;
    for (var i = 0; i < B.length; i++) {
      var b = B[i];
      minX = Math.min(minX, b.x); maxX = Math.max(maxX, b.x + b.w);
      minY = Math.min(minY, b.y); maxY = Math.max(maxY, b.y + b.h);
      minZ = Math.min(minZ, b.z); maxZ = Math.max(maxZ, b.z + b.d);
    }
    return {
      boxes: B, look: look, C: C,
      minY: minY, maxY: maxY, centerY: (minY + maxY) / 2,
      spanY: maxY - minY,
      spanH: 2 * Math.max(maxX - minX, maxZ - minZ),
      /* 影子按猫的身子铺：横 5.5、前后 7.5（默认 6.5/4.5 是给小人脚下一圈的） */
      shadowR: 4.7, shadowZ: 9
    };
  }

  /* ---------- §5 对外接口 ---------- */
  function ready() {
    return !!(local.Pixel3D && typeof local.Pixel3D.create === "function");
  }

  /* opts：wear（头饰 id）/ autoRotate（默认开，猫是给人看的展品）/ zoom / yaw / pitch */
  function mount(container, catId, opts) {
    if (!container || !ready()) return null;
    opts = opts || {};
    var input = { catId: catId, wear: opts.wear || "none" };
    var viewer = local.Pixel3D.mount(container, input, {
      buildModel: buildModel,
      autoRotate: opts.autoRotate !== false,
      zoom: opts.zoom || 1.22,
      yaw: opts.yaw === undefined ? -26 : opts.yaw,
      pitch: opts.pitch === undefined ? 14 : opts.pitch,
      shadow: opts.shadow,
      label: opts.label || "猫咪 3D 预览",
      hint: opts.hint || "按住拖动可 360° 观察"
    });
    return viewer;
  }

  function unmount(container) {
    if (!container || !ready()) return false;
    return local.Pixel3D.unmount(container);
  }

  /* 静态图：图鉴格子、导出、离线自检都走这里 */
  function thumb(canvas, catId, opts) {
    if (!canvas || !ready()) return null;
    opts = opts || {};
    return local.Pixel3D.renderTo(canvas, { catId: catId, wear: opts.wear || "none" }, {
      buildModel: buildModel,
      width: opts.width || 140,
      height: opts.height || 176,
      zoom: opts.zoom || 1.0,
      yaw: opts.yaw === undefined ? -26 : opts.yaw,
      pitch: opts.pitch === undefined ? 14 : opts.pitch,
      shadow: opts.shadow
    });
  }

  function snapshot(catId, opts) {
    var cv = document.createElement("canvas");
    thumb(cv, catId, opts);
    return cv.toDataURL("image/png");
  }

  /* 自检用：拿到盒子清单就能离线验"有没有互相插入 / 有没有掉进地里" */
  function model(catId, opts) {
    return buildModel({ catId: catId, wear: (opts && opts.wear) || "none" });
  }

  local.CatDex3D = {
    VERSION: VERSION,
    mount: mount, unmount: unmount, thumb: thumb, snapshot: snapshot, model: model,
    palettes: function () { return { daju: palOf("cat_daju"), guanzhang: palOf("cat_guanzhang"), zhima: palOf("cat_zhima"), lihua: palOf("cat_lihua") } }
  };
})();

// ---- 方块猫：旧项目 cat-dex/cat-3d.js 的方块猫 → 地图八方向动作帧 ----
// 盒子/贴图 = CatDex3D.model(cat_xxx)（紧挨在上面的那一段，原样搬来）；
// 毛色从 campusCats 喂给它的 CAT_PAL。这里只加动作：待机/走/睡/吃/蹭（帧数与 CAT_ACTS 相同）。
var CAT_PAL={};
{
 const palKey={daju:'DAJU',guanzhang:'GUANZHANG',zhima:'ZHIMA',lihua:'LIHUA'};
 for(const c of campusCats)CAT_PAL[palKey[c.id]]={fur:c.fur,furL:c.furL,furD:c.furD,belly:c.belly,ear:c.ear,nose:c.nose,eye:c.eye,paw:c.paw,stripe:c.stripe||null,patch:c.patch||null,patch2:c.patch2||null};
}
const blockCatModels=new Map();
function blockCatBase(index){
 const id='cat_'+campusCats[index].id;
 let m=blockCatModels.get(id);
 if(!m){m=CatDex3D.model(id);blockCatModels.set(id,m)}
 return m;
}
function blockCatClosedFront(C){
 const put=(t,x,y,w,h,c)=>{if(c&&w>0&&h>0)t.push([x,y,w,h,c])};
 return (a,b,t,W,H)=>{
  put(t,0,0,W,H,C.fur);put(t,0,0,W,1,C.furL);put(t,0,H-1,W,1,C.furD);
  if(W>=4){put(t,0,0,1,H,C.furD);put(t,W-1,0,1,H,C.furD)}
  put(t,1,0,W-2,1,C.furL);
  put(t,.8,2.45,1.55,.6,C.furD);put(t,W-2.35,2.45,1.55,.6,C.furD);
  put(t,W/2-0.5,1,1,1,C.furD);
 };
}
function blockCatPose(index,action,frame){
 const base=blockCatBase(index),C=base.C,B=base.boxes;
 const F=((frame|0)%CAT_ACTS[action]+CAT_ACTS[action])%CAT_ACTS[action];
 const p=F/CAT_ACTS[action]*Math.PI*2,sn=Math.sin(p),cs=Math.cos(p);
 const out=[];
 const add=(src,x,y,z,w,h,d,tex)=>out.push({kind:src.kind,x,y,z,w:w??src.w,h:h??src.h,d:d??src.d,tex:tex??src.tex});
 const sleepHead=Object.assign({},B[1].tex,{front:blockCatClosedFront(C)});
 if(action==='sleep'){
  const br=[0,.3,.55,.3][F],tw=[0,.18,0,-.18][F];
  add(B[0],-3.65,0,-6.4,7.3,5.2+br,10.2);
  for(let i=1;i<=6;i++){
   const b=B[i];add(b,b.x,b.y-6.9,b.z-.7,undefined,undefined,undefined,i===1?sleepHead:b.tex)
  }
  add(B[7],-2.9,0,8.6,1.65,1.6,1.45);
  add(B[8],1.25,0,8.6,1.65,1.6,1.45);
  add(B[11],3.65,0,-5.7,1.6,2.3,4.8);
  add(B[12],3.65,0,-.9,1.45,2.1,4.7);
  add(B[13],3.1+tw,0,3.8,1.5,1.8,3);
 }else if(action==='eat'){
  const ch=Math.sin(2*p),hdy=-5.65+.36*ch,hdz=0;
  for(let i=0;i<B.length;i++){
   const b=B[i];let x=b.x,y=b.y,z=b.z;
   if(i>=1&&i<=6){y+=hdy;z+=hdz}
   else if(i>=11){x+=[.35,.85,1.4][i-11]*.8*sn}
   add(b,x,y,z);
  }
 }else if(action==='rub'){
  const sx=.5*sn,hx2=.45*sn+.35*Math.sin(p+.6),hdy=-.7,hdz=0;
  for(let i=0;i<B.length;i++){
   const b=B[i];let x=b.x,y=b.y,z=b.z,tex;
   if(i===0)x+=sx;
   else if(i>=1&&i<=6){x+=hx2;y+=hdy;z+=hdz;if(i===1)tex=sleepHead}
   else if(i>=11)x+=[.4,.9,1.5][i-11]*Math.sin(2*p);
   add(b,x,y,z,undefined,undefined,undefined,tex);
  }
 }else if(action==='walk'){
  const th=.42*sn,dip=4*(1-Math.cos(th)),bob=-dip+.3*(.5-.5*Math.cos(2*p));
  for(let i=0;i<B.length;i++){
   const b=B[i];
   if(i>=7&&i<=10){
    out.push({kind:b.kind,x:b.x,y:b.y,z:b.z,w:b.w,h:b.h,d:b.d,tex:b.tex,rot:(i===7||i===10)?-th:th,piv:[4,b.z+b.d/2]});
    continue;
   }
   const x=b.x+(i>=11?[.35,.8,1.35][i-11]*.7*Math.sin(p+.9):0),y=b.y+bob,z=b.z;
   add(b,x,y,z);
  }
 }else{
  const bob=[0,.15,.25,.15][F],sw=[0,.6,-.1,-.7][F];
  for(let i=0;i<B.length;i++){
   const b=B[i];let x=b.x,y=b.y,z=b.z;
   if(i>=11){x+=sw*[.3,.7,1.25][i-11];y+=bob}
   else if(i<7){y+=bob;if(i===6&&F===2)y+=.25}
   add(b,x,y,z);
  }
 }
 let minX=1e9,maxX=-1e9,minY=1e9,maxY=-1e9,minZ=1e9,maxZ=-1e9;
 for(const b of out){minX=Math.min(minX,b.x);maxX=Math.max(maxX,b.x+b.w);minY=Math.min(minY,b.y);maxY=Math.max(maxY,b.y+b.h);minZ=Math.min(minZ,b.z);maxZ=Math.max(maxZ,b.z+b.d)}
 return {boxes:out,look:base.look,C,minY,maxY,centerY:(minY+maxY)/2,spanY:maxY-minY,spanH:2*Math.max(maxX-minX,maxZ-minZ)};
}
function blockCatSprite(index,dir,action,frame){
 dir=((dir|0)%8+8)%8;
 if(!CAT_ACTS[action])action='idle';
 frame=((frame|0)%CAT_ACTS[action]+CAT_ACTS[action])%CAT_ACTS[action];
 const key='vc:'+index+':'+dir+':'+action+':'+frame;
 const cached=catSprites.get(key);
 if(cached){catSprites.delete(key);catSprites.set(key,cached);return cached}
 const posed=blockCatPose(index,action,frame);
 const size=256,high=document.createElement('canvas');high.width=high.height=size;
 const pen=high.getContext('2d');
 const cy=219-posed.centerY*Math.cos(BLOCK_PITCH*Math.PI/180)*BLOCK_SCALE;
 Pixel3D.draw(pen,posed,{W:size,H:size,cx:size/2,cy,scale:BLOCK_SCALE,yaw:(2-dir)*45,pitch:BLOCK_PITCH,shadow:0});
 catSprites.set(key,high);
 if(catSprites.size>120)catSprites.delete(catSprites.keys().next().value);
 return high;
}
const CatDex3D=window.CatDex3D||local.CatDex3D;
const frames=new Map(), info=new WeakMap();
if(window.MPLook){
 const orig=MPLook.sprite;
 MPLook.sprite=function(look,dir,step){const img=orig.apply(this,arguments);info.set(img,{dir,step});return img};
}
function figure(it,self){
 const c=it.animal, a=c||it.actor||(it.img===self&&!player.act?player:it.look&&info.get(it.img));
 if(!a)return;
 const dir=({right:0,down:2,left:4,up:6})[a.dir]??2;
 let look,idx;
 if(c){idx=campusCats.findIndex(x=>'cat_'+x.id===c.cfg.id);if(idx<0)return}
 else{
 look=it.look||campusLook(it.actor?campusOutfits.length+[null,GUIDE,GUARD,AUNT].indexOf(a):0,'default');
 if(look.special&&look.special!=='none')return;
 }
 const extra=look?.acc==='santa'?10:0;
 const k=c?[idx,dir,c.act,c.frame].join('/'):JSON.stringify([look,dir,a.step]);
 let img=frames.get(k);
 if(!img){
 img=document.createElement('canvas');img.width=36;img.height=36+extra;
 const ctx=img.getContext('2d');
 if(c)ctx.drawImage(blockCatSprite(idx,dir,c.act,c.frame),4,9,28,28);
 else{
 const pose=blockPose(Pixel3D.buildModel(look),a.step<4?4+a.step*6:0);
 Pixel3D.draw(ctx,pose,{W:36,H:36+extra,cx:18,cy:33+extra-pose.centerY*Math.cos(BLOCK_PITCH*Math.PI/180)*.98,scale:.98,yaw:(2-dir)*45,pitch:BLOCK_PITCH,shadow:0});
 }
 frames.set(k,img);if(frames.size>180)frames.delete(frames.keys().next().value);
 }
 Object.assign(it,{img,ax:18,ay:33+extra});
}
const errors=new Set();
window.CampusFigures=(list,self)=>{for(const it of list)if(it.ch||it.animal||it.actor)try{figure(it,self)}catch(e){if(!errors.has(e.message)){errors.add(e.message);console.error(e.stack)}}};
})();
