# weather/ —— 像素校园 · 天气与季节模块

一个**独立文件夹、只靠接口调用**的天气/季节层。地图不认识天气，天气也不认识地图：
双方只在 `window.CampusWeather` 这一个对象上握手，模块内部不引用地图里的任何全局变量。

```
weather/
├── weather.js     模块本体（零依赖、零构建、单文件，约 630 行）
├── weather.css    控制面板样式（.wx-* 一组类名）
└── README.md      本文件
```

---

## 1. 怎么接进来

地图只需要三样东西：**两个标签 + 三个钩子 + 一次 attach**。

```html
<!-- ① 头部（必须排在地图主 <script> 之前：attach 之前模块就得在场） -->
<link rel="stylesheet" href="weather/weather.css?v=20261119-wx1">
<script src="weather/weather.js?v=20261119-wx1"></script>
```

```js
/* ② 烘焙之前：问模块要这一季该用哪套色阶（拿不到就用自己的默认值） */
if (CW.grassRamp) {
  const gr = CW.grassRamp();
  if (gr && gr.length === GRASS_RAMP.length)
    GRASS_RAMP.splice(0, GRASS_RAMP.length, gr[0], gr[1], gr[2], gr[3], gr[4]);
}

/* ③ 装配收尾：把地图的数据缝交给模块，并挂出控制面板 */
CW.attach({ props: props, K: K, CELL: CELL, NW: NW, NH: NH,
            WORLD_W: WORLD_W, WORLD_H: WORLD_H, cellAt: cellAtSafe,
            view: function () { return { w: VIEW_W, h: VIEW_H }; } });
if (CW.mountPanel) CW.mountPanel();

/* ④ 每帧渲染里插两刀 */
drawWater(ox, oy, zoom);
CW.onGround(ctx, ox, oy, zoom);      // 贴地层：地面积雪 / 落叶 / 湿路反光
/* ……地面、水、道具都画完之后…… */
CW.onSky(ctx, ox, oy, zoom);         // 天空层：粒子 / 云影 / 雾 / 调色 / 闪电 / 路灯光晕
```

`CW` 是地图侧的门面（在 `60b_weather_ground.js` 段里）：

```js
const CW = (typeof CampusWeather !== "undefined" && CampusWeather && CampusWeather.available)
  ? CampusWeather : CW_STUB;
```

**`weather/` 目录不在、脚本 404、模块抛错——任何一种情况都退化成 `CW_STUB`**，
每个方法都是空函数、每个色阶都返回 `null`，画面与"没有天气模块"逐像素相同。
所以这份地图在没有 `weather/` 的目录里（例如 `像素校园地图项目/源码/` 下那两份开发副本）
照样能双击打开，只是没有季节效果。

---

## 2. 两层设计：烘焙层 vs 运行层

这是本模块最重要的一条约定，也是"点了季节按钮草地没变"这类疑问的标准答案。

| | 生效时机 | 内容 | 换季要不要重开页面 |
|---|---|---|---|
| **烘焙层** | 只在地图启动、烘地面画布那一次 | 草地五色阶 `grassRamp()`、树下落叶/落花色阶 `litterRamp()` | **要**。地面是预先烘进一张 5208×2929 画布的，重烘代价太大 |
| **运行层** | 每帧 | 树冠换色、粒子、地面积雪/落叶/湿路、雾、整体调色、闪电、路灯光晕 | 不要。1.8 秒渐变到位 |

`GRASS_RAMP` / `FALL_LEAF` / `FALL_BLOSSOM` 在地图里是 `const` 数组，
所以换季只能 **`splice` 数组内容**、不能重新绑定变量；模块侧一律返回 `.slice()` 副本，
调用方拿到的是自己的数组，改坏了也不会污染模块。

---

## 3. 接口清单

### 3.1 生命周期

| 接口 | 说明 |
|---|---|
| `attach(ctx)` | 交数据缝。`ctx = {props, K, CELL, NW, NH, WORLD_W, WORLD_H, cellAt, view}`。`props` 是**同一个数组引用**（地图后续增删道具模块看得见）；`cellAt(cx,cy)` 用来查格子类型；`view()` 每次调用返回当前视口宽高。`attach` 会立刻按当前季节上一遍树冠色。 |
| `onGround(g, ox, oy, zoom)` | 每帧一次，画在**地面/水之后、道具之前**。只画贴地的东西：地面积雪、落叶堆、湿路反光。 |
| `onSky(g, ox, oy, zoom, ts?)` | 每帧一次，画在**所有东西之上**。同时在这里推进时间（`tick`），所以只要调了 `onSky`，粒子与过渡就会自己走，不需要额外帧循环。 |
| `tick(ts)` | 时间推进（过渡、粒子寿命、自动天气计时器）。一般不用单独调，`onSky` 内部已经调过；重复调用是幂等的。 |
| `available` / `version` | 布尔 / 字符串。地图侧靠 `available` 决定要不要用桩。 |

### 3.2 烘焙层取色

| 接口 | 返回 | 说明 |
|---|---|---|
| `grassRamp()` | 5 个 `#rrggbb`，或 `null` | 由暗到亮的草地色阶，对应地图的 `GRASS_RAMP`。 |
| `litterRamp(kind)` | 一组颜色，或 `null` | `kind === "blossom"` 给落花，其余给落叶；对应 `FALL_BLOSSOM` / `FALL_LEAF`。 |
| `canopyRamp()` | 恒为 `null` | 树冠走运行层换色，烘焙期不需要，占位以保持接口对称。 |

