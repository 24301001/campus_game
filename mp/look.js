/* 照片 → 形象完全在浏览器处理：定位脸、分区取色并拼装像素部件。
   认不出脸时会用默认脸框和可手动调整的配方。服务端只保存 look，不接收照片。 */
(() => {
  /* 默认形象配方：照片识别失败或字段非法时的兜底值（肤色/脸型/发型/发色/五官/上衣/裤子/配饰/书包）。 */
  const fallback = {special:'',skin:'#e0ae87',faceShape:'round',hairStyle:'short',hairColor:'#3c291f',eye:'round',eyeColor:'#238d9a',mouth:'soft',cloth:'#f1f0ea',clothAlt:'#293944',clothPattern:'stripe',pants:'#3d5274',acc:'none',accColor:'#b67a56',packColor:'#b4552f'};
  /* 上一版默认配方：isDefault 判定“未改过的默认形象”时一并比对，兼容老存档。 */
  const previousFallback = {skin:'#f2c9a0',faceShape:'round',hairStyle:'short',hairColor:'#30251e',eye:'round',eyeColor:'#332a2b',mouth:'soft',cloth:'#c94954',clothAlt:'#f3eee7',clothPattern:'solid',pants:'#38516d',acc:'none',accColor:'#b67a56'};
  /* 最初版默认配方（字段较少）：同样用于 isDefault 的历史兼容比对。 */
  const oldFallback = {skin:'#e9bb92',hairStyle:'short',hairColor:'#241d1a',eye:'round',cloth:'#3f6ea8',pants:'#454c5a',acc:'none'};
  /* 精灵画布缓存：key 由配方/方向/步态组成，超过 768 条整体清空，防止内存无限增长。 */
  const cache = new Map();
  // 把 [r,g,b] 数值数组转成 #rrggbb 十六进制颜色（自动钳制到 0~255）。
  const hex = ([r,g,b]) => '#' + [r,g,b].map(x => Math.max(0,Math.min(255,Math.round(x))).toString(16).padStart(2,'0')).join('');
  // 把 #rrggbb 颜色解析回 [r,g,b] 数组。
  const rgb = h => [1,3,5].map(i => parseInt(h.slice(i,i+2),16));
  // 计算两个 RGB 颜色在三维色空间里的欧氏距离，用于判断颜色是否相近。
  const dist = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  /* 提亮偏暖、压暗偏冷（地图 shade 同一条式子）：中性灰的加减在像素画里会让衣服发脏，
     高光往暖、阴影往冷才有体积感。 */
  // 按系数 k 给颜色做暖色提亮(k>0)或冷色压暗(k<0)，返回新的十六进制颜色。
  const shade=(h,k)=>{const c=rgb(h);return hex(k>=0
    ? [c[0]+(255-c[0])*k, c[1]+(255-c[1])*k*0.93, c[2]+(255-c[2])*k*0.80]
    : [c[0]*(1+k*1.08), c[1]*(1+k), c[2]*(1+k*0.86)]);};
  // 规范化形象配方：以 fallback 为底，剔除非法颜色/枚举值，保证下游拿到的字段都合法。
  const norm = value => {
    const v=value&&typeof value==='object'?value:{};
    const result={...fallback};
    for(const k of ['skin','hairColor','eyeColor','cloth','clothAlt','pants','accColor','packColor'])if(typeof v[k]==='string'&&/^#[0-9a-f]{6}$/i.test(v[k]))result[k]=v[k].toLowerCase();
    if(['short','mid','long','ponytail','bun','twintails'].includes(v.hairStyle))result.hairStyle=v.hairStyle;
    if(['square','round'].includes(v.faceShape))result.faceShape=v.faceShape;
    if(['round','narrow','dot'].includes(v.eye))result.eye=v.eye;
    if(['soft','smile'].includes(v.mouth))result.mouth=v.mouth;
    if(['none','glasses','cap','scarf','santa'].includes(v.acc))result.acc=v.acc;
    if(['solid','stripe'].includes(v.clothPattern))result.clothPattern=v.clothPattern;
    /* 特殊皮肤：固定成品形象，不吃任何形象配方（2026-11-25）。 */
    if(/^(pony(-(pp|aj|fs|ra|rd))?|conan|conan2|ran|ai|shin|masao|nene|bo|kazama|kazama2|peppa|shin2|aiai|nk)$/.test(v.special))result.special=v.special;
    return result;
  };
  // 判断配方是否与任一历史默认配方等价（JSON 比对），用于区分“没捏过脸”的默认形象。
  const isDefault = value => [fallback,previousFallback,oldFallback].some(v=>JSON.stringify(norm(value))===JSON.stringify(norm(v)));
  /* 骨架照搬地图自带的 buildChar（像素校园_全校地图.html 第 4710 行起）：4.3 头身 ——
     头 6 行（第 1..6 行）· 颈 1 行 · 躯干 9 行（8..16）· 腿 8 行（17..24）· 鞋 2 行（25..26），
     头宽 7 格（x6..12），眼睛各 1 格（x7 与 x11，关于脸中线 x9 镜像，和嘴 x8..x10 同轴），落地锚点 (9,27)，最后统一过一遍彩色自动描边。
     ⚠️ 以前这套 look 是自己一套 8 行大头 + 2×2 眼白的画法，玩家往街上一站就和地图上
        所有 NPC 不像同一种人（头大一号、眼大两号、还没有收边）—— 这是"形象很怪"的根因。
     ⚠️ 五官一律以 HY（会随走路起伏）为基准，不能用绝对行号，否则抬身那一帧脸会散。 */
  /* 步态帧表：6 帧（0..3 走路、4..5 站立），字段含义 m 镜/步相位、fl 抬脚、spread 跨开、bob 身体起伏、sw 摆臂。 */
  const GAIT = [
    { m: 1, fl: 2, spread: 1, bob: 0, sw: 0 },
    { m: 0, fl: 2, spread: 0, bob: 1, sw: 1 },
    { m: 2, fl: 1, spread: 1, bob: 0, sw: 1 },
    { m: 0, fl: 1, spread: 0, bob: 1, sw: 0 },
    { m: 0, fl: 0, spread: 0, bob: 0, sw: 0 },
    { m: 0, fl: 0, spread: 0, bob: 1, sw: 0 }
  ];
  /* 自动描边：不用纯黑（像素画里太硬显脏），取相邻实心像素的颜色压暗补 1px 收边 ——
     头发的边=更黑的头发、袖子的边=更深的蓝。和地图 outlineSprite 同一口径。 */
  // 给画布上的精灵自动描 1px 彩色描边：用相邻实心像素颜色乘 k 压暗，填到透明边缘像素上。
  function outlineSprite(c, k) {
    const g = c.getContext('2d'), W = c.width, H = c.height;
    const d = g.getImageData(0, 0, W, H).data;
    // 取 (x,y) 处实心像素（alpha>40）的 RGBA 起始下标，越界或透明返回 -1。
    const src = (x, y) => (x >= 0 && y >= 0 && x < W && y < H && d[(y * W + x) * 4 + 3] > 40) ? (y * W + x) * 4 : -1;
    const NB = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const edge = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (d[(y * W + x) * 4 + 3] > 40) continue;
      for (let n = 0; n < 4; n++) { const j = src(x + NB[n][0], y + NB[n][1]); if (j >= 0) { edge.push(x, y, j); break } }
    }
    for (let i = 0; i < edge.length; i += 3) {
      const j = edge[i + 2];
      g.fillStyle = 'rgb(' + ((d[j] * k) | 0) + ',' + ((d[j + 1] * k) | 0) + ',' + ((d[j + 2] * k) | 0) + ')';
      g.fillRect(edge[i], edge[i + 1], 1, 1);
    }
  }
  /* 接地影：分几层由深到浅的像素椭圆叠在一起（地图 shadowBlob 同一口径），
     比一个实心椭圆柔和，也不会有抗锯齿的灰边。 */
  // 在画布 g 上以 (bx,by) 为中心画分层的像素椭圆接地影（rx/ry 半径、alpha 总透明度、layers 层数）。
  function shadowBlob(g, bx, by, rx, ry, alpha, layers) {
    const L = layers || 4, step = alpha / L;
    for (let i = L; i >= 1; i--) {
      const t = i / L, w = Math.max(1, Math.round(rx * t)), h = Math.max(1, Math.round(ry * t));
      g.fillStyle = 'rgba(14,18,28,' + step.toFixed(3) + ')';
      for (let y = -h; y <= h; y++) {
        const q = 1 - (y * y) / (h * h);
        if (q <= 0) continue;
        const dx = Math.floor(w * Math.sqrt(q));
        g.fillRect(Math.round(bx - dx), Math.round(by + y), dx * 2 + 1, 1);
      }
    }
  }
  // 按配方 look 绘制 18×30 像素小人：dir 朝向、step 步态帧、crouched 蹲姿；先画头/身/腿，再叠发型与配饰，最后描边加影子。
  function paint(look, dir, step, crouched, pose) {
    const v = norm(look), c = document.createElement('canvas'); c.width = 18; c.height = v.acc==='santa'?36:30;
    if(v.acc==='santa')c.getContext('2d').translate(0,6);
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const side = dir === 'left' || dir === 'right', back = dir === 'up', flip = dir === 'right';
    const C = {
      skin: v.skin, skinL: shade(v.skin, .14), skinD: shade(v.skin, -.20),
      hair: v.hairColor, hairXL: shade(v.hairColor, .42), hairL: shade(v.hairColor, .22),
      hairM: shade(v.hairColor, -.15), hairD: shade(v.hairColor, -.34),
      coat: v.cloth, coatL: shade(v.cloth, .20), coatD: shade(v.cloth, -.26),
      pant: v.pants, pantL: shade(v.pants, .18), pantD: shade(v.pants, -.23),
      shoe: '#26282e', shoeL: '#454a54', eye: v.eyeColor,
      pack: v.packColor, packL: shade(v.packColor,.18), packD: shade(v.packColor,-.24),   // 与地图 A2 同款书包：进图后 silhouette 才对得上
      tie: shade(v.cloth, .30)
    };
    // 画实心矩形；朝右(flip)时按 x 做水平镜像，宽或高非正直接跳过。
    function px(x, y, w, h, col) { if (w > 0 && h > 0) { g.fillStyle = col; g.fillRect(flip ? 18 - x - w : x, y, w, h) } }
    // 画实心矩形但不做镜像，用于不需要翻转的固定坐标绘制。
    function pxr(x, y, w, h, col) { if (w > 0 && h > 0) { g.fillStyle = col; g.fillRect(x, y, w, h) } }
    const cx = 9, HW = 10, H2 = 5, HH = 9, FACE = 4, SHOE_TOP = 25;
    const F = crouched ? { m: 0, fl: 0, spread: 0, bob: 0, sw: 0 } : (GAIT[step] || GAIT[4]);
    // Walking is carried by feet and arms. Moving the whole head by one source
    // pixel becomes a three-pixel jolt in close view and shakes the name tag.
    const b = step < 4 ? 0 : F.bob;
    const TOP = crouched ? 8 : 1, TORSO = crouched ? 4 : 7;
    const HY = TOP + b, ty = TOP + HH + 1 + b, ly = TOP + HH + 1 + TORSO + b;
    const KNEE = crouched ? 23 : 21, ARMR = crouched ? 4 : 5;
    const EY = HY + 6; // 眼睛下沿离脸的下边界只留 1 行（参考图就是这样），上排睫毛在第 6 行

    /* ---------- 躯干：肩宽 9 → 腰宽 7 → 衣摆压实腰线（逐格照搬 buildChar 的 torso） ---------- */
    // 画正面/背面躯干：肩宽 9 收腰到 7，含受光/背光面、前襟、口袋线、背面书包与条纹。
    function torsoFront() {
      px(cx - 4, ty, 9, 1, C.coatL);                               // 肩顶受光
      const chest = Math.max(2, TORSO - 3);
      px(cx - 4, ty + 1, 9, chest, C.coat);                        // 胸
      px(cx - 3, ty + 1 + chest, 7, TORSO - 1 - chest, C.coat);    // 腰（左右各收 1px）
      px(cx - 4, ty + 1, 2, TORSO - 1, C.coatL);                   // 左侧受光面
      px(cx + 3, ty + 1, 1, TORSO - 1, C.coatD);                   // 右侧背光面
      px(cx - 4, ty + chest, 9, 1, 'rgba(0,0,0,0.13)');            // 胸腰分界
      px(cx - 3, ty + TORSO - 1, 7, 1, C.coatD);                   // 衣摆
      if (back) {
        px(cx - 3, ty + 1, 7, TORSO - 4, C.pack);                  // 书包
        px(cx - 3, ty + 1, 7, 1, C.packL);
        px(cx + 2, ty + 1, 1, TORSO - 4, C.packD);
        px(cx - 2, ty - 1, 5, 1, 'rgba(0,0,0,0.26)');              // 背带压肩
      } else {
        if (!crouched) {
          px(cx - 2, ty + 1, 2, 1, C.coatL);                  // collar catches the light
          px(cx + 1, ty + 1, 2, 1, C.coatL);
          px(cx - 1, ty + 2, 1, 1, C.skinD);                  // a narrow V at the neckline
        }
        px(cx, ty + 1, 1, TORSO - 2, C.coatD);                     // 前襟
        if (!crouched) px(cx - 2, ty + chest + 2, 4, 1, C.coatD);  // 口袋线（蹲姿躯干只有 4 行，画不下）
      }
      if (v.clothPattern === 'stripe' && !back) for (let r = ty + 2; r < ty + TORSO - 1; r += 3) { px(cx - 4, r, 9, 1, v.clothAlt); px(cx - 6, r + 1, 2, 1, v.clothAlt); px(cx + 5, r + 1, 2, 1, v.clothAlt) }
    }
    // 画正面/背面双臂与手：左右臂随步态上下错开摆动。
    function armsFront() {
      const aL = ty + 1 + F.sw, aR = ty + 1 + ((step === 4 || crouched) ? 0 : (F.sw ? 0 : 1));
      px(cx - 6, aL, 2, ARMR, back ? C.coat : C.coatL); px(cx - 6, aL + ((ARMR / 2) | 0), 1, 1, C.coatD);
      px(cx - 6, aL + ARMR, 2, 2, C.skin);
      px(cx + 5, aR, 2, ARMR, C.coatD); px(cx + 6, aR + ((ARMR / 2) | 0), 1, 1, C.hairD);
      px(cx + 5, aR + ARMR, 2, 2, C.skinD);
    }
    // 画正面双腿与鞋：按步态帧决定两腿是否跨开、抬脚以及左右明暗。
    function legsFront() {
      // 画一条正面腿：大腿到膝盖、小腿到鞋、鞋宽 4 格，up 为抬脚像素。
      function one(x, shx, edge, edgeCol, up) {
        const knee = KNEE - up, bot = SHOE_TOP - up;
        /* 大腿定长到 KNEE-1，小腿从 knee 起严丝合缝（照 buildChar.legs）：
           若把大腿缩短 1px 让小腿上移，会在 KNEE-1 留一条 1px 空洞，描边把它填成一圈深色，
           肉眼看是腿中段断了一格。 */
        px(x, ly, 3, KNEE - ly, C.pant); px(x + edge, ly, 1, KNEE - ly, edgeCol);
        px(x, ly, 3, 1, 'rgba(0,0,0,0.18)');
        px(x, knee, 3, bot - knee, C.pant); px(x, knee, 3, 1, shade(C.pant, -.20));
        px(shx, bot, 4, 2, C.shoe); px(shx, bot, 4, 1, C.shoeL);   // 鞋比腿宽 1px：脚是横的
      }
      const d = F.spread ? 1 : 0;
      one(cx - 3 - d, cx - 4 - d, 0, C.pantL, F.fl === 1 ? 1 : 0);
      one(cx + 1 + d, cx + 1 + d, 2, C.pantD, F.fl === 2 ? 1 : 0);
    }
    /* ---------- 侧视：厚度 6px，前臂摆到身前，两条腿靠横向错位表达迈步 ---------- */
    // 画侧视躯干与背包：厚度 6px，含领口、背包、条纹以及以肩为圆心摆动的近侧手臂。
    function bodySide() {
      px(cx - 3, ty, 6, 1, C.coatL); px(cx - 3, ty + 1, 6, TORSO - 1, C.coat);
      if (!crouched) px(cx - 3, ty + 1, 2, 1, C.coatL);          // side collar
      px(cx - 3, ty + 1, 1, TORSO - 1, C.coatL); px(cx + 2, ty + 1, 1, TORSO - 1, C.coatD);
      px(cx - 3, ty + TORSO - 1, 6, 1, C.coatD);
      px(cx + 1, ty + 1, 3, TORSO - 3, C.pack);                    // 书包露在背后
      px(cx + 3, ty + 1, 1, TORSO - 3, C.packD);
      px(cx + 1, ty + 1, 3, 1, C.packL);
      if (v.clothPattern === 'stripe') for (let r = ty + 2; r < ty + TORSO - 1; r += 3) px(cx - 3, r, 6, 1, v.clothAlt);
      /* ⚠️ 侧视摆臂＝**以肩膀为圆心前后摆**，不是整条胳膊横着平移：
         肩点固定在 (cx-3, ty+2)，正好压在躯干最前那一列，越往下偏得越多，手最后落在 swing 处 ——
         画出来是一条斜着的胳膊，走路才有钟摆感。
         近侧腿跨前的那两帧（0、2）胳膊反着来：0 帧向后 +3、2 帧向前 -3，通过帧 ±2。 */
      const swing = crouched ? -3 : ([3, 2, -3, -2][step] || 0);
      const sgn = Math.sign(swing);
      for (let i = 0; i < ARMR; i++) px(cx - 3 + sgn * Math.round(Math.abs(swing) * i / ARMR), ty + 2 + i, 2, 1, C.coatL);
      px(cx - 3 + swing, ty + 2 + ARMR, 2, 2, C.skin);
    }
    // 画侧视双腿：按步态相位组合前后腿的上下位置与鞋位，表现一条腿支撑、一条腿迈过。
    function legsSide() {
      // One foot plants while the other passes one pixel above the ground.
      // The old passing frames drew both legs and both shoes on the same
      // columns, which looked like a rigid figure sliding across the map.
      // 画侧视一条腿：upper/lower 为大腿/小腿列，shoe 为鞋列，raised 抬起 1px，light 决定受光侧。
      function leg(upper, lower, shoe, raised, light) {
        const foot = SHOE_TOP - (raised ? 1 : 0);
        px(upper, ly, 3, KNEE - ly, C.pant);
        px(upper + (light ? 0 : 2), ly, 1, KNEE - ly, light ? C.pantL : C.pantD);
        px(lower, KNEE, 3, foot - KNEE, C.pant);
        px(lower, KNEE, 3, 1, C.pantD); // articulated knee
        px(shoe, foot, 4, 2, C.shoe);
        px(shoe, foot, 4, 1, C.shoeL);
      }
      const phase = crouched ? 4 : step;
      if (phase === 0) { leg(cx, cx + 1, cx + 1, false, false); leg(cx - 2, cx - 3, cx - 4, false, true); }
      else if (phase === 1) { leg(cx, cx + 1, cx, true, false); leg(cx - 2, cx - 2, cx - 3, false, true); }
      else if (phase === 2) { leg(cx - 2, cx - 3, cx - 4, false, false); leg(cx, cx + 1, cx + 1, false, true); }
      else if (phase === 3) { leg(cx - 2, cx - 3, cx - 4, true, false); leg(cx, cx, cx, false, true); }
      else { leg(cx - 2, cx - 2, cx - 3, false, true); leg(cx, cx, cx, false, false); }
    }

    /* ---------- 头与五官（骨架逐格照搬 buildChar 的 head / sideBody） ----------
       ⚠️ 脸的可用列是 x6..x12（共 7 列，中线 **x9**），嘴 x8..x10、下颌 x7..x11 都以 x9 对称。
          地图权威画法（buildChar.head，像素校园_全校地图.html 第 4758 行）两眼落在 x7、x10，
          中线其实是 8.5 ⇒ 眼睛整排比嘴往左偏半格，18×30 放大 6 倍就是 3 屏幕像素的歪，
          看着就是"嘴和眼睛对不上"。这一版把右眼挪到 x11，两眼 {x7}{x11} 真正关于 x9 镜像，
          地图那两处正脸（4759 / 5006）同步改，玩家和 NPC 仍逐格一致。
          三档眼型只在"往哪个方向多占一格"上做文章：
            豆豆眼  1 列 × 1 行（x7、x11 @ EY）
            圆眼    1 列 × 2 行（往**上**长一行到 EY-1，两格同色）⇒ 竖着大一圈
            细眼    2 列 × 1 行（{x7,x8} 与 {x10,x11} @ EY，全瞳孔实色，往**内**扩一格）
       ⚠️ 侧视只有靠近镜头这一只眼（x7）：细眼朝后拖成 2 格实线，圆眼往上长一行（EY-1）。
       ⚠️ 圆眼的上排画在配饰**之后**（eyesTop）：眼镜上沿正好压在 EY-1 这一行，
          先画眼睛会被镜框整条抹掉，三档又退回两种。 */
    const EYE_CORE = [cx - 2, cx + 2];   // 正面两眼（x7、x11：关于脸中线 x9 镜像，与嘴同轴）
    /* 圆眼上排那一格画**瞳孔同色**（整只眼 = 1 列 × 2 行实心）。
       ⚠️ 试过点一格 55% 白做"眼神光"：18×30 上读起来是眼睛顶上顶了颗白点 = 眉毛/反光，
          而且眼镜上沿（中性灰）和它亮度几乎一样，一戴眼镜圆眼就糊回豆豆眼。
          圆眼靠**高度**赢，不靠高光。 */
    // 画正面 2×2 双眼：上排虹膜、下排外侧白高光与内侧暗瞳孔，左右对称。
    function eyesFront() {
      /* 九张参考的统一画法：每只眼 2×2 共四个色块，**四个块全是眼睛，没有眉毛**。
         上排两格＝虹膜；下排外侧＝纯白高光，下排内侧＝压暗一档的虹膜（瞳孔）。
         左眼左下白、右眼右下白；两眼之间隔 2 格，中间正好是一块 2×2 皮肤。 */
      const L = cx - 3, R = cx + 1;
      const hi = shade(C.eye, .18), lo = shade(C.eye, -.22);
      px(L, EY, 1, 1, hi); px(L + 1, EY, 1, 1, C.eye);
      px(L, EY + 1, 1, 1, '#ffffff'); px(L + 1, EY + 1, 1, 1, lo);
      px(R, EY, 1, 1, C.eye); px(R + 1, EY, 1, 1, hi);
      px(R, EY + 1, 1, 1, lo); px(R + 1, EY + 1, 1, 1, '#ffffff');
    }
    // 画侧视单只 2×2 眼睛：前下角白高光、后下角瞳孔。
    function eyesSide() {
      /* 侧视只有一只 2×2 眼；前侧下角白，后侧下角瞳孔，上排两格虹膜。 */
      const L = cx - 3, hi = shade(C.eye, .18), lo = shade(C.eye, -.22);
      px(L, EY, 1, 1, hi); px(L + 1, EY, 1, 1, C.eye);
      px(L, EY + 1, 1, 1, '#ffffff'); px(L + 1, EY + 1, 1, 1, lo);
    }
    // 预留的圆眼上排补画钩子，目前为空实现（2×2 眼已在 eyesFront/eyesSide 里一次画完）。
    function eyesTop() { /* 2×2 已在 eyesFront/eyesSide 里一次画完 */ }
    /* 发顶 = 10×4 的方块色块阵（不是一条亮带）：4 档明暗，
       左上受光、右下压暗，中间夹几块深色断点 —— 参考图的头发就是这种“块很碎、色很多”的拼法。 */
    // 画 10×4 的发顶块状色块阵：4 档明暗、上窄下宽的轮廓和几处高光/压暗断点。
    function hairMass(y0) {
      const T = [C.hairD, C.hairM, C.hair, C.hairL, C.hairXL];
      /* 头不是纯方块：上面两行比下面窄 2 格（左右各缩 1 格），到第 2 行再向外踏出 1 格。
         先用 2×2 的大色块铺，再点几笔 1×2 挑染，保持“大块明暗 + 少量碎块”。 */
      const top = [4, 3, 3, 2];                                 // 上面 8 格（x=cx-3..cx+4）
      const low = [3, 2, 1, 2, 0];                              // 下面 10 格（x=cx-5..cx+4）
      for (let pc = 0; pc < 4; pc++) px(cx - 4 + pc * 2, y0, 2, 2, T[top[pc]]);
      for (let pc = 0; pc < 5; pc++) px(cx - H2 + pc * 2, y0 + 2, 2, 2, T[low[pc]]);
      px(cx - 2, y0 + 1, 1, 1, T[4]);                           // 顶部高光
      px(cx + 2, y0, 1, 1, T[3]);
      px(cx - H2 + 1, y0 + 3, 1, 1, T[0]);                      // 左下压暗
      px(cx + H2 - 2, y0 + 2, 1, 2, T[0]);                      // 右侧压暗
    }
    // 画正面头部与五官：发顶、鬓发、脸、刘海、眉块、眼睛、腮红与脖子。
    function headFront() {
      /* 头是上窄下宽的块：顶部 8 格，第 2 行踏出到 10 格；下部再往脖子收。
         第 4 行整条刘海（故意留 2 格脸色的缺口，做非齐刘海）；
         第 5 行整条刘海贴住眼睛；第 6..7 行 2×2 眼；第 8 行下巴；第 9 行脖子。
         眼距是皮肤，但它上面第 5 行是头发，不会连成一条“鼻子”。 */
      hairMass(HY);
      px(cx - H2 + 1, HY + 4, HW - 2, 4, C.skin);               // 脸 x=5..12，第 4..7 行
      px(cx - H2, HY + 4, 1, 4, C.hairL);                       // 左鬓发（第 4..7 行）
      px(cx - H2, HY + 6, 1, 1, C.hairM);
      px(cx + H2 - 1, HY + 4, 1, 4, C.hairD);                   // 右鬓发（第 4..7 行）
      px(cx - H2 + 1, HY + 6, 1, 1, C.skinL);                   // 左脸受光（只到眼下）
      px(cx + H2 - 2, HY + 6, 1, 1, C.skinD);                   // 右脸背光
      px(cx - H2 + 1, HY + 8, HW - 2, 1, C.skin);               // 下巴整条 8 格：脸一直到底
      px(cx - 2, HY + 9, 4, 1, C.skinD);                        // 脖子 x=7..10，发梢用 1.4 倍大块单独叠
      px(cx - H2, HY + 4, HW, 1, C.hair);                       // 第 4 行：整条刘海
      px(cx - H2, HY + 4, 2, 1, C.hairL);
      px(cx - H2 + 3, HY + 4, 2, 1, C.hairL);
      px(cx + 1, HY + 4, 2, 1, C.hairM);
      px(cx + H2 - 1, HY + 4, 1, 1, C.hairD);
      px(cx - H2, HY + 5, HW, 1, C.hair);                       // 第 5 行：整条刘海，紧贴眼睛
      px(cx - H2, HY + 5, 2, 1, C.hairM);
      px(cx - H2 + 2, HY + 5, 2, 1, C.hairL);
      px(cx - 1, HY + 5, 2, 1, C.hairM);
      px(cx + 1, HY + 5, 2, 1, C.hair);
      px(cx + H2 - 2, HY + 5, 2, 1, C.hairD);
      /* 眼睛正上方那一格：浅黑眉块和头发块交替。左眼上方 x=6 发、x=7 眉；右眼 x=10 眉、x=11 发。 */
      px(cx - 2, HY + 5, 1, 1, '#4a4650');
      px(cx + 1, HY + 5, 1, 1, '#4a4650');
      px(cx - 3, HY + 5, 1, 1, C.skin);                         // 非齐刘海：左眼外上方空 1 格脸色
      eyesFront();
      // 轻柔的腮红和短笑容随头部起伏，保留眼睛与发型的原有轮廓。
      const cheek = shade(C.skin, -.10);
      px(cx - H2 + 1, HY + 8, 1, 1, cheek);
      px(cx + H2 - 2, HY + 8, 1, 1, cheek);
      px(cx - 1, HY + 8, 2, 1, shade(C.skin, -.35));
    }
    // 画背面头部：整头头发、后脑暗块、发旋高光与脖子（后脑勺视角）。
    function headBack() {
      hairMass(HY);
      px(cx - H2, HY + 4, HW, 4, C.hair);                       // 第 4..7 行：10 格宽
      px(cx - H2, HY + 4, 1, 4, C.hairL);
      px(cx + H2 - 1, HY + 4, 1, 4, C.hairD);
      px(cx - 2, HY + 5, 3, 1, C.hairM);                        // 后脑暗块
      px(cx - 1, HY + 6, 2, 1, C.hairL);                        // 发旋小高光
      px(cx - H2 + 1, HY + 8, HW - 2, 1, C.hair);               // 第 8 行：8 格，收到脖子
      px(cx - H2 + 1, HY + 8, 1, 1, C.hairL);
      px(cx + H2 - 2, HY + 8, 1, 1, C.hairD);
      px(cx - 2, HY + 9, 4, 1, C.skinD);                        // 脖子 x=7..10，发梢用 1.4 倍大块单独叠
    }
    // 画侧视头部：前脸、后脑头发、刘海、眉块、侧眼与脖子。
    function headSide() {
      hairMass(HY);
      px(cx - H2, HY + 4, 6, 4, C.skin);                        // 前侧脸第 4..7 行
      px(cx + 1, HY + 4, H2, 4, C.hair);                        // 后脑第 4..7 行
      px(cx + 1, HY + 4, 1, 4, C.hairL);
      px(cx + H2 - 1, HY + 4, 1, 4, C.hairD);
      px(cx + 3, HY + 5, 2, 1, C.hairM);                        // 后脑中间暗块
      px(cx - H2, HY + 4, 6, 2, C.hair);                        // 刘海两行压满额头，紧贴眼睛
      px(cx - H2, HY + 4, 2, 1, C.hairL);
      px(cx - H2, HY + 5, 2, 1, C.hairM);
      px(cx - 3, HY + 5, 1, 1, C.skin);                         // 非齐刘海：侧面也空 1 格脸色
      px(cx - 2, HY + 5, 1, 1, '#4a4650');                      // 眼睛上方一格：眉毛块和头发块交替
      px(cx - H2, HY + 6, 1, 1, C.skinL);                       // 前脸受光
      px(cx - H2 + 2, HY + 8, 1, 1, C.skin);                    // 第 8 行：前侧脸（中长发的辫子在脑后，不占这一格）
      px(cx - 2, HY + 8, 3, 1, C.skin);                         // 第 8 行：脸 x=7..9
      px(cx + 1, HY + 8, H2 - 1, 1, C.hair);                    // 第 8 行：后脑 3 格
      px(cx - 2, HY + 9, 4, 1, C.skinD);                        // 脖子 x=7..10，发梢用 1.4 倍大块单独叠
      eyesSide();
    }
    /* ⚠️ 顺序不能反：先头/躯干再腿，腿压在躯干下沿（反过来衣摆会盖住大腿根）。 */
    if (side) { headSide(); bodySide(); legsSide(); }
    else if (back) { headBack(); torsoFront(); armsFront(); legsFront(); }
    else { headFront(); torsoFront(); armsFront(); legsFront(); }
    /* ---------- 发型：全部用地图长发钩子那一套工艺 ----------
       长发/中发＝贴在 x = cx±(H2+1) 这两列（正好是躯干最外两列）的细发帘，发梢两行压暗 ⇒
       它会自然压在肩头上，这就是"垂到肩"的样子，不用另算肩线。
       ⚠️ 四段发型都必须画在描边之前，否则这些 1px 细列拿不到彩色收边，3× 下像两片浮在肩上的色块。
       ⚠️ 侧视只画**后脑那一侧**（画的是朝左的人，后脑恒在 x 较大的一侧）；前面再挂一条
          会盖住五官，那不叫长发，那叫头发糊脸。 */
    /* 中发/长发＝脑后**一根**辫子，中发短、长发长；短发没有。
       头顶、鬓角、脸型三种发型完全一样，区别只有这条辫子（2026-11-25 用户口径）。
       背面看是一条 3 格宽的辫子；侧面从脑后垂下；正面从右后侧露 1 格，读得出"有辫子"。 */
    // 画中发/长发共用的脑后辫子：len 为长度，按背面/侧面/正面分别采用不同画法。
    function braid(len) {
      const top = HY + 7;                    // 从后脑下部开始垂，不占发顶
      for (let i = 0; i < len; i++) {
        const col = i < len - 2 ? C.hair : C.hairD;
        if (back) {
          px(cx - 1, top + i, 3, 1, col);                        // 辫子主体 3 格
          px(cx - 1, top + i, 1, 1, shade(col, -.18));           // 左缘压暗：读得出是圆柱
          px(cx + 1, top + i, 1, 1, shade(col, .10));            // 右缘受光
        } else if (side) {
          px(cx + H2 + 1, top + i, 2, 1, col);                   // 脑后一条，宽 2 格
          px(cx + H2 + 2, top + i, 1, 1, col === C.hairD ? C.hairD : shade(col, .10));
        } else {
          /* 正面：一根辫子扎在右侧、从耳后垂到肩外（手臂外侧那一列），
             明暗交替两行一换，读得出是一条辫子而不是一缕头发。 */
          px(cx + H2 + 2, top + i, 1, 1, i % 2 ? shade(col, -.10) : col);
        }
      }
    }
    if (v.hairStyle === 'mid') braid(8);
    if (v.hairStyle === 'long') braid(14);
    if (v.hairStyle === 'ponytail') {
      /* 马尾扎在脑后 ⇒ 三个视图说的是同一件事：**束根在头顶正中，尾巴往后垂**。
         正面只有束根那一小截 + 脑袋两侧各露 2 格尾巴边（旧代码正面画在 x13，读起来是侧马尾）。 */
      if (side) {
        px(cx + H2 - 1, HY + 2, 2, 1, C.tie);                   // 扎带（耳后）
        px(cx + H2, HY + 3, 1, 7, C.hairD);                     // 靠脑袋那列压暗：尾巴要和后脑分开
        px(cx + H2 + 1, HY + 3, 1, 7, C.hair);
        px(cx + H2, HY + 9, 2, 1, C.hairD);                     // 发梢
      } else if (back) {
        px(cx - 2, HY + 2, 5, 1, C.tie);                        // 扎带横压在后脑发上
        px(cx - 1, HY + 3, 3, 8, C.hair);
        px(cx - 2, HY + 3, 1, 8, C.hairD); px(cx + 2, HY + 3, 1, 8, C.hairD);
        px(cx - 1, HY + 9, 3, 2, C.hairD);
      } else {
        px(cx - 1, HY, 3, 1, C.tie);                            // 束根（头顶正中）
        px(cx - H2 - 1, HY + 3, 1, 2, C.hairD); px(cx + H2 + 1, HY + 3, 1, 2, C.hairD);
      }
    }
    if (v.hairStyle === 'bun') {
      /* 丸子头：头顶之外只剩 1 行可堆，光往上堆会读成"一顶扁帽子"。
         所以丸子**压在发顶两行上**（球的下半嵌进脑袋），靠自动描边给出圆轮廓，
         再用一道扎带把球和发顶切开，球才"站"在头上。 */
      const w = side ? 4 : 5, x0 = side ? cx - 1 : cx - 2;
      px(x0, HY - 1, w, 2, C.hair);
      px(x0, HY - 1, w - 1, 1, C.hairL);                        // 顶部受光
      px(x0 + w - 1, HY - 1, 1, 2, C.hairD);                    // 背光侧
      px(x0, HY + 1, w, 1, C.tie);                              // 扎带
    }
    if (v.hairStyle === 'twintails') {
      /* 双马尾：两束各 2 列宽，扎在耳下（第 HY+3 行）往下垂，压在袖子上方。
         贴头那列用主色、外侧那列压暗，两束才不会和脑袋糊成一片（连成一片就成头盔）。 */
      const LN = 8, top = HY + 3;
      // 画一束双马尾：inner 贴头列用主色、outer 外侧列压暗，发尾两行压暗、顶部画扎带。
      const one = (outer, inner) => {
        px(inner, top, 1, LN, C.hair);
        px(outer, top, 1, LN, C.hairD);
        px(inner, top + LN - 2, 1, 2, C.hairD);
        px(inner, top, 1, 1, C.tie);
      };
      if (side) one(cx + H2 + 1, cx + H2);
      else { one(cx - H2 - 2, cx - H2 - 1); one(cx + H2 + 2, cx + H2 + 1) }
    }
    /* ---------- 配饰：眼镜的几何直接取地图 C.glasses 那段（算法哥同款） ----------
       只画「上沿 + 左右外框 + 鼻梁」，**两眼那两格留空** ⇒ 眼睛从镜片后面透出来。
       18×30 上脸只有 4 行高，试过实心 3×3 镜框：一盖上去整张脸糊成一条黑带。
       ⚠️ 眼线行必须复用 EY 这同一个式子，不能写绝对行号 —— 否则走路抬身那一帧眼镜会脱开脸往上飘。
       ⚠️ 背向不画（后脑勺上凭空一副眼镜），并且一律画在描边之前，镜框才拿得到彩色收边。 */
    if (v.acc === 'glasses' && !back) {
      const frame = v.accColor, GE = EY;
      if (side) {
        px(cx - H2, GE - 1, 3, 1, frame);                       // 上沿（短，只罩得住那一只眼）
        px(cx - H2, GE, 1, 1, frame);                            // 外框
        px(cx, GE - 1, 3, 1, frame);                             // 镜腿：横过太阳穴压在后脑发上
      } else {
        /* 镜框左右两柱必须关于脸中线 x9 真镜像：左柱在 x6（脸的左边缘），右柱就得在 x12
           （脸的右边缘）。以前右柱写成 x11，一是左右不对称，二是正好盖住细眼朝外那一格，
           戴眼镜的细眼脸整排糊成一条黑带。上沿同理铺满 x6..x12，跟两柱接上。 */
        px(cx - H2, GE - 1, HW, 1, frame);                        // 上沿 x6..x12
        px(cx - H2, GE, 1, 1, frame);                              // 左外框 x6
        px(cx, GE, 1, 1, frame);                                   // 鼻梁：圆眼时两眼之间只剩这一格
        px(cx + H2, GE, 1, 1, frame);                              // 右外框 x12
         px(cx - 2, GE + 1, 1, 1, frame); px(cx + 2, GE + 1, 1, 1, frame); // 两侧下沿，不压住嘴
      }
      if (side) eyesSide(); else eyesFront();   // 大眼整只重画在镜框之上，否则上排被镜框盖掉
    }
    if (v.acc==='santa') {
      const rows=['.....rrrr....','....hrrrrrr..','...hrrrrddrr.','..hrrrrd..dr.','.hrrrrrrd..o.','rrrrrrrrrd...'];
      const wool='#fff9e9', ice='#c8dce6';
      const colors={r:'#da233d',h:'#ff6856',d:'#a41935',o:ice};
      const hat=(x,y,w,h,c)=>px(back?2*cx-x-w:x,y,w,h,c);
      rows.forEach((r,j)=>[...r].forEach((v,i)=>{if(colors[v])hat(cx-5+i,HY-5+j,1,1,colors[v])}));
      hat(cx-6,HY,12,1,wool);hat(cx-6,HY+1,12,1,ice);
      hat(cx-5,HY+1,4,1,'#f5eee1');hat(cx+1,HY+1,2,1,wool);
      hat(cx+5,HY-2,3,2,wool);hat(cx+6,HY-3,1,1,wool);hat(cx+6,HY,2,1,ice);
    }
    if (v.acc === 'cap') {
      /* 帽檐落在发际线那一行（HY+1），**不占额头行 HY+2**：一来帽子上沿本来就该压在头发
         和皮肤的分界处，二来圆眼的眼上排正是 HY+2 —— 檐压上去三档又退回两档。 */
      px(cx - H2, HY - 1, HW, 1, shade(v.accColor, .16));        // 帽顶受光
      px(cx - H2, HY, HW, 1, v.accColor);                        // 帽身盖住发顶
      if (side) px(cx - H2 - 2, HY + 1, H2 + 3, 1, shade(v.accColor, -.22));   // 帽檐朝前
      else if (!back) px(cx - H2, HY + 1, HW, 1, shade(v.accColor, -.22));     // 正面：檐压在发际线
      else px(cx - H2 + 1, HY + 1, HW - 2, 1, shade(v.accColor, -.22));        // 背面：只剩帽底边
    }
    if (v.acc === 'scarf') {
      px(cx - 4, ty - 1, 9, 1, v.accColor);                      // 绕颈一圈（压在颈行上）
      px(cx - 4, ty, 9, 1, shade(v.accColor, -.18));             // 搭在肩上那排
      if (back) px(cx - 2, ty + 1, 4, 2, v.accColor);            // 背面：巾尾搭在背上
      else px(cx + 1, ty + 1, 2, 3, shade(v.accColor, -.26));    // 正/侧面：垂下来的巾角
    }
    /* --- 后处理：彩色描边 → 接地影（唯一一条出口，顺序不能反）---
       ⚠️ 描边必须先把变换复位；接地影必须在描边之后，否则影子会被描一圈边。
          影子的几何是地图上量出来的：足迹落在 x6..16 / y27..29 内，不会被画布硬切。 */
    g.setTransform(1,0,0,1,0,0);
    outlineSprite(c, .45);
    shadowBlob(g, flip ? cx - 1 : cx, c.height-2, 5, 2, .46, 3);
    return c;
  }
  /* ---------- 特殊皮肤：小马宝莉（2026-11-25） ----------
     素材：itch.io「Public Domain Pixel Ponies」(cloudyhorsegames)，作者声明 CC0。
     四方向走路表只有暮光这一张（32×32 一格，0-3 背/4-7 右/8-11 正/12-15 左）；
     其它角色是用同一张表按调色板换色套出来的（`pony_assets/make_skins.py`）。
     ⚠️ 像素画本身是 CC0，但角色形象属于 Hasbro；校园内部非商用可以，
        公开商业发行前要换掉。 */
  const PONY_SRC = {
    pony: '/mp/pony/pony.png',            // 暮光闪闪
    'pony-pp': '/mp/pony/pony-pp.png',    // 碧琪
    'pony-aj': '/mp/pony/pony-aj.png',    // 苹果嘉儿
    'pony-fs': '/mp/pony/pony-fs.png',    // 小蝶
    'pony-ra': '/mp/pony/pony-ra.png',    // 瑞瑞
    'pony-rd': '/mp/pony/pony-rd.png',    // 云宝（彩虹鬃毛）
  };
  /* 模块一加载就把六张表都请求下来：地图每帧都画，等第一帧用的时候再 new Image 会白一帧。 */
  // 六张小马图片对象的预加载缓存，键为 special 值，模块加载时即开始请求。
  const ponyImgs = {};
  for (const k in PONY_SRC) { const im = new Image(); im.src = PONY_SRC[k]; ponyImgs[k] = im; }
  // 按特殊皮肤名取对应的小马图片对象，未知或非小马时回退到暮光闪闪。
  function ponyImage(v) { return ponyImgs[v && PONY_SRC[v.special] ? v.special : 'pony']; }
  /* ---------- 同人 IP：名侦探柯南（GBA 精灵，Silverbolt 提取，署名可用） ----------
     表 331×428、一帧 33×51：0 行正面 / 1 行背面 / 2 行侧面（**朝左**），每行前 4 格是走路。 */
  const CONAN_SRC = '/mp/pony/conan-walk.png';
  const conanImg = new Image(); conanImg.src = CONAN_SRC;
  const CONAN_ROW = { down: 0, up: 1, left: 2, right: 2 };
  /* ---------- 同人 IP：蜡笔小新（GBA 精灵，UndeadKoter 提取，要求署名） ----------
     552×621 紫底表：侧面走路 5 帧（朝左，x 13+i*33 / y 121 / 30×39）、正面站姿（x 13 / y 38 / 34×36）。
     表里没有背面走路帧，up 与 down 共用正面帧。 */
  const SHIN_SRC = '/mp/pony/shin.png';
  const shinImg = new Image(); shinImg.src = SHIN_SRC;
  /* NES 版（Ora to Poi Poi）的角色表补上了正面走路 4 帧和背面 2 帧：
     整表右半从 x=132 起、每帧 16×34；小新行 y=18、风间行 y=54。 */
  const SHIN_NES_SRC = '/mp/pony/shin-nes.png';
  const shinNesImg = new Image(); shinNesImg.src = SHIN_NES_SRC;
  // 画蜡笔小新精灵：站立用正面站姿帧，走动用侧面走路帧（右/下方向镜像）。
  function paintShin(dir, step) {
    const c = document.createElement('canvas'); c.width = 18; c.height = 30;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (!(shinImg.complete && shinImg.naturalWidth)) return c;
    /* 站着不动时用表里的 Stand 正面像（面朝观众，双腿并拢）；
       走起来才换成侧面走路帧。原表侧面朝左：只有 right/down 镜像。 */
    if (step >= 4) {
      g.drawImage(shinImg, 13, 38, 34, 36, 0, 8, 18, 19);
      return c;
    }
    const faceRight = dir === 'right' || dir === 'down';
    if (faceRight) { g.translate(18, 0); g.scale(-1, 1); }
    g.drawImage(shinImg, 13 + step * 33, 121, 30, 39, 0, 5, 17, 22);
    return c;
  }
  /* 小新表底部的「Friends (Incomplete)」：正男 / 妮妮 / 阿呆 / 风间，每人只有一张正面像，
     没有走路帧 —— 移动时按 step 奇偶做左右镜像摆动，读起来像在原地踏。 */
  // 小新同学（正男/妮妮/阿呆/风间）正面像在 shin.png 中的取样位置 [x, y]（每格 30×50）。
  const FRIEND_FRAME = { masao: [7, 518], nene: [46, 518], bo: [93, 518], kazama: [128, 518] };
  // 画小新同学精灵：风间用 NES 完整走路表，其余用单张正面像做镜像摆动。
  function paintFriend(v, dir, step) {
    const c = document.createElement('canvas'); c.width = 18; c.height = 30;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    /* 风间在 NES 表里有完整的正面走路 + 背面帧（y=54 那一行）。 */
    if (v.special === 'kazama') {
      if (!(shinNesImg.complete && shinNesImg.naturalWidth)) return c;
      const f = dir === 'up' ? (6 + (step % 2)) : (step >= 4 ? 0 : (step % 4));
      g.drawImage(shinNesImg, 132 + Math.round(f * 16.5), 54, 16, 34, 2, 0, 14, 30);
      return c;
    }
    if (!(shinImg.complete && shinImg.naturalWidth)) return c;
    const f = FRIEND_FRAME[v.special];
    if (!f) return c;
    const flip = (step < 4 && (step % 2 === 1)) || dir === 'right';
    if (flip) { g.translate(18, 0); g.scale(-1, 1); }
    g.drawImage(shinImg, f[0], f[1], 30, 50, 0, 2, 18, 28);
    return c;
  }
  /* ---------- 同人行走图：毛利兰 / 灰原哀（RMXP 格式，Project1 论坛同人） ----------
     128×192、一帧 32×48、4 列 4 行；行序 0 下 / 1 左 / 2 右 / 3 上，第 2 帧是站立。 */
  /* 小猪佩奇（2026-11-26）：40×48 一格，4 行（下/左/右/上）× 3 帧，走路靠脚部错位。 */
  /* 小猪佩奇精灵表地址（带版本号破除静态资源缓存）。 */
  const PEPPA_SRC = '/mp/pony/peppa.png?v=kz7';   // 换图必须换版本号（静态资源 7 天缓存）
  const peppaImg = new Image(); peppaImg.src = PEPPA_SRC;
  /* 风间·高清（2026-11-27）：40×48 一格，4 行（下/左/右/上）× 3 帧。 */
  /* 风间·高清精灵表地址（带版本号破除静态资源缓存）。 */
  const KZ2_SRC = '/mp/pony/kazama2.png?v=kz7';
  const kz2Img = new Image(); kz2Img.src = KZ2_SRC;
  // 高清风间精灵表的行序映射：方向 → 行号。
  const KZ2_ROW = { down: 0, left: 1, right: 2, up: 3 };
  // 画高清版风间精灵：36×44 画布，从 4 行×3 帧精灵表按方向与步态取帧。
  function paintKazama2(dir, step) {
    const c = document.createElement('canvas'); c.width = 36; c.height = 44;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (!(kz2Img.complete && kz2Img.naturalWidth)) return c;
    const row = KZ2_ROW[dir] === undefined ? 0 : KZ2_ROW[dir];
    const col = step >= 4 ? 0 : (step % 3);
    g.drawImage(kz2Img, col * 72, row * 88, 72, 88, 0, 0, 36, 44);
    return c;
  }
  // 小猪佩奇精灵表的行序映射：方向 → 行号。
  const PEPPA_ROW = { down: 0, left: 1, right: 2, up: 3 };
  /* 《内科学》教材拟人化（2026-11-27）：56×72 一格，画布直接用 28×36（比普通角色大一圈，
     书封面的色块和书名区才放得下）。地图那边的 ax/ay 改成按图片尺寸算，见 live_map.html。 */
  /* 《内科学》教材拟人精灵表地址（带版本号破除静态资源缓存）。 */
  const NK_SRC = '/mp/pony/nk.png?v=kz6';
  const nkImg = new Image(); nkImg.src = NK_SRC;
  // 画《内科学》教材拟人精灵：36×44 画布，从 3 帧精灵表按方向与步态取帧。
  function paintNk(dir, step) {
    const c = document.createElement('canvas'); c.width = 36; c.height = 44;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (!(nkImg.complete && nkImg.naturalWidth)) return c;
    const row = { down: 0, left: 1, right: 2, up: 3 }[dir] === undefined ? 0 : { down: 0, left: 1, right: 2, up: 3 }[dir];
    const col = step >= 4 ? 0 : (step % 3);
    g.drawImage(nkImg, col * 72, row * 88, 72, 88, 0, 0, 36, 44);   // 0.5 倍整数缩放
    return c;
  }
  /* 新版小新 / 小爱（2026-11-27）：同一套 36×44 × 3 帧的精灵表。 */
  /* 新版小新精灵表地址（带版本号破除静态资源缓存）。 */
  const SHIN2_SRC = '/mp/pony/shin2.png?v=kz7';
  const shin2Img = new Image(); shin2Img.src = SHIN2_SRC;
  /* 小爱精灵表地址（带版本号破除静态资源缓存）。 */
  const AIAI_SRC = '/mp/pony/aiai.png?v=kz7';
  const aiaiImg = new Image(); aiaiImg.src = AIAI_SRC;
  // 通用三帧精灵表的行序映射：方向 → 行号。
  const SHEET_ROW = { down: 0, left: 1, right: 2, up: 3 };
  // 画通用 36×44 三帧精灵表（新版小新 / 小爱共用）：按方向和步态取帧。
  function paintSheet(img, dir, step) {
    const c = document.createElement('canvas'); c.width = 36; c.height = 44;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (!(img.complete && img.naturalWidth)) return c;
    const row = SHEET_ROW[dir] === undefined ? 0 : SHEET_ROW[dir];
    const col = step >= 4 ? 0 : (step % 3);
    g.drawImage(img, col * 72, row * 88, 72, 88, 0, 0, 36, 44);
    return c;
  }
  // 画小猪佩奇精灵：36×44 画布，从 4 方向×3 帧表取帧。
  function paintPeppa(dir, step) {
    const c = document.createElement('canvas'); c.width = 36; c.height = 44;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (!(peppaImg.complete && peppaImg.naturalWidth)) return c;
    const row = PEPPA_ROW[dir] === undefined ? 0 : PEPPA_ROW[dir];
    const col = step >= 4 ? 0 : (step % 3);
    g.drawImage(peppaImg, col * 72, row * 88, 72, 88, 0, 0, 36, 44);   // 0.5 倍整数缩放
    return c;
  }
  // RMXP 角色（小兰/灰原哀/柯南2）图片地址表与预加载缓存对象。
  const RMXP_SRC = { ran: '/mp/pony/ran.png', ai: '/mp/pony/ai.png', conan2: '/mp/pony/conan2.png' };
  // 已预加载的 RMXP 图片对象缓存，键为 special。
  const rmxpImgs = {};
  for (const k in RMXP_SRC) { const im = new Image(); im.src = RMXP_SRC[k]; rmxpImgs[k] = im; }
  const RMXP_ROW = { down: 0, left: 1, right: 2, up: 3 };
  // 画 RMXP 四方向四帧角色（小兰/灰原哀等）：画布 18×30，站立取第 2 帧。
  function paintRmxp(v, dir, step) {
    const c = document.createElement('canvas'); c.width = 18; c.height = 30;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const img = rmxpImgs[v.special];
    if (img && img.complete && img.naturalWidth) {
      const row = RMXP_ROW[dir] === undefined ? 0 : RMXP_ROW[dir];
      const col = step >= 4 ? 1 : (step % 4);
      g.drawImage(img, col * 32, row * 48, 32, 48, 0, 0, 18, 27);
    }
    return c;
  }
  // 画柯南 GBA 精灵：画布 18×30，侧面朝左故右向时水平镜像。
  function paintConan(dir, step) {
    const c = document.createElement('canvas'); c.width = 18; c.height = 30;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (!(conanImg.complete && conanImg.naturalWidth)) return c;
    const row = CONAN_ROW[dir] === undefined ? 0 : CONAN_ROW[dir];
    const col = step >= 4 ? 0 : (step % 4);
    if (dir === 'right') { g.translate(18, 0); g.scale(-1, 1); }  // 表里侧面朝左，右向镜像
    g.drawImage(conanImg, col * 33, row * 51, 33, 51, 0, 0, 18, 28);
    return c;
  }
  /* ⚠️ 表是 32×32 一格（16 列 × 2 行）：0-3 背面、4-7 右、8-11 正面、12-15 左。
     文件名里的 "16x16" 指游戏内用的尺寸，不是格子尺寸——按 16 切会得到半匹马。 */
  // 小马精灵表的起始列映射：方向 → 0/4/8/12（每方向 4 帧）。
  const PONY_DIR = { up: 0, right: 4, down: 8, left: 12 };
  // 计算小马精灵表里某方向、某步态对应的格子 [列, 行]（每格 32×32）。
  function ponyFrame(dir, step) {
    const d = PONY_DIR[dir] ?? 8;
    const f = step >= 4 ? 0 : (step % 4);
    return [d + f, 0];
  }
  // 画小马宝莉精灵：18×30 画布，取 16×16 帧放在 (1,11) 处。
  function paintPony(look, dir, step) {
    const v = norm(look);
    const c = document.createElement('canvas'); c.width = 18; c.height = 30;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const img = ponyImage(v);
    if (img.complete && img.naturalWidth) {
      const [col, row] = ponyFrame(dir, step);
      g.drawImage(img, col * 32, row * 32, 32, 32, 1, 11, 16, 16);
    }
    return c;
  }
  // 取小人 18×30 精灵画布（带缓存）：先分派各特殊皮肤/联动 IP 的绘制函数，否则走通用 paint 配方绘制。
  function sprite(look,dir='down',step=4) {
    const v=norm(look);
    if (v.special === 'nk') {
      const k = 'nk|' + dir + '|' + step;
      if (!(nkImg.complete && nkImg.naturalWidth)) return paintNk(dir, step);
      if (!cache.has(k)) { if (cache.size > 768) cache.clear(); cache.set(k, paintNk(dir, step)); }
      return cache.get(k);
    }
    if (v.special === 'shin2' || v.special === 'aiai') {
      const img = v.special === 'shin2' ? shin2Img : aiaiImg;
      const k = 'sheet|' + v.special + '|' + dir + '|' + step;
      if (!(img.complete && img.naturalWidth)) return paintSheet(img, dir, step);
      if (!cache.has(k)) { if (cache.size > 768) cache.clear(); cache.set(k, paintSheet(img, dir, step)); }
      return cache.get(k);
    }
    if (v.special === 'kazama2') {
      const k = 'kz2|' + dir + '|' + step;
      if (!(kz2Img.complete && kz2Img.naturalWidth)) return paintKazama2(dir, step);
      if (!cache.has(k)) { if (cache.size > 768) cache.clear(); cache.set(k, paintKazama2(dir, step)); }
      return cache.get(k);
    }
    if (v.special === 'peppa') {
      const k = 'peppa|' + dir + '|' + step;
      if (!(peppaImg.complete && peppaImg.naturalWidth)) return paintPeppa(dir, step);
      if (!cache.has(k)) { if (cache.size > 768) cache.clear(); cache.set(k, paintPeppa(dir, step)); }
      return cache.get(k);
    }
    if (FRIEND_FRAME[v.special]) {
      const k = 'friend|' + v.special + '|' + dir + '|' + step;
      if (!(shinImg.complete && shinImg.naturalWidth)) return paintFriend(v, dir, step);
      if (!cache.has(k)) { if (cache.size > 768) cache.clear(); cache.set(k, paintFriend(v, dir, step)); }
      return cache.get(k);
    }
    if (v.special === 'shin') {
      const k = 'shin|' + dir + '|' + step;
      if (!(shinImg.complete && shinImg.naturalWidth)) return paintShin(dir, step);
      if (!cache.has(k)) { if (cache.size > 768) cache.clear(); cache.set(k, paintShin(dir, step)); }
      return cache.get(k);
    }
    if (rmxpImgs[v.special]) {
      const img = rmxpImgs[v.special];
      if (!(img && img.complete && img.naturalWidth)) return paintRmxp(v, dir, step);
      const k = 'rmxp|' + v.special + '|' + dir + '|' + step;
      if (!cache.has(k)) { if (cache.size > 768) cache.clear(); cache.set(k, paintRmxp(v, dir, step)); }
      return cache.get(k);
    }
    if (v.special === 'conan') {
      const k = 'conan|' + dir + '|' + step;
      if (!(conanImg.complete && conanImg.naturalWidth)) return paintConan(dir, step);
      if (!cache.has(k)) { if (cache.size > 768) cache.clear(); cache.set(k, paintConan(dir, step)); }
      return cache.get(k);
    }
    if ((v.special && v.special.startsWith('pony'))) {
      const img=ponyImage(v);
      if (!(img.complete && img.naturalWidth)) return paintPony(v,dir,step);   // 图没到：先给空帧、不进缓存
      const k='pony|'+v.special+'|'+dir+'|'+step;
      if (!cache.has(k)) {if(cache.size>768)cache.clear();cache.set(k,paintPony(v,dir,step))}
      return cache.get(k);
    }
    const k=JSON.stringify(v)+'|'+dir+'|'+step;
    if (!cache.has(k)) {if(cache.size>768)cache.clear();cache.set(k,paint(v,dir,step,false,''))}
    return cache.get(k);
  }
  // 取蹲姿小人画布（带缓存）：特殊 IP 直接复用站立精灵，普通角色以 crouched=true 绘制。
  function crouch(look,dir='down',pose='pet',frame=0) {
    const v=norm(look);
    if (v.special === 'nk' || v.special === 'shin2' || v.special === 'aiai' || v.special === 'kazama2' || v.special === 'peppa' || v.special === 'conan' || v.special === 'shin' || FRIEND_FRAME[v.special] || rmxpImgs[v.special] || (v.special && v.special.startsWith('pony'))) return sprite(v,dir,4);
    const k=JSON.stringify(v)+'|c|'+dir+'|'+pose+'|'+frame;
    if (!cache.has(k)) {if(cache.size>768)cache.clear();cache.set(k,paint(v,dir,frame,true,pose))}
    return cache.get(k);
  }
  // 生成 24×24 头像画布：特殊 IP 用对应立绘裁切，普通角色用 displayFace 脸部特写缩放。
  function avatar(look) {
    const v=norm(look);
    const c=document.createElement('canvas');c.width=c.height=24;
    const g=c.getContext('2d');g.imageSmoothingEnabled=false;
    if (FRIEND_FRAME[v.special]) {
      const f = FRIEND_FRAME[v.special];
      if (shinImg.complete && shinImg.naturalWidth) g.drawImage(shinImg, f[0], f[1], 30, 50, 0, 0, 24, 24);
      return c;
    }
    if (v.special === 'shin') {
      if (shinImg.complete && shinImg.naturalWidth) g.drawImage(shinImg, 13, 38, 34, 36, 0, 0, 24, 24);
      return c;
    }
    if (rmxpImgs[v.special]) {
      const im = rmxpImgs[v.special];
      if (im && im.complete && im.naturalWidth) g.drawImage(im, 0, 0, 32, 48, 0, 0, 24, 24);
      return c;
    }
    if (v.special === 'conan') {
      if (conanImg.complete && conanImg.naturalWidth) g.drawImage(conanImg, 0, 0, 33, 51, 0, 0, 24, 24);
      return c;
    }
    if ((v.special && v.special.startsWith('pony'))) {
      const img=ponyImage(v);
      if (img.complete && img.naturalWidth) g.drawImage(img, 8*32, 0, 32, 32, 0, 0, 24, 24);
      return c;
    }
    const src=displayFace(look,10);
    g.drawImage(src,0,0,src.width,src.height,0,0,24,24);
    return c;
  }
  // 生成 96×96 相框式半身像：绘制底色与边框，再画正向站立小人（displaySprite 放大）。
  function portrait(look) {
    const c=document.createElement('canvas');c.width=c.height=96;
    const g=c.getContext('2d');g.imageSmoothingEnabled=false;
    g.fillStyle='#1b2630';g.fillRect(0,0,96,96);
    g.fillStyle='#304b50';g.fillRect(5,5,86,86);
    g.fillStyle='#88c8ad';g.fillRect(9,9,78,78);
    g.fillStyle='#496c5f';g.fillRect(9,70,78,17);
    const src=displaySprite(look,'down',4,5);
    g.drawImage(src,0,0,src.width,src.height,21,4,54,84);
    g.fillStyle='#e9d9a5';g.fillRect(4,4,88,2);g.fillRect(4,90,88,2);
    g.fillRect(4,4,2,88);g.fillRect(90,4,2,88);
    return c;
  }
  /* 发梢不再单独叠 1.4 格大块：中发/长发的发尾已经画在辫子末端。
     保留 drawTips 这个空函数，地图/lobby 原有的调用点不用改。 */
  // 兼容用空函数：发梢已并入辫子绘制，保留此钩子供地图/大厅旧调用点继续调用。
  function drawTips() {}
  // 把 18×30 精灵按 scale 整数放大成展示用画布（默认 10 倍，即 180×300）。
  function displaySprite(look, dir='down', step=4, scale=10) {
    const src = sprite(look, dir, step);
    const c = document.createElement('canvas');
    c.width = 18 * scale; c.height = (src.height===36?36:30) * scale;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    g.drawImage(src, 0, 0, c.width, c.height);
    drawTips(g, look, 0, 0, scale);
    return c;
  }
  // 生成 10×10（乘 scale）脸部特写画布：特殊 IP 用对应图，普通角色从正面精灵裁脸部区域放大。
  function displayFace(look, scale=10) {
    const v = norm(look);
    const c = document.createElement('canvas');
    c.width = 10 * scale; c.height = 10 * scale;
    const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    if (FRIEND_FRAME[v.special]) {
      const f = FRIEND_FRAME[v.special];
      if (shinImg.complete && shinImg.naturalWidth) g.drawImage(shinImg, f[0], f[1], 30, 50, 0, 0, c.width, c.height);
      return c;
    }
    if (v.special === 'shin') {
      if (shinImg.complete && shinImg.naturalWidth) g.drawImage(shinImg, 13, 38, 34, 36, 0, 0, c.width, c.height);
      return c;
    }
    if (rmxpImgs[v.special]) {
      const im = rmxpImgs[v.special];
      if (im && im.complete && im.naturalWidth) g.drawImage(im, 0, 0, 32, 48, 0, 0, c.width, c.height);
      return c;
    }
    if (v.special === 'conan') {
      if (conanImg.complete && conanImg.naturalWidth) g.drawImage(conanImg, 0, 0, 33, 51, 0, 0, c.width, c.height);
      return c;
    }
    if ((v.special && v.special.startsWith('pony'))) {
      const img = ponyImage(v);
      if (img.complete && img.naturalWidth) g.drawImage(img, 8*32, 0, 32, 32, 0, 0, c.width, c.height);
      return c;
    }
    const src = sprite(look, 'down', 4);
    if(v.acc==='santa')g.drawImage(src,1,0,17,17,0,0,c.width,c.height);
    else g.drawImage(src, 4, 1, 10, 10, 0, 0, c.width, c.height);
    drawTips(g, look, -4 * scale, -1 * scale, scale);
    return c;
  }
  // 在 128×128 采样图中按归一化区间 [x1,y1]~[x2,y2] 每 2px 取色，可按 filter 过滤，返回各通道中位数颜色。
  function sample(data,x1,y1,x2,y2,filter) {
    const out=[];
    for(let y=Math.max(0,Math.floor(y1*128));y<Math.min(128,Math.floor(y2*128));y+=2)
      for(let x=Math.max(0,Math.floor(x1*128));x<Math.min(128,Math.floor(x2*128));x+=2) {
        const i=(y*128+x)*4, col=[data[i],data[i+1],data[i+2]];
        if (!filter || filter(col)) out.push(col);
      }
    if (!out.length) return null;
    // 取数组排序后的中位数（按元素个数右移一位取中间值）。
    const mid=a=>a.sort((a,b)=>a-b)[a.length>>1];
    return [0,1,2].map(i=>mid(out.map(c=>c[i])));
  }
  /* [QODER-FIX #4] 取“最常见颜色”而不是中位数：照片里的背景/阴影会把中位数拉灰，
     分桶投票后再平均，衣服、头发、裤子都更接近照片主色。 */
  // 统计颜色列表的主色：按每通道高 4 位分桶投票，取像素最多的桶求平均并转成十六进制，空列表返回 fallbackColor。
  function dominant(list, fallbackColor) {
    if (!list || !list.length) return fallbackColor;
    const bins=new Map();
    for(const c of list){
      const key=(c[0]>>4)+','+(c[1]>>4)+','+(c[2]>>4);
      const bin=bins.get(key)||{n:0,s:[0,0,0]};
      bin.n++;bin.s[0]+=c[0];bin.s[1]+=c[1];bin.s[2]+=c[2];bins.set(key,bin);
    }
    let best=null;for(const bin of bins.values())if(!best||bin.n>best.n)best=bin;
    return hex(best.s.map(v=>v/best.n));
  }
  /* [QODER-FIX #4-v2] 用连通域找脸：只有成片、位于画面中上部、宽高比例像脸的肤色块才算脸。
     老算法按“行投影”分组，背景里的土路、树干、墙面颜色接近肤色时会被连成一大块，
     导致脸框变成 90×70，后面的头发/衣服全采到背景上。 */
  // 用连通域在 128×128 照片里定位脸部矩形：筛选皮肤色块的大小/宽高比/位置并打分，再把上下被切开的脸块合并。
  function locateFace(data,skinTest){
    const W=128,seen=new Uint8Array(W*W),queue=new Int32Array(W*W);
    // 判断 (x,y) 像素是否满足肤色判定函数 skinTest。
    const isSkin=(x,y)=>{const i=(y*W+x)*4;return skinTest([data[i],data[i+1],data[i+2]])};
    let best=null;
    const comps=[];
    for(let sy=8;sy<100;sy++)for(let sx=10;sx<118;sx++){
      const start=sy*W+sx;
      if(seen[start]||!isSkin(sx,sy))continue;
      let head=0,tail=0;queue[tail++]=start;seen[start]=1;
      let n=0,minX=sx,maxX=sx,minY=sy,maxY=sy;
      while(head<tail){
        const cur=queue[head++],x=cur%W,y=(cur/W)|0;n++;
        if(x<minX)minX=x;if(x>maxX)maxX=x;if(y<minY)minY=y;if(y>maxY)maxY=y;
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
          const nx=x+dx,ny=y+dy;
          if(nx<10||nx>117||ny<8||ny>99)continue;
          const ni=ny*W+nx;
          if(seen[ni]||!isSkin(nx,ny))continue;
          seen[ni]=1;queue[tail++]=ni;
        }
      }
      if(n<60)continue;
      const cw=maxX-minX+1,ch=maxY-minY+1;
      comps.push({x:minX,y:minY,w:cw,h:ch,n});
      if(n<150)continue;
      const w=cw,h=ch;
      if(w<18||h<18||w>72||h>88||h/w<0.62||h/w>2.1)continue;
      const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
      if(cy>88)continue;
      const score=n*(1-.55*Math.abs(cx-64)/64)*(1-.55*Math.max(0,cy-62)/62);
      if(!best||score>best.score)best={x:minX,y:minY,w,h,score};
    }
    /* 眼镜/刘海会把脸切成上下两块，把正上方宽度相近的肤色块并回脸框，
       否则脸框只剩下半张，后面的眼镜检测和头发采样都会错位。 */
    if(best)for(const c of comps){
      const overlap=Math.min(best.x+best.w,c.x+c.w)-Math.max(best.x,c.x);
      const gap=best.y-(c.y+c.h);
      if(overlap<Math.min(best.w,c.w)*.5)continue;
      if(gap<-4||gap>10)continue;
      if(c.w<best.w*.5||c.w>best.w*2||c.n<80)continue;
      best={x:Math.min(best.x,c.x),y:Math.min(best.y,c.y),score:best.score,
        w:Math.max(best.x+best.w,c.x+c.w)-Math.min(best.x,c.x),
        h:Math.max(best.y+best.h,c.y+c.h)-Math.min(best.y,c.y)};
    }
    return best?{x:best.x,y:best.y,w:best.w,h:best.h}:null;
  }
  /* [QODER-FIX #4-v2] 上衣：取下巴正下方、身体中段的像素，排除肤色和头发后做主色投票；
     两个色团都占 28% 以上且色差明显时才判成条纹，避免阴影被误判成条纹。 */
  // 从照片下巴下方的身体区域提取上衣颜色与主/辅色团，输出上衣配方（并判断是否条纹）。
  function shirtFromPhoto(data,face,skinTest,hairRgb){
    // 计算颜色亮度（Rec.601 加权），用于按明暗筛选和排序像素。
    const luma=c=>c[0]*.21+c[1]*.72+c[2]*.07;
    const x1=Math.max(0,Math.floor(face.x+face.w*.05)),x2=Math.min(128,Math.ceil(face.x+face.w*.95));
    const y1=Math.min(126,Math.floor(face.y+face.h*.96)),y2=Math.min(128,Math.ceil(Math.max(y1+14,face.y+face.h*1.5)));
    if(x2-x1<6||y2-y1<4)return {cloth:fallback.cloth,clothAlt:fallback.clothAlt,clothPattern:'solid'};
    const colors=[];
    for(let y=y1;y<y2;y+=2)for(let x=x1;x<x2;x+=2){
      const i=(y*128+x)*4,col=[data[i],data[i+1],data[i+2]];
      if(skinTest(col))continue;
      if(y<face.y+face.h+3&&luma(col)<150&&dist(col,hairRgb)<52)continue;
      if(luma(col)>242)continue;
      colors.push(col);
    }
    if(colors.length<12)return {cloth:fallback.cloth,clothAlt:fallback.clothAlt,clothPattern:'solid'};
    // 求一组颜色的 RGB 平均值。
    const avg=list=>[0,1,2].map(i=>list.reduce((s,c)=>s+c[i],0)/list.length);
    const sorted=[...colors].sort((a,b)=>luma(a)-luma(b));
    let lo=sorted[Math.floor(sorted.length*.25)],hi=sorted[Math.floor(sorted.length*.75)];
    for(let k=0;k<4;k++){
      const g1=[],g2=[];
      for(const c of colors)(dist(c,lo)<dist(c,hi)?g1:g2).push(c);
      if(!g1.length||!g2.length)break;
      lo=avg(g1);hi=avg(g2);
    }
    const g1=[],g2=[];
    for(const c of colors)(dist(c,lo)<dist(c,hi)?g1:g2).push(c);
    if(g1.length>=colors.length*.28&&g2.length>=colors.length*.28&&dist(lo,hi)>58){
      const main=g1.length>=g2.length?lo:hi, alt=g1.length>=g2.length?hi:lo;
      return {cloth:hex(main),clothAlt:hex(alt),clothPattern:'stripe'};
    }
    /* 照片里的衣服有一半落在阴影里，直接取主色会偏暗；取偏亮的那一半做投票，
       像素小人上的衣服才接近肉眼看到的颜色（深色衣服仍然是深色）。 */
    const byLuma=[...colors].sort((a,b)=>luma(a)-luma(b));
    const lit=byLuma.slice(Math.floor(byLuma.length*.55),Math.floor(byLuma.length*.92));
    return {cloth:dominant(lit.length>=8?lit:colors,hex(rgb(fallback.cloth))),clothAlt:fallback.clothAlt,clothPattern:'solid'};
  }
  /* [QODER-FIX #4/#14] 从照片下半身取裤子的主色；只有真的采到有饱和度的像素才用，
     否则保留默认色，避免把背景墙或上衣下摆误当裤子。 */
  // 从照片下半身区域提取裤子主色，样本不足或无饱和度时回退默认裤子色。
  function pantsFromPhoto(data,face,skinTest){
    const x1=Math.max(0,Math.floor(face.x-face.w*.55)),x2=Math.min(128,Math.ceil(face.x+face.w*1.55));
    const y1=Math.min(126,Math.floor(face.y+face.h*2.0));
    if(128-y1<6)return rgb(fallback.pants);
    const colors=[];
    for(let y=y1;y<128;y+=2)for(let x=x1;x<x2;x+=2){
      const i=(y*128+x)*4,col=[data[i],data[i+1],data[i+2]];
      const value=col[0]*.21+col[1]*.72+col[2]*.07;
      if(!skinTest(col)&&value<215&&Math.max(...col)-Math.min(...col)>14)colors.push(col);
    }
    if(colors.length<12)return rgb(fallback.pants);
    return rgb(dominant(colors,hex(rgb(fallback.pants))));
  }
  // 异步解析用户上传的照片：缩放到 128×128 后定位脸、取肤色/发色/发型/上衣/裤子并猜测是否戴眼镜，输出完整形象配方。
  async function fromPhoto(file) {
    if (!file || !file.type.startsWith('image/')) throw Error('请选择照片文件');
    if (file.size > 10 * 1024 * 1024) throw Error('照片不能超过 10 MB');
    const bitmap=await createImageBitmap(file), c=document.createElement('canvas');c.width=c.height=128;
    const g=c.getContext('2d',{willReadFrequently:true});
    // Fit portrait photos instead of cutting away their hair and clothing.
    const scale=Math.min(128/bitmap.width,128/bitmap.height);
    const dw=Math.round(bitmap.width*scale),dh=Math.round(bitmap.height*scale);
    g.fillStyle='#ececf0';g.fillRect(0,0,128,128);
    g.drawImage(bitmap,0,0,bitmap.width,bitmap.height,(128-dw)/2,(128-dh)/2,dw,dh);bitmap.close?.();
    const data=g.getImageData(0,0,128,128).data;
    // 肤色判定：红>绿>蓝且比例落在合理区间，避免把背景误判成皮肤。
    const skinTest=([r,gr,b])=>r>50 && gr>38 && b>26 && r/gr>1.04 && r/gr<1.85 && gr/b>.85 && gr/b<1.8 && r-b>8;
    // 本地亮度计算函数（与 shirtFromPhoto 同一口径），用于头发与眼镜像素筛选。
    const luma=c=>c[0]*.21+c[1]*.72+c[2]*.07;
    const face=locateFace(data,skinTest)||{x:46,y:40,w:36,h:43};
    // 把 128 像素坐标区间转成归一化比例后调用 sample 取中位色，供脸部肤色采样使用。
    const region=(x1,y1,x2,y2,filter)=>sample(data,x1/128,y1/128,x2/128,y2/128,filter);
    const skin=region(face.x+face.w*.22,face.y+face.h*.38,face.x+face.w*.78,face.y+face.h*.76,skinTest)||rgb(fallback.skin);
    /* [QODER-FIX #4-v2] 头发只从“额头正上方窄带 + 两颊外侧”取像素，并要求：
       不是肤色、不是画布留白、亮度不太高、不是绿色背景。再投票取主色。
       旧版取“脸上方一大片”，树林/墙面常被当成头发（曾出现橄榄绿头发）。 */
    const hairPixels=[];
    // 在矩形区域内采集候选头发像素：排除肤色、留白、过亮与绿色背景后加入 hairPixels。
    const pushHair=(x0,y0,x1,y1,top=false)=>{
      for(let y=Math.max(0,Math.floor(y0));y<Math.min(128,Math.floor(y1));y+=2)
        for(let x=Math.max(0,Math.floor(x0));x<Math.min(128,Math.floor(x1));x+=2){
          const i=(y*128+x)*4,col=[data[i],data[i+1],data[i+2]];
          if(dist(col,skin)<35||(!top&&skinTest(col)))continue;
          const l=luma(col),chroma=Math.max(...col)-Math.min(...col);
          if(l>205)continue;
          if(col[0]>225&&col[1]>225&&col[2]>225)continue;
          if(col[1]>col[0]*1.18&&col[1]>col[2]*1.25)continue;
          if(!top&&chroma>80)continue;
          hairPixels.push(col);
        }
    };
    pushHair(face.x+face.w*.05,face.y-face.h*.20,face.x+face.w*.95,face.y+face.h*.10,true);
    pushHair(face.x-face.w*.18,face.y+face.h*.10,face.x+face.w*.02,face.y+face.h*.95);
    pushHair(face.x+face.w*.98,face.y+face.h*.10,face.x+face.w*1.18,face.y+face.h*.95);
    /* 只取偏暗的一半投票：浅色墙面/树叶再亮也可能混进来，头发本体通常在这条暗带里。 */
    const darkHair=hairPixels.slice().sort((a,b)=>luma(a)-luma(b)).slice(0,Math.max(8,Math.ceil(hairPixels.length*.55)));
    const hairHex=dominant(darkHair.length?darkHair:hairPixels,hex(rgb(fallback.hairColor)));
    const hairRgb=rgb(hairHex);
    // 统计脸部下方左右区间内“像头发颜色”的像素占比，用于推断长/中/短/马尾发型。
    const share=(a,b)=>{
      let match=0,total=0;
      for(let y=Math.max(0,Math.floor(face.y+face.h*.55));y<Math.min(128,Math.floor(face.y+face.h*.87));y+=2)
        for(let x=Math.max(0,Math.floor(a));x<Math.min(128,Math.floor(b));x+=2){
          const i=(y*128+x)*4,col=[data[i],data[i+1],data[i+2]];total++;
          if(!skinTest(col)&&luma(col)<200&&dist(col,hairRgb)<58)match++;
        }
      return total?match/total:0;
    };
    const left=share(face.x+face.w*.05,face.x+face.w*.30);
    const right=share(face.x+face.w*.70,face.x+face.w*.95);
    let hairStyle=left>.08&&right>.08?'long':((left>.02&&right<left*.45)||(right>.02&&left<right*.45))?'ponytail':Math.max(left,right)>.02?'mid':'short';
    /* [QODER-FIX #4-v3] 不再凭“明暗起伏”猜卷发：128px 下头发高光/阴影的起伏
       比真实卷度更明显，容易把普通短发判成卷发；照片只区分短/中/长/马尾。 */
    const shirt=shirtFromPhoto(data,face,skinTest,hairRgb);
    let pantsRgb=pantsFromPhoto(data,face,skinTest);
    if(dist(pantsRgb,rgb(shirt.cloth))<38)pantsRgb=rgb(fallback.pants);
    // Two matching dark lens bands across the eye area; use both halves so hair on
    // one side does not turn into a false eyeglass frame.
    let glassesRows=0;
    for(let y=Math.floor(face.y+face.h*.25);y<Math.floor(face.y+face.h*.60);y++){
      // 计算某一行脸部横向区间 [a,b] 内暗色像素所占比例，用于检测眼镜镜片暗带。
      const density=(a,b)=>{let dark=0,total=0;for(let x=Math.floor(face.x+face.w*a);x<Math.ceil(face.x+face.w*b);x++){
        const i=(y*128+x)*4;if(i<0||i+2>=data.length)continue;
        total++;if(luma([data[i],data[i+1],data[i+2]])<125)dark++;
      }return total?dark/total:0};
      if(density(.16,.46)>.20&&density(.54,.84)>.20)glassesRows++;
    }
    // The photo's shaded cheek is too gray at 18 pixels; warm the sampled tone for the sprite.
    const paintedSkin=[skin[0]+35,skin[1]+22,skin[2]+5];
    return {...fallback,skin:hex(paintedSkin),hairColor:hairHex,...shirt,pants:hex(pantsRgb),hairStyle,acc:glassesRows>=2?'glasses':'none',accColor:glassesRows>=2?'#777a83':fallback.accColor};
  }
  /* 对外暴露接口：fallback 默认配方，norm 规范化，isDefault 判默认，sprite/crouch 取精灵，avatar/portrait 头像，displaySprite/displayFace 放大展示，fromPhoto 照片生成配方。 */
  window.MPLook={fallback,norm,isDefault,sprite,crouch,avatar,portrait,fromPhoto,displaySprite,displayFace,drawTips};
})();
