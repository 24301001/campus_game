<div align="center">

<p>
<img src="assets/icons/python.svg" width="38" height="38" alt="Python" title="Python">
<img src="assets/icons/javascript.svg" width="38" height="38" alt="JavaScript" title="JavaScript">
<img src="assets/icons/html5.svg" width="38" height="38" alt="HTML5 Canvas" title="HTML5 Canvas">
<img src="assets/icons/css3.svg" width="38" height="38" alt="CSS3" title="CSS3">
<img src="assets/icons/sqlite.svg" width="38" height="38" alt="SQLite" title="SQLite">
<img src="assets/icons/redis.svg" width="38" height="38" alt="Redis" title="Redis">
<img src="assets/icons/nginx.svg" width="38" height="38" alt="Nginx" title="Nginx">
<img src="assets/icons/socketdotio.svg" width="38" height="38" alt="WebSocket" title="WebSocket">
<img src="assets/icons/threedotjs.svg" width="38" height="38" alt="Three.js" title="Three.js">
<img src="assets/icons/docker.svg" width="38" height="38" alt="Docker" title="Docker">
<img src="assets/crowdsec.svg" width="38" height="38" alt="CrowdSec" title="CrowdSec">
<img src="assets/safeline.svg" width="38" height="38" alt="SafeLine" title="长亭雷池 SafeLine">
</p>

<sub>Python · JavaScript · HTML5 Canvas · CSS3 · SQLite · Redis · Nginx · WebSocket · Three.js · Docker · CrowdSec · SafeLine</sub>

<p>
<img src="assets/bjtu-logo.svg" alt="北京交通大学" height="84">
<img src="assets/buaa-logo.svg" alt="北京航空航天大学" height="84">
<img src="assets/buaa-name.png" alt="北京航空航天大学" height="52">
</p>

# 像素校园 · Pixel Campus

**北京交通大学 × 北京航空航天大学 · 一砖一瓦用代码画出来的校园**