### 3.3 状态读写

| 接口 | 说明 |
|---|---|
| `setSeason(name, opts?)` | `name ∈ spring/summer/autumn/winter`。`opts.silent` 只改状态不起过渡；`opts.auto` 表示是"自动按月份"改的，不因此关掉自动开关。同名季节重复调用直接返回。 |
| `setWeather(name, intensity?)` | `name ∈ clear/cloudy/overcast/rain/storm/snow/fog/wind`。第二参是强度**覆盖**，传 `null`/不传表示**保留当前强度**。 |
| `setAutoSeason(bool)` | 打开后按当前月份选季节（3–5 春 / 6–8 夏 / 9–11 秋 / 12–2 冬）。 |
| `setAutoWeather(bool)` | 打开后每约 60 秒在"本季合理天气池"里换一次天气。默认关。 |
| `cycle()` | 季节 +1，用来做"随便看看"按钮或快捷键。 |
| `season()` / `weather()` / `label()` / `state()` | 当前季节键 / 天气键 / `"秋 · 晴"` 文本 / 完整状态快照（含 `transitioning`）。 |
| `lightsOn()` | 这个季节 + 这个亮度下该不该开路灯（渲染层用它决定光晕强度）。 |
| `on(cb)` / `off(cb)` | 状态变化订阅（季节、天气、强度、自动开关都会触发）。 |

### 3.4 控制面板

| 接口 | 说明 |
|---|---|
| `mountPanel(host?)` | 造出 `.wx-panel`（季节 4 键 + 天气 8 键 + 两个"自动" + 强度滑杆 + 当前状态行）并挂到 `host`（默认 `document.body`）。重复调用返回同一个元素。 |
| `panel.refresh()` | 手动重画面板；状态变化时模块已经自动调过。 |
| `panel.el` | 面板根节点，`null` 表示还没挂载。 |

样式全在 `weather.css` 里，选择器一律以 `.wx-panel` 开头，不会渗到地图的 HUD。
面板定位在**右上角 `right:16px; top:70px`**，让开大厅那一排公告/留言按钮。

---

## 4. 状态从哪儿来（优先级从高到低）

1. **URL 参数**：`?season=autumn`、`?wx=rain`（`?weather=` 同义）。给截图、自动化测试、"给我看雪天"这类一次性需求用。
2. **localStorage**：键 `campus.weather.v1`，存 `{season, weather, intensity, autoSeason, autoWeather}`。面板上点出来的选择会留到下次。
3. **当前月份**：什么也没存时的兜底——11 月打开就是秋天。

`localStorage` 写不进去（隐私模式、部分 `file://` 环境）不会报错，本次会话内照常可用。

---

## 5. 数据约定：模块需要地图提供什么

树必须带**物种记号** `sp`，否则模块只能按"阔叶"处理：

| `sp` | 掉叶倍率 | 色相倍率 | 说明 |
|---|---|---|---|
| `broadleaf`（缺省） | ×1.00 | ×1.00 | 原物种，秋天金黄 |
| `ginkgo` | ×1.25 | 直接拉到本季 `gold` 色相 | 银杏：掉得最狠，秋天最亮 |
| `conifer` | ×0 | ×0.25 | 针叶：常绿，基本不动色 |
| `blossom` | ×0.90 | ×0.35 | 开花树：粉色不往黄里拉 |
| `poplar` / `willow` | ×1.10 | ×0.90 | 白杨/垂柳：比阔叶秃得快一点 |

路灯靠**精灵尺寸**认（32×84），不占字段。

`attach` 之后模块会给每棵树挂一个 `p.base`（原始像素的离屏画布），换季一律
**从 `base` 重算再写回 `p.img`**，所以反复切季节不会越切越花。

---

## 6. 性能与稳定性上的几条硬规矩

- **不碰地图的随机流。** 模块自己需要随机（雪斑、落叶堆、粒子初速）时走世界坐标哈希或独立 `makeRng`。
  地图主随机流 `makeRng(20260912)` 的消耗次数一旦变化，后面的 `paintDirt` / `paintWalls` 会整体换脸。
- **粒子预算按视口面积算**（`count` 是"每 100 万屏幕像素"），小窗不稀、大窗不密，缩放窗口不会突然卡。
- **一切逐格的东西都用世界哈希**，相机一动不会闪烁。
- **模块抛错不会拖垮地图**：地图侧的 `CW` 门面在加载期就把模块判过一次；运行期两个钩子内部各自 `try/catch`。
- 过渡时长固定 **1.8 秒**（`S.mix` 从 0 走到 1），期间 `label()` 报的是**目标**季节，面板多挂一个"· 转换中"。

---

## 7. 想接别的地图？

把 `weather/` 整个文件夹拷过去，照 §1 补上两个标签、一次 `attach`、两个钩子即可。
模块不认识 `props` 的具体形状以外的东西，只要满足：

- 道具是 `{img, x, y, tag, sp}`，`x/y` 是世界坐标、`img` 是可以 `getImageData` 的 canvas；
- 有一个能按世界坐标查格子类型的 `cellAt(cx, cy)`；
- 渲染时能给出 `(ox, oy, zoom)` 这对相机参数。

草地/落叶色阶是可选的：不调 `grassRamp()` 只是换季时地面不跟着变色，其余效果不受影响。
