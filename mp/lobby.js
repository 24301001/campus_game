(() => {
  'use strict';
  const desktop=document.documentElement.classList.contains('desktop-campus');
  const L = window.MPLook;
  /* --- 企划组公告（右上角📢 那颗）---------------------------------------------
     只发布我们的版本更新通知，玩家发不了 ⇒ 不走服务器：能写的人只有企划组，
     改一次文案本来就要跟着 lobby.js 一起上线，多一张表、多一套权限只多一处会错。
     新增一条就往数组**前面**加一项，id 只增不减；"看到哪了"记在
     localStorage['mpNoticeSeen']，浏览器级、不按账号分 —— 更新通知是给这台
     机器前面的人看的，换号不该再提示一遍没读过的旧闻。 */
  const NOTICES = [
    { id: 4, at: '2026-11-06T21:00:00+08:00', title: '登录窗小剧场与全校动态上线',
      body: '本游戏企划组：登录窗口和右上角都换了新样子。\n🎬 登录窗：右边照常填账号密码，左边多了一块像素小动画，每 5 秒换一幕 —— 食堂的猫、湖里的鸭子、能留言的公告板、操场上的乐跑，配一句话提醒。点「注册」时左栏自动收起，把地方让给表单。\n📊 全校动态：右上角新增「📊 动态」，一次看四块 —— 算法哥的刷题榜、食堂阿姨最常被问的话和点得最多的菜、学霸姐被问到最多的知识点、老丁最近收到的失物类别。二十秒自动刷新，只算最近七天。\n👕 另外修了几处小毛病：小人的胳膊改成绕肩膀前后摆，鸭子游的方向和头一致；验证码的缺口不再有一圈白边，白色滑块按钮也和轨道严丝合缝了。' },
    { id: 3, at: '2026-11-04T21:40:00+08:00', title: '每日任务与乐跑上线',
      body: '本游戏企划组：新增「每日任务」和「当前在线」。\n📋 每日任务：每天第一次进来送一份猫粮；到新体育馆旁边的操场，绕着跑道跑满五圈再送一份。一天最多两份，一份猫粮只能喂一次猫，同一只猫一天也只吃一次。\n👥 当前在线：右上角能看到现在校园里有谁，只显示头像和昵称。' },
    { id: 2, at: '2026-11-04T17:50:00+08:00', title: '管理后台与安全中心上线',
      body: '本游戏企划组：后台与安全系统已上线。管理端可以查看注册、日活和各小应用的使用情况，处理违规账号；安全端会记录每个 IP 的访问、识别扫站探测与反复试密码，并支持封禁 IP、一键开启维护模式。\n⚠️ 请同学们注意：本站是咱们自己的校园，请勿进行任何不安全行为，包括扫描端口或文件、爆破密码、注入攻击、刷接口压测等。所有请求都有记录，发现异常会直接封禁 IP，情节严重的连同账号一并处理。' },
    { id: 1, at: '2026-11-04T17:30:00+08:00', title: '新增公告通知',
      body: '本游戏企划组：新增公告通知更新。以后每次改版都会在「公告」里留一条，写着改了什么、什么时候改的。' }
  ];
  const NOTICE_SEEN_KEY = 'mpNoticeSeen';
  const root=document.createElement('div');root.id='mpRoot';
  root.innerHTML=`
    <div id="mpStatus" role="status" aria-live="polite" hidden></div>
    <button id="mpSelf" type="button" hidden title="个人中心"></button>
    <button id="mpMobileTools" type="button" aria-expanded="false" aria-label="打开校园功能" hidden>☰ 功能</button>
    <button id="mpSprite" type="button" hidden>🧍 玩家精灵</button>
    <button id="mpSummonGuard" type="button" hidden>📣 呼叫老丁</button>
    <button id="mpTaskToggle" type="button" hidden>📋 每日任务</button>
    <button id="mpPortalToggle" type="button" hidden>🌀 传送门</button>
    <button id="mpChatToggle" type="button" hidden>💬 我的聊天<span id="mpChatUnread" hidden>0</span></button>
    <button id="mpWeatherToggle" type="button" hidden>🌤 天气</button>
    <button id="mpSoloCanteen" type="button" hidden>🍜 进入食堂</button>
    <button id="mpSoloExit" type="button" hidden>退出单机 · 登录</button>
    <!-- 右上角两颗：公告（企划组发，只报更新）｜留言板（全校谁都能发）。
         2026-11-04 用户口径：「把原来的公告栏改名叫做留言板，然后旁边加一个新的按钮是公告」。
         ⚠️ 两颗包在一个 flex 容器里，不要各自绝对定位 —— 按钮宽度会随未读数、字体变，
            写死 right 的两颗迟早叠在一起。 -->
    <div id="mpTopBtns" hidden>
      <button id="mpTutorialToggle" type="button" title="游玩教程">📜<span class="mp-btn-txt"> 游玩教程</span></button>
      <button id="mpForumToggle" type="button" title="校园论坛">🗣<span class="mp-btn-txt"> 论坛</span></button>
      <button id="mpNoticeToggle" type="button">📢<span class="mp-btn-txt"> 公告</span><span id="mpNoticeDot" hidden>●</span></button>
      <button id="mpBoardToggle" type="button">📌<span class="mp-btn-txt"> 留言板</span><span id="mpUnread" hidden>0</span></button>
      <button id="mpOnlineToggle" type="button" title="当前在线">👥<span class="mp-btn-txt"> 在线</span><span id="mpOnlineNum">0</span></button>
      <button id="mpPulseToggle" type="button" title="全校动态">📊<span class="mp-btn-txt"> 动态</span></button>
    </div>
    <div id="mpRunHud" hidden><b>🏃 乐跑</b><span id="mpRunText"></span></div>
    <section id="mpNotice" class="mp-panel" hidden aria-label="公告">
      <div class="mp-head"><span class="mp-title">公告 · 更新通知</span><button class="mp-icon" id="mpNoticeClose" aria-label="关闭公告">×</button></div>
      <div id="mpNoticeList"></div>
      <div id="mpNoticeFoot" class="mp-notice-foot">本栏只发布企划组的版本更新通知。</div>
    </section>
    <section id="mpTask" class="mp-panel" hidden aria-label="每日任务">
      <div class="mp-head"><span class="mp-title">每日任务</span><button class="mp-icon" id="mpTaskClose" aria-label="关闭每日任务">×</button></div>
      <div id="mpTaskBody"></div>
      <div class="mp-task-foot">每天零点（北京时间）重新开始。</div>
    </section>
    <section id="mpPortal" class="mp-panel" hidden aria-label="传送门">
      <div class="mp-head"><span class="mp-title">🌀 传送门</span><button class="mp-icon" id="mpPortalClose" aria-label="关闭传送门">×</button></div>
      <div id="mpPortalBody"></div>
      <div class="mp-task-foot">点一下直接站到门口，不用自己走过去。</div>
    </section>
    <section id="mpOnline" class="mp-panel" hidden aria-label="当前在线">
      <div class="mp-head"><span class="mp-title">当前在线</span><button class="mp-icon" id="mpOnlineClose" aria-label="关闭当前在线">×</button></div>
      <div id="mpOnlineList"></div>
      <div class="mp-notice-foot">这里只看得到头像和昵称，点不开个人资料。</div>
    </section>
    <section id="mpPulse" class="mp-panel" hidden aria-label="全校动态">
      <div class="mp-head"><span class="mp-title">📊 全校动态</span><button class="mp-icon" id="mpPulseClose" aria-label="关闭动态">×</button></div>
      <div id="mpPulseBody"><div class="mp-empty">正在读取…</div></div>
      <div class="mp-notice-foot">每 20 秒自动刷新 · 只显示最近 7 天的公开数字</div>
    </section>
    <section id="mpTutorial" class="mp-tut" hidden aria-label="游玩教程">
      <div class="mp-tut-shade" data-close="1"></div>
      <div class="mp-tut-board" role="dialog" aria-modal="true" aria-label="像素校园游玩指南">
        <i class="mp-tut-nail tl"></i><i class="mp-tut-nail tr"></i><i class="mp-tut-nail bl"></i><i class="mp-tut-nail br"></i>
        <div class="mp-tut-paper">
          <button class="mp-tut-close" id="mpTutorialClose" aria-label="关闭">×</button>
          <div class="mp-tut-grain"></div>
          <div class="mp-tut-fold"></div>
          <div class="mp-tut-scroll">
            <h2>像素校园 · 游玩指南</h2>
            <p class="sub">北京交通大学 · 校园漫游</p>

            <h3>这是什么</h3>
            <p>像素校园是一个可以联机逛的校园小世界：散步、进楼、聊天，也可以喂猫、跑步、打球，或去游戏厅玩一局。</p>

            <h3>怎么开始</h3>
            <ul>
              <li>输入昵称和密码，创建或登录你的角色。</li>
              <li>用方向键或 W A S D 在地图上移动。</li>
              <li>走到楼门口按 F 进门；靠近同学或老师按 E 说话。</li>
              <li>右上角有论坛、公告、留言板、在线四个入口。</li>
              <li>滚轮或 + / - 缩放，按 0 回到默认；按 Esc 关闭面板。</li>
            </ul>

            <h3>校园里能做什么</h3>
            <ul>
              <li>逛建筑：教学楼、图书馆、食堂、体育馆、操场，进楼看看教室里在做什么。</li>
              <li>交朋友：论坛发帖、留言板留言、私信、看大家的主页和动态。</li>
              <li>每日任务：每天领一份猫粮；去操场跑满五圈，还能再领一份。</li>
              <li>喂猫与图鉴：校园里的猫可以喂，喂过的会记进猫猫图鉴。</li>
              <li>运动与游戏：乐跑、羽毛球、篮球，游戏厅里还有牌局。</li>
            </ul>

            <h3>小提示</h3>
            <p>名字和密码记好，下次回来还是你。人多时看「在线」，有问题去论坛或留言板说一声。</p>

            <div class="sign">
              <span>欢迎来到像素校园，祝你逛得开心</span>
              <i class="mp-tut-seal">像素<br>校园</i>
            </div>
          </div>
          <div class="mp-tut-hint">向下滑动可看完整指南 ↓</div>
        </div>
      </div>
    </section>
    <section id="mpForum" class="mp-panel" hidden aria-label="校园论坛">
      <div class="mp-head"><span class="mp-title" id="mpForumTitle">校园论坛</span><button class="mp-icon" id="mpForumClose" aria-label="关闭论坛">×</button></div>
      <div id="mpForumListView" class="mp-forum-view">
        <div class="mp-forum-bar">
          <span class="mp-muted" id="mpForumCount"></span>
          <button type="button" id="mpForumRefresh" class="mp-secondary" title="刷新帖子">↻</button>
          <button type="button" id="mpForumNew" class="mp-primary">＋ 发帖</button>
        </div>
        <div id="mpForumList"><div class="mp-empty">正在读取帖子…</div></div>
        <div class="mp-notice-foot">置顶优先，其余按时间倒序 · 点开可以留言和点赞</div>
      </div>
      <div id="mpForumCompose" class="mp-forum-view" hidden>
        <form id="mpForumForm">
          <label class="mp-forum-label">标题<input id="mpForumTitleInput" class="mp-field" maxlength="60" placeholder="给帖子起个标题（1–60 字）" required></label>
          <label class="mp-forum-label">正文<textarea id="mpForumContent" class="mp-field" maxlength="2000" rows="6" placeholder="写点什么…（1–2000 字）" required></textarea></label>
          <div class="mp-forum-actions"><button type="button" id="mpForumCancel" class="mp-secondary">取消</button><button class="mp-primary" id="mpForumSubmit">发布</button></div>
          <div id="mpForumError" class="mp-error" role="alert"></div>
        </form>
      </div>
      <div id="mpForumDetail" class="mp-forum-view" hidden>
        <div class="mp-forum-bar"><button type="button" id="mpForumBack" class="mp-secondary">← 返回列表</button></div>
        <div id="mpForumDetailBody"></div>
        <div id="mpForumDetailError" class="mp-error" role="alert" style="padding:0 12px 8px"></div>
      </div>
    </section>
    <section id="mpBoard" class="mp-panel" hidden aria-label="留言板">
      <div class="mp-head"><span class="mp-title">留言板 · 全校</span><button class="mp-icon" id="mpBoardClose" aria-label="关闭留言板">×</button></div>
      <div id="mpBoardList"><div class="mp-empty">还没有人留言，说第一句吧。</div></div>
      <form id="mpBoardForm" class="mp-compose"><input id="mpBoardInput" class="mp-field" maxlength="200" placeholder="输入留言，按回车发送" aria-label="留言内容"><button class="mp-primary">发送</button></form>
      <div id="mpBoardError" class="mp-error" role="alert" style="padding:0 10px"></div>
    </section>
    <section id="mpChat" class="mp-panel" hidden aria-label="私聊">
      <div class="mp-head"><span id="mpChatAvatar"></span><span id="mpChatTitle"></span><button type="button" id="mpChatHistory" class="mp-chat-history" title="查看与这位玩家的聊天记录">聊天记录</button><button type="button" id="mpChatReport" class="mp-chat-history" title="举报这位玩家">举报</button><button type="button" id="mpChatBlock" class="mp-chat-history" title="拉黑后双方都不能再发私聊">拉黑</button><button type="button" class="mp-chat-close" id="mpChatClose" title="收起私聊面板，聊天记录不会丢" aria-label="收起私聊面板">收起</button></div>
      <div id="mpChatLog"></div>
      <form id="mpChatForm"><textarea id="mpChatInput" class="mp-field" maxlength="500" rows="1" placeholder="输入消息，Enter 发送" aria-label="私聊消息"></textarea><button class="mp-primary">发送</button></form>
      <div id="mpChatError" class="mp-error" role="alert" style="padding:0 10px"></div>
    </section>
    <section id="mpChatList" class="mp-panel" hidden aria-label="我的聊天">
      <div class="mp-head"><span class="mp-title">💬 我的聊天</span><button class="mp-icon" id="mpChatListClose" aria-label="关闭我的聊天">×</button></div>
      <div id="mpChatListBody"></div>
    </section>
    <div id="mpAuthShade" hidden><section id="mpAuth" class="mp-panel" aria-label="大厅登录">
      <div class="mp-auth-art" aria-hidden="true"><div class="mp-auth-stage"><canvas id="mpAuthArt"></canvas></div><p class="mp-auth-tip" id="mpAuthTip"></p><div class="mp-auth-dots" id="mpAuthDots"><i class="on"></i><i></i><i></i><i></i></div></div>
      <div class="mp-auth-main">
    ${desktop?'<h2>像素校园</h2><p>北京交通大学 · 联机大厅</p>':'<h2>进入联机大厅</h2><p>注册或登录后，就能看见同场景的同学。</p>'}
      <div class="mp-tabs"><button type="button" class="mp-secondary" id="mpLoginTab">登录</button><button type="button" class="mp-secondary" id="mpRegisterTab">注册</button></div>
      <form id="mpAuthForm" autocomplete="off"><input id="mpName" class="mp-field" minlength="2" maxlength="16" placeholder="昵称（2–16 字）" autocomplete="off" required><input id="mpPass" class="mp-field" type="password" minlength="8" placeholder="密码（至少 8 位）" autocomplete="new-password" required><div id="mpPassMeter" class="mp-pass" hidden><div class="mp-pass-bars"><i></i><i></i><i></i><i></i></div><span id="mpPassHint" class="mp-pass-hint"></span></div><div id="mpNameHint" class="mp-name-hint" hidden></div><div id="mpCapBox" class="mp-cap" hidden><div class="mp-cap-stage" id="mpCapStage"><img id="mpCapBg" alt="验证图片" draggable="false"><img id="mpCapPiece" class="mp-cap-piece" alt="拼图块" draggable="false"><span id="mpCapLoading" class="mp-cap-loading">验证图片加载中…</span></div><div class="mp-cap-track" id="mpCapTrack"><div class="mp-cap-fill" id="mpCapFill"></div><div class="mp-cap-knob" id="mpCapKnob" role="slider" tabindex="0" aria-label="拖动完成验证" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">»</div></div><div class="mp-cap-foot"><span id="mpCapState" class="mp-cap-state">按住滑块，把碎片拖进缺口</span><button type="button" id="mpCapRefresh" class="mp-cap-refresh">换一张</button></div></div><label id="mpAuthPhotoLine" hidden>选择照片在浏览器生成卡通小人（可选，照片不上传）<input id="mpAuthPhoto" type="file" accept="image/*" class="mp-field"></label><div id="mpAuthLookPreview" hidden></div><button class="mp-primary" id="mpAuthSubmit">登录并进入</button><div id="mpAuthError" class="mp-error" role="alert"></div></form>
      <button type="button" class="mp-secondary" id="mpSolo">暂时单机游览</button>
      </div>
    </section></div>
    <div id="mpProfileShade" hidden><section id="mpProfile" class="mp-panel" aria-label="个人主页"><div class="mp-head"><span class="mp-title" id="mpProfileTitle">个人中心</span><button class="mp-icon" id="mpProfileClose" aria-label="关闭主页">×</button></div><div id="mpProfileBody"></div></section></div>
    <div id="mpLookShade" hidden><section id="mpLook" class="mp-panel" aria-label="设置我的形象"><div class="mp-head"><span class="mp-title">设置我的形象</span><button class="mp-icon" id="mpLookClose" aria-label="关闭形象设置">×</button></div><div id="mpLookBody"></div></section></div>
    ${desktop?'<div id="mpNearby" class="mp-panel" hidden><div id="mpNearbyWho"></div><div class="mp-near-actions"><button type="button" id="mpNearbyChat" class="mp-primary">发起私聊</button><button type="button" id="mpNearbyProfile" class="mp-secondary">查看主页</button></div></div>':'<div id="mpNearby" class="mp-panel" hidden><div id="mpNearbyWho"></div><div class="mp-near-actions"><button type="button" id="mpNearbyChat" class="mp-primary">💬 发起私聊</button><button type="button" id="mpNearbyProfile" class="mp-secondary">查看主页</button></div></div>'}
    <section id="mpGuard" class="mp-panel" hidden aria-label="地图上和老丁对话"><div class="mp-head"><span class="mp-title">保安 · 老丁</span><button id="mpGuardClose" class="mp-icon" aria-label="关闭老丁对话">×</button></div><div id="mpGuardLog" role="log" aria-live="polite"></div><div id="mpGuardQuick" role="group" aria-label="快捷功能"><button type="button" data-act="lost_search">找失物</button><button type="button" data-act="lost_intake">登记失物</button><button type="button" data-act="repair">报修</button><button type="button" data-act="claim">认领核对</button></div><form id="mpGuardForm"><button type="button" id="mpGuardPhoto" title="拍照或选图——找东西、认证件">图</button><input id="mpGuardFile" type="file" accept="image/*" hidden><input id="mpGuardInput" class="mp-field" maxlength="500" placeholder="和老丁说句话，回车发送" aria-label="给老丁发消息"><button class="mp-primary">发送</button></form></section>
    <iframe id="mpGuardBridge" src="about:blank" hidden title="老丁对话服务"></iframe>
    ${desktop?'<div id="mpMenu" class="mp-panel" hidden><button id="mpMenuChat">发起对话</button><button id="mpMenuProfile">个人主页</button></div>':'<div id="mpMenu" class="mp-panel" hidden><button id="mpMenuChat">💬 发起对话</button><button id="mpMenuProfile">👤 个人主页</button></div>'}
    <div id="mpReportShade" hidden><section id="mpReport" class="mp-panel" aria-label="举报玩家">
      <div class="mp-head"><span class="mp-title" id="mpReportTitle">举报</span><button class="mp-icon" id="mpReportClose" aria-label="关闭举报">×</button></div>
      <p class="mp-muted" id="mpReportHint"></p>
      <textarea id="mpReportReason" class="mp-field" maxlength="200" rows="3" placeholder="请写清楚举报理由（2–200 字）"></textarea>
      <div class="mp-near-actions"><button type="button" id="mpReportSubmit" class="mp-primary">提交举报</button></div>
      <div id="mpReportError" class="mp-error" role="alert"></div>
    </section></div>
    `;
  document.body.append(root);
  /* ===== 全局常量、工具函数与校园卡 HUD ===== */
  // 取元素快捷函数 $ 与本地保存登录令牌的键名 tokenKey
  const $=id=>document.getElementById(id), tokenKey='mpToken';
  // 校园卡 HUD。保留模块自己的按钮、事件、未读数和 hidden 状态。
  function mountCampus(){
    // 创建一个带 id 的元素并挂到指定父节点（HUD 搭骨架用的小工具）
    const make=(tag,id,parent)=>{
      const el=document.createElement(tag);el.id=id;parent.append(el);return el;
    };
    const dock=make('nav','campusDock',root), menu=$('mpTopBtns');
    dock.setAttribute('aria-label','校园快捷栏');
    const social=make('div','campusSocial',root);
    const map=make('div','campusMap',root);
    const more=make('button','campusMore',dock), tools=make('button','campusTools',map);
    const tray=make('section','campusTray',root);
    tray.setAttribute('aria-label','地图工具');
    tools.setAttribute('aria-controls',tray.id);
    more.setAttribute('aria-controls',menu.id);
    const hud=$('hud'), row=document.createElement('div'), locBox=document.createElement('div');
    row.className='hud-row';locBox.className='hud-loc';
    const label=document.createElement('span');label.id='campusLocation';
    locBox.append(label);row.append(locBox);
    const raw=$('hudpos');
    raw.hidden=true;
    hud.replaceChildren(row,raw,$('hudctr'),$('mobileHint'));
    const hints=document.createElement('div');hints.className='hud-keys';
    hints.innerHTML=`
      <span><kbd>WASD</kbd><kbd>方向键</kbd>移动</span>
      <span><kbd>滚轮</kbd><kbd>＋</kbd><kbd>－</kbd>缩放</span>
      <span><kbd>0</kbd>看全图</span>
      <span><kbd>1</kbd>原尺寸</span>
    `;
    tray.append($('zoom'),$('coordHud'),hints);
    // 把地图的亮度条挪进地图工具抽屉（放好一次后断开监听）
    function placeBrightness(){
      const bar=$('wxBright');
      if(bar){tray.insertBefore(bar,$('coordHud'));brightnessWatcher.disconnect()}
    }
    const brightnessWatcher=new MutationObserver(placeBrightness);
    brightnessWatcher.observe(document.body,{childList:true});placeBrightness();
    const zone=make('div','campusZone',root);
    // 每行 14 个像素，透明像素用点表示。
    const art={
      shirt:'..###....###../. #bbb####bbb#./#bwwbbbbbbwwb#/#bwbbbaabbbwb#/#bbbbbaabbbbb#/#aaaabbbbaaaa#/####bbbbbb####/...#bbwbbb#.../...#bbwwbb#.../...#bbbbbb#.../...#aaaaaa#.../...########...',
      cat:'.##........##./.#o#......#o#./.#po######op#./.#oooyyyyooo#./#yoooyyyyoooy#/#yyyyyyyyyyyy#/#yy##yyyy##yy#/#ww##wwww##ww#/#ppwww##wwwpp#/.#wwwwwwwwww#./..#wwwwwwww#../...########...',
      task:'.....####...../..###yyyy###../.#oo#yyyy#oo#./.#ow######wo#./.#owwwwwwwwo#./.#owwwwwwgwo#./.#owwgwwggwo#./.#owwggggwwo#./.#owwwggwwwo#./.#owwwwwwwwo#./.#owddddddwo#./.#oooooooooo#./..##########..',
      portal:'......##....../.....#bb#...../....#bwwb#..y./.y.#bwwwbb#.../...#bwwbba#.../...#bwbbaa#.../....#bbaa#..y./.....#aa#...../..###.##.###../.#vvv####vvv#./#vv########vv#/#avvbbbbbbvva#/.#aaaaaaaaaa#./..##########..',
      friends:'....####....../...#oooo#.###./..#oyyyyo#bbb# /..#oyyyyo#yby# /..#yyyyyy#yyy# /...#yyyy##yyy# /....####..###./..##gggg##bbb#/.#gggwwggg#bb#/#ggggwwgggg#a#/#tttggggttt###/############..',
      more:'....######..../...#oooooo#.../..##########../.#rrrwwwwrrr#./#rrrwwwwwwrrr#/#rrrwwwwwwrrr#/#rrrrrrrrrrrr#/#o##########o#/#o#yyyyyyyy#o#/#o#yy####yy#o#/#o#yyyyyyyy#o#/.#oooooooooo#./..##########..',
      chat:'..##########../.#wwwwwwwwww#./#wwwwwwwwwwww#/#wwwwwwwwwwww#/#ww##w##w##ww#/#ww##w##w##ww#/#wwwwwwwwwwww#/#dddddddddddd#/.##ddd#######./..#dd#......../..#d#........./..##..........',
      weather:'....o........./.o.....o....../...yyyy......./..yyyyyy.###../o.yyyyyy#www#./..yyyy##wwww#./...yy#wwwwwww#/....#wwwwwwww#/....#dddddddd#/.....########.',
      map:'.####....####./#gggg####gggg#/#ggwg#ddd#ggg#/#ggwg#ddd#wwg#/#ggww#ddd#wgg#/#gggw#www#wgg#/#gggg#wdd#wgg#/#gggg#wdd#wgg#/#gggg#wdd#wwg#/.####dddd####./.....####.....',
      book:'..##########../.#bbbbbbbbba#./.#bwwwwwwbba#./.#bbbbbbbbba#./.#bwwwwbbbba#./.#bbbbbbbbba#./.#bbbbbbbbba#./.###########../.#wwwwwwwww#../..##########..',
      notice:'.........##.../.......##r#.../.....##rrr#.../.####rrrrr###./#yyw#rrrrr#yy#/#yyw#rrrrr#yy#/.####rrrrr###./..#o###rrr#.../..#oo# .##r#.../...###...##...',
      pin:'.....######.../....#rrrrrr#../.....#rrwr#.../....#rrrwr#.../...#rrrrrrr#../..#rrrrrrrr#../...########.../.....#d#....../....#d#......./...##.........',
      pulse:'..........###./.........#rrr#/.....###.#rrr#/....#yyy##rrr#/#### #yyy##rrr#/#ggg##yyy##rrr#/#ggg##yyy##rrr#/#ttt##ooo##ooo#/##############'
    };
    const palette={'#':'#243542',o:'#d98743',y:'#ffce71',r:'#f26850',w:'#fffbea',d:'#accdda',g:'#67d7a4',t:'#32998d',b:'#65c8ef',a:'#4469ab',p:'#ff9288',v:'#bb9bf8'};
    // 把像素点阵画成 16×16 的内联 SVG 图标字符串
    function icon(key){
      const rows=art[key].replaceAll(' ','').split('/');
      const paths={};
      rows.forEach((row,y)=>[...row].forEach((c,x)=>{
        if(palette[c])paths[c]=(paths[c]||'')+'M'+(1+x)+' '+(Math.floor((16-rows.length)/2)+y)+'h1v1h-1z';
      }));
      return '<svg aria-hidden="true" viewBox="0 0 16 16" shape-rendering="crispEdges">'+Object.entries(paths).map(([c,d])=>'<path fill="'+palette[c]+'" d="'+d+'"/>').join('')+'</svg>';
    }
    // 装扮按钮：换成像素图标+文字并保留角标，同时同步面板展开状态与标题图标
    function dress(id,key,label,tip,panel){
      const b=$(id);if(!b)return;
      const badge=b.querySelector('[id]');
      b.removeAttribute('title');b.dataset.tip=tip||label;b.setAttribute('aria-label',tip||label);
      b.innerHTML=icon(key)+'<span>'+label+'</span>';if(badge)b.append(badge);
      if(panel){
        const p=document.querySelector(panel);
        if(p){
          // 监听面板 hidden 变化，实时同步按钮的 aria-expanded
          const sync=()=>b.setAttribute('aria-expanded',String(!p.hidden));
          new MutationObserver(sync).observe(p,{attributes:true,attributeFilter:['hidden']});sync();
          const title=p.querySelector('.mp-title,.cdx-title');
          if(title&&!title.id){title.textContent=title.textContent.replace(/^[^\u4e00-\u9fff]+/,'');title.insertAdjacentHTML('afterbegin',icon(key))}
        }
      }
    }
    dock.prepend($('mpSprite'),$('mpTaskToggle'),$('mpPortalToggle'));
    social.append($('mpChatToggle'),$('mpOnlineToggle'));
    map.prepend($('mpWeatherToggle'));
    menu.append($('mpSummonGuard'));
    dress('mpSprite','shirt','装扮','玩家精灵 · 设置形象','#mpLookShade');
    dress('mpTaskToggle','task','任务','每日任务','#mpTask');
    dress('mpPortalToggle','portal','传送','校园传送门','#mpPortal');
    dress('mpChatToggle','chat','聊天','我的聊天','#mpChatList');
    dress('mpOnlineToggle','friends','在线','当前在线玩家','#mpOnline');
    dress('mpWeatherToggle','weather','天气','海淀区天气','#wx-hud');
    dress('campusMore','more','更多','校园菜单');
    dress('campusTools','map','地图','地图工具');
    for(const [id,key,name] of [['Tutorial','book','游玩教程'],['Forum','chat','校园论坛'],['Notice','notice','公告'],['Board','pin','留言板'],['Pulse','pulse','全校动态']])
      dress('mp'+id+'Toggle',key,name,name,'#mp'+id);
    dress('mpSummonGuard','notice','呼叫老丁','呼叫老丁','#mpGuard');
    const weather=$('wx-hud');
    if(weather){
      // 把地图天气条里的温度同步到「天气」按钮文字上
      const showWeather=()=>{
        const text=weather.querySelector('.wx-t')?.textContent;
        $('mpWeatherToggle').querySelector('span').textContent=text&&!text.includes('—')?text:'天气';
      };
      new MutationObserver(showWeather).observe(weather,{childList:true});showWeather();
    }
    const clock=make('time','campusClock',$('hud').querySelector('.hud-row'));
    // 刷新时钟显示（时:分），每 15 秒走一次
    function tick(){clock.textContent=new Date().toTimeString().slice(0,5)}
    tick();setInterval(tick,15000);
    const sky='<svg class="campus-sky" viewBox="0 0 86 32" aria-hidden="true" shape-rendering="crispEdges"><path fill="#40807a" d="M0 32V22h5v-5h6v5h5v-9h8v7h9V10h6v22zm56 0V16h5v-5h10v10h7v-5h5v9h3v7"/><path fill="#a1d9ae" d="M11 30V19h19v-4h7v-4h4V7h4v4h4v4h7v4h19v11"/><path fill="#f5dfac" d="M36 30V13h14v17M16 21h18v8H16zm36 0h18v8H52z"/><path fill="#f37b5d" d="M42 8V0h11v5h-9v3zm-9 7v-3h4V9h4V7h4v2h4v3h4v3z"/><path fill="#215453" d="M18 23h3v4h-3zm5 0h3v4h-3zm5 0h3v4h-3zm27 0h3v4h-3zm5 0h3v4h-3zm5 0h3v4h-3zM40 30v-6h6v6zm1-13h4v4h-4z"/><path fill="#75bd92" d="M3 31v-8h3v-4h5v4h3v8zm68 0v-8h4v-5h5v5h3v8z"/></svg>';
    $('mpAuth').querySelector('h2').insertAdjacentHTML('beforeend',sky);
    // 把地图模块后加的按钮（邀请、猫猫图鉴）搬进 HUD 并装扮成像素图标
    function modules(){
      const invite=$('campusInviteToggle'),cat=$('catDexBtn');
      if(invite&&!invite.dataset.tip){more.before(invite);dress(invite.id,'friends','邀请','邀请好友','#campusInviteOverlay')}
      if(cat&&!cat.dataset.tip){$('mpTaskToggle').before(cat);dress(cat.id,'cat','图鉴','猫咪图鉴','.cdx-shade')}
      if(cat&&invite)watch.disconnect();
    }
    const watch=new MutationObserver(modules);
    watch.observe(document.body,{childList:true});watch.observe(root,{childList:true});modules();
    // 展开/收起「更多」菜单或地图工具抽屉（同一时刻只开一个）
    function toggle(which){
      menu.classList.toggle('expanded',which===more);
      tray.hidden=which!==tools;
      for(const b of [more,tools])b.setAttribute('aria-expanded',String(which===b));
    }
    toggle(null);
    for(const b of [more,tools])b.onclick=()=>{
      const open=b.getAttribute('aria-expanded')!=='true';
      if(open){closeTopPanels();if(!$('mpChat').hidden)closeChat()}
      toggle(open?b:null);
      if(open&&b===more)menu.querySelector('button').focus({preventScroll:true});
    };
    document.addEventListener('pointerdown',e=>{
      if((!tray.hidden||menu.classList.contains('expanded'))&&!e.target.closest('#campusMore,#campusTools,#mpTopBtns,#campusTray'))toggle(null);
      const w=$('wx-hud');if(w&&!w.hidden&&!e.target.closest('#mpWeatherToggle,#wx-hud'))w.hidden=true;
    },true);
    menu.addEventListener('click',()=>toggle(null));
    document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(menu.classList.contains('expanded'))more.focus();toggle(null);if($('wx-hud'))$('wx-hud').hidden=true}});
    let previous='',timer;
    const loc=raw;label.textContent=raw.textContent.split('  (')[0].replace(/^\(.*/, '')||'北京交通大学';
    if(loc)new MutationObserver(()=>{
      const name=loc.textContent.replace(/\s*\(-?\d+,\s*-?\d+\)$/, '')||'北京交通大学';if(name===previous)return;
      label.textContent=name;
      previous=name;clearTimeout(timer);zone.classList.remove('show');
      timer=setTimeout(()=>{zone.textContent=name;zone.classList.add('show')},650);
    }).observe(loc,{childList:true});
  }
  if(!desktop){
  $('mpMobileTools').addEventListener('click',()=>{
    const open=root.classList.toggle('mp-mobile-tools-open');
    $('mpMobileTools').setAttribute('aria-expanded',String(open));
    $('mpMobileTools').textContent=open?'× 收起':'☰ 功能';
  });
  for(const id of ['mpSprite','mpSummonGuard','mpTaskToggle','mpPortalToggle','mpChatToggle','mpWeatherToggle'])
    $(id).addEventListener('click',()=>{
      root.classList.remove('mp-mobile-tools-open');
      $('mpMobileTools').setAttribute('aria-expanded','false');
      $('mpMobileTools').textContent='☰ 功能';
    });
  }else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mountCampus,{once:true});else mountCampus();

  /* ===== 大厅运行状态变量 ===== */
  let token='',me=null,ws=null,chatWith=null,authMode='login',authLook=null,showLookPrompt=false,retries=0,reconnectTimer=0,connectTimer=0,pingTimer=0,moveAt=0,lastMove='',scene='out',unread=0,chatUnread=new Map(),menuUser=null,menuAnchor=null,boardSending='',nearUser=null,profileUser=null,guardReady=false,guardOpening=false,soloMode=false,offlineSolo=false,allowReconnect=true,lastRx=0,netTimer=0;
  const chatListLoading=new Set();
  const peers=new Map(),profiles=new Map(),chatCache=new Map(),pending=new Map(),seenMsgs=new Set(),chatMore=new Map(),chatOldest=new Map();
  /* 拉黑名单：服务端在 welcome 里一次性下发，之后每次拉黑/解除都整份替换。
     没发出去的私聊用一个很大的假 msgId 排在最后，气泡旁边打红感叹号。 */
  let blocks=new Set(),failedSeq=0;
  /* 联机鸭子状态：服务器 10 Hz 广播 {list:[{x,y,dir,bite,land,tgt}]}。
     地图的 animateWater 每帧读它做插值，联机时不再本地各算一份（2026-11-25）。 */
  let duckNet=null;
  let boardItems=[],look=L.fallback,boardTimer=0,menuAt=0;
  /* 论坛：列表、详情、防抖刷新和发送锁。帖子正文只在详情里拉，列表只拿摘要。 */
  let forumItems=[],forumDetailId=0,forumTimer=0,forumBusy=false,forumSeq=0,reportCtx=null;
  let taskState=null,onlineUsers=[],onlineTimer=0,runHudKey='',pulseTimer=0;
  let statusTimer=0;
  /* ===== 顶部状态提示与断线重连 ===== */
  /* keep=false 的那条到点先淡出再收起；keep=true 是"连接中断，正在重连…"这类要一直挂着的状态。
     ⚠️ 淡出用 class 不用 hidden：hidden 是瞬时消失，用户报的就是"老丁已到达"那条硬挂在地图顶上。 */
  /* keep=true 表示一直挂着不撤（网络中断这类要人看见的状态）；
     要它自己消失就传 keep=false 并用 ms 指定停留时长。 */
  // 顶部状态条：显示一句提示，keep=false 时到点淡出，keep=true 常驻
  function status(text,keep=false,ms=4200){const e=$('mpStatus');clearTimeout(statusTimer);e.classList.remove('mp-fade');e.textContent=text;e.hidden=!text;if(text&&!keep)statusTimer=setTimeout(()=>{e.classList.add('mp-fade');statusTimer=setTimeout(()=>{e.hidden=true;e.classList.remove('mp-fade')},420)},ms)}
  /* A silent half-open socket needs its own timeout; a close event is not guaranteed.
     Both failure paths keep the current player in the map and retry in the background. */
  const RX_STALL_MS=32000;
  // 网络静默断开时自动切到单机游览，并在后台继续重连
  function enterOfflineSolo(){
    if(!me||soloMode||!allowReconnect)return;
    offlineSolo=true;MP.connected=false;peers.clear();connectedUI(false);
    $('mpSoloCanteen').hidden=false;$('mpSoloExit').hidden=false;
    status('网络中断，已自动进入单机游览；正在后台重连…',true);
  }
  // 安排一次指数退避的自动重连（间隔上限 30 秒）
  function scheduleReconnect(){if(!allowReconnect||!token)return;enterOfflineSolo();retries++;clearTimeout(reconnectTimer);reconnectTimer=setTimeout(connect,Math.min(30000,1000*2**Math.min(retries-1,5)))}
  /* ===== 接口请求、令牌与游客单机登录 ===== */
  // 生成带登录令牌的请求头
  function authHeader(){return {'Content-Type':'application/json',Authorization:'Bearer '+token}}
  // 调用 /api/mp 下的接口：统一带令牌、解析 JSON、抛出错误并支持超时
  async function api(path,options={}){
    const {timeout=0,...rest}=options;
    let ctrl=null,timer=0;
    if(timeout){ctrl=new AbortController();rest.signal=ctrl.signal;timer=setTimeout(()=>ctrl.abort(),timeout)}
    try{
      const r=await fetch('/api/mp'+path,{...rest,headers:{...authHeader(),...(rest.headers||{})}});
      let data=await r.json();
      if(!r.ok)throw Error(data.error||'请求失败');
      return data;
    }catch(e){
      if(e.name==='AbortError')throw Error('请求超时，请检查网络后重试');
      throw e;
    }finally{if(timer)clearTimeout(timer)}
  }
  // 保存或清除登录令牌（同步写入 localStorage）
  function saveToken(v){token=v;try{v?localStorage.setItem(tokenKey,v):localStorage.removeItem(tokenKey)}catch{}}
  // 生成随机客户端 ID，用于留言、私聊、发帖去重
  function clientId(){if(crypto?.randomUUID)return crypto.randomUUID();const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);return [...bytes].map(x=>x.toString(16).padStart(2,'0')).join('')}
  // 游客一键单机登录：先注册随机游客账号再登录，返回结果
  async function soloSignIn(){
    if(!cap.ticket)throw Error('请先完成拖动验证，再点击暂时单机游览');
    const guest={nickname:'游客'+clientId().slice(0,8),password:clientId()+clientId()};
    if(!cap.ticket)throw Error('请先完成拖动验证，再点击暂时单机游览');
    try{await api('/register',{method:'POST',body:JSON.stringify({...guest,captchaTicket:cap.ticket})})}
    finally{cap.ticket='';capLoad()}
    const result=await api('/login',{method:'POST',body:JSON.stringify(guest)});
    token=result.token;me=result.user;look=me.look;soloMode=true;
    try{sessionStorage.setItem('mpGuest',result.token)}catch{}
    try{localStorage.setItem('mpNickname',guest.nickname)}catch{}
    return result;
  }
  // 切到单机游览界面：收起登录窗、露出单机按钮并提示
  function soloUi(msg='单机游览中，可进入食堂与 NPC 功能'){hideAuth();$('mpSoloCanteen').hidden=false;$('mpSoloExit').hidden=false;status(msg,true)}
  // 当前所在场景：室内返回房间 key，否则为室外 out
  function currentScene(){return typeof CENTER!=='undefined'&&CENTER.active&&CENTER.room?CENTER.room.key:'out'}
  // 自己的坐标与朝向（室内读居中场景，室外读玩家）
  function myPos(){return (scene==='out'||scene==='story')?{x:player.x,y:player.y,dir:player.dir}:{x:CENTER.x,y:CENTER.y,dir:CENTER.dir}}
  /* ===== 头像、时间与基础展示工具 ===== */
  // 生成玩家头像元素（可选可点击，离线时半透明）
  function avatarEl(recipe,id,online=true,interactive=true,title='查看头像菜单'){const c=L.avatar(recipe);c.className='mp-avatar'+(interactive?'':' mp-avatar-static');if(interactive){c.title=title;c.dataset.user=id;c.setAttribute('role','button');c.setAttribute('tabindex','0');c.setAttribute('aria-label',title)}c.style.opacity=online?1:.65;return c}
  // 把指定玩家的头像画进容器（私聊标题等处用）
  function iconTo(parent,recipe,id,online=true){parent.replaceChildren(avatarEl(recipe,id,online,true,'查看个人主页'))}
  // 把时间转成「刚刚 / N 分钟前 / 日期时间」
  function timeText(iso){if(!iso)return '';const d=new Date(iso),sec=Math.max(0,(Date.now()-d.getTime())/1000);return sec<60?'刚刚':sec<3600?Math.floor(sec/60)+' 分钟前':d.toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'})}
  // 取时:分，用于聊天气泡时间
  function chatTime(iso){const d=new Date(iso);return Number.isNaN(d.getTime())?'':d.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})}
  // 把私聊时间归到「今天 / 昨天 / 具体日期」用于分隔条
  function chatDay(iso){const d=new Date(iso);if(Number.isNaN(d.getTime()))return '';const today=new Date(),yesterday=new Date(today);yesterday.setDate(today.getDate()-1);const key=x=>x.getFullYear()+'-'+x.getMonth()+'-'+x.getDate();return key(d)===key(today)?'今天':key(d)===key(yesterday)?'昨天':d.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric'})}
  // 本人预览与他人主页用 3D 查看器（可按住拖动转体），模型已同步 11-25 新头。
  // 卸载容器内所有 3D 形象查看器，释放 WebGL 资源
  function unmountAvatarViewers(parent){
    parent.querySelectorAll('.mp-pixel3d-host').forEach(host=>window.Pixel3D?.unmount(host));
  }
  // 创建可旋转的 3D 形象预览（特殊皮肤直接画 2D 成品精灵）
  function avatarViewer(recipe){
    const host=document.createElement('div');host.className='mp-pixel3d-host';
    /* 小马宝莉是成品 2D 精灵，没有 3D 模型 —— 个人主页这种"只读预览"直接画 2D。 */
    if(recipe&&recipe.special){
      host.style.cssText='display:flex;align-items:center;justify-content:center;min-height:220px';
      const cv=L.displaySprite(L.norm(recipe),'down',4,6);
      cv.style.cssText='width:108px;height:180px;image-rendering:pixelated;background:#151a20;border-radius:8px';
      host.append(cv);
      host.update=()=>{};
      return host;
    }
    let current=recipe;
    // 把 3D 模型挂载到宿主元素（元素已离开页面则跳过）
    const mount=()=>{
      if(!host.isConnected)return;
      if(!window.Pixel3D){host.textContent='3D 形象加载失败，请刷新页面重试';return}
      window.Pixel3D.mount(host,current,{autoRotate:false});
    };
    host.update=next=>{current=next;if(host.isConnected)mount()};
    requestAnimationFrame(mount);
    return host;
  }
  /* ===== 形象设置面板（玩家精灵） ===== */
  /* 形象设置：脸型/发型/穿搭这些**只管形象**的控件原来长在「个人中心」的表单里，
     现在整块搬到左上角「🧍 玩家精灵」弹出的面板里。个人中心从此只负责资料和聊天记录。
     面板第一次打开时搭一次 DOM，之后每次打开只把当前 look 灌回控件。 */
  const LOOK_KEYS=['hairStyle','eyeColor','acc','hairColor','cloth','clothPattern','clothAlt','skin','pants','accColor','packColor'];
  /* 特殊皮肤：都是暮光四方向走路表按调色板换色套出来的（CC0 base）。 */
  const PONY_SKINS=[['','经典形象'],['pony','暮光闪闪'],['pony-pp','碧琪'],['pony-aj','苹果嘉儿'],['pony-fs','小蝶'],['pony-ra','瑞瑞'],['pony-rd','云宝'],['conan','名侦探柯南'],['conan2','柯南（RMXP）'],['ran','毛利兰'],['ai','灰原哀'],['shin','蜡笔小新'],['peppa','小猪佩奇'],['kazama2','风间'],['shin2','蜡笔小新（新版）'],['aiai','小爱'],['nk','内科学']];
  let lookEditor=null;
  // 搭建「设置我的形象」面板（只建一次）：预览、特殊皮肤、各部位控件与保存逻辑
  function buildLookEditor(){
    if(lookEditor)return lookEditor;
    const form=document.createElement('form');form.id='mpLookForm';
    form.innerHTML=`<div class="mp-look-preview" id="mpLookPreview"></div><div id="mpSkinRow" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0 2px;font-size:12px;color:#8b9bb0"><span>特殊皮肤</span>${PONY_SKINS.map(([v,n])=>`<button type="button" data-skin="${v}" style="padding:6px 10px;border:1px solid #384451;border-radius:4px;background:#222a35;color:#dfe9f6;cursor:pointer;font:12px system-ui">${n}</button>`).join('')}</div><label>从照片生成形象（只在浏览器处理，保存时仅上传形象配方）<input name="photo" type="file" accept="image/*" class="mp-field"></label><div class="mp-look-controls"><label>发型<select name="hairStyle" class="mp-field"><option value="short">短发</option><option value="mid">中发</option><option value="long">长发</option><option value="ponytail">马尾</option><option value="bun">丸子头</option><option value="twintails">双马尾</option></select></label><label>瞳色<input name="eyeColor" type="color" class="mp-field"></label><label>配饰<select name="acc" class="mp-field"><option value="none">无</option><option value="glasses">眼镜</option><option value="cap">帽子</option><option value="scarf">围巾</option></select></label><label>发色<input name="hairColor" type="color" class="mp-field"></label><label>上衣主色<input name="cloth" type="color" class="mp-field"></label><label>上衣样式<select name="clothPattern" class="mp-field"><option value="solid">纯色</option><option value="stripe">横条纹</option></select></label><label>条纹副色<input name="clothAlt" type="color" class="mp-field"></label><label>肤色<input name="skin" type="color" class="mp-field"></label><label>裤子<input name="pants" type="color" class="mp-field"></label><label>书包颜色<input name="packColor" type="color" class="mp-field"></label><label id="mpAccColorRow"><span id="mpAccColorName">配饰颜色</span><input name="accColor" type="color" class="mp-field"></label></div><div class="mp-profile-actions"><button type="button" id="mpResetLook" class="mp-secondary">恢复默认形象</button><button type="button" id="mpDownloadLook" class="mp-secondary">下载卡通头像 PNG</button><button class="mp-primary">保存形象</button><button type="button" id="mpLookCancel" class="mp-secondary">关闭</button></div><div class="mp-error" id="mpLookError" role="alert"></div>`;
    $('mpLookBody').append(form);
    let draft=L.norm(look);
    const error=form.querySelector('#mpLookError');
    /* 预览：经典形象走 3D 查看器；小马宝莉皮肤是成品精灵，直接画 2D，
       并且把发型/颜色这些控件全部禁用 —— 特殊皮肤不吃形象配方（2026-11-25）。 */
    // 按当前草稿刷新形象预览（特殊皮肤出 2D 图，普通形象走 3D 查看器）
    function preview(){
      const box=form.querySelector('#mpLookPreview');
      if(draft.special){   // 任何特殊皮肤都直接出 2D 成品图（柯南/小兰/小新…没有 3D 模型）
        box.replaceChildren();
        const cv=L.displaySprite(draft,'down',4,6);
        cv.style.cssText='width:108px;height:180px;image-rendering:pixelated;background:#151a20;border-radius:8px';
        box.append(cv);
        return;
      }
      let host=box.firstElementChild;
      if(!host||!host.classList||!host.classList.contains('mp-pixel3d-host')){box.replaceChildren();host=avatarViewer(draft);box.append(host)}
      else host.update(draft);
    }
    // 应用皮肤状态：小马皮肤禁用形象控件并高亮选中项，再刷新预览
    function applySkin(){
      const pony=!!draft.special&&draft.special.startsWith('pony');
      for(const k of LOOK_KEYS)form.elements[k].disabled=pony;
      form.elements.photo.disabled=pony;
      form.querySelector('#mpResetLook').disabled=pony;
      /* 特殊皮肤只能在地图里单机逛，不进联机大厅（2026-11-25）。 */
      const row=form.querySelector('#mpSkinRow');
      row.querySelectorAll('button').forEach(b=>{const on=(b.dataset.skin||'')===(draft.special||'');b.style.background=on?'#d9ac4a':'#222a35';b.style.color=on?'#1b1f26':'#dfe9f6'});
      error.textContent=pony?'小马宝莉皮肤：保存后地图上以本体形象走动，联机玩家也能看到':'';
      preview();
    }
    // 把草稿里的各部位数值回填到表单控件并刷新预览
    function syncFields(){for(const k of LOOK_KEYS)form.elements[k].value=draft[k];applySkin()}
    for(const k of LOOK_KEYS){const apply=()=>{draft[k]=form.elements[k].value;preview()};form.elements[k].addEventListener('input',apply);form.elements[k].addEventListener('change',apply)}
    /* 配饰单独染色区：没戴配饰时隐藏，戴上后按配件改名（眼镜/帽子/围巾）。 */
    const accRow=form.querySelector('#mpAccColorRow'),accName=form.querySelector('#mpAccColorName');
    // 配饰颜色行：没戴配饰时隐藏，戴上后按眼镜/帽子/围巾改名
    function syncAccColor(){const acc=form.elements.acc.value,names={glasses:'眼镜镜框颜色',cap:'帽子颜色',scarf:'围巾颜色'};accRow.hidden=acc==='none';accName.textContent=names[acc]||'配饰颜色'}
    form.elements.acc.addEventListener('change',syncAccColor);
    form.querySelector('#mpSkinRow').addEventListener('click',e=>{const b=e.target.closest('button[data-skin]');if(!b)return;draft.special=b.dataset.skin||'';applySkin()});
    form.elements.photo.onchange=async()=>{try{const result=await lookFromPhoto(form.elements.photo.files[0]);draft={...L.norm(result.look),packColor:draft.packColor};syncFields();error.textContent='已在浏览器按照片生成，可微调后保存'}catch(err){error.textContent=err.message}};
    form.querySelector('#mpResetLook').onclick=()=>{draft={...L.fallback};syncFields();error.textContent=''};
    form.querySelector('#mpDownloadLook').onclick=()=>{const a=document.createElement('a');a.download='像素校园卡通头像.png';a.href=L.portrait(draft).toDataURL('image/png');a.click()};
    form.querySelector('#mpLookCancel').onclick=()=>closeLookPanel();
    form.onsubmit=async e=>{e.preventDefault();const button=form.querySelector('.mp-primary');button.disabled=true;error.textContent='';
      try{
        /* 服务端 PUT 是整份覆盖：形象面板只改 look，但资料字段得按现值原样带上，
           否则保存形象会把签名/学院/标签一起清空（新版服务端也会按现值合并，双保险）。 */
        const updated=await api('/profile/me',{method:'PUT',body:JSON.stringify({look:draft,bio:me.bio||'',college:me.college||'',grade:me.grade||'',tags:me.tags||[]})});
        me=updated;look=updated.look;profiles.set(me.id,updated);updateSelf();socketSend({type:'look.update',look});status('形象已保存');closeLookPanel();
      }catch(err){error.textContent=err.message}finally{button.disabled=false}};
    lookEditor={form,sync(){draft=L.norm(look);syncFields();syncAccColor();error.textContent=''}};
    return lookEditor;
  }
  // 打开形象设置面板（未登录先提示），并用当前形象初始化草稿
  function openLookPanel(){
    if(!me){showAuth('请先登录再设置形象');return}
    $('mpMenu').hidden=true;$('mpNearby').hidden=true;closeTopPanels();
    buildLookEditor();
    /* 预览每次都从当前 look 重来：上次关面板时已经把查看器卸了，没改过的草稿不跨次残留。 */
    lookEditor.sync();
    $('mpLookShade').hidden=false;
  }
  // 关闭形象设置面板并卸载 3D 预览
  function closeLookPanel(){if($('mpLookShade').hidden)return;unmountAvatarViewers($('mpLookShade'));$('mpLookShade').hidden=true}
  /* ===== 注册：密码强度与昵称查重 ===== */
  /* 注册时的密码强度条：本地先即时打分，停手 600 毫秒再问服务器"泄露库查得到吗"。
     评分规则必须和 mp/password_check.py 保持一致，改一边就要改另一边。
     浏览器端这份只管提示，真正拦人的是注册接口。 */
  let pwTimer=0,pwSeq=0;
  // 本地即时评估密码强度：长度、字符种类、重复/连号/含昵称等扣分项
  function pwLocal(pw,nick){
    const issues=[];
    if(!pw||pw.length<8)return{ok:false,score:0,label:'很弱',issues:['至少 8 位']};
    const cls=[/[a-z]/,/[A-Z]/,/\d/,/[^A-Za-z0-9]/].filter(r=>r.test(pw)).length;
    let score=pw.length>=16?4:pw.length>=12?3:pw.length>=10?2:1;
    if(cls>=3)score++;
    else if(cls===1){score--;issues.push('别只用一种字符（比如纯数字或纯字母）')}
    if(/(.)\1\1/.test(pw)){score--;issues.push('别用连续重复的字符（aaa、111）')}
    if(/(0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|qwer|wert|asdf|sdfg|zxcv|1qaz|2wsx|qazwsx)/i.test(pw)){score--;issues.push('别用键盘上挨着的顺序（1234、qwer）')}
    if(nick&&nick.trim().length>=3&&pw.toLowerCase().includes(nick.trim().toLowerCase())){score-=2;issues.push('密码里不要放昵称')}
    if(cls===1){score=Math.min(2,Math.max(0,score-1));return{ok:false,score,label:'很弱',issues}}
    score=Math.max(0,Math.min(4,score));
    return{ok:score>=2&&cls>=2,score,label:['很弱','弱','一般','强','很强'][score],issues};
  }
  // 把密码强度结果画到四格强度条和提示文字上
  function pwRender(r){
    const box=$('mpPassMeter');if(!box||box.hidden)return;
    const bars=box.querySelectorAll('i');
    for(let i=0;i<bars.length;i++)bars[i].className=i<r.score?'on s'+r.score:'';
    const hint=$('mpPassHint');
    hint.textContent=r.issues[0]||(r.score>=2?'强度够了':'再长一点，或者加一点大写/符号');
    hint.className='mp-pass-hint'+(r.score<=1?' bad':r.score>=3?' good':'');
  }
  // 注册时先本地打分，停手 600ms 后再问服务端是否泄露
  function pwSchedule(){
    if(authMode!=='register')return;
    const pw=$('mpPass').value,nick=$('mpName').value.trim();
    pwRender(pwLocal(pw,nick));
    clearTimeout(pwTimer);
    if(pw.length<8)return;
    pwTimer=setTimeout(async()=>{
      const seq=++pwSeq,cur=pw;
      try{const r=await api('/password/check',{method:'POST',body:JSON.stringify({password:cur,nickname:nick})});if(seq===pwSeq&&cur===$('mpPass').value)pwRender(r)}catch{}
    },600);
  }
  $('mpPass').addEventListener('input',pwSchedule);
  $('mpName').addEventListener('input',pwSchedule);
  /* ---------- 昵称查重：边打字边问服务端 ----------
     服务端按「规范化键」比对，大小写、全角半角都算同一个名字，
     所以这里不用自己再折一遍，看到什么就显示什么。 */
  let nickTimer=0,nickSeq=0;
  // 注册时防抖检查昵称是否可用（500ms）
  function nickSchedule(){
    const hint=$('mpNameHint');
    if(authMode!=='register'){hint.hidden=true;return}
    const name=$('mpName').value.trim();
    clearTimeout(nickTimer);
    if(name.length<2){hint.hidden=true;return}
    hint.hidden=false;hint.className='mp-name-hint';hint.textContent='正在检查昵称…';
    nickTimer=setTimeout(async()=>{
      const seq=++nickSeq;
      try{
        const r=await api('/nickname/check?nickname='+encodeURIComponent(name));
        if(seq!==nickSeq)return;
        hint.textContent=r.available?('「'+name+'」可以用'):('✕ '+r.error);
        hint.className='mp-name-hint '+(r.available?'good':'bad');
      }catch{}
    },500);
  }
  /* ===== 注册：拖动拼图验证 ===== */
  /* ---------- 注册验证：拖动拼图 ----------
     题目（一张带缺口的校园图 + 一块碎片）由服务端现画，答案只留在服务端。
     这里负责把碎片拖到缺口，松手时把「最终横坐标 + 整条拖动轨迹」一起交上去。
     过关服务端发一张一次性票据，注册时拿票换账号。 */
  const cap={challenge:null,ticket:'',drag:null,ratio:0,busy:false};
  // 按比例渲染验证拼图：移动滑块按钮、填充条和缺口上的碎片位置
  function capRender(ratio){
    cap.ratio=ratio;
    const knob=$('mpCapKnob'),fill=$('mpCapFill'),piece=$('mpCapPiece');
    // translateX 的百分比是按滑块自身宽度算的，要按轨道可用宽度换算成像素
    const track=$('mpCapTrack');
    if(track){
      const usable=Math.max(1,track.clientWidth-knob.offsetWidth);
      knob.style.transform='translateX('+(ratio*usable)+'px)';
      fill.style.width=(ratio*usable+knob.offsetWidth/2)+'px';
    }
    knob.setAttribute('aria-valuenow',String(Math.round(ratio*100)));
    if(cap.challenge&&piece){
      const piecePct=cap.challenge.pieceW/cap.challenge.w*100;
      piece.style.left=(ratio*(100-piecePct))+'%';
    }
  }
  // 设置验证区域的状态文字与样式（正常/通过/失败）
  function capState(text,cls){const el=$('mpCapState');if(!el)return;el.textContent=text;el.className='mp-cap-state'+(cls?' '+cls:'')}
  // 拉取一张新的拖动验证题并显示图片
  async function capLoad(){
    const box=$('mpCapBox');if(!box||box.hidden)return;
    cap.ticket='';cap.challenge=null;cap.busy=true;
    $('mpCapLoading').hidden=false;$('mpCapBg').style.opacity='.2';$('mpCapPiece').hidden=true;
    $('mpCapKnob').classList.remove('ok');$('mpCapTrack').classList.remove('ok','bad');
    capRender(0);capState('验证图片加载中…');
    try{
      const ch=await api('/captcha');
      cap.challenge=ch;
      $('mpCapBg').src=ch.bg;$('mpCapPiece').src=ch.piece;
      $('mpCapPiece').style.top=(ch.y/ch.h*100)+'%';
      $('mpCapPiece').style.width=(ch.pieceW/ch.w*100)+'%';
      // 图片加载完成后显示验证图与拼图块
      const show=()=>{$('mpCapLoading').hidden=true;$('mpCapBg').style.opacity='1';$('mpCapPiece').hidden=false;capRender(cap.ratio)};
      if($('mpCapBg').complete)show();else $('mpCapBg').onload=show;
      capState('按住滑块，把碎片拖进缺口');
    }catch(err){
      capState(err.message||'验证图片加载失败，点「换一张」重试','bad');
    }finally{cap.busy=false}
  }
  // 按下滑块开始拖动：记录起点、可用行程与拖动轨迹
  function capStart(event){
    if(!cap.challenge||cap.ticket||cap.busy)return;
    const track=$('mpCapTrack');
    try{track.setPointerCapture(event.pointerId)}catch{}
    const rect=track.getBoundingClientRect();
    const knobW=$('mpCapKnob').offsetWidth||30;
    /* 轨道的 1px 边框不算可用宽度：clientWidth 才是滑块真正能走的距离，
       clientLeft 是左边框厚度。不扣这两处，按钮中心和碎片会差 1 像素。 */
    const usable=Math.max(1,track.clientWidth-knobW);
    cap.drag={start:performance.now(),usable,knobW,left:rect.left+track.clientLeft,trail:[],last:-1};
    capMove(event);
  }
  // 拖动滑块时实时移动拼图并记录轨迹点
  function capMove(event){
    const d=cap.drag;if(!d||!cap.challenge)return;
    const ratio=Math.max(0,Math.min(1,(event.clientX-d.left-d.knobW/2)/d.usable));
    capRender(ratio);
    const cx=ratio*(cap.challenge.w-cap.challenge.pieceW);
    if(!d.trail.length||Math.abs(cx-d.last)>=1.5){
      d.trail.push([Math.round(performance.now()-d.start),Math.round(cx*10)/10]);
      d.last=cx;
    }
  }
  // 松开滑块：把最终位置与轨迹交服务端核对，通过后拿到票据
  async function capEnd(){
    const d=cap.drag;if(!d||!cap.challenge)return;
    cap.drag=null;
    const ch=cap.challenge,cx=cap.ratio*(ch.w-ch.pieceW);
    d.trail.push([Math.round(performance.now()-d.start),Math.round(cx*10)/10]);
    const spent=Math.round(performance.now()-d.start);
    cap.busy=true;capState('正在核对…');
    try{
      const r=await api('/captcha/verify',{method:'POST',body:JSON.stringify({id:ch.id,x:Math.round(cx*10)/10,spent,trail:d.trail})});
      cap.ticket=r.ticket;
      $('mpCapKnob').classList.add('ok');$('mpCapTrack').classList.add('ok');
      capState('验证通过 ✓');
    }catch(err){
      $('mpCapTrack').classList.add('bad');
      capState(err.message||'没对准，再试一次','bad');
      setTimeout(()=>{if(!$('mpAuthShade').hidden&&!$('mpCapBox').hidden)capLoad()},900);
    }finally{cap.busy=false}
  }
  // 给验证滑块绑定指针与键盘事件（只绑一次）
  function capBind(){
    const track=$('mpCapTrack');if(!track||track.dataset.bound)return;
    track.dataset.bound='1';
    track.addEventListener('pointerdown',capStart);
    track.addEventListener('pointermove',e=>{if(cap.drag)capMove(e)});
    track.addEventListener('pointerup',capEnd);
    track.addEventListener('pointercancel',()=>{cap.drag=null});
    // 键盘也能用：聚焦滑块后按方向键微调，回车提交
    track.addEventListener('keydown',e=>{
      if(!cap.challenge||cap.ticket)return;
      const step=e.shiftKey?0.01:0.05;
      if(e.key==='ArrowRight'){e.preventDefault();capRender(Math.min(1,cap.ratio+step))}
      else if(e.key==='ArrowLeft'){e.preventDefault();capRender(Math.max(0,cap.ratio-step))}
    });
    $('mpCapRefresh').onclick=capLoad;
  }
  $('mpName').addEventListener('input',nickSchedule);
  /* ===== 登录/注册模式切换与登录窗 ===== */
  // 切换登录/注册模式：改按钮文字，控制密码条、验证码和照片入口的显示
  function setAuthMode(mode){authMode=mode;$('mpAuthSubmit').textContent=mode==='register'?'注册并进入':'登录并进入';$('mpAuthPhotoLine').hidden=mode!=='register';$('mpPassMeter').hidden=mode!=='register';$('mpCapBox').hidden=mode!=='register';$('mpAuthPhoto').required=false;$('mpLoginTab').style.borderColor=mode==='login'?'#ffd76e':'';$('mpRegisterTab').style.borderColor=mode==='register'?'#ffd76e':'';$('mpAuthError').textContent='';if(mode!=='register'){$('mpNameHint').hidden=true;cap.ticket='';cap.challenge=null}else{capBind();pwSchedule();nickSchedule();capLoad()};if(mode==='register'){authArtStop();$('mpAuth').classList.add('mp-auth-reg')}else{$('mpAuth').classList.remove('mp-auth-reg');if(!$('mpAuthShade').hidden)authArtStart()}}
  /* [QODER-FIX #1] 退出登录后给一张干净的登录页：除了 reset()，再显式清空账号密码，
     防止浏览器自动填充把上一位用户的昵称/密码又填回来。 */
  // 显示登录窗（清空表单防止回填旧账号），可附带一条提示
  function showAuth(msg=''){setAuthMode('login');$('mpAuthForm').reset();$('mpName').value='';$('mpPass').value='';$('mpAuthPhoto').value='';$('mpAuthLookPreview').replaceChildren();$('mpAuthLookPreview').hidden=true;authLook=null;$('mpAuthShade').hidden=false;$('mpAuthError').textContent=msg;$('mpName').focus();authArtStart()}
  // 隐藏登录窗并停止左侧小剧场动画
  function hideAuth(){$('mpAuthShade').hidden=true;authArtStop()}
  /* ===== 登录窗左侧像素小剧场 ===== */
  /* --- 登录窗左半边的小剧场 ------------------------------------------------
     用地图上同一套像素小人（L.sprite）在迷你场景里走，每 5 秒换一条提示。
     全部是 canvas 现画，不加载任何图片，断网也看得见。 */
  const AUTH_SCENES=[
    {tip:'每天登录都能领一份猫粮，点左上角的任务就有。',sky:'#243649',skyTop:'#0b1119',ground:'#24301f',prop:'canteen'},
    {tip:'别靠湖边的鸭子太近，它真的会追着人咬。',sky:'#1b2a39',skyTop:'#0a1018',ground:'#2a3324',prop:'lake'},
    {tip:'想在哪儿留句话就点开哪栋楼，留言全校都能看。',sky:'#262b37',skyTop:'#0c1017',ground:'#26301f',prop:'board'},
    {tip:'跑满 5 圈乐跑，食堂阿姨会再给你一包猫粮。',sky:'#1f2836',skyTop:'#0b1016',ground:'#2c2a1b',prop:'track'}
  ];
  /* 星星位置写死：用同一个公式算出来，刷新也不会乱跳 */
  const AUTH_STARS=[...Array(16)].map((_,i)=>({x:(i*47+9)%196,y:(i*61+13)%96}));
  let authArtRAF=0,authArtScene=0,authArtAt=0;
  // 启动小剧场动画循环（每 5 秒换一幕）
  function authArtStart(){
    authArtAt=performance.now();authArtScene=0;authArtTip();
    if(authArtRAF)return;
    // 小剧场每帧回调：到点切换场景并重绘
    const tick=now=>{
      if($('mpAuthShade').hidden){authArtRAF=0;return}
      if(now-authArtAt>5000){authArtAt=now;authArtScene=(authArtScene+1)%AUTH_SCENES.length;authArtTip()}
      authArtPaint(now);authArtRAF=requestAnimationFrame(tick);
    };
    authArtRAF=requestAnimationFrame(tick);
  }
  // 停止小剧场动画
  function authArtStop(){if(authArtRAF)cancelAnimationFrame(authArtRAF);authArtRAF=0}
  // 更新小剧场底部提示语与分页圆点
  function authArtTip(){
    const tip=$('mpAuthTip');if(!tip)return;tip.textContent=AUTH_SCENES[authArtScene].tip;
    if(tip.animate)tip.animate([{opacity:0,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:280,easing:'ease-out'});
    const dots=$('mpAuthDots');if(dots)for(const [i,d] of [...dots.children].entries())d.className=i===authArtScene?'on':'';
  }
  // 线性混合两个十六进制颜色，返回 rgb 字符串
  function mixColor(a,b,t){
    const pa=parseInt(a.slice(1),16),pb=parseInt(b.slice(1),16),c=(s,sh)=>Math.round(((pa>>sh)&255)*(1-t)+((pb>>sh)&255)*t);
    return 'rgb('+c(0,16)+','+c(0,8)+','+c(0,0)+')';
  }
  // 画小剧场的场景道具：食堂、湖与鸭子、公告板、操场
  function authArtProp(g,kind,W,gy,now,box){
    if(kind==='canteen'){
      box(112,gy-108,74,108,'#28323f');
      box(108,gy-115,82,8,'#3b4a5b');
      for(let i=0;i<6;i++)box(110+i*13,gy-107,7,6,i%2?'#d9ac4a':'#8a5a3a');
      for(let i=0;i<3;i++)box(120+i*20,gy-92,12,13,'#f0cf76');
      box(140,gy-34,24,34,'#171f29');
      box(143,gy-30,18,28,'#e3c070');
      box(97,gy-8,15,8,'#c9a15a');box(99,gy-11,11,4,'#e0b370');box(100,gy-13,9,2,'#f0cc88');
      const st=Math.floor(now/180)%6;
      g.globalAlpha=.35;
      box(102,gy-17-st*2,3,3,'#cfe0e8');box(107,gy-21-((st+3)%6)*2,3,3,'#cfe0e8');
      g.globalAlpha=1;
      const wag=Math.floor(now/380)%2,blink=now%3200<140;
      box(78,gy-13,13,13,'#8a6a46');
      box(80,gy-17,3,5,'#8a6a46');box(86,gy-17,3,5,'#8a6a46');
      if(blink)box(83,gy-9,7,1,'#5a4530');
      else{box(83,gy-9,2,2,'#20242a');box(88,gy-9,2,2,'#20242a')}
      box(74,gy-5-wag*2,4,2,'#8a6a46');
    } else if(kind==='lake'){
      box(52,gy-2,148,30,'#1b3646');
      box(52,gy-2,148,2,'#2b5568');
      for(let i=0;i<6;i++)box(60+i*24+Math.sin(now/700+i)*4,gy+6+(i%3)*7,14,2,'#2f5a6e');
      box(56,gy-16,2,16,'#3a5a32');box(59,gy-20,2,20,'#3a5a32');
      const dx=100+Math.sin(now/1100)*24,dy=gy+10+Math.sin(now/500)*2;
      /* 头跟着**速度方向**转：sin 在走、cos 是速度，速度朝左时整只鸭子镜像，
         不然会看到它倒着游 —— 头朝右、身子往左。 */
      const right=Math.cos(now/1100)>=0,hx=right?dx+11:dx-3;
      box(dx,dy,15,9,'#e6d38a');
      box(hx,dy-6,7,7,'#efe0a0');
      box(right?hx+7:hx-5,dy-4,5,2,'#d98c3f');
      box(hx+2,dy-3,2,2,'#20242a');
      box(right?dx-1:dx-3,dy+8,17,1,'#2b5568');
    } else if(kind==='board'){
      box(66,gy-74,76,54,'#3b3226');
      box(70,gy-70,68,46,'#c9b998');
      const notes=[[74,gy-66,26,18,'#d98c6a'],[104,gy-64,28,22,'#8fb4c9'],[76,gy-44,26,16,'#e0c46a'],[106,gy-38,24,14,'#b7d39a']];
      for(const [x,y,w,h,col] of notes){box(x,y,w,h,col);box((x+w/2)|0,y,2,2,'#c6534d')}
      box(66,gy-20,5,20,'#3b3226');box(137,gy-20,5,20,'#3b3226');
      box(150,gy-58,3,58,'#39404a');box(146,gy-65,11,7,'#e8c86a');
      g.globalAlpha=.1;box(136,gy-86,32,32,'#ffd98a');g.globalAlpha=1;
    } else {
      box(0,gy+14,W,2,'#cdc6ae');box(0,gy+28,W,2,'#cdc6ae');box(0,gy+42,W,2,'#cdc6ae');
      for(let i=0;i<3;i++)for(let j=0;j<2;j++)box(14+i*7,gy+14+j*7,7,7,(i+j)%2?'#d8d2c0':'#b14a3f');
      box(166,gy-70,3,70,'#5a6270');
      const wave=Math.sin(now/260)*2;
      box(169,gy-70,16,3,'#c25a4a');box(169,gy-67,18+wave,3,'#d96b58');box(169,gy-64,14,3,'#c25a4a');
      box(120,gy-9,9,9,'#c25a4a');box(122,gy-12,5,3,'#e07a4a');
    }
  }
  // 画出小剧场整帧画面（天空、星星、楼群、地面、道具与行走的小人）
  function authArtPaint(now){
    const c=$('mpAuthArt');if(!c)return;
    const stage=c.parentElement,cw=stage.clientWidth,ch=stage.clientHeight;
    if(cw<40||ch<60)return;
    /* 画布缓冲区按显示比例算高度：注册时窗口变高，天空跟着长，画面不会空一块 */
    const W=200,H=Math.min(460,Math.max(150,Math.round(W*ch/cw)));
    if(c.width!==W||c.height!==H){c.width=W;c.height=H}
    const g=c.getContext('2d');g.imageSmoothingEnabled=false;
    const gy=H-58,sc=AUTH_SCENES[authArtScene];
    // 画像素矩形的小工具（宽高非正时跳过）
    const box=(x,y,w,h,col)=>{if(w<=0||h<=0)return;g.fillStyle=col;g.fillRect(x|0,y|0,Math.ceil(w),Math.ceil(h))};
    for(let i=0;i<8;i++)box(0,H*i/8,W,H/8+1,mixColor(sc.skyTop,sc.sky,i/7));
    for(let i=0;i<AUTH_STARS.length;i++){
      if((Math.floor(now/600)+i)%4===0)continue;
      box(AUTH_STARS[i].x,AUTH_STARS[i].y,1,1,i%5===0?'#cfe3ff':'#7d90a8');
    }
    for(let i=0;i<7;i++){
      const bw=18+(i*13)%14,bh=26+(i*29)%54,x=6+i*29;
      box(x,gy-bh,bw,bh,'#0a121b');
      for(let j=0;j<2;j++)if((i+j)%3)box(x+4+j*8,gy-bh+7+j*13,3,4,'#2a3b4d');
    }
    box(0,gy,W,H-gy,sc.ground);
    box(0,gy,W,3,'#35462b');box(0,gy+3,W,2,'#1d2a17');
    for(let i=4;i<W;i+=13){box(i,gy+10,2,3,'#33452a');box(i+4,gy+13,2,2,'#2b3c23')}
    box(22,gy-72,3,72,'#3a3f45');box(18,gy-79,11,7,'#e8c86a');
    g.globalAlpha=.1;box(6,gy-98,40,40,'#ffd98a');g.globalAlpha=1;
    authArtProp(g,sc.prop,W,gy,now,box);
    const span=W-88,t=(now/1000*30)%(2*span),x=32+(t<span?t:2*span-t),right=t<span;
    if(sc.prop==='track'){
      g.globalAlpha=.16;
      for(let i=0;i<3;i++)box(x-6-i*6,gy-6-i*2,3,3,'#d8d2c0');
      g.globalAlpha=1;
    }
    g.drawImage(L.sprite(L.fallback,right?'right':'left',Math.floor(now/135)%4),x,gy-56,36,56);
  }

  /* ===== 登录状态切换与账号清理 ===== */
  /* [2026-11-06 补回·同批] 这两个也是那次改动里没的：
     进来后 updateSelf() 每次形象变化都调，connectedUI() 在登录/断线时调。 */
  // 联机状态切换时统一显示/隐藏各按钮和面板，断线时清掉计时器与附近/任务状态
  function connectedUI(on){
    // 按 id 设置元素 hidden 的小工具
    const setH=(id,v)=>{const el=$(id);if(el)el.hidden=v};
    for(const id of ['mpSelf','mpMobileTools','mpSprite','mpSummonGuard','mpTopBtns','mpTaskToggle','mpPortalToggle','mpChatToggle','mpWeatherToggle'])setH(id,!on);
    if(!on){
      if(desktop){
      root.querySelector('#campusDock')?.classList.remove('open');
      if($('campusTray'))$('campusTray').hidden=true;
      $('mpTopBtns').classList.remove('expanded');
      }else{
      root.classList.remove('mp-mobile-tools-open');
      $('mpMobileTools').textContent='☰ 功能';
      }
      $('mpMobileTools').setAttribute('aria-expanded','false');
      for(const id of ['mpTask','mpPortal','mpOnline','mpPulse','mpRunHud','mpBoard','mpNotice','mpChat','mpChatList','mpProfileShade','mpLookShade','mpMenu','mpNearby','mpForum'])setH(id,true);
      clearInterval(onlineTimer);onlineTimer=0;clearInterval(pulseTimer);pulseTimer=0;
      nearUser=null;taskState=null;runReset();
    } else updateSelf();
  }
  // 刷新「个人中心」按钮和桌面名牌上自己的昵称与头像
  function updateSelf(){if(!me)return;const el=$('mpSelf');if(!el)return;const name=document.createElement('span');name.className='mp-self-name';name.textContent=desktop?me.nickname:me.nickname+" · 个人中心";if(desktop){nameplate.textContent=me.nickname;const number=document.createElement('small');number.textContent=' #'+me.id;nameplate.append(number);}el.replaceChildren(avatarEl(look,me.id,true,false),name)}
  /* [2026-11-06 补回] 这一组在一次改动里被删了，但 5 处调用还在 —— 登录第一行就是
     clearAccountState()，函数没了直接抛 "clearAccountState is not defined"，大厅进不去。
     按 a385e5c 那版恢复，只留下当前代码里还存在的符号：老丁巡逻点（GUARD_SPOTS /
     guardSnap）和居中场景 iframe（ctrF / hudTick）新版已经删掉，这里不再引用。 */
  // 清理各 NPC 子应用留下的票据与本地缓存，并重置老丁桥 iframe
  function clearNpcTickets(){
    const exact=['xbg_token','ld_token','token','user','mpNickname','xbg_cred','ld_cred','cmr_cred','campus_cred','xbg_shot_auto'];
    try{for(const key of Object.keys(localStorage)){if(exact.includes(key)||/^(guard_v\d+_|agent_watch_)/.test(key))localStorage.removeItem(key)}}catch{}
    try{sessionStorage.removeItem('mpGuest')}catch{}
    try{$('mpGuardBridge').src='about:blank';guardReady=false;$('mpGuardLog').replaceChildren()}catch{}
  }
  // 重置地图世界：退出室内/牌局、收起老丁面板、清按键并回到出生点
  function resetWorld(){
    $('mpSoloCanteen').hidden=true;$('mpSoloExit').hidden=true;closeLookPanel();
    try{if(typeof GUARD!=='undefined'&&GUARD){GUARD.summoned=false;GUARD.summonRepath=0}}catch{}
    guardReady=false;guardOpening=false;$('mpGuard').hidden=true;$('mpGuardLog').replaceChildren();$('mpGuardInput').value='';
    try{$('mpGuardBridge').src='about:blank'}catch{}
    try{if(typeof CENTER!=='undefined'&&CENTER.active)roomLeave();else if(typeof CENTER!=='undefined'&&CENTER.plat)ctrClosePlatform()}catch{}
    try{player.x=SPAWN.x;player.y=SPAWN.y;player.dir='down';player.step=0;player.walk=0;player.idle=0}catch{}
    try{for(const k in keys)keys[k]=0;for(const k in CKEYS)CKEYS[k]=0}catch{}
    scene='out';lastMove='';
  }
  // 清空当前账号的全部本地状态（令牌、缓存、面板、连接）
  function clearAccountState(){
    soloMode=false;offlineSolo=false;clearTimeout(boardTimer);boardSending='';
    allowReconnect=true;clearInterval(netTimer);
    clearTimeout(reconnectTimer);clearTimeout(connectTimer);clearInterval(pingTimer);
    const old=ws;ws=null;try{old&&old.close()}catch{}
    saveToken('');clearNpcTickets();MP.connected=false;me=null;look=L.fallback;showLookPrompt=false;
    peers.clear();profiles.clear();chatCache.clear();chatMore.clear();chatOldest.clear();boardItems=[];pending.clear();seenMsgs.clear();
    chatWith=null;menuUser=null;menuAnchor=null;nearUser=null;profileUser=null;unread=0;chatUnread.clear();chatListLoading.clear();boardSending='';updateUnread();updateChatBadge();
    clearTimeout(forumTimer);forumTimer=0;forumItems=[];forumDetailId=0;forumBusy=false;
    $('mpForumList').replaceChildren();$('mpForumDetailBody').replaceChildren();
    $('mpForumError').textContent='';$('mpForumDetailError').textContent='';$('mpForumSubmit').disabled=false;
    $('mpBoardList').replaceChildren();$('mpChatLog').replaceChildren();$('mpBoardInput').value='';$('mpChatInput').value='';
    $('mpBoardError').textContent='';$('mpChatError').textContent='';$('mpBoardForm').querySelector('button').disabled=false;
    connectedUI(false);resetWorld();status('');
  }

  // 提交登录/注册表单：注册先校验密码、验证票据和照片，再登录进入大厅
  async function submitAuth(e){e.preventDefault();const nickname=$('mpName').value.trim(),password=$('mpPass').value,button=$('mpAuthSubmit');button.disabled=true;$('mpAuthError').textContent='';try{
    if(authMode==='register'){
      const verdict=pwLocal(password,nickname);
      if(!verdict.ok)throw Error(verdict.issues[0]||'密码太弱，换一个');
      if(!cap.ticket)throw Error('请先按住滑块，把碎片拖进缺口完成验证');
      authLook={...L.fallback};
      if($('mpAuthPhoto').files[0])try{authLook=(await lookFromPhoto($('mpAuthPhoto').files[0])).look}catch{status('照片无法处理，已使用默认形象，可在个人中心调整')}
      try{await api('/register',{method:'POST',body:JSON.stringify({nickname,password,captchaTicket:cap.ticket})});cap.ticket=''}
      catch(err){if(/验证/.test(err.message)){cap.ticket='';capLoad()}throw err}
    }
    /* [QODER-FIX #3] 注册/登录成功后先把上一位用户的本地缓存整个清掉（留言、私聊、
       附近的人、NPC 票据），再写入新 token，避免新账号界面里还挂着旧用户的记录。 */
    const result=await api('/login',{method:'POST',body:JSON.stringify({nickname,password})});clearAccountState();saveToken(result.token);me=result.user;look=me.look;profiles.set(me.id,me);localStorage.setItem('mpNickname',me.nickname);
    /* 管理员不走游戏：登录成功直接送去后台（后台自己再验一次 is_admin）。 */
    if(me.admin){location.replace('/admin.html');return}
    if(authMode==='register'&&authLook){me=await api('/profile/me',{method:'PUT',body:JSON.stringify({look:authLook})});look=me.look;profiles.set(me.id,me)}
    showLookPrompt=L.isDefault(look);hideAuth();connect();
  }catch(err){$('mpAuthError').textContent=err.message}finally{button.disabled=false}}
  // 通过 WebSocket 发送一条消息；未连接时提示发送失败
  function socketSend(payload){if(ws&&ws.readyState===WebSocket.OPEN){ws.send(JSON.stringify(payload));return true}status('联机暂不可用，消息未发送',true);return false}
  /* 森林冰火人借这条大厅连接同步，不另开 WebSocket（同账号第二条会被踢）。 */
  window.MPFbwgLink={send:p=>socketSend(p),uid:()=>me&&me.id?Number(me.id):0,open:()=>!!(ws&&ws.readyState===WebSocket.OPEN),onState:null};
  // 建立并维护大厅 WebSocket 连接：心跳、静默超时检测、断线重连与登录失效处理
  function connect(){if(!token||location.protocol==='file:'||!allowReconnect||soloMode)return;if(ws&&ws.readyState<=1)return;clearTimeout(reconnectTimer);
    const scheme=location.protocol==='https:'?'wss':'ws';let socket;
    try{const wsHost=(location.port==='3000')?`${location.hostname}:${Number('8090')||8090}`:location.host;socket=new WebSocket(`${scheme}://${wsHost}/mp`)}catch{scheduleReconnect();return}
    ws=socket;
    clearTimeout(connectTimer);connectTimer=setTimeout(()=>{if(ws===socket&&socket.readyState===WebSocket.CONNECTING){ws=null;try{socket.close()}catch{}scheduleReconnect()}},8000);
    socket.onopen=()=>{if(ws!==socket)return;clearTimeout(connectTimer);retries=0;allowReconnect=true;lastRx=performance.now();scene=currentScene();const p=myPos();socketSend({type:'hello',scene,...p,look});socketSend({type:'announce.list',limit:50});clearInterval(pingTimer);pingTimer=setInterval(()=>socketSend({type:'ping'}),15000);clearInterval(netTimer);netTimer=setInterval(()=>{
      if(ws!==socket){clearInterval(netTimer);return}
      /* 服务器对每条 ping 都会回 pong（server.py:670），所以 32 秒收不到任何东西
         就是链路断了。半开 TCP 的 close 事件要等浏览器自己的超时，这里不等了：
         直接按断开处理并弹提示，真到 onclose 时 ws 已换人，那边会自己 return。 */
      if(performance.now()-lastRx>RX_STALL_MS){
        lastRx=performance.now();try{socket.close()}catch{}
        ws=null;clearInterval(netTimer);clearInterval(pingTimer);scheduleReconnect();
      }
    },4000);status(offlineSolo?'正在恢复联机大厅…':'已连接联机大厅',offlineSolo)};
    socket.onmessage=e=>{if(ws!==socket)return;lastRx=performance.now();try{onPacket(JSON.parse(e.data))}catch(err){console.error('[mp]',err)}};
    socket.onclose=e=>{if(ws!==socket)return;ws=null;clearTimeout(connectTimer);clearInterval(pingTimer);clearInterval(netTimer);if(e.code===4001||e.code===4003){clearAccountState();showAuth(e.code===4001?'该账号已在另一处登录':'请重新登录');return}if(boardSending){boardSending='';$('mpBoardForm').querySelector('button').disabled=false;$('mpBoardError').textContent='连接中断，留言未确认，请重试'}scheduleReconnect()};
  }
  // 处理服务端推送的各类数据包：欢迎、玩家、留言、论坛、私聊、任务、雪花等
  function onPacket(m){switch(m.type){
    case 'welcome':{const recovered=offlineSolo;offlineSolo=false;$('mpSoloCanteen').hidden=true;$('mpSoloExit').hidden=true;me=m.me;look=me.look;profiles.set(me.id,me);chatRestore();scene=m.scene;duckNet=null;peers.clear();m.peers.forEach(addPeer);blocks=new Set((m.blocks||[]).map(Number));MP.connected=true;lastMove='';connectedUI(true);updateSelf();
      /* 进场就抓一次每日任务和在线人数；之后每 15 秒刷一次在线数（按钮上那个数字）。 */
      loadTask();clearInterval(onlineTimer);onlineTimer=setInterval(loadOnline,15000);loadOnline();if(recovered)status('网络已恢复，自动返回联机大厅');if(showLookPrompt){showLookPrompt=false;openLookPanel();status('请设置你的卡通形象')}
      /* 重连之后把正开着的私聊重新拉一遍：断线期间对方发的、以及本地没存到的，一次补齐。 */
      if(chatWith)socketSend({type:'chat.history',withUser:chatWith,limit:30});break}
    /* 服务端发下来的每日任务状态（进场上线时一次、每跑完一圈一次）。 */
    case 'task.state':{const t={...m};delete t.type;setTask(t);break}
    case 'scene.peers':scene=m.scene;peers.clear();m.peers.forEach(addPeer);break;
    case 'peer.join':addPeer(m.peer);break;
    case 'peer.move':{const p=peers.get(m.id);if(p){const v=point(p,performance.now());p.fromX=v.x;p.fromY=v.y;p.x=m.x;p.y=m.y;p.dir=m.dir;p.at=performance.now()}break}
    case 'peer.leave':peers.delete(m.id);break;
    case 'snow.tracks':{
      if(m.snowing&&window.CampusWeather?.weather?.()!=='snow')window.CampusWeather?.setWeather?.('snow');
      window.CampusWeather?.ingestSnowSteps?.(m.steps,true);break}
    case 'snow.steps':window.CampusWeather?.ingestSnowSteps?.(m.steps,false);break;
    case 'peer.look':{const p=peers.get(m.id);if(p)p.look=m.look;const q=profiles.get(m.id);if(q)q.look=m.look;if(nearUser===m.id)nearUser=null;renderBoard();if(chatWith===m.id)renderChat();break}
    /* 服务器算好的鸭子状态（mp/server.py 的 duck_loop）。地图每帧读 MP.duckNet()。 */
    case 'ducks':duckNet=m;break;
    case 'announce.list':boardItems=m.items;renderBoard();break;
    case 'announce.new':boardItems.push(m);boardItems=boardItems.slice(-50);if($('mpBoard').hidden){unread++;updateUnread()}renderBoard();break;
    /* 管理员在后台点「清理」，那条留言当场从所有人的留言板上消失 */
    case 'announce.remove':boardItems=boardItems.filter(a=>Number(a.id)!==Number(m.id));renderBoard();break;
    case 'muted':status(m.msg||'你已被禁言');break;
    case 'announce.ack':if(m.clientMsgId===boardSending){clearTimeout(boardTimer);boardSending='';$('mpBoardInput').value='';$('mpBoardForm').querySelector('button').disabled=false;$('mpBoardError').textContent='留言已发送'}break;
    case 'forum.changed':forumRefreshSoon();break;
    case 'forum.remove':{
      if($('mpForum').hidden)break;
      if(Number(m.postId)===Number(forumDetailId)&&!$('mpForumDetail').hidden){forumSetView('list');status('这个帖子已被管理员清理')}
      forumRefreshSoon();break}
    case 'chat.history':chatCache.set(m.withUser,mergeMessages(chatCache.get(m.withUser)||[],m.items));chatMore.set(m.withUser,!!m.hasMore);if(m.items.length)chatOldest.set(m.withUser,Number(m.items[0].msgId));chatSave(m.withUser);if(chatWith===m.withUser)renderChat();break;
    case 'chat.msg':{if(seenMsgs.has(m.msgId))break;seenMsgs.add(m.msgId);const other=m.from===me.id?m.to:m.from;chatCache.set(other,mergeMessages(chatCache.get(other)||[],[m]));chatSave(other);if(chatWith===other&&!$('mpChat').hidden)renderChat();else{status(m.fromNickname+' 发来新消息');if(Number(m.from)!==Number(me.id)){chatUnread.set(other,(chatUnread.get(other)||0)+1);updateChatBadge();if(!$('mpChatList').hidden)renderChatList()}}break}
    case 'chat.ack':{const p=pending.get(m.clientMsgId);if(p){pending.delete(m.clientMsgId);const msg={...p,msgId:m.msgId,at:m.at};chatCache.set(p.to,mergeMessages(chatCache.get(p.to)||[],[msg]));chatSave(p.to);if(chatWith===p.to)renderChat()}break}
    case 'presence':{const p=profiles.get(m.userId);if(p){p.online=m.online;p.lastSeen=m.lastSeen}renderBoard();if(chatWith===m.userId)renderChatTitle();break}
    case 'fbwg.state':case 'fbwg.ctl':case 'fbwg.rank':case 'fbwg.players':case 'fbwg.invite':case 'fbwg.reply':case 'fbwg.leave':{if(window.MPFbwgLink&&window.MPFbwgLink.onState)try{window.MPFbwgLink.onState(m)}catch(err){console.error('[fbwg]',err)}break}
    case 'error':if(m.code?.startsWith('ANNOUNCE')){if(!m.clientMsgId||m.clientMsgId===boardSending){clearTimeout(boardTimer);boardSending='';$('mpBoardForm').querySelector('button').disabled=false;$('mpBoardError').textContent=m.msg}}else if(m.code?.startsWith('CHAT')){
      $('mpChatError').textContent=m.msg;
      /* 没送达的那条也要留在聊天记录里，旁边打一个红色感叹号 ——
         否则用户只看到输入框清空了，不知道对方到底收没收到。 */
      const p=m.clientMsgId?pending.get(m.clientMsgId):null;
      if(p){pending.delete(m.clientMsgId);const msg={...p,msgId:8e15+(++failedSeq),at:new Date().toISOString(),failed:m.msg};chatCache.set(p.to,mergeMessages(chatCache.get(p.to)||[],[msg]));chatSave(p.to);if(chatWith===p.to)renderChat()}
    }status(m.msg);break;
  }}
  // 合并两份私聊消息（按 msgId 去重并升序排列）
  function mergeMessages(a,b){const map=new Map([...a,...b].map(x=>[x.msgId,x]));return [...map.values()].sort((x,y)=>x.msgId-y.msgId)}
  // 记录一名同场景玩家并初始化其位置插值与资料
  function addPeer(v){if(v.id===me?.id)return;peers.set(v.id,{...v,fromX:v.x,fromY:v.y,at:performance.now()});profiles.set(v.id,{...(profiles.get(v.id)||{}),...v,online:true})}
  // 按时间在上一位置与当前位置之间线性插值，让移动更平滑
  function point(p,now){const t=Math.min(1,Math.max(0,(now-p.at)/120));return{x:p.fromX+(p.x-p.fromX)*t,y:p.fromY+(p.y-p.fromY)*t}}
  /* ===== 同场景玩家、附近的人与未读角标 ===== */
  // 刷新「附近的人」卡片：找 52 像素内最近的玩家并显示
  function updateNearby(){
    const platformOpen=!!CENTER.plat;
    $('mpTopBtns').hidden=platformOpen;
    if(platformOpen)$('mpBoard').hidden=true,$('mpForum').hidden=true;
    const card=$('mpNearby');
    if(!MP.connected||anyTopPanelOpen()||!$('mpChat').hidden||!$('mpProfileShade').hidden){card.hidden=true;return}
    const here=myPos(),now=performance.now();let closest=null,distance=52;
    for(const p of peers.values()){
      const v=point(p,now),d=Math.hypot(here.x-v.x,here.y-v.y);
      if(d<distance){closest=p;distance=d}
    }
    if(!closest){card.hidden=true;nearUser=null;return}
    if(nearUser!==closest.id){
      nearUser=closest.id;const who=$('mpNearbyWho'),text=document.createElement('span');
      text.textContent=closest.nickname;who.replaceChildren(avatarEl(closest.look,closest.id,true,false),text);
    }
    card.hidden=false;
  }
  // 刷新留言板未读角标
  function updateUnread(){const e=$('mpUnread');e.hidden=!unread;e.textContent=String(unread)}
  // 汇总各会话未读数，刷新「我的聊天」总角标
  function updateChatBadge(){const e=$('mpChatUnread');if(!e)return;let n=0;for(const v of chatUnread.values())n+=v;e.textContent=String(n);e.hidden=!n}
  /* ===== 我的聊天（会话列表） ===== */
  // 渲染会话列表：按最近消息排序，缺资料时补拉并显示未读数
  function renderChatList(){
    const body=$('mpChatListBody');if(!body)return;body.replaceChildren();
    if(!me)return;
    const rows=[...chatCache.keys()].filter(id=>Number(id)!==Number(me.id)).map(id=>{
      const items=chatCache.get(id)||[],last=items[items.length-1]||null;
      return {id,last,at:last?new Date(last.at).getTime():0};
    }).sort((a,b)=>b.at-a.at);
    if(!rows.length){
      /* [缺陷04] 空列表不再只给一行灰字：图标 + 标题 + 做法 + 一键回到地图。
         面板盖住了地图，原提示"在地图上点头像"必须先关掉面板，这里直接把出口给出来。 */
      const box=document.createElement('div');box.className='mp-chat-empty';
      const icon=document.createElement('div');icon.className='mp-chat-empty-icon';if(desktop)icon.append($('mpChatToggle').querySelector('svg').cloneNode(true));else icon.textContent='💬';
      const title=document.createElement('b');title.textContent='还没有聊天';
      const tip=document.createElement('p');tip.textContent='在地图上点同学的头像，再选「发起对话」，就能开始私聊。';
      const go=document.createElement('button');go.type='button';go.className='mp-primary';go.textContent='去地图上找同学';
      go.onclick=closeChatList;
      box.append(icon,title,tip,go);body.append(box);return;
    }
    /* 聊天对象可能不在本地 profiles 里：逐个拉 /profile/{id}，拿真实的 look 和昵称再重画 */
    const missing=[...new Set(rows.map(r=>Number(r.id)))].filter(id=>{
      if(chatListLoading.has(id))return false;
      const p=profiles.get(id);return !p||!p.look;
    });
    for(const id of missing.slice(0,20)){
      chatListLoading.add(id);
      ensureProfile(id).then(()=>{if(!$('mpChatList').hidden)renderChatList()}).catch(()=>{})
        .finally(()=>chatListLoading.delete(id));
    }
    for(const row of rows){
      const p=chatProfile(row.id);
      const item=document.createElement('button');item.type='button';item.className='mp-chat-item';
      const av=document.createElement('span');av.className='av';iconTo(av,p.look,row.id,p.online);
      const who=document.createElement('span');who.className='who';
      const b=document.createElement('b');b.textContent=p.nickname;
      const small=document.createElement('small');
      small.textContent=row.last?((Number(row.last.from)===Number(me.id)?'你：':'')+row.last.content):'还没有消息';
      who.append(b,small);
      const un=document.createElement('span');un.className='unread';
      const n=chatUnread.get(Number(row.id))||0;
      un.textContent=n>99?'99+':String(n);un.hidden=!n;
      item.append(av,who,un);
      item.onclick=()=>{closeChatList();openChat(row.id)};
      body.append(item);
    }
  }
  // 打开「我的聊天」面板并从服务端同步最近会话
  async function openChatList(){
    if(!me)return;
    const accountId=Number(me.id), accountToken=token;
    closeTopPanels('mpChatList');
    renderChatList();
    $('mpChatList').hidden=false;
    for(const k in keys)keys[k]=0;
    const body=$('mpChatListBody');
    const notice=document.createElement('p');notice.className='mp-muted';
    notice.textContent='正在同步聊天记录…';body.prepend(notice);
    try{
      const data=await api('/history/me',{timeout:12000});
      if(!me||Number(me.id)!==accountId||token!==accountToken)return;
      for(const c of (Array.isArray(data.conversations)?data.conversations:[])){
        const peer=Number(c.peer), last=Array.isArray(c.items)?c.items[0]:null;
        if(!Number.isSafeInteger(peer)||peer<=0||peer===accountId||!last||!Number.isSafeInteger(Number(last.id)))continue;
        const m={msgId:Number(last.id),from:last.mine?accountId:peer,to:last.mine?peer:accountId,content:last.content,at:last.at};
        chatCache.set(peer,mergeMessages(chatCache.get(peer)||[],[m]));chatSave(peer);
      }
      if(!$('mpChatList').hidden)renderChatList();
    }catch(e){
      if(!me||Number(me.id)!==accountId||token!==accountToken)return;
      if(!$('mpChatList').hidden){renderChatList();const tip=document.createElement('p');tip.className='mp-muted';tip.textContent='聊天记录同步失败，请关闭后重试。';$('mpChatListBody').prepend(tip)}
    }
  }
  // 关闭「我的聊天」面板
  function closeChatList(){$('mpChatList').hidden=true}
  /* ===== 留言板（全校公告栏） ===== */
  // 增量渲染留言板：按 id 排序，尽量保持滚动位置不跳
  function renderBoard(){
    const list=$('mpBoardList');
    const ordered=[...new Map(boardItems.map(a=>[String(a.id),a])).values()].sort((a,b)=>Number(a.id)-Number(b.id));
    const wanted=new Set(ordered.map(a=>String(a.id)));
    const oldTop=list.scrollTop, first=list.dataset.rendered!=='1';
    const atBottom=list.scrollHeight-list.clientHeight-oldTop<=32;
    const top=list.getBoundingClientRect().top;
    const anchor=[...list.children].find(el=>wanted.has(el.dataset.messageId)&&el.getBoundingClientRect().bottom>top);
    const anchorId=anchor?.dataset.messageId, anchorOffset=anchor?anchor.getBoundingClientRect().top-top:0;
    const existing=new Map([...list.children].map(el=>[el.dataset.messageId,el]));
    list.style.overflowAnchor='none';
    for(const el of [...list.children])if(!wanted.has(el.dataset.messageId))el.remove();
    let cursor=list.firstElementChild;
    for(const a of ordered){
      const id=String(a.id), item=existing.get(id)||document.createElement('div');
      item.className='mp-post';item.dataset.messageId=id;
      const av=avatarEl(a.look,a.userId,a.online!==false),body=document.createElement('div'),meta=document.createElement('div'),content=document.createElement('div');
      body.className='mp-post-body';meta.className='mp-post-meta';meta.textContent=a.nickname+' · '+timeText(a.at);content.textContent=a.content;
      body.append(meta,content);item.replaceChildren(av,body);
      if(item!==cursor)list.insertBefore(item,cursor);
      cursor=item.nextElementSibling;
    }
    if(!ordered.length){const empty=document.createElement('div');empty.className='mp-empty';empty.textContent='还没有留言，说第一句吧。';list.append(empty);}
    list.dataset.rendered='1';
    if(first||atBottom)list.scrollTop=list.scrollHeight;
    else {
      const retained=[...list.children].find(el=>el.dataset.messageId===anchorId);
      list.scrollTop=retained?oldTop+retained.getBoundingClientRect().top-top-anchorOffset:oldTop;
    }
  }
  // 打开留言板面板，请求最新留言并聚焦输入框
  function openBoard(){closeTopPanels('mpBoard');$('mpBoard').hidden=false;unread=0;updateUnread();
    const sent=MP.connected&&socketSend({type:'announce.list',limit:50});
    $('mpBoardError').textContent=sent?'':'连接已断开，恢复网络后请重新打开留言板';
    if(sent)$('mpBoardInput').focus()}

  /* ===== 校园论坛 ===== */
  /* --- 🗣 校园论坛 ---------------------------------------------------------
     帖子 / 评论 / 点赞都在服务端三张表里（mp_forum_*），打开面板拉一次列表；
     别人发帖、评论、点赞时服务端推 forum.changed，面板开着就自动刷新。
     ⚠️ 标题/正文/评论全是用户输入 ⇒ 一律 textContent，不拼 innerHTML。 */
  const FORUM_TITLE_MAX=60,FORUM_CONTENT_MAX=2000,FORUM_COMMENT_MAX=500;
  // 生成论坛里的可点击头像按钮（点击查看主页）
  function forumAvatar(recipe,id,online){
    const btn=document.createElement('button');
    btn.type='button';btn.className='mp-forum-avatar';btn.title='查看主页';btn.setAttribute('aria-label','查看主页');
    btn.append(avatarEl(recipe,id,online,false));
    btn.onclick=e=>{e.stopPropagation();showProfile(id)};
    return btn;
  }
  let forumDetailSeq=0;
  // 切换论坛面板视图：列表 / 发帖 / 帖子详情，并更新标题
  function forumSetView(view){
    forumDetailSeq++;
    $('mpForumListView').hidden=view!=='list';
    $('mpForumCompose').hidden=view!=='compose';
    $('mpForumDetail').hidden=view!=='detail';
    $('mpForumTitle').textContent=view==='compose'?'发布帖子':view==='detail'?'帖子详情':'校园论坛';
    if(view!=='detail')forumDetailId=0;
  }
  // 打开校园论坛面板并加载帖子列表
  function openForum(){
    if(!token){showAuth('请先登录后再进论坛');return}
    closeTopPanels('mpForum');
    $('mpForum').hidden=false;
    forumSetView('list');
    loadForum();
  }
  // 从服务端拉取论坛帖子列表并渲染
  async function loadForum(){
    if(!token)return;
    const seq=++forumSeq;
    try{
      const data=await api('/forum/posts?limit=30',{timeout:12000});
      if(seq!==forumSeq)return;
      forumItems=data.items||[];
      renderForumList();
    }catch(e){
      if(seq!==forumSeq)return;
      const list=$('mpForumList');list.replaceChildren();
      const empty=document.createElement('div');empty.className='mp-empty';empty.textContent='论坛暂时打不开：'+e.message;list.append(empty);
      $('mpForumCount').textContent='';
    }
  }
  // 渲染论坛帖子列表（无帖子时显示空提示）
  function renderForumList(){
    const list=$('mpForumList');list.replaceChildren();
    $('mpForumCount').textContent=forumItems.length?('共 '+forumItems.length+' 篇'):'';
    if(!forumItems.length){const empty=document.createElement('div');empty.className='mp-empty';empty.textContent='还没有帖子，发第一篇吧。';list.append(empty);return}
    for(const post of forumItems)list.append(forumItem(post));
  }
  // 构建单条帖子卡片：头像、作者、标题、摘要、点赞与评论数
  function forumItem(post){
    const item=document.createElement('article');item.className='mp-forum-item';
    const main=document.createElement('div');main.className='mp-forum-main';
    const meta=document.createElement('div');meta.className='mp-forum-meta';
    const who=document.createElement('b');who.textContent=post.nickname;
    const time=document.createElement('span');time.textContent=timeText(post.at);
    meta.append(who,time);
    const title=document.createElement('h3');title.className='mp-forum-item-title';
    if(post.pinned){const pin=document.createElement('span');pin.className='mp-forum-pin';pin.textContent='置顶';title.append(pin)}
    title.append(document.createTextNode(post.title));
    const excerpt=document.createElement('p');excerpt.className='mp-forum-excerpt';excerpt.textContent=post.excerpt||'';
    const stats=document.createElement('div');stats.className='mp-forum-stats';
    const like=document.createElement('button');like.type='button';like.className='mp-forum-like'+(post.liked?' on':'');
    like.textContent=(post.liked?'♥ ':'♡ ')+post.likeCount;like.title=post.liked?'取消点赞':'点赞';
    like.onclick=e=>{e.stopPropagation();setForumLike(post.id,!post.liked,like)};
    const comments=document.createElement('span');comments.className='mp-forum-comments';comments.textContent='💬 '+post.commentCount;
    stats.append(like,comments);
    main.append(meta,title,excerpt,stats);
    item.append(forumAvatar(post.look,post.userId,post.online),main);
    item.onclick=()=>openForumPost(post.id);
    return item;
  }
  // 点赞/取消点赞帖子，并同步列表与详情里的按钮状态
  async function setForumLike(id,on,button){
    if(!token||button?.disabled)return;
    if(button)button.disabled=true;
    try{
      const result=await api('/forum/posts/'+id+'/like',{method:'POST',body:JSON.stringify({on})});
      const post=forumItems.find(x=>Number(x.id)===Number(id));
      if(post){post.liked=result.liked;post.likeCount=result.likeCount}
      if(button){button.classList.toggle('on',result.liked);button.textContent=(result.liked?'♥ ':'♡ ')+result.likeCount;button.title=result.liked?'取消点赞':'点赞'}
      if(!$('mpForumDetail').hidden&&Number(forumDetailId)===Number(id))loadForumDetail(id);
    }catch(e){status(e.message)}
    finally{if(button)button.disabled=false}
  }
  // 在帖子列表与发帖表单之间切换
  function showForumCompose(on){
    if(on){
      forumSetView('compose');
      $('mpForumTitleInput').value='';$('mpForumContent').value='';$('mpForumError').textContent='';
      $('mpForumTitleInput').focus();
    }else forumSetView('list');
  }
  // 提交新帖：校验标题正文，发布成功后刷新列表并打开详情
  async function submitForumPost(e){
    e.preventDefault();
    if(forumBusy)return;
    const title=$('mpForumTitleInput').value.trim(),content=$('mpForumContent').value.trim();
    const error=$('mpForumError'),button=$('mpForumSubmit');
    if(!title||title.length>FORUM_TITLE_MAX){error.textContent='标题须为 1 至 60 字';return}
    if(!content||content.length>FORUM_CONTENT_MAX){error.textContent='正文须为 1 至 2000 字';return}
    forumBusy=true;button.disabled=true;error.textContent='正在发布…';
    try{
      const post=await api('/forum/posts',{method:'POST',body:JSON.stringify({title,content,clientMsgId:clientId()})});
      $('mpForumTitleInput').value='';$('mpForumContent').value='';error.textContent='';
      await loadForum();
      openForumPost(post.id);
    }catch(ex){error.textContent=ex.message}
    finally{forumBusy=false;button.disabled=false}
  }
  // 打开某篇帖子的详情视图并开始加载
  function openForumPost(id){
    forumDetailId=Number(id);
    forumSetView('detail');
    $('mpForumDetailBody').replaceChildren();
    $('mpForumDetailError').textContent='';
    loadForumDetail(id);
  }
  // 拉取并渲染帖子详情（带请求序号校验，防旧响应覆盖新内容）
  async function loadForumDetail(id){
    if(!token||Number(forumDetailId)!==Number(id)||$('mpForum').hidden)return;
    const seq=++forumDetailSeq,requestToken=token;
    // 判断这次详情请求是否仍有效（序号、令牌、面板都匹配）
    const current=()=>seq===forumDetailSeq&&requestToken===token&&
      !$('mpForum').hidden&&!$('mpForumDetail').hidden&&Number(forumDetailId)===Number(id);
    try{
      const post=await api('/forum/posts/'+id,{timeout:12000});
      if(!current())return;
      renderForumDetail(post);
    }catch(e){
      if(current())$('mpForumDetailError').textContent=e.message;
    }
  }
  // 渲染帖子详情：作者、正文、点赞举报与评论区（已有评论表单时保留用户输入）
  function renderForumDetail(post){
    const container=$('mpForumDetailBody');
    const scrollTop=container.scrollTop;
    const currentForm=container.querySelector('.mp-forum-comment-form');
    const box=document.createDocumentFragment();
    const isOwner=!!me&&Number(me.id)===Number(post.userId);
    const author=document.createElement('div');author.className='mp-forum-detail-author';
    const details=document.createElement('div');
    const name=document.createElement('b');name.textContent=post.nickname;
    const time=document.createElement('div');time.className='mp-muted';time.textContent=timeText(post.at);
    details.append(name,time);author.append(forumAvatar(post.look,post.userId,post.online),details);
    const title=document.createElement('h3');title.className='mp-forum-detail-title';
    if(post.pinned){const pin=document.createElement('span');pin.className='mp-forum-pin';pin.textContent='置顶';title.append(pin)}
    title.append(document.createTextNode(post.title));
    const content=document.createElement('div');content.className='mp-forum-content';content.textContent=post.content;
    const stats=document.createElement('div');stats.className='mp-forum-stats';
    const like=document.createElement('button');like.type='button';like.className='mp-forum-like'+(post.liked?' on':'');
    like.textContent=(post.liked?'♥ ':'♡ ')+post.likeCount;like.title=post.liked?'取消点赞':'点赞';
    like.onclick=()=>setForumLike(post.id,!post.liked,like);
    const comments=document.createElement('span');comments.className='mp-forum-comments';comments.textContent='💬 '+post.commentCount+' 条评论';
    const report=document.createElement('button');report.type='button';report.className='mp-forum-report';report.textContent='举报';
    report.onclick=()=>openForumReport('forum_post',post.id,0,post.nickname);
    stats.append(like,comments,report);
    box.append(author,title,content,stats);
    const titleRow=document.createElement('h4');titleRow.className='mp-forum-comments-title';titleRow.textContent='留言 · '+(post.comments?.length||0);
    box.append(titleRow);
    const list=document.createElement('div');list.className='mp-forum-comment-list';
    if(!post.comments?.length){const empty=document.createElement('div');empty.className='mp-empty';empty.textContent='还没有留言，说第一句吧。';list.append(empty)}
    else for(const c of post.comments){
      const row=document.createElement('div');row.className='mp-forum-comment';
      const body=document.createElement('div');body.className='mp-forum-comment-body';
      const meta=document.createElement('div');meta.className='mp-forum-meta';
      if(c.pinned){const pin=document.createElement('span');pin.className='mp-forum-pin';pin.textContent='置顶';meta.append(pin)}
      const who=document.createElement('b');who.textContent=c.nickname;
      const at=document.createElement('span');at.textContent=timeText(c.at);
      meta.append(who,at);
      if(isOwner){
        const pin=document.createElement('button');pin.type='button';pin.className='mp-forum-pinbtn';
        pin.textContent=c.pinned?'取消置顶':'置顶';
        pin.title=c.pinned?'取消这条留言在本帖的置顶':'把这条留言置顶在本帖最前';
        pin.onclick=()=>setForumCommentPin(post.id,c,pin);
        meta.append(pin);
      }
      const report=document.createElement('button');report.type='button';report.className='mp-forum-report';report.textContent='举报';
      report.onclick=()=>openForumReport('forum_comment',post.id,c.id,c.nickname);
      meta.append(report);
      const text=document.createElement('div');text.className='mp-forum-comment-text';text.textContent=c.content;
      body.append(meta,text);row.append(forumAvatar(c.look,c.userId,c.online),body);list.append(row);
    }
    box.append(list);
    // 已有评论表单时只替换上方内容并保持滚动位置
    if(currentForm){
      for(const child of Array.from(container.children))if(child!==currentForm)child.remove();
      container.insertBefore(box,currentForm);
      container.scrollTop=scrollTop;
      return;
    }
    const form=document.createElement('form');form.className='mp-forum-comment-form';
    const input=document.createElement('textarea');input.className='mp-field';input.maxLength=FORUM_COMMENT_MAX;input.rows=2;input.placeholder='写留言…（Enter 发送）';
    const send=document.createElement('button');send.type='submit';send.className='mp-primary';send.textContent='发送';
    form.append(input,send);
    // 评论表单提交：校验后发布评论并刷新详情与列表
    form.onsubmit=async e=>{
      e.preventDefault();
      const value=input.value.trim();
      if(!value){$('mpForumDetailError').textContent='留言不能为空';return}
      if(value.length>FORUM_COMMENT_MAX){$('mpForumDetailError').textContent='留言最多 500 字';return}
      send.disabled=true;$('mpForumDetailError').textContent='';
      try{
        await api('/forum/posts/'+post.id+'/comments',{method:'POST',body:JSON.stringify({content:value,clientMsgId:clientId()})});
        input.value='';await loadForumDetail(post.id);loadForum();
      }catch(ex){$('mpForumDetailError').textContent=ex.message}
      finally{send.disabled=false}
    };
    input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();form.requestSubmit()}};
    box.append(form);
    container.replaceChildren(box);
    container.scrollTop=0;
  }
  // 置顶/取消置顶帖子里的一条评论（仅楼主可用）
  async function setForumCommentPin(postId,comment,button){
    if(!token||button?.disabled)return;
    button.disabled=true;
    try{
      await api('/forum/comments/'+comment.id+'/pin',{method:'POST',body:JSON.stringify({on:!comment.pinned})});
      await loadForumDetail(postId);
    }catch(e){$('mpForumDetailError').textContent=e.message}
    finally{button.disabled=false}
  }
  // 论坛收到变更通知后防抖刷新当前视图（350ms）
  function forumRefreshSoon(){
    clearTimeout(forumTimer);
    forumTimer=setTimeout(()=>{
      if($('mpForum').hidden)return;
      if(!$('mpForumDetail').hidden&&forumDetailId)loadForumDetail(forumDetailId);
      if(!$('mpForumListView').hidden)loadForum();
    },350);
  }

  /* ===== 公告面板 ===== */
  /* --- 公告面板 ---------------------------------------------------------- */
  // 把公告时间格式化成「年-月-日 时:分」
  function noticeTime(iso){const d=new Date(iso);if(Number.isNaN(d.getTime()))return '';const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+' '+p(d.getHours())+':'+p(d.getMinutes())}
  // 读取本地记录的最新已读公告 id
  function noticeSeen(){try{return Number(localStorage.getItem(NOTICE_SEEN_KEY))||0}catch{return 0}}
  // 根据是否有未读新公告刷新红点
  function updateNoticeDot(){const top=NOTICES.length?NOTICES[0].id:0;$('mpNoticeDot').hidden=!(top>noticeSeen())}
  // 渲染公告列表（按 id 倒序，每条含企划组标签、标题、时间和正文）
  function renderNotice(){const list=$('mpNoticeList');list.replaceChildren();
    if(!NOTICES.length){const e=document.createElement('div');e.className='mp-empty';e.textContent='还没有更新通知。';list.append(e);return}
    for(const n of [...NOTICES].sort((a,b)=>b.id-a.id)){const item=document.createElement('article');item.className='mp-notice';
      const head=document.createElement('div');head.className='mp-notice-head';
      const tag=document.createElement('span');tag.className='mp-notice-tag';tag.textContent='企划组';
      const t=document.createElement('b');t.textContent=n.title;
      const time=document.createElement('time');time.textContent=noticeTime(n.at);
      head.append(tag,t,time);
      const body=document.createElement('p');body.className='mp-notice-body';body.textContent=n.body;
      item.append(head,body);list.append(item)}}
  // 打开公告面板，记为已读并刷新列表
  function openNotice(){closeTopPanels('mpNotice');$('mpNotice').hidden=false;
    try{const top=NOTICES.length?String(NOTICES[0].id):'0';localStorage.setItem(NOTICE_SEEN_KEY,top)}catch{}
    updateNoticeDot();renderNotice()}

  /* ===== 右上角面板互斥管理 ===== */
  /* --- 右上角四块面板共用一个坑位 ------------------------------------------
     公告 / 留言板 / 每日任务 / 当前在线都是 right:16 top:53 那一格，
     同一时刻只许开一块（以前是两两互相 hidden，加到四块就成 12 条了）。 */
  // 共用右上角同一坑位的面板 id 列表
  const TOP_PANELS=['mpBoard','mpNotice','mpTask','mpOnline','mpPortal','mpPulse','mpForum','mpTutorial','mpChatList'];
  // 关闭这些面板（可保留一个），顺带停掉全校动态轮询
  function closeTopPanels(keep=''){for(const id of TOP_PANELS)if(id!==keep)$(id).hidden=true;if(keep!=='mpPulse'){clearInterval(pulseTimer);pulseTimer=0}}
  // 判断是否有任一右上角面板开着
  function anyTopPanelOpen(){return TOP_PANELS.some(id=>!$(id).hidden)}

  /* ===== 每日任务与乐跑 ===== */
  /* --- 📋 每日任务 + 🏃 乐跑 ------------------------------------------------
     一天两份猫粮：① 当天第一次进来送一份（服务端在 /login、/session 里发）；
     ② 在新体育馆旁边那个操场跑满五圈，再送一份。
     喂猫扣一份 ⇒ `catFeed` 被包了一层（见文件末尾的 MPTask 那段）：
     没粮时返回 "nofood"，地图那边就改成"今日猫粮不够了"。
     乐跑的**判据**在下面 RUN 里，客户端只负责"我过了一圈"；发不发粮由服务端
     看它自己攒的位移、两圈间隔、以及当时人是不是站在操场里决定（server.py task.lap）。 */
  // 构建每日任务里的一行（完成勾、标题说明、奖励）
  function taskRow(title,desc,ok){
    const row=document.createElement('div');row.className='mp-task-row'+(ok?' done':'');
    const tick=document.createElement('span');tick.className='mp-task-tick';tick.textContent=ok?'✓':'○';
    const text=document.createElement('div');text.className='mp-task-text';
    const b=document.createElement('b');b.textContent=title;
    const small=document.createElement('span');small.textContent=desc;
    text.append(b,small);
    const reward=document.createElement('span');reward.className='mp-task-reward';reward.textContent='+1 猫粮';
    row.append(tick,text,reward);return row;
  }
  // 渲染每日任务面板：登录奖励、乐跑进度与今日剩余猫粮
  function renderTask(){
    const body=$('mpTaskBody');if(!body)return;body.replaceChildren();
    /* 还没读到今天的账就先说"正在读取"：拿默认值画一张 0/2 的图，玩家会以为今天的粮没了。 */
    if(!taskState){const e=document.createElement('div');e.className='mp-empty';e.textContent='正在读取今天的任务…';body.append(e);return}
    const t=taskState;
    body.append(taskRow('每日登录',t.loginFood?'今天已经领到了':'进来就算完成',t.loginFood));
    body.append(taskRow('乐跑五圈',t.runFood?'今天已经跑完了':'已经跑了 '+t.laps+' / '+t.goal+' 圈',t.runFood));
    const food=document.createElement('div');food.className='mp-task-food';
    const label=document.createElement('span');label.textContent='今日猫粮';
    const num=document.createElement('b');num.textContent=t.foodLeft+' / '+t.foodMax+' 份';
    food.append(label,num);body.append(food);
    const tip=document.createElement('p');tip.className='mp-task-tip';
    tip.textContent='一份猫粮只能喂一次猫，同一只猫一天也只吃一次。操场在新体育馆旁边，绕着跑道按顺序跑满五圈就算完成乐跑。';
    body.append(tip);
  }
  // 打开每日任务面板并刷新任务
  function openTask(){closeTopPanels('mpTask');$('mpTask').hidden=false;renderTask();loadTask()}
  // 拉取当前账号的每日任务状态
  async function loadTask(){if(!token)return;try{setTask(await api('/task/me'))}catch{}}
  // 更新任务状态并重绘；桌面端进度有变化时给任务按钮加提醒高亮
  function setTask(state){if(!state)return;if(desktop&&taskState&&$('mpTask').hidden&&['laps','runFood','foodLeft'].some(k=>state[k]!==taskState[k]))$('mpTaskToggle').classList.add('changed');taskState=state;renderTask();runHudUpdate()}
  /* 跨北京时间零点：页面不关就一直揣着昨天的 taskState，喂猫/乐跑的守卫会拿
     昨天的额度拦人（BUG-29）。bjToday() 与服务端 day_text() 同一算法（UTC+8 取日期），
     对不上就是旧账——定时 15 秒对一次表，对不上就重新拉一次（没跨天不发请求）。 */
  // 取北京时间（UTC+8）的日期字符串 YYYY-MM-DD，用于判断跨天
  function bjToday(){return new Date(Date.now()+8*3600e3).toISOString().slice(0,10)}
  // 判断缓存的任务状态是不是昨天的旧账
  function taskStale(){return !!(token&&taskState&&taskState.day&&taskState.day!==bjToday())}
  setInterval(()=>{if(taskStale())loadTask()},15000);

  /* ===== 传送门 ===== */
  /* --- 🌀 传送门 ----------------------------------------------------------
     四颗按钮一键站到楼门口。位置**现算**：拿楼名在 CAMPUS 里找那一行，再用
     zoneRect 换算成像素，取矩形下沿正中 —— 全图的门都开在朝南那条边上，
     门口气泡 #dtip 也是钉在 rect.y + rect.h。
     ⚠️ 落点必须过 `blocked`（建筑、树、围墙）和 `canWalk`（校园边界）两道闸。
        主循环只放行"下一格不撞"的移动，把人塞进碰撞盒里就再也走不出来了。
        所以正中撞了就往两侧退，还不行就往下挪一档。
     ⚠️ `player` / `blocked` / `keys` / `CAMPUS` 都是地图那个 script 里的顶层
        声明，本文件是它之后的另一条 script，运行时读得到（加载期读会撞 TDZ，
        所以这里全写在点击回调里）。 */
  const PORTAL_SPOTS=[
    {tag:'🍜',name:'食堂阿姨',place:'学生1食堂门口',bld:'学生1食堂',tip:'到食堂门口了'},
    {tag:'🏛️',name:'学活下沉广场',place:'学生活动服务中心北侧',x:430,y:1285,portraitZoom:1/2,tip:desktop?'已到学活下沉广场 · 右上角地图可缩放':'已到学活下沉广场 · 右下角可缩放'},
    {tag:'🎴',name:'UNO 3D 牌局',place:'逸夫楼 · 3D 牌桌',mobileGame:'uno3d',tip:'已打开 UNO 3D 牌局'},
    {tag:'🀄',name:'掼蛋',place:'逸夫楼 · 一楼大厅牌桌',mobileGame:'guandan3d',tip:'已打开教室掼蛋 3D'},
    {tag:'💻',name:'算法哥',  place:'计算机中心门口',bld:'计算机中心',mobileGame:'agent',tip:'到计算机中心门口了 · 按 F 进去'},
    {tag:'📚',name:'学霸姐',  place:'逸夫楼门口',    bld:'逸夫楼',    tip:'到逸夫楼门口了 · 按 F 进去'},
    {tag:'🙈',name:'躲猫猫',  place:'逸夫楼门口',    bld:'逸夫楼',mobileGame:'duo1',tip:'到逸夫楼门口了 · 进楼走到公告栏前按 F'},
    /* 3D 牌桌在逸夫楼一楼大厅；传送门先送到楼门口。 */
    {tag:'🃏',name:'斗地主',  place:'逸夫楼 · 一楼大厅牌桌', bld:'逸夫楼',mobileGame:'ddz',tip:'到逸夫楼门口了 · 进楼走到牌桌前按 F'},
    {tag:'🏀',name:'篮球场',  place:'篮球场南门 · 球架前', x:3560, y:1490, tip:'到篮球场入口了 · 按 F 打球'},
    {tag:'🏃',name:'操场竞赛',place:'新体育馆旁 · 跑道起跑门', game:'track', tip:'已打开操场竞赛'},
    {tag:'🧊',name:'森林冰火人',place:'学活下沉广场 · 元素庙', game:'fbwg', tip:'已到元素庙门口 · 点击进庙'},
    {tag:'🎒',name:'校园故事',place:'16 号楼宿舍门口', bld:'16宿舍楼', tip:'到 16 号楼宿舍门口了 · 走到门口按 F 进剧情'}
  ];
  // 打开传送门列表（首次生成按钮）；私聊开着时先收起，避免互相遮挡
  function portalOpen(){
    closeTopPanels('mpPortal');
    /* 缺陷02（2026-12-02）：传送门列表 #mpPortal 与私聊面板 #mpChat 同占右上角、
       同为 z-index 46，而 mpChat 在 DOM 里更靠后 ⇒ 私聊开着时列表即使弹出也被
       整个盖住（缺陷02 原话"点传送门没有反应"）。mpChat 不在 TOP_PANELS，
       closeTopPanels 管不到它，这里显式收起——聊天记录保留，与缺陷01 同语义。 */
    if(!$('mpChat').hidden)closeChat();
    const body=$('mpPortalBody');
    if(!body.childElementCount){
      for(const s of PORTAL_SPOTS){
        const b=document.createElement('button');
        b.type='button';b.className='mp-portal-row';
        /* 四个标签全是本文件里写死的常量，不含任何用户输入 ⇒ 与公告面板同一套写法。 */
        b.innerHTML='<span class="mp-portal-tag">'+(desktop?String(body.children.length+1).padStart(2,'0'):s.tag)+'</span>'
          +'<span class="mp-portal-text"><b>'+s.name+'</b><span>'+s.place+'</span></span>'
          +'<span class="mp-portal-go">去 →</span>';
        b.onclick=()=>portalGo(s);
        body.append(b);
      }
    }
    $('mpPortal').hidden=false;
  }
  window.addEventListener('message',e=>{
    const frame=document.getElementById('ctrF');
    if(e.origin!==location.origin||!frame||e.source!==frame.contentWindow)return;
    const path=new URL(frame.src,location.href).pathname;
    if(((path==='/guandan/'&&e.data?.px==='guandan-exit')||(path==='/ddz3d/uno3d/'&&e.data?.px==='uno-exit'))&&typeof ctrClosePlatform==='function')ctrClosePlatform();
  });
  // 地图自身也有邀请按钮；打开牌局抽屉时隐藏地图上的按钮，避免盖在游戏上。
  const portalInviteStyle=document.createElement('style');
  portalInviteStyle.textContent='body:has(#ctrP:not([hidden]) #ctrF[src^="/ddz3d/"]) > #campusInviteToggle,body:has(#ctrP:not([hidden]) #ctrF[src^="/guandan/"]) > #campusInviteToggle{display:none!important}';
  document.head.appendChild(portalInviteStyle);
  const chatInviteStyle=document.createElement('style');
  chatInviteStyle.textContent='body:has(#mpChat:not([hidden])) > #campusInviteToggle{display:none!important}';
  document.head.appendChild(chatInviteStyle);
  // 执行传送门跳转：按类型送到门口、打开小游戏或跳转页面
  function portalGo(s){
    if(s.game==='fbwg'){
      closeTopPanels();
      const F=window.MPFbwg;
      if(F&&F.door&&typeof player!=='undefined'&&typeof blocked==='function'){
        for(const dy of [26,40,56,10,-10]){
          const x=F.door.x,y=F.door.y+dy;
          if(!blocked(x,y)&&(typeof canWalk!=='function'||canWalk(x,y))){player.x=x;player.y=y;player.dir='up';break;}
        }
      }
      if(F&&F.openPanel)F.openPanel();
      if(!F?.open)status(s.tip);
      return;
    }
    if(s.game==='track'){
      closeTopPanels();
      var nm='';try{nm=localStorage.getItem('mpNickname')||''}catch(e){}
      window.location.href='/track/?v=exit4'+(nm?'&name='+encodeURIComponent(nm):'');
      return;
    }
    if(s.mobileGame==='guandan3d'||s.mobileGame==='uno3d'){
      if(!window.CampusMobile?.openGame){status('游戏暂时无法打开，请刷新后重试');return}
      closeTopPanels();
      window.CampusMobile.openGame(s.mobileGame);
      return;
    }
    if(s.mobileGame&&window.innerWidth<=700&&window.innerHeight>window.innerWidth
       &&window.CampusMobile?.openGame){
      closeTopPanels();window.CampusMobile.openGame(s.mobileGame);return;
    }
    if(typeof CAMPUS==='undefined'||typeof zoneRect!=='function'
       ||typeof player==='undefined'||typeof blocked!=='function'){
      status('地图还没准备好，等画面出来再点',false,10000);return;
    }
    let spot=null;
    if(Number.isFinite(s.x)&&Number.isFinite(s.y)){
      /* 固定落点（如牌桌）：只沿南北微调，别把人塞进旁边的影壁/树里 */
      for(const dy of [0,10,-10,20,-20,30,-30]){
        const x=s.x,y=s.y+dy;
        if(!blocked(x,y)&&(typeof canWalk!=='function'||canWalk(x,y))){spot={x,y};break;}
      }
      if(!spot){status('没能站到「'+s.name+'」前，换个地方再试',false,10000);return;}
    }else{
      const entry=CAMPUS.find(e=>e[0]===s.bld);
      if(!entry){status('地图上找不到「'+s.bld+'」',false,10000);return;}
      const r=zoneRect(entry),cx=r.x+r.w/2;
      for(const dy of [24,40,56,74,96]){
        for(const dx of [0,26,-26,52,-52,84,-84]){
          const x=cx+dx,y=r.y+r.h+dy;
          if(!blocked(x,y)&&(typeof canWalk!=='function'||canWalk(x,y))){spot={x,y};break;}
        }
        if(spot)break;
      }
      if(!spot){status('没能站到「'+s.bld+'」门口，换个地方再试',false,10000);return;}
    }
    if(typeof CENTER!=='undefined'){
      if(CENTER.active&&typeof roomLeave==='function')roomLeave();
      else if(CENTER.plat&&typeof ctrClosePlatform==='function')ctrClosePlatform();
    }
    player.x=spot.x;player.y=spot.y;player.dir='up';
    if(Number.isFinite(s.portraitZoom)&&window.innerWidth<=700&&window.innerHeight>window.innerWidth
       &&typeof ZOOM_STEPS!=='undefined'&&typeof setZoom==='function'){
      const zoomIndex=ZOOM_STEPS.indexOf(s.portraitZoom);
      if(zoomIndex>=0)setZoom(zoomIndex);
    }
    if(typeof keys==='object'&&keys)for(const k in keys)keys[k]=0;
    if(window.MP&&MP.changeScene)MP.changeScene('out',spot.x,spot.y);
    closeTopPanels();
    status(s.tip,false,10000);
  }

  /* ===== 乐跑跑道判定（RUN） ===== */
  /* 跑道的几何：整个操场是 CAMPUS 里那格（1.0840,0.3889,1.0340,1.9090），
     世界像素按 450/1.1521=390.59 换算 ⇒ 包围盒 403.9×745.6。
     跑道是个圆角矩形，外沿半轴 196/367、跑道宽 86（取中线 ⇒ 153/324）、
     圆角 74；中线一圈约 1781 像素，按 200 像素/秒跑一圈约 9 秒、五圈约 45 秒。
     在跑道上顺时针排 12 个门，必须**按顺序**过：0→1→…→11→0 才算一圈。
     不按顺序假过、倒着跑、从中间抄近路，一律不算。 */
  // 预先计算操场跑道中线路径与 12 个检测门（坐标由地图比例常量换算）
  const RUN=(()=>{
    const U=450/1.1521;                                  // 世界像素 / 英寸，与地图同一个常数
    const zx=1.0840*U,zy=0.3889*U,zw=1.0340*U,zh=1.9090*U;
    const cx=zx+zw/2,cy=zy+zh/2;
    const rx=zw/2-6-43,ry=zh/2-6-43,r=74;                 // 中线半轴 153/324，圆角 74
    const lh=rx-r,lv=ry-r,arc=Math.PI*r/2;
    const perimeter=4*lh+4*lv+4*arc;                      // 约 1781
    // 按弧长 s 求跑道中线上的坐标（四段直线 + 四段圆角）
    function point(s){
      s=((s%perimeter)+perimeter)%perimeter;
      if(s<2*lh)return{x:cx-lh+s,y:cy-ry};s-=2*lh;
      if(s<arc){const a=-Math.PI/2+s/r;return{x:cx+lh+r*Math.cos(a),y:cy-lv+r*Math.sin(a)}}s-=arc;
      if(s<2*lv)return{x:cx+rx,y:cy-lv+s};s-=2*lv;
      if(s<arc){const a=s/r;return{x:cx+lh+r*Math.cos(a),y:cy+lv+r*Math.sin(a)}}s-=arc;
      if(s<2*lh)return{x:cx+lh-s,y:cy+ry};s-=2*lh;
      if(s<arc){const a=Math.PI/2+s/r;return{x:cx-lh+r*Math.cos(a),y:cy+lv+r*Math.sin(a)}}s-=arc;
      if(s<2*lv)return{x:cx-rx,y:cy+lv-s};s-=2*lv;
      const a=Math.PI+s/r;return{x:cx-lh+r*Math.cos(a),y:cy-lv+r*Math.sin(a)};
    }
    const gates=[];for(let k=0;k<12;k++)gates.push(point(k*perimeter/12));
    /* 门半径 56：跑道宽 86（中线两侧各 43），贴内圈切弯时离中线会到 47 上下，
       45 会漏掉那几个门。相邻门相距 148，56 也压不到一起去。 */
    return {gates,gateR:56,x0:zx-80,x1:zx+zw+80,y0:zy-80,y1:zy+zh+80,cx,cy,rx,ry,r,perimeter};
  })();
  const run={inside:false,prog:-1,dir:0,start:-1,seen:0,lastInside:0};
  // 重置当前这一圈的乐跑判定状态
  function runReset(){run.prog=-1;run.dir=0;run.start=-1;run.seen=0}
  // 每帧判定玩家是否在跑道内、是否按顺序经过检测门，满一圈后上报
  function runTick(now){
    if(!MP.connected||scene!=='out'){run.inside=false;runReset();runHudUpdate();return}
    const px=player.x,py=player.y;
    if(px<RUN.x0||px>RUN.x1||py<RUN.y0||py>RUN.y1){
      /* 离开操场 30 秒才算断：出界一点点又回来不该把这一圈作废 */
      if(run.inside&&now-run.lastInside>30000)runReset();
      run.inside=false;runHudUpdate();return;
    }
    run.inside=true;run.lastInside=now;
    // 判断玩家是否站在第 i 个检测门范围内
    const near=i=>{const g=RUN.gates[i];return Math.hypot(px-g.x,py-g.y)<=RUN.gateR};
    if(run.prog<0){
      for(let i=0;i<12;i++)if(near(i)){run.prog=i;run.start=i;run.dir=0;run.seen=0;break}
    }else{
      /* dir=0 表示刚上道、方向还没定：两个方向都认，第一次往哪拐就定哪边。
         玩家多半是随手跑的，不该因为"跑反了"就白跑五圈。 */
      const options=run.dir===0?[(run.prog+1)%12,(run.prog+11)%12]:[(run.prog+run.dir+12)%12];
      for(const n of options){
        if(!near(n))continue;
        if(run.dir===0)run.dir=n===(run.prog+1)%12?1:-1;
        run.prog=n;
        if(n===run.start){
          if(run.seen>=11)completeLap();     // 回到起点且中间 11 个门都过过 ⇒ 一整圈
          run.seen=0;                        // 没跑全就重头数，别把半圈攒成整圈
        }else if(run.seen<11)run.seen++;
        break;
      }
    }
    runHudUpdate();
  }
  // 跑满一圈后向服务端上报 task.lap（跨天先刷新，已领过则跳过）
  function completeLap(){
    if(taskStale()){loadTask()}   // 跨了零点：昨天的"已领过"不作数，重新拉账，圈照报（服务端按当天记账）
    else if(taskState&&taskState.runFood)return;  // 今天的乐跑已经领过了，不用再上报
    socketSend({type:'task.lap'});
  }
  // 刷新乐跑 HUD 文字（第几圈、已过几个门），内容没变就不重写
  function runHudUpdate(){
    const el=$('mpRunHud');if(!el)return;
    const show=run.inside&&MP.connected&&scene==='out';
    const laps=taskState?taskState.laps:0,goal=taskState?taskState.goal:5;
    const done=!!(taskState&&taskState.runFood);
    const key=show?(done?'done'+laps:laps+':'+run.seen):'';
    if(key===runHudKey){el.hidden=!show;return}
    runHudKey=key;el.hidden=!show;
    if(show)$('mpRunText').textContent=done?('乐跑已完成 · 今天跑了 '+laps+' 圈'):('第 '+Math.min(laps+1,goal)+' / '+goal+' 圈 · 这一圈已过 '+run.seen+' / 12 个门');
  }

  /* ===== 当前在线 ===== */
  /* --- 👥 当前在线 ---------------------------------------------------------
     只发头像和昵称，接口也只返回这两个字段（/api/mp/online）。
     列表里的头像是 `mp-avatar-static`、不带 data-user ⇒ 点了不会有任何反应，
     点不开主页也点不开形象 —— 这是用户明确要的"只看得到，点不开"。 */
  // 拉取在线人数与头像昵称列表
  async function loadOnline(){
    if(!MP.connected||!token)return;
    try{const d=await api('/online');onlineUsers=d.users||[];$('mpOnlineNum').textContent=String(d.count||0);if(!$('mpOnline').hidden)renderOnline()}catch{}
  }
  // 渲染在线名单（只显示头像和昵称，不可点击）
  function renderOnline(){
    const list=$('mpOnlineList');if(!list)return;list.replaceChildren();
    if(!onlineUsers.length){const e=document.createElement('div');e.className='mp-empty';e.textContent='现在没有人在线。';list.append(e);return}
    for(const u of onlineUsers){
      const cell=document.createElement('div');cell.className='mp-online-cell';
      cell.append(avatarEl(u.look,u.id,true,false));
      const name=document.createElement('span');name.className='mp-online-name';name.textContent=u.nickname;
      cell.append(name);list.append(cell);
    }
  }
  // 打开「当前在线」面板并刷新名单
  function openOnline(){
    if(!MP.connected){status('联机暂不可用',true);return}
    closeTopPanels('mpOnline');$('mpOnline').hidden=false;
    $('mpOnlineList').innerHTML='<div class="mp-empty">正在读取在线名单…</div>';
    loadOnline();
  }
  /* ⚠️ 只收面板、不停轮询：onlineTimer 是"进场就开、断线才停"的那一根，
     关掉面板就把它清了，右上角那个在线数会停在关面板的那一刻。 */
  // 关闭「当前在线」面板（不停轮询）
  function closeOnline(){$('mpOnline').hidden=true}
  /* ===== 全校动态 ===== */
  /* --- 📊 全校动态 ----------------------------------------------------------
     四块一次拿全：算法哥刷题榜（大厅代为向 Java 要）、阿姨常被问的、学霸姐常被问
     到的知识点、老丁最近最多的失物。都是公开聚合数字，不带任何人的私聊内容。 */
  // 把动态里的时间戳补齐时区后转成相对时间文字
  function pulseTime(s){const t=String(s||'');if(!t)return '';return timeText(/[zZ]|[+-]\d\d:?\d\d$/.test(t)?t:t+'+08:00')}
  // 往动态区块里追加一个灰色小标题
  function pulseSub(parent,text){const h=document.createElement('div');h.className='mp-pulse-sub';h.textContent=text;parent.append(h)}
  // 渲染一组排行榜行（名次、文字、数值），没有数据时显示空提示
  function pulseRows(parent,rows,valueOf,empty){
    if(!rows.length){if(empty){const p=document.createElement('p');p.className='mp-muted';p.textContent=empty;parent.append(p)}return}
    rows.forEach((r,i)=>{const p=document.createElement('p');p.className='mp-pulse-row';
      const k=document.createElement('span');k.className='mp-pulse-rank';k.textContent=(i+1)+'.';
      const t=document.createElement('span');t.className='mp-pulse-text';t.textContent=r.text;
      const n=document.createElement('b');n.className='mp-pulse-n';n.textContent=valueOf(r);
      p.append(k,t,n);parent.append(p)});
  }
  // 渲染全校动态四个区块：算法哥刷题榜、食堂阿姨、学霸姐与老丁失物
  function renderPulse(d){
    const body=$('mpPulseBody');body.dataset.loaded='1';body.replaceChildren();
    const a=document.createElement('section');a.className='mp-pulse-sec';
    pulseSub(a,'💻 算法哥 · 最近 7 天');
    pulseRows(a,((d.agent||{}).leaders||[]).map(r=>({text:r.name||'玩家',solved:r.solved||0})),r=>r.solved+' 题',
      (d.agent&&d.agent.offline)?'算法哥这会儿没接上，稍后再看':'最近还没有人通过题目');
    const recent=((d.agent||{}).recent||[]).slice(0,5);
    if(recent.length){pulseSub(a,'刚刚通过');
      for(const r of recent){const p=document.createElement('p');p.className='mp-pulse-feed';
        const who=document.createElement('span');who.textContent=r.name||'玩家';
        const what=document.createElement('span');what.className='mp-muted';what.textContent=' 通过了 '+(r.problem||'一道题');
        const tm=document.createElement('span');tm.className='mp-pulse-time';tm.textContent=pulseTime(r.at);
        p.append(who,what,tm);a.append(p)}}
    body.append(a);

    const c=document.createElement('section');c.className='mp-pulse-sec';
    pulseSub(c,'🍚 食堂阿姨 · 最近被问');
    pulseRows(c,((d.cmr||{}).questions||[]).map(r=>({text:r.text,count:r.count})),r=>r.count+' 次','最近还没有人问阿姨');
    const dishes=(d.cmr||{}).dishes||[];
    if(dishes.length){pulseSub(c,'被点到的菜');pulseRows(c,dishes,r=>r.count+' 次')}
    body.append(c);

    const x=document.createElement('section');x.className='mp-pulse-sec';
    pulseSub(x,'🎓 学霸姐 · 常被问到的知识点');
    pulseRows(x,((d.xbg||{}).points||[]).map(r=>({text:r.text,count:r.count})),r=>r.count+' 次','最近还没有人问学霸姐');
    body.append(x);

    const l=document.createElement('section');l.className='mp-pulse-sec';
    pulseSub(l,'🛡️ 老丁 · 最近最多的失物');
    pulseRows(l,((d.ld||{}).items||[]).map(r=>({text:r.text,count:r.count,lost:r.lost,claim:r.claim})),
      r=>'挂失 '+r.lost+' · 认领 '+r.claim,'最近还没有新的挂失或认领');
    body.append(l);
  }
  // 打开全校动态面板并启动 20 秒自动刷新
  function openPulse(){if(!MP.connected){status('联机暂不可用',true);return}closeTopPanels('mpPulse');$('mpPulse').hidden=false;loadPulse();clearInterval(pulseTimer);pulseTimer=setInterval(loadPulse,20000)}
  // 关闭全校动态面板并停止自动刷新
  function closePulse(){$('mpPulse').hidden=true;clearInterval(pulseTimer);pulseTimer=0}
  // 拉取全校动态数据并渲染（只在面板开着时渲染）
  async function loadPulse(){if(!token)return;const body=$('mpPulseBody');if(!body.dataset.loaded)body.textContent='正在读取…';
    try{const d=await api('/pulse');if(!$('mpPulse').hidden)renderPulse(d)}catch(e){if(!body.dataset.loaded)body.textContent='动态读取失败：'+e.message}}
  /* ===== 私聊 ===== */
  // 取某玩家的资料缓存，没有就用占位昵称和默认形象
  function chatProfile(id){return profiles.get(id)||{id,nickname:'玩家 '+id,look:L.fallback,online:false}}
  // 刷新私聊标题：对方头像、昵称、在线/拉黑状态与拉黑按钮文字
  function renderChatTitle(){if(!chatWith)return;const p=chatProfile(chatWith);iconTo($('mpChatAvatar'),p.look,chatWith,p.online);$('mpChatTitle').replaceChildren();const b=document.createElement('b');b.textContent=p.nickname;const small=document.createElement('div');small.className='mp-muted';small.textContent=blocks.has(Number(chatWith))?'已拉黑 · 双方都发不了新消息':(p.online?(peers.has(chatWith)?'同场景在线':'在线 · 已离开当前场景'):'离线 · 上线后可收到消息');$('mpChatTitle').append(b,small);$('mpChatBlock').textContent=blocks.has(Number(chatWith))?'解除拉黑':'拉黑'}
  /* ---------- 私聊记录本地留底 ----------
     服务端才是唯一真相（记录全在库里，重登就重新拉一份），本地这份只干两件事：
     断线的那几秒先显示上次看到的，以及开窗口时不闪一下「还没有消息」。
     按「当前账号 : 对方 id」分开存，换号不会串。 */
  // 读取当前账号存在本地的私聊留底（按对方 id 分组）
  function chatStorage(){try{return JSON.parse(localStorage.getItem('mpChat:'+me?.id)||'{}')||{}}catch{return{}}}
  // 把某个会话最近的消息写到本地（最多 80 条）
  function chatSave(peer){try{const all=chatStorage();all[peer]=(chatCache.get(peer)||[]).slice(-80);localStorage.setItem('mpChat:'+me?.id,JSON.stringify(all))}catch{}}
  // 启动时把本地留底的私聊记录读回内存缓存
  function chatRestore(){try{const all=chatStorage();for(const key in all){const items=Array.isArray(all[key])?all[key]:[];if(items.length)chatCache.set(Number(key),items)}}catch{}}
  // 渲染私聊消息列表：日期分隔、气泡、时间与失败标记，并保持滚动位置
  function renderChat(){if(!chatWith)return;renderChatTitle();const log=$('mpChatLog'),stick=log.scrollHeight-log.scrollTop-log.clientHeight<48,previousScroll=log.scrollTop;log.replaceChildren();const data=chatCache.get(chatWith)||[];
    if(chatMore.get(chatWith)){const more=document.createElement('button');more.type='button';more.className='mp-secondary mp-chat-more';more.textContent='加载更早的消息';more.onclick=()=>{more.disabled=true;more.textContent='正在加载…';socketSend({type:'chat.history',withUser:chatWith,beforeId:chatOldest.get(chatWith)||undefined,limit:30})};log.append(more)}
    if(!data.length){const empty=document.createElement('div');empty.className='mp-empty';empty.textContent=MP.connected?'还没有消息，向对方打个招呼吧。':'暂时没有本机记录；恢复联机后会自动从服务器补全。';log.append(empty);return}
    let lastDay='',lastTime=0;for(const m of data){const at=new Date(m.at).getTime(),day=chatDay(m.at);if(day!==lastDay||at-lastTime>5*60*1000){const sep=document.createElement('div');sep.className='mp-chat-separator';sep.textContent=day+' '+chatTime(m.at);log.append(sep)}lastDay=day;lastTime=at;const mine=Number(m.from)===Number(me.id),p=mine?me:chatProfile(chatWith),wrap=document.createElement('div'),side=document.createElement('div'),bubble=document.createElement('div'),small=document.createElement('small');wrap.className='mp-message'+(mine?' mine':'')+(m.failed?' failed':'');bubble.className='mp-bubble';bubble.textContent=m.content;small.textContent=m.failed?'未送达 · '+chatTime(m.at):chatTime(m.at);side.className='mp-message-content';side.append(bubble,small);if(m.failed){const bang=document.createElement('span');bang.className='mp-fail-bang';bang.textContent='! '+m.failed;bang.title=m.failed;side.append(bang)}wrap.append(avatarEl(p.look,p.id,p.online,true,'查看个人主页'),side);log.append(wrap)}if(stick)log.scrollTop=log.scrollHeight;else log.scrollTop=previousScroll;
  }
  /* 断线时也允许打开：先用本地留底把窗口画出来，连上之后 welcome 那一段会再拉一次服务端记录。 */
  // 打开与某位玩家的私聊：加载资料和历史消息，聚焦输入框
  function openChat(id){if(!me||Number(id)===Number(me.id))return;chatWith=Number(id);$('mpChatList').hidden=true;chatUnread.delete(Number(id));updateChatBadge();$('mpBoard').hidden=true;$('mpNearby').hidden=true;$('mpChat').hidden=false;$('mpChatError').textContent='';const cp=profiles.get(chatWith);if(!cp||!cp.look){ensureProfile(chatWith).then(()=>{if(chatWith===Number(id))renderChat()}).catch(()=>{})}renderChat();if(MP.connected)socketSend({type:'chat.history',withUser:chatWith,limit:30});$('mpChatInput').focus();for(const k in keys)keys[k]=0;for(const k in CKEYS)CKEYS[k]=0}
  // 确保某玩家资料已缓存：没有就拉取，失败时重试一次
  async function ensureProfile(id){
    const requestToken=token;
    for(let attempt=0;;attempt++){
      try{
        const profile=await api('/profile/'+id,{timeout:8000});
        if(requestToken!==token)throw Error('登录状态已变更');
        profiles.set(id,profile);
        return profile;
      }catch(error){
        if(attempt||requestToken!==token||navigator.onLine===false)throw error;
        await new Promise(resolve=>setTimeout(resolve,600));
        if(requestToken!==token)throw error;
      }
    }
  }
  /* 学院不手填：名单由服务端下发（本校真实院系），下拉里选一个；
     账号里原来手写过的旧值保留成一项，但提示重新选择，保存时服务端只认名单内的值。 */
  let collegeList=null;
  /* ===== 个人中心与个人主页 ===== */
  // 拉取并缓存学校院系名单（只取一次）
  async function colleges(){if(collegeList)return collegeList;try{collegeList=(await api('/colleges')).colleges||[]}catch{collegeList=[]}return collegeList}
  // 用院系名单填充学院下拉框，旧值保留并提示重新选择
  function fillColleges(sel,current){colleges().then(list=>{sel.replaceChildren();const blank=document.createElement('option');blank.value='';blank.textContent='（未选择）';sel.append(blank);for(const name of list){const o=document.createElement('option');o.value=name;o.textContent=name;sel.append(o)}if(current&&!list.includes(current)){const old=document.createElement('option');old.value=current;old.textContent=current+'（原来填的，请重新选择）';sel.append(old)}sel.value=current})}
  // 关闭个人主页面板并卸载其中的 3D 查看器
  function closeProfile(){unmountAvatarViewers($('mpProfileBody'));profileUser=null;$('mpProfileShade').hidden=true}
  /* 个人主页的「📢 近期动态」：自己和别人都能看。
     内容 = 跟 NPC 的提问（只算真正进了模型的）、喂猫、乐跑、留言板发言，按时间倒序。
     数据只走 GET /activity/<id>，服务端已把被拦下的提问排除在外。 */
  // 构建「近期动态」折叠块（展开时才拉取并渲染该玩家的公开动态）
  function activityBlock(id){
    const box=document.createElement('details');box.className='mp-activity';
    box.innerHTML='<summary>📢 近期动态</summary><div class="mp-activity-body mp-muted">展开后加载…</div>';
    box.addEventListener('toggle',async()=>{if(!box.open)return;const body=box.querySelector('.mp-activity-body');if(body.dataset.loaded)return;body.textContent='正在加载…';
      try{const data=await api('/activity/'+id);body.dataset.loaded='1';body.replaceChildren();
        if(!data.items.length){const p=document.createElement('p');p.className='mp-muted';p.textContent='最近还没有动态';body.append(p);return}
        for(const it of data.items){const row=document.createElement('p'),when=document.createElement('span'),icon=document.createElement('span'),label=document.createElement('span');
          when.className='mp-his-time';when.textContent=timeText(it.at);
          icon.className='mp-act-icon';icon.textContent=it.icon;
          label.className='mp-act-label';label.textContent=it.label;
          row.append(when,icon,label,document.createTextNode(it.text));body.append(row)}
      }catch(e){body.textContent='动态加载失败：'+e.message}});
    return box;
  }
  // 打开个人中心/个人主页：自己显示资料表单和聊天记录，别人只显示公开信息和动态
  function showProfile(id,historyPeer=0){id=Number(id);$('mpMenu').hidden=true;$('mpNearby').hidden=true;profileUser=id;const mine=id===me.id;$('mpProfile').classList.toggle('mp-other-profile',!mine);$('mpProfileShade').hidden=false;$('mpProfileTitle').textContent=mine?'个人中心':'个人主页';const body=$('mpProfileBody');unmountAvatarViewers(body);body.replaceChildren();
    ensureProfile(id).then(p=>{if($('mpProfileShade').hidden||profileUser!==id||!me)return;body.replaceChildren();const top=document.createElement('div');top.className='mp-profile-top';top.append(avatarEl(p.look,id,p.online,false));const details=document.createElement('div');const name=document.createElement('strong');name.textContent=p.nickname;const line=document.createElement('div');line.className='mp-muted';line.textContent=mine?'昵称不可修改 · ID '+id:(p.online?'● 在线 · ID '+id:'○ 离线 · ID '+id+' · '+(p.lastSeen?timeText(p.lastSeen):'暂无记录'));details.append(name,line);top.append(details);body.append(top);
      /* [QODER-FIX #16] 别人的主页按公开/隐藏设置显示：后端已把隐藏项清空，
         这里再按 visibility 兜一层（防止接口变化时把隐藏资料又渲染出来）。 */
      if(!mine){body.append(avatarViewer(p.look));const vis=p.visibility||{},info=document.createElement('dl');info.className='mp-public-info';for(const [key,label] of [['bio','签名'],['college','学院'],['grade','年级'],['tags','兴趣标签']]){if(vis[key]===false)continue;const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;const value=key==='tags'?(p.tags||[]):p[key];if(key==='tags'&&value.length){for(const tag of value){const chip=document.createElement('span');chip.className='mp-tag';chip.textContent=tag;dd.append(chip)}}else dd.textContent=key==='tags'?'未填写':(value||'未填写');row.append(dt,dd);info.append(row)}body.append(info);body.append(activityBlock(id));const button=document.createElement('button');button.className='mp-primary';button.textContent=desktop?'发起私聊':'💬 发起私聊';button.onclick=()=>{closeProfile();openChat(id)};body.append(button);return}
      const startChat=document.createElement('section');startChat.className='mp-history';
      const chatHeading=document.createElement('h3');chatHeading.textContent='发起新对话';startChat.append(chatHeading);
      const chatForm=document.createElement('form');const chatId=document.createElement('input');chatId.className='mp-field';chatId.type='number';chatId.min='1';chatId.placeholder='输入对方玩家 ID';chatId.setAttribute('aria-label','对方玩家 ID');
      const chatButton=document.createElement('button');chatButton.type='submit';chatButton.className='mp-primary';chatButton.textContent='打开聊天';chatForm.append(chatId,chatButton);startChat.append(chatForm);
      const chatStatus=document.createElement('p');chatStatus.className='mp-muted';chatStatus.setAttribute('role','status');startChat.append(chatStatus);body.append(startChat);
      chatForm.onsubmit=async event=>{event.preventDefault();const peer=Number(chatId.value),accountId=Number(me?.id),accountToken=token;if(!Number.isSafeInteger(peer)||peer<1){chatStatus.textContent='请输入有效的玩家 ID。';return}if(peer===accountId){chatStatus.textContent='请输入其他玩家的 ID。';return}chatButton.disabled=true;chatStatus.textContent='正在查找玩家…';try{const target=await api('/profile/'+peer,{timeout:8000});if(!me||Number(me.id)!==accountId||token!==accountToken||profileUser!==id||$('mpProfileShade').hidden)return;profiles.set(peer,target);closeProfile();openChat(peer)}catch(e){if(me&&Number(me.id)===accountId&&token===accountToken&&!$('mpProfileShade').hidden&&profileUser===id)chatStatus.textContent=e.message||'查找失败，请重试。'}finally{chatButton.disabled=false}};
      const friends=document.createElement('section');friends.className='mp-history';
      const heading=document.createElement('h3');heading.textContent='好友';friends.append(heading);
      const row=document.createElement('div');const input=document.createElement('input');input.className='mp-field';input.type='number';input.min='1';input.placeholder='输入玩家 ID';input.setAttribute('aria-label','好友玩家 ID');
      const add=document.createElement('button');add.type='button';add.className='mp-secondary';add.textContent='添加好友';row.append(input,add);friends.append(row);
      const feedback=document.createElement('p');feedback.className='mp-muted';feedback.setAttribute('role','status');friends.append(feedback);
      const list=document.createElement('div');friends.append(list);body.append(friends);
      // 发送好友申请/同意/拒绝/删除等操作并刷新好友列表
      async function friendsAction(userId,action){try{await api('/friends/action',{method:'POST',body:JSON.stringify({userId,action}),timeout:12000});feedback.textContent=action==='request'?'好友申请已发送。':'操作成功。';await loadFriends()}catch(e){feedback.textContent=e.message||'操作失败，请重试。'}}
      // 加载好友与好友申请列表并渲染每一行操作按钮
      async function loadFriends(){try{const data=await api('/friends',{timeout:12000});if(profileUser!==id||$('mpProfileShade').hidden)return;list.replaceChildren();if(!data.items.length){list.textContent='暂无好友或好友申请';return}for(const item of data.items){const line=document.createElement('div');line.className='mp-profile-actions';const label=document.createElement('span');label.textContent=item.nickname+' · ID '+item.id+(item.status==='received'?' · 申请添加你':item.status==='sent'?' · 等待对方同意':'');line.append(label);const btn=document.createElement('button');btn.type='button';btn.className='mp-secondary';btn.textContent=item.status==='friend'?'发起私聊':item.status==='received'?'同意':'撤回';btn.onclick=()=>{if(item.status==='friend'){closeProfile();openChat(item.id)}else friendsAction(item.id,item.status==='received'?'accept':'remove')};line.append(btn);if(item.status!=='sent'){const remove=document.createElement('button');remove.type='button';remove.className='mp-secondary';remove.textContent=item.status==='friend'?'删除':'拒绝';remove.onclick=()=>friendsAction(item.id,'remove');line.append(remove)}list.append(line)}}catch(e){list.textContent='好友列表加载失败，请重新打开个人中心。'}}
      add.onclick=()=>{const uid=Number(input.value);if(!Number.isSafeInteger(uid)||uid<1){feedback.textContent='请输入有效的玩家 ID。';return}friendsAction(uid,'request')};loadFriends();
      const form=document.createElement('form');form.id='mpProfileForm';form.innerHTML=`<div class="mp-form-grid"><label class="wide">签名<input name="bio" class="mp-field" maxlength="40"></label><label>学院（从学校院系名单里选）<select name="college" class="mp-field" title="只能从下拉名单里选，不接受手填"></select></label><label>年级<select name="grade" class="mp-field"><option value="">未填写</option><option>大一</option><option>大二</option><option>大三</option><option>大四</option><option>硕士</option><option>博士</option></select></label><label class="wide">兴趣标签（输入后按逗号，最多 5 个）<span id="mpTagChips" class="mp-tag-list"></span><input name="tags" class="mp-field" maxlength="6" placeholder="输入标签后按逗号（,）生成"></label></div><fieldset class="mp-privacy"><legend>别人能看到的资料</legend><label><input type="checkbox" name="showBio"> 签名</label><label><input type="checkbox" name="showCollege"> 学院</label><label><input type="checkbox" name="showGrade"> 年级</label><label><input type="checkbox" name="showTags"> 兴趣标签</label></fieldset><p class="mp-muted mp-privacy-hint">勾选 = 公开；取消勾选后，其他玩家在你的主页看不到这一项。</p><p class="mp-muted mp-privacy-hint">形象（脸型、发型、穿搭）在左上角「🧍 玩家精灵」里设置。</p><div class="mp-profile-actions"><button class="mp-primary">保存资料</button><button type="button" id="mpLogout" class="mp-secondary">退出登录</button></div><div class="mp-error" id="mpProfileError" role="alert"></div>`;
      body.append(form);form.elements.bio.value=p.bio||'';fillColleges(form.elements.college,p.college||'');form.elements.grade.value=p.grade||'';for(const field of ['Bio','College','Grade','Tags'])form.elements['show'+field].checked=p.visibility?.[field.toLowerCase()]!==false;
      const tags=[...(p.tags||[])],chips=$('mpTagChips');
      // 渲染已添加的兴趣标签胶囊（可点 × 或键盘删除）
      function renderTags(){chips.replaceChildren();for(const value of tags){
        /* ⚠️ 胶囊必须是 `<span role=button>`，不能用 `<button>`：这排胶囊在
           `<label class="wide">兴趣标签…</label>` 里面，而 HTML 的 labelable 元素**包含 button**，
           树里第一个 labelable 才是这个 label 的控件 ⇒ 用 button 时"兴趣标签"那几个字变成了
           删除键的代理，点标题文字就等于点掉第一个标签（实测点空白处标签自己没了）。
           换成 span 后 label 的控件回到输入框，键盘删除靠下面这条 keydown 补。 */
        const tag=document.createElement('span');tag.className='mp-tag';tag.setAttribute('role','button');tag.tabIndex=0;tag.textContent=value+' ×';tag.title='删除标签';
        // 删除一个标签并重绘胶囊
        const del=()=>{tags.splice(tags.indexOf(value),1);renderTags()};
        tag.onclick=del;tag.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();del()}};
        chips.append(tag)}}
      // 把标签输入框里的文字校验后加入标签列表
      function commitTag(){const value=form.elements.tags.value.trim();form.elements.tags.value='';if(!value)return true;if(value.length>6||tags.length>=5){$('mpProfileError').textContent='最多 5 个标签，每个最多 6 字';return false}if(!tags.includes(value))tags.push(value);renderTags();$('mpProfileError').textContent='';return true}
      renderTags();form.elements.tags.addEventListener('keydown',e=>{if(e.key==='Enter'||e.code==='NumpadEnter'){e.preventDefault();e.stopPropagation();$('mpProfileError').textContent='输入标签后按逗号（,）生成';return}if([',','，'].includes(e.key)){e.preventDefault();e.stopPropagation();commitTag()}});form.elements.tags.addEventListener('input',()=>{const val=form.elements.tags.value;if(/[，,]/.test(val)){form.elements.tags.value=val.split(/[，,]/)[0];commitTag()}});
      /* 聊天记录模块：留言板 / 私聊两个页签；私聊按对话对象逐个展开、每组一次多给 30 条，
         收和发都算（服务端 conversations 里带 mine 标记）。
         数据只走 GET /api/mp/history/me，那个接口只按当前 token 查库 ⇒ 别人的主页看不到这块。 */
      const history=document.createElement('details');history.className='mp-history';
      history.innerHTML='<summary>💬 我的聊天记录 · 仅自己可见</summary><div class="mp-history-body mp-muted">展开后加载记录…</div>';
      body.append(history);body.append(activityBlock(id));
      history.addEventListener('toggle',async()=>{if(!history.open)return;const box=history.querySelector('.mp-history-body');if(box.dataset.loaded)return;box.textContent='正在加载…';
        // 把消息按对话对象（对方的 id）分组的兜底工具
        const groupByPeer=list=>{const map=new Map();for(const m of list){if(!map.has(m.to))map.set(m.to,{peer:m.to,nickname:m.nickname,items:[]});map.get(m.to).items.push(m)}return[...map.values()]};
        try{const data=await api('/history/me');box.dataset.loaded='1';box.replaceChildren();
          const tabs=document.createElement('div');tabs.className='mp-history-tabs';
          const board=document.createElement('section'),chats=document.createElement('section');chats.hidden=true;
          // 生成一个记录页签（留言板 / 私聊）并绑定切换事件
          const mkTab=(label,pane)=>{const b=document.createElement('button');b.type='button';b.className='mp-secondary mp-history-tab'+(pane===board?' on':'');b.textContent=label;b.onclick=()=>{board.hidden=pane!==board;chats.hidden=pane!==chats;for(const t of tabs.children)t.classList.toggle('on',t===b)};tabs.append(b)};
          const bh=document.createElement('h4');bh.textContent='我发过的留言 · '+data.announcements.length+' 条';board.append(bh);
          if(!data.announcements.length){const empty=document.createElement('p');empty.className='mp-muted';empty.textContent='还没有发过留言';board.append(empty)}
          for(const a of data.announcements){const row=document.createElement('p'),when=document.createElement('span');when.className='mp-his-time';when.textContent=timeText(a.at);row.append(when,document.createTextNode(a.content));board.append(row)}
          const conversations=data.conversations&&data.conversations.length?data.conversations:groupByPeer(data.private||[]);
          const ch=document.createElement('h4');ch.textContent='我的私聊 · 按对话对象（'+conversations.length+' 位）';chats.append(ch);
          if(!conversations.length){const empty=document.createElement('p');empty.className='mp-muted';empty.textContent='还没有私聊记录';chats.append(empty)}
          for(const c of conversations){const group=document.createElement('details'),sum=document.createElement('summary');group.dataset.peer=String(c.peer);
            sum.textContent=(c.nickname||'玩家 '+c.peer)+' · ID '+c.peer+' · '+c.items.length+' 条';group.append(sum);
            const jump=document.createElement('button');jump.type='button';jump.className='mp-secondary mp-his-jump';jump.textContent='打开与 TA 的聊天 →';jump.onclick=()=>{closeProfile();openChat(c.peer)};group.append(jump);
            const list=document.createElement('div');list.className='mp-his-list';let shown=0;
            // 往私聊记录里再追加 30 条，加载完时给出结束提示
            const more=()=>{const batch=c.items.slice(shown,shown+30);for(const m of batch){const row=document.createElement('p'),who=document.createElement('span');who.className='mp-his-who';who.textContent=(m.mine===false?c.nickname:'我说')+' · '+timeText(m.at);row.append(who,document.createTextNode(m.content));list.append(row)}shown+=batch.length;
              if(shown<c.items.length){const btn=document.createElement('button');btn.type='button';btn.className='mp-secondary mp-his-more';btn.textContent='再看 30 条（还有 '+(c.items.length-shown)+' 条）';btn.onclick=()=>{btn.remove();more()};list.append(btn)}else if(c.items.length>30){const end=document.createElement('div');end.className='mp-muted';end.textContent='到这里为止，共 '+c.items.length+' 条';list.append(end)}};
            more();group.append(list);chats.append(group)}
          mkTab('📌 留言板 · '+data.announcements.length,board);mkTab('💬 私聊 · '+conversations.length,chats);
          box.append(tabs,board,chats);if(historyPeer){tabs.lastElementChild.click();const target=[...chats.querySelectorAll('details')].find(group=>Number(group.dataset.peer)===Number(historyPeer));if(target){target.open=true;target.scrollIntoView({block:'nearest'})}else{const empty=document.createElement('p');empty.className='mp-muted';empty.textContent='还没有与这位玩家的聊天记录';chats.append(empty)}}}catch(err){box.textContent=err.message}});
      if(historyPeer)history.open=true;
      $('mpLogout').onclick=async()=>{try{await api('/logout',{method:'POST',body:'{}'})}catch{}clearAccountState();showAuth()};
      form.onsubmit=async e=>{e.preventDefault();if(!commitTag())return;const visibility=Object.fromEntries(['Bio','College','Grade','Tags'].map(field=>[field.toLowerCase(),form.elements['show'+field].checked]));try{const updated=await api('/profile/me',{method:'PUT',body:JSON.stringify({look:L.norm(look),bio:form.elements.bio.value,college:form.elements.college.value,grade:form.elements.grade.value,tags,visibility})});me=updated;look=updated.look;profiles.set(me.id,updated);updateSelf();status('个人资料已保存');closeProfile()}catch(err){$('mpProfileError').textContent=err.message}};
    }).catch(err=>{body.textContent=err.message})}
  // 在锚点头像旁弹出双选菜单（发起对话 / 个人主页）
  function showMenu(id,anchor){id=Number(id);if(id===me.id){showProfile(id);return}menuUser=id;menuAnchor=anchor;const menu=$('mpMenu');menuAt=performance.now();menu.hidden=false;const r=anchor.getBoundingClientRect(),h=80;menu.style.left=Math.max(6,Math.min(window.innerWidth-150,r.left))+'px';menu.style.top=(r.top>h+12?r.top-h-5:r.bottom+5)+'px'}
  /* [QODER-FIX #5/#8] 点击地图上的玩家精灵（没有 DOM 锚点，按点击坐标）弹出双选菜单
     （发起对话 / 个人主页），补回“点别人精灵直接私聊”的入口；不再一点就直接跳进私聊。 */
  // 按点击坐标弹出双选菜单（点地图上的玩家精灵时使用）
  function showMenuAt(id,x,y){id=Number(id);if(id===me.id){showProfile(id);return}menuUser=id;menuAnchor=null;const menu=$('mpMenu');menuAt=performance.now();menu.hidden=false;const h=80;menu.style.left=Math.max(6,Math.min(window.innerWidth-150,x-10))+'px';menu.style.top=(y>h+12?y-h-5:y+5)+'px'}
  // 关闭私聊面板并清空聊天对象与输入焦点
  function closeChat(){$('mpChat').hidden=true;$('mpReportShade').hidden=true;reportCtx=null;chatWith=null;$('mpChatInput').blur();for(const k in keys)keys[k]=0;for(const k in CKEYS)CKEYS[k]=0}

  /* ===== 举报与拉黑 ===== */
  /* ---------- 举报 / 拉黑（2026-11-06） ----------
     举报：把理由和"最近一条私聊"的原话一起交给管理员，消息事后被删也留有快照。
     拉黑：双方都不能再发新的私聊；对方硬发的那条会在自己这边显示红色感叹号。 */
  // 生成举报、拉黑等接口所需的鉴权请求头
  function authHeaders(){return {'Content-Type':'application/json','Authorization':'Bearer '+token}}
  // 打开举报私聊的面板，写入举报对象与提示
  function openReport(){
    if(!chatWith||!me)return;
    reportCtx={mode:'chat',targetId:Number(chatWith),nickname:chatProfile(chatWith).nickname};
    $('mpReportTitle').textContent='举报 '+reportCtx.nickname;
    $('mpReportHint').textContent='举报会连同最近一条私聊的内容一起交给管理员。恶意举报一样会被处理。';
    $('mpReportReason').value='';$('mpReportError').textContent='';
    $('mpReportShade').hidden=false;$('mpReportReason').focus();
  }
  // 打开举报论坛帖子/评论的面板，写入对应标题与提示
  function openForumReport(mode,postId,commentId,nickname){
    if(!me)return;
    reportCtx={mode,postId:Number(postId),commentId:Number(commentId)||0,nickname:nickname||'这条内容'};
    $('mpReportTitle').textContent=mode==='forum_comment'?('举报 '+reportCtx.nickname+' 的评论'):('举报 '+reportCtx.nickname+' 的帖子');
    $('mpReportHint').textContent=mode==='forum_comment'
      ?'举报会连同这条评论的原文一起交给管理员。恶意举报一样会被处理。'
      :'举报会连同帖子标题和正文一起交给管理员。恶意举报一样会被处理。';
    $('mpReportReason').value='';$('mpReportError').textContent='';
    $('mpReportShade').hidden=false;$('mpReportReason').focus();
  }
  // 关闭举报面板并清空举报上下文
  function closeReport(){$('mpReportShade').hidden=true;reportCtx=null}
  // 提交举报：按私聊/帖子/评论组装参数，附上最近一条私聊或原帖内容
  function submitReport(){
    if(!reportCtx)return;
    const reason=$('mpReportReason').value.trim();
    if(reason.length<2){$('mpReportError').textContent='请写清楚举报理由（至少 2 个字）';return}
    let url,body;
    if(reportCtx.mode==='chat'){
      const list=chatCache.get(Number(reportCtx.targetId))||[];
      const last=[...list].reverse().find(x=>!x.failed);
      url='/api/mp/report';
      body={targetId:reportCtx.targetId,reason,msgId:last?Number(last.msgId)||0:0};
    }else{
      url='/api/mp/forum/report';
      body={kind:reportCtx.mode==='forum_comment'?'comment':'post',postId:reportCtx.postId,
            commentId:reportCtx.commentId||0,reason};
    }
    $('mpReportSubmit').disabled=true;
    fetch(url,{method:'POST',headers:authHeaders(),body:JSON.stringify(body)})
      .then(r=>r.json().catch(()=>({})).then(d=>{if(!r.ok)throw new Error(d.error||'提交失败');return d}))
      .then(d=>{closeReport();status(d.msg||'举报已提交，管理员会尽快受理')})
      .catch(e=>{$('mpReportError').textContent=e.message})
      .finally(()=>{$('mpReportSubmit').disabled=false});
  }
  // 拉黑/解除拉黑当前私聊对象（拉黑前先确认）
  function toggleBlock(){
    if(!chatWith)return;
    const id=Number(chatWith),on=!blocks.has(id);
    if(on&&!confirm('拉黑 '+chatProfile(id).nickname+'？拉黑后你们双方都发不了新的私聊。'))return;
    fetch('/api/mp/block',{method:'POST',headers:authHeaders(),body:JSON.stringify({targetId:id,on})})
      .then(r=>r.json().catch(()=>({})).then(d=>{if(!r.ok)throw new Error(d.error||'操作失败');return d}))
      .then(d=>{blocks=new Set((d.blocked||[]).map(Number));renderChatTitle();status(on?'已拉黑，双方都不能再发私聊':'已解除拉黑')})
      .catch(e=>{$('mpChatError').textContent=e.message});
  }
  /* ===== 地图点选玩家与头顶名牌 ===== */
  // 把鼠标事件换算成世界坐标（区分室内居中画布与室外地图）
  function activePoint(e,indoor){const c=indoor?ctrCv:cv,r=c.getBoundingClientRect();if(indoor){const z=Math.max(1,Math.min(Math.floor(c.width/CTR_W),Math.floor(c.height/CTR_H))),ox=((c.width-CTR_W*z)/2)|0,oy=((c.height-CTR_H*z)/2)|0;return{x:((e.clientX-r.left)*c.width/r.width-ox)/z,y:((e.clientY-r.top)*c.height/r.height-oy)/z}}return{x:cam.x+((e.clientX-r.left)*VIEW_W/r.width)/zoom,y:cam.y+((e.clientY-r.top)*VIEW_H/r.height)/zoom}}
  // 命中检测：判断点击位置是否落在某个同场景玩家身上（避开 NPC）
  function hit(e,indoor){if(!MP.connected||scene!==(indoor?CENTER.room?.key:'out'))return null;const at=activePoint(e,indoor);if(indoor){const n=CENTER.room?.npc;if(n&&Math.abs(at.x-n.x)<18&&Math.abs(at.y-n.y)<28)return null}else{for(const n of [GUIDE,GUARD,AUNT])if(n&&Math.abs(at.x-n.x)<18&&Math.abs(at.y-n.y)<30)return null}return [...peers.values()].filter(p=>{const v=point(p,performance.now());return Math.abs(at.x-v.x)<14&&at.y>=v.y-32&&at.y<=v.y+7}).sort((a,b)=>b.y-a.y)[0]||null}
  // 给画布绑定点选玩家精灵的事件：按下与抬起都命中且没拖动时弹出菜单
  function bindHits(c,indoor){let down=null;c.addEventListener('pointerdown',e=>{if(e.button!==0)return;const p=hit(e,indoor);down=p?{id:p.id,x:e.clientX,y:e.clientY}:null});c.addEventListener('pointerup',e=>{if(down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)<=5)showMenuAt(down.id,e.clientX,e.clientY);down=null;
    /* 缺陷01（2026-12-02）：私聊面板开着时，点地图空白处/精灵就把它收起来。
       聊完天唯一出口曾是无文字的小叉，玩家找不到"收起"这个动作（缺陷01 原话
       "这个聊天记录怎么收起来"）；点面板外是移动端之外最自然的收起手势。 */if(!$('mpChat').hidden)closeChat()});c.addEventListener('pointermove',e=>{c.style.cursor=hit(e,indoor)?'pointer':''});c.addEventListener('pointercancel',()=>down=null)}
  // 本人名牌按 CSS 像素排字，跟随画布中心和取整后的精灵坐标。
  // 只在位置或昵称变化时写入样式，保留原画布的同屏玩家避让。
  const nameplate=document.createElement('div');
  nameplate.id='campusNameplate';nameplate.hidden=true;
  if(desktop)$('wrap').append(nameplate);
  let lastPlate='';
  // 把身份证名牌定位到玩家头顶（桌面端用 DOM 排字）
  function placeNameplate(x,y){
    const scale=parseFloat(cv.style.width)/VIEW_W;
    if(!scale)return false;
    const pos='translate('+Math.round((x-VIEW_W/2)*scale)+'px,'+Math.round((y-VIEW_H/2)*scale)+'px)';
    if(lastPlate!==pos){nameplate.style.transform=pos;lastPlate=pos}
    if(nameplate.hidden)nameplate.hidden=false;
    return true;
  }
  // 根据画布缩放计算室外地名牌的字号、内边距、间距与最大字数
  function outdoorLabelMetrics(scale){
    // Keep the tag close to the player's screen size, even in the whole-map view.
    const font=Math.max(2,Math.min(10,Math.round(10*scale))),small=scale<.5;
    return {font,height:font+(small?2:4),pad:small?1:Math.max(2,Math.round(4*scale)),gap:small?1:Math.max(2,Math.round(4*scale)),maxChars:small?5:scale<1?8:16};
  }
  /* ===== 老丁（保安）对话面板与 iframe 桥接 ===== */
  // 往老丁对话面板追加一行对话（自己/老丁/系统）并滚到底部
  function guardLine(who,message){const row=document.createElement('div');row.className='mp-guard-line '+who;row.textContent=(who==='self'?(me?.nickname||'我')+'：':who==='sys'?'':'老丁：')+message;$('mpGuardLog').append(row);$('mpGuardLog').scrollTop=$('mpGuardLog').scrollHeight}
  // 向老丁桥 iframe 发送一条 postMessage
  function guardPost(msg){const w=$('mpGuardBridge').contentWindow;if(w)w.postMessage(msg,location.origin)}
  const GUARD_CONNECTING_STATUS='正在接通老丁，请稍等';
  // 「正在接通老丁」提示结束后，换成接通成功或空提示
  function guardConnectingDone(message='老丁已接通'){
    if($('mpStatus').textContent===GUARD_CONNECTING_STATUS)status($('mpGuard').hidden?'':message);
  }
  // 确认老丁桥已就绪，否则显示正在接通的状态
  function guardLive(){if(guardReady)return true;status(GUARD_CONNECTING_STATUS,true);return false}
  /* 老丁那头的「处理界面」——比对卡片和当面认一眼那排选项。
     ⚠️ 这里只画按钮、只把点击原样送回 iframe（campus.guard.pick），认领状态机、
        失物库、销账全在 iframe 那一侧；面板自己判定"能不能领"就会两套逻辑打架。
        来一条新的处理界面就把上一排的按钮锁死：老丁的流程只认最新那一次操作。 */
  // 渲染老丁回传的处理界面：认领候选卡片或一排放选项按钮
  function guardUi(p){
    const log=$('mpGuardLog');if(!log||!p||!p.kind)return;
    for(const box of log.querySelectorAll('.mp-guard-cards,.mp-guard-opts'))for(const b of box.querySelectorAll('button'))b.disabled=true;
    if(p.kind==='cards'){
      const wrap=document.createElement('div');wrap.className='mp-guard-cards';
      for(const it of (p.items||[])){
        const c=document.createElement('div');c.className='mp-gcard'+(it.best?' best':'');
        const hd=document.createElement('div');hd.className='mp-gcard-hd';
        hd.textContent=String(it.category||'物品');
        if(it.best)hd.append(Object.assign(document.createElement('span'),{className:'mp-gbest',textContent:'最像这条'}));
        hd.append(Object.assign(document.createElement('span'),{className:'mp-gscore',textContent:'匹配 '+(Number(it.score)||0)+'%'}));
        const meta=document.createElement('div');meta.className='mp-gmeta';meta.textContent='捡到：'+String(it.place||'—')+' · '+String(it.time||'');
        const desc=document.createElement('div');desc.className='mp-gdesc';desc.textContent=String(it.desc||'');
        const dim=document.createElement('div');dim.className='mp-gmeta';
        dim.textContent=(p.mode==='image'?'外观':'描述')+' '+(Number(it.detail)||0)+'%'+(it.owner?' · 登记 '+it.owner:'');
        const btn=document.createElement('button');btn.type='button';btn.className='mp-gclaim';btn.textContent='认领这条';
        btn.onclick=()=>{if(btn.disabled)return;guardLine('self','认领这条：'+String(it.category||'物品'));guardPick({act:'claim',entryId:it.id});guardLock(wrap)};
        c.append(hd,meta,desc,dim,btn);wrap.append(c);
      }
      log.append(wrap);
    }else if(p.kind==='options'){
      const row=document.createElement('div');row.className='mp-guard-opts';
      for(const o of (p.options||[])){
        const label=String(o.label||o.value||'');
        const btn=document.createElement('button');btn.type='button';btn.className='mp-gopt'+(o.ghost?' ghost':'');btn.textContent=label;
        btn.onclick=()=>{if(btn.disabled)return;guardLine('self',label);guardPick({act:'option',entryId:p.entryId,stage:p.stage,value:o.value??o.label,label});guardLock(row)};
        row.append(btn);
      }
      log.append(row);
    }
    log.scrollTop=log.scrollHeight;
  }
  // 把一组按钮全部置灰，防止重复点击旧选项
  function guardLock(box){for(const b of box.querySelectorAll('button'))b.disabled=true}
  // 把玩家的选择回传给老丁 iframe（campus.guard.pick）
  function guardPick(body){guardPost({type:'campus.guard.pick',...body})}
  /* 照片压到长边 512 的 JPEG：手机原图动辄七八兆，整张 base64 走 postMessage 或 fetch
     都会先把页面卡住。此函数只供老丁的识图入口使用。 */
  // 把用户选的照片压缩成长边 512 的 JPEG（dataURL）
  function shrinkPhoto(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>{const im=new Image();im.onload=()=>{const k=Math.min(1,512/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);res(c.toDataURL('image/jpeg',.85))};im.onerror=()=>rej(Error('图片读不出来'));im.src=r.result};r.onerror=()=>rej(Error('图片读不出来'));r.readAsDataURL(file)})}
  /* 形象照片只在浏览器解析。服务端只接收保存后的 look 配方。 */
  // 按照片在浏览器本地生成卡通形象配方（不上传照片）
  async function lookFromPhoto(file){
    return{look:await L.fromPhoto(file),source:'local'};
  }
  /* [QODER-FIX #18/#22] 老丁全程只在地图右下角这块面板里说完：验票 → 拉隐藏 iframe 桥 → 等 ready。
     任何一步不通都在面板里落一行说明 + 一个"重试"按钮，绝不退回"开抽屉 / 冷启动提示窗"
     那条路（地图侧 guardTalk 已经把那条分支整体删掉了）。 */
  // 等待老丁桥 iframe 回传 ready，超时返回 false
  function guardWaitReady(ms){return new Promise(res=>{const on=e=>{if(e.origin===location.origin&&e.source===$('mpGuardBridge').contentWindow&&e.data?.type==='campus.guard.ready')done(true)};function done(ok){clearTimeout(t);window.removeEventListener('message',on);res(ok)}const t=setTimeout(()=>done(false),ms);window.addEventListener('message',on)})}
  // 在老丁面板里显示失败说明和「重试」按钮
  function guardFail(text){guardConnectingDone('老丁接通失败，请重试');const log=$('mpGuardLog'),row=document.createElement('div');row.className='mp-guard-line';row.textContent=text+' ';const btn=document.createElement('button');btn.type='button';btn.className='mp-secondary';btn.textContent='重试';btn.onclick=()=>openGuardTalk();row.append(btn);log.append(row);log.scrollTop=log.scrollHeight}
  // 打开老丁对话面板：验票、拉起桥 iframe、接通并恢复处理界面
  async function openGuardTalk(){
    if(guardOpening)return;
    if(!token){showAuth('请先登录再与老丁对话');return}
    guardOpening=true;
    closeTopPanels();$('mpChat').hidden=true;$('mpProfileShade').hidden=true;$('mpNearby').hidden=true;closeLookPanel();$('mpGuard').hidden=false;
    const log=$('mpGuardLog');
    if(!log.childElementCount)guardLine('guard','我到啦，正在接通对话…');
    for(const old of log.querySelectorAll('button')){const box=old.closest('.mp-gcard,.mp-guard-opts,.mp-guard-line');(box||old.parentNode).remove()}
    for(const shell of log.querySelectorAll('.mp-guard-cards'))if(!shell.childElementCount)shell.remove();
    try{
      const result=await MP.ensureNpc('ld');
      if(result!=='ok'){guardFail(result==='auth'?'登录票据没换成，请重新登录后再呼叫老丁':'当前站点服务器的老丁服务暂不可用，请稍后重试');return}
      if(!guardReady){$('mpGuardBridge').src='/ld/?v=20261106pulse';if(!await guardWaitReady(8000)){guardFail('桥没响应：老丁的页面没加载出来，点重试再连一次');return}}
      guardConnectingDone();
      /* 中途关过面板再打开的，让 iframe 把还走得通的那套处理界面（比对卡片 / 当面认一眼）
         再递一次；那句"已经接通"晚 150ms 再说，恢复出来的按钮才排在我这句话上面。 */
      guardPost({type:'campus.guard.replay'});
      setTimeout(()=>{if(!$('mpGuard').hidden)guardLine('guard','已经接通，有什么事？')},150);
      $('mpGuardInput').focus();
    }finally{guardOpening=false}
  }
  /* [QODER-FIX #18] 从个人中心一键召唤：置 GUARD.summoned 后，地图侧 79_guard.js 的
     guardTick 会持续朝玩家重算路径（跨场景跟随），距离 ≤54 时回调 MP.guardArrived 并自动开聊。 */
  // 从个人中心呼叫老丁：让保安沿路走过来并自动开启对话
  function callGuard(){
    if(!token){showAuth('请先登录再呼叫老丁');return}
    if(CENTER.active){status('请先走出室内再呼叫老丁',true);return}
    closeProfile();closeLookPanel();GUARD.summoned=true;GUARD.summonRepath=0;status('已呼叫老丁，他正沿路赶来',true);
  }
  /* runTick 挂在 onFrame 最前面：乐跑要按帧看位置，不能跟那个 100ms 一次的 move 上报共用节流。 */
  // 挂到 window 的 MP 对象：供地图和小游戏调用的联机能力（帧循环、绘制、在线状态、拉人）
  const MP={connected:false,get look(){return look},duckNet(){return duckNet},meId(){return me?me.id:0},sprite:L.sprite,crouch:L.crouch,requireLogin(){connectedUI(false);showAuth('请在大厅重新登录')},async ensureNpc(kind){if(!token&&soloMode){try{await soloSignIn()}catch(e){return 'auth'}}if(!token)return 'auth';try{const t=await api('/npc/'+kind,{method:'POST',body:'{}'});if(kind==='xbg')localStorage.setItem('xbg_token',t.token);if(kind==='ld')localStorage.setItem('ld_token',t.token);if(kind==='agent'){localStorage.setItem('token',t.user.token);localStorage.setItem('user',JSON.stringify({id:t.user.userId,username:t.user.username,nickname:(me && me.nickname) || localStorage.getItem('mpNickname') || t.user.nickname || t.user.username,role:t.user.role}))}return 'ok'}catch(e){return /重新登录/.test(e.message)?'auth':'down'}},changeScene(next,x,y){scene=next;peers.clear();if(MP.connected)socketSend({type:'scene.change',to:next,x,y})},onFrame(now){runTick(now);if(!MP.connected||now-moveAt<100)return;moveAt=now;updateNearby();const p=myPos(),key=[scene,p.x.toFixed(1),p.y.toFixed(1),p.dir].join('|');if(key!==lastMove){socketSend({type:'move',...p});lastMove=key}},appendOutdoorPeers(list){if(!MP.connected||(scene!=='out'&&scene!=='story'))return;for(const p of [...peers.values()].sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y)).slice(0,30)){const v=point(p,performance.now());if(Math.abs(v.x-cam.x)>viewW+30||Math.abs(v.y-cam.y)>viewH+30)continue;const step=performance.now()-p.at<500?Math.floor(performance.now()/135)%4:4;const _sp=L.sprite(p.look,p.dir,step);list.push({img:_sp,look:p.look,ax:_sp.width/2,ay:_sp.height-3,x:v.x,y:v.y,baseY:v.y,clip:Math.round(CH_H*lakeSubmerge(v.x,v.y)),ch:1})}},appendIndoorPeers(who,g){if(!MP.connected||scene==='out'||scene==='story')return;for(const p of [...peers.values()].slice(0,30)){const v=point(p,performance.now()),step=performance.now()-p.at<500?Math.floor(performance.now()/135)%4:4;who.push({y:v.y,f:()=>{ctrDrawChar(g,L.sprite(p.look,p.dir,step),v.x,v.y);L.drawTips(g,p.look,Math.round(v.x)-CH_AX,Math.round(v.y)-CH_AY,1)}})}},drawLabels(){
    if(!me||(!MP.connected&&!offlineSolo&&!soloMode)||(scene!=='out'&&scene!=='story')){
      if(!nameplate.hidden)nameplate.hidden=true;
      return;
    }
    if(zoom<.5&&!nameplate.hidden)nameplate.hidden=true;
    const metrics=outdoorLabelMetrics(zoom);
    if(!metrics)return;
    const now=performance.now(),drawn=[];
    ctx.save();ctx.font=`bold ${metrics.font}px system-ui`;ctx.textAlign='center';ctx.textBaseline='bottom';
    const self={id:me.id,nickname:me.nickname+' #'+me.id,x:player.x,y:player.y,fromX:player.x,fromY:player.y,at:now};
    for(const p of [self,...[...peers.values()].sort((a,b)=>Math.hypot(a.x-player.x,a.y-player.y)-Math.hypot(b.x-player.x,b.y-player.y)).slice(0,30)]){
      const v=point(p,now),G=window.CAMG||{x:Math.round(cam.x),y:Math.round(cam.y)};
      // Use the same rounded sprite origin as render(): fractional text coordinates
      // change glyph antialiasing every walking frame at 2x/3x zoom.
      const sx=Math.round((v.x-CH_AX-G.x)*zoom),sy=Math.round((v.y-CH_AY-G.y)*zoom);
      const x=sx+Math.round(CH_AX*zoom),y=sy-metrics.gap;
      if(x<0||x>VIEW_W||y<0||y>VIEW_H){if(p.id===me.id&&!nameplate.hidden)nameplate.hidden=true;continue;}
      const own=p.id===me.id,font=own?Math.max(7,metrics.font):metrics.font,height=own?font+4:metrics.height,pad=own?2:metrics.pad;
      ctx.font=`bold ${font}px system-ui`;
      const name=own&&zoom<.5?'#'+me.id:(p.nickname.length>metrics.maxChars?p.nickname.slice(0,metrics.maxChars)+'…':p.nickname);
      const w=Math.ceil(ctx.measureText(name).width+pad*2),left=Math.round(x-w/2),box={left,right:left+w,top:y-height,bottom:y};
      if(drawn.some(q=>box.left<q.right&&box.right>q.left&&box.top<q.bottom&&box.bottom>q.top))continue;
      drawn.push(box);
      if(desktop&&own&&zoom>=.5&&nameplate.textContent&&placeNameplate(x,y))continue;
      ctx.fillStyle=desktop?'rgba(20,48,54,.91)':'rgba(19,27,35,.88)';ctx.fillRect(box.left,box.top,w,height);
      ctx.fillStyle='#fff';ctx.fillText(name,x,y-2);
    }
    ctx.restore()
  },drawIndoorLabels(g){if(!me||(!MP.connected&&!offlineSolo&&!soloMode)||scene==='out'||scene==='story')return;g.save();g.font='bold 10px system-ui';g.textAlign='center';const own=myPos();for(const p of [{id:me.id,nickname:me.nickname+' #'+me.id,x:own.x,y:own.y,fromX:own.x,fromY:own.y,at:performance.now()},...peers.values()]){const v=point(p,performance.now()),w=g.measureText(p.nickname).width+6;g.fillStyle='rgba(19,27,35,.9)';g.fillRect(v.x-w/2,v.y-43,w,13);g.fillStyle='#fff';g.fillText(p.nickname,v.x,v.y-33)}g.restore()}};
  Object.defineProperty(MP,'offlineSolo',{get:()=>offlineSolo||soloMode});
  MP.openGuardTalk=openGuardTalk;
  /* 打开与某位玩家的私聊面板（大厅内部本来就用它；挂到 MP 上方便别的模块和自动化测试调用） */
  MP.openChat=openChat;
  // 老丁走到玩家身边时的回调：提示已到达并打开对话面板
  MP.guardArrived=()=>{status('老丁已到达');openGuardTalk()};
  MP.callGuard=callGuard;
  window.MP=MP;
  /* ===== 猫粮额度与喂猫守卫 ===== */
  /* --- 猫粮：把地图的喂猫动作接上每日额度 -------------------------------------
     地图那边喂猫走 `catFeed(c)`（"ok" 吃上了 / "cold" 今天喂过 / "none" 猫不在），
     界面在 doFeed() 里按返回值说话。这里包一层：
       · 粮不够 ⇒ 直接返回 "nofood"：粮不落地、猫也没吃（地图会换成"今日猫粮不够了"）；
       · 真喂上了（"ok"）才扣一份，并把账记到服务端（POST /api/mp/task/feed）。
     ⚠️ 顺序不能反：先调原函数再判额度，就成"猫已经吃上了才知道今天没粮"。
     单机游览时 taskState 是 null ⇒ 不拦，跟以前一样随便喂。 */
  // 真正扣掉一份猫粮并上报服务端（喂猫成功后调用）
  function takeFood(){
    if(!taskState)return;
    taskState.foodLeft=Math.max(0,taskState.foodLeft-1);
    taskState.foodUsed=(taskState.foodUsed||0)+1;
    renderTask();
    api('/task/feed',{method:'POST',body:'{}'}).then(setTask).catch(err=>{status(err.message);loadTask()});
  }
  /* 包两层是有原因的：`cat-dex/cat-dex.js` 比本脚本**后**加载，它会把当时的
     window.catFeed 存起来再换自己的一份（图鉴的好感度就是在那一层加的），
     并且"原函数不是 ok 就自己补一次放粮"。所以：
       · 现在包一层，管住地图原生的那份；
       · load 之后再包一层，把图鉴那份也套进来 —— 没粮时最外层直接返回 'nofood'，
         图鉴连它自己的补放粮都走不到，猫不会白吃。
     feedDepth 保证"扣一份"只在最外层发生一次（否则里外各扣一次，一份粮变两份）。 */
  let feedDepth=0;
  // 给 window.catFeed 套一层每日猫粮额度守卫（可重复调用，已包过就跳过）
  function wrapCatFeed(){
    const inner=window.catFeed;
    if(typeof inner!=='function'||inner.__mpFoodGuard)return;
    // 包装后的喂猫函数：先判额度再喂，喂成功才扣粮
    const guarded=function(c){
      if(token&&!taskState){loadTask();return 'nofood';}
      if(taskStale()){loadTask();return 'nofood';}  // 跨了零点的旧账不可信：先刷新，这一口先不吃
      if(taskState&&taskState.foodLeft<=0)return 'nofood';
      const outer=feedDepth===0;
      feedDepth++;
      let r;
      try{r=inner(c)}finally{feedDepth--}
      if(outer&&r==='ok'&&taskState)takeFood();
      return r;
    };
    guarded.__mpFoodGuard=true;
    window.catFeed=guarded;
  }
  wrapCatFeed();
  window.addEventListener('load',wrapCatFeed);
  window.MPTask={noFood(){if(taskStale()){loadTask();return true}return !!(token&&(!taskState||taskState.foodLeft<=0))},refresh:loadTask};
  bindHits(cv,false);bindHits(ctrCv,true);
  /* ===== 页面事件绑定（表单、按钮、键盘） ===== */
  // 登录/注册切换、表单提交与「暂时单机游览」按钮的事件绑定
  $('mpLoginTab').onclick=()=>setAuthMode('login');$('mpRegisterTab').onclick=()=>setAuthMode('register');$('mpAuthForm').onsubmit=submitAuth;$('mpSolo').onclick=async()=>{
    if(!cap.ticket){
      const capBox=$('mpCapBox');
      if(capBox.hidden){capBind();capBox.hidden=false;capLoad()}
      $('mpAuthError').textContent='请完成下方拖动验证，再点击暂时单机游览';
      return;
    }
    const button=$('mpSolo');button.disabled=true;$('mpAuthError').textContent='';
    try{
      await soloSignIn();
      soloUi();
    }catch(error){$('mpAuthError').textContent='单机服务暂不可用：'+error.message}
    finally{button.disabled=false}
  };
  // 单机游览时的「进入食堂」与「退出单机·登录」按钮
  $('mpSoloCanteen').onclick=()=>ctrOpenPlatform(AUNT_APP);
  $('mpSoloExit').onclick=async()=>{try{if(token)await api('/logout',{method:'POST',body:'{}'})}catch{}clearAccountState();showAuth()};
  // 注册时选择照片：在浏览器本地生成卡通形象预览
  $('mpAuthPhoto').onchange=async()=>{const file=$('mpAuthPhoto').files[0];if(!file)return;const box=$('mpAuthLookPreview');box.hidden=false;box.replaceChildren(document.createTextNode('正在按照片生成形象……'));$('mpAuthError').textContent='';try{const result=await lookFromPhoto(file);authLook=result.look;box.replaceChildren(L.portrait(authLook),document.createTextNode('像素卡通形象已在浏览器生成，进入后还可以微调'));$('mpAuthError').textContent=''}catch(e){authLook=null;box.replaceChildren();$('mpAuthError').textContent=e.message}};
  // 「个人中心」按钮及右上角各功能面板开关按钮的点击绑定
  $('mpSelf').onclick=()=>showProfile(me.id);
  $('mpForumToggle').onclick=()=>{$('mpForum').hidden?openForum():$('mpForum').hidden=true};
  $('mpTutorialToggle').onclick=()=>{const p=$('mpTutorial');if(p.hidden){closeTopPanels('mpTutorial');p.hidden=false}else p.hidden=true};
  $('mpTutorialClose').onclick=()=>{$('mpTutorial').hidden=true};
  $('mpTutorial').addEventListener('click',e=>{if(e.target&&e.target.dataset&&e.target.dataset.close==='1')$('mpTutorial').hidden=true});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('mpTutorial').hidden){$('mpTutorial').hidden=true;e.stopPropagation()}},true);
  $('mpForumClose').onclick=()=>$('mpForum').hidden=true;
  $('mpForumNew').onclick=()=>showForumCompose(true);
  $('mpForumCancel').onclick=()=>showForumCompose(false);
  $('mpForumBack').onclick=()=>{forumSetView('list');loadForum()};
  $('mpForumRefresh').onclick=loadForum;
  $('mpForumForm').onsubmit=submitForumPost;
  $('mpBoardToggle').onclick=()=>{$('mpBoard').hidden?openBoard():$('mpBoard').hidden=true};
  $('mpBoardClose').onclick=()=>$('mpBoard').hidden=true;
  /* 公告面板在**联机与否**都开得起来：它是一张本地写死的通知表，不依赖 socket。 */
  $('mpNoticeToggle').onclick=()=>{$('mpNotice').hidden?openNotice():$('mpNotice').hidden=true};
  $('mpNoticeClose').onclick=()=>$('mpNotice').hidden=true;
  $('mpTaskToggle').onclick=()=>{if(desktop)$('mpTaskToggle').classList.remove('changed');$('mpTask').hidden?openTask():$('mpTask').hidden=true};
  $('mpTaskClose').onclick=()=>$('mpTask').hidden=true;
  $('mpPortalToggle').onclick=()=>{$('mpPortal').hidden?portalOpen():$('mpPortal').hidden=true};
  $('mpPortalClose').onclick=()=>$('mpPortal').hidden=true;
  $('mpChatToggle').onclick=()=>{if(desktop&&!$('mpChat').hidden)closeChat();else $('mpChatList').hidden?openChatList():closeChatList()};
  $('mpChatListClose').onclick=closeChatList;
  $('mpWeatherToggle').onclick=()=>{const w=document.getElementById('wx-hud');if(w)w.hidden=!w.hidden;};
  $('mpOnlineToggle').onclick=()=>{$('mpOnline').hidden?openOnline():closeOnline()};
  $('mpOnlineClose').onclick=closeOnline;
  $('mpPulseToggle').onclick=()=>{$('mpPulse').hidden?openPulse():closePulse()};
  $('mpPulseClose').onclick=closePulse;
  updateNoticeDot();
  $('mpSprite').onclick=openLookPanel;$('mpSummonGuard').onclick=callGuard;
  // 留言板发送：校验字数、防重复提交，8 秒未收到确认算超时
  $('mpBoardForm').onsubmit=e=>{e.preventDefault();const input=$('mpBoardInput'),content=input.value.trim(),error=$('mpBoardError'),button=$('mpBoardForm').querySelector('button');if(!content||content.length>200){error.textContent='留言须为 1 至 200 字';return}/* [QODER-FIX #7] 上一条没收到服务器确认时，旧代码在这里静默 return，
     按钮又一直是 disabled ⇒ 用户看到的就是“点发送没反应”。现在给提示，并加超时兜底。 */
    if(boardSending){error.textContent='上一条留言还在发送，请稍候…';return}
    const id=clientId();if(!socketSend({type:'announce.post',content,clientMsgId:id})){error.textContent='当前未连接，留言没有发送';return}
    boardSending=id;button.disabled=true;error.textContent='正在发送…';
    clearTimeout(boardTimer);boardTimer=setTimeout(()=>{if(boardSending!==id)return;boardSending='';button.disabled=false;error.textContent='发送超时：联机通道没有确认，请检查网络后重试'},8000)};
  $('mpChatClose').onclick=closeChat;$('mpChatHistory').onclick=()=>{if(chatWith)showProfile(me.id,chatWith)};
  $('mpChatReport').onclick=openReport;$('mpChatBlock').onclick=toggleBlock;
  $('mpReportClose').onclick=closeReport;$('mpReportSubmit').onclick=submitReport;
  // 举报关闭与提交、私聊发送表单和回车发送的绑定
  $('mpReportShade').onclick=e=>{if(e.target.id==='mpReportShade')closeReport()};$('mpChatForm').onsubmit=e=>{e.preventDefault();const input=$('mpChatInput'),content=input.value.trim();if(!content||!chatWith)return;const clientMsgId=clientId();pending.set(clientMsgId,{from:me.id,to:chatWith,content,fromNickname:me.nickname,look,clientMsgId});if(socketSend({type:'chat.send',to:chatWith,content,clientMsgId})){input.value='';$('mpChatError').textContent='';input.focus()}else pending.delete(clientMsgId)};
  $('mpChatInput').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){e.preventDefault();$('mpChatForm').requestSubmit()}};
  $('mpProfileClose').onclick=closeProfile;$('mpProfileShade').onclick=e=>{if(e.target===$('mpProfileShade'))closeProfile()};
  $('mpLookClose').onclick=closeLookPanel;$('mpLookShade').onclick=e=>{if(e.target===$('mpLookShade'))closeLookPanel()};
  /* [QODER-FIX #5/#8] 双选菜单的两个入口：发起对话 / 查看个人主页 */
  $('mpMenuChat').onclick=()=>{const id=menuUser;$('mpMenu').hidden=true;openChat(id)};$('mpMenuProfile').onclick=()=>showProfile(menuUser);
  $('mpNearbyChat').onclick=()=>{if(nearUser)openChat(nearUser)};$('mpNearbyProfile').onclick=()=>{if(nearUser)showProfile(nearUser)};
  $('mpGuardClose').onclick=()=>{$('mpGuard').hidden=true;guardConnectingDone()};
  $('mpGuardForm').onsubmit=e=>{e.preventDefault();const input=$('mpGuardInput'),value=input.value.trim();if(!value)return;if(!guardLive())return;guardLine('self',value);guardPost({type:'campus.guard.ask',text:value});input.value=''};
  /* 四个快捷功能键 + 「图」：全部只是把动作转递给隐藏 iframe 里那套原生状态机
     （FLOWS / 失物库 / Qwen 识图都在那一侧），面板不另起一套业务。 */
  $('mpGuardQuick').onclick=e=>{const b=e.target.closest('button[data-act]');if(!b||!guardLive())return;guardLine('self',b.textContent);guardPost({type:'campus.guard.action',act:b.dataset.act})};
  $('mpGuardPhoto').onclick=()=>{if(guardLive())$('mpGuardFile').click()};
  $('mpGuardFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||!guardLive())return;
    try{const image=await shrinkPhoto(f);const text=$('mpGuardInput').value.trim();$('mpGuardInput').value='';guardLine('self','【照片】'+f.name);guardPost({type:'campus.guard.photo',image,text})}
    catch(err){guardLine('sys','这张照片读不出来，换一张再试')}};
  // 监听老丁桥 iframe 回传的 ready / 事件 / 回复 / 处理界面
  window.addEventListener('message',e=>{if(e.origin!==location.origin||e.source!==$('mpGuardBridge').contentWindow)return;if(e.data?.type==='campus.guard.ready'){guardReady=true;guardConnectingDone();return}if(e.data?.type==='campus.guard.event'){const d=e.data;if(d.kind==='lost'||d.kind==='claim')api('/pulse/event',{method:'POST',body:JSON.stringify({kind:d.kind,item:String(d.category||'').slice(0,20)})}).catch(()=>{});return}if($('mpGuard').hidden)return;if(e.data?.type==='campus.guard.reply')guardLine(e.data.who==='sys'?'sys':'guard',String(e.data.text||''));else if(e.data?.type==='campus.guard.ui')guardUi(e.data.ui)});
  /* [QODER-FIX #8] menuAt：pointerup 打开双选菜单后，浏览器还会补发一次 click，
     旧逻辑会立刻把菜单关掉。250ms 内的点击不算“点空白处关闭”。 */
  // 点头像弹出个人主页或头像菜单，点空白处关闭菜单（250ms 内防误关）
  root.addEventListener('click',e=>{const av=e.target.closest('.mp-avatar');if(av&&av.dataset.user){if(av.closest('#mpChat'))showProfile(av.dataset.user);else showMenu(av.dataset.user,av);e.stopPropagation()}else if(!$('mpMenu').hidden&&!e.target.closest('#mpMenu')&&performance.now()-menuAt>250)$('mpMenu').hidden=true});
  root.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.classList.contains('mp-avatar')){e.preventDefault();if(e.target.closest('#mpChat'))showProfile(e.target.dataset.user);else showMenu(e.target.dataset.user,e.target);e.stopPropagation()}});
  /* ⚠️ 大厅内部的按键**不能**在 window 捕获阶段 stopImmediatePropagation：
     捕获比输入框自己的 keydown 先跑，一挡就等于把 mpRoot 里所有内部处理器废掉 ——
     标签框那句 preventDefault 跑不到，回车就落到浏览器的"表单默认提交"上，
     onsubmit 存完资料顺手 closeProfile()，用户看到的是"标签刚加完主页自己关了"。
     所以这里只把地图的按键状态清零并放行，拦截交给下面 root 上的冒泡监听
     （冒泡阶段 root 比 window/document 晚，输入框和头像的监听都已经跑完）。 */
  // 全局按键：Esc 逐层关闭各面板；大厅内输入时不触发地图移动
  window.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('mpTutorial').hidden)$('mpTutorial').hidden=true;else if(!$('mpMenu').hidden)$('mpMenu').hidden=true;else if(!$('mpProfileShade').hidden)closeProfile();else if(!$('mpLookShade').hidden)closeLookPanel();else if(!$('mpChat').hidden)closeChat();else if(!$('mpForum').hidden){if(!$('mpForumCompose').hidden||!$('mpForumDetail').hidden)forumSetView('list');else $('mpForum').hidden=true}else if(!$('mpBoard').hidden)$('mpBoard').hidden=true;else if(!$('mpTask').hidden)$('mpTask').hidden=true;else if(!$('mpOnline').hidden)closeOnline();else if(!desktop)return;else if(!$('mpPortal').hidden)$('mpPortal').hidden=true;else if(!$('mpChatList').hidden)closeChatList();else if(!$('mpPulse').hidden)closePulse();return}if(e.target.closest?.('#mpRoot')){for(const k in keys)keys[k]=0;for(const k in CKEYS)CKEYS[k]=0;return}if(e.key.toLowerCase()==='p'&&MP.connected){showProfile(me.id);e.preventDefault();e.stopImmediatePropagation()}},true);
  // 阻止大厅内部按键冒泡到地图，避免误触发地图快捷键
  root.addEventListener('keydown',e=>{e.stopPropagation();for(const k in keys)keys[k]=0;for(const k in CKEYS)CKEYS[k]=0});
  root.addEventListener('wheel',e=>e.stopPropagation(),{passive:true});
  root.addEventListener('keyup',e=>{e.stopPropagation();for(const k in keys)keys[k]=0;for(const k in CKEYS)CKEYS[k]=0});
  // 网络恢复或页面切回前台时，若断线则立即尝试重连
  window.addEventListener('online',()=>{if(token&&!MP.connected&&!soloMode){clearTimeout(reconnectTimer);retries=0;connect()}});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&token&&!MP.connected&&!soloMode&&(!ws||ws.readyState>1)){clearTimeout(reconnectTimer);connect()}});
  /* ===== 启动流程：令牌恢复、游客身份与剧情模式 ===== */
  // 以 file: 协议打开时只能单机运行，不继续自动登录
  if(location.protocol==='file:'){status('当前为单机模式');return}
    try{token=localStorage.getItem(tokenKey)||sessionStorage.getItem('mpGuest')||''}catch{}
  /* 剧情模式：单机剧情，不连联机大厅 —— 否则同一张地图上会看到别的玩家在逛（2026-11-25）。 */
  // 剧情模式（?story=1）：单机进入，不连接联机大厅
  if (/[?&]story=1(?:&|$)/.test(location.search)) {
    soloMode = true; hideAuth(); soloUi('剧情模式 · 单人游玩');
    if (token) { api('/session',{method:'POST',body:'{}'}).then(()=>api('/profile/me')).then(function(p){ if(p&&p.admin){location.replace('/admin.html');return} me=p;look=p.look;profiles.set(p.id,p);try{localStorage.setItem('mpNickname',p.nickname)}catch(e){} }).catch(function(){}) }
    return;
  }
  let guestToken='';
  try{guestToken=sessionStorage.getItem('mpGuest')||''}catch{}
  // 无正式令牌但有游客票据时，尝试恢复游客身份
  if(!token&&guestToken){
    token=guestToken;
    api('/profile/me',{timeout:8000}).then(profile=>{
      if(token!==guestToken)return;
      me=profile;look=profile.look;soloMode=true;soloUi();
    }).catch(error=>{
      if(token!==guestToken)return;
      token='';
      showAuth('暂时无法恢复游客身份：'+error.message+'。网络恢复后可刷新重试。');
    });
    return;
  }
  // 启动：有令牌则验证会话并自动登录，否则显示登录窗
  if(token){api('/session',{method:'POST',body:'{}'}).then(()=>api('/profile/me')).then(p=>{if(p.admin){location.replace('/admin.html');return}me=p;look=p.look;profiles.set(p.id,p);localStorage.setItem('mpNickname',p.nickname);showLookPrompt=L.isDefault(look);connect()}).catch(()=>{clearAccountState();showAuth()})}else showAuth();
})();
/* ===== 校园故事 · 夜晚模式（?story=1） ===== */
/* ================================================================
   校园故事 · 夜晚 + 独立场景（?story=1）
   - 只影响本页：地图画布压暗，HUD 不变；别人在 out 里看不到我们
   - 场景切到 story，三个人同进同出
   - 从 16 号楼南侧出发；退出后切回 out，恢复白天联机地图
   ================================================================ */
