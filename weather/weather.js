
/* =========================================================
   weather/weather.js —— 像素校园 · 天气与季节模块
   ---------------------------------------------------------
   零依赖、零构建、单文件；地图只通过 window.CampusWeather 这一层接口调用本模块，
   本模块不引用地图里的任何全局变量（要用的数据一律由 CampusWeather.attach(ctx) 传进来）。
   完整接口说明见同目录 README.md。

   模块分两层：
     · 烘焙层（只在地图启动时生效一次）：草地色阶、树下落叶色阶 —— 换季要重开页面。
     · 运行层（每帧生效，可即时切换）：树冠换色、粒子、地面积雪/落叶/湿路、
       雾、整体调色、路灯光晕 —— 点面板上的季节按钮就能看到渐变。
   ========================================================= */
(function (global) {
  "use strict";

  /* --- 0. 小工具 --------------------------------------------------- */
  // 把数值夹在 [a, b] 区间内
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  // 线性插值：t=0 取 a，t=1 取 b
  function lerp(a, b, t) { return a + (b - a) * t; }
  // “#rrggbb” 颜色转 [r, g, b] 三个 0~255 整数
  function hex2rgb(h) {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  // [r, g, b] 转回 “#rrggbb” 十六进制颜色
  function rgb2hex(r, g, b) {
    return "#" + ((1 << 24) + (Math.round(clamp(r, 0, 255)) << 16) +
      (Math.round(clamp(g, 0, 255)) << 8) + Math.round(clamp(b, 0, 255))).toString(16).slice(1);
  }
  /* 世界坐标哈希：地面积雪 / 落叶的"哪一格有东西"必须每帧稳定，
     否则相机一动整片地面就闪烁。同一个 (x,y) 永远得同一个 0..1。 */
  // 世界坐标哈希：同一格永远返回同一个 0~1 随机数，保证地面纹理不随镜头闪烁
  function wh2(x, y) {
    let h = (x | 0) * 374761393 + (y | 0) * 668265263;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  }
  // RGB 转 HSL（h 取 0~360，s/l 取 0~1），用于树冠按色相换季
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0;
    if (d) {
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    const l = (mx + mn) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    return [h, s, l];
  }
  // HSL 转回 RGB 数组（0~255），与 rgb2hsl 配对使用
  function hsl2rgb(h, s, l) {
    h = ((h % 360) + 360) % 360;
    const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
  }

  /* --- 1. 季节配置 ---------------------------------------------------
   grass   : 草地五档色阶（烘焙层，换季需重载页面才生效）
   litter  : 树下落叶 / 落花色阶（同上）
   canopy  : 树冠换色参数（运行层）
             hue  = 绿色往哪个色相拉（0 表示不拉）
             sat/val = 饱和度、明度倍率
             thin = 掉叶比例（0 全留，1 掉光）
             snow = 枝头积雪强度
   cover   : 地面覆盖层类型
   tint    : 全屏调色（乘色 + 叠加），秋冬偏暖金、冬偏冷白、春偏嫩
   --------------------------------------------------------------------- */
  const SEASONS = {
    spring: {
      label: "春", grass: ["#4b8a3a", "#569643", "#61a34c", "#6cae56", "#78ba61"],
      litter: { leaf: ["#7fb055", "#9cc36a", "#c8d76a", "#8fae55", "#6f9a44"], blossom: ["#f6dbe4", "#eec6d4", "#e0aebb", "#cf93ab"] },
      canopy: { hue: -6, sat: 1.06, val: 1.06, thin: 0.05, snow: 0, gold: 86 },
      cover: { kind: "blossom", density: 0.30 },
      tint: { mul: [252, 250, 244], add: [18, 26, 10, 0.10] }, lamps: 0.10
    },
    summer: {
      label: "夏", grass: ["#3f7630", "#488237", "#518d3e", "#599846", "#64a54f"],
      litter: { leaf: ["#7f9a44", "#93a855", "#a8b86a", "#6f8a3c"], blossom: ["#e9d3da", "#dcc0cc"] },
      canopy: { hue: 4, sat: 1.12, val: 1.00, thin: 0, snow: 0, gold: 96 },
      cover: { kind: "none", density: 0 },
      tint: { mul: [246, 250, 236], add: [26, 30, 6, 0.08] }, lamps: 0.05
    },
    autumn: {
      label: "秋", grass: ["#5a7a34", "#67853b", "#748f43", "#81984b", "#8ea254"],
      litter: { leaf: ["#c8a03c", "#d8b24a", "#b8792c", "#96602a", "#e0c25e"], blossom: ["#d8b24a", "#c8a03c"] },
      canopy: { hue: -46, sat: 1.18, val: 1.06, thin: 0.30, snow: 0, gold: 46 },
      cover: { kind: "leaf", density: 0.62 },
      tint: { mul: [255, 244, 214], add: [40, 22, -14, 0.14] }, lamps: 0.35
    },
    winter: {
      label: "冬", grass: ["#b9a874", "#c3b17d", "#cdba86", "#d7c48f", "#e1ce98"],
      litter: { leaf: ["#8a8f86", "#9aa096", "#7a7f76", "#6a6f66"], blossom: ["#c9d2d6", "#b6c0c6"] },
      canopy: { hue: -18, sat: 0.34, val: 0.82, thin: 0.72, snow: 0, gold: 40 },
      /* 冬天地面本来不铺雪：雪是天气，只有真下雪（w.part === "snow"）才画。 */
      cover: { kind: "none", density: 0 },
      tint: { mul: [232, 240, 250], add: [8, 14, 30, 0.16] }, lamps: 0.75
    }
  };
  const SEASON_ORDER = ["spring", "summer", "autumn", "winter"];
  /* 物种修正：针叶不落叶、色相基本不动；银杏掉得最狠；白杨/柳比阔叶秃得快一点。 */
  const SP_THIN_MUL = { conifer: 0, ginkgo: 1.25, blossom: 0.9, poplar: 1.1, willow: 1.1 };
  const SP_HUE_MUL = { conifer: 0.25, blossom: 0.35, poplar: 0.9, willow: 0.9 };

  /* --- 2. 天气配置 ---------------------------------------------------
   part  : 粒子种类  rain|snow|leaf|petal|none
   count : 每 100 万屏幕像素的粒子预算（按视口面积自适应）
   expo  : 亮度倍率；amb  : 环境色叠加（不透明度由 intensity 缩放）
   wet   : 路面湿滑反光；fog : 雾；gust : 水平风（世界像素/秒）
   --------------------------------------------------------------------- */
  const WEATHERS = {
    clear: { label: "晴", part: "none", count: 0, expo: 1.00, amb: [0, 0, 0, 0], wet: 0, fog: 0, gust: 6, cloud: 0 },
    cloudy: { label: "多云", part: "none", count: 0, expo: 0.92, amb: [40, 46, 58, 0.16], wet: 0.05, fog: 0.06, gust: 14, cloud: 0.55 },
    overcast: { label: "阴", part: "none", count: 0, expo: 0.82, amb: [58, 66, 80, 0.26], wet: 0.22, fog: 0.14, gust: 18, cloud: 0.9 },
    rain: { label: "雨", part: "rain", count: 420, expo: 0.74, amb: [52, 66, 84, 0.34], wet: 0.9, fog: 0.22, gust: 26, cloud: 1 },
    storm: { label: "雷雨", part: "rain", count: 640, expo: 0.62, amb: [38, 48, 66, 0.46], wet: 1, fog: 0.30, gust: 62, cloud: 1, bolt: 1 },
    snow: { label: "雪", part: "snow", count: 660, expo: 1.04, amb: [150, 168, 190, 0.10], wet: 0.12, fog: 0.20, gust: 12, cloud: 0.8 },
    fog: { label: "雾", part: "none", count: 0, expo: 0.88, amb: [150, 158, 162, 0.30], wet: 0.25, fog: 0.85, gust: 4, cloud: 0.7 },
    wind: { label: "大风", part: "leaf", count: 120, expo: 0.97, amb: [30, 26, 14, 0.08], wet: 0, fog: 0.04, gust: 120, cloud: 0.4 }
  };
  const WEATHER_ORDER = ["clear", "cloudy", "overcast", "rain", "storm", "snow", "fog", "wind"];

  /* --- 3. 状态 ------------------------------------------------------- */
  const S = {
    season: "autumn", weather: "clear", intensity: 1,
    fromSeason: null, fromWeather: null, mix: 1,      // 过渡：mix 0→1
    autoSeason: true, autoWeather: false,
    t: 0, lastStepSeason: null, particles: [], flash: 0, nextBolt: 3,
    /* 下雪时地面积雪从薄到厚（0→1，约 6 秒），停雪后再用约 9 秒化掉；
       地图的雪盖、冰面、树冠都读这一个值，换天时看得到“慢慢变白”。 */
    snowAcc: 0, snowAt: 0, meltAt: 0, meltFrom: 0, snowDepth: 0,
    /* 天气粒子种类变了就重绘一次树（枯枝积雪 / 雪停后化掉）。 */
    treeWx: null,
    /* 左下角亮度滑条：0.7~1.4，默认 1。 */
    bright: 1,
    /* 雪地脚印：左右脚交替，存世界坐标；prop=true 的脚印画在道具之后。 */
    footprints: [], fpLast: null, fpSide: 1
  };
  const listeners = [];
  const STORE_KEY = "campus.weather.v1";

  // 按名字取季节配置，名字不认识时退回“秋”
  function seasonCfg(name) { return SEASONS[name] || SEASONS.autumn; }
  // 按名字取天气配置，名字不认识时退回“晴”
  function weatherCfg(name) { return WEATHERS[name] || WEATHERS.clear; }
  /* 过渡期间把两套配置线性混合，界面看到的是"渐变"而不是"啪一下换天"。 */
  // 把两套配置里指定字段按 t 线性混合（数值/数组插值，其它按 t 取一边），用于换季换天的渐变
  function mixCfg(a, b, t, keys) {
    const o = {};
    for (const k of keys) {
      const va = a[k], vb = b[k];
      o[k] = typeof va === "number" ? lerp(va, vb, t)
        : Array.isArray(va) ? va.map((v, i) => lerp(v, vb[i], t)) : (t < 0.5 ? va : vb);
    }
    return o;
  }
  // 取当前生效的季节配置（过渡中则混合新旧两套）
  function curSeason() {
    if (S.mix >= 1 || !S.fromSeason) return seasonCfg(S.season);
    const a = seasonCfg(S.fromSeason), b = seasonCfg(S.season), t = S.mix;
    return {
      label: (t < 0.5 ? a.label : b.label),
      canopy: mixCfg(a.canopy, b.canopy, t, ["hue", "sat", "val", "thin", "snow", "gold"]),
      cover: { kind: t < 0.5 ? a.cover.kind : b.cover.kind, density: lerp(a.cover.density, b.cover.density, t) },
      tint: { mul: mixCfg({ m: a.tint.mul }, { m: b.tint.mul }, t, ["m"]).m, add: mixCfg({ a: a.tint.add }, { a: b.tint.add }, t, ["a"]).a },
      lamps: lerp(a.lamps, b.lamps, t)
    };
  }
  // 取当前生效的天气配置（过渡中则混合新旧两套）
  function curWeather() {
    if (S.mix >= 1 || !S.fromWeather) return weatherCfg(S.weather);
    const a = weatherCfg(S.fromWeather), b = weatherCfg(S.weather), t = S.mix;
    const o = {};
    for (const k of ["expo", "wet", "fog", "gust", "cloud", "bolt"]) o[k] = lerp(a[k] || 0, b[k] || 0, t);
    o.amb = mixCfg({ a: a.amb }, { a: b.amb }, t, ["a"]).a;
    o.part = t < 0.5 ? a.part : b.part;
    o.count = lerp(a.count, b.count, t);
    return o;
  }

  /* --- 4. 与地图之间的数据缝 ----------------------------------------- */
  const MAP = { props: [], cellAt: null, K: null, WORLD_W: 0, WORLD_H: 0, CELL: 16, view: null };
  let treeList = [];                     // props 里 tag==='tree' 的那批（换季重着色用）
  let lampList = [];                     // 32×84 的路灯（雨夜光晕用）
  let snowGround = [];                   // 大地坪道具（学活下沉广场等）
  let snowRoofs = [];                    // 楼体道具（屋顶积雪）
  let snowOverlayEntries = [], snowOverlayOn = false;

  // 接收地图传入的上下文（props/cellAt/K/视口等），并分类出树、路灯、可积雪的屋顶与地坪
  function attach(ctx) {
    if (!ctx) return;
    if (snowOverlayOn) removeSnowProps();
    MAP.props = ctx.props || [];
    MAP.cellAt = ctx.cellAt || null;
    MAP.K = ctx.K || null;
    MAP.WORLD_W = ctx.WORLD_W || 0;
    MAP.WORLD_H = ctx.WORLD_H || 0;
    MAP.CELL = ctx.CELL || 16;
    MAP.view = ctx.view || null;
    MAP.player = ctx.player || null;
    treeList = []; lampList = []; snowGround = []; snowRoofs = [];
    for (const p of MAP.props) {
      if (p.wxSnow) continue;
      /* 认树靠 sp（物种记号），不能只认 tag === "tree"：地图里除了散点树还有
         tag === "lawnTree" 的草坪树，只认一个 tag 的话这批树整年不換色，
         银杏大道里被换成银杏的草坪树就永远停在烘焙出来的金色上。
         没有 sp 的老道具仍按 tag === "tree" 收（默认当阔叶处理）。 */
      /* ⚠️ 鸭子必须排除：它的 sp 是**游速**，不是树种。2026-11-25「鸭子有时变成一团黑」
         就是这一行把鸭子收进了 treeList —— applyCanopies 拿 imgR 当树冠做 HSL 换色、
         冬季还会挖空补树枝，于是鸭子朝右游的那一帧变成一团深棕色噪点；
         朝左那帧是 flipH 出来的另一张画布（imgL），没被处理，所以看着正常。
         根因是字段名撞车（鸭/鱼的 sp=速度，树的 sp=物种）；鸭子那边已改名 speed，
         这里再按 tag 兜一层，以后别的道具用 sp 也不会被误当树。 */
      if (p.tag === "duck") continue;
      if (p.sp || p.tag === "tree") { treeList.push(p); continue; }
      if (p.img && p.img.width === 32 && p.img.height === 84) { lampList.push(p); continue; }
      if (!p.img || !p.img.width) continue;
      /* 大地坪道具：baseY 压在北缘（比 y-ay 还靠上），学活下沉广场就是这种。
         普通树的 baseY 也在脚下；但树上面已经 continue，不会误收。 */
      if (p.img.width >= 200 && p.baseY <= p.y - p.ay + 8) snowGround.push(p);
      else if (p.tag === "bld" || p.tag === "lib" || p.tag === "mao") snowRoofs.push(p);
    }
    S.treeWx = curWeather().part;
    applyCanopies(1);                     // 立刻按当前季节上一遍色（启动时就是秋天）
    emit();
  }

  /* --- 4b. 道具积雪 ---------------------------------------------------
     楼顶、学活下沉广场这类大图是**道具精灵**，画在地面层之后；
     只在地面格子上撒雪会被它们整块盖住。这里复制一份"只有雪"的透明覆盖层，
     插在原道具后面跟着同一个 baseY 排序，既能盖住屋顶/广场，又不会盖住行人。 */
  const snowOverlayCache = new WeakMap();
  // 给一张道具精灵生成“只有雪”的透明覆盖图（roof 屋顶雪 / ground 地坪薄雪），按源图缓存
  function makeSnowOverlay(src, mode) {
    if (snowOverlayCache.has(src)) return snowOverlayCache.get(src);
    const W = src.width, H = src.height;
    if (!W || !H) return null;
    let ctx = null, sd = null;
    try {
      ctx = src.getContext("2d");
      sd = ctx.getImageData(0, 0, W, H).data;
    } catch (e) { return null; }
    if (!sd) return null;
    const c = global.document.createElement("canvas");
    c.width = W; c.height = H;
    const g = c.getContext("2d");
    const im = g.createImageData(W, H), dd = im.data;
    for (let py = 0; py < H; py++) {
      for (let px = 0; px < W; px++) {
        const i = (py * W + px) * 4;
        if (sd[i + 3] < 10) continue;
        if (mode === "roof") {
          /* 屋顶雪：只覆盖精灵顶部，边缘用世界哈希做一条起伏的雪线。 */
          const line = H * 0.28 + (wh2(px * 3 + 1, py * 5 + 7) - 0.5) * H * 0.10;
          if (py > line) continue;
          const depth = (line - py) / Math.max(1, line);
          dd[i] = 240; dd[i + 1] = 247; dd[i + 2] = 252;
          dd[i + 3] = Math.min(235, 140 + Math.round(95 * depth));
        } else {
          /* 地坪雪：低透明度细雪，保留石板缝、草地和步道边界。 */
          const h = wh2(px * 5 + 3, py * 7 + 11);
          if (h < 0.58) { dd[i] = 240; dd[i + 1] = 246; dd[i + 2] = 251; dd[i + 3] = 48; }
          else if (h < 0.76) { dd[i] = 236; dd[i + 1] = 243; dd[i + 2] = 249; dd[i + 3] = 92; }
        }
      }
    }
    g.putImageData(im, 0, 0);
    snowOverlayCache.set(src, c);
    return c;
  }
  // 把雪的覆盖层插进地图道具列表（紧跟原道具，沿用同一 baseY 排序）
  function addSnowProps() {
    if (snowOverlayOn || !MAP.props || !MAP.props.length) return;
    if (!snowGround.length && !snowRoofs.length) return;
    const out = [], entries = [];
    for (const p of MAP.props) {
      out.push(p);
      if (p.wxSnow) continue;
      let mode = null;
      if (snowGround.indexOf(p) >= 0) mode = "ground";
      else if (snowRoofs.indexOf(p) >= 0) mode = "roof";
      if (!mode) continue;
      const snowImg = makeSnowOverlay(p.img, mode);
      if (!snowImg) continue;
      const o = { img: snowImg, ax: p.ax, ay: p.ay, x: p.x, y: p.y,
                  baseY: p.baseY, wxSnow: true, wxMode: mode, tag: "wxSnow" };
      out.push(o);
      entries.push(o);
    }
    if (!entries.length) return;
    MAP.props.length = 0;
    for (const p of out) MAP.props.push(p);
    snowOverlayEntries = entries;
    snowOverlayOn = true;
  }
  // 从地图道具列表里移除全部雪覆盖层
  function removeSnowProps() {
    if (!snowOverlayOn || !MAP.props) return;
    for (let i = MAP.props.length - 1; i >= 0; i--) {
      if (MAP.props[i].wxSnow) MAP.props.splice(i, 1);
    }
    snowOverlayEntries = [];
    snowOverlayOn = false;
  }
  // 按当前积雪量决定要不要挂上/摘下道具雪覆盖层
  function syncSnowProps() {
    const want = S.snowAcc > 0.18;
    if (want && !snowOverlayOn) addSnowProps();
    else if (!want && snowOverlayOn) removeSnowProps();
  }

  /* --- 5. 树冠换色（运行层） -----------------------------------------
     只动"树冠绿"那一档色相：从**原始画布**（base）重新算，所以反复切换季节
     不会越切越花。树干（棕色）与树坑石框（低饱和灰）靠色相/饱和度筛掉。 */
  /* 冬天的光秃树：叶子去掉以后补几根分叉的枝，只画在树冠区域。 */
  // 在光秃的冬季树冠上补画分叉枯枝，snow>0 时再沿枝描一层薄雪
  function drawBareBranches(ctx, W, H, seed, snow) {
    const cx = W * 0.5;
    const trunkTop = H * 0.66;
    const top = H * 0.10;
    let r = ((seed || 1) % 97) + 7;
    // 线性同余伪随机数发生器（同一 seed 画出同一棵树）
    const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
    const lines = [];
    const tx = cx + (rnd() - 0.5) * 3;
    lines.push([cx, trunkTop - 1, tx, top]);
    const n = 6;
    for (let i = 0; i < n; i++) {
      const y = trunkTop - (i + 1) * (trunkTop - top) / (n + 1);
      const dir = i % 2 ? 1 : -1;
      const len = W * (0.12 + rnd() * 0.18);
      const ex = cx + dir * len, ey = y - H * (0.04 + rnd() * 0.08);
      lines.push([cx, y, ex, ey]);
      lines.push([cx + dir * len * 0.55, y - (y - ey) * 0.55,
                  cx + dir * len * 0.95, ey - H * 0.06]);
    }
    // 把整组枝条按给定颜色/线宽/纵向偏移描一遍轮廓
    const stroke = function (color, width, dy, alpha) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const q of lines) { ctx.moveTo(q[0], q[1] + dy); ctx.lineTo(q[2], q[3] + dy); }
      ctx.stroke();
      ctx.restore();
    };
    stroke("#5b4632", 1, 0, 1);
    /* 枯枝上也挂一层薄雪：沿枝干往上偏 1px 再描一遍浅色，枝梢点几粒白。 */
    if (snow > 0.05) {
      const a = clamp(snow, 0, 1);
      stroke("rgba(240,247,252," + (0.78 * a).toFixed(3) + ")", 2, -1, 1);
      ctx.save();
      ctx.fillStyle = "rgba(245,250,255," + (0.82 * a).toFixed(3) + ")";
      for (let i = 1; i < lines.length; i++) {
        const q = lines[i];
        ctx.fillRect(Math.round(q[2]), Math.round(q[3]), 1, 1);
        ctx.fillRect(Math.round(q[0] + (q[2] - q[0]) * 0.45) - 1,
                     Math.round(q[1] + (q[3] - q[1]) * 0.45) - 1, 1, 1);
        ctx.fillRect(Math.round(q[0] + (q[2] - q[0]) * 0.72),
                     Math.round(q[1] + (q[3] - q[1]) * 0.72) - 1, 1, 1);
      }
      ctx.restore();
    }
  }

  // 按当前季节与天气给所有树冠重新着色（换色相、掉叶、光秃、枝头积雪），progress 为过渡进度
  function applyCanopies(progress) {
    const cfg = curSeason(), op = cfg.canopy;
    /* 冬天把叶子去掉，只留树干和枝。过渡到一半以上才开始掉。 */
    const bare = (S.season === "winter" && S.mix > 0.5);
    for (const p of treeList) {
      if (!p.img || !p.img.getContext) continue;
      if (!p.base) {                                       // 第一次：留一份原始像素
        const b = document.createElement("canvas");
        b.width = p.img.width; b.height = p.img.height;
        b.getContext("2d").drawImage(p.img, 0, 0);
        p.base = b;
      }
      const src = p.base.getContext("2d").getImageData(0, 0, p.base.width, p.base.height);
      const dst = p.img.getContext("2d").createImageData(src.width, src.height);
      const sd = src.data, dd = dst.data;
      const W = p.base.width, H = p.base.height;
      const wx = Math.round(p.x || 0), wy = Math.round(p.y || 0);
      /* 树冠积雪也只看天气；冬季配置里的 snow 已经归零。 */
      const wxSnow = (curWeather().part === "snow") ? 0.7 : 0;
      const snow = wxSnow || op.snow || 0;
      const sp = p.sp || "broadleaf";
      const thin = (op.thin || 0) * (sp in SP_THIN_MUL ? SP_THIN_MUL[sp] : 1);
      for (let py = 0; py < H; py++) {
        for (let px = 0; px < W; px++) {
          const i = (py * W + px) * 4;
          const a = sd[i + 3];
          if (a < 8) { dd[i + 3] = 0; continue; }
          dd[i] = sd[i]; dd[i + 1] = sd[i + 1]; dd[i + 2] = sd[i + 2]; dd[i + 3] = a;
          const hsl = rgb2hsl(sd[i], sd[i + 1], sd[i + 2]);
          const canopy = hsl[1] > 0.16 && hsl[0] > 40 && hsl[0] < 175;
          if (!canopy) continue;
          /* 冬天：叶子整片拿掉，留空给树枝。 */
          if (bare && !p.keepCrown) { dd[i + 3] = 0; continue; }
          if (thin > 0 && wh2(wx + px, wy + py) < thin * 0.85) { dd[i + 3] = 0; continue; }
          /* 银杏走「绝对色相目标」：烘焙是秋天的金黄，春夏要拉回绿，
             其余树种烘焙本来就是绿，用相对偏移就够。 */
          const dh = sp === "ginkgo" ? (op.gold - hsl[0]) : op.hue * (sp in SP_HUE_MUL ? SP_HUE_MUL[sp] : 1);
          const rgb = hsl2rgb(hsl[0] + dh, clamp(hsl[1] * (sp === "conifer" ? 1 : op.sat), 0, 1),
                              clamp(hsl[2] * op.val, 0, 1));
          dd[i] = lerp(sd[i], rgb[0], progress);
          dd[i + 1] = lerp(sd[i + 1], rgb[1], progress);
          dd[i + 2] = lerp(sd[i + 2], rgb[2], progress);
          if (snow > 0 && py < H * 0.55 && wh2(wx + px * 3, wy + py * 7) < snow * 0.55) {
            dd[i] = lerp(dd[i], 238, 0.8); dd[i + 1] = lerp(dd[i + 1], 244, 0.8); dd[i + 2] = lerp(dd[i + 2], 250, 0.8);
          }
        }
      }
      p.img.getContext("2d").putImageData(dst, 0, 0);
      if (bare && !p.keepCrown) drawBareBranches(p.img.getContext("2d"), W, H,
        (p.x | 0) + (p.y | 0), snow);
    }
  }

  /* --- 5b. 操场高杆灯 --------------------------------------------------
     新操场在 x 3779~4367、y 1017~1432，篮球场紧挨西边（x 3475~3733）。
     灯立在西/东边界上，西边两盏正好把球场也带上。灯只在夜里亮。 */
  const FLOODLIGHTS = [
    { x: 3775, y: 1046 },
    { x: 3775, y: 1400 },
    { x: 4370, y: 1220 },
  ];
  const FLOOD_POLE = 74;
  const FLOOD_R = 205;

  // 取当前“夜间程度”（0~1），高杆灯据此决定亮不亮
  function nightAmount() {
    return lampFactor();
  }

  // 画操场高杆灯在地面上的椭圆形光斑
  function drawFloodPools(g, ox, oy, zoom) {
    const a = nightAmount();
    if (a < 0.02) return;
    for (const L of FLOODLIGHTS) {
      const cx = (L.x + 40 - ox) * zoom, cy = (L.y + 6 - oy) * zoom;
      const r = FLOOD_R * zoom;
      if (cx + r < 0 || cx - r > g.canvas.width || cy + r * 0.6 < 0 || cy - r * 0.6 > g.canvas.height) continue;
      g.save();
      g.translate(cx, cy);
      g.scale(1, 0.52);
      /* 光斑是一块有形状的地面：中间实、边缘一刀切下去，不做大范围雾化。 */
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, r);
      grad.addColorStop(0, "rgba(255,232,176," + (0.46 * a).toFixed(3) + ")");
      grad.addColorStop(0.72, "rgba(255,226,160," + (0.38 * a).toFixed(3) + ")");
      grad.addColorStop(0.94, "rgba(255,222,150," + (0.22 * a).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(255,222,150,0)");
      g.fillStyle = grad;
      g.beginPath();
      g.arc(0, 0, r, 0, 6.2832);
      g.fill();
      g.strokeStyle = "rgba(255,236,190," + (0.22 * a).toFixed(3) + ")";
      g.lineWidth = Math.max(1, 1.6 * zoom);
      g.beginPath();
      g.arc(0, 0, r * 0.97, 0, 6.2832);
      g.stroke();
      g.restore();
    }
  }

  // 画操场高杆灯的灯杆、灯头、光锥与灯头光晕
  function drawFloodlights(g, ox, oy, zoom) {
    const a = nightAmount();
    if (a < 0.02) return;
    const poleH = FLOOD_POLE * zoom;
    for (const L of FLOODLIGHTS) {
      const sx = (L.x - ox) * zoom, sy = (L.y - oy) * zoom;
      if (sx < -200 || sx > g.canvas.width + 200) continue;
      const halfTop = 4 * zoom, halfBot = FLOOD_R * 0.85 * zoom;
      const cone = g.createLinearGradient(0, sy - poleH, 0, sy);
      cone.addColorStop(0, "rgba(255,238,190," + (0.16 * a).toFixed(3) + ")");
      cone.addColorStop(1, "rgba(255,238,190,0)");
      g.fillStyle = cone;
      g.beginPath();
      g.moveTo(sx - halfTop, sy - poleH);
      g.lineTo(sx + halfTop, sy - poleH);
      g.lineTo(sx + halfBot, sy);
      g.lineTo(sx - halfBot, sy);
      g.closePath();
      g.fill();
      g.fillStyle = "rgba(74,80,88,0.85)";
      g.fillRect(sx - Math.max(1, zoom * 1.6), sy - poleH, Math.max(2, zoom * 3.2), poleH);
      const hw = Math.max(3, 7 * zoom), hh = Math.max(2, 4 * zoom);
      g.fillStyle = "rgba(255,244,214," + (0.95 * a).toFixed(3) + ")";
      g.fillRect(sx - hw, sy - poleH - hh, hw * 2, hh);
      g.fillStyle = "rgba(255,236,180," + (0.28 * a).toFixed(3) + ")";
      g.beginPath();
      g.arc(sx, sy - poleH, 16 * zoom, 0, 6.2832);
      g.fill();
    }
  }

  /* --- 6. 粒子 --------------------------------------------------------
     粒子存**世界坐标**，窗外就回收到上风向，相机移动时不会被"拖着走"。 */
  // 算出当前可见的世界矩形（位置与尺寸）
  function viewport(ox, oy, zoom) {
    /* attach 传进来的 view 是函数（每次取当前视口），不能直接当对象读 v.w。 */
    const v = (typeof MAP.view === "function" ? MAP.view() : MAP.view) || { w: 480, h: 270 };
    return { x: ox, y: oy, w: (v.w || 480) / zoom, h: (v.h || 270) / zoom };
  }
  // 取屏幕/画布的宽高（雪粒子走屏幕坐标时用）
  function screenView() {
    const v = (typeof MAP.view === "function" ? MAP.view() : MAP.view) || { w: 480, h: 270 };
    return { w: v.w || 480, h: v.h || 270 };
  }
  // 在初始位置播撒指定种类、指定数量的天气粒子
  function seedParticles(vp, kind, budget) {
    const arr = [];
    /* 雪走**屏幕坐标**：缩小到全图时世界坐标视口会变得非常大，
       同样数量的雪粒摊到整张图上就几乎看不见；屏幕坐标保证任何缩放下
       整个可视区域都被雪覆盖。雨/落叶/花瓣仍用世界坐标，会跟着相机走。 */
    const sv = kind === "snow" ? screenView() : null;
    for (let i = 0; i < budget; i++) {
      arr.push({
        x: sv ? Math.random() * sv.w : vp.x + Math.random() * vp.w,
        y: sv ? Math.random() * sv.h : vp.y + Math.random() * vp.h,
        z: 0.3 + Math.random() * 0.7, ph: Math.random() * 6.2832,
        vx: 0, vy: 0, k: kind
      });
    }
    return arr;
  }
  // 按屏幕像素面积和天气配置算出粒子数量预算
  function particleBudget(screenPx, w) {
    /* 预算按**屏幕**面积算，不是按可见世界面积：粒子是视觉层的东西，
       放大缩小后雨丝该一样密。可见世界是 VIEW_W/zoom × VIEW_H/zoom，
       拿它当"100 万像素"来除，zoom=3 时只剩个位数粒子。 */
    return Math.round(clamp(screenPx / 1e6 * w.count * (w.part === "snow" ? 0.4 + S.intensity * 1.3 : 1), 0, 900));
  }
  // 决定此刻该飘哪种粒子：按天气，晴天则按季节补一点落叶/花瓣
  function pickKind(w, season) {
    if (w.part !== "none") return w.part;
    /* 晴好天气也留一点"活气"：秋天偶有落叶飘、春天偶有花瓣飘。 */
    if (w.gust > 20 && season.cover.kind === "leaf") return "leaf";
    if (season.cover.kind === "blossom") return "petal";
    return "none";
  }
  // 每帧推进所有粒子（受力飘移、出界回收），必要时按新预算重建粒子
  function stepParticles(vp, w, season, screenPx) {
    const kind = pickKind(w, season);
    const want = kind === "none" ? 0 : particleBudget(screenPx, w) || Math.round(clamp(screenPx / 1e6 * 60, 20, 160));
    if (want !== S.particles.length || kind !== S.pKind) {
      S.pKind = kind;
      S.particles = want > 0 ? seedParticles(vp, kind, want) : [];
    }
    if (!S.particles.length) return;
    const dt = _fdt, gust = kind === "snow" && Number.isFinite(global.__wxWindKmh)
      ? clamp(global.__wxWindKmh * 1.4, 0, 90) : w.gust;
    const fall = kind === "rain" ? 900 : kind === "snow" ? 43 : kind === "leaf" ? 46 : 26;
    const sv = kind === "snow" ? screenView() : null;
    for (const p of S.particles) {
      const sway = kind === "rain" ? 0 : Math.sin(S.t * (kind === "snow" ? 1.1 : 1.6) + p.ph) * (kind === "leaf" ? 26 : kind === "snow" ? 11 : 8);
      p.x += ((kind === "snow" ? (gust - 8) * 0.65 : gust) * p.z + sway) * dt;
      p.y += fall * p.z * dt;
      if (sv) {
        if (p.x > sv.w + 20) p.x -= sv.w + 40;
        if (p.x < -20) p.x += sv.w + 40;
        if (p.y > sv.h + 12) { p.y -= sv.h + 24; p.x = Math.random() * sv.w; }
        if (p.y < -12) p.y += sv.h + 24;
      } else {
        if (p.x > vp.x + vp.w + 40) p.x -= vp.w + 80;
        if (p.x < vp.x - 40) p.x += vp.w + 80;
        if (p.y > vp.y + vp.h + 30) { p.y -= vp.h + 60; p.x = vp.x + Math.random() * vp.w; }
        if (p.y < vp.y - 30) p.y += vp.h + 60;
      }
    }
  }
  // 画雪/落叶/花瓣粒子（雨单独在 drawRain 里画）
  function drawParticles(g, vp, ox, oy, zoom, w) {
    if (!S.particles.length) return;
    const kind = S.particles[0].k;
    if (kind === "rain") return;   // 雨单独在整体调色之后画，见 drawRain
    const cols = kind === "snow" ? ["#ffffff", "#eef4fa", "#dfe8f2"]
      : kind === "petal" ? ["#f6dbe4", "#eec6d4", "#e0aebb"]
      : (seasonCols() || ["#d8b24a", "#c8a03c", "#b8792c"]);
    const screenSnow = kind === "snow";
    for (const p of S.particles) {
      const sx = screenSnow ? p.x : (p.x - ox) * zoom;
      const sy = screenSnow ? p.y : (p.y - oy) * zoom;
      const sz = screenSnow ? Math.max(1, Math.round(0.8 + 1.1 * p.z))
        : Math.max(1, Math.round(2 * p.z * zoom));
      g.fillStyle = cols[(p.ph * 10 | 0) % cols.length];
      g.globalAlpha = kind === "snow" ? 0.42 + 0.5 * p.z : 0.85;
      if (kind === "leaf") {
        const rot = Math.sin(S.t * 2 + p.ph);
        g.fillRect(sx, sy, Math.max(1, Math.round(sz * (0.6 + Math.abs(rot)))), sz);
      } else g.fillRect(sx, sy, sz, sz);
    }
    g.globalAlpha = 1;
  }
  /* 雨单独一层：画在整体调色之后，否则会被压暗层吃掉。
     按深度分三层，越近越长越亮，远处那层当背景。 */
  // 画三层深浅不同的雨丝（越近越长越亮）
  function drawRain(g, vp, ox, oy, zoom, w) {
    if (S.pKind !== "rain" || !S.particles.length) return;
    const gust = w.gust || 0;
    const bands = [
      { lo: 0.0, hi: 0.45, alpha: 0.20, lw: 0.55, len: 4.5 },
      { lo: 0.45, hi: 0.75, alpha: 0.36, lw: 0.9, len: 7.5 },
      { lo: 0.75, hi: 1.01, alpha: 0.56, lw: 1.35, len: 11.5 },
    ];
    for (const b of bands) {
      g.strokeStyle = "rgba(198,216,236," + b.alpha + ")";
      g.lineWidth = Math.max(1, zoom * b.lw);
      g.beginPath();
      for (const p of S.particles) {
        if (p.z < b.lo || p.z >= b.hi) continue;
        const sx = (p.x - ox) * zoom, sy = (p.y - oy) * zoom;
        g.moveTo(sx, sy);
        g.lineTo(sx + gust * 0.018 * zoom, sy + b.len * zoom * p.z);
      }
      g.stroke();
    }
  }

  /* 雨幕：整屏一层蓝灰，雨越大越糊，雨丝才有"在空气里"的感觉。 */
  // 画整屏的蓝灰色雨幕，让雨丝有“在空气里”的层次
  function drawRainVeil(g, viewW, viewH, w) {
    if (!w.wet || w.wet < 0.05) return;
    g.fillStyle = "rgba(148,168,196," + (0.05 + 0.10 * w.wet).toFixed(3) + ")";
    g.fillRect(0, 0, viewW, viewH);
  }

  // 取当前季节地面覆盖物（落叶或花瓣）的色板，没有返回 null
  function seasonCols() {
    const c = curSeason().cover;
    if (c.kind === "leaf") return seasonCfg(S.season).litter.leaf;
    if (c.kind === "blossom") return seasonCfg(S.season).litter.blossom;
    return null;
  }

  /* --- 7. 地面覆盖层（积雪 / 落叶 / 湿路） ----------------------------
     按可见的 16px 格逐格画，"哪一格有东西"由世界坐标哈希决定 ⇒ 相机移动不闪烁。
     下雪时整张地图会逐步变白：岸边先结冰、湖面慢慢冻住、楼顶压一层雪，
     停雪后再慢慢化掉（S.snowAcc 控制）。 */
  // 给一格湖面画结冰效果：整体压冰色，靠岸处先冻，冻实后补裂纹
  function drawIceCell(g, cx, cy, wx, wy, sx, sy, step, zoom) {
    const cellAt = MAP.cellAt, K = MAP.K;
    if (!cellAt || !K) return;
    const grow = clamp((S.snowAcc - 0.05) / 0.95, 0, 1);
    if (grow <= 0.01) return;
    const seed = wh2(cx * 3 + 7, cy * 5 + 11);
    /* 靠岸的格子先冻；越接近岸边冻结概率越高，湖心最后才封冻。 */
    const shore = cellAt(wx - 8, wy + 8) !== K.WATER || cellAt(wx + 24, wy + 8) !== K.WATER
      || cellAt(wx + 8, wy - 8) !== K.WATER || cellAt(wx + 8, wy + 24) !== K.WATER;
    /* 整片水面同时压一层冰色，冻实后再叠一层很淡的冰面纹理；
       不再按格子强弱分明地补白块，避免湖面看起来像积雪而不是结冰。
       ⚠️ 这里**不铺白色积雪**：冰是蓝白半透明，雪才是纯白。 */
    g.fillStyle = "rgba(186,218,240," + (0.10 + 0.18 * grow).toFixed(3) + ")";
    g.fillRect(sx, sy, step, step);
    const threshold = shore ? 0.30 + 0.50 * (1 - grow) : 0.42 + 0.52 * (1 - grow);
    if (seed <= threshold) {
      g.fillStyle = "rgba(198,226,244," + (0.05 + 0.10 * grow).toFixed(3) + ")";
      g.fillRect(sx, sy, step, step);
    }
    /* 靠岸的浅蓝冰沿，不用纯白。 */
    if (shore) {
      g.fillStyle = "rgba(222,240,252," + (0.12 + 0.12 * grow).toFixed(3) + ")";
      g.fillRect(sx, sy + step * 0.12, step, Math.max(1, step * 0.10));
    }
    /* 冻实之后补几道裂纹 */
    if (grow > 0.30 && wh2(cx * 13 + 5, cy * 17 + 3) < 0.12 * grow) {
      g.strokeStyle = "rgba(132,174,204," + (0.50 * grow).toFixed(3) + ")";
      g.lineWidth = Math.max(1, Math.round(zoom * 0.5));
      g.beginPath();
      g.moveTo(sx + step * 0.12, sy + step * 0.82);
      g.lineTo(sx + step * 0.58, sy + step * 0.38);
      g.lineTo(sx + step * 0.92, sy + step * 0.56);
      g.stroke();
    }
  }
  /* 不同地表的吃雪程度：草地/广场/空地可以白，路面和球场只留薄薄一层，
     避免把道路标线、球场边线整块盖掉。 */
  // 查不同地表类型的积雪强度系数（路面/球场只留薄薄一层）
  function snowTypeScale(k, K) {
    if (k === K.ROAD) return 0.22;
    if (k === K.TRACK || k === K.BBALL || k === K.TENNIS) return 0.14;
    if (k === K.BLD) return 0.40;
    if (k === K.GRASS || k === K.PLAZA || k === K.FREE) return 1;
    return 0.45;
  }
  /* 雪纹理：64×64 的细碎白点，用 CanvasPattern 平铺。
     —— 不再按 16px 方格整块填白，所以近看看不到"格子"，缩小时又会自然融成薄雾。 */
  let snowTex = null, snowPat = null, snowPatCtx = null;
  // 生成 64×64 的雪纹理画布（细碎白点 + 少量 2×2 雪团）供平铺
  function makeSnowTexture() {
    const c = global.document.createElement("canvas");
    c.width = 64; c.height = 64;
    const g = c.getContext("2d");
    const im = g.createImageData(64, 64), d = im.data;
    let r = 20261206;
    // 线性同余伪随机数（固定种子，每次生成的纹理完全一致）
    const rnd = () => ((r = (r * 1664525 + 1013904223) >>> 0) / 4294967296);
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const p = rnd(), i = (y * 64 + x) * 4;
        if (p < 0.075) { d[i] = 245; d[i + 1] = 250; d[i + 2] = 255; d[i + 3] = 190; }
        else if (p < 0.135) { d[i] = 238; d[i + 1] = 245; d[i + 2] = 251; d[i + 3] = 96; }
      }
    }
    /* 少量 2×2 小雪团，让薄雪有厚薄变化。 */
    for (let k = 0; k < 70; k++) {
      const x = (rnd() * 63) | 0, y = (rnd() * 63) | 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const i = (((y + dy) % 64) * 64 + ((x + dx) % 64)) * 4;
        d[i] = 246; d[i + 1] = 251; d[i + 2] = 255; d[i + 3] = 225;
      }
    }
    g.putImageData(im, 0, 0);
    return c;
  }
  // 取雪纹理对应的平铺图案，并让它跟着地图偏移而不是钉在屏幕上
  function snowPatternFor(g, ox, oy, zoom) {
    if (!snowTex) snowTex = makeSnowTexture();
    if (!snowPat || snowPatCtx !== g) {
      snowPat = g.createPattern(snowTex, "repeat");
      snowPatCtx = g;
    }
    /* 让纹理跟着地图走，而不是固定在屏幕上"游泳"。 */
    if (snowPat && snowPat.setTransform && typeof global.DOMMatrix !== "undefined") {
      try {
        snowPat.setTransform(new global.DOMMatrix().translate(
          -(ox * zoom) % 64, -(oy * zoom) % 64));
      } catch (e) { }
    }
    return snowPat;
  }
  /* 每格只做一次纹理填充，边界格向内缩 2px：路沿、球场线始终留得出来。 */
  // 给一格地面铺天气雪：按地表类型和积雪深度控制透明度，边界格内缩留缝
  function drawSnowCell(g, cx, cy, wx, wy, sx, sy, step, k, cellAt, K, snowAmt, pat) {
    const depth = clamp(S.snowDepth, 0, 1);
    const alpha = clamp(snowAmt * snowTypeScale(k, K) * (0.72 + 0.58 * depth), 0, 1);
    if (alpha <= 0.01) return;
    const C = MAP.CELL;
    const edgeL = cellAt(wx - 2, wy + 8) !== k;
    const edgeR = cellAt(wx + C + 1, wy + 8) !== k;
    const edgeT = cellAt(wx + 8, wy - 2) !== k;
    const edgeB = cellAt(wx + 8, wy + C + 1) !== k;
    const m = step >= 10 ? 2 : 0;
    const x0 = sx + (edgeL ? m : 0), x1 = sx + step - (edgeR ? m : 0);
    const y0 = sy + (edgeT ? m : 0), y1 = sy + step - (edgeB ? m : 0);
    if (x1 <= x0 || y1 <= y0) return;
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = pat || "rgba(238,244,250,0.55)";
    g.fillRect(x0, y0, x1 - x0, y1 - y0);
    /* 一层很淡的底色让积雪"看得出来"；路面/球场只给极薄的一层，
       保证场地线不会被均匀白雾糊掉。 */
    const wash = (k === K.ROAD ? 0.014
      : (k === K.TRACK || k === K.BBALL || k === K.TENNIS ? 0.009 : 0.034))
      * alpha * (0.35 + 1.65 * depth);
    if (wash > 0.003) {
      g.globalAlpha = Math.min(0.10, wash);
      g.fillStyle = "#edf5fc";
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
    }
    g.restore();
  }
  /* --- 7b. 雪地脚印 ---------------------------------------------------
     玩家每走约 13px 留一只脚，左右交替；脚印先是一道深色压痕，
     随后被新雪慢慢填白，约 8.5 秒后完全消失。 */
  // 判断某个世界坐标是否落在能积雪的大地坪道具上
  function overSnowGround(x, y) {
    for (const p of snowGround) {
      if (!p.img) continue;
      const x0 = p.x - p.ax, y0 = p.y - p.ay;
      if (x >= x0 && x <= x0 + p.img.width && y >= y0 && y <= y0 + p.img.height) return true;
    }
    return false;
  }
  // 接收外部（联机）传来的脚印列表，校验并合并进本地脚印数组
  function ingestSnowSteps(steps, replace) {
    if (replace) { S.footprints.length = 0; S.fpLast = null; }
    if (!Array.isArray(steps)) return;
    const now = Date.now();
    for (const step of steps.slice(-1200)) {
      if (!step || !Number.isFinite(step.x) || !Number.isFinite(step.y) ||
          step.x < 0 || step.y < 0 || step.x > MAP.WORLD_W || step.y > MAP.WORLD_H ||
          !Number.isFinite(step.born) || now - step.born > 90000 || step.born > now + 5000) continue;
      const k = MAP.cellAt ? MAP.cellAt(step.x, step.y) : null;
      if (MAP.K && (k === MAP.K.WATER || k === MAP.K.OUT)) continue;
      S.footprints.push({ x: step.x, y: step.y, dir: ["up", "down", "left", "right"].includes(step.dir) ? step.dir : "down",
        born: step.born, life: 90000, special: typeof step.special === "string" ? step.special.slice(0, 24) : "",
        prop: overSnowGround(step.x, step.y) });
    }
    if (S.footprints.length > 1200) S.footprints.splice(0, S.footprints.length - 1200);
  }
  // 按角色/坐骑外观 id 决定脚印的大小、深浅和形状（蹄印/鞋印）
  function footprintStyle(special) {
    if (special.startsWith("pony")) return { w: 4.8, h: 4.3, depth: 0.78, shape: "hoof" };
    if (special === "peppa") return { w: 4.1, h: 5.0, depth: 0.68, shape: "hoof" };
    if (["shin", "shin2", "masao", "nene", "bo", "kazama", "kazama2", "aiai"].includes(special))
      return { w: 2.6, h: 4.0, depth: 0.48, shape: "shoe" };
    if (special === "nk") return { w: 3.7, h: 6.0, depth: 0.9, shape: "shoe" };
    return { w: 3.1, h: 5.3, depth: 0.7, shape: "shoe" };
  }
  // 单机模式下按玩家走动距离，约每 11px 留下左右交替的雪地脚印
  function updateFootprints(nowMs) {
    /* Online tracks come from the server (including our own); only solo play uses this path. */
    if (global.MP && global.MP.connected) { S.fpLast = null; return; }
    const p = MAP.player ? MAP.player() : null;
    if (!p || S.snowAcc < 0.12 || curWeather().part !== "snow") { S.fpLast = null; return; }
    const k = MAP.cellAt ? MAP.cellAt(p.x, p.y) : null;
    if (MAP.K && (k === MAP.K.WATER || k === MAP.K.OUT)) { S.fpLast = null; return; }
    const last = S.fpLast;
    if (!last) { S.fpLast = { x: p.x, y: p.y }; return; }
    const dx = p.x - last.x, dy = p.y - last.y;
    const d = Math.hypot(dx, dy);
    if (d < 11) return;
    if (d > 140) { S.fpLast = { x: p.x, y: p.y }; return; }
    const dir = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "left" : "right")
      : (dy < 0 ? "up" : "down");
    const n = Math.min(4, Math.max(1, Math.floor(d / 11)));
    for (let i = 1; i <= n; i++) {
      const t = i / n, off = 2.4;
      S.fpSide = -S.fpSide;
      const fx = last.x + dx * t + (dir === "up" || dir === "down" ? S.fpSide * off : 0);
      const fy = last.y + dy * t + (dir === "left" || dir === "right" ? S.fpSide * off : 0);
      S.footprints.push({ x: fx, y: fy, dir: dir, born: nowMs, life: 90000,
                          special: global.MP && global.MP.look ? global.MP.look.special || "" : "",
                          prop: overSnowGround(fx, fy) });
    }
    if (S.footprints.length > 1200) S.footprints.splice(0, S.footprints.length - 1200);
    S.fpLast = { x: p.x, y: p.y };
  }
  // 画雪地脚印（先深色压痕、后被新雪慢慢填白、到期删除）；propLayer 区分地面层与道具后层
  function drawFootprints(g, ox, oy, zoom, propLayer) {
    if (!S.footprints.length) return;
    const now = Date.now();
    for (let i = S.footprints.length - 1; i >= 0; i--) {
      const f = S.footprints[i];
      const age = now - f.born;
      if (age > f.life) { S.footprints.splice(i, 1); continue; }
      if (!!f.prop !== !!propLayer) continue;
      const sx = (f.x - ox) * zoom, sy = (f.y - oy) * zoom;
      const sv = screenView();
      if (sx < -20 || sy < -20 || sx > sv.w + 20 || sy > sv.h + 20) continue;
      const style = footprintStyle(f.special || "");
      const fade = Math.pow(1 - age / f.life, 1.1);
      const fill = clamp((age - 8000) / (f.life - 8000), 0, 1);
      const depth = style.depth * (0.45 + 0.55 * S.snowDepth);
      const w = Math.max(1.5, style.w * zoom), h = Math.max(2, style.h * zoom);
      g.save();
      g.translate(sx, sy);
      g.rotate(f.dir === "left" ? -Math.PI / 2 : f.dir === "right" ? Math.PI / 2
        : f.dir === "up" ? Math.PI : 0);
      /* 浅色雪沿，让脚印在浅色雪地和深色跑道上都能看清。 */
      g.globalAlpha = 0.24 * depth * fade * (1 - fill);
      g.fillStyle = "#e7f2fb";
      g.beginPath(); g.ellipse(0, h * 0.12, w * 0.92, h * 0.82, 0, 0, 6.2832); g.fill();
      g.globalAlpha = 0.73 * depth * fade * (1 - 0.75 * fill);
      g.fillStyle = "#3c4e5f";
      if (style.shape === "hoof") {
        g.beginPath(); g.ellipse(0, 0, w * 0.78, h * 0.61, 0, 0, 6.2832); g.fill();
        g.globalAlpha *= 0.72;
        g.fillRect(-w * 0.12, h * 0.15, w * 0.24, h * 0.52);
      } else {
        g.beginPath(); g.ellipse(0, 0, w * 0.62, h * 0.50, 0, 0, 6.2832); g.fill();
        g.beginPath(); g.ellipse(0, h * 0.62, w * 0.42, h * 0.28, 0, 0, 6.2832); g.fill();
      }
      if (fill > 0.01) {
        g.globalAlpha = 0.62 * fill * fade;
        g.fillStyle = "#eef6fd";
        g.beginPath();
        g.ellipse(0, h * 0.10, w * 0.70 * fill, h * 0.62 * fill, 0, 0, 6.2832);
        g.fill();
      }
      g.restore();
    }
    g.globalAlpha = 1;
  }

  // 画地面覆盖层：湿路反光/水洼、天气雪、湖面结冰、季节落叶花瓣，以及一层淡冷白纱
  function drawGroundCover(g, vp, ox, oy, zoom, w, season) {
    const C = MAP.CELL, K = MAP.K, cellAt = MAP.cellAt;
    if (!cellAt || !K) return;
    const cx0 = Math.max(0, Math.floor(vp.x / C)), cx1 = Math.min(Math.ceil(MAP.WORLD_W / C), Math.ceil((vp.x + vp.w) / C));
    const cy0 = Math.max(0, Math.floor(vp.y / C)), cy1 = Math.min(Math.ceil(MAP.WORLD_H / C), Math.ceil((vp.y + vp.h) / C));
    const s = zoom, step = Math.max(1, Math.round(C * s));
    const cov = season.cover, wet = w.wet;
    /* 雪是天气不是季节：冬天本身不铺雪，真下雪（part=snow）才画。
       刚下雪就先铺一层明显的薄雪，6 秒后到最厚；停雪后按 S.snowAcc 慢慢化。 */
    const snowing = w.part === "snow";
    const wxSnow = (snowing ? 0.90 * (0.55 + 0.45 * S.snowAcc) : 0.90 * S.snowAcc)
      * (0.58 + 0.42 * S.intensity);
    const snowAmt = Math.max(cov.kind === "snow" ? cov.density : 0, wxSnow);
    if (cov.density <= 0.001 && wet <= 0.001 && snowAmt <= 0.001) return;
    const snowPatRun = snowAmt > 0.001 ? snowPatternFor(g, ox, oy, s) : null;
    for (let cy = cy0; cy < cy1; cy++) {
      for (let cx = cx0; cx < cx1; cx++) {
        const wx = cx * C, wy = cy * C;
        const k = cellAt(wx + 8, wy + 8);
        if (k === K.OUT) continue;
        const sx = (wx - ox) * s, sy = (wy - oy) * s;
        /* 湖面：下雪后从岸边往里慢慢结冰，不是简单跳过水域。 */
        if (k === K.WATER) {
          if (S.snowAcc > 0.01) drawIceCell(g, cx, cy, wx, wy, sx, sy, step, s);
          continue;
        }
        if (wet > 0.02 && k === K.ROAD) {                       // 湿路：压暗 + 一道反光
          g.fillStyle = "rgba(18,24,34," + (0.20 * wet).toFixed(3) + ")";
          g.fillRect(sx, sy, step, step);
          if (wh2(cx, cy) < 0.22 * wet) {
            g.fillStyle = "rgba(150,176,206," + (0.16 * wet).toFixed(3) + ")";
            g.fillRect(sx, sy + step * 0.3, step, Math.max(1, step * 0.18));
          }
          /* 水洼：比反光条更稀少、更成片，水面亮一档并往外扩散涟漪。 */
          const pud = wh2(cx * 5 + 3, cy * 9 + 5);
          if (pud < 0.12 * wet) {
            g.fillStyle = "rgba(126,156,190," + (0.22 * wet).toFixed(3) + ")";
            g.fillRect(sx, sy, step, step);
            const ph = (S.t * 0.9 + pud * 37) % 1;
            const r = step * (0.16 + 0.7 * ph);
            g.strokeStyle = "rgba(190,212,236," + (0.38 * (1 - ph) * wet).toFixed(3) + ")";
            g.lineWidth = Math.max(1, Math.round(s * 0.55));
            g.beginPath();
            g.arc(sx + step * 0.5, sy + step * 0.5, r, 0, 6.2832);
            g.stroke();
          }
        }
        /* 天气雪：细碎子格，按地表类型控制强度，边界格留缝。 */
        if (snowAmt > 0.001) {
          drawSnowCell(g, cx, cy, wx, wy, sx, sy, step, k, cellAt, K, snowAmt, snowPatRun);
        }
        if (cov.density <= 0.001) continue;
        const h = wh2(cx * 7 + 13, cy * 11 + 7);
        if (cov.kind === "leaf" || cov.kind === "blossom") {
          const n = h < cov.density ? 3 : h < cov.density * 0.6 ? 1 : 0;
          const cols = cov.kind === "leaf" ? seasonCfg(S.season).litter.leaf : seasonCfg(S.season).litter.blossom;
          for (let i = 0; i < n; i++) {
            const px = sx + Math.floor(wh2(cx * 31 + i, cy * 17 + i * 5) * step);
            const py = sy + Math.floor(wh2(cy * 23 + i, cx * 13 + i * 3) * step);
            g.fillStyle = cols[(i + cx + cy) % cols.length];
            g.globalAlpha = 0.85;
            g.fillRect(px, py, Math.max(1, Math.round(s)), Math.max(1, Math.round(s * 0.7)));
          }
          g.globalAlpha = 1;
        }
      }
    }
    /* 一层很淡的冷白纱，把整张地图压成雪天色调；只在地面层，不盖住人物和 UI。 */
    if (snowAmt > 0.04) {
      g.fillStyle = "rgba(224,236,248," + ((0.018 + 0.03 * S.snowDepth) * snowAmt).toFixed(3) + ")";
      g.fillRect((vp.x - ox) * s, (vp.y - oy) * s, vp.w * s + 2, vp.h * s + 2);
    }
  }

  /* --- 8. 天空层（云影 / 雾 / 调色 / 闪电 / 灯光晕） ------------------- */
  // 画天空与氛围层：云影、季节整体调色、天气环境色、雾、闪电白闪、路灯光晕
  function drawAtmosphere(g, vp, ox, oy, zoom, w, season, viewW, viewH) {
    /* 云影：两块缓慢漂移的软暗斑，用低透明度的椭圆叠出来（像素风不追求真实投影）。 */
    if (w.cloud > 0.05) {
      const n = w.cloud > 0.7 ? 3 : 2;
      for (let i = 0; i < n; i++) {
        const cx = ((S.t * (6 + i * 3) + i * 900) % (vp.w + 900)) + vp.x - 450;
        const cy = vp.y + ((i * 337) % Math.max(1, vp.h));
        const rx = 420, ry = 240;
        const sx = (cx - ox) * zoom, sy = (cy - oy) * zoom;
        g.fillStyle = "rgba(26,32,44," + (0.055 * w.cloud).toFixed(3) + ")";
        g.beginPath(); g.ellipse(sx, sy, rx * zoom, ry * zoom, 0, 0, 6.2832); g.fill();
      }
    }
    /* 整体调色：先乘后加，秋冬那层暖金就是这一步给的。 */
    const tint = season.tint, mul = tint.mul, add = tint.add;
    const df = dayFactor();
    /* 2026-11-22 夜层补丁：时间明暗交给 drawRoadNight（同一条 dayFactor 曲线），
       这里只保留天气自身的 expo，雨/雾/阴天的调色与原来一致。 */
    const expo = w.expo * (1 - 0.25 * w.fog * 0.5) * S.bright;
    g.save();
    g.globalCompositeOperation = "multiply";
    g.fillStyle = "rgb(" + Math.round(mul[0] * expo) + "," + Math.round(mul[1] * expo) + "," + Math.round(mul[2] * expo) + ")";
    g.fillRect(0, 0, viewW, viewH);
    g.globalCompositeOperation = "source-over";
    g.fillStyle = "rgba(" + Math.round(add[0]) + "," + Math.round(add[1]) + "," + Math.round(add[2]) + "," + (add[3] * 0.9).toFixed(3) + ")";
    g.fillRect(0, 0, viewW, viewH);
    const amb = w.amb;
    if (amb[3] > 0.01) {
      g.fillStyle = "rgba(" + Math.round(amb[0]) + "," + Math.round(amb[1]) + "," + Math.round(amb[2]) + "," + (amb[3] * S.intensity).toFixed(3) + ")";
      g.fillRect(0, 0, viewW, viewH);
    }
    g.restore();
    /* 雾：近地面一层 + 整体薄纱，越靠屏幕下方越浓（读作贴地雾）。 */
    if (w.fog > 0.02) {
      const f = w.fog * S.intensity;
      const grd = g.createLinearGradient(0, viewH * 0.25, 0, viewH);
      grd.addColorStop(0, "rgba(214,222,228," + (0.06 * f).toFixed(3) + ")");
      grd.addColorStop(1, "rgba(224,230,236," + (0.42 * f).toFixed(3) + ")");
      g.fillStyle = grd; g.fillRect(0, 0, viewW, viewH);
      for (let i = 0; i < 4; i++) {
        const bx = ((S.t * (10 + i * 6) + i * 700) % (vp.w + 1200)) + vp.x - 600;
        const by = vp.y + vp.h * (0.55 + 0.1 * i);
        g.fillStyle = "rgba(230,236,242," + (0.10 * f).toFixed(3) + ")";
        g.beginPath();
        g.ellipse((bx - ox) * zoom, (by - oy) * zoom, 520 * zoom, 90 * zoom, 0, 0, 6.2832);
        g.fill();
      }
    }
    /* 雷雨闪电：随机白闪 2 帧 + 短暂过曝。 */
    if (w.bolt > 0 && S.flash > 0) {
      g.fillStyle = "rgba(240,246,255," + (0.55 * S.flash).toFixed(3) + ")";
      g.fillRect(0, 0, viewW, viewH);
    }
    /* 路灯光晕：阴雨天 / 冬季自动亮，雨夜最明显。 */
    const lampA = lampFactor();
    if (lampA > 0.12 && lampList.length && zoom > 0.24) {
      g.save();
      try {
        g.beginPath(); g.rect(0, 0, viewW, viewH);
        for (var _pi = 0; _pi < props.length; _pi++) { var _pp = props[_pi]; if (_pp.img && _pp.img.width > 110) g.rect((_pp.x - _pp.ax - ox) * zoom, (_pp.y - _pp.ay - oy) * zoom, _pp.img.width * zoom, _pp.ay * zoom); }
        g.clip("evenodd");
      } catch (e) {}
      g.globalCompositeOperation = "lighter";
      for (const p of lampList) {
        const sx = (p.x - 14 - ox) * zoom, sy = (p.y - 74 - oy) * zoom;
        if (sx < -60 || sy < -60 || sx > viewW + 60 || sy > viewH + 60) continue;
        const r = 26 * zoom;
        const grd = g.createRadialGradient(sx, sy, 0, sx, sy, r);
        grd.addColorStop(0, "rgba(255,226,150," + (0.34 * Math.min(1, lampA)).toFixed(3) + ")");
        grd.addColorStop(1, "rgba(255,210,120,0)");
        g.fillStyle = grd;
        g.beginPath(); g.arc(sx, sy, r, 0, 6.2832); g.fill();
      }
      g.restore();
    }
  }

  /* --- 9. 每帧入口 ----------------------------------------------------
     地图只需要在 render() 里挂两个钩子：onGround（画在楼和道具之间之前，
     即贴地）与 onSky（画在所有东西之上）。时间推进放在 onSky 里，
     所以即使某帧只调了 onSky 也不会漏帧；onGround 只读状态不推进。 */
  let lastTs = 0, _fdt = 0.016;
  // 每帧状态推进：累加时间、算积雪/融雪进度、天气过渡、闪电计时、自动换季换天
  function tick(ts) {
    const now = ts == null ? (global.performance ? performance.now() : Date.now()) : ts;
    const dt = lastTs ? clamp((now - lastTs) / 1000, 0, 0.05) : 0.016;
    lastTs = now; _fdt = dt || 0.016;
    S.t += _fdt;
    /* 积雪厚度：按真实时间推进（低帧率下也能按时铺满），下雪 6 秒、化雪 9 秒。 */
    const nowMs = Date.now();
    if (curWeather().part === "snow") {
      if (!S.snowAt) S.snowAt = nowMs - S.snowAcc * 6000;
      S.snowAcc = clamp((nowMs - S.snowAt) / 6000, 0, 1);
      S.meltAt = 0;
      /* 积雪深度在约 20 秒内从 0.35 累加到最厚，地面会持续变白。 */
      S.snowDepth = clamp(0.35 + ((nowMs - S.snowAt) / 20000) * 0.65, 0, 1);
    } else if (S.snowAcc > 0) {
      if (!S.meltAt) { S.meltAt = nowMs; S.meltFrom = S.snowAcc; }
      S.snowAcc = Math.max(0, S.meltFrom - (nowMs - S.meltAt) / 9000);
      S.snowDepth = Math.max(0, S.snowDepth - _fdt / 15000);
      S.snowAt = 0;
    }
    syncSnowProps();
    if (S.snowAcc <= 0.02) { S.footprints.length = 0; S.fpLast = null; }
    /* 天气粒子种类变化时重绘树：下雪给枯枝/银杏枝挂雪，雪停再化掉。 */
    const treePart = curWeather().part;
    if (treePart !== S.treeWx) {
      S.treeWx = treePart;
      applyCanopies(S.mix < 1 ? S.mix : 1);
    }
    if (S.mix < 1) {
      S.mix = clamp(S.mix + _fdt / 1.8, 0, 1);                 // 1.8 秒过渡
      canopyStep();
      if (S.mix >= 1) { S.fromSeason = null; S.fromWeather = null; emit(); }
    }
    if (S.flash > 0) S.flash = Math.max(0, S.flash - _fdt * 4);
    if (curWeather().bolt > 0) {
      S.nextBolt -= _fdt;
      if (S.nextBolt <= 0) { S.flash = 1; S.nextBolt = 2.5 + Math.random() * 6; }
    }
    if (S.autoWeather) {
      S.awTimer = (S.awTimer || 0) + _fdt;
      if (S.awTimer > 75) { S.awTimer = 0; evolveWeather(); }
    }
    if (S.autoSeason) {
      S.asTimer = (S.asTimer || 0) + _fdt;
      if (S.asTimer > 30) {
        S.asTimer = 0;
        const s = seasonOfDate();
        if (s !== S.season && S.mix >= 1) setSeason(s, { auto: true });
      }
    }
  }
  /* 树冠重着色一次要遍历十几万像素，不能每帧都算：过渡期每 0.3 秒上一遍，
     观感上是"颜色慢慢变"，代价是每次切换只多花十几毫秒 × 6 次。 */
  let canopyClock = 0;
  // 树冠过渡用的节流器：过渡期每 0.3 秒才重新着色一次
  function canopyStep() {
    canopyClock -= _fdt;
    if (canopyClock > 0) return;
    canopyClock = 0.3;
    applyCanopies(1);
  }
  /* 每帧钩子的保险丝：模块自己出错只丢天气效果，不能把地图的 render() 一起拖死。
     两层各断各的（地面覆盖出错不该顺带关掉下雪），且只报第一次
     —— 每帧刷 console 会把真正有用的日志盖掉。 */
  const FUSE = { ground: false, sky: false };
  // 每帧钩子的保险丝：某一层绘制出错就只停用这一层并只报一次警告
  function guarded(key, fn, g, ox, oy, zoom, ts) {
    if (FUSE[key]) return;
    try { fn(g, ox, oy, zoom, ts); }
    catch (e) {
      FUSE[key] = true;
      if (global.console) console.warn("weather." + key + " 已停用（本帧起不再绘制）:", e);
    }
  }
  // 地图钩子：贴地层绘制（地面覆盖、操场灯光斑、脚印）
  function onGround(g, ox, oy, zoom) {
    // 贴地层每帧要做的事：地面覆盖 → 高杆灯光斑 → 采集脚印 → 画地面脚印
    guarded("ground", function (g, ox, oy, zoom) {
      const w = curWeather(), season = curSeason(), vp = viewport(ox, oy, zoom);
      drawGroundCover(g, vp, ox, oy, zoom, w, season);
      drawFloodPools(g, ox, oy, zoom);     // 操场高杆灯的地面光斑
      updateFootprints(Date.now());
      drawFootprints(g, ox, oy, zoom, false);
    }, g, ox, oy, zoom);
  }
  // 地图钩子：最上层绘制（推进时间、道具后脚印、粒子、氛围、雨、高杆灯）
  function onSky(g, ox, oy, zoom, ts) {
    // 上层每帧要做的事：推进时间 → 道具后脚印 → 粒子 → 氛围 → 雨幕与雨丝 → 高杆灯
    guarded("sky", function (g, ox, oy, zoom, ts) {
      tick(ts);
      /* 学活下沉广场这类大地坪道具上的脚印，需要画在道具之后才看得见。 */
      drawFootprints(g, ox, oy, zoom, true);
      const w = curWeather(), season = curSeason(), vp = viewport(ox, oy, zoom);
      const viewW = g.canvas.width, viewH = g.canvas.height;
      /* 粒子预算要的是**屏幕上真实像素**的面积。地图画在 480×270 的背板上再整数倍
         放大到屏幕，所以 g.canvas.width/height 只有真实面积的约 1/10 —— 直接拿它算，
         大雨只剩几十滴、雪基本看不见。clientWidth/Height 才是 CSS 尺寸。 */
      const scrW = g.canvas.clientWidth || viewW, scrH = g.canvas.clientHeight || viewH;
      stepParticles(vp, w, season, scrW * scrH);
      drawParticles(g, vp, ox, oy, zoom, w);
      drawAtmosphere(g, vp, ox, oy, zoom, w, season, viewW, viewH);
      /* 雨画在调色之后：雨幕垫底、雨丝压在最上面，闪电再亮也盖不住它。 */
      drawRainVeil(g, viewW, viewH, w);
      drawRain(g, vp, ox, oy, zoom, w);
      drawFloodlights(g, ox, oy, zoom);    // 灯杆、灯头、光锥压在最上面
    }, g, ox, oy, zoom, ts);
  }

  /* --- 10. 状态切换与事件 --------------------------------------------- */
  /* --- 天文：太阳黄经 → 节气 → 季节 -------------------------------
     立春 315°、立夏 45°、立秋 135°、立冬 225°。按黄经分季，
     立冬一过就算冬天，不再看月份。 */
  // 由时间戳估算太阳黄经（度），用来判断节气与季节
  function solarLon(ts) {
    const jd = ts / 86400000 + 2440587.5;
    const n = jd - 2451545.0;
    const L = (280.460 + 0.9856474 * n) % 360;
    const g = ((357.528 + 0.9856003 * n) % 360) * Math.PI / 180;
    const lam = L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g);
    return ((lam % 360) + 360) % 360;
  }
  // 按太阳黄经划分季节：立春/立夏/立秋/立冬为分界
  function seasonOfDate(d) {
    const lon = solarLon((d || new Date()).getTime());
    if (lon >= 315 || lon < 45) return "spring";
    if (lon < 135) return "summer";
    if (lon < 225) return "autumn";
    return "winter";
  }

  /* --- 白昼系数：0 = 深夜，1 = 白天 -------------------------------
     日出前 45 分钟开始亮，日落后 45 分钟天全黑，日出日落由服务器给。 */
  // 取今天的日出日落时刻（优先页面注入的 __wxSun，其次 localStorage；缺失时用最近一天推算）
  function sunToday() {
    let arr = (typeof window !== "undefined") ? window.__wxSun : null;
    if (!arr || !arr.length) {
      try { arr = JSON.parse(global.localStorage.getItem("campusSunTimes") || "null"); } catch (e) { }
    }
    if (!arr || !arr.length) return null;
    const d = new Date(Date.now() + 8 * 3600000); // 校园所在地：北京时间
    // 月份/日期补零成两位
    const pad = n => String(n).padStart(2, "0");
    const key = d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
    for (const x of arr) if (x.date === key && x.sunrise && x.sunset) return x;
    /* 天气接口短暂不可用时，用最近一次日出日落的时刻推到今天。 */
    const recent = arr.filter(x => x.sunrise && x.sunset).sort((a,b) => b.date.localeCompare(a.date))[0];
    return recent ? { date: key, sunrise: key + recent.sunrise.slice(10),
                      sunset: key + recent.sunset.slice(10) } : null;
  }
  // 把 ISO 时间串解析成毫秒时间戳（没带时区就按北京时间 +08:00）
  function sunTime(iso) {
    return Date.parse(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : iso + "+08:00");
  }
  // 判断 URL 是否带 ?night=1（强制按夜晚显示，方便白天调灯光）
  function forcedNight() {
    try { return /(?:\?|&)night=1(?:&|$)/.test((global.location && global.location.search) || ""); }
    catch (e) { return false; }
  }
  /* 日落开始开灯，10 分钟内渐亮；日出前 10 分钟渐灭，日出时全关。 */
  // 算路灯亮度系数 0~1：日落亮起、日出熄灭，各用 10 分钟渐变
  function lampFactor() {
    if (forcedNight()) return 1;
    const st = sunToday();
    if (!st) return 0;
    const sr = sunTime(st.sunrise), ss = sunTime(st.sunset), now = Date.now();
    if (!(sr > 0) || !(ss > sr)) return 0;
    const fade = 10 * 60000;
    if (now < sr - fade) return 1;
    if (now < sr) return (sr - now) / fade;
    if (now < ss) return 0;
    if (now < ss + fade) return (now - ss) / fade;
    return 1;
  }
  // 算白昼系数 0~1：深夜 0.12、白天 1，日出前/日落后各 45 分钟渐变
  function dayFactor() {
    /* ?night=1 强制当夜里，方便白天调灯光。 */
    if (forcedNight()) return 0.1;
    const st = sunToday();
    if (!st) return 1;
    const sr = sunTime(st.sunrise);
    const ss = sunTime(st.sunset);
    if (!(sr > 0) || !(ss > sr)) return 1;
    const now = Date.now();
    const dawn = sr - 45 * 60000, dusk = ss + 45 * 60000;
    if (now < dawn || now > dusk) return 0.12;
    if (now < sr) return 0.12 + 0.88 * (now - dawn) / (sr - dawn);
    if (now > ss) return 1 - 0.88 * (now - ss) / (dusk - ss);
    return 1;
  }
  // 把最新状态通知所有监听者并刷新控制面板
  function emit() {
    const st = API.state();
    for (const cb of listeners) { try { cb(st, API); } catch (e) { if (global.console) console.warn("weather listener:", e); } }
    if (API.panel) API.panel.refresh();
  }
  // 切换季节（带过渡动画）；手动切换会关掉自动换季
  function setSeason(name, opts) {
    if (!SEASONS[name] || name === S.season) return;
    opts = opts || {};
    if (!opts.silent) { S.fromSeason = S.season; S.mix = 0; S.canopyLeft = 0; }
    S.season = name;
    if (!opts.auto) S.autoSeason = false;
    persist(); emit();
  }
  // 切换天气并可选设置强度；切到雪天时立刻垫一层积雪
  function setWeather(name, intensity) {
    if (!WEATHERS[name]) return;
    if (name === S.weather) {
      if (intensity != null) S.intensity = clamp(Number(intensity), 0, 1);
      /* URL/持久化已经是雪天时，这里会走早退；补一次积雪初值，
         否则要等首帧 tick 才开始铺雪。 */
      if (name === "snow" && S.snowAcc < 0.01) {
        S.snowAcc = 0.6;
        S.snowAt = Date.now() - 3600;
      }
      return;
    }
    S.fromWeather = S.weather; S.mix = 0;
    S.weather = name;
    /* 切到雪天先垫 0.6 的积雪：即使首帧被浏览器节流，地图也已经是雪景，
       之后 2~3 秒再补到最厚。 */
    if (name === "snow") {
      if (S.snowAcc < 0.01) S.snowAcc = 0.6;
      S.snowAt = Date.now() - S.snowAcc * 6000;
      S.meltAt = 0;
      S.snowDepth = Math.max(S.snowDepth, 0.35);
    }
    /* 第二个参数是"强度覆盖"，不传（null/undefined）表示**保留当前强度**：
       面板点天气按钮传的正是 null，原来这里一律落成 1，等于每点一次按钮
       就把用户拖过的强度滑杆悄悄推回 100。 */
    if (intensity != null) S.intensity = clamp(intensity, 0, 1);
    S.autoWeather = false;
    persist(); emit();
  }
  // 按当前季节的候选池随机换一种不同的天气（自动模式每 75 秒调一次）
  function evolveWeather() {
    const pool = S.season === "winter" ? ["clear", "cloudy", "snow", "fog", "overcast"]
      : S.season === "autumn" ? ["clear", "cloudy", "wind", "rain", "fog", "overcast"]
        : S.season === "spring" ? ["clear", "cloudy", "rain", "wind", "fog"]
          : ["clear", "clear", "cloudy", "rain", "storm", "wind"];
    let nxt = pool[Math.floor(Math.random() * pool.length)];
    if (nxt === S.weather) nxt = pool[(pool.indexOf(nxt) + 1) % pool.length];
    S.fromWeather = S.weather; S.mix = 0; S.weather = nxt;
    S.intensity = 0.7 + Math.random() * 0.3;
    persist(); emit();
  }
  // 把季节/天气/强度/自动开关写入 localStorage
  function persist() {
    try {
      global.localStorage.setItem(STORE_KEY, JSON.stringify({
        season: S.season, weather: S.weather, intensity: S.intensity,
        autoSeason: S.autoSeason, autoWeather: S.autoWeather
      }));
    } catch (e) { /* 隐私模式 / file:// 受限：本次会话内仍然可用 */ }
  }
  // 启动时恢复状态：季节按节气算，天气与亮度从 URL 或存档读
  function restore() {
    let saved = null;
    try { saved = JSON.parse(global.localStorage.getItem(STORE_KEY) || "null"); } catch (e) { }
    const q = (global.location && global.location.search) || "";
    const m = /[?&](?:wx|weather)=([a-z]+)/i.exec(q), ms = /[?&]season=([a-z]+)/i.exec(q);
    /* 季节一律按节气算：localStorage 里的旧季节不再优先，否则过了立冬还停在秋天。 */
    S.season = (ms && SEASONS[ms[1].toLowerCase()]) ? ms[1].toLowerCase() : seasonOfDate();
    S.weather = (m && WEATHERS[m[1].toLowerCase()]) ? m[1].toLowerCase() : "clear";
    if (S.weather === "snow") {
      S.snowAcc = 0.6;
      S.snowAt = Date.now() - 3600;
      S.meltAt = 0;
      S.snowDepth = 0.35;
    }
    S.intensity = 1;
    S.autoSeason = !(ms && ms[1]);
    /* 天气由页面拉真实数据后 setWeather 驱动，不要打开 75 秒随机换天气。 */
    S.autoWeather = false;
    try {
      const b = Number(global.localStorage.getItem("campusMapBright"));
      if (b) S.bright = clamp(b, 0.7, 1.4);
    } catch (e) { }
  }

  /* --- 11. 控制面板（样式在 weather.css，类名 .wx-*） ------------------ */
  // 造右上角的季节/天气控制面板对象（mount 挂载、refresh 刷新选中态）
  function makePanel() {
    return {
      el: null,
      // 把面板 DOM 建出来挂到 host（默认 body），并绑定按钮与强度滑杆事件
      mount(host) {
        if (this.el) return this.el;
        const box = global.document.createElement("div");
        box.className = "wx-panel";
        box.innerHTML =
          '<div class="wx-row"><span class="wx-cap">季节</span>' +
          SEASON_ORDER.map(k => '<button class="wx-season" data-k="' + k + '">' + SEASONS[k].label + '</button>').join("") +
          '<button class="wx-auto" data-k="season">自动</button></div>' +
          '<div class="wx-row"><span class="wx-cap">天气</span>' +
          WEATHER_ORDER.map(k => '<button class="wx-weather" data-k="' + k + '" title="' + WEATHERS[k].label + '">' + WEATHERS[k].label + '</button>').join("") +
          '<button class="wx-auto" data-k="weather">自动</button></div>' +
          '<div class="wx-now"><b class="wx-now-season"></b> · <span class="wx-now-weather"></span>' +
          '<label class="wx-int"><span>强度</span><input type="range" min="0" max="100" value="100"></label></div>';
        (host || global.document.body).appendChild(box);
        this.el = box;
        // 点季节/天气按钮：切换对应状态；点“自动”则翻转自动开关
        box.addEventListener("click", e => {
          const b = e.target.closest("button"); if (!b) return;
          if (b.classList.contains("wx-season")) setSeason(b.dataset.k, {});
          else if (b.classList.contains("wx-weather")) setWeather(b.dataset.k, null);
          else if (b.dataset.k === "season") { S.autoSeason = !S.autoSeason; persist(); emit(); }
          else { S.autoWeather = !S.autoWeather; S.awTimer = 60; persist(); emit(); }
        });
        // 拖动强度滑杆：0~100 映射到 intensity 并立即存档
        box.querySelector("input").addEventListener("input", e => {
          S.intensity = clamp(Number(e.target.value) / 100, 0, 1); persist();
        });
        this.refresh();
        return box;
      },
      // 刷新面板：同步选中高亮、当前季节/天气文案和强度滑杆的位置
      refresh() {
        const box = this.el; if (!box) return;
        box.querySelectorAll(".wx-season").forEach(b => b.classList.toggle("on", b.dataset.k === S.season && !S.autoSeason));
        box.querySelectorAll(".wx-weather").forEach(b => b.classList.toggle("on", b.dataset.k === S.weather && !S.autoWeather));
        box.querySelectorAll(".wx-auto").forEach(b => {
          b.classList.toggle("on", b.dataset.k === "season" ? S.autoSeason : S.autoWeather);
        });
        /* "当前"报的是**目标**季节/天气，不是过渡中的混合值 —— 否则点一下"冬"，
           前两秒会显示"秋（winter）"，名字和键位来自两个季节，看着像没生效。
           过渡本身由后面那个"· 转换中"说明。 */
        box.querySelector(".wx-now-season").textContent = seasonCfg(S.season).label + "（" + S.season + "）";
        box.querySelector(".wx-now-weather").textContent = weatherCfg(S.weather).label +
          (S.mix < 1 ? " · 转换中" : "");
        box.querySelector("input").value = Math.round(S.intensity * 100);
      }
    };
  }

  /* --- 11b. 左下角地图亮度滑条 ---------------------------------------
     只调地图画布的曝光，不动 DOM UI；z-index 压在游戏房间遮罩（200）下面，
     进入冰火人/其他全屏地图功能时会被自然盖住，和地图自己的按钮一样隐藏。 */
  // 造左下角“地图亮度”滑条对象（只调地图曝光，不改 DOM UI）
  function makeBrightness() {
    return {
      el: null,
      // 创建亮度滑条 DOM 并挂到页面上，绑定拖动事件
      mount() {
        if (this.el || typeof global.document === "undefined") return this.el;
        const box = global.document.createElement("div");
        box.id = "wxBright";
        box.innerHTML =
          '<label for="wxBrightRange">地图亮度</label>' +
          '<input id="wxBrightRange" type="range" min="70" max="140" step="1" value="' +
          Math.round(S.bright * 100) + '"><b>' + Math.round(S.bright * 100) + '%</b>';
        global.document.body.appendChild(box);
        this.el = box;
        const input = box.querySelector("input"), out = box.querySelector("b");
        // 拖动亮度滑条：0.7~1.4 倍曝光，实时改写数值并存入 localStorage
        input.addEventListener("input", function () {
          S.bright = clamp(Number(this.value) / 100, 0.7, 1.4);
          out.textContent = Math.round(S.bright * 100) + "%";
          try { global.localStorage.setItem("campusMapBright", String(S.bright)); } catch (e) { }
        });
        return box;
      },
      // 刷新亮度滑条的显示值（外部通过 API 改了亮度后调用）
      refresh() {
        if (!this.el) return;
        this.el.querySelector("input").value = Math.round(S.bright * 100);
        this.el.querySelector("b").textContent = Math.round(S.bright * 100) + "%";
      }
    };
  }

  /* --- 12. 对外接口（详见 README.md） --------------------------------- */
  const API = {
    available: true,
    version: "20261206-w6",
    SEASONS: SEASON_ORDER.slice(), WEATHERS: WEATHER_ORDER.slice(),
    attach, onGround, onSky, tick,
    panel: null, brightPanel: null,
    // 对外接口：挂载季节/天气控制面板
    mountPanel(host) { return API.panel.mount(host || global.document.body); },
    // 对外接口：挂载左下角亮度滑条
    mountBrightness() { return API.brightPanel.mount(); },
    // 对外接口：设置地图亮度（0.7~1.4），存档并刷新滑条
    setBrightness(v) {
      S.bright = clamp(Number(v) || 1, 0.7, 1.4);
      try { global.localStorage.setItem("campusMapBright", String(S.bright)); } catch (e) { }
      API.brightPanel.refresh();
    },
    // 对外接口：读当前地图亮度
    brightness() { return S.bright; },
    setSeason, setWeather, ingestSnowSteps,
    // 对外接口：开关自动换季（打开时立刻按当前月份切到对应季节）
    setAutoSeason(v) { S.autoSeason = !!v; if (v) { const m = new Date().getMonth() + 1; setSeason(m >= 3 && m <= 5 ? "spring" : m >= 6 && m <= 8 ? "summer" : m >= 9 && m <= 11 ? "autumn" : "winter", { auto: true }); } persist(); emit(); },
    // 对外接口：开关自动换天气（打开后 60 秒起开始随机演变）
    setAutoWeather(v) { S.autoWeather = !!v; S.awTimer = 60; persist(); emit(); },
    // 对外接口：按春夏秋冬顺序切到下一个季节
    cycle() { setSeason(SEASON_ORDER[(SEASON_ORDER.indexOf(S.season) + 1) % 4], {}); },
    // 对外接口：读当前季节名
    season() { return S.season; },
    // 对外接口：读当前天气名
    weather() { return S.weather; },
    // 对外接口：返回“季节 · 天气”的中文标签
    label() { return seasonCfg(S.season).label + " · " + (weatherCfg(S.weather).label || ""); },
    // 对外接口：此刻路灯是否该亮
    lightsOn() { return lampFactor() > 0.05; },
    // 对外接口：读路灯亮度系数
    lampFactor() { return lampFactor(); },
    // 对外接口：读白昼系数
    dayFactor() { return dayFactor(); },
    // 对外接口：读今天的日出日落数据
    sunToday() { return sunToday(); },
    /* 某个世界坐标是不是站在操场灯的灯光里（人物要据此提亮）。 */
    // 对外接口：判断某个世界坐标是否落在操场高杆灯光斑内（人物据此提亮）
    inFloodlight(x, y) {
      if (nightAmount() < 0.05) return false;
      for (const L of FLOODLIGHTS) {
        const dx = x - (L.x + 40);
        const dy = (y - (L.y + 6)) / 0.52;
        if (dx * dx + dy * dy < FLOOD_R * FLOOD_R) return true;
      }
      return false;
    },
    /* 风力 0~1：优先用真实风速（km/h），没有就退回当前天气的 gust。
       旗子、水面波纹、树摆都读这一个值，三处一起变才不会各飘各的。 */
    // 对外接口：算风力系数 0~1（优先真实风速，其次天气的 gust）
    windFactor() {
      const kmh = (typeof window !== "undefined") ? window.__wxWindKmh : null;
      const byReal = typeof kmh === "number" ? clamp(kmh / 60, 0, 1) : 0;
      const byWx = clamp((curWeather().gust - 6) / 100, 0, 1);
      return Math.max(byReal, byWx);
    },
    // 对外接口：当前季节的草地五档色阶（烘焙层用）
    grassRamp() { return seasonCfg(S.season).grass.slice(); },
    // 对外接口：当前季节树下落叶/落花色阶
    litterRamp(kind) { const l = seasonCfg(S.season).litter; return (kind === "blossom" ? l.blossom : l.leaf).slice(); },
    // 对外接口：树冠走运行层换色、不走烘焙色阶，固定返回 null
    canopyRamp() { return null; },             // 树冠走运行层换色，烘焙期不需要
    // 对外接口：返回当前天气模块的完整状态快照
    state() { return { season: S.season, weather: S.weather, intensity: S.intensity, autoSeason: S.autoSeason, autoWeather: S.autoWeather, transitioning: S.mix < 1, bright: S.bright, snow: S.snowAcc, depth: S.snowDepth, footprints: S.footprints.length }; },
    // 对外接口：订阅状态变化回调
    on(cb) { if (typeof cb === "function") listeners.push(cb); },
    // 对外接口：取消订阅状态变化回调
    off(cb) { const i = listeners.indexOf(cb); if (i >= 0) listeners.splice(i, 1); }
  };
  API.panel = makePanel();
  API.brightPanel = makeBrightness();
  restore();
  global.CampusWeather = API;
  if (typeof global.document !== "undefined") {
    if (global.document.readyState === "loading") {
      global.document.addEventListener("DOMContentLoaded", function () { API.brightPanel.mount(); });
    } else {
      API.brightPanel.mount();
    }
  }
})(window);
