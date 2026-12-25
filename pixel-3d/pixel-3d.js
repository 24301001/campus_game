/* pixel-3d.js — 3D 像素小人查看器（我的世界画风）
   全部代码只在这个目录里；宿主引一个 <script> 就能用 window.Pixel3D。
   吃的输入是形象编辑器那 12 个字段的 look 配方（和 mp/look.js 同一份数据），
   给的是一块能按住拖动 360° 转体、滚轮缩放的方块人。 */
(() => {
  'use strict';
  // 本模块版本号，随 window.Pixel3D.VERSION 一起导出
  const VERSION = "1.1.0";

  /* ---------- §1 颜色 ----------
     shade 的式子照抄 mp/look.js:14：高光往暖、阴影往冷。
     中性灰的加减在像素画里会让衣服发脏，两边共用同一条式子，
     同一个配方才不会在四视图里是暖的、在 3D 里是灰的。 */
  // 把十六进制颜色串（#rrggbb）解析成 [r, g, b] 三个 0-255 的整数
  const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  // 把 [r, g, b] 数组夹到 0-255、四舍五入后转回十六进制颜色串
  const hex = c => '#' + c.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');
  // 按比例 k 提亮（k>0，往暖色偏）或压暗（k<0，往冷色偏）一个颜色，各部件的高光/暗部都由它现算
  const shade = (h, k) => {
    const c = rgb(h);
    return hex(k >= 0
      ? [c[0] + (255 - c[0]) * k, c[1] + (255 - c[1]) * k * 0.93, c[2] + (255 - c[2]) * k * 0.80]
      : [c[0] * (1 + k * 1.08), c[1] * (1 + k), c[2] * (1 + k * 0.86)]);
  };
  // 把数值 v 夹在 [a, b] 区间内，越界就取边界值
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  /* 收进 [-180, 180]。⚠️ 180 那端必须留着：写成 x>=180 归 -180 的话，
     转到正背面的最后一帧 wrap180(-180) 会变成 0 ⇒ 点"背面"人反而转回正面。 */
  // 把任意角度收进 (-180, 180]：用于水平角归一化，保证转到「背面」不会突然跳回正面
  const wrap180 = a => { const x = ((a % 360) + 360) % 360; return x > 180 ? x - 360 : x };
  // 贴图每格外扩的像素量：相邻像素块略微重叠，避免格子之间出现发丝缝
  const BLEED = 0.06;          // 每格外扩一点点：相邻像素块之间不留发丝缝
  // 空贴图生成器：这个面不需要绘制任何像素（如手臂顶面、腿顶面）
  const NONE = () => { };

  /* ---------- §2 look 配方规范化 ----------
     规则与 mp/look.js:17 的 norm 一致（8 个颜色 + 4 个枚举）。
     模块自带一份是为了这个文件夹能整体搬走；两边对同一配方的判定结果相同，
     不存在"谁的 norm 说了算"的分裂。 */
  // 配方里的 8 个颜色字段；合法值必须是 #rrggbb 形式
  const COLORS = ['skin', 'hairColor', 'eyeColor', 'cloth', 'clothAlt', 'pants', 'accColor', 'packColor'];
  // 配方里的 4 个枚举字段及各自合法取值：发型、眼睛、配饰、衣服花纹
  const CHOICE = {
    hairStyle: ['short', 'mid', 'long', 'ponytail', 'bun', 'twintails'],
    eye: ['round', 'narrow', 'dot'],
    acc: ['none', 'glasses', 'cap', 'scarf', 'santa'],
    clothPattern: ['solid', 'stripe']
  };
  // 缺省形象配方：字段缺失或非法时退回这一套颜色与枚举
  const FALLBACK = { skin: '#e0ae87', hairStyle: 'short', hairColor: '#3c291f', eye: 'round', eyeColor: '#238d9a', cloth: '#f1f0ea', clothAlt: '#293944', clothPattern: 'stripe', pants: '#3d5274', acc: 'none', accColor: '#b67a56', packColor: '#b4552f' };
  // 把外部传入的 look 配方规范化：颜色校验为 #rrggbb 并转小写，枚举校验在合法列表内，其余字段用 FALLBACK 补齐
  function normLook(value) {
    const v = value && typeof value === 'object' ? value : {};
    const out = { ...FALLBACK };
    for (const k of COLORS) if (typeof v[k] === 'string' && /^#[0-9a-f]{6}$/i.test(v[k])) out[k] = v[k].toLowerCase();
    for (const k in CHOICE) if (CHOICE[k].includes(v[k])) out[k] = v[k];
    return out;
  }

  /* ---------- §3 调色板（档位与 mp/look.js:81 的 C 一致）----------
     鞋色/书包色沿用地图 A2 同款，转过去再转回来还是同一个人。 */
  // 根据规范化后的配方现算整套调色板：每个部件给出主色、高光色和暗部色，以及固定的鞋色与书包配色
  function palette(v) {
    return {
      skin: v.skin, skinL: shade(v.skin, .14), skinD: shade(v.skin, -.20), skinD2: shade(v.skin, -.36),
      hair: v.hairColor, hairL: shade(v.hairColor, .22), hairD: shade(v.hairColor, -.34),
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
  // 身体基准尺寸（体素坐标，y 向上）：头底 20.8、头顶 29.8、躯干顶 19.5、躯干底 9.5
  const HEAD_BOT = 20.8, HEAD_TOP = 29.8, TORSO_TOP = 19.5, TORSO_BOT = 9.5;
  // 造一个轴对齐盒子的描述对象：kind 决定用哪套贴图，(x,y,z) 为底面起始角，w/h/d 为宽/高/深
  const box = (kind, x, y, z, w, h, d) => ({ kind, x, y, z, w, h, d });

  /* 面定义：O = (u=0,v=0) 那个角点，Au/Av = 每走 1 体素的方向（Av 恒朝下 ⇒ 第 0 行是顶行）。
     贴图列表头约定：front/back = 正对着这张脸的人看到的左右；side = "朝左站"的侧脸像
     （第 0 列是鼻尖那侧）。-X 面按这个约定看过去人变成朝右转，所以标 flip。 */
  // 六个面（前/后/右/左/上/下）的几何定义：法线 n、原点角 O、横向 Au、纵向 Av 以及贴图尺寸 nu/nv；left 面带水平翻转标记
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
  // 为一套模型生成各部件、各面的贴图生成器集合：每个生成器把若干 [u, v, 宽, 高, 颜色] 像素块推进数组，供 §7 逐格绘制
  function texSet(v, C) {
    // 往贴图列表里放一块像素矩形：颜色为空或宽高非正时忽略
    const put = (t, x, y, w, h, c) => { if (c && w > 0 && h > 0) t.push([x, y, w, h, c]) };

    /* 11-25 新头：10 格脸，左眼列 2..3、右眼列 6..7，中间隔 2 格皮肤。
       每只眼 2×2：上排两格虹膜（外侧提亮），下排外侧纯白高光、内侧压暗瞳孔。
       行号由 headFront 传进来（6 = 上排、7 = 下排），和 mp/look.js 的 EY 对齐。 */
    // 画一对 2×2 的像素眼睛：上排是虹膜（外侧提亮），下排外侧纯白高光、内侧压暗瞳孔；按传入的起始行号 row 铺设
    function eyes(t, row) {
      const hi = shade(C.eye, .18), lo = shade(C.eye, -.22);
      put(t, 2, row, 1, 1, hi); put(t, 3, row, 1, 1, C.eye);
      put(t, 2, row + 1, 1, 1, '#ffffff'); put(t, 3, row + 1, 1, 1, lo);
      put(t, 6, row, 1, 1, C.eye); put(t, 7, row, 1, 1, hi);
      put(t, 6, row + 1, 1, 1, lo); put(t, 7, row + 1, 1, 1, '#ffffff');
    }
    /* 发顶 = 4 行色块阵（同 mp/look.js 的 hairMass）：第 0..1 行 8 格、第 2..3 行 10 格。
       3D 贴图不能留透明（留空会透出盒子背面），最外侧那两格用深色补齐，读成收窄的轮廓。 */
    // 画头顶发块：四行发色像素阵（上两行收窄、下两行铺满），两侧用深色补齐轮廓，中间嵌几处高光与暗块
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

    // 正脸贴图：发顶 + 脸 + 两侧鬓发 + 刘海与眉块 + 可选眼镜框，最后叠上眼睛（顺序保证镜框不盖眼）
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
    // 侧脸贴图：前 6 列是脸、后 4 列是头发，刘海压住额头；可选画上镜框与镜腿，侧面不画眼睛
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
    // 后脑贴图：整片头发 + 后脑暗块与发旋高光，第 8 行收到脖子；可选在左右两角画镜腿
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
    // 头顶贴图：整面发色，靠后两行压暗表现弧度，靠前画出高光发旋
    function headTop(v2, C2, t, W, D) {
      put(t, 0, 0, W, D, C.hair);
      put(t, 0, 0, W, 2, C.hairD);                    // 靠后脑那两行压暗（顶光下的弧度）
      put(t, 2, D - 3, W - 4, 2, C.hairL);            // 发旋在靠前那侧
    }

    /* 躯干：肩顶受光 → 胸 → 胸腰分界 → 衣摆；正面有前襟和口袋线，背面有背带压肩。
       条纹按两行一切换 cloth/clothAlt（和四视图的横条纹同一节奏）。 */
    // 生成躯干某个面（front/back/side）的贴图函数：上下压暗、可选横条纹，正面加前襟与口袋线，背面加背带压肩
    function torsoFace(face) {
      // 实际绘制该躯干面的箭头函数：按行铺底色/条纹，再叠受光边、暗边、腰部暗线与正背面细节
      return (v2, C2, t, W, H) => {
        const stripe = v.clothPattern === 'stripe';
        put(t, 0, 0, W, 1, C.coatL);
        for (let r = 1; r < H - 1; r++) put(t, 0, r, W, 1, (stripe && ((r / 2 | 0) % 2 === 1)) ? C.alt : C.coat);
        put(t, 0, H - 1, W, 1, C.coatD);
        put(t, 0, 1, 1, H - 2, stripe ? C.altD : C.coatL);
        put(t, W - 1, 1, 1, H - 2, C.coatD);
        if (H > 6) put(t, 0, 4, W, 1, 'rgba(0,0,0,.13)');
        if (face === 'front' && W >= 6) {
          put(t, W >> 1, 1, 1, H - 2, C.coatD);                                // 前襟
          put(t, 1, H - 3, 2, 1, C.coatD); put(t, W - 3, H - 3, 2, 1, C.coatD); // 口袋线（关于中线镜像）
        } else if (face === 'back' && W >= 6) {
          put(t, 1, 0, 1, 2, C.packD); put(t, W - 2, 0, 1, 2, C.packD);         // 背带压肩
        }
      };
    }
    // 躯干顶面贴图：整面受光色，前沿再提亮一行
    const torsoTop = (v2, C2, t, W, D) => { put(t, 0, 0, W, D, C.coatL); put(t, 0, 0, W, 1, shade(C.coatL, .12)) };

    /* 手臂：袖子（条纹跟躯干同一节奏）+ 袖口压暗 + 底下两行是手 */
    // 手臂贴图：袖子（条纹节奏与躯干一致）+ 袖口压暗一行 + 底部两行手（皮肤受光与暗部）
    function armFace(v2, C2, t, W, H) {
      const stripe = v.clothPattern === 'stripe';
      for (let r = 0; r < H - 2; r++) put(t, 0, r, W, 1, (stripe && ((r / 2 | 0) % 2 === 1)) ? C.alt : C.coat);
      put(t, 0, H - 3, W, 1, C.coatD);
      put(t, 0, H - 2, W, 1, C.skin);
      put(t, 0, H - 1, W, 1, C.skinD);
    }
    /* 腿：裤子到底，最后两行鞋（鞋面那行受光）。顶面不画 —— 和躯干底面共面，画了会打架。 */
    // 腿部贴图：裤子为主、裤脚压暗一行、最后两行是鞋（鞋面提亮、鞋底压暗）
    function legFace(v2, C2, t, W, H) {
      put(t, 0, 0, W, H - 2, C.pant);
      put(t, 0, H - 3, W, 1, C.pantD);
      put(t, 0, H - 2, W, 1, C.shoeL);
      put(t, 0, H - 1, W, 1, C.shoe);
    }
    /* 附加块（书包/帽子/围巾/发束/扎带）三段：顶行受光、中间主色、底行压暗。
       ⚠️ 矮块（帽壳 1.8 / 围巾 1.1）不能再按"整行"分：三条各占 1 行的话，后画的
          暗行会把主色整个盖掉，配饰染色等于没染。按高度切比例，主色保证有活着的一带。 */
    // 生成「三段式」附加块（书包/帽子/围巾/发束/扎带）的贴图函数：高块按顶亮/中主色/底暗分行，矮块按高度比例切分，保证主色始终可见
    const slab = (light, base, dark) => (v2, C2, t, W, H) => {
      if (H >= 3) { put(t, 0, 0, W, 1, light); put(t, 0, 1, W, H - 2, base); put(t, 0, H - 1, W, 1, dark); return }
      const top = Math.max(.34, H * .28), bot = Math.max(.3, H * .24);
      put(t, 0, 0, W, top, light);
      put(t, 0, top, W, Math.max(.18, H - top - bot), base);
      put(t, 0, H - bot, W, bot, dark);
    };
    // 生成纯色贴图函数：整个面都铺同一种颜色 c
    const fill = c => (v2, C2, t, W, H) => { put(t, 0, 0, W, H, c) };
    // 组装某一类部件的五面贴图表：前后左右共用同一生成器，顶面/底面可单独指定，缺省不画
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
  // 把规范化配方装配成盒子清单：头/颈/躯干/双臂/双腿/书包常驻，再按发型追加辫子或发髻、按配饰追加帽子/围巾，并算出包围盒参数
  function buildModel(v) {
    const C = palette(v), tex = texSet(v, C);
    const B = [];
    // 登记一个盒子：按 kind 挂上对应的贴图表，再放进盒子清单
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
  // 固定的相机空间光源方向（左上前方，已归一化），模型转动时各面明暗随之变化，转动感由此而来
  const LIGHT = (() => { const l = [-0.34, 0.86, 0.38], m = Math.hypot(l[0], l[1], l[2]); return l.map(x => x / m) })();
  // 按面法线算受光系数：与光源方向点积后映射到 -0.30..0.22，负值压暗、正值提亮
  const faceLight = n => clamp(-0.06 + 0.32 * (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]), -0.30, 0.22);
  // 六个面 id 到贴图表键名的映射（左右两面共用 side 贴图）
  const FACE_KEY = { front: 'front', back: 'back', right: 'side', left: 'side', top: 'top', bottom: 'bottom' };

  // 核心绘制：按 yaw/pitch 旋转并按正交投影画到画布，先画接地影，再按画家算法由远及近逐面贴图并叠加光照
  function draw(ctx, model, o) {
    const yaw = o.yaw * Math.PI / 180, pitch = o.pitch * Math.PI / 180;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // 旋转一个三维点：先绕 y 轴水平转 yaw，再绕 x 轴俯仰 pitch
    const rot = (x, y, z) => {
      const rx = x * cy + z * sy, rz = -x * sy + z * cy;
      return [rx, y * cp - rz * sp, y * sp + rz * cp];
    };
    const S = o.scale, ox = o.cx, oy = o.cy, mid = model.centerY;
    // 把世界坐标点（高度以模型垂直中心为基准）旋转并投影成画布坐标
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

    /* 收集可见面：背面剔除（法线转完 z≤0 一律不要），深度取四角均值。 */
    const quads = [];
    for (let bi = 0; bi < model.boxes.length; bi++) {
      const b = model.boxes[bi];
      for (const f of FACES) {
        const n = rot(f.n[0], f.n[1], f.n[2]);
        if (n[2] <= 0.0001) continue;
        const nu = f.nu(b), nv = f.nv(b);
        if (nu <= 0 || nv <= 0) continue;
        const O = f.O(b), A = f.Au, V = f.Av;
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
  // 计算让模型转一整圈都不出画的缩放比例：横向按最大跨度留余量、纵向按身高留余量，再乘整体 0.90 与用户缩放
  function fit(model, W, H, zoom) {
    return Math.max(1, Math.min(H / (model.spanY + 1.6), W / (model.spanH + 1.6)) * 0.90 * (zoom || 1));
  }

  /* ---------- §9 查看器：按住拖动 360°、滚轮缩放、自转、四个视角快捷键 ---------- */
  // 俯仰角可调范围（度）：允许略微仰视到 -14°，俯视到 74°
  const PITCH_MIN = -14, PITCH_MAX = 74;
  // 四个预设视角按钮对应的 [水平角, 俯仰角]
  const VIEW = { front: [0, 12], left: [-90, 12], right: [90, 12], back: [180, 15] };
  // 查看器的骨架 HTML（模板字符串）：画布舞台 + 提示语 + 视角/缩放/自转/复位按钮条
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

  // 创建一个查看器实例：搭 DOM、维护视角/缩放/自转/模型状态，绑定拖动、滚轮、键盘与按钮交互，返回可控制的 api 对象
  function create(look, opts) {
    opts = opts || {};
    /* 自定义模型：不传就还是那 12 个字段的小人配方（老宿主一字不改）；传了就是一个
       (输入) => model 的函数，猫/道具/任何方块模型都能借这套相机、光照和画家算法。
       model 必须自带 look / C —— §7 的贴图生成器读的是这两个字段。
       见 cat-dex/cat-3d.js。 */
    // 决定用哪套模型构建函数：默认把 look 规范化后走 buildModel；宿主传 opts.buildModel 可换成任意自定义模型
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

    // 按容器当前尺寸与设备像素比重设画布分辨率，并调用 draw() 画一帧；容器不在文档或不可见时返回 false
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
    // 换一套形象配方：重新构建模型并立刻重绘，返回 api 便于链式调用
    function setLook(next) { v.model = build(next); v.look = v.model.look; v.dirty = true; render(); return api }

    // 动画循环：推进视角补间、执行自转、按需重绘；没有自转/补间/拖动或面板不可见时自行停止，不留后台空转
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
    // 确保动画循环已启动：当前没有挂起的动画帧时补一个
    function kick() { if (!v.raf) v.raf = requestAnimationFrame(loop) }

    // 切到某个预设视角：按最短旋转路径计算目标角并做 320ms 缓动补间，同时关掉自转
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
    // 复位：缩放回到 1，并缓动回到正面视角
    function reset() { v.zoom = 1; return setView('front') }

    if (live) {
      cv.style.touchAction = 'none';
      cv.tabIndex = 0;
      // 指针按下：只响应左键，记录拖动起点与当时视角并捕获指针，准备旋转
      cv.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        v.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: v.yaw, pitch: v.pitch };
        v.tween = null;
        cv.setPointerCapture(e.pointerId);
        e.preventDefault();
      });
      // 指针拖动：横向位移转水平角、纵向位移调俯仰（夹在 PITCH_MIN~PITCH_MAX 内），实时重绘
      cv.addEventListener('pointermove', e => {
        const d = v.drag;
        if (!d || e.pointerId !== d.id) return;
        v.yaw = wrap180(d.yaw + (e.clientX - d.x) * 0.45);
        v.pitch = clamp(d.pitch - (e.clientY - d.y) * 0.34, PITCH_MIN, PITCH_MAX);
        v.dirty = true; render();
      });
      // 结束拖动：指针抬起或被取消时清掉拖动状态并恢复动效循环
      const up = e => { if (v.drag && e.pointerId === v.drag.id) { v.drag = null; kick() } };
      cv.addEventListener('pointerup', up);
      cv.addEventListener('pointercancel', up);
      // 指针捕获意外丢失（如被系统打断）时同样清掉拖动状态
      cv.addEventListener('lostpointercapture', () => { v.drag = null });
      // 滚轮缩放：向上滚放大、向下滚缩小，缩放夹在 0.6~2.6，并阻止页面跟着滚动
      cv.addEventListener('wheel', e => {
        e.preventDefault();
        v.zoom = clamp(v.zoom * (e.deltaY > 0 ? 0.9 : 1.1), 0.6, 2.6);
        v.dirty = true; render();
      }, { passive: false });
      // 键盘控制：左右方向键转水平角、上下方向键调俯仰、加减号缩放、R 键复位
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
      // 按钮条点击委托：视角按钮切预设视角，自转按钮开关，+/- 缩放，复位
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
      // 订阅画布尺寸变化（面板从隐藏变可见、窗口缩放等）：一有变化就标脏并启动重绘循环
      if (window.ResizeObserver) v.ro = new ResizeObserver(() => { v.dirty = true; kick() }), v.ro.observe(cv);
    }

    // 对外控制接口：元素引用、状态快照、换配方、强制重绘、预设视角、复位、尺寸变更、导出、销毁
    const api = {
      el, canvas: cv,
      // 读取当前状态快照：水平角/俯仰角取整、缩放保留两位小数，附带自转开关与当前形象配方
      get state() { return { yaw: Math.round(v.yaw), pitch: Math.round(v.pitch), zoom: +v.zoom.toFixed(2), spin: v.spin, look: v.look } },
      setLook,
      // 强制标脏并同步重绘一帧，返回 api 以便链式调用
      render: () => { v.dirty = true; render(); return api },
      setView, reset,
      // 容器尺寸变化后调用：标脏并启动动画循环重绘，返回 api
      resize: () => { v.dirty = true; kick(); return api },
      // 把当前画布画面导出成 dataURL（默认 PNG 格式）
      snapshot: type => cv.toDataURL(type || 'image/png'),
      // 销毁实例：取消挂起的动画帧、断开尺寸观察、把根节点从 DOM 移除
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
  // 把查看器挂到指定容器：同容器已有同模型的实例就复用并只换配方，否则销毁旧实例后重建，挂载完成再补画一帧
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
  // 从容器卸载查看器：销毁实例并清掉容器上的引用，返回之前是否存在实例
  function unmount(container) {
    const p = container && container.__p3d;
    if (p) { p.destroy(); delete container.__p3d }
    return !!p;
  }

  /* renderTo：给一块现成的 canvas 画一张静态 3D（导出图片、别人自己做缩略图用）。
     没有布局可量 ⇒ 尺寸按参数来，和 §9 走同一个 draw()。 */
  // 在给定的现成 canvas 上渲染一张静态 3D 图（不依赖页面布局）：按 opt 指定宽高、视角、缩放与阴影，并乘设备像素比
  function renderTo(cv, look, opt) {
    opt = opt || {};
    // 选择模型构建函数：默认规范化 look 后走 buildModel，也可由 opt.buildModel 传入自定义构建函数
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

  // 对外导出：版本号、默认配方、规范化/调色板/面定义、模型构建、查看器创建/挂载/卸载、静态渲染与离屏快照
  window.Pixel3D = {
    VERSION, FALLBACK, normLook, palette, FACES,
    // 只构建模型数据而不渲染：给需要几何信息或自行绘制的调用方使用
    model: look => buildModel(normLook(look)),
    create, mount, unmount, renderTo,
    // 离屏快照：临时建一个画布渲染后转成 PNG dataURL，不依赖 DOM 布局
    snapshot: (look, opt) => {                            // 无 DOM：离屏画一张再转 dataURL
      const cv = document.createElement('canvas');
      renderTo(cv, look, Object.assign({ width: 140, height: 176 }, opt));
      return cv.toDataURL('image/png');
    }
  };
})();