(function () {
  if (!/[?&]story=1\b/.test(location.search)) return;
  window.STORY_DARK = true;   // 剧情模式：逸夫楼摸黑（地图 ctrDraw 判 yifu 房间）

  /* 用地图原生的夜晚（路面、路灯、光晕），不要给整张画布压暗。
     地图的 forcedNight() 只在首次加载读 URL，所以缺 night=1 就重载一次。 */
  if (!/[?&]night=1\b/.test(location.search)) {
    var q = location.search ? location.search + '&night=1' : '?night=1';
    location.replace(location.pathname + q);
    return;
  }

  var style = document.createElement('style');
  style.textContent =
    '#storyBar{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:80;' +
      'display:flex;gap:12px;align-items:center;padding:8px 14px;border-radius:10px;' +
      'background:rgba(14,20,30,.9);border:1px solid rgba(130,170,220,.3);color:#dfe9f6;' +
      'font:12.5px/1.6 "Microsoft YaHei",system-ui;box-shadow:0 8px 24px rgba(0,0,0,.45);}' +
    '#storyBar b{color:#ffd76e;letter-spacing:1px;}' +
    '#storyClock{position:fixed;right:16px;top:64px;z-index:90;display:flex;align-items:center;gap:9px;' +
      'padding:8px 12px;border-radius:10px;background:rgba(14,20,30,.92);border:1px solid rgba(130,170,220,.3);' +
      'color:#eaf1f8;box-shadow:0 8px 24px rgba(0,0,0,.45);}' +
    '#storyClock svg{width:54px;height:54px;display:block;}' +
    '#storyClock #storyTime{font:700 15px/1 system-ui,"Microsoft YaHei",sans-serif;letter-spacing:1px;}' +
    '#storyExit{padding:6px 12px;border-radius:7px;border:1px solid rgba(150,185,230,.35);' +
      'background:rgba(40,54,72,.95);color:#dfe9f6;cursor:pointer;font:600 12px/1 "Microsoft YaHei",system-ui;}';
  document.head.appendChild(style);
  document.documentElement.classList.add('story-night');

  var bar = document.createElement('div');
  bar.id = 'storyBar';
  bar.innerHTML = '<b>校园故事 · 16 号楼</b>' +
    '<button id="storyExit" type="button">退出剧情</button>';
  document.body.appendChild(bar);

  var clockBox = document.createElement('div');
  clockBox.id = 'storyClock';
  clockBox.innerHTML = '<svg viewBox="0 0 100 100" aria-hidden="true">' +
    '<circle cx="50" cy="50" r="46" fill="rgba(10,16,24,.92)" stroke="rgba(150,185,220,.4)" stroke-width="2"/>' +
    '<line id="sHour" x1="50" y1="50" x2="50" y2="29" stroke="#e8eef6" stroke-width="5" stroke-linecap="round"/>' +
    '<line id="sMin" x1="50" y1="50" x2="50" y2="19" stroke="#8fb6e6" stroke-width="3" stroke-linecap="round"/>' +
    '<circle cx="50" cy="50" r="3" fill="#ffd76e"/></svg>' +
    '<span id="storyTime">23:00</span>';
  document.body.appendChild(clockBox);

  /* 和宿舍共用同一个开始时间：23:00 → 06:00，现实 10 分钟 */
  var CK = 'dormStoryStart';
  try { if (!localStorage.getItem(CK)) localStorage.setItem(CK, String(Date.now())); } catch (e) { }
  // 计算剧情内当前时刻（23:00→06:00 对应现实 10 分钟）
  function storyClockMinutes() {
    var t0 = 0;
    try { t0 = +localStorage.getItem(CK) || 0; } catch (e) { }
    if (!t0) return 23 * 60;
    var sec = Math.max(0, (Date.now() - t0) / 1000);
    return Math.min(23 * 60 + (sec / 600) * 420, 23 * 60 + 420);
  }
  // 刷新剧情时钟的数字与表针角度
  function updateStoryClock() {
    var v = storyClockMinutes();
    var h = Math.floor(v / 60) % 24, m = Math.floor(v % 60);
    var el = document.getElementById('storyTime');
    if (el) el.textContent = ('0' + h).slice(-2) + ':' + ('0' + m).slice(-2);
    var hh = document.getElementById('sHour'), mm = document.getElementById('sMin');
    if (hh) hh.setAttribute('transform', 'rotate(' + ((h % 12) * 30 + m * 0.5) + ' 50 50)');
    if (mm) mm.setAttribute('transform', 'rotate(' + (m * 6) + ' 50 50)');
  }
  var clockTimer = setInterval(updateStoryClock, 500);
  updateStoryClock();

  // 计算 16 号楼南侧一个可站立的出生点（带碰撞与边界校验）
  function storySpot() {
    if (typeof CAMPUS === 'undefined' || typeof zoneRect !== 'function') return null;
    var zone = null;
    for (var i = 0; i < CAMPUS.length; i++) if (CAMPUS[i][0] === '16宿舍楼') { zone = CAMPUS[i]; break; }
    if (!zone) return null;
    var r = zoneRect(zone), cx = r.x + r.w / 2, y0 = r.y + r.h, spot = null;
    var dys = [24, 40, 56, 74, 96], dxs = [0, 26, -26, 52, -52, 84, -84];
    for (var di = 0; di < dys.length && !spot; di++)
      for (var xi = 0; xi < dxs.length; xi++) {
        var x = cx + dxs[xi], y = y0 + dys[di];
        if ((typeof blocked !== 'function' || !blocked(x, y)) &&
            (typeof canWalk !== 'function' || canWalk(x, y))) { spot = { x: x, y: y }; break; }
      }
    return spot;
  }

  var spawned = false;
  // 把玩家传送到剧情出生点并切到 story 场景（可反复调用直到成功）
  function trySpawn() {
    if (spawned) return true;
    if (!window.MP || !MP.connected) return false;
    if (typeof player === 'undefined') return false;
    var spot = storySpot();
    if (!spot) return false;
    player.x = spot.x; player.y = spot.y;
    MP.changeScene('story', spot.x, spot.y);
    spawned = true;
    return true;
  }

  // 每 250ms 尝试一次传送，成功后停止轮询
  var timer = setInterval(function () { if (trySpawn()) clearInterval(timer); }, 250);

  // 「退出剧情」按钮：清理剧情资源、切回联机场景并回到大厅入口
  document.getElementById('storyExit').onclick = function () {
    clearInterval(timer);
    clearInterval(clockTimer);
    try { localStorage.removeItem(CK); } catch (e) { }
    /* ⭐ 把剧情自己造的东西拆干净（2026-11-26「退出剧情回主页非常卡」）：
       ① 问号定时器 + 问号按钮（__storyQuestStop）
       ② 3D 摸黑逸夫楼 iframe：先 __storyStop 丢 WebGL，再摘 DOM
       ③ 地图停帧标志（不开回来地图就一直是冻的，还会被误当"卡"）
       ④ STORY_DARK：退出后躲猫猫公告栏等要恢复可用 */
    try { window.__storyQuestStop && window.__storyQuestStop(); } catch (e) { }
    try { window.__storyClose3D && window.__storyClose3D(); } catch (e) { }
    window.STORY_PAUSE_MAP = false;
    window.STORY_DARK = false;
    /* 退出＝回到当前联机地图：场景切回 out，玩家留在原地，不清 peers、不刷新页面。 */
    if (window.MP && MP.changeScene && typeof player !== 'undefined')
      MP.changeScene('out', player.x, player.y);
    document.documentElement.classList.remove('story-night');
    bar.remove();
    clockBox.remove();
    /* ⚠️ 必须把 URL 里的 story / night 摘掉：地图的 forcedNight() 每次都读
       location.search，参数留着的话，退出后整张地图还是夜晚、路灯全亮 ——
       这正是"亮度和路灯跟联机地图不同步"的原因。
       用 replaceState 不刷新页面：位置、socket、场景都保留，下一帧渲染就会
       按真实时间重新算 dayFactor / lampFactor。 */
    /* ⭐ 2026-11-26：退出剧情直接回联机大厅。
       剧情模式是**单机启动**的（`?story=1` 分支不连 WebSocket），在本页摘掉参数
       只会停在单人模式，还得手动再登录一次。这里改成回到干净入口：token 在
       localStorage 里，重载后会自动登录进联机大厅，不需要重新输密码。
       地图页现在是 nginx 直出 + ETag，重载基本是 304，很快。 */
    try {
      var u = new URL(location.href);
      u.searchParams.delete('story');
      u.searchParams.delete('night');
      history.replaceState(null, '', u.pathname + u.search + u.hash);
    } catch (e) { }
    setTimeout(function () { location.replace('/'); }, 60);
  };
})();
/* ===== 剧情 · 保安室问号与老丁对话（?story=1） ===== */
/* ================================================================
   剧情 · 保安室（2026-11-25）
   - ?story=1：老丁固定在保安室门口站岗，头顶「?」可点；
   - 对话 → 开启牌局（/ddz3d/?story=guard）→ 赢回来 ?story=1&guardWin=1；
   - 回来点「查阅记录」，看完点「放回」。
   ================================================================ */