[![landmarks](https://img.shields.io/badge/landmarks-41-ffd76e?style=flat-square)](#-校园里有什么)
[![gates](https://img.shields.io/badge/gates-5-c0392b?style=flat-square)](#-校园里有什么)
[![original-map](https://img.shields.io/badge/map-original%20HTML-7fd6c8?style=flat-square)](#-原地图和联机)
[![license](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](#-许可)

**🎮 [进校园逛逛](play.html)　·　🏛 [思源楼场景](siyuan.html)　·　📄 [直接打开地图](像素校园_全校地图.html)**

</div>

> https://bjtupixelcampus.online/ 我们项目已经上线。可以直接体验线上版！！！联机大厅请运行 [启动像素校园.bat](启动像素校园.bat)，打开 `http://localhost:3000/`。它使用下方的原地图 HTML；照片形象、统一登录和四个角色的本地接入说明见 [mp/README.md](mp/README.md)。

![思源楼前，像素人物来回走动](assets/siyuan-walk.gif)

> 上面这段不是录屏软件截的，是脚本钻进页面里、一帧一帧渲染出来的 —— 所以它是**真的在跑**。

---

## 这是什么

地图主体仍是原来的 `像素校园_全校地图.html`。打开它，你会站在一座能走动的像素校园里；联机大厅由同目录的 `mp/` 脚本和本地服务提供。

地图绘制没有游戏引擎。整座校园 —— 楼、树、马路、湖、网球场的白线、图书馆屋顶的红瓦、明湖里划水的鸭子 —— 全都是浏览器里当场用 `canvas` 画出来的：一块一块拼像素，一行一行写坐标。

```
5208 × 2929 世界像素  ·  41 个地标  ·  5 个校门  ·  4 个可辨认的角色
18,000+ 行代码，装在一个 1.18 MB 的 .html 里
```

![北京交通大学像素校园全景](assets/overview.png)

*西边老操场与篮球场、中间明湖与教学区、东边田径场和逸夫楼 —— 一次截完整的校园*

---

## 🚶 校园里有什么

<div align="center">

| | |
|---|---|
| ![第九教学楼](assets/landmark-09.png) **第九教学楼** · 口字形天井、金门洞，旁边是校名石与詹天佑像 | ![图书馆](assets/landmark-library.png) **图书馆** · 明湖、小船、雕像，西侧一排网球场 |
| ![天佑会堂](assets/landmark-tianyou.png) **天佑会堂** · 玻璃门厅，背后是积秀园 | ![科学会堂](assets/landmark-kexue.png) **科学会堂** · 明湖东岸那一栋 |
| ![逸夫楼](assets/landmark-yifu.png) **逸夫楼** · 整面红瓷砖，**可以走进去** | ![计算机中心](assets/landmark-center.png) **计算机中心** · 进门就是机房教室 |
| ![新体育馆](assets/landmark-gym.png) **新体育馆** · 大屋顶，外面一圈球场 | 五个校门：**西门 · 南门 · 东南门 · 东门 · 北门** |

</div>

---

## ✨ 能玩什么

### 🚶 真的能走

方向键 / WASD 自由行走。鞋底是**踩在世界坐标上**的，不是飘在半空；碰到楼、树、围墙、湖，统统走不过去。

### 🔍 九档缩放

从「一屏看完整座校园」到 3× 贴脸看。滚轮、右下角滑条、`+` `−` 都行。按 `0` 看全图、按 `1` 回原尺寸。
档位是**故意离散**的 —— 像素画连续缩放只会糊。

### 🌫 走到楼后面，楼会虚化

人被楼挡住的时候，那栋楼自动淡下去，你始终看得见自己在哪。

### 🧭 向导「小北」

南门口那位**红马甲志愿者**。按 `E` 跟她说话，然后直接说人话：

> 「带我去图书馆」「五教在哪」「我想去一食堂」

她**真的会沿着路把你走过去** —— 不是传送，是走。沿途要绕开草坪、贴着人行道，走不动了她会自己重新算路。

<div align="center">

![镜头从西往东扫过校园](assets/campus-tour.gif)

*校园巡游：宿舍区 → 思源楼 → 明湖 → 图书馆*

![像素人物四个方向行走](assets/walk-4way.gif)

*1× 档贴脸看：四个方向各走一段，走完回到原点（所以能无缝循环）*

</div>

### 🖥 楼能走进去

**计算机中心**和**逸夫楼**有室内场景。走到门口按 `F` 进楼：

- 进教室、坐下，跟屋里的人说话（按 `C`）
- **计算机中心**的电脑打开的是**刷题平台**；**逸夫楼**的电脑打开的是**学霸**（能查教材、能一步步讲题）
- 按 `B` 出门，**回到你进门时站的那个位置**，不会瞬移

### 📦 原地图和联机

原地图画面和场景保留在同名 `.html` 中。单机游览可以直接打开，但需保留同目录的 `mp/` 资源；联机、公告、私聊和四个角色的统一账号需按上方说明启动本地服务。

---

## 🎮 操作

| 动作 | 键 |
|---|---|
| 左右移动 | `←` `→` 或 `A` `D` |
| 前后移动 | `↑` `↓` 或 `W` `S` |
| 缩放 | `滚轮` / `+` `−` / 右下角滑条 |
| 看全图 / 回原尺寸 | `0` / `1` |
| 和向导说话 | 走到小北身边按 `E` |
| 走进楼里 | 走到门口按 `F` |
| 室内 · 跟人说话 / 出门 | `C` / `B` |

---

## 🚀 自己跑一份

```bash
git clone -b main https://github.com/24301001/campus_game.git
cd campus_game
```

**单机游览**：在完整项目目录里双击 `像素校园_全校地图.html`。

**最稳**：起个本地服务器（浏览器对 `file://` 有些限制）：

```bash
python -m http.server 8000
# 然后打开 http://localhost:8000
```

> [!NOTE]
> 向导「小北」的自然语言理解要调用大模型（DeepSeek），**需要自备 API Key**。
> Key 只存在你自己浏览器的 `localStorage` 里，**不会上传到仓库**。
> 不填也能正常逛校园，只是她听不懂你说话。

---

## 🌐 同门兄弟

这个仓库不止一张地图，另外几个分支各有各的模块：

| 分支 | 是什么 |
|---|---|
| **`main`** | 像素校园全校地图（就是本页这个） |
| **`wr`** | 算法刷题平台：题库、判题机、后端 8081 + `/api` |
| **`hjy`** | 保安老丁：出入管理的服务模块 |
| **`xueba-jie`** | 学霸：能查教材、能一步步讲题的课程助手 |

地图不是孤立的 —— 走进**计算机中心**或**逸夫楼**，教室里的电脑会直接嵌进上面这些模块。
两个模块都走**同源代理**（`/agent` 与 `/xbg`），所以 iframe 一加载就是登录态，不用在教室里再登一次。

---

## 📐 一些数字

| | |
|---|---|
| 世界尺寸 | 5208 × 2929 世界像素 |
| 地标 | 41 个 |
| 校门 | 5 个（西门 / 南门 / 东南门 / 东门 / 北门） |
| 缩放档位 | 9 档（看全图 → 3×） |
| 角色 | 4 个（玩家 / 小北 / 算法哥 / 学霸姐） |
| 代码 | 18,327 行，单个 HTML |
| 体积 | 1.18 MB |
| 依赖 | 0 |

---

## 📄 许可

MIT。校园是画着玩的，欢迎来逛、来改、来加自己的楼。

<div align="center">
<sub>像素校园 · 北京交通大学 ｜ 每一栋楼、每一棵树、每一个像素，都是代码画的</sub>
</div>
