/* =============================================================================
   admin.js —— 像素校园 · 管理后台（/admin.html 专用，游戏里不引这一份）
   -----------------------------------------------------------------------------
   登录管理员（默认账号 admin）以后，大厅会直接把人送到 /admin.html；
   这个页面拿 localStorage 里的 mpToken 去问 /api/mp/admin/me：
     · 是管理员   → 进后台
     · 不是 / 没登录 → 只显示"回大厅登录"那块，什么数据都不请求
   数据全部由服务端算好（见 mp/server.py 的 admin_stats / admin_users），
   前端只负责画图和摆表格 —— 两边口径只有一处，改口径改服务端。
   ========================================================================== */
/* 整个后台脚本包在一个立即执行函数里：内部变量不外泄，页面加载完就自动执行 */
(function () {
  "use strict";

  // 按 id 取页面元素（document.getElementById 的简写）
  var $ = function (id) { return document.getElementById(id); };
  // 本地存登录票据用的 localStorage 键名
  var TOKEN_KEY = "mpToken";
  // 从 localStorage 读管理员登录票据 mpToken，读不到返回空字符串
  var tok = function () { try { return localStorage.getItem(TOKEN_KEY) || ""; } catch (e) { return ""; } };

  // 统一的后台接口请求封装：自动带 JSON 请求体和 Bearer 票据；非 2xx 时抛出带 status 的错误
  function api(path, opts) {
    opts = opts || {};
    var headers = {};
    if (opts.body) headers["Content-Type"] = "application/json";
    if (tok()) headers["Authorization"] = "Bearer " + tok();
    return fetch(path, {
      method: opts.method || "GET",
      headers: headers,
      body: opts.body ? JSON.stringify(opts.body) : undefined
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        if (!r.ok) { var err = new Error(data.error || ("请求失败（" + r.status + "）")); err.status = r.status; throw err; }
        return data;
      });
    });
  }

  /* 全局状态：用户列表、日活统计、统计天数、用户表筛选词、主图悬停列下标、当前打开详情的用户 id */
  var state = { users: [], stats: null, days: 7, filter: "", hover: -1, openId: null };

  /* ---------------- 小工具 ---------------- */
  // 创建 DOM 元素的小工厂：指定标签名、类名和文本内容
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  // 把秒数格式化成“x 秒 / x 分钟 / x 小时 y 分”，0 或空值显示“—”
  function fmtDur(sec) {
    sec = Math.max(0, Math.round(sec || 0));
    if (!sec) return "—";
    if (sec < 60) return sec + " 秒";
    if (sec < 3600) return Math.round(sec / 60) + " 分钟";
    var h = Math.floor(sec / 3600), m = Math.round((sec % 3600) / 60);
    return h + " 小时" + (m ? " " + m + " 分" : "");
  }
  // 把 “2026-11-04” 这类日期截成 “11-04”，供图表横轴显示
  function shortDate(d) {
    var p = String(d).split("-");
    return p.length === 3 ? p[1] + "-" + p[2] : String(d);
  }

  /* ---------------- 登录闸门 ---------------- */
  // 显示“需要管理员登录”的闸门并隐藏后台；若提示的是登录/权限问题，顺手清掉本地 mpToken
  function showGate(msg) {
    $("adApp").hidden = true;
    $("adGate").hidden = false;
    $("adGateErr").textContent = msg || "";
    // 手里那张票已经没用了，留着只会让人以为"我明明登录了"
    try { if (/需要管理员|重新登录|登录/.test(msg || "")) localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  }

  // 后台入口：先看本地有没有登录票据，再调 /api/mp/admin/me 验管理员身份，通过后加载全部数据
  function boot() {
    if (!tok()) { showGate("这台浏览器里没有登录记录，请先回大厅用管理员账号登录。"); return; }
    api("/api/mp/admin/me").then(function (me) {
      $("adWho").textContent = me.nickname;
      $("adGate").hidden = true;
      $("adApp").hidden = false;
      return loadAll();
    }).catch(function (e) {
      showGate(e.status === 401 ? "登录已失效，请回大厅重新登录。" : (e.status === 403 ? "这个账号不是管理员，进不了后台。" : e.message));
    });
  }

  // 并行拉取用户列表和日活统计，成功后重绘顶部卡片、日活主图、数字表、小应用图和用户表
  function loadAll() {
    return Promise.all([
      api("/api/mp/admin/users"),
      api("/api/mp/admin/stats?days=" + state.days)
    ]).then(function (res) {
      state.users = res[0].users || [];
      state.stats = res[1];
      renderCards();
      renderChart();
      renderNumTable();
      renderApps();
      renderUsers();
    }).catch(function (e) { alert("加载失败：" + e.message); });
  }

  /* ---------------- 顶部四张卡 ---------------- */
  // 取日活序列的最后一天（即今天）的数据，没有数据时返回全 0 的占位对象
  function today() {
    var s = state.stats && state.stats.series;
    return s && s.length ? s[s.length - 1] : { date: "", dau: 0, played: 0, finished: 0, logged: 0 };
  }
  // 画顶部四张概览卡：注册用户、今日活跃、当前在线、已封禁
  function renderCards() {
    var box = $("adCards");
    box.replaceChildren();
    var t = today();
    var banned = state.users.filter(function (u) { return u.banned; }).length;
    var online = state.users.filter(function (u) { return u.online; }).length;
    [
      ["注册用户", state.users.length, "", "含管理员"],
      ["今日活跃", t.dau, "teal", "今天登录或玩过的人"],
      ["当前在线", online, "teal", "这会儿连着大厅的"],
      ["已封禁", banned, "warn", banned ? "封着的号登不进来" : "目前一个都没有"]
    ].forEach(function (c) {
      var card = el("div", "ad-card" + (c[2] ? " " + c[2] : ""));
      card.append(el("span", "", c[0]), el("b", "", String(c[1])), el("small", "", c[3]));
      box.append(card);
    });
  }

  /* ---------------- 主图：7 天日活 ----------------
     一根纵轴，两个都表示"人数"，所以能同轴（绝不做双纵轴）。
     柱子 = 日活；折线 = 当天结束过游玩的人（说明"来了并且真的玩完一段"）。 */
  /* 主图（日活）的布局参数，以及每次绘制后记下的几何信息（悬停提示要用） */
  var CHART = { pad: { l: 34, r: 14, t: 16, b: 26 }, geo: null };

  // 算纵轴“好看”的刻度间隔（1/2/2.5/5/10 乘 10 的幂），保证刻度是整数
  function niceStep(x) {
    if (x <= 1) return 1;
    var p = Math.pow(10, Math.floor(Math.log10(x))), n = x / p;
    var m = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
    return Math.max(1, m * p);
  }

  // 在 canvas 上生成一个只有顶部两角是圆角的矩形路径（画柱子用）
  function roundTop(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    g.beginPath();
    g.moveTo(x, y + h);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h);
    g.closePath();
  }

  // 按设备像素比调整 canvas 分辨率并清空，返回 2D 上下文和 CSS 宽高
  function setupCanvas(cv) {
    var dpr = window.devicePixelRatio || 1;
    var w = cv.clientWidth || cv.parentElement.clientWidth, h = cv.clientHeight || cv.parentElement.clientHeight;
    cv.width = Math.max(1, Math.round(w * dpr));
    cv.height = Math.max(1, Math.round(h * dpr));
    var g = cv.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    return { g: g, w: w, h: h };
  }

  // 画最近 N 天日活主图：柱子 = 日活人数，折线 = 当天结束过游玩的人数；最后记下几何信息供悬停使用
  function renderChart() {
    if (!state.stats) return;
    var S = state.stats.series;
    var cv = $("adChart");
    var box = setupCanvas(cv), g = box.g, W = box.w, H = box.h;
    var pad = CHART.pad;
    var iw = Math.max(10, W - pad.l - pad.r), ih = Math.max(10, H - pad.t - pad.b);
    var peak = 0;
    S.forEach(function (d) { peak = Math.max(peak, d.dau, d.finished); });
    var step = niceStep(Math.max(1, peak / 4)), top = Math.max(step, Math.ceil(peak / step) * step);
    if (top === 0) top = 1;
    var slot = iw / Math.max(1, S.length);
    var barW = Math.max(6, Math.min(40, slot * 0.56));

    // 把“人数”换算成画布上的纵坐标
    var y = function (v) { return pad.t + ih - (v / top) * ih; };

    // 网格 + 纵轴刻度（recessive：细线、灰字，不抢数据）
    g.font = '11px system-ui,"Microsoft YaHei",sans-serif';
    g.textBaseline = "middle";
    for (var t = 0; t <= top + 1e-9; t += step) {
      var ty = y(t);
      g.strokeStyle = t === 0 ? "#475261" : "#2a313c";
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(pad.l, Math.round(ty) + 0.5); g.lineTo(pad.l + iw, Math.round(ty) + 0.5); g.stroke();
      g.fillStyle = "#b9c9d5";
      g.textAlign = "right";
      g.fillText(String(Math.round(t)), pad.l - 8, ty);
    }

    // 横轴日期
    g.textAlign = "center";
    S.forEach(function (d, i) {
      var cx = pad.l + slot * (i + 0.5);
      g.fillStyle = i === S.length - 1 ? "#f3efe3" : "#8e9aa8";
      g.fillText(S.length > 8 ? shortDate(d.date) : shortDate(d.date), cx, pad.t + ih + 14);
    });

    // 柱子：4px 圆角顶、贴基线、彼此留缝
    S.forEach(function (d, i) {
      var cx = pad.l + slot * (i + 0.5);
      var h = ih * (d.dau / top);
      if (d.dau > 0 && h < 2) h = 2;
      var x = cx - barW / 2;
      g.fillStyle = i === state.hover ? "#d8ae33" : "#b08c22";
      if (h > 0) {
        roundTop(g, x, pad.t + ih - h, barW, h, 4);
        g.fill();
      }
    });

    // 折线：当天结束过游玩的人数（2px 线 + 8px 圆点，点外圈补一圈底色当间隔）
    if (S.length > 0) {
      g.strokeStyle = "#1a9c8f";
      g.lineWidth = 2;
      g.lineJoin = "round";
      g.beginPath();
      S.forEach(function (d, i) {
        var cx = pad.l + slot * (i + 0.5), cy = y(d.finished);
        if (i === 0) g.moveTo(cx, cy); else g.lineTo(cx, cy);
      });
      g.stroke();
      S.forEach(function (d, i) {
        var cx = pad.l + slot * (i + 0.5), cy = y(d.finished);
        g.fillStyle = "#1d2129"; g.beginPath(); g.arc(cx, cy, 6, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#1a9c8f"; g.beginPath(); g.arc(cx, cy, 4, 0, Math.PI * 2); g.fill();
      });
    }

    // 只给最后一天（今天）直接标数，其余靠悬停和下面的表
    var last = S[S.length - 1];
    if (last && last.dau > 0) {
      g.fillStyle = "#f3efe3";
      g.textAlign = "center";
      g.fillText(String(last.dau), pad.l + slot * (S.length - 0.5), y(last.dau) - 12);
    }

    CHART.geo = { pad: pad, slot: slot, top: top, iw: iw, ih: ih, S: S };
  }

  // 按横轴下标显示日活主图的悬浮提示气泡（日期、日活人数、结束游玩人数）
  function tooltipFor(i) {
    var geo = CHART.geo, tip = $("adTip");
    if (!geo || !geo.S[i]) { tip.hidden = true; return; }
    var d = geo.S[i];
    tip.replaceChildren();
    tip.append(el("b", "", d.date), el("em", "", " · 日活 " + d.dau + " 人 · 结束游玩 " + d.finished + " 人"));
    tip.hidden = false;
    var x = geo.pad.l + geo.slot * (i + 0.5);
    var cy = geo.pad.t + geo.ih - (d.dau / geo.top) * geo.ih;
    tip.style.left = Math.max(60, Math.min(x, geo.pad.l + geo.iw - 60)) + "px";
    tip.style.top = Math.max(44, cy - 10) + "px";
  }

  // 给日活主图绑定鼠标移动/移出事件：算出命中哪一天，刷新高亮柱和提示气泡
  function bindHover() {
    var cv = $("adChart");
    cv.addEventListener("mousemove", function (e) {
      var geo = CHART.geo;
      if (!geo) return;
      var r = cv.getBoundingClientRect();
      var mx = e.clientX - r.left;
      var i = Math.floor((mx - geo.pad.l) / geo.slot);
      if (i < 0 || i >= geo.S.length) { i = -1; }
      if (i !== state.hover) { state.hover = i; renderChart(); }
      if (i >= 0) tooltipFor(i); else $("adTip").hidden = true;
    });
    cv.addEventListener("mouseleave", function () {
      state.hover = -1; $("adTip").hidden = true; renderChart();
    });
  }

  // 把日活序列填进图下方的“看数字”表格
  function renderNumTable() {
    if (!state.stats) return;
    var S = state.stats.series, table = $("adNum");
    table.replaceChildren();
    var hr = el("tr");
    ["日期", "日活", "登录过", "开始游玩", "结束游玩"].forEach(function (h) { hr.append(el("th", "", h)); });
    table.append(hr);
    S.forEach(function (d) {
      var tr = el("tr");
      [d.date, d.dau, d.logged, d.played, d.finished].forEach(function (v) { tr.append(el("td", "", String(v))); });
      table.append(tr);
    });
  }

  /* ---------------- 五个小应用的日活（各自一张小图） ---------------- */
  // 画“各小应用日活”五张小卡片：应用名、总人次和一张迷你柱状图
  function renderApps() {
    var box = $("adApps");
    box.replaceChildren();
    if (!state.stats) return;
    state.stats.apps_meta.forEach(function (meta) {
      var list = state.stats.apps[meta.key] || [];
      var total = list.reduce(function (a, b) { return a + b.value; }, 0);
      var card = el("div", "ad-app");
      var h = el("h3", "", meta.name);
      var sum = el("div", "ad-app-sum");
      sum.append(el("b", "", String(total)), el("span", "", " 人次 / " + list.length + " 天"));
      card.append(h, sum);
      var cv = el("canvas");
      card.append(cv);
      box.append(card);
      drawMini(cv, list);
    });
  }

  // 在 canvas 上画单个小应用的迷你柱状图（只画基线和柱子，不画刻度）
  function drawMini(cv, list) {
    var box = setupCanvas(cv), g = box.g, W = box.w, H = box.h;
    var n = list.length || 1;
    var peak = 1;
    list.forEach(function (d) { peak = Math.max(peak, d.value); });
    var slot = W / n, bw = Math.max(3, Math.min(18, slot * 0.6));
    var base = H - 1;
    // 只画一条 0 基线和柱子，不画刻度：这五张是"看趋势"的，精确数字在上面的"看数字"表里
    g.strokeStyle = "#2a313c"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, base + 0.5); g.lineTo(W, base + 0.5); g.stroke();
    list.forEach(function (d, i) {
      var h = (d.value / peak) * (H - 6);
      if (d.value > 0 && h < 2) h = 2;
      var x = slot * (i + 0.5) - bw / 2;
      g.fillStyle = d.value ? "#1a9c8f" : "#26303a";
      roundTop(g, x, base - h, bw, Math.max(h, d.value ? 2 : 1.5), 3);
      g.fill();
    });
  }

  /* ---------------- 用户表 ---------------- */
  // 画用户管理表：按昵称或 IP 筛选，每行显示在线状态、登录时间、IP、游玩时长、状态和操作按钮
  function renderUsers() {
    var box = $("adUsers");
    box.replaceChildren();
    var kw = state.filter.trim().toLowerCase();
    var list = state.users.filter(function (u) {
      if (!kw) return true;
      return u.nickname.toLowerCase().indexOf(kw) >= 0 || (u.lastLoginIp || "").indexOf(kw) >= 0;
    });
    $("adUserNote").textContent = kw
      ? "筛出 " + list.length + " 个（共 " + state.users.length + "）"
      : "共 " + state.users.length + " 个账号 · 点任意一行看详细资料";

    if (!list.length) { box.append(el("div", "ad-empty", "没有匹配的账号")); return; }

    var table = el("table", "ad-ut");
    var thead = el("thead"), htr = el("tr");
    ["用户", "最近登录", "登录 IP", "最近结束游玩", "累计游玩", "状态", "操作"].forEach(function (h) {
      htr.append(el("th", "", h));
    });
    thead.append(htr);
    var tbody = el("tbody");

    list.forEach(function (u) {
      var tr = el("tr", "row");
      tr.tabIndex = 0;

      var tdName = el("td");
      var nm = el("div", "nm");
      nm.append(el("i", "dot" + (u.online ? " on" : "")));
      nm.append(el("span", "", u.nickname));
      if (u.admin) nm.append(el("span", "tag admin", "管理员"));
      if (u.banned) nm.append(el("span", "tag banned", "已封禁"));
      tdName.append(nm);

      var tdLogin = el("td", "muted", u.lastLoginAt || "—");
      var tdIp = el("td", "ip", u.lastLoginIp || "—");
      var tdEnd = el("td", "muted", u.lastPlayEnd || "—");
      var tdDur = el("td", "num muted", fmtDur(u.playSeconds));

      var tdState = el("td");
      if (u.banned) {
        tdState.append(el("span", "tag banned", u.banForever ? "永久封禁" : "封到 " + u.bannedUntil));
      } else {
        tdState.append(el("span", "tag " + (u.online ? "on" : "off"), u.online ? "在线" : "离线"));
      }
      if (u.muted) tdState.append(el("span", "tag muted", u.muteForever ? "永久禁言" : "禁言到 " + u.mutedUntil));

      var tdAct = el("td");
      var btnDetail = el("button", "ad-btn small", "详情");
      btnDetail.onclick = function (e) { e.stopPropagation(); openDetail(u.id); };
      tdAct.append(btnDetail);
      if (!u.admin) {
        var btnBan = el("button", "ad-btn small " + (u.banned ? "ok" : "danger"), u.banned ? "解封" : "封号");
        btnBan.style.marginLeft = "6px";
        btnBan.onclick = function (e) {
          e.stopPropagation();
          if (u.banned) unban(u); else openBan(u);
        };
        tdAct.append(btnBan);
        if (u.muted) {
          var btnMute = el("button", "ad-btn small ok", "解禁");
          btnMute.style.marginLeft = "6px";
          btnMute.onclick = function (e) {
            e.stopPropagation();
            if (!confirm("解除 " + u.nickname + " 的禁言？解禁后马上能发消息。")) return;
            api("/api/mp/admin/unmute", { method: "POST", body: { userId: u.id } }).then(loadAll)
              .catch(function (err) { alert("改不了：" + err.message); });
          };
          tdAct.append(btnMute);
        }
      }

      [tdName, tdLogin, tdIp, tdEnd, tdDur, tdState, tdAct].forEach(function (td) { tr.append(td); });
      tr.onclick = function () { openDetail(u.id); };
      tr.onkeydown = function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDetail(u.id); } };
      tbody.append(tr);
    });

    table.append(thead, tbody);
    box.append(table);
  }

  /* ---------------- 用户详情 ---------------- */
  // 拉取某个用户的详细资料并打开右侧详情抽屉
  function openDetail(id) {
    api("/api/mp/admin/user/" + id).then(function (data) {
      state.openId = id;
      renderDetail(data);
      $("adMask").hidden = false;
      $("adDetail").hidden = false;
      $("adDetailTitle").textContent = data.profile.nickname + " 的资料";
    }).catch(function (e) { alert("打不开：" + e.message); });
  }
  // 关闭用户详情抽屉和遮罩
  function closeDetail() {
    state.openId = null;
    $("adDetail").hidden = true;
    $("adMask").hidden = true;
  }

  // 用外观库 MPLook 把用户的虚拟形象画成 canvas 放进头像框，失败时显示占位文字
  function avatarCanvas(look, size) {
    var box = el("div", "ad-avatar");
    try {
      if (window.MPLook && window.MPLook.avatar) {
        var cv = window.MPLook.avatar(look || window.MPLook.fallback);
        if (cv && cv.style) {
          if (size) { cv.style.width = size + "px"; cv.style.height = size + "px"; }
          box.append(cv);
          return box;
        }
      }
    } catch (e) {}
    box.append(el("div", "none", "形象读不出来"));
    return box;
  }

  // 填充用户详情抽屉：基本资料、账号活动、密码（可点显示）、封禁状态，以及游玩记录、发言、照片等各分区
  function renderDetail(data) {
    var body = $("adDetailBody");
    body.replaceChildren();
    var p = data.profile, c = data.counts;
    var user = state.users.filter(function (u) { return u.id === p.id; })[0] || {};

    // 形象 + 资料
    var idc = el("div", "ad-idcard");
    idc.append(avatarCanvas(p.look));
    var dl = el("dl");
    [["编号", "#" + p.id], ["昵称", p.nickname], ["学院", p.college || "—"],
     ["年级", p.grade || "—"], ["签名", p.bio || "—"],
     ["标签", (p.tags && p.tags.length) ? p.tags.join("、") : "—"]].forEach(function (kv) {
      dl.append(el("dt", "", kv[0]), el("dd", "", kv[1]));
    });
    idc.append(dl);
    body.append(idc);

    // 账号活动
    var kvBox = el("dl", "ad-kv");
    kvBox.append(el("dt", "", "最近登录"), el("dd", "", user.lastLoginAt || "—"));
    kvBox.append(el("dt", "", "登录 IP"), el("dd", "mono", user.lastLoginIp || "—"));
    kvBox.append(el("dt", "", "最近结束游玩"), el("dd", "", user.lastPlayEnd || "—"));
    kvBox.append(el("dt", "", "累计游玩"), el("dd", "", fmtDur(user.playSeconds) + (user.playCount ? "（" + user.playCount + " 段）" : "")));
    kvBox.append(el("dt", "", "注册时间"), el("dd", "", user.createdAt || "（老账号，没记）"));

    var dtPwd = el("dt", "", "密码"), ddPwd = el("dd");
    if (user.hasPassword) {
      var hidden = el("span", "mono", "••••••••");
      var btnShow = el("button", "ad-btn small", "显示");
      btnShow.style.marginLeft = "8px";
      btnShow.onclick = function () {
        btnShow.disabled = true;
        api("/api/mp/admin/password/" + p.id).then(function (r) {
          hidden.textContent = r.password;
          btnShow.remove();
        }).catch(function (e) { btnShow.disabled = false; alert(e.message); });
      };
      ddPwd.append(hidden, btnShow);
    } else {
      ddPwd.append(el("span", "muted", "这个账号在密码备份功能上线前就注册了，库里只有哈希，取不回来"));
    }
    kvBox.append(dtPwd, ddPwd);

    var dtBan = el("dt", "", "封禁"), ddBan = el("dd");
    if (user.banned) {
      ddBan.append(el("span", "", (user.banForever ? "永久封禁" : "封到 " + user.bannedUntil) + (user.banReason ? " · " + user.banReason : "")));
      if (!user.admin) {
        var btnUnban = el("button", "ad-btn small ok", "解封");
        btnUnban.style.marginLeft = "8px";
        btnUnban.onclick = function () { unban(user); };
        ddBan.append(btnUnban);
      }
    } else {
      ddBan.append(el("span", "muted", "正常"));
      if (!user.admin) {
        var btnBan2 = el("button", "ad-btn small danger", "封禁这个号");
        btnBan2.style.marginLeft = "8px";
        btnBan2.onclick = function () { openBan(user); };
        ddBan.append(btnBan2);
      }
    }
    kvBox.append(dtBan, ddBan);
    kvBox.append(el("dt", "", "论坛获赞"), el("dd", "", String(c.forumLikes || 0) + " 个"));
    body.append(kvBox);

    body.append(playSection(data.plays || []));

    // 发过什么
    body.append(section("留言板留言", c.board, data.board, function (x) {
      return { meta: x.at, txt: x.content };
    }));
    body.append(section("论坛帖子", c.forumPosts, data.forumPosts, function (x) {
      return { meta: (x.pinned ? "置顶 · " : "") + x.at + " · 💬 " + x.comments + " · ♥ " + x.likes,
               txt: x.title + "：" + x.excerpt };
    }));
    body.append(section("论坛评论", c.forumComments, data.forumComments, function (x) {
      return { meta: "帖子 #" + x.postId + " · " + (x.postTitle || "已删除") + " · " + x.at,
               txt: x.content };
    }));
    body.append(section("楼宇留言", c.comments, data.buildingComments, function (x) {
      return { meta: x.bld + " · " + x.at, txt: x.content };
    }));
    body.append(photoSection(c.photos, data.photos));
    body.append(section("私聊发出", c.chats, data.chats, function (x) {
      return { meta: "发给 " + x.nickname + " · " + x.at, txt: x.content };
    }));
  }

  /* 每一段游玩的起止时间 —— 这是"几点来、几点走"最直接的样子 */
  // 生成“最近游玩记录”分区：每段游玩的起止时间、时长和 IP
  function playSection(list) {
    var box = el("div", "ad-sec");
    var h = el("h3", "", "最近游玩记录");
    h.append(el("span", "", list.length ? "最近 " + list.length + " 段，从新到旧" : ""));
    box.append(h);
    if (!list.length) { box.append(el("div", "none", "还没有联机游玩记录（登录了但没进地图也算没玩）")); return box; }
    var ul = el("ul");
    list.forEach(function (p) {
      var li = el("li");
      var start = String(p.start || "").slice(5);           // 去掉年份，留 11-04 15:02
      var when = p.end ? (start + " → " + String(p.end).slice(5)) : (start + " 开始，现在还在玩");
      li.append(el("div", "meta", when));
      li.append(el("div", "txt", "玩了 " + fmtDur(p.seconds) + (p.ip ? " · " + p.ip : "")));
      ul.append(li);
    });
    box.append(ul);
    return box;
  }

  // 通用“标题 + 条数 + 列表”分区构建器，由调用方通过 pick 把一条记录映射成 meta/txt
  function section(title, total, list, pick) {
    var box = el("div", "ad-sec");
    var h = el("h3", "", title);
    h.append(el("span", "", "共 " + total + " 条" + (list.length < total ? "，这里显示最近 " + list.length + " 条" : "")));
    box.append(h);
    if (!list.length) { box.append(el("div", "none", "还没有")); return box; }
    var ul = el("ul");
    list.forEach(function (x) {
      var info = pick(x);
      var li = el("li");
      li.append(el("div", "meta", info.meta));
      li.append(el("div", "txt", info.txt || "（空）"));
      ul.append(li);
    });
    box.append(ul);
    return box;
  }

  // 生成“上传的照片”分区：楼宇名、时间、配文和缩略图
  function photoSection(total, list) {
    var box = el("div", "ad-sec");
    var h = el("h3", "", "上传的照片");
    h.append(el("span", "", "共 " + total + " 张" + (list.length < total ? "，这里显示最近 " + list.length + " 张" : "")));
    box.append(h);
    if (!list.length) { box.append(el("div", "none", "还没有")); return box; }
    var ul = el("ul");
    list.forEach(function (x) {
      var li = el("li");
      li.append(el("div", "meta", x.bld + " · " + x.at));
      if (x.note) li.append(el("div", "txt", x.note));
      var img = el("img", "thumb");
      img.src = x.url;
      img.alt = x.bld + " 的照片";
      img.loading = "lazy";
      li.append(img);
      ul.append(li);
    });
    box.append(ul);
    return box;
  }

  /* ---------------- 封号 / 解封 ---------------- */
  // 记录当前封号弹窗要操作的用户对象
  var banTarget = null;

  // 打开封号弹窗：回填标题、清空原因和时间，默认选中“永久”
  function openBan(user) {
    banTarget = user;
    $("adBanTitle").textContent = "封禁 " + user.nickname;
    $("adBanErr").textContent = "";
    $("adBanReason").value = "";
    $("adBanUntil").value = "";
    $("adBanUntil").disabled = true;
    var radios = document.querySelectorAll('input[name="banmode"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === "forever";
    $("adBan").hidden = false;
  }
  // 关闭封号弹窗并清空待封目标
  function closeBan() { $("adBan").hidden = true; banTarget = null; }

  // 提交封号请求：校验“封到某时间”的解封时间；成功后刷新卡片、用户表和已打开的详情
  function submitBan() {
    if (!banTarget) return;
    var mode = document.querySelector('input[name="banmode"]:checked').value;
    var body = { userId: banTarget.id, mode: mode, reason: $("adBanReason").value.trim() };
    if (mode === "until") {
      var raw = $("adBanUntil").value;
      if (!raw) { $("adBanErr").textContent = "先选一个解封时间"; return; }
      var ts = new Date(raw).getTime() / 1000;
      if (!(ts > Date.now() / 1000)) { $("adBanErr").textContent = "解封时间要晚于现在"; return; }
      body.until = ts;
    }
    $("adBanOk").disabled = true;
    api("/api/mp/admin/ban", { method: "POST", body: body }).then(function (r) {
      state.users = r.users || state.users;
      closeBan(); renderCards(); renderUsers();
      if (state.openId) openDetail(state.openId);
    }).catch(function (e) {
      $("adBanErr").textContent = e.message;
    }).then(function () { $("adBanOk").disabled = false; });
  }

  // 二次确认后请求解封账号，成功后刷新卡片、用户表和已打开的详情
  function unban(user) {
    if (!confirm("解封 " + user.nickname + "？解封后这个号马上能登录。")) return;
    api("/api/mp/admin/unban", { method: "POST", body: { userId: user.id } }).then(function (r) {
      state.users = r.users || state.users;
      renderCards(); renderUsers();
      if (state.openId) openDetail(state.openId);
    }).catch(function (e) { alert("解封失败：" + e.message); });
  }

  /* =============================================================================
     页签二：网络安全（2026-11-04）
     -----------------------------------------------------------------------------
     服务端才是唯一裁判：哪些 IP 在敲门、封了谁、端口是谁开的，全由 security_payload()
     算好；这里只负责摆。口径要改改服务端，别在这里补算。
     ========================================================================== */
  /* 网络安全页签的本地状态：接口数据、柱状图悬停列下标、图表几何信息、是否已加载过 */
  var SEC = { data: null, hover: -1, geo: null, loaded: false };

  // 加载网络安全页数据（同时刷新 WAF），然后重绘卡片、请求量图、端口、开关和各张名单表
  function loadSec() {
    loadWaf();
    return api("/api/mp/admin/security").then(function (d) {
      SEC.data = d;
      SEC.loaded = true;
      renderSecCards(); renderSecChart(); renderSecNum(); renderPorts();
      renderSwitches(); renderSecIps(); renderSecBans(); renderSecScans(); renderSecFails();
    }).catch(function (e) { alert("安全数据加载失败：" + e.message); });
  }

  /* -----------------------------------------------------------------------------
     WAF：CrowdSec 的拦截数据。它自己有一套网页控制台，我们不用——数据从本地 API
     读过来，摆进这一页，跟自家封禁名单挨着看。
     -------------------------------------------------------------------------- */
  // 存放 WAF（CrowdSec）接口返回的数据
  var WAF = { data: null };
  var WAF_REASON = {
    "crowdsecurity/ssh-bf": "SSH 暴力破解",
    "crowdsecurity/ssh-slow-bf": "SSH 慢速爆破",
    "crowdsecurity/http-probing": "在猜有哪些路径",
    "crowdsecurity/http-sensitive-files": "在翻敏感文件",
    "crowdsecurity/http-bad-user-agent": "工具特征明显的 UA",
    "crowdsecurity/http-crawl-non_statics": "疯狂抓全站",
    "crowdsecurity/http-path-traversal-probing": "在试目录穿越",
    "crowdsecurity/http-xss-probing": "在试跨站脚本",
    "crowdsecurity/http-sql-injection": "在试 SQL 注入",
    "crowdsecurity/http-generic-bf": "在猜口令",
    "crowdsecurity/nginx-req-limit-exceeded": "请求太密"
  };
  var WAF_ORIGIN = {
    cscli: "手动加的",
    crowdsec: "本机抓到",
    CAPI: "社区情报",
    lists: "社区情报",
    console: "云端控制台"
  };
  /* 怎么处理的：默认是整包丢掉，少数场景配成弹验证码或只记录 */
  var WAF_ACTION = { ban: "", captcha: "弹验证码", bypass: "只记录", throttle: "限速" };

  // 拉取 WAF 拦截数据并绘制；请求失败时也用一份“读取失败”的占位数据照常渲染
  function loadWaf() {
    return api("/api/mp/admin/waf").then(function (d) { WAF.data = d; renderWaf(); })
      .catch(function () { WAF.data = { installed: true, running: false, count: 0, decisions: [], error: "读取失败" }; renderWaf(); });
  }

  // 把 WAF 决策的剩余封禁秒数翻译成“x 天 y 小时 / x 分钟”，null 表示永久
  function wafLeft(sec) {
    if (sec === null || sec === undefined) return "永久";
    if (sec <= 0) return "即将解封";
    var d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
    if (d) return d + " 天 " + h + " 小时";
    if (h) return h + " 小时 " + m + " 分";
    return Math.max(1, m) + " 分钟";
  }

  // 渲染 WAF 自动拦截面板：状态标签、本机拦截数说明和拦截明细表
  function renderWaf() {
    var box = $("secWaf"), tag = $("wafState");
    if (!box || !WAF.data) return;
    var d = WAF.data;
    box.replaceChildren();
    if (tag) tag.textContent = !d.installed ? "未接入" : (d.error ? "异常" : (d.running ? "运行中" : "未响应"));

    if (!d.installed) {
      box.append(el("div", "ad-empty", "没检测到 CrowdSec —— 不装游戏也照常跑，装上就多一层自动防护。"));
      return;
    }
    if (d.error) {
      box.append(el("div", "ad-empty", "连不上 WAF：" + d.error + "。可以先看服务是不是起着的。"));
      return;
    }
    // 社区情报是全网黑名单（一万多条），跟我们站没直接关系，只报个数不铺表格
    var line = el("div", "ad-note", "本机自己抓到 " + d.count + " 个"
      + (d.community ? "；另有 " + d.community + " 个社区情报 IP，在防火墙层一并挡着" : ""));
    line.style.margin = "0 0 8px";
    box.append(line);
    if (!d.count) {
      box.append(el("div", "ad-empty", "本机这会儿没拦到人 —— 说明没人针对我们捣乱。"));
      return;
    }
    var table = el("table", "ad-ut");
    var thead = el("thead"), htr = el("tr");
    ["IP / 归属地", "干了什么", "还剩多久", "来源"].forEach(function (h) { htr.append(el("th", "", h)); });
    thead.append(htr);
    var tbody = el("tbody");
    d.decisions.forEach(function (x) {
      var tr = el("tr");
      /* IP 那格复用安全页的写法：上面 IP，下面小字「省市区 · 运营商」 */
      tr.append(ipTd(x));
      tr.append(el("td", "muted", WAF_REASON[x.reason] || x.reason || "—"));
      tr.append(el("td", "", wafLeft(x.left)));
      var tdSrc = el("td", "muted");
      tdSrc.append(el("span", "", WAF_ORIGIN[x.origin] || x.origin || "—"));
      var how = WAF_ACTION[x.action] || "";
      if (how) tdSrc.append(el("span", "ad-detail", how));
      tr.append(tdSrc);
      tbody.append(tr);
    });
    table.append(thead, tbody);
    box.append(table);
  }

  // 画网络安全页顶部四张卡片：今日请求、24 小时来访 IP、封禁中的 IP、24 小时内被拒请求
  function renderSecCards() {
    var box = $("secCards");
    if (!SEC.data) return;
    var d = SEC.data;
    var bad = d.ips.reduce(function (a, x) { return a + (x.bad || 0); }, 0);
    box.replaceChildren();
    [
      ["今日请求", d.today, "", "到现在为止，全站收到的请求数"],
      ["最近 24 小时来访 IP", d.ips.length, "teal", d.ips.length ? "最多的是 " + d.ips[0].ip + (d.ips[0].region ? "（" + d.ips[0].region + "）" : "") : "还没有记录"],
      ["封禁中的 IP", d.bans.length, "warn", d.bans.length ? "被挡的请求进不来" : "目前一个都没封"],
      ["24 小时内被拒的请求", bad, bad > 100 ? "warn" : "", "4xx / 5xx（找错门、没登录、扫站）"]
    ].forEach(function (c) {
      var card = el("div", "ad-card" + (c[2] ? " " + c[2] : ""));
      card.append(el("span", "", c[0]), el("b", "", String(c[1])), el("small", "", c[3]));
      box.append(card);
    });
  }

  /* 24 小时请求量：一个量、一根纵轴、柱子。单序列不需要图例，标题已经说明它是什么。 */
  // 画“每小时请求量”柱状图（单一序列、一根纵轴），并记下几何信息供悬停使用
  function renderSecChart() {
    if (!SEC.data) return;
    var S = SEC.data.series;
    var cv = $("secChart");
    var box = setupCanvas(cv), g = box.g, W = box.w, H = box.h;
    var pad = { l: 44, r: 14, t: 16, b: 26 };
    var iw = Math.max(10, W - pad.l - pad.r), ih = Math.max(10, H - pad.t - pad.b);
    var peak = 0;
    S.forEach(function (d) { peak = Math.max(peak, d.value); });
    var step = niceStep(Math.max(1, peak / 4)), top = Math.max(step, Math.ceil(peak / step) * step);
    if (top === 0) top = 1;
    var slot = iw / Math.max(1, S.length);
    var barW = Math.max(3, Math.min(26, slot * 0.6));
    // 把“请求次数”换算成画布上的纵坐标
    var y = function (v) { return pad.t + ih - (v / top) * ih; };

    g.font = '11px system-ui,"Microsoft YaHei",sans-serif';
    g.textBaseline = "middle";
    for (var t = 0; t <= top + 1e-9; t += step) {
      var ty = y(t);
      g.strokeStyle = t === 0 ? "#475261" : "#2a313c";
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(pad.l, Math.round(ty) + 0.5); g.lineTo(pad.l + iw, Math.round(ty) + 0.5); g.stroke();
      g.fillStyle = "#b9c9d5";
      g.textAlign = "right";
      g.fillText(String(Math.round(t)), pad.l - 8, ty);
    }

    // 横轴每三小时标一次，24 个标签排不下
    g.textAlign = "center";
    S.forEach(function (d, i) {
      if (i % 3 !== 0 && i !== S.length - 1) return;
      var cx = pad.l + slot * (i + 0.5);
      g.fillStyle = i === S.length - 1 ? "#f3efe3" : "#8e9aa8";
      g.fillText(d.hour, cx, pad.t + ih + 14);
    });

    S.forEach(function (d, i) {
      var cx = pad.l + slot * (i + 0.5);
      var h = ih * (d.value / top);
      if (d.value > 0 && h < 2) h = 2;
      g.fillStyle = i === SEC.hover ? "#d8ae33" : "#b08c22";
      if (h > 0) { roundTop(g, cx - barW / 2, pad.t + ih - h, barW, h, 4); g.fill(); }
    });

    var last = S[S.length - 1];
    if (last && last.value > 0) {
      g.fillStyle = "#f3efe3"; g.textAlign = "center";
      g.fillText(String(last.value), pad.l + slot * (S.length - 0.5), y(last.value) - 12);
    }

    SEC.geo = { pad: pad, slot: slot, S: S, top: top, iw: iw, ih: ih };
  }

  // 按横轴下标显示每小时请求量图的悬浮提示气泡
  function secTooltip(i) {
    var geo = SEC.geo, tip = $("secTip");
    if (!geo || !geo.S[i]) { tip.hidden = true; return; }
    var d = geo.S[i];
    tip.replaceChildren();
    tip.append(el("b", "", d.hour), el("em", "", " · " + d.value + " 次请求"));
    tip.hidden = false;
    var x = geo.pad.l + geo.slot * (i + 0.5);
    var cy = geo.pad.t + geo.ih - (d.value / geo.top) * geo.ih;
    tip.style.left = Math.max(60, Math.min(x, geo.pad.l + geo.iw - 60)) + "px";
    tip.style.top = Math.max(44, cy - 10) + "px";
  }

  // 给每小时请求量图绑定鼠标移动/移出事件，处理高亮柱和提示气泡
  function bindSecHover() {
    var cv = $("secChart");
    if (!cv) return;
    cv.addEventListener("mousemove", function (e) {
      var geo = SEC.geo;
      if (!geo) return;
      var r = cv.getBoundingClientRect();
      var i = Math.floor((e.clientX - r.left - geo.pad.l) / geo.slot);
      if (i < 0 || i >= geo.S.length) i = -1;
      if (i !== SEC.hover) { SEC.hover = i; renderSecChart(); }
      if (i >= 0) secTooltip(i); else $("secTip").hidden = true;
    });
    cv.addEventListener("mouseleave", function () {
      SEC.hover = -1; $("secTip").hidden = true; renderSecChart();
    });
  }

  // 把每小时请求量填进图下方的“看数字”表格
  function renderSecNum() {
    if (!SEC.data) return;
    var table = $("secNum");
    table.replaceChildren();
    var hr = el("tr");
    ["时段", "请求数"].forEach(function (h) { hr.append(el("th", "", h)); });
    table.append(hr);
    SEC.data.series.forEach(function (d) {
      var tr = el("tr");
      tr.append(el("td", "", d.hour), el("td", "", String(d.value)));
      table.append(tr);
    });
  }

  // 渲染服务器当前开放的端口卡片（我们自己的端口会标出来，其余标“只读”）
  function renderPorts() {
    var box = $("secPorts");
    if (!SEC.data) return;
    box.replaceChildren();
    if (!SEC.data.ports.length) {
      box.append(el("div", "ad-empty", "读不到端口表（多半是这台机器的 /proc 不给读），服务本身没问题"));
      return;
    }
    SEC.data.ports.forEach(function (p) {
      var card = el("div", "ad-port" + (p.mine ? " mine" : ""));
      card.append(el("span", "pn", ":" + p.port));
      var info = el("div", "pinfo");
      info.append(el("b", "", p.name || "（不认识的程序）"));
      info.append(el("span", "", (p.public ? "对外开放" : "只听本机") + " · " + p.host));
      card.append(info);
      card.append(el("span", "plock", p.mine ? "我们的" : "只读"));
      box.append(card);
    });
  }

  // 刷新“维护模式”和“自动封禁”两个开关的文案、样式及阈值输入框
  function renderSwitches() {
    if (!SEC.data) return;
    var m = $("secMaint");
    m.textContent = SEC.data.maintenance ? "维护模式：已开启" : "维护模式：已关闭";
    m.className = "ad-btn " + (SEC.data.maintenance ? "on" : "off");
    var a = $("secAutoban");
    a.textContent = SEC.data.autoban ? "自动封禁：已开启" : "自动封禁：已关闭";
    a.className = "ad-btn " + (SEC.data.autoban ? "on" : "off");
    $("secThreshold").value = SEC.data.autobanThreshold;
  }

  /* IP 那一格：上面是 IP，下面小字是归属地（省市区 · 运营商），查不到就没有第二行。 */
  // 生成 IP 那一格：IP、可选的“管理员本人”标签，以及归属地小字（查不到就不加）
  function ipTd(obj) {
    var td = el("td", "ip");
    td.append(el("span", "", obj.ip));
    if (obj.mine) td.append(el("span", "tag self", "管理员本人"));
    if (obj.region) {
      var g = el("em", "ad-geo", obj.region);
      g.title = obj.region;   /* 太长被省略号截断时，鼠标停住能看全 */
      td.append(g);
    }
    return td;
  }

  // 渲染“谁在发请求”表：最近 24 小时各 IP 的请求数、被拒数、最近一分钟和封/解封按钮
  function renderSecIps() {
    var box = $("secIps");
    if (!SEC.data) return;
    box.replaceChildren();
    if (!SEC.data.ips.length) { box.append(el("div", "ad-empty", "最近 24 小时还没有请求记录（服务刚起来？过几分钟再看）")); return; }
    var bannedSet = {};
    SEC.data.bans.forEach(function (b) { bannedSet[b.ip] = true; });

    var table = el("table", "ad-ut");
    var thead = el("thead"), htr = el("tr");
    ["IP", "24 小时请求", "其中被拒", "最近一分钟", "最近一次", "操作"].forEach(function (h) { htr.append(el("th", "", h)); });
    thead.append(htr);
    var tbody = el("tbody");
    SEC.data.ips.forEach(function (x) {
      var tr = el("tr");
      var tdIp = el("td", "ip");
      tdIp.append(el("span", "", x.ip));
      if (x.mine) tdIp.append(el("span", "tag self", "管理员本人"));
      if (bannedSet[x.ip]) { var tag = el("span", "tag banned", "已封"); tag.style.marginLeft = "6px"; tdIp.append(tag); }
      if (x.region) { var gI = el("em", "ad-geo", x.region); gI.title = x.region; tdIp.append(gI); }
      tr.append(tdIp);
      tr.append(el("td", "num", String(x.total)));
      tr.append(el("td", "num" + (x.bad ? "" : " muted"), String(x.bad)));
      tr.append(el("td", "num" + (x.recent > 50 ? "" : " muted"), String(x.recent)));
      tr.append(el("td", "muted", x.lastAt));
      var tdAct = el("td", "act");
      if (bannedSet[x.ip]) {
        var b = el("button", "ad-btn small ok", "解封");
        b.onclick = function () { unbanIp(x.ip); };
        tdAct.append(b);
      } else {
        var b2 = el("button", "ad-btn small danger", "封禁");
        b2.onclick = function () { openIpBan(x.ip); };
        tdAct.append(b2);
      }
      tr.append(tdAct);
      tbody.append(tr);
    });
    table.append(thead, tbody);
    box.append(table);
  }

  // 渲染“封禁名单”表：IP、原因、到期时间、来源（手动/自动）和解封按钮
  function renderSecBans() {
    var box = $("secBans");
    if (!SEC.data) return;
    box.replaceChildren();
    if (!SEC.data.bans.length) { box.append(el("div", "ad-empty", "还没有封过任何 IP")); return; }
    var table = el("table", "ad-ut");
    var thead = el("thead"), htr = el("tr");
    ["IP", "原因", "封到", "封的时间", "来源", "操作"].forEach(function (h) { htr.append(el("th", "", h)); });
    thead.append(htr);
    var tbody = el("tbody");
    SEC.data.bans.forEach(function (b) {
      var tr = el("tr");
      tr.append(ipTd(b));
      tr.append(el("td", "muted", b.reason || "—"));
      tr.append(el("td", "", b.until));
      tr.append(el("td", "muted", b.createdAt));
      tr.append(el("td", "", b.auto ? "系统自动" : "手动"));
      var tdAct = el("td", "act");
      var btn = el("button", "ad-btn small ok", "解封");
      btn.onclick = function () { unbanIp(b.ip); };
      tdAct.append(btn);
      tr.append(tdAct);
      tbody.append(tr);
    });
    table.append(thead, tbody);
    box.append(table);
  }

  // 渲染“扫站探测”表：谁在试敏感文件，以及“封这个 IP”按钮
  function renderSecScans() {
    var box = $("secScans");
    if (!SEC.data) return;
    box.replaceChildren();
    if (!SEC.data.scans.length) {
      box.append(el("div", "ad-empty", "最近 24 小时没人扫站 —— 这是好消息"));
      return;
    }
    var table = el("table", "ad-ut");
    var thead = el("thead"), htr = el("tr");
    ["IP", "试的文件", "时间", "操作"].forEach(function (h) { htr.append(el("th", "", h)); });
    thead.append(htr);
    var tbody = el("tbody");
    SEC.data.scans.forEach(function (s) {
      var tr = el("tr");
      tr.append(ipTd(s));
      tr.append(el("td", "muted", s.path));
      tr.append(el("td", "muted", s.at));
      var tdAct = el("td", "act");
      var b = el("button", "ad-btn small danger", "封这个 IP");
      b.onclick = function () { openIpBan(s.ip); };
      tdAct.append(b);
      tr.append(tdAct);
      tbody.append(tr);
    });
    table.append(thead, tbody);
    box.append(table);
  }

  // 渲染“登录失败”表：IP、猜的昵称、时间和“封这个 IP”按钮
  function renderSecFails() {
    var box = $("secFails");
    if (!SEC.data) return;
    box.replaceChildren();
    if (!SEC.data.loginFails.length) { box.append(el("div", "ad-empty", "没有登录失败的记录")); return; }
    var table = el("table", "ad-ut");
    var thead = el("thead"), htr = el("tr");
    ["IP", "试的昵称", "时间", "操作"].forEach(function (h) { htr.append(el("th", "", h)); });
    thead.append(htr);
    var tbody = el("tbody");
    SEC.data.loginFails.forEach(function (f) {
      var tr = el("tr");
      tr.append(ipTd(f));
      tr.append(el("td", "", f.nickname || "—"));
      tr.append(el("td", "muted", f.at));
      var tdAct = el("td", "act");
      var b = el("button", "ad-btn small danger", "封这个 IP");
      b.onclick = function () { openIpBan(f.ip); };
      tdAct.append(b);
      tr.append(tdAct);
      tbody.append(tr);
    });
    table.append(thead, tbody);
    box.append(table);
  }

  /* ---------------- 封禁 / 解封 IP ---------------- */
  // 打开封 IP 弹窗：预填 IP、清空原因与时间，默认选中永久封禁
  function openIpBan(ip) {
    $("secBanIp").value = ip || "";
    $("secBanErr").textContent = "";
    $("secBanReason").value = "";
    $("secBanUntil").value = "";
    $("secBanUntil").disabled = true;
    var radios = document.querySelectorAll('input[name="ipmode"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === "forever";
    $("secBanModal").hidden = false;
    $("secBanIp").focus();
  }
  // 关闭封 IP 弹窗
  function closeIpBan() { $("secBanModal").hidden = true; }

  // 提交封 IP 请求：校验 IP 和“封到某时间”的解封时间；成功后刷新安全页的卡片和名单表
  function submitIpBan() {
    var ip = $("secBanIp").value.trim();
    if (!ip) { $("secBanErr").textContent = "先填一个 IP"; return; }
    var mode = document.querySelector('input[name="ipmode"]:checked').value;
    var body = { ip: ip, mode: mode, reason: $("secBanReason").value.trim() };
    if (mode === "until") {
      var raw = $("secBanUntil").value;
      if (!raw) { $("secBanErr").textContent = "先选一个解封时间"; return; }
      var ts = new Date(raw).getTime() / 1000;
      if (!(ts > Date.now() / 1000)) { $("secBanErr").textContent = "解封时间要晚于现在"; return; }
      body.until = ts;
    }
    $("secBanOk").disabled = true;
    api("/api/mp/admin/ip/ban", { method: "POST", body: body }).then(function (r) {
      SEC.data = r.security || SEC.data;
      closeIpBan();
      renderSecCards(); renderSecIps(); renderSecBans(); renderSecScans(); renderSecFails();
    }).catch(function (e) {
      $("secBanErr").textContent = e.message;
    }).then(function () { $("secBanOk").disabled = false; });
  }

  // 二次确认后解封 IP（自家名单和 WAF 一并解），成功后刷新安全页；done 用于查 IP 后回调查询
  function unbanIp(ip, done) {
    if (!confirm("解封 " + ip + "？自家名单和 WAF 里的这条都会删掉，解封后这个 IP 马上能再访问。")) return;
    api("/api/mp/admin/ip/unban", { method: "POST", body: { ip: ip } }).then(function (r) {
      SEC.data = r.security || SEC.data;
      renderSecCards(); renderSecIps(); renderSecBans();
      loadWaf();
      if (r.wafError) alert("自家名单已解，但 WAF 没解开：" + r.wafError);
      if (done) done();
    }).catch(function (e) { alert("解封失败：" + e.message); });
  }

  /* ---------------- 查一个 IP（2026-11-13） ----------------
     两处都要看：自家 mp_ip_ban 是后台手动封的，CrowdSec 是 WAF 自己抓的。
     只查一处就会出现"表里没有、人却进不来"的错觉。 */
  // 查询某个 IP 在自家封禁名单和 WAF 里的状态（点查询或回车都会走这里）
  function searchIp() {
    var ip = $("secSearchIp").value.trim();
    var note = $("secSearchNote"), box = $("secSearchResult");
    box.replaceChildren();
    if (!ip) { note.textContent = "先填一个 IP"; return; }
    note.textContent = "查询中…";
    $("secSearchBtn").disabled = true;
    api("/api/mp/admin/ip/check", { method: "POST", body: { ip: ip } }).then(function (r) {
      note.textContent = "";
      renderIpSearch(r);
    }).catch(function (e) {
      note.textContent = e.message;
    }).then(function () { $("secSearchBtn").disabled = false; });
  }

  // 渲染查 IP 的结果：总体是否封禁、各来源明细表，已封的给出“解封”按钮
  function renderIpSearch(r) {
    var box = $("secSearchResult");
    box.replaceChildren();
    var head = el("div", "", r.ip + (r.region ? "（" + r.region + "）" : "") + "："
      + (r.banned ? "已封禁" : "未封禁"));
    head.style.margin = "0 0 8px";
    head.style.color = r.banned ? "#f0a9a4" : "#a9e0bd";
    box.append(head);

    var rows = [];
    if (r.db) {
      rows.push(["后台封禁" + (r.db.auto ? "（系统自动）" : ""), r.db.reason || "—",
                 r.db.expired ? "已到期（等清理）" : "封到 " + r.db.until, r.db.createdAt]);
    }
    (r.waf || []).forEach(function (w) {
      rows.push(["WAF 拦截", WAF_REASON[w.reason] || w.reason || "—",
                 "还剩 " + wafLeft(w.left), WAF_ORIGIN[w.origin] || w.origin || "—"]);
    });
    if (!rows.length) {
      box.append(el("div", "ad-empty", "两边都没封它。要封的话用上面的「封一个 IP」。"));
      return;
    }
    var table = el("table", "ad-ut");
    var thead = el("thead"), htr = el("tr");
    ["来源", "原因", "到期", "时间 / 来源"].forEach(function (h) { htr.append(el("th", "", h)); });
    thead.append(htr);
    var tbody = el("tbody");
    rows.forEach(function (row) {
      var tr = el("tr");
      row.forEach(function (v, i) { tr.append(el("td", i === 0 ? "" : "muted", v)); });
      tbody.append(tr);
    });
    table.append(thead, tbody);
    box.append(table);

    if (r.banned) {
      var bar = el("div");
      bar.style.marginTop = "8px";
      var b = el("button", "ad-btn small ok", "解封 " + r.ip);
      b.onclick = function () { unbanIp(r.ip, searchIp); };
      bar.append(b);
      box.append(bar);
    }
  }

  // 切换维护模式开关（打开前二次确认），成功后刷新开关显示
  function toggleMaint() {
    var on = !(SEC.data && SEC.data.maintenance);
    if (on && !confirm("打开维护模式？所有普通用户会马上看到“校园正在维护”，管理员和后台不受影响。")) return;
    api("/api/mp/admin/maintenance", { method: "POST", body: { on: on } }).then(function (r) {
      if (SEC.data) SEC.data.maintenance = r.maintenance;
      renderSwitches();
    }).catch(function (e) { alert("改不了：" + e.message); });
  }

  // 切换自动封禁开关并一并提交阈值（打开前二次确认），成功后刷新开关显示
  function toggleAutoban() {
    var on = !(SEC.data && SEC.data.autoban);
    if (on && !confirm("打开自动封禁？同一 IP 一分钟内请求超线会直接封 1 小时。\n学校网络常有多人共用一个出口 IP，开之前想清楚。")) return;
    var threshold = Number($("secThreshold").value) || 600;
    api("/api/mp/admin/autoban", { method: "POST", body: { on: on, threshold: threshold } }).then(function (r) {
      if (SEC.data) { SEC.data.autoban = r.autoban; SEC.data.autobanThreshold = r.threshold; }
      renderSwitches();
    }).catch(function (e) { alert("改不了：" + e.message); });
  }

  /* ---------------- 审核和举报中心（2026-11-06） ----------------
     口径是「先发布、后审核」：内容发出去当场就显示，这里只是排队给管理员看。
     通过 = 什么都不改；清理 = 真删（留言板 / 楼宇留言 / 楼宇照片连图片文件）。
     另外三个按钮是账号级处置，和「用户管理」里的是同一套接口。 */
  /* 审核和举报中心的本地状态：接口数据、是否已加载、禁言弹窗目标用户、类型筛选、原文查看数据 */
  var MOD = { data: null, loaded: false, muteUser: null, filter: "", view: null };

  // 拉取审核数据并渲染；遇到 401/403 回到登录闸门
  function loadMod() {
    return api("/api/mp/admin/review").then(function (d) {
      MOD.data = d; MOD.loaded = true; renderMod();
    }).catch(function (e) {
      if (e.status === 401 || e.status === 403) { showGate(e.message); return; }
      $("modPending").replaceChildren(el("div", "ad-empty", "加载失败：" + e.message));
    });
  }

  // 审核类操作通用提交：可按需先弹确认；成功后若返回整份审核数据就直接重绘，否则重新拉取
  function modPost(path, body, ask) {
    if (ask && !confirm(ask)) return;
    api(path, { method: "POST", body: body }).then(function (r) {
      // 大部分接口直接回整份审核数据，省一次往返；封号那类只回 users，就重新拉一遍
      if (r && r.pending) { MOD.data = r; renderMod(); } else { loadMod(); }
    }).catch(function (e) { alert("操作失败：" + e.message); });
  }

  // 计算“待审核内容 + 待处理举报”的总数，用于页签上的红点角标
  function modCount() {
    var c = (MOD.data && MOD.data.counts) || { pending: 0, reports: 0 };
    return c.pending + c.reports;
  }

  // 渲染审核和举报中心：更新角标和四张统计卡，再画待审、举报、历史三张表
  function renderMod() {
    var d = MOD.data || { pending: [], handled: [], reports: [], reportHandled: [], counts: { pending: 0, reports: 0 } };
    var badge = $("modBadge");
    var n = modCount();
    badge.hidden = !n;
    badge.textContent = String(n);

    var cards = $("modCards");
    cards.replaceChildren();
    [
      ["待审核内容", d.pending.length, d.pending.length ? "warn" : "teal", "新发的留言、楼宇留言/照片、论坛帖子/评论"],
      ["待处理举报", d.reports.length, d.reports.length ? "warn" : "teal", "玩家在私聊里提交的"],
      ["已处理 · 审核", d.handled.length, "", "最近 100 条"],
      ["已处理 · 举报", d.reportHandled.length, "", "最近 100 条"]
    ].forEach(function (c) {
      var card = el("div", "ad-card" + (c[2] ? " " + c[2] : ""));
      card.append(el("span", "", c[0]), el("b", "", String(c[1])), el("small", "", c[3]));
      cards.append(card);
    });

    renderPending(d.pending);
    renderReports(d.reports);
    renderModHistory(d);
  }

  // 生成“昵称 + 已禁言/已封禁标签”的单元格内容
  function modWho(r) {
    var box = el("div", "nm");
    box.append(el("span", "", r.nickname || "—"));
    if (r.muted) box.append(el("span", "tag muted", "已禁言"));
    if (r.banned) box.append(el("span", "tag banned", "已封禁"));
    return box;
  }

  // 生成针对某个用户的“禁言 / 封号”两个按钮
  function modActionsFor(userId, nickname) {
    var wrap = el("div", "mod-acts");
    var bMute = el("button", "ad-btn small", "禁言");
    bMute.onclick = function () { openMute(userId, nickname); };
    var bBan = el("button", "ad-btn small danger", "封号");
    bBan.onclick = function () { openBan({ id: userId, nickname: nickname }); };
    wrap.append(bMute, bBan);
    return wrap;
  }

  // 生成待审内容的单元格：照片、论坛帖子（含查看原文）、论坛评论，或普通文本
  function modContentCell(r) {
    var td = el("td", "mod-body");
    if (r.image) {
      var img = el("img", "mod-thumb");
      img.src = "/" + r.image;
      img.alt = "待审照片";
      td.append(img);
      td.append(el("div", "mod-text", "照片（点开大图在楼宇主页）"));
      return td;
    }
    if (r.kind === "forum_post") {
      var f = r.forum || {};
      if (!f.exists) { td.append(el("div", "mod-text", "原帖已不存在")); return td; }
      var head = el("div", "mod-title");
      if (f.pinned) { var pin = el("span", "tag", "置顶"); pin.style.marginRight = "6px"; head.append(pin); }
      head.append(document.createTextNode(f.title));
      td.append(head);
      td.append(el("div", "mod-sub", "💬 " + f.commentCount + " 条评论 · ♥ " + f.likeCount + " 个赞"));
      td.append(el("div", "mod-text", f.excerpt));
      var view = el("button", "ad-btn small", "查看原文");
      view.style.marginTop = "4px";
      view.onclick = function () { openForumView("forum_post", f.postId); };
      td.append(view);
      return td;
    }
    if (r.kind === "forum_comment") {
      var fc = r.forum || {};
      if (!fc.exists) { td.append(el("div", "mod-text", "这条评论已不存在")); return td; }
      td.append(el("div", "mod-sub", "所属帖子：" + (fc.postTitle ? "#" + fc.postId + " " + fc.postTitle : "#" + fc.postId + "（已清空）") +
                                      (fc.postAuthor ? " · 楼主 " + fc.postAuthor : "")));
      td.append(el("div", "mod-text", r.content));
      var view2 = el("button", "ad-btn small", "查看原帖");
      view2.style.marginTop = "4px";
      view2.onclick = function () { openForumView("forum_comment", r.refId); };
      td.append(view2);
      return td;
    }
    td.append(el("div", "mod-text", r.content));
    return td;
  }

  // 按内容类型给出“清理”前的确认文案（论坛帖子会说明连带删除的评论和赞）
  function removeConfirm(r) {
    if (r.kind === "forum_post" && r.forum && r.forum.exists) {
      return "确认清理这篇论坛帖子？将连同 " + r.forum.commentCount + " 条评论、" +
             r.forum.likeCount + " 个赞一起删除，删掉就找不回来了。";
    }
    if (r.kind === "forum_comment") return "确认清理这条论坛评论？帖子会保留，删掉就找不回来了。";
    return "确认清理这条" + r.kindName + "？删掉就找不回来了。";
  }

  // 渲染“待审核内容”表：时间、类型、作者、IP、内容和通过/清理等操作，支持按类型筛选
  function renderPending(list) {
    var box = $("modPending");
    box.replaceChildren();
    $("modKind").value = MOD.filter || "";
    var shown = MOD.filter ? list.filter(function (r) { return r.kind === MOD.filter; }) : list;
    if (!list.length) { box.append(el("div", "ad-empty", "没有待审内容。有人发留言、楼宇留言、照片或论坛内容时会自动排到这里。")); return; }
    if (!shown.length) { box.append(el("div", "ad-empty", "这个类型现在没有待审内容。")); return; }
    var table = el("table", "ad-ut"), thead = el("thead"), htr = el("tr");
    ["时间", "类型", "谁发的", "IP", "内容", "操作"].forEach(function (h) { htr.append(el("th", "", h)); });
    thead.append(htr);
    var tbody = el("tbody");
    shown.forEach(function (r) {
      var tr = el("tr", "row");
      tr.append(el("td", "muted", r.createdAt));
      tr.append(el("td", "", r.kindName + (r.bldName ? " · " + r.bldName : "") + (r.stale ? " · 原内容已不存在" : "")));
      var tdWho = el("td"); tdWho.append(modWho(r)); tr.append(tdWho);
      tr.append(el("td", "ip", r.ip || "—"));
      tr.append(modContentCell(r));

      var tdAct = el("td");
      var acts = el("div", "mod-acts");
      if (r.kind === "forum_post" && r.forum && r.forum.exists) {
        var bPin = el("button", "ad-btn small", r.forum.pinned ? "取消置顶" : "置顶");
        bPin.onclick = function () { togglePin(r.forum.postId, !r.forum.pinned); };
        acts.append(bPin);
      }
      var ok = el("button", "ad-btn small ok", "通过");
      ok.onclick = function () { modPost("/api/mp/admin/review/approve", { id: r.id }); };
      var rm = el("button", "ad-btn small danger", "清理");
      rm.onclick = function () {
        modPost("/api/mp/admin/review/remove", { id: r.id }, removeConfirm(r));
      };
      acts.append(ok, rm);
      tdAct.append(acts, modActionsFor(r.userId, r.nickname));
      if (r.ip) {
        var bIp = el("button", "ad-btn small", "封 IP");
        bIp.onclick = function () { openIpBan(r.ip); };
        tdAct.append(bIp);
      }
      tr.append(tdAct);
      tbody.append(tr);
    });
    table.append(thead, tbody);
    box.append(table);
  }

  // 渲染“玩家举报”表：举报人、被举报人、理由、内容快照和受理/驳回等操作
  function renderReports(list) {
    var box = $("modReports");
    box.replaceChildren();
    if (!list.length) { box.append(el("div", "ad-empty", "没有待处理举报。")); return; }
    var table = el("table", "ad-ut"), thead = el("thead"), htr = el("tr");
    ["时间", "谁举报", "被举报人", "理由", "被举报内容", "对象 IP", "操作"].forEach(function (h) { htr.append(el("th", "", h)); });
    thead.append(htr);
    var tbody = el("tbody");
    list.forEach(function (r) {
      var tr = el("tr", "row");
      tr.append(el("td", "muted", r.createdAt));
      tr.append(el("td", "", r.reporter));
      var tdT = el("td"); tdT.append(modWho({ nickname: r.target, muted: r.muted, banned: r.banned })); tr.append(tdT);
      tr.append(el("td", "", r.reason || "—"));
      var tdC = el("td", "mod-body");
      if (r.kindName) {
        var ktag = el("span", "tag", r.kindName);
        ktag.style.marginRight = "6px";
        tdC.append(ktag);
      }
      tdC.append(el("div", "mod-text", r.content || "（没有附消息快照）"));
      tr.append(tdC);
      tr.append(el("td", "ip", r.ip || "—"));

      var tdAct = el("td");
      var acts = el("div", "mod-acts");
      var acc = el("button", "ad-btn small ok", "受理");
      acc.onclick = function () { modPost("/api/mp/admin/report/handle", { id: r.id, action: "accept" }); };
      var dis = el("button", "ad-btn small", "驳回");
      dis.onclick = function () { modPost("/api/mp/admin/report/handle", { id: r.id, action: "dismiss" }); };
      acts.append(acc, dis);
      tdAct.append(acts, modActionsFor(r.targetId, r.target));
      if (r.ip) {
        var bIp = el("button", "ad-btn small", "封 IP");
        bIp.onclick = function () { openIpBan(r.ip); };
        tdAct.append(bIp);
      }
      tr.append(tdAct);
      tbody.append(tr);
    });
    table.append(thead, tbody);
    box.append(table);
  }

  // 渲染“已处理记录”表：合并审核记录与举报记录，按时间倒序取最近 100 条
  function renderModHistory(d) {
    var box = $("modHistory");
    box.replaceChildren();
    var rows = [];
    (d.handled || []).forEach(function (r) {
      rows.push({ at: r.reviewedAt || r.createdAt, what: "审核 · " + r.kindName + (r.bldName ? " · " + r.bldName : ""),
        who: r.nickname, body: r.kind === "bld_photo" ? "（照片）" : r.content,
        result: r.status === 1 ? "已通过" : "已清理", by: r.reviewer, src: r });
    });
    (d.reportHandled || []).forEach(function (r) {
      rows.push({ at: r.handledAt || r.createdAt, what: "举报 · " + (r.kindName ? r.kindName + " · " : "") + r.reporter + " → " + r.target,
        who: "", body: r.reason, result: r.action === "accept" ? "已受理" : "已驳回", by: r.handler, src: null });
    });
    if (!rows.length) { box.append(el("div", "ad-empty", "还没有处理记录。")); return; }
    rows.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    var table = el("table", "ad-ut"), thead = el("thead"), htr = el("tr");
    ["处理时间", "事项", "内容", "结果", "处理人", "操作"].forEach(function (h) { htr.append(el("th", "", h)); });
    thead.append(htr);
    var tbody = el("tbody");
    rows.slice(0, 100).forEach(function (r) {
      var tr = el("tr", "row");
      tr.append(el("td", "muted", r.at));
      tr.append(el("td", "", r.what));
      tr.append(el("td", "mod-body", r.body || ""));
      tr.append(el("td", "", r.result));
      tr.append(el("td", "muted", r.by || "—"));
      var tdAct = el("td");
      var s = r.src;
      if (s && (s.kind === "forum_post" || s.kind === "forum_comment") && s.forum && s.forum.exists) {
        var acts = el("div", "mod-acts");
        var view = el("button", "ad-btn small", "查看原文");
        view.onclick = function () { openForumView(s.kind, s.refId); };
        acts.append(view);
        if (s.kind === "forum_post" && s.status === 1) {
          var bPin = el("button", "ad-btn small", s.forum.pinned ? "取消置顶" : "置顶");
          bPin.onclick = function () { togglePin(s.forum.postId, !s.forum.pinned); };
          acts.append(bPin);
        }
        if (s.status === 1) {
          var rm = el("button", "ad-btn small danger", "清理");
          rm.onclick = function () {
            modPost("/api/mp/admin/review/remove", { id: s.id }, removeConfirm(s));
          };
          acts.append(rm);
        }
        tdAct.append(acts);
      }
      tr.append(tdAct);
      tbody.append(tr);
    });
    table.append(thead, tbody);
    box.append(table);
  }

  /* ---------------- 论坛原文查看与置顶 ---------------- */
  // 打开“查看原文”弹窗，并拉取论坛帖子/评论的原文及评论列表
  function openForumView(kind, id) {
    MOD.view = null;
    $("modView").hidden = false;
    $("modViewTitle").textContent = "查看原文";
    $("modViewBody").replaceChildren(el("div", "ad-empty", "正在加载…"));
    $("modViewPin").hidden = true;
    api("/api/mp/admin/forum/view?kind=" + encodeURIComponent(kind) + "&id=" + encodeURIComponent(id))
      .then(function (d) { MOD.view = d; renderModView(); })
      .catch(function (e) { $("modViewBody").replaceChildren(el("div", "ad-empty", e.message)); });
  }

  // 渲染论坛原文弹窗：标题、元信息、正文、全部评论，并控制“置顶”按钮
  function renderModView() {
    var d = MOD.view;
    if (!d) return;
    $("modViewTitle").textContent = d.kind === "forum_post" ? "论坛帖子 · #" + d.refId : "论坛评论 · #" + d.refId;
    var box = $("modViewBody");
    box.replaceChildren();
    if (!d.post) {
      box.append(el("div", "ad-empty", "帖子已被清理"));
      $("modViewPin").hidden = true;
      return;
    }
    var p = d.post;
    $("modViewPin").hidden = d.kind !== "forum_post";
    $("modViewPin").textContent = p.pinned ? "取消置顶" : "置顶";
    $("modViewPin").onclick = function () { togglePin(p.id, !p.pinned); };

    var head = el("div", "ad-view-meta");
    head.append(el("span", "", "作者 " + p.author), el("span", "", p.at),
                el("span", "", "💬 " + p.commentCount + " 条评论"), el("span", "", "♥ " + p.likeCount + " 个赞"));
    if (p.pinned) head.append(el("span", "tag", "置顶"));
    box.append(el("h3", "ad-view-title", p.title), head, el("div", "ad-view-text", p.content));

    box.append(el("div", "ad-view-meta", "全部评论 · " + d.comments.length + " 条"));
    if (!d.comments.length) {
      box.append(el("div", "ad-empty", "还没有评论"));
      return;
    }
    // 评论列表：被举报的那条评论加 hit 类高亮
    var list = el("div", "ad-view-comments");
    d.comments.forEach(function (c) {
      var row = el("div", "ad-view-comment" + (Number(d.commentId) === Number(c.id) ? " hit" : ""));
      var meta = el("div", "meta");
      meta.append(el("span", "", "#" + c.id), el("span", "", c.nickname), el("span", "", c.at));
      row.append(meta, el("div", "txt", c.content));
      list.append(row);
    });
    box.append(list);
  }

  // 关闭论坛原文弹窗并清空原文数据
  function closeForumView() {
    $("modView").hidden = true;
    MOD.view = null;
  }

  // 请求置顶/取消置顶某篇帖子，并同步刷新审核列表和原文弹窗
  function togglePin(postId, on) {
    api("/api/mp/admin/forum/pin", { method: "POST", body: { postId: postId, on: on } })
      .then(function (r) {
        if (MOD.data && r.pending) { MOD.data = r; renderMod(); }
        else if (MOD.loaded) loadMod();
        if (MOD.view && MOD.view.post && Number(MOD.view.post.id) === Number(postId)) {
          MOD.view.post.pinned = !!r.pinned;
          renderModView();
        }
      })
      .catch(function (e) { alert("置顶失败：" + e.message); });
  }

  /* 禁言弹窗 */
  // 打开禁言弹窗：记下目标用户，填入说明并默认选中禁言 1 小时
  function openMute(userId, nickname) {
    MOD.muteUser = { id: userId, nickname: nickname };
    $("adMuteTitle").textContent = "禁言 " + nickname;
    $("adMuteWho").textContent = "禁言期间不能发私聊、留言板、楼宇留言/照片和论坛帖子/评论，也不能点赞；浏览和登录不受影响。";
    $("adMuteErr").textContent = "";
    $("adMuteReason").value = "";
    var radios = document.querySelectorAll('input[name="mutemode"]');
    for (var i = 0; i < radios.length; i++) radios[i].checked = radios[i].value === "3600";
    $("adMute").hidden = false;
  }
  // 关闭禁言弹窗并清空目标用户
  function closeMute() { $("adMute").hidden = true; MOD.muteUser = null; }
  // 提交禁言请求：按所选时长换算到期时间戳；成功后刷新审核数据和用户表
  function submitMute() {
    if (!MOD.muteUser) return;
    var mode = document.querySelector('input[name="mutemode"]:checked').value;
    var body = { userId: MOD.muteUser.id, mode: mode === "forever" ? "forever" : "until",
                 reason: $("adMuteReason").value.trim() };
    if (mode !== "forever") body.until = Date.now() / 1000 + Number(mode);
    $("adMuteOk").disabled = true;
    api("/api/mp/admin/mute", { method: "POST", body: body }).then(function (r) {
      closeMute();
      if (r && r.pending) { MOD.data = r; renderMod(); } else { loadMod(); }
      loadAll();                    // 用户表里的"已禁言"标记也跟着更新
    }).catch(function (e) {
      $("adMuteErr").textContent = e.message;
    }).then(function () { $("adMuteOk").disabled = false; });
  }

  /* ---------------- NPC 对话（2026-11-06） ----------------
     数据全是服务端算好的（mp/server.py 的 npc_admin_payload），这里只画。
     口径：一人一角色每天一个额度；被停用的人连门都进不来（大厅在转发前就退了）。 */
  /* NPC 对话页签的本地状态：是否已加载、接口数据、停用弹窗目标用户、当前筛选日期 */
  var NPC = { loaded: false, data: null, banUser: null, day: "" };

  var NPC_VERDICT = { ok: "正常", soft: "可疑放行", block: "被拦下", quota: "超额度", banned: "已停用", rate: "太快" };

  // 把 ISO 时间格式化成“月-日 时:分”（本地时间）
  function npcWhen(iso) {
    if (!iso) return "—";
    var d = new Date(iso);
    if (isNaN(d)) return String(iso);
    // 把小于 10 的数字补成两位数
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  // 把秒级时间戳格式化成“月-日 时:分”，0 表示永久
  function npcUntil(sec) {
    if (!sec) return "永久";
    var d = new Date(Number(sec) * 1000);
    // 把小于 10 的数字补成两位数
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return p(d.getMonth() + 1) + "-" + p(d.getDate()) + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  }
  // 往表格行追加一个单元格并返回它
  function npcCell(tr, text, cls) {
    var td = el("td", cls || "");
    td.textContent = text === undefined || text === null ? "" : String(text);
    tr.appendChild(td);
    return td;
  }
  // 重建表格：清空后写入表头和空的 tbody，返回 tbody 供后续追加数据行
  function npcHead(table, cols) {
    table.innerHTML = "";
    var tr = el("tr");
    for (var i = 0; i < cols.length; i++) { var th = el("th", "", cols[i]); tr.appendChild(th); }
    var head = el("thead");
    head.appendChild(tr);
    table.appendChild(head);
    var body = el("tbody");
    table.appendChild(body);
    return body;
  }
  // 清空表格并放一行“暂无数据”的占位文字（跨指定列数）
  function npcEmpty(table, text, span) {
    table.innerHTML = "";
    var body = el("tbody"), tr = el("tr"), td = el("td", "npc-empty", text);
    td.colSpan = span || 5;
    tr.appendChild(td); body.appendChild(tr); table.appendChild(body);
  }

  // 带着当前筛选条件（日期、角色、关键字）拉取 NPC 对话页数据并渲染
  function loadNpc() {
    var q = [];
    if (NPC.day) q.push("day=" + encodeURIComponent(NPC.day));
    var kind = $("npcKind") ? $("npcKind").value : "";
    if (kind) q.push("kind=" + encodeURIComponent(kind));
    var kw = $("npcQ") ? $("npcQ").value.trim() : "";
    if (kw) q.push("q=" + encodeURIComponent(kw));
    $("npcErr").textContent = "";
    return api("/api/mp/admin/npc" + (q.length ? "?" + q.join("&") : "")).then(function (data) {
      NPC.loaded = true;
      NPC.data = data;
      renderNpc();
    }).catch(function (e) {
      NPC.loaded = false;
      $("npcErr").textContent = e.message;
    });
  }

  // 渲染 NPC 对话页：四张统计卡、角色下拉、额度表、提问流水表和停用表
  function renderNpc() {
    var d = NPC.data || {};
    var s = d.stats || {};
    var cards = $("npcCards");
    cards.innerHTML = "";
    var items = [
      ["今天提问", s.total || 0, "次（进了模型才算）"],
      ["提问人数", s.users || 0, "人"],
      ["被体检拦下", s.blocked || 0, "次（没进模型）"],
      ["当前被停用", s.banned || 0, "条记录"]
    ];
    for (var i = 0; i < items.length; i++) {
      var c = el("div", "ad-card");
      c.appendChild(el("div", "ad-card-k", items[i][0]));
      c.appendChild(el("div", "ad-card-v", items[i][1]));
      c.appendChild(el("div", "ad-card-n", items[i][2]));
      cards.appendChild(c);
    }

    // 角色下拉（只在第一次填）
    var sel = $("npcKind");
    if (sel.options.length <= 1 && d.kinds) {
      for (var k = 0; k < d.kinds.length; k++) {
        var opt = document.createElement("option");
        opt.value = d.kinds[k].key; opt.textContent = d.kinds[k].name;
        sel.appendChild(opt);
      }
    }
    if (!$("npcDefault").value) $("npcDefault").value = s.default || 200;

    // 额度表
    var body = npcHead($("npcUsage"), ["账号", "角色", "今天已问", "每日上限", "操作"]);
    if (!(d.usage || []).length) npcEmpty($("npcUsage"), "今天还没有人提问", 5);
    (d.usage || []).forEach(function (u) {
      var tr = el("tr");
      npcCell(tr, u.nickname + "（#" + u.userId + "）");
      npcCell(tr, u.kindName);
      var used = npcCell(tr, u.used + " / " + u.limit, u.used >= u.limit ? "npc-hot" : "");
      used.title = u.custom ? "单独设过" : "用的默认值";
      var td = el("td");
      var inp = el("input", "ad-field npc-num");
      inp.type = "number"; inp.min = "0"; inp.max = "5000";
      inp.value = u.custom ? u.limit : "";
      inp.placeholder = String(u.limit);
      inp.title = "填 0 恢复默认";
      var save = el("button", "ad-btn", "保存");
      save.onclick = function () { saveLimit(u.userId, u.kind, inp.value); };
      td.appendChild(inp); td.appendChild(save);
      tr.appendChild(td);
      var act = el("td");
      if (u.banned) {
        var un = el("button", "ad-btn", "解禁");
        un.onclick = function () { unbanNpc(u.userId, u.banKind || "*"); };
        act.appendChild(un);
        act.appendChild(el("span", "npc-tag off", "已停用"));
      } else {
        var b = el("button", "ad-btn danger", "停用");
        b.onclick = function () { openNpcBan(u); };
        act.appendChild(b);
      }
      tr.appendChild(act);
      body.appendChild(tr);
    });

    // 流水表
    var logs = npcHead($("npcLogs"), ["时间", "账号", "角色", "问的什么", "结果"]);
    if (!(d.logs || []).length) npcEmpty($("npcLogs"), "这一天没有记录", 5);
    (d.logs || []).forEach(function (l) {
      var tr = el("tr");
      npcCell(tr, npcWhen(l.at));
      npcCell(tr, l.nickname + "（#" + l.userId + "）");
      npcCell(tr, l.kindName);
      npcCell(tr, l.text || "（空）", "npc-q");
      var v = npcCell(tr, NPC_VERDICT[l.verdict] || l.verdict,
        l.verdict === "ok" ? "npc-ok" : (l.verdict === "soft" ? "npc-soft" : "npc-bad"));
      v.title = l.verdict;
      body.appendChild(tr);
    });
    $("npcLogNote").textContent = (s.day || "") + " · 按北京时间切日；问题正文最多存 500 字，只留 90 天";

    // 停用表
    var bans = npcHead($("npcBans"), ["账号", "范围", "解禁时间", "原因", "操作"]);
    if (!(d.bans || []).length) npcEmpty($("npcBans"), "没有人被停用", 5);
    (d.bans || []).forEach(function (b) {
      var tr = el("tr");
      npcCell(tr, b.nickname + "（#" + b.userId + "）");
      npcCell(tr, b.kindName);
      npcCell(tr, npcUntil(b.until));
      npcCell(tr, b.reason || "—");
      var act = el("td");
      var un = el("button", "ad-btn", "解禁");
      un.onclick = function () { unbanNpc(b.userId, b.kind || "*"); };
      act.appendChild(un);
      tr.appendChild(act);
      bans.appendChild(tr);
    });
  }

  // NPC 类操作成功后的统一收尾：能用返回值直接重绘就重绘，否则重新拉取，并刷新用户表
  function npcAfter(res) {
    if (res && res.stats) { NPC.data = res; NPC.loaded = true; renderNpc(); }
    else loadNpc();
    loadAll();                      // 用户表里的封禁标记也跟着变
  }

  // 保存某个账号在某个角色上的每日提问上限（填 0 表示恢复默认）
  function saveLimit(userId, kind, value) {
    var daily = Number(value || 0);
    if (isNaN(daily) || daily < 0) { $("npcErr").textContent = "次数要写 0 或正整数"; return; }
    api("/api/mp/admin/npc/limit", { method: "POST", body: { userId: userId, kind: kind, daily: daily } })
      .then(npcAfter).catch(function (e) { $("npcErr").textContent = e.message; });
  }

  // 保存所有账号默认的每日提问次数
  function saveDefault() {
    var daily = Number($("npcDefault").value || 0);
    api("/api/mp/admin/npc/default", { method: "POST", body: { daily: daily } })
      .then(function () { $("npcErr").textContent = ""; loadNpc(); })
      .catch(function (e) { $("npcErr").textContent = e.message; });
  }

  // 打开“停用提问”弹窗并记下目标用户
  function openNpcBan(u) {
    NPC.banUser = u;
    $("npcBanWho").textContent = "停用「" + u.nickname + "」对「" + u.kindName + "」的提问";
    $("npcBanReason").value = "";
    $("npcBanErr").textContent = "";
    $("npcBanMask").hidden = false;
  }
  // 关闭“停用提问”弹窗并清空目标用户
  function closeNpcBan() { $("npcBanMask").hidden = true; NPC.banUser = null; }
  // 提交停用请求：读取所选停用时长（小时，0 为永久）；成功后关闭弹窗并刷新
  function submitNpcBan() {
    if (!NPC.banUser) return;
    var u = NPC.banUser;
    var radios = document.querySelectorAll('input[name="npcbantime"]');
    var hours = 0;
    for (var i = 0; i < radios.length; i++) if (radios[i].checked) hours = Number(radios[i].value) || 0;
    var body = { userId: u.userId, kind: u.kind, hours: hours, reason: $("npcBanReason").value.trim() };
    $("npcBanOk").disabled = true;
    api("/api/mp/admin/npc/ban", { method: "POST", body: body }).then(function (res) {
      closeNpcBan(); npcAfter(res);
    }).catch(function (e) {
      $("npcBanErr").textContent = e.message;
    }).then(function () { $("npcBanOk").disabled = false; });
  }
  // 解禁某个账号对某个角色的提问限制，成功后刷新 NPC 页
  function unbanNpc(userId, kind) {
    api("/api/mp/admin/npc/unban", { method: "POST", body: { userId: userId, kind: kind } })
      .then(npcAfter).catch(function (e) { $("npcErr").textContent = e.message; });
  }

  // 绑定 NPC 对话页的所有交互：刷新、保存默认、筛选、搜索防抖、日期和停用弹窗
  function bindNpc() {
    $("npcRefresh").onclick = loadNpc;
    $("npcDefaultSave").onclick = saveDefault;
    $("npcKind").onchange = loadNpc;
    $("npcQ").oninput = function () { clearTimeout(NPC.timer); NPC.timer = setTimeout(loadNpc, 350); };
    $("npcDay").onchange = function () { NPC.day = this.value.trim(); loadNpc(); };
    $("npcBanCancel").onclick = closeNpcBan;
    $("npcBanOk").onclick = submitNpcBan;
    $("npcBanMask").onclick = function (e) { if (e.target === $("npcBanMask")) closeNpcBan(); };
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeNpcBan(); });
  }

  /* ---------------- 页签切换 ---------------- */
  // 切换顶部页签：显示对应面板，并按需首次加载该页签数据、重绘图表
  function showPane(id) {
    var tabs = document.querySelectorAll(".ad-tab");
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle("on", tabs[i].getAttribute("data-pane") === id);
    $("paneMain").hidden = id !== "paneMain";
    $("paneSec").hidden = id !== "paneSec";
    $("paneMod").hidden = id !== "paneMod";
    $("paneNpc").hidden = id !== "paneNpc";
    if (id === "paneSec" && !SEC.loaded) loadSec();
    if (id === "paneSec") { renderSecChart(); }
    if (id === "paneMod" && !MOD.loaded) loadMod();
    if (id === "paneNpc" && !NPC.loaded) loadNpc();
    if (id === "paneMain") { renderChart(); }
  }

  /* ---------------- 事件绑定 ---------------- */
  // 绑定整个后台的所有事件：页签切换、各刷新按钮、弹窗、自动刷新定时器、退出登录、窗口缩放重绘等
  function bind() {
    bindNpc();
    $("adRefresh").onclick = function () {
      if (!$("paneSec").hidden) loadSec();
      else if (!$("paneMod").hidden) loadMod();
      else if (!$("paneNpc").hidden) loadNpc();
      else loadAll();
    };
    // 页签
    var tabs = document.querySelectorAll(".ad-tab");
    for (var ti = 0; ti < tabs.length; ti++) {
      tabs[ti].onclick = (function (btn) {
        return function () { showPane(btn.getAttribute("data-pane")); };
      })(tabs[ti]);
    }
    $("secRefresh").onclick = loadSec;
    $("wafRefresh").onclick = loadWaf;
    $("modRefresh").onclick = loadMod;
    $("modKind").onchange = function () {
      MOD.filter = this.value;
      if (MOD.data) renderMod();
    };
    $("modViewClose").onclick = closeForumView;
    $("modView").onclick = function (e) { if (e.target === $("modView")) closeForumView(); };
    $("adMuteCancel").onclick = closeMute;
    $("adMuteOk").onclick = submitMute;
    $("secMaint").onclick = toggleMaint;
    $("secAutoban").onclick = toggleAutoban;
    $("secBanNew").onclick = function () { openIpBan(""); };
    $("secSearchBtn").onclick = searchIp;
    $("secSearchIp").addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); searchIp(); }
    });
    $("secBanCancel").onclick = closeIpBan;
    $("secBanOk").onclick = submitIpBan;
    // 封 IP 弹窗：只有选中“封到某个时间”时才启用时间选择框
    var ipRadios = document.querySelectorAll('input[name="ipmode"]');
    for (var ri = 0; ri < ipRadios.length; ri++) {
      ipRadios[ri].onchange = function () { $("secBanUntil").disabled = this.value !== "until"; };
    }
    // 安全页签开着且勾了"自动刷新"时，每 30 秒自己抓一次
    setInterval(function () {
      if (!$("paneSec").hidden && $("secAuto").checked) loadSec();
      if (!$("paneMod").hidden && $("modAuto").checked) loadMod();
    }, 30000);
    $("adGateRetry").onclick = boot;
    $("adLogout").onclick = function () {
      api("/api/mp/logout", { method: "POST" }).catch(function () {}).then(function () {
        try { localStorage.removeItem(TOKEN_KEY); } catch (e) {}
        location.href = "/";
      });
    };
    $("adDays").onchange = function () {
      state.days = Number(this.value) || 7;
      api("/api/mp/admin/stats?days=" + state.days).then(function (s) {
        state.stats = s; renderCards(); renderChart(); renderNumTable(); renderApps();
      }).catch(function (e) { alert("加载失败：" + e.message); });
    };
    $("adFilter").oninput = function () { state.filter = this.value; renderUsers(); };
    $("adDetailClose").onclick = closeDetail;
    $("adMask").onclick = closeDetail;
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") { closeDetail(); closeBan(); closeIpBan(); closeMute(); closeForumView(); } });
    // 封号弹窗：只有选中“限制登录到某个时间”时才启用时间选择框
    var radios = document.querySelectorAll('input[name="banmode"]');
    for (var i = 0; i < radios.length; i++) {
      radios[i].onchange = function () { $("adBanUntil").disabled = this.value !== "until"; };
    }
    $("adBanCancel").onclick = closeBan;
    $("adBanOk").onclick = submitBan;
    // 窗口大小变化后延迟 150 毫秒再重绘所有图表（防抖）
    var resizeTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        renderChart(); renderApps(); renderSecChart();
      }, 150);
    });
    bindHover();
    bindSecHover();
  }

  // 启动后台：先绑定所有事件，再检查登录状态并进入
  bind();
  boot();
})();