(function () {
  if (!/[?&]story=1\b/.test(location.search)) return;
  var GUARD_POS = { x: 1750, y: 2350 };   // 保安厅北侧空地（南侧贴围墙不可走，原 2455 被楼挡住）

  // 在屏幕底部弹一条 6 秒后自动消失的剧情提示
  function showTip(text) {
    var t = document.createElement('div');
    t.className = 'story-tip';
    t.textContent = text;
    t.style.cssText = 'position:fixed;left:50%;bottom:28px;transform:translateX(-50%);z-index:98;background:rgba(14,20,30,.92);border:1px solid rgba(130,170,220,.35);color:#dfe9f6;padding:8px 14px;border-radius:8px;font:13px system-ui;box-shadow:0 6px 20px rgba(0,0,0,.4)';
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 6000);
  }
  // 把老丁固定到保安室门口站岗（等地图对象就绪后执行）
  function initGuard() {
    if (typeof GUARD === 'undefined' || typeof player === 'undefined') { setTimeout(initGuard, 300); return; }
    window.GUARD_FIXED = true;
    GUARD.x = GUARD_POS.x; GUARD.y = GUARD_POS.y; GUARD.dir = 'down';
    GUARD.path = null; GUARD.summoned = false; GUARD.step = 0;
    showTip('去南门保安室找老丁 · 头上有问号');
  }
  initGuard();

  /* 剧情标记：视野内 = 钉在头顶的金圈问号；视野外 = 贴边箭头。
     两个形态共用一个按钮，点哪个都打开对话。 */
  var quest = document.createElement('button');
  quest.id = 'storyQuest'; quest.type = 'button'; quest.title = '和老丁说话';
  quest.innerHTML =
    '<span class="sq-bob"><span class="sq-mark">?</span></span>' +
    '<span class="sq-arrow"><svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M9 4.6 L18.2 12 L9 19.4"/></svg></span>' +
    '<span class="sq-ring"></span>';
  quest.style.cssText = 'position:fixed;z-index:96;padding:0;border:0;background:transparent;' +
    'cursor:pointer;display:none';
  document.body.appendChild(quest);
  var questArr = quest.querySelector('.sq-arrow'), questMark = quest.querySelector('.sq-mark');
  var questIsOffscreen = false;

  var qstyle = document.createElement('style');
  qstyle.textContent =
    '#storyQuest{--sq:#ffd76e;--sqb:rgba(28,22,12,.94);width:36px;height:36px;transform:translate(-50%,-100%);}' +
    '#storyQuest .sq-bob{position:absolute;left:50%;bottom:2px;transform:translateX(-50%);display:block;' +
      'animation:sqBob 1.1s ease-in-out infinite alternate;}' +
    '#storyQuest .sq-mark{display:flex;align-items:center;justify-content:center;width:30px;height:30px;' +
      'border-radius:50%;border:2px solid var(--sq);background:var(--sqb);color:var(--sq);' +
      'font:700 19px/1 "Microsoft YaHei",system-ui;' +
      'box-shadow:0 0 0 3px rgba(255,215,110,.12),0 4px 14px rgba(0,0,0,.55);}' +
    '#storyQuest .sq-bob::after{content:"";position:absolute;left:50%;top:100%;transform:translateX(-50%);' +
      'border:6px solid transparent;border-top-color:var(--sq);filter:drop-shadow(0 2px 2px rgba(0,0,0,.4));}' +
    '#storyQuest .sq-arrow{display:none;position:absolute;left:50%;top:50%;width:24px;height:24px;' +
      'filter:drop-shadow(0 2px 3px rgba(0,0,0,.55));transform-origin:50% 55%;}' +
    '#storyQuest .sq-arrow svg{display:block;width:100%;height:100%;}' +
    '#storyQuest .sq-arrow path{fill:none;stroke:var(--sq);stroke-width:3.4;stroke-linecap:round;stroke-linejoin:round;}' +
    '#storyQuest .sq-ring{position:absolute;inset:0;border-radius:50%;display:none;' +
      'border:2px solid rgba(255,215,110,.55);animation:sqRing 1.5s ease-out infinite;}' +
    '#storyQuest.sq-edge{width:54px;height:54px;border-radius:50%;background:rgba(14,20,30,.78);' +
      'border:1.5px solid rgba(255,215,110,.55);transform:translate(-50%,-50%);' +
      'box-shadow:0 6px 20px rgba(0,0,0,.5),inset 0 0 18px rgba(255,215,110,.06);}' +
    '#storyQuest.sq-edge .sq-bob{display:none;}' +
    '#storyQuest.sq-edge .sq-arrow{display:block;animation:sqPulse 1.4s ease-in-out infinite;}' +
    '#storyQuest.sq-edge .sq-ring{display:block;}' +
    '@keyframes sqBob{from{transform:translate(-50%,0)}to{transform:translate(-50%,-7px)}}' +
    '@keyframes sqRing{0%{transform:scale(.72);opacity:.9}100%{transform:scale(1.18);opacity:0}}' +
    '@keyframes sqPulse{0%,100%{opacity:.82}50%{opacity:1}}';
  document.head.appendChild(qstyle);

  /* 对话框 / 记录本 / 牌局开着时，问号先收起来；关了自动回来。 */
  var talkOpen = false;
  var activeOverlay = null;             // 当前剧情遮罩（Esc 统一关它）

  // 取地图画布的屏幕位置与尺寸
  function canvasRect() {
    var cv = document.querySelector('#wrap canvas') || document.querySelector('canvas');
    return cv ? cv.getBoundingClientRect() : null;
  }
  // 每 160ms 更新问号标记：画面内钉在老丁头顶，画面外变成贴边箭头
  function placeQuest() {
    if (typeof GUARD === 'undefined' || typeof player === 'undefined' || !window.GUARD_FIXED || talkOpen) {
      quest.style.display = 'none'; return;
    }
    /* 记录已经放回 = 老丁这条线的对话完成了，问号收起来。 */
    var _done = false;
    try { _done = !!(window.Story && Story.state && Story.state.flags && Story.state.flags.recordRead); } catch (e) { }
    if (_done) { quest.style.display = 'none'; return; }
    var r = canvasRect(); if (!r) { quest.style.display = 'none'; return; }
    /* ⚠ 定位必须用**地图真实相机**，不能用「玩家是画布中心」：
       相机在世界边缘会被夹住（16 号楼在北缘、保安室在南缘都会夹），
       按玩家算的话问号会偏出老丁头顶几十到几百像素。
       `CAMG` 是地图 render() 每帧写进来的相机左上角；拿不到再退回 `cam`。 */
    var cv = document.querySelector('#wrap canvas') || document.querySelector('canvas');
    var viewW = (typeof VIEW_W !== 'undefined') ? VIEW_W : 480;
    var viewH = (typeof VIEW_H !== 'undefined') ? VIEW_H : 270;
    var cs = (cv && r.width ? r.width / viewW : 1) || 1;      // 画布 CSS 缩放
    var z = (typeof zoom !== 'undefined') ? zoom : 1;
    var camX = (typeof CAMG !== 'undefined' && CAMG) ? CAMG.x
      : ((typeof cam !== 'undefined' && cam) ? cam.x : player.x - viewW / 2);
    var camY = (typeof CAMG !== 'undefined' && CAMG) ? CAMG.y
      : ((typeof cam !== 'undefined' && cam) ? cam.y : player.y - viewH / 2);
    var headH = (typeof CH_H !== 'undefined') ? CH_H : 40;
    var k = z * cs;
    var sx = r.left + (GUARD.x - camX) * k;                  // 头顶（世界点）
    var sy = r.top + (GUARD.y - headH - camY) * k;
    var fx = r.left + (GUARD.x - camX) * k;                  // 脚点
    var fy = r.top + (GUARD.y - camY) * k;
    /* 人是不是还在画面里：用精灵包围盒和画布相交，而不是只看头顶一个点。
       这样只露半个身子时仍算「在画面里」，不会提前变成箭头。 */
    var halfW = 15 * k;
    var visible = (fx + halfW > r.left + 2) && (fx - halfW < r.right - 2) &&
                  (fy > r.top + 2) && (sy < r.bottom - 2);
    if (visible) {
      questIsOffscreen = false;
      /* 钉在头顶：位置夹进画布，保证贴边时也看得见。 */
      var qx = Math.max(r.left + 22, Math.min(r.right - 22, sx));
      /* 纵向按**窗口**夹，不按画布夹：画布上面是 letterbox 空白，
         问号完全可以浮在那条空白里，钉在头顶才重要。 */
      var qy = Math.max(44, Math.min(window.innerHeight - 6, sy));
      quest.className = '';
      quest.style.left = qx + 'px';
      quest.style.top = qy + 'px';
      quest.title = '和老丁说话';
    } else {
      questIsOffscreen = true;
      /* 不在画面里：贴在画布边缘的安全区，箭头指向老丁。 */
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var ux = sx - cx, uy = sy - cy, d = Math.hypot(ux, uy) || 1;
      ux /= d; uy /= d;
      var hw = Math.max(30, r.width / 2 - 46), hh = Math.max(30, r.height / 2 - 46);
      var t = Math.min(ux ? hw / Math.abs(ux) : 1e9, uy ? hh / Math.abs(uy) : 1e9);
      var bx = cx + ux * t, by = cy + uy * t;
      var ang = Math.atan2(uy, ux) * 180 / Math.PI;          // 箭头默认朝右（chevron）
      quest.className = 'sq-edge';
      quest.style.left = bx + 'px';
      quest.style.top = by + 'px';
      questArr.style.transform = 'translate(-50%,-50%) rotate(' + ang.toFixed(1) + 'deg)';
      quest.title = '老丁在画面外 · 箭头只用于指引';
    }
    quest.style.display = 'block';
  }
  /* 160ms 而不是 120ms：每拍一次 getBoundingClientRect + 读 zoom/GUARD，
     这个价不值当更密；人眼看不出 40ms 的差别。
     同时留一个清理钩子：退出剧情时把它停掉、把问号摘掉 —— 不停的话，
     「回主页」以后这拍子还在，每 0.16 秒打断一次主循环。 */
  var questTimer = setInterval(placeQuest, 160);
  // 清理钩子：停掉问号定时器、移除问号并关闭对话框与牌局
  window.__storyQuestStop = function () {
    try { clearInterval(questTimer); } catch (e) { }
    try { quest.remove(); } catch (e) { }
    try { closeTalk(); } catch (e) { }
    try { if (playFrame) { playFrame.remove(); playFrame = null; } } catch (e) { }
  };

  var shade = null;
  // 关闭当前剧情对话/遮罩并复位状态
  function closeTalk() {
    try { if (window.StoryUI && StoryUI.close) StoryUI.close('cancel'); } catch (e) { }
    talkOpen = false; activeOverlay = null;
    if (shade) { shade.remove(); shade = null; }
  }
  var playFrame = null;
  // 打开斗地主牌局 iframe，并监听赢牌/退出的消息
  function openPlayFrame(nick) {
    closeTalk();
    try { if (window.StoryUI && StoryUI.hideChapterCard) StoryUI.hideChapterCard(); } catch (e) { }
    talkOpen = true;                        // 牌局开着，问号先收起来
    if (playFrame) { playFrame.remove(); playFrame = null; }
    playFrame = document.createElement('iframe');
    playFrame.src = '/ddz3d/?story=guard&v=20261126-story1&name=' + encodeURIComponent(nick);
    playFrame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:140;background:#0c0d0e';
    document.body.appendChild(playFrame);
    activeOverlay = playFrame;
    // 监听牌局 iframe 的消息：赢牌后直接看记录，退出则收起
    function onMsg(e) {
      if (e.origin !== location.origin) return;
      if (e.data === 'story-guard-win') {
        window.removeEventListener('message', onMsg);
        if (playFrame) { playFrame.remove(); playFrame = null; }
        activeOverlay = null;
        openTalk('record');                 // 地图不用重新加载，牌局一关直接看记录
      } else if (e.data === 'story-guard-quit') {
        window.removeEventListener('message', onMsg);
        if (playFrame) { playFrame.remove(); playFrame = null; }
        talkOpen = false; activeOverlay = null;
      }
    }
    window.addEventListener('message', onMsg);
  }
  /* ===== 保安室记录本 ===== */
  /* ---- 保安室记录本：借宿舍笔记本的做法，纸面更大、页数更多 ---- */
  var RECORD_PAGES = [
    { h: '值班交接 · 11 月 19 日 22:00', b: '白班：王建国（08:00-22:00）\n夜班：丁守义（22:00-06:00）\n接班时设备清点：\n  对讲机 2 台（电量满，频道 3）\n  强光手电 2 支（备用电池各 2 节）\n  门禁卡 1 张（南门备用）\n  雨衣 2 件、反光背心 2 件\n钥匙经手：东门、南门、教学楼 A/B 座、图书馆侧门\n交接事项：\n  1. 南门路灯 3 号接触不良，已报修\n  2. 图书馆侧门锁芯发涩，明早处理\n  3. 夜间有雾，西围墙一带加强巡查\n签名：王建国 → 丁守义' },
    { h: '门禁登记 · 11 月 19 日夜', b: '22:10  学生 3 人由东门入（晚归，登记姓名）\n22:25  学生 2 人由南门入（晚归）\n22:40  学生 1 人由南门入（晚归）\n22:52  教学楼 A 座熄灯\n23:05  教学楼 B 座最后一人离楼\n23:20  图书馆闭馆检查完毕\n23:40  巡查：东门、南门、北围墙一圈正常\n00:15  巡查：西围墙正常，无翻越痕迹\n00:30  巡查：东门、南门正常\n02:10  巡查：教学楼 A/B 门窗关闭\n04:20  巡查：南门正常\n05:50  保洁 2 人由东门入（登记）\n06:00  交接班' },
    { h: '访客登记 · 11 月 20 日', b: '09:20  外校交流团 6 人\n        单位：市一中\n        事由：教学交流\n        陪同：教务处 李老师\n        证件：已核对，登记 6 人\n14:00  快递员 2 人\n        单位：东门驿站\n        事由：送件\n        去向：东门驿站\n16:30  维修公司 1 人\n        单位：市政照明\n        事由：修南门路灯\n        证件：工作证，已登记\n18:40  家长 1 人\n        事由：接学生\n        登记后由学生本人带入\n21:00  访客全部离校，登记齐全' },
    { h: '车辆登记 · 11 月 20 日', b: '07:40  教职工车 12 辆（东门入）\n08:05  教职工车 3 辆（南门入）\n10:15  送货车 1 辆（食堂）\n        车牌已登记，司机 1 人\n11:30  送货车离校\n12:10  教职工车 2 辆（外出）\n13:00  教职工车 1 辆（返回）\n15:20  维修工程车 1 辆（南门入）\n        事由：照明维修\n16:40  维修工程车离校\n17:30  教职工车陆续离校\n18:00  东门道闸关闭\n21:20  校内车辆清点：无滞留\n备注：南门道闸 18:10 出现一次抬杆失败，复位后正常' },
    { h: '夜间巡查 · 11 月 20 日 23:00', b: '23:00  东门：锁闭正常，道闸落杆\n23:02  南门：锁闭正常，路灯 3 号仍闪\n23:06  教学楼 A 座：门窗关闭，无灯光\n23:09  教学楼 B 座：后门锁闭，走廊无灯\n23:12  图书馆：闭馆，侧门锁闭\n23:18  宿舍区：16 号楼东侧路灯闪烁\n23:21  宿舍区：15 号楼正常\n23:25  西围墙：一处围栏松动（已记录）\n23:30  北围墙：正常\n23:35  东门登记 1 人（自称体育场检修）\n23:40  接到教务处电话：试卷清点缺 3 份\n23:45  复查 16 号楼 302 室：门锁完好\n23:50  调取东门登记：检修人员未离校登记\n23:55  上报保卫处值班室' },
    { h: '失物登记 · 11 月 20 日 23:40', b: '登记编号：SW-2026-1120-03\n地点：16 号楼 302 室\n失主：教务处（代）\n失物：高数月考试卷（A 卷）共 3 份\n      牛皮纸袋封装，封口有骑缝章\n        1 份为打印稿\n        2 份为样卷\n拾获：无\n发现时间：23:38（清点作业时）\n登记人：丁守义\n补充（11-18 报失，同室）：\n  报失人：冯国臣（数学组）\n  失物：办公室钥匙 1 串（3 把）\n        牛皮档案袋 1 个（内装试卷说明）\n  报失时间：11-18 21:10\n  处理：已登记，未找回\n  备注：钥匙牌写“302”\n备注：\n  1. 该时段监控死角，门禁无进出记录\n  2. 302 室门锁完好，窗户从内侧锁闭\n  3. 同楼层其他房间无异常\n移交：待查，已报教务处' },
    { h: '监控死角说明', b: '1. 16 号楼西侧楼道\n   摄像头 2 年前损坏，线路老化\n   报修 3 次，未更换\n2. 教学楼 B 座后门\n   夜间无照明，监控角度偏\n3. 田径场西看台\n   监控仅覆盖南侧入口\n   看台下方器材室为盲区\n4. 南门西侧围墙\n   行道树遮挡，冬季落叶后略好\n5. 图书馆北侧连廊\n   灯光不足，夜间画面噪点多\n以上位置已列入明年改造计划\n保卫处意见：重点时段加派人工巡查' },
    { h: '拾获物品清单', b: '11-12  校园卡 1 张（已归还，1 号宿舍）\n11-13  钥匙串 1 串（无人认领，值班室）\n11-14  水杯 1 个（已归还）\n11-15  雨伞 1 把（暂存）\n11-16  耳机 1 副（已归还）\n11-17  雨伞 1 把（暂存）\n11-18  钥匙串 1 串（无人认领）\n11-19  钥匙串 1 串（3 把，钥匙牌“302”）\n        疑为冯国臣老师 11-18 报失的钥匙\n        暂存值班室，待认领\n11-20  牛皮纸袋 1 个（田径场，下午）\n        拾获人：田径队学生（未登记姓名）\n        未上交值班室，据说还在学生手里\n暂存物品合计：雨伞 2 把、钥匙串 3 串\n（田径场牛皮纸袋未上交，另记）\n认领方式：凭学生证到南门保安室\n保管期限：30 天，逾期移交后勤' },
    { h: '紧急事件记录', b: '本月：无\n上月：\n  10-28  消防演练一次（教学楼 B 座）\n        参加：保卫处、宿管、学生代表\n        用时：18 分钟，全员撤离\n  10-15  夜间停电 1 次（20 分钟）\n        发电机启动正常\n        电梯困人 0 起\n处置流程：\n  1. 先报保卫处值班室\n  2. 视情况报 110 / 119 / 120\n  3. 封控现场，保留监控\n对讲机频道：3 频道（紧急时切 1 频道）' },
    { h: '体育场器材借用 · 11 月', b: '11-16  田径场射灯 2 盏（体育部 张老师）\n        归还：11-19，完好\n11-18  手推车 1 辆（体育部 张老师）\n        归还：未还\n11-18  西看台钥匙 1 把（体育部 张老师）\n        归还：未还\n11-19  射灯归还，登记签字\n11-20  体育部来电：周六有测试赛\n备注：\n  1. 手推车、钥匙仍在外借\n  2. 西看台照明故障，暂不开放\n  3. 器材室钥匙仅体育部持有\n  4. 借用一律登记，夜间不借出' },
    { h: '维修记录 · 11 月', b: '11-05  东门道闸：感应迟钝，已调\n11-08  教学楼 A 座：走廊灯 2 盏更换\n11-12  南门路灯 3 号：接触不良\n11-14  图书馆侧门：锁芯润滑\n11-16  田径场西看台：照明故障\n11-18  16 号楼东侧路灯：闪烁\n11-19  宿舍区：热水器检修（后勤）\n11-20  维修公司到场：仅修南门路灯\n        西看台照明未修（配件缺）\n11-20  南门道闸：一次抬杆失败，已复位\n待修：西看台照明、16 号楼路灯、西围墙围栏' },
    { h: '门禁异常 · 11 月 20 日 23:35', b: '23:35  东门登记 1 人\n        自称：体育场检修\n        证件：工作证（未留复印件）\n        去向：田径场方向\n        同行：无\n23:50  复查东门登记本：无离校记录\n23:55  电话体育部值班：\n        答复：当晚无检修安排\n00:05  巡查田径场：\n        东侧入口正常\n        西看台方向有手电光（距离远）\n00:20  保卫处指示：\n        1. 封闭田径场西侧通道\n        2. 调取周边监控\n        3. 天亮后核查器材室\n备注：该人员身高约 1.75 米，深色外套，背双肩包' },
    { h: '值班电话记录', b: '11-19 21:10  教务处：明早检查卫生\n11-19 22:30  宿管：16 号楼 302 灯未关\n11-20 08:30  体育部：借用射灯\n11-20 09:05  后勤：维修车到场时间\n11-20 15:00  维修公司：确认到场\n11-20 16:20  教务处：试卷清点提醒\n11-20 23:50  教务处：试卷缺 3 份\n11-21 00:10  保卫处：要求书面报告\n11-21 00:30  体育部：确认无检修安排\n备注：所有来电均有记录，重要事项已上报' },
    { h: '天气与设施', b: '11-19  阴，夜间小雨\n        气温 9~14℃，东北风 2 级\n11-20  多云转晴，夜间有雾\n        气温 8~16℃，静风\n        能见度：23:00 后不足 200 米\n设施检查：\n  东门道闸：正常\n  南门道闸：正常（一次故障已复位）\n  围墙：西侧一处松动，已临时加固\n  路灯：南门 3 号、16 号楼东侧故障\n  监控：16 号楼西侧楼道盲区\n备注：雾天巡查加倍，重点西围墙' },
    { h: '投诉与建议', b: '11-16  学生反映：夜间田径场有人活动\n        处理：加派夜巡，未见异常\n11-17  学生反映：西围墙附近有陌生人\n        处理：巡查，未发现\n11-18  教职工反映：南门路灯太暗\n        处理：已报修\n11-19  学生反映：16 号楼楼道灯坏\n        处理：已报后勤\n11-20  无\n建议汇总：\n  1. 西看台加装监控\n  2. 西围墙补装照明\n  3. 夜间田径场封闭管理\n以上建议已提交保卫处' },
    { h: '试卷移交记录', b: '11-20 23:50  教务处来电：\n        高数月考试卷（A 卷）清点缺 3 份\n        要求协助查找\n11-21 00:05  保卫处值班室：\n        调取东门登记\n        核查 16 号楼 302 室\n11-21 00:20  结论：\n        当晚 23:35 自称检修人员\n        去向田径场，未离校登记\n        体育部确认无检修安排\n11-21 00:30  建议：\n        1. 天亮后核查田径场西看台器材室\n        2. 调取器材借用记录\n        3. 询问体育部钥匙持有人\n11-21 00:40  冯国臣（数学组）来电：\n        确认卷子由其保管\n        11-18 丢过钥匙和档案袋\n        要求调取 16 号楼西侧监控\n移交人：丁守义\n接收人：保卫处 值班室' },
    { h: '交接班签名', b: '11-19 22:00  王建国 → 丁守义\n11-20 06:00  丁守义 → 王建国\n11-20 22:00  王建国 → 丁守义\n11-21 06:00  丁守义 → 王建国\n每一班交接内容：\n  设备清点：齐全\n  钥匙清点：齐全\n  巡查记录：已填\n  异常事项：已交接\n签名：\n  王建国（手写）\n  丁守义（手写）\n备注：试卷一事已口头交接，书面报告待补' },
    { h: '末页 · 值班员留言', b: '这几天总觉得田径场那边不对劲。\n西看台的灯坏了半个月，晚上却偶尔亮一下。\n我夜里巡到东侧入口，能看见西看台有光。\n走过去，光就灭了。\n器材室的门锁上个月换过，钥匙只有体育部有。\n手推车借出去一直没还，也没人催。\n要是有人来查卷子的事——\n先去田径场西看台看看，别一个人去。\n带上手电，和对讲机。\n                            —— 丁守义' }
  ];
  /* 每页的「我心里」——不是原文复述，而是玩家看到这一页后抓到的重点。
     放在记录本底部，翻页时淡入，方便不想逐字读原文的玩家快速跟线索。 */
  var RECORD_THOUGHTS = [
    '夜班交接……对讲机、强光手电、门禁卡都点过。南门还有一张备用卡。老丁把家底都写在这儿了。',
    '一整夜的门禁都正常，没有外人进出记录。那卷子是怎么从 302 消失的？',
    '白天访客不少，但都登记了。维修公司是来修南门路灯的——和西看台没关系。',
    '维修工程车 15:20 进、16:40 出，时间对得上。可 18:10 道闸抬杆失败过一次……会不会有人借这个空档？',
    '23:35 那个自称体育场检修的人，没有离校记录。体育部后来说当晚根本没安排检修。',
    '关键一页：卷子是在 302 丢的，冯老师的钥匙牌也写着 302。门锁完好、窗户内锁——像是有钥匙的人干的。可失物登记只写了 3 份……等等，如果是冯老师自己把卷子挪去教室，302 当然找不到。',
    '西看台下面是器材室，正好是监控盲区。老丁前面提过，西看台的灯坏了半个月。',
    '11-19 那串 302 钥匙还没认领。11-20 下午田径场又有人捡到一个牛皮纸袋，没交到值班室——是田径队的学生。先去操场问问。',
    '这条暂时用不上，但记住对讲机是 3 频道。老丁最后留言也让我带对讲机。',
    '西看台钥匙和手推车都借出去了，还没还。体育部张老师……他为什么一直不还？',
    '西看台的灯坏了半个月，维修公司却没修。可老丁说夜里偶尔会亮一下……那光是谁开的？',
    '身高 1.75、深色外套、双肩包。00:05 西看台有手电光。这个人现在可能还在田径场。',
    '11-19 晚上 302 的灯没关。那时候卷子还在吗？宿管为什么记得这么清楚？',
    '那晚有雾，能见度不到 200 米。难怪监控和巡逻都没看清西看台的人。',
    '不止一个人觉得田径场晚上有人。学生的反映、老丁的留言，都指向西看台。',
    '冯老师自己也知道钥匙和档案袋丢了。他要求调 16 号楼西侧监控——可那里正好是盲区。移交记录没提卷子被偷，只说他确认卷子由他保管……他会不会把卷子挪到逸夫楼教室了？',
    '交接班签名齐全，说明不是内部人顺手拿的。那串 302 钥匙，可能还在值班室。',
    '老丁的留言：西看台、器材室、手电、对讲机。他不敢明说，但已经把我该去的地方写出来了。不过西看台先放一放——今天下午有人在田径场捡到个牛皮纸袋，先去找那个人。'
  ];
  var selectedPages = [0, 4, 5, 7, 15];
  RECORD_PAGES = selectedPages.map(function (i) { return RECORD_PAGES[i]; });
  RECORD_THOUGHTS = selectedPages.map(function (i) { return RECORD_THOUGHTS[i]; });
  var recordExitThought = '还不知道试卷去了哪儿。不过田径队的阿凯在操场捡到了一个牛皮纸袋。我先去跑道边找他，问问那个袋子后来去了哪儿。';
  // 打开保安室记录本：分页展示值班记录，翻页时插入心理活动，可放回推进剧情
  function openRecordBook() {
    closeTalk();
    try { if (window.StoryUI && StoryUI.hideChapterCard) StoryUI.hideChapterCard(); } catch (e) { }
    if (!document.getElementById('storyRecordMobileStyle')) {
      var mobileStyle = document.createElement('style');
      mobileStyle.id = 'storyRecordMobileStyle';
      mobileStyle.textContent = '@media(max-width:700px){' +
        '#storyRecordWrap{padding:8px!important;box-sizing:border-box}' +
        '#storyRecordPaper{width:100%!important;height:calc(100dvh - 16px)!important}' +
        '#storyRecordPaper #recBody{padding:12px 14px!important;font-size:14px!important;line-height:1.75!important}' +
        '#storyRecordPaper>div:first-child{padding:10px 12px 6px!important}' +
        '#storyRecordPaper>div:last-child{padding:8px!important;gap:5px!important;flex-wrap:wrap}' +
        '#storyRecordPaper button{min-height:44px!important;padding:6px 9px!important;font-size:12px}' +
        '#storyRecordPaper #recPos{display:none}' +
        '}';
      document.head.appendChild(mobileStyle);
    }
    talkOpen = true;                        // 记录本开着，问号先收起来
    var idx = 0;
    var wrap = document.createElement('div');
    wrap.id = 'storyRecordWrap';
    wrap.style.cssText = 'position:fixed;inset:0;z-index:130;background:rgba(6,10,16,.72);display:flex;align-items:center;justify-content:center;padding:16px';
    var paper = document.createElement('div');
    paper.id = 'storyRecordPaper';
    paper.style.cssText = 'width:min(780px,96vw);height:min(86vh,800px);background:#f6efdc;color:#2b2b2b;border-radius:6px;box-shadow:0 18px 50px rgba(0,0,0,.55);display:flex;flex-direction:column;font:16.5px/2.05 "KaiTi","楷体","Microsoft YaHei",serif;overflow:hidden';
    paper.innerHTML = '<div style="display:flex;align-items:baseline;gap:10px;padding:16px 26px 8px;border-bottom:1px solid #d8cba6">' +
      '<b id="recHead" style="font-size:17px"></b><span id="recPage" style="margin-left:auto;color:#8a7a55;font-size:12px"></span></div>' +
      '<div id="recBody" style="flex:1;overflow:auto;padding:16px 34px;white-space:pre-wrap;font-size:16.5px;line-height:2.05;letter-spacing:0.4px"></div>' +
      '<div style="display:flex;align-items:center;gap:10px;padding:12px 26px 16px;border-top:1px solid #d8cba6">' +
      '<button type="button" id="recPrev" style="padding:7px 16px;border:1px solid #b8a77c;background:transparent;border-radius:6px;color:#5a4c2c;cursor:pointer">上一页</button>' +
      '<button type="button" id="recNext" style="padding:7px 16px;border:1px solid #b8a77c;background:transparent;border-radius:6px;color:#5a4c2c;cursor:pointer">下一页</button>' +
      '<span id="recPos" style="color:#8a7a55;font-size:12px"></span>' +
      '<button type="button" id="recBack" style="margin-left:auto;padding:7px 18px;border:0;border-radius:6px;background:#8a6f3a;color:#fff;cursor:pointer">放回记录</button></div>';
    wrap.appendChild(paper); document.body.appendChild(wrap);
    activeOverlay = wrap;
    // 渲染记录本当前页的标题、正文、页码与翻页按钮状态
    function render() {
      var p = RECORD_PAGES[idx];
      paper.querySelector('#recHead').textContent = p.h;
      paper.querySelector('#recBody').textContent = p.b + '\n\n（本页记录人：丁守义　核对人：王建国）' +
        '\n（记录时间：11 月 20 日夜班　交接班前复核）' +
        '\n（如有涂改，以复核签名为准）';
      paper.querySelector('#recPage').textContent = '第 ' + (idx + 1) + ' / ' + RECORD_PAGES.length + ' 页';
      paper.querySelector('#recPos').textContent = (idx + 1) + ' / ' + RECORD_PAGES.length;
      paper.querySelector('#recPrev').disabled = idx === 0;
      paper.querySelector('#recNext').disabled = idx === RECORD_PAGES.length - 1;
      paper.querySelector('#recBody').scrollTop = 0;
    }
    // 先弹一段「心里想」的独白，玩家看完后再执行后续动作
    function thinkThen(thought, onContinue) {
      if (!thought || !window.StoryUI) { onContinue(); return; }
      window.StoryUI.talk([{ who: 'you', tag: '心里想', text: thought }], {
        playerName: '我'
      }).then(function (result) { if (result !== 'cancel') onContinue(); });
    }
    paper.querySelector('#recPrev').onclick = function () { if (idx > 0) { idx--; render(); } };
    paper.querySelector('#recNext').onclick = function () {
      if (idx < RECORD_PAGES.length - 1) thinkThen(RECORD_THOUGHTS[idx], function () { idx++; render(); });
    };
    paper.querySelector('#recBack').onclick = function () {
      thinkThen(recordExitThought, function () {
        wrap.remove();
        talkOpen = false; activeOverlay = null;
        document.dispatchEvent(new Event('story-record-finished'));
        try { var u = new URL(location.href); u.searchParams.delete('guardWin'); history.replaceState(null, '', u.pathname + u.search + u.hash); } catch (e) { }
        showTip('记录已放回架上 · 去操场找阿凯');
      });
    };
    wrap.addEventListener('click', function (e) {
      /* 点空白 = 放回记录（走同一个按钮逻辑，剧情才能推进）。 */
      if (e.target === wrap) paper.querySelector('#recBack').click();
    });
    render();
  }
  // 取当前玩家昵称（用于牌局里的玩家名）
  function talkNick() {
    var nick = '同学';
    try { nick = localStorage.getItem('mpNickname') || nick; } catch (e) { }
    return nick;
  }
  /* 一句对话结束时才把问号放回来；如果用户已经开了下一句，就别抢。 */
  // 对话界面关闭后把问号放回来（若已开下一句则不打扰）
  function releaseTalk() {
    if (!window.StoryUI || !window.StoryUI.isOpen || !window.StoryUI.isOpen()) talkOpen = false;
  }
  // 生成老丁的对话头像（由剧情精灵转换而来）
  function guardPortrait() {
    try {
      if (window.StoryUI && typeof guardSprite !== 'undefined') {
        return window.StoryUI.portraitFromSprite(guardSprite);
      }
    } catch (e) { }
    return null;
  }
  // 构造一句老丁的对话对象（可附带选项等额外字段）
  function guardLine(text, extra) {
    var o = { who: 'npc', name: '保安 · 老丁', tag: '南门保安室 · 深夜', text: text };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }
  // 构造一句「我」的对话对象
  function youLine(text) { return { who: 'you', text: text }; }

  /* 老丁第一次对话：先寒暄，再亮牌，最后把「一局斗地主」作为选择。 */
  // 老丁第一次对话：寒暄后提出打一局斗地主，选择开局则打开牌局
  function openGuardIntro() {
    if (!window.StoryUI) return;
    closeTalk();
    talkOpen = true;
    var nick = talkNick();
    var lines = [
      guardLine('哟，这么晚还在校园里晃？'),
      guardLine('南门这一片归我管。有事说事，没事早点回宿舍。'),
      youLine('老丁，我想查一套卷子的丢失记录。'),
      guardLine('卷子？……高数那套吧。教务处刚打电话来，说清点少了 3 份。'),
      youLine('记录本能让我看看吗？'),
      guardLine('能啊。不过夜班就我和值班员两个人，三缺一——你来得正好。'),
      youLine('所以？'),
      guardLine('想查记录，先跟我和值班员打一局斗地主。赢了随你翻，输了就别提了。'),
      youLine('……就一局？'),
      guardLine('就一局。敢不敢？', {
        choices: [
          { label: '再想想', value: 'cancel' },
          { label: '开局', value: 'play', primary: true }
        ]
      })
    ];
    window.StoryUI.talk(lines, {
      npcPortrait: guardPortrait(),
      npcName: '保安 · 老丁',
      tag: '南门保安室 · 深夜',
      playerName: '我'
    }).then(function (v) {
      releaseTalk();
      if (v !== 'play') return;
      try {
        if (window.Story && Story.state) {
          Story.state.flags.guardStarted = true;
          Story.save();
        }
      } catch (e) { }
      openPlayFrame(nick);
    });
  }

  /* 赢牌之后：老丁把记录本递过来，说完再翻开。 */
  // 赢牌后的对话：老丁递来记录本，说完后翻开记录本
  function openRecordIntro() {
    if (!window.StoryUI) { openRecordBook(); return; }
    closeTalk();
    talkOpen = true;
    var lines = [
      guardLine('可以啊，牌打得不赖。'),
      guardLine('记录在这儿。看完放回架上，一页都不能少——这可是要交班的。'),
      youLine('放心吧，我看完就还。')
    ];
    window.StoryUI.talk(lines, {
      npcPortrait: guardPortrait(),
      npcName: '保安 · 老丁',
      tag: '南门保安室 · 深夜',
      playerName: '我'
    }).then(function (v) {
      releaseTalk();
      if (v === 'cancel') return;
      openRecordBook();
    });
  }

  /* 记录看完以后再找老丁：给一句去操场的方向。 */
  // 记录看完后再找老丁：给一句去操场找人的方向提示
  function openAfterTalk() {
    if (!window.StoryUI) return;
    closeTalk();
    talkOpen = true;
    var lines = [
      guardLine('记录看完了？那串 302 钥匙和西看台，够你跑一趟了。'),
      guardLine('别一个人去。把手电带上。'),
      youLine('知道了。我先去操场找那个捡到卷子的人。')
    ];
    window.StoryUI.talk(lines, {
      npcPortrait: guardPortrait(),
      npcName: '保安 · 老丁',
      tag: '南门保安室 · 深夜',
      playerName: '我'
    }).then(function () { releaseTalk(); });
  }

  // 按剧情进度决定打开哪段老丁对话（初见/看记录/看后）
  function openTalk(kind) {
    if (kind === 'record') { openRecordIntro(); return; }
    var st = null;
    try { st = window.Story && Story.state; } catch (e) { }
    if (st && st.flags && st.flags.recordRead) { openAfterTalk(); return; }
    if (st && st.flags && st.flags.guardWin) { openRecordIntro(); return; }
    openGuardIntro();
  }

  /* Esc 统一关掉当前剧情遮罩（对话框 / 记录本 / 牌局）。
     用 capture + stopImmediatePropagation，免得地图别的 Esc 梯子同时响应。 */
  /* 挂在 document 的捕获段，而不是 window：
     window 上 72/79 段那两个全局 keydown 比本段先注册、且对 Esc 会
     stopImmediatePropagation —— 挂在 window 上根本轮不到。document 捕获
     早于 body 目标、也早于 window 冒泡，能稳定抢到。 */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !activeOverlay) return;
    e.preventDefault(); e.stopImmediatePropagation();
    var el = activeOverlay;
    /* 记录本按 Esc = 「放回记录」，走正常按钮逻辑（推进章节、清 URL），
       不能只是把 DOM 摘掉 —— 否则剧情会卡在保安室章。 */
    var back = el.querySelector && (el.querySelector('#recBack') || el.querySelector('#storyPutBack'));
    if (back) { back.click(); return; }
    try { el.remove(); } catch (err) { }
    if (playFrame === el) playFrame = null;
    if (shade === el) shade = null;
    activeOverlay = null; talkOpen = false;
  }, true);

  // 调试用：返回当前剧情遮罩、对话和牌局的状态快照
  window.__storyQuestDebug = function () {
    return { talkOpen: !!talkOpen, active: !!activeOverlay,
             shade: !!shade, play: !!playFrame,
             activeTag: activeOverlay ? activeOverlay.tagName : '' };
  };
  // 点击问号：在画面外提示跟随箭头，走到老丁身边才打开对话
  quest.onclick = function (e) {
    e.preventDefault(); e.stopPropagation();
    if (questIsOffscreen || quest.classList.contains('sq-edge')) {
      showTip('沿箭头找到老丁；到他身边后再点击头顶问号交谈');
      return;
    }
    if (typeof player === 'undefined' || Math.hypot(player.x - GUARD_POS.x, player.y - GUARD_POS.y) > 110) {
      showTip('走到老丁身边，再点击他头顶的问号交谈');
      return;
    }
    openTalk('intro');
  };
  if (/[?&]guardWin=1\b/.test(location.search)) setTimeout(function () { openTalk('record'); }, 1200);
})();
