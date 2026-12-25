/* story.js —— 像素校园 · 校园故事 · 最小开发版（2026-11-26）
   ----------------------------------------------------------------
   只在 ?story=1 下工作。这一版只做“后面开发要用的地基”：

   ① StoryState：章节 + 标记，存 localStorage（刷新 / 退剧情再进都不丢）
   ② 章节出生点：按当前章节把人放到该去的地方（修复 MP.connected 导致的
      16 号楼出生不生效）
   ③ 顶部任务条：显示当前章节和下一步
   ④ 把现有「宿舍 → 老丁 → 牌局 → 记录本」接进状态机：
        记录放回 → 自动进入 runner（操场）章
   ⑤ 开发快捷按钮：下一章 / 重开（本地验收用，正式版会去掉）

   后面的 Todo1~5 全部往这个文件里加，不再往 lobby.js 里塞。
   ⚠ 不修改 lobby.js / track-bridge.js 的既有逻辑；只用它们留下的 DOM 和消息。
   ================================================================ */
// 立即执行函数：仅在 URL 带 ?story=1 时启用，对外暴露 window.Story 与 window.__storyState
(function () {
  'use strict';
  // 非剧情模式直接退出
  if (!/[?&]story=1\b/.test(location.search)) return;

  // 本地存档在 localStorage 中使用的键名
  var KEY = 'campusStoryV1';

  /* 章节表：id 顺序就是剧情顺序。 */
  var CHAPTERS = [
    { id: 'start',     no: '序章',   title: '夜色翻开第一页',
      place: '16 号楼 · 宿舍',
      task: '走进那间还亮着灯的宿舍，翻翻笔记本和手机——卷子的线索应该就在里面。',
      goal: '16 号楼 · 宿舍' },
    { id: 'guard',     no: '第一章', title: '二缺一的老丁',
      place: '南门保安室 · 深夜',
      task: '老丁在南门值班。想查丢失记录，先过他那一关：一局斗地主。',
      goal: '南门保安室 · 老丁' },
    { id: 'runner',    no: '第二章', title: '想拿卷子？先跑一圈',
      place: '西操场 · 跑步之星',
      task: '操场上那个捡到卷子的同学明天才肯给。想今天看，就得先在跑道上赢他。',
      goal: '西操场 · 跑步之星' },
    { id: 'senior',    no: '第三章', title: '学长，借张卡呗',
      place: '16 号楼 · 另一间宿舍',
      task: '计算机中心要刷卡。去 16 号楼另一间宿舍找学长——他是竞赛队的，手里有卡；他下午还帮冯老师搬过卷子。走到 16 号楼门口后按 F，或点击门口标记进入。',
      goal: '16 号楼 · 另一间宿舍' },
    { id: 'card',      no: '第四章', title: '打着手电找课表',
      place: '逸夫楼 · 305 教休室',
      task: '学长说卡落在逸夫楼 305 教休室——他下午帮冯老师整理卷子时落下的。走到逸夫楼门口按 F 或点击入口标记；进入后从楼梯间附近出发，沿走廊找 305，按 E 开门；走近办公桌按 E，拿校园卡并记住课程表。',
      goal: '逸夫楼 · 305 教休室' },
    { id: 'challenge', no: '第五章', title: '编译通过才给卷子',
      place: '计算机中心 · 机房',
      task: '卡和课表都拿到了。走到计算机中心门口按 F 或点击入口标记刷卡，进去后走到算法哥身边按 C 找他——他把阿凯的袋子收进了竞赛教室。',
      goal: '计算机中心 · 算法哥' },
    { id: 'final',     no: '终章',   title: '讲台上有个密封袋',
      place: '逸夫楼 · 306 教室',
      task: '课程表上写着冯国臣的教室。学长下午还帮他把一摞卷子搬去了 306——走到逸夫楼门口按 F 或点击入口标记，进入后沿走廊找 306，按 E 开门，在讲台找那个密封文件袋。',
      goal: '逸夫楼 · 306 教室' },
    { id: 'done',      no: '尾声',   title: '虚惊一场，明天照考',
      place: '校园故事 · 完',
      task: '卷子找到了，虚惊一场，明天的考试照常。西看台那个人，只能等考完再查。',
      goal: '已通关' }
  ];
  /* 支线任务表：flag 为完成标记名，title 为任务名（目前任务条未展示） */
  var SIDE_TASKS = [
    { flag: 'sideGuardLog', title: '核对夜间钥匙登记' },
    { flag: 'sideLibrary', title: '查冯老师的失物索引' },
    { flag: 'sideStand', title: '检查西看台的袋子线索' }
  ];
  // 按章节 id 查下标：输入 id，返回在 CHAPTERS 中的位置，找不到返回 0
  function chapterIndex(id) {
    for (var i = 0; i < CHAPTERS.length; i++) if (CHAPTERS[i].id === id) return i;
    return 0;
  }
  // 按章节 id 取章节对象（no/title/place/task/goal），找不到时回退到第一章
  function chapterInfo(id) { return CHAPTERS[chapterIndex(id)] || CHAPTERS[0]; }

  /* ---------------- StoryState ---------------- */
  // 读取存档：localStorage 中有合法存档（v === 1 且含 chapter）则补全 flags 后返回，否则返回全新的初始存档对象
  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (s && s.v === 1 && s.chapter) {
        s.flags = s.flags || {};
        return s;
      }
    } catch (e) { }
    return {
      v: 1, chapter: 'start', flags: {},
      startedAt: Date.now(), updatedAt: Date.now()
    };
  }
  // 保存当前 state 到 localStorage（顺带更新 updatedAt 时间戳），写入失败则忽略
  function save() {
    state.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { }
  }
  // 全局剧情状态 { v, chapter, flags, startedAt, updatedAt }，脚本启动时立即读取
  var state = load();

  /* ---------------- 小提示 ---------------- */
  // 屏幕底部弹出轻提示：输入文字 text 与显示毫秒数 ms（默认 2600），淡入后自动淡出并移除，无返回值
  function toast(text, ms) {
    var t = document.createElement('div');
    t.textContent = text;
    t.style.cssText = 'position:fixed;left:50%;bottom:120px;transform:translate(-50%,8px);z-index:99;' +
      'background:linear-gradient(180deg,rgba(22,30,42,.97),rgba(12,18,27,.97));' +
      'border:1px solid rgba(130,170,220,.4);border-left:3px solid #ffd76e;color:#eaf1f8;' +
      'padding:10px 18px;border-radius:10px;font:13px/1.7 "Microsoft YaHei",system-ui;' +
      'box-shadow:0 10px 30px rgba(0,0,0,.5);max-width:82vw;text-align:center;white-space:pre-line;' +
      'opacity:0;transition:opacity .22s ease,transform .22s ease';
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.style.opacity = '1'; t.style.transform = 'translate(-50%,0)'; });
    setTimeout(function () {
      t.style.opacity = '0'; t.style.transform = 'translate(-50%,8px)';
      setTimeout(function () { t.remove(); }, 260);
    }, ms || 2600);
  }

  /* ---------------- 顶部任务条 ---------------- */
  // 是否开发模式：URL 带 ?dev=1，或页面运行在本机 127.0.0.1 / localhost
  var DEV = /[?&]dev=1\b/.test(location.search) ||
    location.hostname === '127.0.0.1' || location.hostname === 'localhost';

  /* 剧情模式不需要联机大厅那套「剧情模式 · 单人游玩」横幅和「进入食堂/退出单机」
     按钮：它们正好压在画面顶部，会挡住老丁的头和问号。剧情自己的任务条已经
     把状态说清楚了。 */
  // 注入样式隐藏联机大厅状态条和「进入食堂 / 退出单机」按钮，避免遮挡剧情画面
  var hideStyle = document.createElement('style');
  hideStyle.textContent = '#mpStatus,#mpSoloCanteen,#mpSoloExit{display:none!important}';
  document.head.appendChild(hideStyle);

  // 创建左上角剧情任务条 #storyTaskPanel（标题、章节步数、任务文本、目标、支线列表、开发按钮），初始透明
  var panel = document.createElement('div');
  panel.id = 'storyTaskPanel';
  panel.style.cssText = 'position:fixed;left:14px;top:92px;z-index:82;max-width:min(370px,46vw);' +
    'padding:11px 14px 12px;border-radius:11px;background:linear-gradient(180deg,rgba(17,24,35,.95),rgba(10,15,23,.95));' +
    'border:1px solid rgba(130,170,220,.32);color:#dfe9f6;' +
    'font:12.5px/1.7 "Microsoft YaHei",system-ui;box-shadow:0 10px 28px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.04);' +
    'opacity:0;transform:translateY(-4px);transition:opacity .28s ease,transform .28s ease';
  panel.innerHTML =
    '<div style="display:flex;align-items:baseline;gap:8px">' +
      '<span id="storyTaskTitle" style="color:#ffd76e;font-weight:700;letter-spacing:.6px;font-size:13.5px"></span>' +
      '<span id="storyTaskStep" style="margin-left:auto;color:#6f8299;font-size:10.5px;white-space:nowrap"></span>' +
      '<button type="button" id="storyTaskToggle" aria-expanded="true" aria-label="展开或收起剧情任务" style="display:none;border:1px solid #63768a;border-radius:6px;background:#263446;color:#ffd76e;min-width:36px;min-height:36px">任务</button>' +
    '</div>' +
    '<div id="storyTaskText" style="margin-top:4px;color:#c9d7e8"></div>' +
    '<div id="storyTaskObj" style="margin-top:6px;padding-top:6px;border-top:1px dashed rgba(120,150,190,.22);color:#8fa6bf;font-size:11.5px"></div>' +
    '<div id="storySideList" style="margin-top:8px;padding-top:6px;border-top:1px dashed rgba(120,150,190,.22);white-space:pre-line;color:#a9c5d8;font-size:11.5px"></div>' +
    '<div id="storyDev" style="margin-top:8px;display:' + (DEV ? 'flex' : 'none') + ';gap:6px;align-items:center">' +
      '<button type="button" id="storyNext" style="padding:3px 9px;border:1px solid #4a5a70;border-radius:6px;background:rgba(40,54,72,.9);color:#cfe0f2;font:11.5px system-ui;cursor:pointer">下一章（开发）</button>' +
      '<button type="button" id="storyReset" style="padding:3px 9px;border:1px solid #4a5a70;border-radius:6px;background:transparent;color:#9fb0c4;font:11.5px system-ui;cursor:pointer">重开</button>' +
      '<button type="button" id="storyDevCard" style="padding:3px 9px;border:1px solid #4a5a70;border-radius:6px;background:transparent;color:#9fb0c4;font:11.5px system-ui;cursor:pointer">拿到卡（开发）</button>' +
      '<span style="color:#5f7186;font-size:10.5px">story.js · dev</span>' +
    '</div>';
  document.body.appendChild(panel);
  // 注入移动端任务条样式：窄屏下任务条收成「任务」按钮并让位给顶部时钟
  var mobileTaskStyle = document.createElement('style');
  mobileTaskStyle.textContent = '@media(max-width:700px){' +
    '#storyBar{left:auto!important;right:8px!important;top:calc(8px + env(safe-area-inset-top))!important;transform:none!important;padding:5px!important}' +
    '#storyBar b{display:none!important}#storyExit{min-height:40px!important}' +
    '#storyClock{top:calc(58px + env(safe-area-inset-top))!important;right:8px!important;padding:4px 8px!important}' +
    '#storyClock svg{width:36px!important;height:36px!important}' +
    '#storyTaskPanel{left:8px!important;right:92px!important;top:calc(8px + env(safe-area-inset-top))!important;max-width:none!important;padding:7px 8px!important;font-size:12px!important}' +
    '#storyTaskStep{display:none}#storyTaskToggle{display:block!important;margin-left:auto}' +
    '#storyTaskPanel.story-collapsed #storyTaskText,#storyTaskPanel.story-collapsed #storyTaskObj,#storyTaskPanel.story-collapsed #storySideList,#storyTaskPanel.story-collapsed #storyDev{display:none!important}' +
    '#storyTaskPanel:not(.story-collapsed){right:8px!important;top:calc(106px + env(safe-area-inset-top))!important;max-height:55dvh;overflow:auto}' +
    '.story-marker,.story-marker.sm-edge,#storyQuest,#storyQuest.sq-edge{min-width:44px!important;min-height:44px!important}' +
    '}';
  document.head.appendChild(mobileTaskStyle);
  // 窄屏下默认把任务条折叠成只显示「任务」按钮
  var taskToggle = document.getElementById('storyTaskToggle');
  if (window.matchMedia && matchMedia('(max-width:700px)').matches) panel.classList.add('story-collapsed');
  // 点击「任务」按钮：切换折叠状态并同步 aria-expanded
  taskToggle.onclick = function () {
    var collapsed = panel.classList.toggle('story-collapsed');
    taskToggle.setAttribute('aria-expanded', String(!collapsed));
  };
  // 下一帧让任务条淡入下滑就位
  requestAnimationFrame(function () { panel.style.opacity = '1'; panel.style.transform = 'translateY(0)'; });

  // 刷新任务条：按当前章节填写标题、任务文本、章节步数、目标，并同步 #storyBar 的地点文字；无输入无返回值
  function updateHud() {
    var info = chapterInfo(state.chapter);
    var i = chapterIndex(state.chapter);
    var t = document.getElementById('storyTaskTitle');
    var b = document.getElementById('storyTaskText');
    var s = document.getElementById('storyTaskStep');
    var o = document.getElementById('storyTaskObj');
    var label = info.no ? (info.no + ' · ' + info.title) : info.title;
    var task = info.task;
    var goal = info.goal || info.task;
    /* 跑赢阿凯但还没回去找他：任务条临时改成「回去找他」。 */
    if (state.chapter === 'runner' && state.flags.runnerWin && !state.flags.runnerTalked) {
      task = '你跑赢了阿凯。回跑道边找他，问问卷子到底在哪。';
      goal = '回跑道边 · 阿凯';
    }
    if (t) t.textContent = label;
    if (b) b.textContent = task;
    if (s) s.textContent = '第 ' + (i + 1) + ' / ' + CHAPTERS.length + ' 章';
    if (o) o.textContent = '目标：' + goal;
    var side = document.getElementById('storySideList');
    if (side) side.style.display = 'none';
    /* 顺手把剧情条上的地点也换成章节名，路上好认。 */
    var bar = document.querySelector('#storyBar b');
    if (bar) bar.textContent = '校园故事 · ' + label;
  }

  // 任务条闪动一次（先隐后显），提示内容刚更新
  function flashPanel() {
    panel.style.opacity = '0';
    panel.style.transform = 'translateY(-4px)';
    setTimeout(function () {
      panel.style.opacity = '1';
      panel.style.transform = 'translateY(0)';
    }, 60);
  }

  // 切换章节：输入章节 id 与可选备注 note；写存档、刷新任务条、闪动面板并播放章节标题卡（无 StoryUI 时退化为 toast）
  function setChapter(id, note) {
    var info = chapterInfo(id);
    if (state.chapter === id && !note) { updateHud(); return; }
    state.chapter = id;
    save();
    updateHud();
    flashPanel();
    if (window.StoryUI) window.StoryUI.chapterCard(info);
    else toast('剧情进度：' + (info.no || '') + ' · ' + info.title + (note ? '\n' + note : ''));
  }

  // 重置剧情：清除本地存档、章节卡已读标记及 URL 里的进度参数，然后刷新页面
  function reset() {
    try { localStorage.removeItem(KEY); } catch (e) { }
    try { localStorage.removeItem('dormStoryStart'); } catch (e) { }
    /* 章节卡按 session 去重；重开时把「已看过」也清掉，否则二周目看不到片头。 */
    try {
      for (var i = sessionStorage.length - 1; i >= 0; i--) {
        var k = sessionStorage.key(i);
        if (k && k.indexOf('campusStoryCardSeen:') === 0) sessionStorage.removeItem(k);
      }
    } catch (e) { }
    state = load();
    try {
      var clean = new URL(location.href);
      ['dormDone','guardWin','runnerWin','seniorDone'].forEach(function (key) { clean.searchParams.delete(key); });
      history.replaceState(null, '', clean.pathname + clean.search + clean.hash);
    } catch (e) { }
    location.reload();
  }

  // 开发按钮「下一章」：跳到下一章（已是末章则停在末章）并标注为本地跳章
  document.getElementById('storyNext').onclick = function () {
    var i = chapterIndex(state.chapter);
    setChapter(CHAPTERS[Math.min(CHAPTERS.length - 1, i + 1)].id, '（开发按钮：本地跳章）');
  };
  // 开发按钮「重开」：绑定到 reset
  document.getElementById('storyReset').onclick = reset;
  // 开发按钮「拿到卡」：直接把校园卡和课表标记为已获得并刷新任务条
  document.getElementById('storyDevCard').onclick = function () {
    state.flags.hasCard = true;
    state.flags.timetableRead = true;
    save();
    toast('开发：已拿到校园卡和课表');
    updateHud();
  };

  /* ---------------- 章节出生点 ----------------
     和 track-bridge / lobby 的 storySpot 同一套算法：找到楼南侧一块能站的地。
     剧情是单机（soloMode=true、MP.connected=false），所以这里**不能**看
     MP.connected，只看 MP.offlineSolo —— 这就是原来 16 号楼出生不生效的坑。 */
  // 按地点名查找地图区域：输入名称数组 names，返回 CAMPUS 中第一个匹配的区域；「操场」有多个时取中心 x 最小的西侧操场，找不到返回 null
  function zoneByNames(names) {
    if (typeof CAMPUS === 'undefined') return null;
    var found = [];
    for (var i = 0; i < CAMPUS.length; i++) {
      if (names.indexOf(CAMPUS[i][0]) >= 0) found.push(CAMPUS[i]);
    }
    if (!found.length) return null;
    /* 操场有两个：取中心 x 最小的那个（西侧蓝道，就是 /track/ 的样子）。 */
    if (names.indexOf('操场') >= 0) {
      var best = null, bx = 1e9;
      for (var j = 0; j < found.length; j++) {
        if (found[j][0] !== '操场') continue;
        var rr = zoneRect(found[j]);
        if (rr.x + rr.w / 2 < bx) { bx = rr.x + rr.w / 2; best = found[j]; }
      }
      if (best) return best;
    }
    for (var k = 0; k < found.length; k++) if (found[k][0] !== '操场') return found[k];
    return found[0];
  }

  // 在区域南侧找一块可站立的位置：输入区域 zone，按由近到远的偏移网格尝试，返回 {x, y}，找不到返回 null
  function spotNear(zone) {
    if (!zone || typeof zoneRect !== 'function') return null;
    var r = zoneRect(zone), cx = r.x + r.w / 2, y0 = r.y + r.h, spot = null;
    var dys = [24, 40, 56, 74, 96, 120], dxs = [0, 26, -26, 52, -52, 84, -84, 120, -120];
    for (var di = 0; di < dys.length && !spot; di++) {
      for (var xi = 0; xi < dxs.length; xi++) {
        var x = cx + dxs[xi], y = y0 + dys[di];
        if ((typeof blocked !== 'function' || !blocked(x, y)) &&
            (typeof canWalk !== 'function' || canWalk(x, y))) { spot = { x: x, y: y }; break; }
      }
    }
    return spot;
  }

  // 按章节决定出生位置：输入章节名，映射到对应建筑后用 spotNear 求门口落点，返回 {x, y} 或 null
  function spawnFor(chapter) {
    var names = {
      start: ['16宿舍楼'], guard: ['16宿舍楼'], runner: ['操场'],
      senior: ['16宿舍楼'], card: ['逸夫楼'], challenge: ['计算机中心'],
      final: ['逸夫楼'], done: ['16宿舍楼']
    }[chapter] || ['16宿舍楼'];
    var zone = zoneByNames(names);
    return spotNear(zone);
  }

  // 出生点轮询定时器：每 250ms 检查单机环境与玩家是否就绪，就绪后把玩家传送到章节出生点并停止轮询
  var spawned = false;
  var spawnTimer = setInterval(function () {
    if (spawned) return;
    if (!window.MP) return;
    if (!MP.offlineSolo) return;                  // 剧情必须是单机；未就绪就等
    if (typeof player === 'undefined') return;
    var spot = spawnFor(state.chapter);
    if (!spot) return;
    player.x = spot.x; player.y = spot.y; player.dir = 'down';
    if (MP.changeScene) MP.changeScene('story', spot.x, spot.y);
    spawned = true;
    clearInterval(spawnTimer);
    toast('已按章节出生：' + chapterInfo(state.chapter).title + '\n（16 号楼章出生在宿舍门口）');
  }, 250);

  /* ---------------- 现有剧情接进状态机 ---------------- */
  /* 宿舍回来：正常版 dorm3d 还没带 dormDone 参数，用它的开始时间兜底判断。 */
  // 兜底判断：本轮剧情开始后曾在宿舍停留超过 30 秒且仍停在序章，视为已从宿舍出来，进入第一章
  try {
    if (state.chapter === 'start') {
      var t0 = +localStorage.getItem('dormStoryStart') || 0;
      /* 必须是**这一轮剧情开始之后**才进的宿舍（t0 > startedAt），
         否则上一次游玩残留的时钟会把新开的故事直接跳到保安室章。 */
      if (t0 && t0 > (state.startedAt || 0) && Date.now() - t0 > 30000) {
        setChapter('guard', '（检测到已经从宿舍出来）');
      }
    }
  } catch (e) { }

  /* 从 3D 宿舍回来时带 ?dormDone=1 */
  // URL 带 dormDone=1：从 3D 宿舍回来，直接进入第一章并清理该参数
  if (/[?&]dormDone=1\b/.test(location.search)) {
    setChapter('guard');
    try {
      var u = new URL(location.href);
      u.searchParams.delete('dormDone');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (e) { }
  }

  /* 学长宿舍 3D 里谈完话回来：?seniorDone=1 */
  // URL 带 seniorDone=1：学长宿舍 3D 谈完话回来，标记已谈并进入「逸夫楼找卡」章
  if (/[?&]seniorDone=1\b/.test(location.search)) {
    state.flags.seniorTalked = true;
    save();
    setChapter('card', '学长说卡在逸夫楼 305');
    try {
      var su = new URL(location.href);
      su.searchParams.delete('seniorDone');
      history.replaceState(null, '', su.pathname + su.search + su.hash);
    } catch (e) { }
  }

  /* 牌局赢：ddz3d 会 postMessage('story-guard-win')；老版本会带 ?guardWin=1 回来。 */
  // 监听牌局 3D 页面的 postMessage：收到 story-guard-win 记为老丁牌局获胜并刷新章节
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin) return;
    if (e.data === 'story-guard-win') {
      state.flags.guardWin = true;
      save();
      setChapter('guard');
    }
  }, false);
  // 兼容旧版跳转：URL 带 guardWin=1 同样算牌局获胜
  if (/[?&]guardWin=1\b/.test(location.search)) {
    state.flags.guardWin = true;
    save();
    setChapter('guard');
  }

  /* 点「开启牌局」标一下；点「放回记录」= 第一章完成 → 操场。 */
  // 全局点击监听（捕获阶段）：点 #storyPlay 记 guardStarted；点 #storyPutBack 记为第一章完成并延时切到操场章
  document.addEventListener('click', function (e) {
    var id = e.target && e.target.id;
    if (id === 'storyPlay') {
      state.flags.guardStarted = true;
      save();
    } else if (id === 'storyPutBack') {
      state.flags.guardWin = true;
      state.flags.recordRead = true;
      save();
      setTimeout(function () { setChapter('runner'); }, 30);
    }
  }, true);
  // 记录本翻完事件：记为第一章完成并立即切到操场章
  document.addEventListener('story-record-finished', function () {
    state.flags.guardWin = true;
    state.flags.recordRead = true;
    save();
    setChapter('runner');
  });

  /* ================================================================
     Todo1 · 操场 NPC「田径队 · 阿凯」
     ----------------------------------------------------------------
     形象：橙色田径外套 + 红色运动发带 + 白跑鞋 + 胸口反光条
     站位：西操场南沿、跑步之星门西侧
     问号/箭头：通用 StoryNpc 系统（以后学长、算法哥直接复用）
     赛道：本地桩 /track/?story=runner，按钮回传 win / lose / quit
     ================================================================ */
  // 阿凯的调色板：橙色田径外套、深色运动长裤、白跑鞋，供 npcSprites 生成精灵
  var RUNNER_PAL = {
    skin:  '#e8b98f', skinD: '#c08a63', skinL: '#f7d2ad',
    hair:  '#241a15', hairL: '#453026', hairD: '#120c09',
    coat:  '#e2622c', coatD: '#a53e18', coatL: '#ff8a4a',   // 橙色田径外套
    pant:  '#222d40', pantD: '#141b28', pantL: '#36465e',   // 深色运动长裤
    shoe:  '#f2f2ee', shoeL: '#ffffff',                      // 白跑鞋
    pack:  '#e2622c', packD: '#a53e18', packL: '#ff8a4a'     // 不背包
  };
  // 生成阿凯精灵函数：基于通用 npcSprites 加绘红色发带和胸口白色反光条，并缓存；返回 function(dir, step) → canvas
  function makeRunnerSprite() {
    var base = null;
    try { base = npcSprites(RUNNER_PAL); } catch (e) { }
    var cache = Object.create(null);
    return function (dir, step) {
      var k = dir + '|' + step;
      if (cache[k]) return cache[k];
      if (!base) return null;
      var src = base(dir, step);
      var c = document.createElement('canvas');
      c.width = src.width; c.height = src.height;
      var g = c.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(src, 0, 0);
      var cx = (typeof CH_AX !== 'undefined') ? CH_AX : 9;
      /* 红色发带：额头那一行；右侧一像素白色小结。 */
      g.fillStyle = '#d63b2f'; g.fillRect(cx - 3, 3, 7, 1);
      g.fillStyle = '#ffffff'; g.fillRect(cx + 3, 3, 1, 1);
      /* 胸口的白色反光条，像田径外套。 */
      g.fillStyle = 'rgba(255,255,255,.88)';
      g.fillRect(cx - 2, 10, 5, 1);
      cache[k] = c;
      return c;
    };
  }
  // 阿凯精灵实例，全局复用
  var runnerSprite = makeRunnerSprite();

  /* ---- 通用剧情 NPC 标记（问号钉头 / 屏幕外箭头）---- */
  // 获取主游戏画布的位置矩形：返回 DOMRect，找不到画布返回 null
  function npcCanvasRect() {
    var cv = document.querySelector('#wrap canvas') || document.querySelector('canvas');
    return cv ? cv.getBoundingClientRect() : null;
  }
  // 注入 NPC 标记样式表（只注入一次）：问号气泡、屏幕边缘箭头、脉冲环及动画
  function ensureNpcStyle() {
    if (document.getElementById('storyNpcStyle')) return;
    var st = document.createElement('style');
    st.id = 'storyNpcStyle';
    st.textContent =
      '.story-marker{--sm:#ffd76e;--smb:rgba(28,22,12,.94);position:fixed;z-index:96;width:36px;height:36px;' +
        'padding:0;border:0;background:transparent;cursor:pointer;display:none;transform:translate(-50%,-100%)}' +
      '.story-marker .sm-bob{position:absolute;left:50%;bottom:2px;transform:translateX(-50%);display:block;' +
        'animation:smBob 1.1s ease-in-out infinite alternate}' +
      '.story-marker .sm-mark{display:flex;align-items:center;justify-content:center;width:30px;height:30px;' +
        'border-radius:50%;border:2px solid var(--sm);background:var(--smb);color:var(--sm);' +
        'font:700 19px/1 "Microsoft YaHei",system-ui;box-shadow:0 0 0 3px rgba(255,215,110,.12),0 4px 14px rgba(0,0,0,.55)}' +
      '.story-marker .sm-bob::after{content:"";position:absolute;left:50%;top:100%;transform:translateX(-50%);' +
        'border:6px solid transparent;border-top-color:var(--sm);filter:drop-shadow(0 2px 2px rgba(0,0,0,.4))}' +
      '.story-marker .sm-arrow{display:none;position:absolute;left:50%;top:50%;width:24px;height:24px;' +
        'filter:drop-shadow(0 2px 3px rgba(0,0,0,.55));transform-origin:50% 55%}' +
      '.story-marker .sm-arrow svg{display:block;width:100%;height:100%}' +
      '.story-marker .sm-arrow path{fill:none;stroke:var(--sm);stroke-width:3.4;stroke-linecap:round;stroke-linejoin:round}' +
      '.story-marker .sm-ring{position:absolute;inset:0;border-radius:50%;display:none;' +
        'border:2px solid rgba(255,215,110,.55);animation:smRing 1.5s ease-out infinite}' +
      '.story-marker.sm-edge{width:54px;height:54px;border-radius:50%;background:rgba(14,20,30,.78);' +
        'border:1.5px solid rgba(255,215,110,.55);transform:translate(-50%,-50%);' +
        'box-shadow:0 6px 20px rgba(0,0,0,.5),inset 0 0 18px rgba(255,215,110,.06)}' +
      '.story-marker.sm-edge .sm-bob{display:none}' +
      '.story-marker.sm-edge .sm-arrow{display:block;animation:smPulse 1.4s ease-in-out infinite}' +
      '.story-marker.sm-edge .sm-ring{display:block}' +
      '@keyframes smBob{from{transform:translate(-50%,0)}to{transform:translate(-50%,-7px)}}' +
      '@keyframes smRing{0%{transform:scale(.72);opacity:.9}100%{transform:scale(1.18);opacity:0}}' +
      '@keyframes smPulse{0%,100%{opacity:.82}50%{opacity:1}}';
    document.head.appendChild(st);
  }
  // 创建通用 NPC 标记按钮：cfg 含 name、x、y、enabled()、onTalk() 及可选 title/mark/headH/interactRadius；返回按钮元素，内部每 160ms 重算位置
  function makeMarker(cfg) {
    ensureNpcStyle();
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'story-marker';
    btn.title = cfg.title || ('和' + cfg.name + '说话');
    btn.innerHTML =
      '<span class="sm-bob"><span class="sm-mark">' + (cfg.mark || '?') + '</span></span>' +
      '<span class="sm-arrow"><svg viewBox="0 0 24 24" aria-hidden="true">' +
        '<path d="M9 4.6 L18.2 12 L9 19.4"/></svg></span>' +
      '<span class="sm-ring"></span>';
    document.body.appendChild(btn);
    var arrow = btn.querySelector('.sm-arrow');

    // 计算并更新标记的位置与显隐：对话/记录本/平台/抽屉打开或玩家未就绪时隐藏；目标在画面内时钉在头顶，出画时贴屏幕边缘并旋转箭头指向目标
    function place() {
      var show = cfg.enabled ? cfg.enabled() : true;
      if (!show || (window.StoryUI && StoryUI.isOpen && StoryUI.isOpen()) ||
          document.getElementById('recHead') ||
          (typeof CENTER !== 'undefined' && (CENTER.active || CENTER.plat))) {
        btn.style.display = 'none'; return;
      }
      if (typeof player === 'undefined') { btn.style.display = 'none'; return; }
      var r = npcCanvasRect(); if (!r) { btn.style.display = 'none'; return; }
      var cv = document.querySelector('#wrap canvas') || document.querySelector('canvas');
      var viewW = (typeof VIEW_W !== 'undefined') ? VIEW_W : 480;
      var cs = (cv && r.width ? r.width / viewW : 1) || 1;
      var z = (typeof zoom !== 'undefined') ? zoom : 1;
      var camX = (typeof CAMG !== 'undefined' && CAMG) ? CAMG.x
        : ((typeof cam !== 'undefined' && cam) ? cam.x : player.x - viewW / 2);
      var camY = (typeof CAMG !== 'undefined' && CAMG) ? CAMG.y
        : ((typeof cam !== 'undefined' && cam) ? cam.y : player.y - 135);
      var headH = (cfg.headH != null) ? cfg.headH : ((typeof CH_H !== 'undefined') ? CH_H : 30);
      var k = z * cs;
      var sx = r.left + (cfg.x - camX) * k;
      var sy = r.top + (cfg.y - headH - camY) * k;
      var fx = r.left + (cfg.x - camX) * k;
      var fy = r.top + (cfg.y - camY) * k;
      var halfW = 15 * k;
      var visible = (fx + halfW > r.left + 2) && (fx - halfW < r.right - 2) &&
                    (fy > r.top + 2) && (sy < r.bottom - 2);
      if (visible) {
        var qx = Math.max(r.left + 22, Math.min(r.right - 22, sx));
        var qy = Math.max(44, Math.min(window.innerHeight - 6, sy));
        btn.className = 'story-marker';
        btn.style.left = qx + 'px';
        btn.style.top = qy + 'px';
      } else {
        var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        var ux = sx - cx, uy = sy - cy, d = Math.hypot(ux, uy) || 1;
        ux /= d; uy /= d;
        var hw = Math.max(30, r.width / 2 - 46), hh = Math.max(30, r.height / 2 - 46);
        var t = Math.min(ux ? hw / Math.abs(ux) : 1e9, uy ? hh / Math.abs(uy) : 1e9);
        var bx = cx + ux * t, by = cy + uy * t;
        var ang = Math.atan2(uy, ux) * 180 / Math.PI;
        btn.className = 'story-marker sm-edge';
        btn.style.left = bx + 'px';
        btn.style.top = by + 'px';
        arrow.style.transform = 'translate(-50%,-50%) rotate(' + ang.toFixed(1) + 'deg)';
      }
      btn.style.display = 'block';
    }

    // 点击标记：边缘箭头只提示前进方向；距离超过 interactRadius（默认 100）提示走近；否则调用 cfg.onTalk() 触发交互
    btn.onclick = function (e) {
      e.preventDefault(); e.stopPropagation();
      // 画面边缘的箭头只承担导航作用；必须走到目标附近，
      // 并点目标头顶的标记，才会触发对话或进入地点。
      if (btn.classList.contains('sm-edge')) {
        toast('沿箭头前往' + cfg.name + '，到达后点击目标标记交互');
        return;
      }
      if (typeof player === 'undefined' ||
          Math.hypot(player.x - cfg.x, player.y - cfg.y) > (cfg.interactRadius || 100)) {
        toast('走近' + cfg.name + '，再点击目标标记交互');
        return;
      }
      cfg.onTalk();
    };
    // 定时（160ms）刷新标记位置
    setInterval(place, 160);
    place();
    return btn;
  }

  // 找阿凯的站位：在操场南沿按偏移网格找可走点，返回 {x, y}；无区域数据时用默认坐标 {x: 495, y: 938}
  function findRunnerSpot() {
    var zone = zoneByNames(['操场']);
    if (!zone || typeof zoneRect !== 'function') return { x: 495, y: 938 };
    var r = zoneRect(zone), y0 = r.y + r.h, cx = r.x + r.w / 2;
    var dxs = [-130, 130, -160, 160, -100, 100, 0];
    var dys = [24, 40, 56, 74, 96, 120];
    for (var di = 0; di < dys.length; di++) {
      for (var xi = 0; xi < dxs.length; xi++) {
        var x = cx + dxs[xi], y = y0 + dys[di];
        if ((typeof blocked !== 'function' || !blocked(x, y)) &&
            (typeof canWalk !== 'function' || canWalk(x, y))) return { x: x, y: y };
      }
    }
    return { x: cx - 130, y: y0 + 56 };
  }
  // 阿凯在地图上的固定坐标
  var RUNNER_POS = findRunnerSpot();

  // 生成阿凯立绘：经 StoryUI.portraitFromSprite 转换，失败返回 null
  function runnerPortrait() {
    try { return window.StoryUI ? StoryUI.portraitFromSprite(runnerSprite) : null; } catch (e) { return null; }
  }
  // 构造阿凯的一句台词对象：输入文本 text 与可选额外字段 extra，返回 { who, name, tag, text, ... }
  function runnerLine(text, extra) {
    var o = { who: 'npc', name: '田径队 · 阿凯', tag: '西操场 · 跑道边', text: text };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }
  // 阿凯在已谈过后的闲聊：按当前章节选择不同台词，无返回值
  function runnerAfterTalk() {
    if (!window.StoryUI) return;
    var lines;
    if (state.chapter === 'senior') {
      lines = [
        runnerLine('计算机中心要刷卡。先去 16 号楼另一间宿舍找学长。'),
        runnerLine('他是竞赛队的，手里有卡。'),
        { who: 'you', text: '知道了。' }
      ];
    } else if (state.chapter === 'card' || state.chapter === 'challenge') {
      lines = [
        runnerLine('卡在逸夫楼 305 教休室。今晚那边灯全灭，手电带好。'),
        runnerLine('算法哥要是问起来，就说我让你去的。'),
        { who: 'you', text: '……你面子挺大。' },
        runnerLine('那当然。')
      ];
    } else if (state.chapter === 'final' || state.chapter === 'done') {
      lines = [
        runnerLine('卷子找到了？行啊。'),
        runnerLine('下次跑步再叫我，我让你半圈。'),
        { who: 'you', text: '……先记着。' }
      ];
    } else {
      lines = [runnerLine('我这儿还练着呢，有事快说。')];
    }
    window.StoryUI.talk(lines, {
      npcPortrait: runnerPortrait(),
      npcName: '田径队 · 阿凯',
      tag: '西操场 · 跑道边',
      playerName: '我'
    }).then(function () { });
  }
  // 阿凯首次对话：确认袋子下落并给出「明天再来 / 上跑道」选项；选「上跑道」则打开跑道小游戏（此时尚不推进章节）
  function runnerTalk() {
    if (!window.StoryUI) return;
    if (state.flags.runnerTalked) { runnerAfterTalk(); return; }
    if (state.flags.runnerWin) { runnerSecondTalk(); return; }
    var lines = [
      runnerLine('哎哎，别踩线——我这儿正压腿呢。'),
      { who: 'you', text: '同学，打听一下——你今天在操场边有没有捡到一个牛皮纸袋？' },
      runnerLine('捡到了啊。牛皮纸的，封口还盖着章。怎么，是你的？'),
      { who: 'you', text: '算是吧。里面是明天要用的月考试卷。' },
      runnerLine('哟，卷子？那更得还了。不过我现在没带身上。'),
      { who: 'you', text: '那袋子现在在哪儿？' },
      runnerLine('在……反正丢不了。明天给你吧。我今天这组还没跑完，教练一会儿来查。'),
      { who: 'you', text: '我们今天就想看。' },
      runnerLine('今天？……行啊，那你先跑赢我。'),
      { who: 'you', text: '跑赢你？' },
      runnerLine('就一圈。你赢了我，我现在就去给你拿；输了，明天操场见。', {
        choices: [
          { label: '明天再来', value: 'cancel' },
          { label: '上跑道', value: 'race', primary: true }
        ]
      })
    ];
    window.StoryUI.talk(lines, {
      npcPortrait: runnerPortrait(),
      npcName: '田径队 · 阿凯',
      tag: '西操场 · 跑道边',
      playerName: '我'
    }).then(function (v) {
      if (v !== 'race') return;
      try {
        if (window.trackGate && trackGate.openStory) trackGate.openStory();
        else if (window.trackGate) trackGate.open();
      } catch (e) { }
      toast('跑道已就位 · 赢下这一圈');
    });
  }
  // 跑赢后的第二次对话：阿凯坦白袋子落在计算机中心；未取消时标记 runnerTalked 并把章节推进到 senior
  function runnerSecondTalk() {
    if (!window.StoryUI) return;
    var lines = [
      runnerLine('行啊……没看出来，你跑得挺快。'),
      { who: 'you', text: '现在能去拿了吧？' },
      runnerLine('走，我去更衣室拿包。'),
      { who: 'narr', text: '阿凯走了两步，突然停住，回头看了一眼自己的包。' },
      runnerLine('……坏了。'),
      { who: 'you', text: '又怎么了？' },
      runnerLine('我下午去计算机中心借器材，把袋子顺手放靠窗那排桌子上了。跑完这圈才想起来——根本没带回来。'),
      { who: 'you', text: '袋子里是什么，你看过吗？' },
      runnerLine('没看。封口有章，我以为是哪个老师的资料。操场上当时还有个差不多的袋子，我就随手拿了一个。'),
      { who: 'you', text: '你确定在计算机中心？' },
      runnerLine('确定。靠窗，旁边有个戴眼镜的哥们一直敲键盘——算法哥，他应该看见过。'),
      { who: 'you', text: '……你最好没骗我。' },
      runnerLine('我骗你干嘛？快去，别让他把桌子收拾了。')
    ];
    window.StoryUI.talk(lines, {
      npcPortrait: runnerPortrait(),
      npcName: '田径队 · 阿凯',
      tag: '西操场 · 跑道边',
      playerName: '我'
    }).then(function (v) {
      if (v === 'cancel') return;
      state.flags.runnerTalked = true;
      save();
      setChapter('senior', '线索指向计算机中心');
    });
  }

  /* 阿凯的精灵挂进地图道具表，参与 baseY 遮挡；每 220ms 换待机帧/面向玩家。 */
  // 注册阿凯：把精灵挂进地图道具表 props（参与 y 排序遮挡），并创建问号标记；返回 { prop, marker }
  var runnerNpc = (function () {
    var prop = null;
    try {
      var img = runnerSprite('down', IDLE_BASE);
      if (img) {
        prop = { img: img, ax: CH_AX, ay: CH_AY,
                 x: RUNNER_POS.x, y: RUNNER_POS.y, baseY: RUNNER_POS.y, ch: 1 };
        props.push(prop);
      }
    } catch (e) { }
    var idle = 0;
    // 阿凯待机动画：每 220ms 更新一帧，玩家在 170 像素内时面向玩家，否则朝下
    setInterval(function () {
      if (!prop || typeof player === 'undefined') return;
      idle += 0.22;
      var dx = player.x - RUNNER_POS.x, dy = player.y - RUNNER_POS.y;
      var near = Math.hypot(dx, dy) < 170;
      var dir = near
        ? (Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'up' : 'down'))
        : 'down';
      var step = IDLE_BASE + (((idle * IDLE_HZ) | 0) & (IDLE_FRAMES - 1));
      var im = runnerSprite(dir, step);
      if (im) prop.img = im;
    }, 220);
    // 阿凯的交互标记：只在 runner 章且尚未谈完时显示，点击触发 runnerTalk
    var marker = makeMarker({
      name: '阿凯',
      x: RUNNER_POS.x, y: RUNNER_POS.y,
      enabled: function () { return state.chapter === 'runner' && !state.flags.runnerTalked; },
      onTalk: function () { runnerTalk(); }
    });
    return { prop: prop, marker: marker };
  })();

  /* 跑道桩回传：赢 / 输 / 退出。 */
  // 监听跑道小游戏回传：赢 → 记 runnerWin 并提示回去找阿凯；输/退出 → 关闭跑道并给提示
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin) return;
    var d = e.data;
    if (d === 'story-runner-win') {
      state.flags.runnerWin = true;
      save();
      try { if (window.trackGate && trackGate.close) trackGate.close(); } catch (err) { }
      updateHud();
      toast('你跑赢了阿凯 · 回去找他');
    } else if (d === 'story-runner-lose') {
      try { if (window.trackGate && trackGate.close) trackGate.close(); } catch (err) { }
      toast('差一点 · 再去找阿凯跑一次');
    } else if (d === 'story-runner-quit') {
      try { if (window.trackGate && trackGate.close) trackGate.close(); } catch (err) { }
    }
  }, false);
  // 兼容 URL 参数 runnerWin=1：直接记为跑赢并清理该参数
  if (/[?&]runnerWin=1\b/.test(location.search)) {
    state.flags.runnerWin = true;
    save();
    try {
      var ru = new URL(location.href);
      ru.searchParams.delete('runnerWin');
      history.replaceState(null, '', ru.pathname + ru.search + ru.hash);
    } catch (e) { }
  }

  /* ================================================================
     Todo2 · 16 号楼「另一间宿舍」+ 学长 · 周航
     ================================================================ */
  // 学长周航的调色板：深蓝连帽衫、电脑包与眼镜等配色
  var SENIOR_PAL = {
    skin:  '#e7b995', skinD: '#bd8a67', skinL: '#f6d4b2',
    hair:  '#1c1a1f', hairL: '#38333d', hairD: '#0d0c10',
    coat:  '#2f4f6f', coatD: '#1c3348', coatL: '#456c91',   // 深蓝连帽衫
    pant:  '#252b35', pantD: '#161a21', pantL: '#3a4453',
    shoe:  '#1b1e24', shoeL: '#333944',
    pack:  '#3a4a5c', packD: '#26323f', packL: '#516579',   // 电脑包
    glasses: '#0f1114'
  };
  // 学长精灵函数（由 npcSprites 生成），生成失败时为 null
  var seniorSprite = null;
  try { seniorSprite = npcSprites(SENIOR_PAL); } catch (e) { }

  // 绘制「学长宿舍」门口招牌图：无输入，返回 120×112 的 canvas（青色招牌、文字与门柱）
  function seniorGateSprite() {
    var c = document.createElement('canvas');
    c.width = 120; c.height = 112;
    var g = c.getContext('2d');
    g.fillStyle = 'rgba(14,18,28,0.22)';
    g.beginPath(); g.ellipse(60, 104, 44, 6, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#39404d'; g.fillRect(16, 34, 9, 68); g.fillRect(95, 34, 9, 68);
    g.fillStyle = '#565d69'; g.fillRect(16, 34, 3, 68);
    g.fillStyle = '#1f6f6a'; g.fillRect(8, 12, 104, 28);
    g.fillStyle = '#2c8f88'; g.fillRect(8, 12, 104, 4);
    g.fillStyle = '#ffffff';
    g.font = "bold 14px 'Microsoft YaHei', system-ui, sans-serif";
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('学长宿舍', 60, 27);
    g.fillStyle = '#ffd76e'; g.beginPath(); g.arc(60, 74, 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.fillRect(8, 101, 104, 3);
    return c;
  }
  // 找学长宿舍门口站位：在 16 号宿舍楼南侧按偏移网格找可走点，返回 {x, y}；无数据时用默认坐标 {x: 3374, y: 333}
  function findSeniorGateSpot() {
    var zone = zoneByNames(['16宿舍楼']);
    if (!zone || typeof zoneRect !== 'function') return { x: 3374, y: 333 };
    var r = zoneRect(zone), cx = r.x + r.w / 2, y0 = r.y + r.h;
    var dxs = [130, -130, 150, -150, 110, -110, 170, -170];
    var dys = [24, 40, 56, 74, 96];
    for (var di = 0; di < dys.length; di++) {
      for (var xi = 0; xi < dxs.length; xi++) {
        var x = cx + dxs[xi], y = y0 + dys[di];
        if ((typeof blocked !== 'function' || !blocked(x, y)) &&
            (typeof canWalk !== 'function' || canWalk(x, y))) return { x: x, y: y };
      }
    }
    return { x: cx + 130, y: y0 + 24 };
  }
  // 学长宿舍门口在地图上的坐标
  var SENIOR_POS = findSeniorGateSpot();
  // 把学长宿舍招牌作为地图道具加入 props，参与遮挡
  try {
    var _sg = seniorGateSprite();
    if (_sg) props.push({ img: _sg, ax: _sg.width / 2, ay: _sg.height - 5,
                          x: SENIOR_POS.x, y: SENIOR_POS.y, baseY: SENIOR_POS.y });
  } catch (e) { }

  // 生成学长立绘：经 StoryUI.portraitFromSprite 转换，失败返回 null
  function seniorPortrait() {
    try { return window.StoryUI ? StoryUI.portraitFromSprite(seniorSprite) : null; } catch (e) { return null; }
  }
  // 构造学长的一句台词对象：输入文本 text 与可选额外字段 extra，返回 { who, name, tag, text, ... }
  function seniorLine(text, extra) {
    var o = { who: 'npc', name: '学长 · 周航', tag: '16 号楼 · 另一间宿舍', text: text };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }
  // 学长对话：交代校园卡落在逸夫楼 305、冯老师把卷子搬去 306；未取消时标记 seniorTalked 并进入 card 章
  function seniorTalk() {
    if (!window.StoryUI) return;
    if (state.flags.seniorTalked) return;
    var lines = [
      { who: 'you', text: '学长，能借一下计算机中心的卡吗？' },
      seniorLine('计算机中心？今晚那边也上锁了。'),
      { who: 'you', text: '我们要进去拿个东西，很急。' },
      seniorLine('卡我有。不过不在身上。'),
      { who: 'you', text: '在哪儿？' },
      seniorLine('下午我在逸夫楼 305 帮冯老师搬卷子，卡可能落办公桌上了。'),
      { who: 'you', text: '逸夫楼？' },
      seniorLine('嗯。今晚配电检修，走廊灯全灭。你有手电吗？'),
      { who: 'you', text: '有。' },
      seniorLine('那就行。305 是冯老师的教休室，桌上有他的课表，别弄乱。'),
      { who: 'you', text: '你下午帮冯老师搬卷子？' },
      seniorLine('搬了一摞去 306。他说是明天要用的。'),
      { who: 'you', text: '……明天要用的？' },
      seniorLine('嗯。我没多问。'),
      { who: 'you', text: '好，我去拿卡。' }
    ];
    window.StoryUI.talk(lines, {
      npcPortrait: seniorPortrait(),
      npcName: '学长 · 周航',
      tag: '16 号楼 · 另一间宿舍',
      playerName: '我'
    }).then(function (v) {
      if (v === 'cancel') return;
      state.flags.seniorTalked = true;
      save();
      setChapter('card', '学长说卡在逸夫楼 305');
    });
  }
  /* 学长在 3D 宿舍里：点问号或按 F 都直接进那间屋子，不再在平面图上对话。 */
  // 进入学长宿舍 3D 房间：只在 senior 章且尚未谈过时跳转到 /dorm3d/senior/ 页面
  function openSeniorRoom() {
    if (state.chapter !== 'senior' || state.flags.seniorTalked) return;
    window.location.href = '/dorm3d/senior/index.html?story=1&room=senior&v=20261127-stick3';
  }
  // 学长宿舍门口标记：senior 章且未谈过时显示，点击即调用 openSeniorRoom 进入 3D 房间
  var seniorMarker = makeMarker({
    name: '学长',
    x: SENIOR_POS.x, y: SENIOR_POS.y,
    headH: 100, title: '走到门口按 F 或点击标记进入学长宿舍',
    enabled: function () { return state.chapter === 'senior' && !state.flags.seniorTalked; },
    onTalk: openSeniorRoom
  });

  /* 站在学长宿舍门口按 F 也能进 3D 房间，和点问号等价。 */
  // 键盘 F 键监听（捕获阶段）：在学长宿舍门口 95 像素内且处于 senior 章时，直接进入学长宿舍
  document.addEventListener('keydown', function (e) {
    if (e.isComposing || e.keyCode === 229 || e.repeat) return;
    if ((e.key || '').toLowerCase() !== 'f') return;
    if (state.chapter !== 'senior' || state.flags.seniorTalked) return;
    if (typeof player === 'undefined') return;
    if (Math.hypot(player.x - SENIOR_POS.x, player.y - SENIOR_POS.y) > 95) return;
    e.preventDefault(); e.stopImmediatePropagation();
    openSeniorRoom();
  }, true);

  /* ================================================================
     Todo3/Todo4 · 计算机中心刷卡 + 算法哥 + 挑战桩
     ================================================================ */
  // 生成算法哥立绘：用 alguySprite 经 StoryUI 转换，失败返回 null
  function algPortrait() {
    try { return window.StoryUI && typeof alguySprite !== 'undefined' ? StoryUI.portraitFromSprite(alguySprite) : null; } catch (e) { return null; }
  }
  // 构造算法哥的一句台词对象：输入文本 text 与可选额外字段 extra，返回 { who, name, tag, text, ... }
  function algLine(text, extra) {
    var o = { who: 'npc', name: '算法哥', tag: '计算机中心 · 机房', text: text };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }
  // 打开剧情内嵌抽屉：输入页面地址 url，在 #ctrP 中显示 #ctrF iframe 并加载该地址；缺少容器时整页跳转
  function openStoryDrawer(url) {
    var p = document.getElementById('ctrP'), f = document.getElementById('ctrF');
    if (!p || !f) { window.location.href = url; return; }
    f.setAttribute('src', url);
    p.hidden = false;
    if (typeof CENTER !== 'undefined') CENTER.plat = true;
    if (typeof ctrBindFrameEsc === 'function') ctrBindFrameEsc();
    try { f.contentWindow.focus(); } catch (e) { }
  }
  // 关闭剧情内嵌抽屉：优先调用 ctrClosePlatform()，否则隐藏 #ctrP、清空 iframe 并复位 CENTER.plat
  function closeStoryDrawer() {
    if (typeof ctrClosePlatform === 'function') ctrClosePlatform();
    else {
      var p = document.getElementById('ctrP');
      if (p) p.hidden = true;
      var f = document.getElementById('ctrF');
      if (f) f.setAttribute('src', 'about:blank');
      if (typeof CENTER !== 'undefined') CENTER.plat = false;
    }
  }
  // 把算法挑战页（agent-stub）打开到抽屉中，并提示「排位赛 · 最后一题」
  function openChallengeStub() {
    openStoryDrawer('/dorm3d/agent-stub/index.html?v=' + Date.now());
    toast('排位赛 · 最后一题');
  }
  // 算法哥首次对话：说明袋子在竞赛教室、要先 AC 一题；选「接受挑战」则打开挑战页
  function openAlgTalk() {
    if (!window.StoryUI) return;
    var lines = [
      { who: 'you', text: '算法哥，阿凯说卷子在你这儿。' },
      algLine('阿凯？那个跑得很快的？他下午落了个袋子上来。'),
      { who: 'you', text: '对，就是那个牛皮纸袋。' },
      algLine('袋子我放竞赛教室了。今晚最后一场排位，榜一还空着——比赛没结束，门不能开。'),
      { who: 'you', text: '那怎么办？' },
      algLine('简单。你把这道题 AC 了，榜一就是你的。比赛一结束，我就去把袋子拿出来。'),
      { who: 'you', text: '……行，我试试。', choices: [
        { label: '再想想', value: 'cancel' },
        { label: '接受挑战', value: 'go', primary: true }
      ] }
    ];
    window.StoryUI.talk(lines, {
      npcPortrait: algPortrait(),
      npcName: '算法哥',
      tag: '计算机中心 · 机房',
      playerName: '我'
    }).then(function (v) {
      if (v === 'go') openChallengeStub();
    });
  }
  // 挑战获胜后的算法哥对话：拿到英语卷并推断高数卷在 306；结束后标记 hasEnglishPaper 并进入 final 章
  function openAlgFinalTalk() {
    if (!window.StoryUI) return;
    var lines = [
      algLine('AC 了。榜一，比赛结束。'),
      { who: 'narr', text: '算法哥起身去了隔壁竞赛教室。' },
      algLine('给。阿凯的袋子，我没动过。'),
      { who: 'you', text: '……这上面写的是 25 年英语卷。' },
      algLine('英语？那可能拿错了。阿凯那小子，东西从来不看清。'),
      { who: 'you', text: '等等……课程表上，冯国臣的教室是 306。' },
      algLine('306？冯老师下午好像搬了一摞卷子过去。'),
      { who: 'you', text: '我知道了。' }
    ];
    window.StoryUI.talk(lines, {
      npcPortrait: algPortrait(),
      npcName: '算法哥',
      tag: '计算机中心 · 机房',
      playerName: '我'
    }).then(function () {
      state.flags.hasEnglishPaper = true;
      save();
      setChapter('final', '英语卷不是高数卷');
    });
  }
  // 算法哥在挑战通关后的再次对话：按是否已拿到英语卷给出不同台词
  function openAlgAfterTalk() {
    if (!window.StoryUI) return;
    var lines;
    if (state.flags.hasEnglishPaper || state.chapter === 'final' || state.chapter === 'done') {
      lines = [
        algLine('英语卷在阿凯袋子里，数学卷你不是已经知道在 306 了吗？'),
        { who: 'you', text: '……对，我再去一趟逸夫楼。' }
      ];
    } else {
      lines = [algLine('机房今晚只对比赛开放。')];
    }
    window.StoryUI.talk(lines, {
      npcPortrait: algPortrait(),
      npcName: '算法哥',
      tag: '计算机中心 · 机房',
      playerName: '我'
    }).then(function () { });
  }

  /* 剧情模式下，计算机中心的门口提示改成“刷卡”。 */
  // 剧情模式下把计算机中心的入口提示改写成「刷卡」
  try {
    if (typeof ROOMS !== 'undefined' && ROOMS.center) {
      ROOMS.center.enterTip = '按 F 刷卡进入计算机中心';
      ROOMS.center.enterBubble = '<b>F</b> 刷卡进入计算机中心';
    }
  } catch (e) { }

  /* F：没卡就只弹“请刷卡”，不进门。 */
  // 键盘 F 键监听（捕获阶段）：在计算机中心门口且没有校园卡时拦截进入并提示刷卡；有卡则不拦截
  document.addEventListener('keydown', function (e) {
    if (e.isComposing || e.keyCode === 229 || e.repeat) return;
    if ((e.key || '').toLowerCase() !== 'f') return;
    if (window.StoryUI && StoryUI.isOpen && StoryUI.isOpen()) return;
    var R = null;
    try { R = roomAt(); } catch (err) { }
    if (!R || R.key !== 'center') return;
    if (state.flags.hasCard) return;
    e.preventDefault(); e.stopImmediatePropagation();
    toast('请刷卡 · 计算机中心夜间门禁');
    setTimeout(function () { toast('没有卡？去 16 号楼另一间宿舍找学长。'); }, 1500);
  }, true);

  /* C：在计算机中心里拦截算法哥，不让它直接开刷题平台。 */
  // 键盘 C 键监听（捕获阶段）：在计算机中心内拦截算法哥交互，按章节触发首次对话、后续对话或提示
  document.addEventListener('keydown', function (e) {
    if (e.isComposing || e.keyCode === 229 || e.repeat) return;
    if ((e.key || '').toLowerCase() !== 'c') return;
    if (typeof CENTER === 'undefined' || !CENTER.active || !CENTER.room || CENTER.room.key !== 'center') return;
    if (!CENTER.nearNpc) return;
    if (window.StoryUI && StoryUI.isOpen && StoryUI.isOpen()) return;
    if (state.chapter === 'challenge' && !state.flags.challengeWin) {
      e.preventDefault(); e.stopImmediatePropagation(); openAlgTalk(); return;
    }
    if (state.chapter === 'final' || state.chapter === 'done' || state.flags.challengeWin) {
      e.preventDefault(); e.stopImmediatePropagation(); openAlgAfterTalk(); return;
    }
    e.preventDefault(); e.stopImmediatePropagation();
    toast('算法哥：机房今晚只对比赛开放。');
  }, true);

  /* 挑战桩回传。 */
  // 监听挑战页回传：story-challenge-win → 关抽屉、记 challengeWin 并播放算法哥结局对话；story-challenge-quit → 只关抽屉
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin) return;
    var d = e.data;
    if (d === 'story-challenge-win') {
      closeStoryDrawer();
      state.flags.challengeWin = true;
      save();
      openAlgFinalTalk();
    } else if (d === 'story-challenge-quit') {
      closeStoryDrawer();
    }
  }, false);

  // 弹出结局面板（调用 StoryUI.ending），出错则忽略
  function showEnding() {
    try { if (window.StoryUI && StoryUI.ending) StoryUI.ending(); } catch (e) { }
  }

  /* 逸夫楼 305 / 306（真 3D 摸黑场景）回传。 */
  // 监听逸夫楼 3D 场景回传：story-yifu-done → 获得卡和课表并进入 challenge 章；story-final-win → 找到高数卷、进入 done 章，3.3 秒后弹结局
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin) return;
    var d = e.data;
    if (d === 'story-yifu-done') {
      state.flags.hasCard = true;
      state.flags.timetableRead = true;
      save();
      try { if (window.__storyClose3D) window.__storyClose3D(); } catch (err) { }
      setChapter('challenge', '卡和课表都拿到了');
    } else if (d === 'story-final-win') {
      state.flags.hasMathPaper = true;
      save();
      try { if (window.__storyClose3D) window.__storyClose3D(); } catch (err) { }
      setChapter('done', '高数卷找到了');
      setTimeout(function () { showEnding(); }, 3300);
    }
  }, false);

  /* ================================================================
     楼门口的地点指引：逸夫楼 / 计算机中心
     ----------------------------------------------------------------
     不是 NPC，所以用「入」而不是「?」；离得远只提示，走到门口再按 F。
     ================================================================ */
  // 逸夫楼门口坐标：取该区域南侧可走点，无数据时用默认坐标 {x: 3856, y: 1840}
  var YIFU_POS = (function () {
    var z = zoneByNames(['逸夫楼']);
    var s = z ? spotNear(z) : null;
    return s || { x: 3856, y: 1840 };
  })();
  // 计算机中心门口坐标：取该区域南侧可走点，无数据时用默认坐标 {x: 1446, y: 1230}
  var CTR_POS = (function () {
    var z = zoneByNames(['计算机中心']);
    var s = z ? spotNear(z) : null;
    return s || { x: 1446, y: 1230 };
  })();
  // 判断玩家是否靠近某点：输入坐标点 p 与半径 r（默认 150），返回布尔值；玩家未就绪时返回 false
  function nearPos(p, r) {
    try { return Math.hypot(player.x - p.x, player.y - p.y) < (r || 150); } catch (e) { return false; }
  }
  // 16 号宿舍楼门口坐标
  var DORM_POS = spotNear(zoneByNames(['16宿舍楼'])) || { x: 3374, y: 333 };
  // 16 号楼宿舍入口标记：只在序章显示，靠近后点击跳转到 3D 宿舍 /dorm3d/index.html
  makeMarker({
    name: '16 号楼宿舍', mark: '入', title: '进入宿舍，开始调查',
    x: DORM_POS.x, y: DORM_POS.y, headH: 74,
    enabled: function () { return state.chapter === 'start'; },
    onTalk: function () {
      if (!nearPos(DORM_POS, 150)) { toast('走近 16 号楼宿舍门口'); return; }
      location.href = '/dorm3d/index.html?v=20261127-replay';
    }
  });
  // 支线对话处理：输入完成标记名 flag 与台词数组 lines；未完成时弹出对话，非取消则写入标记、存档、刷新任务条并提示
  function sideTalk(flag, lines) {
    if (state.flags[flag] || !window.StoryUI) return;
    StoryUI.talk(lines, { playerName: '我' }).then(function (result) {
      if (result === 'cancel') return;
      state.flags[flag] = true;
      save(); updateHud();
      toast('支线线索已记下');
    });
  }
  // 三个支线标记的坐标：保安室钥匙登记（固定）、图书馆失物索引（自动找点）、西看台线索（阿凯位西侧）
  var SIDE_GUARD_POS = { x: 1750, y: 2350 };
  var SIDE_LIBRARY_POS = spotNear(zoneByNames(['图书馆'])) || { x: 3280, y: 1480 };
  var SIDE_STAND_POS = { x: RUNNER_POS.x - 90, y: RUNNER_POS.y };
  // 支线标记：保安室夜间钥匙登记（enabled 目前恒为 false，不显示）
  makeMarker({
    name: '夜间钥匙登记', mark: '查', title: '支线：核对保安室夜间钥匙登记',
    x: SIDE_GUARD_POS.x, y: SIDE_GUARD_POS.y,
    enabled: function () { return false; },
    onTalk: function () { sideTalk('sideGuardLog', [
      { who: 'you', tag: '心里想', text: '记录里的 302 钥匙牌是冯老师两天前报失的。丢钥匙不等于丢卷子。' },
      { who: 'you', tag: '心里想', text: '夜间门窗没有撬动痕迹。先把“被偷”当成待证实的说法。' }
    ]); }
  });
  // 支线标记：图书馆失物索引（enabled 目前恒为 false，不显示）
  makeMarker({
    name: '图书馆失物索引', mark: '查', title: '支线：查冯老师的失物索引',
    x: SIDE_LIBRARY_POS.x, y: SIDE_LIBRARY_POS.y,
    enabled: function () { return false; },
    onTalk: function () { sideTalk('sideLibrary', [
      { who: 'you', tag: '心里想', text: '失物索引里，冯国臣的水杯、书和公文包都有“后来在原教室找到”的记录。' },
      { who: 'you', tag: '心里想', text: '这次也可能是随手放错。拿到课程表后，得回头核对他最后一节课的教室。' }
    ]); }
  });
  // 支线标记：西看台袋子线索（enabled 目前恒为 false，不显示）
  makeMarker({
    name: '西看台线索', mark: '查', title: '支线：检查西看台的袋子线索',
    x: SIDE_STAND_POS.x, y: SIDE_STAND_POS.y,
    enabled: function () { return false; },
    onTalk: function () { sideTalk('sideStand', [
      { who: 'you', tag: '心里想', text: '看台边的登记贴纸只写着“旧资料”，没有这次月考的科目。' },
      { who: 'you', tag: '心里想', text: '阿凯捡到的袋子只是线索，不能单凭封口就认定它是高数卷。' }
    ]); }
  });
  // 逸夫楼入口标记：card / final 章显示，靠近后点击调用 openYifuDark() 进入摸黑 3D 场景
  makeMarker({
    name: '逸夫楼', mark: '入', title: '前往逸夫楼',
    x: YIFU_POS.x, y: YIFU_POS.y, headH: 80,
    enabled: function () { return state.chapter === 'card' || state.chapter === 'final'; },
    onTalk: function () {
      if (!nearPos(YIFU_POS, 150)) { toast('走到逸夫楼门口再按 F'); return; }
      try { openYifuDark(); } catch (e) { toast('逸夫楼暂时进不去'); }
    }
  });
  // 计算机中心入口标记：challenge 章且未通关挑战时显示，靠近且持有卡时进入机房
  makeMarker({
    name: '计算机中心', mark: '入', title: '前往计算机中心',
    x: CTR_POS.x, y: CTR_POS.y, headH: 80,
    enabled: function () { return state.chapter === 'challenge' && !state.flags.challengeWin; },
    onTalk: function () {
      if (!nearPos(CTR_POS, 150)) { toast('走到计算机中心门口再按 F'); return; }
      if (!state.flags.hasCard) { toast('请刷卡 · 先去 16 号楼找学长'); return; }
      try {
        if (typeof ROOMS !== 'undefined' && ROOMS.center && typeof roomEnter === 'function') roomEnter(ROOMS.center);
        else toast('走到门口按 F 进入');
      } catch (e) { toast('走到门口按 F 进入'); }
    }
  });

  /* 走到剧情入口附近时持续显示操作提示。 */
  // 创建常驻入口操作提示条 entryHint，位置与文案由下面的定时器每 200ms 更新
  var entryHint = document.createElement('div');
  entryHint.style.cssText = 'position:fixed;left:50%;bottom:86px;transform:translateX(-50%);z-index:95;display:none;pointer-events:none;padding:9px 16px;border:1px solid #d7b85f;border-radius:9px;background:rgba(14,20,30,.94);color:#ffecb3;font:600 14px/1.5 Microsoft YaHei,sans-serif;text-align:center';
  document.body.appendChild(entryHint);
  // 轮询更新入口提示：按章节、是否靠近 NPC/门口、是否在机房或挑战抽屉内决定提示文字与显示位置
  setInterval(function () {
    var label = '';
    if (!(window.StoryUI && StoryUI.isOpen && StoryUI.isOpen()) && !(typeof CENTER !== 'undefined' && (CENTER.active || CENTER.plat))) {
      if (state.chapter === 'guard' && nearPos({x:1750,y:2350}, 110)) label = '老丁：点击头顶问号交谈';
      else if (state.chapter === 'runner' && nearPos(RUNNER_POS, 100)) label = '阿凯：点击头顶问号交谈';
      else if (state.chapter === 'senior' && !state.flags.seniorTalked && nearPos(SENIOR_POS, 95)) label = '学长宿舍：按 F 或点击门口标记进入';
      else if ((state.chapter === 'card' || state.chapter === 'final') && nearPos(YIFU_POS, 100)) label = '逸夫楼：按 F 或点击入口标记进入';
      else if (state.chapter === 'challenge' && nearPos(CTR_POS, 100)) label = '计算机中心：按 F 或点击入口标记刷卡进入';
    }
    if (typeof CENTER !== 'undefined' && CENTER.active && CENTER.room && CENTER.room.key === 'center') {
      label = state.flags.hasEnglishPaper || state.chapter === 'final' ? '任务完成：按 B 离开机房，返回地图' : '机房任务：走近算法哥按 C 交谈';
    }
    var drawer = document.getElementById('ctrP');
    var frame = document.getElementById('ctrF');
    var isChallenge = !!(drawer && !drawer.hidden && frame && /\/dorm3d\/agent-stub\//.test(frame.getAttribute('src') || ''));
    if (isChallenge) label = '任务：完成并提交这道题';
    entryHint.style.left = isChallenge ? '18px' : '50%';
    entryHint.style.transform = isChallenge ? 'none' : 'translateX(-50%)';
    entryHint.textContent = label; entryHint.style.display = label ? 'block' : 'none';
  }, 200);

  /* 抽屉/房间打开时给 body 加 story-room-on：剧情 HUD 自动让位。 */
  // 每 200ms 同步 body 的 story-room-on 类：抽屉或房间打开时让剧情 HUD 淡出
  setInterval(function () {
    var on = false;
    try {
      var drawerOpen = false;
      var p = document.getElementById('ctrP');
      if (p) drawerOpen = !p.hidden;
      /* ⚠ CENTER.plat 偶尔会残留为 true（抽屉已经藏了）。只看它会把
         story-room-on 永久加在 body 上，导致问号/任务条全部看不见。
         必须同时确认抽屉真的还开着。 */
      on = (typeof CENTER !== 'undefined') && (!!CENTER.active || (!!CENTER.plat && drawerOpen));
    } catch (e) { }
    document.body.classList.toggle('story-room-on', on);
  }, 200);

  updateHud();
  /* 第一次进剧情 / 换章后进入页面：给当前章节放一次标题动画。
     StoryUI.chapterCard 内部用 sessionStorage 去重，刷新不会反复放。 */
  // 页面载入 0.7 秒后为当前章节播放一次标题卡动画（内部用 sessionStorage 去重）
  if (window.StoryUI) {
    setTimeout(function () { window.StoryUI.chapterCard(chapterInfo(state.chapter)); }, 700);
  }

  /* 控制台 / 探针口 */
  // 控制台式探针接口：读取状态、切换章节、重置、保存、阿凯信息以及手动重新执行出生逻辑
  window.Story = {
    get state() { return state; },
    chapters: CHAPTERS,
    // 返回当前章节 id
    chapter: function () { return state.chapter; },
    setChapter: setChapter,
    reset: reset,
    save: save,
    runner: { pos: RUNNER_POS, talk: runnerTalk, npc: runnerNpc },
    // 手动重新执行出生逻辑：重置定时器，每 250ms 等待单机环境就绪后传送到当前章节出生点
    spawn: function () { spawned = false; clearInterval(spawnTimer); spawnTimer = setInterval(function () {
      if (!window.MP || !MP.offlineSolo || typeof player === 'undefined') return;
      var s = spawnFor(state.chapter); if (!s) return;
      player.x = s.x; player.y = s.y; MP.changeScene('story', s.x, s.y);
      spawned = true; clearInterval(spawnTimer);
    }, 250); }
  };
  // 调试探针：返回当前章节、标记、玩家坐标以及单机/联机状态的快照
  window.__storyState = function () {
    return {
      chapter: state.chapter, flags: state.flags,
      x: (typeof player !== 'undefined') ? Math.round(player.x) : null,
      y: (typeof player !== 'undefined') ? Math.round(player.y) : null,
      offlineSolo: !!(window.MP && MP.offlineSolo),
      connected: !!(window.MP && MP.connected)
    };
  };
})();
