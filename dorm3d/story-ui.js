/* story-ui.js —— 像素校园 · 剧情 UI 组件（2026-11-26）
   ----------------------------------------------------------------
   只给剧情模式用。提供三样东西：

   ① StoryUI.talk(lines, opts)  游戏式对话框
        · NPC 说话：立绘在左上角，名字在左上
        · 我说话：立绘在右上角，名字在右上
        · 打字机逐字显示，标点会稍微停一下
        · 点击对话框 / 右下角「点击继续」跳到下一句
        · 最后一句可以带 choices（按钮）
   ② StoryUI.portraitFromSprite(sprFn)  用地图 NPC 精灵生成 96×96 立绘
      StoryUI.playerPortrait()          用玩家自己捏的形象生成立绘
   ③ StoryUI.chapterCard(info)          章节标题动画（中间淡入淡出）

   所有东西都是 DOM + canvas，不依赖任何图片文件。
   ================================================================ */
// 立即执行函数：仅在 URL 带 ?story=1 时启用，对外暴露 window.StoryUI
(function () {
  'use strict';
  // 非剧情模式直接退出，不注入任何样式或代码
  if (!/[?&]story=1\b/.test(location.search)) return;

  // 注入的样式表 CSS：对话框、立绘、章节标题卡、结局面板及移动端适配
  var CSS =
    '#storyDlgWrap{position:fixed;inset:0;z-index:150;display:none;}' +
    '#storyDlgWrap.on{display:block}' +
    '#storyDlgShade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(2,5,9,0) 38%,rgba(2,5,9,.58) 100%);}' +
    '#storyDlgBox{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);width:min(880px,94vw);' +
      'min-height:196px;box-sizing:border-box;padding:18px 24px 46px 132px;' +
      'background:linear-gradient(180deg,rgba(22,30,43,.97),rgba(10,15,23,.98));' +
      'border:1px solid rgba(255,215,110,.42);border-radius:16px;' +
      'box-shadow:0 22px 60px rgba(0,0,0,.62),inset 0 1px 0 rgba(255,255,255,.05);' +
      'color:#e9f1f9;font:15px/1.9 "Microsoft YaHei",system-ui;cursor:pointer;' +
      'transition:padding .18s ease,background .25s ease;}' +
    '#storyDlgBox::before{content:"";position:absolute;left:26px;right:26px;top:0;height:1px;' +
      'background:linear-gradient(90deg,transparent,rgba(255,215,110,.55),transparent);}' +
    '#storyDlgBox::after{content:"";position:absolute;right:18px;bottom:14px;width:52px;height:1px;' +
      'background:rgba(255,215,110,.28);}' +
    '#storyDlgBox.sd-you-on{padding-left:24px;padding-right:132px;}' +
    '#storyDlgBox.sd-narr{padding-left:24px;padding-right:24px;}' +
    '.sd-portrait{position:absolute;top:-28px;width:104px;height:104px;border-radius:16px;overflow:hidden;' +
      'display:none;background:#0b1018;border:1px solid rgba(255,215,110,.5);' +
      'box-shadow:0 10px 26px rgba(0,0,0,.55),0 0 0 4px rgba(10,15,23,.9);}' +
    '.sd-portrait canvas{display:block;width:100%;height:100%;}' +
    '.sd-npc{left:20px;}' +
    '.sd-you{right:20px;}' +
    '.sd-portrait.on{display:block;animation:sdPop .24s ease both;}' +
    '.sd-head{display:flex;align-items:baseline;gap:12px;margin-bottom:7px;min-height:24px;}' +
    '.sd-name{color:#ffd76e;font-weight:700;font-size:15.5px;letter-spacing:.5px;}' +
    '.sd-tag{color:#7f93aa;font-size:11.5px;letter-spacing:.3px;}' +
    '.sd-you-on .sd-head{justify-content:flex-end;}' +
    '.sd-you-on .sd-tag{order:-1;}' +
    '.sd-narr .sd-head{justify-content:center;}' +
    '.sd-text{white-space:pre-wrap;min-height:68px;letter-spacing:.2px;text-shadow:0 1px 2px rgba(0,0,0,.4);}' +
    '.sd-narr .sd-text{text-align:center;color:#cfdbe8;font-style:italic;}' +
    '.sd-choices{position:absolute;right:24px;bottom:14px;display:flex;gap:9px;align-items:center;}' +
    '.sd-choice{padding:7px 17px;border-radius:8px;border:1px solid #3c4c60;background:rgba(26,34,46,.95);' +
      'color:#cfdce9;font:600 13px "Microsoft YaHei",system-ui;cursor:pointer;transition:all .15s;}' +
    '.sd-choice:hover{border-color:#6f8aa8;color:#fff;transform:translateY(-1px);}' +
    '.sd-choice.primary{background:#d9ac4a;border-color:#e8c574;color:#1b1f26;}' +
    '.sd-choice.primary:hover{background:#e8c05e;border-color:#ffd76e;}' +
    '.sd-next{position:absolute;right:24px;bottom:15px;display:flex;align-items:center;gap:7px;' +
      'color:#ffd76e;font:12px "Microsoft YaHei",system-ui;letter-spacing:.5px;opacity:.92;}' +
    '.sd-next-tri{width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;' +
      'border-top:8px solid #ffd76e;animation:sdTri 0.85s ease-in-out infinite;}' +
    '@keyframes sdTri{0%,100%{transform:translateY(0);opacity:.55}50%{transform:translateY(3px);opacity:1}}' +
    '@keyframes sdPop{from{opacity:0;transform:translateY(8px) scale(.96)}to{opacity:1;transform:none}}' +
    '@media (max-width:640px){' +
      '#storyDlgBox{bottom:calc(8px + env(safe-area-inset-bottom));width:calc(100vw - 16px);min-height:166px;max-height:48dvh;overflow:auto;padding:14px 14px 54px 78px;font-size:15px;line-height:1.6;}' +
      '#storyDlgBox.sd-you-on{padding-left:14px;padding-right:78px;}' +
      '#storyDlgBox.sd-narr{padding-left:14px;padding-right:14px;}' +
      '.sd-portrait{width:64px;height:64px;top:8px;border-radius:10px;}' +
      '.sd-npc{left:8px}.sd-you{right:8px}' +
      '.sd-name{font-size:15px}.sd-tag{font-size:11px}' +
      '.sd-text{min-height:58px}' +
      '.sd-choices{left:10px;right:10px;bottom:8px;justify-content:flex-end;flex-wrap:wrap}' +
      '.sd-choice{min-height:44px}' +
      '.sd-next{right:12px;bottom:12px;min-height:32px}' +
      '#storyEnding .se-card{max-height:90dvh;overflow:auto;padding:18px}' +
      '#storyEnding .se-btns{flex-wrap:wrap}' +
      '#storyEnding button{min-height:44px}' +
    '}' +
    /* ---- 章节标题卡 ---- */
    '#storyChapterCard{position:fixed;inset:0;z-index:160;display:flex;align-items:center;justify-content:center;' +
      'pointer-events:none;background:radial-gradient(circle at 50% 48%,rgba(6,10,16,.42),rgba(6,10,16,.86));' +
      'animation:sccFade 3s ease forwards;}' +
    '.scc-inner{text-align:center;color:#e9f1f9;transform:translateY(0);}' +
    '.scc-line{height:1px;width:0;margin:14px auto;background:linear-gradient(90deg,transparent,#ffd76e,transparent);' +
      'animation:sccLine 1.1s ease .15s forwards;}' +
    '.scc-no{color:#ffd76e;font:600 15px "Microsoft YaHei",system-ui;letter-spacing:6px;opacity:0;' +
      'animation:sccIn .8s ease .35s forwards;}' +
    '.scc-title{margin-top:8px;font:700 clamp(28px,5.2vw,44px)/1.3 "Microsoft YaHei",system-ui;' +
      'letter-spacing:4px;text-shadow:0 4px 24px rgba(0,0,0,.6);opacity:0;animation:sccTitle 1.2s cubic-bezier(.2,.8,.2,1) .45s forwards;}' +
    '.scc-place{margin-top:12px;color:#9fb2c8;font:12.5px "Microsoft YaHei",system-ui;letter-spacing:3px;opacity:0;' +
      'animation:sccIn .9s ease .8s forwards;}' +
    '@keyframes sccFade{0%{opacity:0}10%{opacity:1}74%{opacity:1}100%{opacity:0}}' +
    '@keyframes sccIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}' +
    '@keyframes sccTitle{from{opacity:0;transform:translateY(14px) scale(.96);letter-spacing:12px}' +
      'to{opacity:1;transform:none;letter-spacing:4px}}' +
    '@keyframes sccLine{from{width:0;opacity:0}to{width:min(360px,62vw);opacity:1}}' +
    /* ---- 结局面板 ---- */
    '#storyEnding{position:fixed;inset:0;z-index:170;display:flex;align-items:center;justify-content:center;' +
      'padding:20px;overflow:auto;background:radial-gradient(circle at 50% 45%,rgba(8,13,20,.72),rgba(2,4,8,.96));' +
      'animation:seFade .5s ease both;}' +
    '#storyEnding .se-card{width:min(680px,94vw);padding:28px 32px 24px;border:1px solid rgba(255,215,110,.45);' +
      'border-radius:18px;background:linear-gradient(180deg,rgba(22,30,43,.98),rgba(10,15,23,.98));' +
      'box-shadow:0 24px 80px rgba(0,0,0,.7);color:#e9f1f9;position:relative;}' +
    '#storyEnding .se-card::before{content:"";position:absolute;left:26px;right:26px;top:0;height:1px;' +
      'background:linear-gradient(90deg,transparent,rgba(255,215,110,.65),transparent);}' +
    '#storyEnding .se-tag{display:inline-block;padding:2px 10px;border:1px solid rgba(255,215,110,.4);' +
      'border-radius:999px;color:#ffd76e;font-size:11px;letter-spacing:2px;}' +
    '#storyEnding h2{margin:12px 0 6px;font-size:26px;letter-spacing:2px;color:#ffd76e;}' +
    '#storyEnding .se-sub{color:#8fa4ba;font-size:12.5px;letter-spacing:1px;margin-bottom:18px;}' +
    '#storyEnding p{margin:0 0 12px;color:#c9d7e8;font-size:14px;line-height:1.9;}' +
    '#storyEnding .se-item{display:flex;align-items:center;gap:12px;padding:12px 14px;margin:14px 0 18px;' +
      'border:1px solid rgba(130,170,220,.22);border-radius:12px;background:rgba(255,255,255,.025);}' +
    '#storyEnding .se-item .se-ico{width:42px;height:42px;border-radius:9px;flex:none;display:flex;' +
      'align-items:center;justify-content:center;background:rgba(217,172,74,.15);border:1px solid rgba(255,215,110,.4);' +
      'color:#ffd76e;font-size:20px;}' +
    '#storyEnding .se-item b{display:block;color:#fff;font-size:14px;}' +
    '#storyEnding .se-item span{font-size:11.5px;color:#8fa4ba;}' +
    '#storyEnding .se-btns{display:flex;gap:10px;justify-content:flex-end;margin-top:20px;}' +
    '#storyEnding button{padding:10px 20px;border-radius:9px;border:1px solid #3c4c60;background:rgba(26,34,46,.95);' +
      'color:#cfdce9;font:600 13px "Microsoft YaHei",system-ui;cursor:pointer;}' +
    '#storyEnding button.primary{background:#d9ac4a;border-color:#e8c574;color:#1b1f26;}' +
    '#storyEnding button:hover{filter:brightness(1.08);}' +
    '@keyframes seFade{from{opacity:0}to{opacity:1}}' +
    /* 章节卡播放时把任务条 / 问号 / 剧情条一起淡掉，画面干净。 */
    'body.story-card-on #storyQuest,body.story-card-on #storyTaskPanel,' +
    'body.story-card-on #storyBar,body.story-card-on #storyClock,' +
    'body.story-card-on #hud,body.story-card-on #zoom,body.story-card-on .story-marker,' +
    'body.story-card-on #catDexBtn,body.story-card-on #coordHud,body.story-card-on #icpFooter,' +
    'body.story-card-on .story-tip,body.story-card-on #trackGateTip,' +
    'body.story-card-on #dtip,body.story-card-on #ctip{opacity:0!important;transition:opacity .25s ease}' +
    /* 抽屉（跑步/牌局/刷题/3D）打开时，剧情 HUD 先让位。 */
    'body.story-room-on #storyBar,body.story-room-on #storyClock,' +
    'body.story-room-on #storyTaskPanel,body.story-room-on .story-marker,' +
    'body.story-room-on #storyQuest{opacity:0!important;pointer-events:none;transition:opacity .2s ease}';

  // 创建 <style id="storyUiStyle"> 并挂到 <head>，把上面的 CSS 写入页面
  var styleEl = document.createElement('style');
  styleEl.id = 'storyUiStyle';
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);

  // 创建 DOM 元素的快捷函数：输入标签名 tag、类名 cls、innerHTML 片段 html，返回新元素
  function mk(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }

  /* ---------- 立绘 ---------- */
  // 立绘画框底层：输入 2D 上下文 g，绘制 96×96 深色渐变背景与细横纹，无返回值
  function frameStart(g) {
    var bg = g.createLinearGradient(0, 0, 0, 96);
    bg.addColorStop(0, '#1b2432');
    bg.addColorStop(1, '#0b1017');
    g.fillStyle = bg; g.fillRect(0, 0, 96, 96);
    g.fillStyle = 'rgba(255,255,255,.028)';
    for (var y = 10; y < 96; y += 13) g.fillRect(0, y, 96, 1);
  }
  // 立绘画框收尾：输入 g，叠加底部暗角渐变和双层金色描边，无返回值
  function frameEnd(g) {
    var fade = g.createLinearGradient(0, 62, 0, 96);
    fade.addColorStop(0, 'rgba(8,12,18,0)');
    fade.addColorStop(1, 'rgba(8,12,18,.86)');
    g.fillStyle = fade; g.fillRect(0, 62, 96, 34);
    g.strokeStyle = 'rgba(255,215,110,.6)'; g.lineWidth = 2;
    g.strokeRect(1, 1, 94, 94);
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 1;
    g.strokeRect(3.5, 3.5, 89, 89);
  }
  // 由地图 NPC 精灵生成立绘：输入精灵绘制函数（或图像 sprFn），返回 96×96 canvas；裁头部 16 行放大 6 倍，取不到时画占位人形
  function portraitFromSprite(sprFn) {
    var c = document.createElement('canvas'); c.width = c.height = 96;
    var g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    frameStart(g);
    var spr = null;
    try { spr = (typeof sprFn === 'function') ? sprFn('down', 4) : sprFn; } catch (e) { }
    if (spr && spr.width) {
      /* 精灵是 18×30：裁头 + 肩（上面 16 行），放大 6 倍正好铺满。
         ⚠ 18 宽裁掉左右各 1px，避免把旁边的透明边一起放大。 */
      var sw = Math.min(spr.width - 2, 16), sh = Math.min(spr.height, 16);
      var dw = sw * 6, dh = sh * 6;
      g.drawImage(spr, 1, 0, sw, sh, (96 - dw) / 2, 7, dw, dh);
    } else {
      g.fillStyle = '#2b3a5e';
      g.beginPath(); g.arc(48, 38, 20, 0, Math.PI * 2); g.fill();
      g.fillRect(22, 60, 52, 40);
    }
    frameEnd(g);
    return c;
  }
  // 生成玩家自己的立绘：读取 MP.look / MPLook 头像画进 96×96 canvas，取不到时画蓝色占位人形，返回 canvas
  function playerPortrait() {
    var c = document.createElement('canvas'); c.width = c.height = 96;
    var g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    frameStart(g);
    var look = null;
    try { look = (window.MP && MP.look) || (window.MPLook && MPLook.fallback); } catch (e) { }
    var av = null;
    try { av = window.MPLook ? MPLook.avatar(look) : null; } catch (e) { }
    if (av && av.width) {
      g.drawImage(av, 0, 0, av.width, av.height, 12, 12, 72, 72);
    } else {
      g.fillStyle = '#3f6ea8'; g.beginPath(); g.arc(48, 40, 21, 0, Math.PI * 2); g.fill();
      g.fillRect(22, 63, 52, 37);
    }
    frameEnd(g);
    return c;
  }

  /* ---------- 对话框 ---------- */
  // 当前打开的对话框状态 { wrap, resolve, finish }，同一时间只允许一个
  var active = null;

  // 弹出游戏式对话框：lines 为台词数组（字符串或 {who,name,tag,text,portrait,choices,instant,speed}），opts 可指定立绘/名字/语速/instant；返回 Promise，结果为所选选项 value、"done" 或 "cancel"
  function talk(lines, opts) {
    opts = opts || {};
    hideChapterCard();
    /* 对话一开就清掉地图按键：否则玩家如果正按着方向键点问号，会一边说话一边滑走。 */
    try { if (typeof keys !== 'undefined') for (var _k in keys) keys[_k] = 0; } catch (e) { }
    try { if (typeof CKEYS !== 'undefined') for (var _c in CKEYS) CKEYS[_c] = 0; } catch (e) { }
    if (active) close('cancel');
    var norm = [];
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i];
      if (typeof L === 'string') L = { who: 'npc', text: L };
      norm.push(L);
    }
    if (!norm.length) return Promise.resolve('done');

    var wrap = mk('div'); wrap.id = 'storyDlgWrap';
    wrap.innerHTML =
      '<div id="storyDlgShade"></div>' +
      '<div id="storyDlgBox">' +
        '<div class="sd-portrait sd-npc"></div>' +
        '<div class="sd-portrait sd-you"></div>' +
        '<div class="sd-head"><span class="sd-name"></span><span class="sd-tag"></span></div>' +
        '<div class="sd-text"></div>' +
        '<div class="sd-choices"></div>' +
        '<div class="sd-next"><span class="sd-next-label">点击继续</span><span class="sd-next-tri"></span></div>' +
      '</div>';
    document.body.appendChild(wrap);
    requestAnimationFrame(function () { wrap.classList.add('on'); });

    var box = wrap.querySelector('#storyDlgBox');
    var npcEl = wrap.querySelector('.sd-npc');
    var youEl = wrap.querySelector('.sd-you');
    var nameEl = wrap.querySelector('.sd-name');
    var tagEl = wrap.querySelector('.sd-tag');
    var textEl = wrap.querySelector('.sd-text');
    var choicesEl = wrap.querySelector('.sd-choices');
    var nextEl = wrap.querySelector('.sd-next');
    var nextLabel = wrap.querySelector('.sd-next-label');

    var idx = -1, typing = false, shown = 0, full = '', timer = 0, choicesShown = false;
    var npcPortrait = opts.npcPortrait || null;
    var youPortrait = opts.playerPortrait || playerPortrait();
    var lastNpcPortrait = null;

    // 设置立绘：输入容器元素 el 与 canvas 源 src，src 为空则隐藏，否则替换子节点并显示
    function setPortrait(el, src) {
      if (!src) { el.classList.remove('on'); return; }
      if (el.firstChild !== src) {
        while (el.firstChild) el.removeChild(el.firstChild);
        el.appendChild(src);
      }
      el.classList.add('on');
    }

    // 渲染下一句台词：推进索引 idx，更新说话人、名字、标签、立绘与文本并启动打字机；索引越界则结束对话
    function renderLine() {
      idx++;
      if (idx >= norm.length) { finish('done'); return; }
      var L = norm[idx];
      var who = L.who || 'npc';
      choicesShown = false;
      choicesEl.innerHTML = '';
      nextEl.style.display = 'flex';
      box.classList.toggle('sd-you-on', who === 'you');
      box.classList.toggle('sd-narr', who === 'narr');
      nameEl.textContent = who === 'you' ? (opts.playerName || '我')
        : who === 'narr' ? '旁白'
        : (L.name || opts.npcName || '');
      tagEl.textContent = who === 'you' ? (L.tag || '')
        : who === 'narr' ? ''
        : (L.tag || opts.tag || '');
      if (who === 'npc') {
        npcEl.classList.remove('on');
        var src = L.portrait || npcPortrait;
        if (src && src !== lastNpcPortrait) { lastNpcPortrait = src; }
        setPortrait(npcEl, src);
        youEl.classList.remove('on');
      } else if (who === 'you') {
        setPortrait(youEl, L.portrait || youPortrait);
        npcEl.classList.remove('on');
      } else {
        npcEl.classList.remove('on');
        youEl.classList.remove('on');
      }
      full = String(L.text == null ? '' : L.text);
      textEl.textContent = '';
      shown = 0;
      typing = true;
      clearTimeout(timer);
      if (L.instant || opts.instant) { finishTyping(); return; }
      var speed = L.speed || opts.speed || 22;
      // 打字机单步：每次多显示一个字，遇逗号类标点、句末标点、换行时停顿更久
      function step() {
        if (!typing) return;
        if (shown >= full.length) { finishTyping(); return; }
        shown++;
        textEl.textContent = full.slice(0, shown);
        var ch = full.charAt(shown - 1);
        var d = speed;
        if ('，、；：'.indexOf(ch) >= 0) d = Math.max(d, 130);
        else if ('。！？…'.indexOf(ch) >= 0) d = Math.max(d, 240);
        else if (ch === '\n') d = Math.max(d, 90);
        timer = setTimeout(step, d);
      }
      step();
    }

    // 立即结束当前句打字：显示全文；该句有 choices 时生成选项按钮，否则设置「点击继续 / 点击结束」文案
    function finishTyping() {
      typing = false;
      clearTimeout(timer);
      textEl.textContent = full;
      var L = norm[idx] || {};
      if (L.choices && L.choices.length) {
        choicesShown = true;
        nextEl.style.display = 'none';
        L.choices.forEach(function (c) {
          // 为每个选项生成按钮：点击后以 c.value（缺省 "done"）结束对话并兑现 Promise
          var b = mk('button', 'sd-choice' + (c.primary ? ' primary' : ''), c.label);
          b.type = 'button';
          b.addEventListener('click', function (e) {
            e.preventDefault(); e.stopPropagation();
            finish(c.value == null ? 'done' : c.value);
          });
          choicesEl.appendChild(b);
        });
      } else {
        nextLabel.textContent = (idx >= norm.length - 1) ? '点击结束' : '点击继续';
      }
    }

    // 推进对话：正在打字则先补全；选项展示中不响应；已是最后一句则结束，否则渲染下一句
    function advance() {
      if (typing) { finishTyping(); return; }
      if (choicesShown) return;
      if (idx >= norm.length - 1) { finish('done'); return; }
      renderLine();
    }

    // 对话框键盘处理（捕获阶段）：Esc 取消、空格/回车推进，其余按键一律拦截防止边说话边走
    function onKey(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^F\d+$/.test(e.key || '')) return;
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopImmediatePropagation(); finish('cancel'); return;
      }
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault(); e.stopImmediatePropagation(); advance(); return;
      }
      /* 对话框开着时，别的游戏按键一律不放行（不然玩家会一边说话一边走）。 */
      e.stopImmediatePropagation();
    }

    // 点击对话框（选项按钮除外）推进对话
    wrap.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('.sd-choice')) return;
      advance();
    });

    // 结束并关闭对话框：移除 DOM 与键盘监听，以 value 兑现 talk() 返回的 Promise
    function finish(value) {
      if (!active || active.wrap !== wrap) return;
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey, true);
      try { wrap.remove(); } catch (e) { }
      var resolve = active.resolve;
      active = null;
      resolve(value);
    }

    document.addEventListener('keydown', onKey, true);
    active = { wrap: wrap, resolve: null, finish: finish };
    var promise = new Promise(function (resolve) { active.resolve = resolve; });
    renderLine();
    return promise;
  }

  // 外部关闭当前对话框：输入结束值 value（默认 "cancel"）
  function close(value) {
    if (active && active.finish) active.finish(value || 'cancel');
  }

  // 移除章节标题卡元素并去掉 body 上的 story-card-on 类
  function hideChapterCard() {
    var el = document.getElementById('storyChapterCard');
    if (el) { try { el.remove(); } catch (e) { } }
    document.body.classList.remove('story-card-on');
  }

  /* ---------- 章节标题卡 ---------- */
  // 播放章节标题动画：info 含 no/title/place；同一章节每个会话只播一次，opts.force 可强制重播；约 3.1 秒后自动移除
  function chapterCard(info, opts) {
    opts = opts || {};
    /* v2：章节名改过一轮，换 key 让新名字的卡片能重新播一次。 */
    var key = 'campusStoryCardSeen:v2:' + (info && info.id);
    if (!opts.force) {
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, '1');
      } catch (e) { }
    }
    var el = mk('div'); el.id = 'storyChapterCard';
    el.innerHTML =
      '<div class="scc-inner">' +
        '<div class="scc-line"></div>' +
        '<div class="scc-no"></div>' +
        '<div class="scc-title"></div>' +
        '<div class="scc-place"></div>' +
        '<div class="scc-line"></div>' +
      '</div>';
    el.querySelector('.scc-no').textContent = info.no || '';
    el.querySelector('.scc-title').textContent = info.title || '';
    el.querySelector('.scc-place').textContent = info.place || '';
    document.body.appendChild(el);
    document.body.classList.add('story-card-on');
    setTimeout(function () {
      try { el.remove(); } catch (e) { }
      if (!document.querySelector('#storyChapterCard')) document.body.classList.remove('story-card-on');
    }, 3100);
  }

  // 弹出结局面板：opts 可覆盖 tag/title/sub/html；返回面板元素，三个按钮分别执行继续逛逛、退出剧情、再玩一遍
  function ending(opts) {
    opts = opts || {};
    var wrap = document.createElement('div');
    wrap.id = 'storyEnding';
    wrap.innerHTML =
      '<div class="se-card">' +
        '<span class="se-tag">' + (opts.tag || '校园故事 · 完') + '</span>' +
        '<h2>' + (opts.title || '虚惊一场，明天照考') + '</h2>' +
        '<div class="se-sub">' + (opts.sub || '高数（微积分）月考试卷 · 已找回') + '</div>' +
        (opts.html ||
          '<p>冯国臣把那 3 份高数卷从 302 搬去了逸夫楼 306，忘了跟教务处说。302 少的 3 份，一直就在讲台的密封袋里。</p>' +
          '<p>明天的考试照常进行。至于西看台那个人——只能等考完再查了。</p>' +
          '<div class="se-item"><div class="se-ico">卷</div><div>' +
            '<b>高数（微积分）月考试卷 · A 卷</b>' +
            '<span>密封袋 · 骑缝章完好 · 共 3 份</span>' +
          '</div></div>') +
        '<div class="se-btns">' +
          '<button type="button" id="seClose">继续逛逛</button>' +
          '<button type="button" id="seExit">退出剧情</button>' +
          '<button type="button" id="seRestart" class="primary">再玩一遍</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    // 「继续逛逛」按钮：只移除结局面板
    wrap.querySelector('#seClose').onclick = function () { wrap.remove(); };
    // 「退出剧情」按钮：移除面板并点击 #storyExit，找不到则跳回首页
    wrap.querySelector('#seExit').onclick = function () { wrap.remove(); var exit = document.getElementById('storyExit'); if (exit) exit.click(); else location.href = '/'; };
    // 「再玩一遍」按钮：优先调用 Story.reset()，抛错则刷新页面
    wrap.querySelector('#seRestart').onclick = function () {
      try { if (window.Story && Story.reset) Story.reset(); else location.reload(); }
      catch (e) { location.reload(); }
    };
    return wrap;
  }

  // 对外暴露的 UI 接口：对话、关闭、隐藏章节卡、结局面板、是否打开、立绘生成、章节卡
  window.StoryUI = {
    talk: talk,
    close: close,
    hideChapterCard: hideChapterCard,
    ending: ending,
    // 是否有对话框正在显示，返回布尔值
    isOpen: function () { return !!active; },
    portraitFromSprite: portraitFromSprite,
    playerPortrait: playerPortrait,
    chapterCard: chapterCard
  };
})();
