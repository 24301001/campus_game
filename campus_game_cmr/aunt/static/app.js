(function () {
  "use strict";

// 小工具：$ 是 document.querySelector 的缩写，按选择器找页面元素。
  const $ = selector => document.querySelector(selector);
  const authScreen = $("#auth-screen");
  const appScreen = $("#app-screen");
  const chatForm = $("#chat-form");
  const messages = $("#messages");
  const chatInput = $("#chat-input");
  const voiceButton = $("#voice-button");
  const voiceStatus = $("#voice-status");
  let recognition = null;
  let voiceActive = false;
  let voiceBase = "";
  let voiceHadError = false;
// 创建食堂二维地图实例；玩家选中档口时回调 selectStall 去加载详情。
  const map = new window.CanteenMap($("#floor-map"), selectStall);
// 整个页面的"状态盒子"：当前用户、食堂目录、选中的食堂/楼层/档口、评分、对话列表、表情等都在这里。
  const state = {
    user: null, catalog: null, canteen: null, floor: null, ratings: {}, selectedStall: null,
    conversations: [], conversationId: null, loadVersion: 0,
    authMode: "login", emotion: "neutral", talkUntil: 0, sending: false
  };

// 小工具：造一个指定标签、class 和文字的新元素并返回。
  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  // 挂进校园地图时网页地址是 /cmr/，所有接口都要补上这个前缀；独立运行时为空串。
  const PREFIX = window.AUNT_PREFIX || "";

  /* 服务端 JSON 把图片与原件链接写成根绝对路径（形如 /static/plan-sources/xxx.png）——
     `plans[].illustration` 与 `sources[].url` 都是。挂在地图 /cmr 下时，不带前缀的
     /static/... 会落到地图根上（既不过代理也找不到文件）而 404，所以在**唯一出口**这里
     集中补一次，六个消费点（楼层图 + 五处链接）一起修好，以后服务端再加同类字段也自动覆盖。
     独立运行时 PREFIX 是空串，原样返回。⚠️ 只动以 /static/ 开头的字符串，其余数据一个字不碰。 */
// 给返回数据里所有以 /static/ 开头的链接补上 PREFIX（嵌在校园地图里时是 /cmr）；独立运行时原样返回。
  function prefixStatic(value) {
    if (!PREFIX) return value;
    if (typeof value === "string") return value.indexOf("/static/") === 0 ? PREFIX + value : value;
    if (Array.isArray(value)) return value.map(prefixStatic);
    if (value && typeof value === "object") {
      for (const key of Object.keys(value)) value[key] = prefixStatic(value[key]);
      return value;
    }
    return value;
  }

// 统一发请求的小弟：带 cookie 请求后端、解析 JSON；非成功状态抛带中文提示和状态码的错误；成功数据补前缀后返回。
  async function api(path, options = {}) {
    const response = await fetch(PREFIX + path, {
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options
    });
    let data;
    try { data = await response.json(); } catch (_) { data = {}; }
    if (!response.ok) {
      const error = new Error(typeof data.detail === "string" ? data.detail : "请求失败，请稍后再试");
      error.status = response.status;
      throw error;
    }
    return prefixStatic(data);
  }

// 在指定的提示位置显示错误文字；message 为空就隐藏提示。
  function setError(node, message) {
    node.textContent = message || "";
    node.hidden = !message;
  }

  /* ⭐ 第四十五轮：撤掉"被地图嵌着时的开机纱幕"（见 index.html 的 <head> 与 styles.css 末尾）。
     ⚠️ `showAuth` **也**必须撤：中途 401 时得露出**真的**登录表单，不能把人冻在纱幕上。 */
// 作用：撤掉"被校园大地图嵌着时的开机纱幕"——去掉 html 上的 aunt-embed 类。
  function unembed() {
    try { document.documentElement.classList.remove("aunt-embed"); } catch (_) {}
  }

// 回到登录界面：停掉语音、松开方向键、清空登录状态，露出登录框并隐藏主界面。
  function showAuth() {
    if (recognition && voiceActive) recognition.abort();
    map.clearControls();
    state.user = null;
    state.conversationId = null;
    state.conversations = [];
    unembed();
    authScreen.hidden = false;
    appScreen.hidden = true;
  }

// 切换聊天框上方阿姨大图的四种表情（neutral 平静 / happy 开心 / thinking 思考 / concerned 关切），同时更新心情文字和读屏标签。
  function showAuntEmotion(value) {
    const emotion = ["neutral", "happy", "thinking", "concerned"].includes(value) ? value : "neutral";
    const labels = {
      neutral: ["正听你说", "食堂阿姨，平静倾听"],
      happy: ["有好消息", "食堂阿姨，开心微笑"],
      thinking: ["让我想想", "食堂阿姨，认真思考"],
      concerned: ["这条还需核对", "食堂阿姨，关切地看着你"]
    };
    const portrait = $("#aunt-portrait");
    portrait.dataset.emotion = emotion;
    portrait.setAttribute("aria-label", labels[emotion][1]);
    $("#aunt-mood").textContent = labels[emotion][0];
  }

// 登录成功后进入主界面：拉食堂目录、评分、对话列表，填食堂下拉框和楼层按钮，打开最近一段对话并显示"小纸条"回顾。
  async function showApp(user) {
    const [catalog, ratings, conversations] = await Promise.all([
      api("/api/canteens"), api("/api/ratings"), api("/api/conversations")
    ]);
    state.user = user;
    $("#current-user").textContent = localStorage.getItem("mpNickname") || user.username;
    unembed();                       // ⭐ 会话到手 ⇒ 撤掉开机的纱幕（正常路径）
    authScreen.hidden = true;
    appScreen.hidden = false;
    state.catalog = catalog;
    state.ratings = ratings;
    state.conversations = conversations;
    $("#catalog-notice").textContent = catalog.notice;
    map.setRatings(ratings);
    const select = $("#canteen-select");
    select.replaceChildren();
    // [QODER-FIX #22] 用户要求“学活一和明湖一换位置”：下拉里明湖排第一，
    // 进门默认就是明湖 1F（1F 平面图 P2）；学活排在它后面，不再抢占首屏。
    for (const canteen of [...catalog.canteens].sort((a, b) => (a.id === "minghu" ? -1 : b.id === "minghu" ? 1 : 0))) {
      const option = element("option", "", canteen.name);
      option.value = canteen.id;
      select.append(option);
    }
    state.canteen = catalog.canteens.find(item => item.id === "minghu") || catalog.canteens[0];
    select.value = state.canteen.id;
    renderFloors();
    renderConversations();
    if (conversations.length) await openConversation(conversations[0].id);
    else await newConversation();
    await showRecap(conversations);
  }

  /* 进门的「小纸条」：上次聊到哪儿、要不要接着聊。
     有历史才出现；点两个按钮之一、或开始打字，就收起来 —— 它只是开场，不挡聊天。 */
// 把时间说成"今天 / 昨天 / 几月几日"，给进门小纸条用。
  function recapWhen(value) {
    const date = new Date(value);
    if (isNaN(date)) return "";
    const now = new Date();
    const sameDay = (a, b) => a.getFullYear() === b.getFullYear() &&
      a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
    if (sameDay(date, now)) return "今天";
    if (sameDay(date, new Date(now.getTime() - 86400000))) return "昨天";
    return (date.getMonth() + 1) + "月" + date.getDate() + "日";
  }

// 拼出进门的"小纸条"：上次什么时候问了什么、一共问过几次；没有历史就隐藏。
  async function showRecap(conversations) {
    const card = $("#recap-card");
    if (!card) return;
    let memory = null;
    try { memory = await api("/api/memory"); } catch (_) { memory = null; }
    state.memory = memory;
    const last = conversations.find(item => item.messageCount > 0) || null;
    state.lastConversation = last;
    const count = memory && memory.count ? memory.count : 0;
    if (!last && !count) { card.hidden = true; return; }
    const parts = [];
    if (last) parts.push("上次（" + recapWhen(last.updatedAt) + "）你问的是「" + last.title + "」");
    if (count) parts.push((parts.length ? "前后" : "你之前") + "一共问过 " + count + " 次");
    $("#recap-text").textContent = parts.join("，") + "。要接着上次聊，还是换个话题？";
    card.hidden = false;
  }

// 收起进门的小纸条。
  function hideRecap() {
    const card = $("#recap-card");
    if (card) card.hidden = true;
  }

// 重画左侧对话列表（标题 + 消息条数，当前对话高亮，点击切换）。
  function renderConversations() {
    const list = $("#conversation-list");
    list.replaceChildren();
    for (const item of state.conversations) {
      const button = element("button", item.id === state.conversationId ? "active" : "");
      button.type = "button";
      button.append(element("span", "conversation-name", item.title));
      button.append(element("small", "", item.messageCount ? item.messageCount + " 条消息" : "空对话"));
      button.addEventListener("click", () => openConversation(item.id));
      list.append(button);
    }
  }

// 重新向后端拉一遍对话列表，然后重画。
  async function refreshConversations() {
    state.conversations = await api("/api/conversations");
    renderConversations();
  }

// 打开某段对话：拉它的历史消息并逐条画出来；空对话放欢迎语；用版本号防止快速切换时旧结果覆盖新画面。
  async function openConversation(id) {
    hideRecap();
    const version = ++state.loadVersion;
    state.conversationId = id;
    state.emotion = "neutral";
    showAuntEmotion("neutral");
    map.setEmotion("neutral");
    renderConversations();
    messages.replaceChildren();
    const history = await api("/api/conversations/" + id + "/messages");
    if (version !== state.loadVersion) return;
    if (history.length) history.forEach(item => appendMessage(item.role, item.content, item.evidence, item.ranking, item.recommendations));
    else appendMessage("assistant", "孩子，想吃什么？问我菜品、窗口或哪层有啥就行。");
    scrollMessages();
  }

// 新建一段对话 → 刷新对话列表 → 打开它。
  async function newConversation() {
    const conversation = await api("/api/conversations", { method: "POST" });
    await refreshConversations();
    await openConversation(conversation.id);
  }

// 点"＋ 新对话"按钮：新建对话并打开。
  $("#new-conversation").addEventListener("click", async () => {
    try { await newConversation(); } catch (error) { setError($("#chat-error"), error.message); }
  });

  // 小纸条上的两个选择：接着上次聊 / 换个话题。
// 小纸条"接着上次聊"：打开上次那段对话。
  $("#recap-continue").addEventListener("click", async () => {
    hideRecap();
    const last = state.lastConversation;
    if (last && state.conversationId !== last.id) {
      try { await openConversation(last.id); } catch (error) { setError($("#chat-error"), error.message); }
    }
    chatInput.focus();
  });
// 小纸条"换个话题"：新建一段对话。
  $("#recap-new").addEventListener("click", async () => {
    hideRecap();
    try { await newConversation(); } catch (error) { setError($("#chat-error"), error.message); }
    chatInput.focus();
  });

  // 「← 返回校园」：只在被地图抽屉挂载时出现（那时 PREFIX 非空），独立运行时按钮一直藏着。
  // 收件人是地图父页 —— 它收到 `aunt-exit` 就把抽屉收起来（Esc 那条路也仍然有效）。
// 被校园地图嵌着时才显示"← 返回校园"按钮：点它通知父页面把抽屉收起来。
  if (PREFIX) {
    const backButton = $("#back-campus");
    if (backButton) {
      backButton.hidden = false;
      backButton.addEventListener("click", () => {
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: "aunt-exit" }, location.origin);
        }
      });
    }
  }

// 画一条聊天气泡：头像 / 名字 / 正文；有排行榜就画排行榜卡片，有推荐菜就画"菜品线索"卡片。
  function appendMessage(role, content, evidence = [], ranking = [], recommendations = [], emotion = "neutral") {
    const row = element("div", "message " + role);
    const displayName = localStorage.getItem("mpNickname") || state.user?.username || "我";
    const avatar = element("div", "message-avatar", role === "assistant" ? "姨" : displayName.charAt(0));
    avatar.setAttribute("aria-hidden", "true");
    if (role === "assistant") {
      avatar.textContent = "";
      avatar.classList.add("aunt-face");
      avatar.dataset.emotion = emotion;
    }
    const body = element("div", "message-body");
    body.append(element("p", "message-name", role === "assistant" ? "阿姨 · 丙" : displayName));
    body.append(element("p", "message-bubble", content));
    if (ranking && ranking.length) {
      const card = element("ol", "ranking-card");
      ranking.forEach(item => {
        const line = element("li", "");
        line.append(element("span", "", item.name));
        line.append(element("strong", "", item.score.toFixed(1) + " 分 · " + item.count + " 条"));
        card.append(line);
      });
      body.append(card);
    }
    if (recommendations && recommendations.length) {
      const shelf = element("div", "food-recommendations");
      shelf.append(element("p", "food-recommendations-title", "菜品线索 · 历史菜单，现售待核"));
      recommendations.forEach(item => {
        const card = element("article", "food-card");
        const canteen = state.catalog?.canteens.find(entry => entry.id === item.canteenId);
        card.append(element("strong", "food-card-dish", item.dish));
        card.append(element("span", "food-card-place",
          (canteen?.name || item.canteenId) + " " + item.floorLabel +
          (item.windowName ? " · " + item.windowName : " · 档口未核")));
        let price = "价格待核";
        if (item.priceValue != null) {
          const kind = item.priceType === "historical_promotion" ? "活动价" :
            item.priceType === "historical_student_report" ? "学生当次消费" : "历史标价";
          price = item.priceDate + " " + kind + " ¥" + item.priceValue + " · 现价待核";
        }
        card.append(element("span", "food-card-price", price));
        card.append(element("p", "food-card-summary", item.summary));
        shelf.append(card);
      });
      body.append(shelf);
    }
    // Evidence remains in the response data and the map's source disclosure.
    row.append(avatar, body);
    messages.append(row);
    return row;
  }

// 把消息区滚到最底下。
  function scrollMessages() { messages.scrollTop = messages.scrollHeight; }

// 发一句话给阿姨的核心函数：画用户气泡 → 请求 /api/chat → 画阿姨回复和表情/卡片 → 评分变了就刷新评分与详情；失败则撤回气泡并提示。
  async function sendMessage(value, contextStallId = null) {
    const text = value.trim();
    if (voiceActive) {
      setVoiceStatus("先结束语音输入，再确认文字并发送。");
      return;
    }
    if (!text || state.sending) return;
    hideRecap();
    state.sending = true;
    $("#send-button").disabled = true;
    setError($("#chat-error"), "");
    const pending = appendMessage("user", text);
    chatInput.value = "";
    scrollMessages();
    try {
      const conversationId = state.conversationId;
      const result = await api("/api/chat", { method: "POST", body: JSON.stringify({
        message: text, conversation_id: conversationId, context_stall_id: contextStallId
      }) });
      state.emotion = result.emotion || "neutral";
      if (state.emotion === "thinking" && /没有可靠资料|无法确认|还需核对/.test(result.reply)) state.emotion = "concerned";
      if (state.conversationId === conversationId) appendMessage("assistant", result.reply, result.evidence, result.ranking, result.recommendations, state.emotion);
      showAuntEmotion(state.emotion);
      map.setEmotion(state.emotion);
      state.talkUntil = performance.now() + 2200;
      scrollMessages();
      await refreshConversations();
      if (result.ratingsChanged) {
        state.ratings = await api("/api/ratings");
        map.setRatings(state.ratings);
        renderStallList();
        if (state.selectedStall) selectStall(state.selectedStall);
      }
      return result;
    } catch (error) {
      pending.remove();
      chatInput.value = text;
      setError($("#chat-error"), error.message);
      if (error.status === 401) showAuth();
      return null;
    } finally {
      state.sending = false;
      $("#send-button").disabled = voiceActive;
      if (authScreen.hidden) (contextStallId ? $("#detail-question") : chatInput).focus();
    }
  }

// 聊天表单提交：点"发送"按钮或回车时触发。
  chatForm.addEventListener("submit", event => {
    event.preventDefault();
    sendMessage(chatInput.value);
  });
// 输入框键盘：Enter 发送、Shift+Enter 换行、输入法组词时不抢。
  chatInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      sendMessage(chatInput.value);
    }
  });
// 点示例问题按钮：直接发送那句示例。
  $("#suggestions").addEventListener("click", event => {
    const button = event.target.closest("button[data-prompt]");
    if (button) sendMessage(button.dataset.prompt);
  });

// 显示或隐藏一行语音状态提示文字。
  function setVoiceStatus(message) {
    voiceStatus.textContent = message || "";
    voiceStatus.hidden = !message;
  }

// 切换"正在听"的界面状态：麦克风按钮样式、读屏标签、输入框只读、发送按钮禁用。
  function setListening(active) {
    voiceActive = active;
    voiceButton.setAttribute("aria-pressed", String(active));
    voiceButton.setAttribute("aria-label", active ? "结束语音输入" : "开始语音输入");
    voiceButton.title = active ? "结束语音输入" : "语音输入";
    voiceButton.classList.toggle("listening", active);
    chatInput.readOnly = active;
    $("#send-button").disabled = active || state.sending;
  }

// 初始化浏览器自带语音识别（Web Speech API）：检查支持与安全上下文、配置中文识别、把识别结果填进输入框（不自动发送）、翻译错误提示，并绑定麦克风按钮。
  function setupVoiceInput() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition || !window.isSecureContext) {
      setVoiceStatus("当前浏览器或访问方式不支持语音输入，请用键盘输入；本机访问可用 127.0.0.1。");
      return;
    }
    voiceButton.hidden = false;
    recognition = new Recognition();
    recognition.lang = "zh-CN";
    recognition.continuous = false;
    recognition.interimResults = true;
    // 识别开始时：提示正在听。
    recognition.onstart = () => setVoiceStatus("正在听… 说完后点击麦克风结束，识别文字会留在输入框。");
    // 识别出文字时：把最终/临时结果拼起来填进输入框（不自动发送）。
    recognition.onresult = event => {
      const finalParts = [], interimParts = [];
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0] && result[0].transcript ? result[0].transcript.trim() : "";
        if (!transcript) continue;
        (result.isFinal ? finalParts : interimParts).push(transcript);
      }
      const recognized = [...finalParts, ...interimParts].join("");
      chatInput.value = [voiceBase, recognized].filter(Boolean).join(voiceBase && recognized ? " " : "").slice(0, 1000);
      setVoiceStatus(interimParts.length ? "正在识别… 文字会继续更新。" : "已识别，请核对后发送。");
    };
    // 识别出错时：把浏览器错误码翻译成中文提示。
    recognition.onerror = event => {
      voiceHadError = true;
      const messages = {
        "not-allowed": "麦克风权限未开启。允许当前页面使用麦克风后重试。",
        "service-not-allowed": "浏览器未允许语音识别服务，请检查设置或改用键盘。",
        "audio-capture": "没有找到可用麦克风，请检查设备连接。",
        "no-speech": "没有听到语音，请再试一次。",
        "network": "语音识别服务暂时无法连接，请稍后重试或使用键盘。"
      };
      setVoiceStatus(messages[event.error] || "语音识别未完成，请再试一次。");
    };
    // 识别结束时：复位界面并提示用户核对文字。
    recognition.onend = () => {
      setListening(false);
      if (authScreen.hidden) {
        if (!voiceHadError) setVoiceStatus(chatInput.value.trim() ? "已转成文字，请核对后发送。" : "没有识别到文字，请再试一次。");
        chatInput.focus();
      }
    };
    // 点麦克风按钮：在"开始识别"和"结束识别"之间切换。
    voiceButton.addEventListener("click", () => {
      if (voiceActive) {
        recognition.stop();
        setVoiceStatus("正在结束识别…");
        return;
      }
      voiceBase = chatInput.value.trim();
      voiceHadError = false;
      try {
        setListening(true);
        setVoiceStatus("正在启动麦克风…");
        recognition.start();
      } catch (_) {
        setListening(false);
        setVoiceStatus("麦克风暂时无法启动，请稍后重试。");
      }
    });
  }

// 画当前食堂的楼层按钮，并选中默认楼层（学活默认 1F，其它默认第一层）。
  function renderFloors() {
    const buttons = $("#floor-buttons");
    buttons.replaceChildren();
    state.canteen.floors.forEach(floor => {
      const button = element("button", "", floor.label);
      button.type = "button";
      button.addEventListener("click", () => selectFloor(floor.level));
      buttons.append(button);
    });
    const preferred = state.canteen.id === "xuehuo"
      ? state.canteen.floors.find(floor => floor.level === 1) : null;
    selectFloor((preferred || state.canteen.floors[0]).level);
  }

// 清空右侧档口详情面板，回到"点一个窗口看看"的欢迎状态。
  function resetDetailPanel() {
    state.selectedStall = null;
    map.setSelected(null);
    $("#detail-panel").classList.remove("open");
    $("#detail-close").hidden = true;
    $("#detail-tabs").querySelectorAll("button").forEach(button => { button.disabled = true; });
    $("#detail-question").disabled = true;
    $("#detail-ask-form button").disabled = true;
    $("#detail-question").value = "";
    $("#detail-chat-answer").textContent = "选中档口后，可以继续问阿姨。";
    const welcome = element("div", "detail-welcome");
    welcome.append(element("div", "welcome-pixel", "食"));
    welcome.append(element("strong", "", "点一个窗口看看"));
    welcome.append(element("p", "", "菜品、评价和近期排队反馈都会出现在这里。灰色窗口表示还没有可计算的评分。"));
    $("#stall-detail-content").replaceChildren(welcome);
    renderStallList();
  }

// 切换楼层：按钮高亮、让地图换层、更新平面图说明和来源链接、刷新本层菜品线索和评价摘要、清空详情。
  function selectFloor(level) {
    state.floor = state.canteen.floors.find(item => item.level === level);
    Array.from($("#floor-buttons").children).forEach((button, index) => {
      button.classList.toggle("active", state.canteen.floors[index].level === level);
      button.setAttribute("aria-pressed", String(state.canteen.floors[index].level === level));
    });
    map.setFloor(state.floor);
    map.setRatings(state.ratings);
    const plan = state.floor.plan;
    const source = plan && state.catalog.sources[plan.sourceId];
    $("#plan-notice").textContent = plan && plan.status === "approximate"
      ? "依据「" + (source ? source.title : "用户提供的大概平面图") + "」描绘相对方位；格坐标和尺寸是交互示意，档口现状待现场确认。"
      : "这一层没有可定位的室内平面图。暂不绘制窗口和桌椅；下方保留有来源的窗口与菜品线索。";
    const sourceLink = $("#plan-source-link");
    sourceLink.hidden = !(source && source.url);
    if (source && source.url) sourceLink.href = source.url;
    $("#map-walk-status").textContent = map.statusText();
    renderFloorLeads();
    renderFloorReviewSummary();
    resetDetailPanel();
  }

// 切换食堂下拉框：换当前食堂并重画楼层。
  $("#canteen-select").addEventListener("change", event => {
    state.canteen = state.catalog.canteens.find(item => item.id === event.target.value);
    renderFloors();
  });

// 画本层档口按钮列表：名字 + 类型标记（已见档口 / 待定位线索 / 位置示意 / 分区）+ 评分或"暂无评价"。
  function renderStallList() {
    if (!state.floor) return;
    const list = $("#stall-list");
    list.replaceChildren();
    for (const stall of state.floor.stalls) {
      const button = element("button", state.selectedStall === stall.id ? "selected" : "");
      button.type = "button";
      button.append(element("span", "", stall.name + (stall.kind === "window" && !stall.rect ? " · 待定位线索" :
        stall.kind === "window" ? " · 已见档口" :
        stall.kind === "placeholder" ? " · 位置示意" : " · 分区")));
      const score = state.ratings[stall.id] && state.ratings[stall.id].score;
      button.append(element("small", "", score == null ? "暂无评价" : score.toFixed(1) + " 分"));
      button.addEventListener("click", () => selectStall(stall.id));
      list.append(button);
    }
  }

// 画"本层有来源的菜品线索"列表：菜名、窗口、价格口径、原文链接。
  function renderFloorLeads() {
    const list = $("#floor-lead-list");
    list.replaceChildren();
    const leads = (state.catalog.foodLeads || []).filter(lead =>
      lead.canteenId === state.canteen.id && lead.floorLabel === state.floor.label);
    if (!leads.length) {
      list.append(element("p", "detail-empty", "这一层还没有可追溯的具体菜品资料。"));
      return;
    }
    for (const lead of leads) {
      const row = element("div", "floor-lead-row");
      row.append(element("strong", "", lead.dish));
      row.append(element("span", "", lead.windowName || "窗口归属待核"));
      row.append(element("small", "", lead.priceValue == null ? "现价待核" :
        lead.priceDate + (lead.priceType === "historical_promotion" ? " 活动价 ¥" : " 当次消费 ¥") + lead.priceValue + " · 现价待核"));
      if (lead.sourceUrl) {
        const link = element("a", "source-pill", lead.sourceTitle + " · " + lead.sourceDate);
        link.href = lead.sourceUrl; link.target = "_blank"; link.rel = "noopener noreferrer";
        row.append(link);
      }
      list.append(row);
    }
  }

// 把一段"个人评价摘要（非评分）"画进指定容器，可带"基于 N 条"和最多 3 个来源链接；没内容返回 false。
  function appendReviewSummary(container, summary, heading) {
    const content = typeof summary === "string" ? summary : summary && (summary.summary || summary.text);
    if (!content) return false;
    container.append(element("strong", "", heading));
    container.append(element("p", "", content));
    const count = typeof summary === "object" && summary.count;
    if (Number.isFinite(count)) container.append(element("small", "", "基于 " + count + " 条可归属的个人评价摘录；不计入窗口评分。"));
    const refs = typeof summary === "object" && (summary.sources || summary.evidence) || [];
    if (Array.isArray(refs) && refs.length) {
      const links = element("div", "detail-sources");
      refs.slice(0, 3).forEach(ref => {
        const source = typeof ref === "string" ? state.catalog.sources[ref] : ref;
        if (!source || !source.url) return;
        const link = element("a", "source-pill", source.title || "查看原文");
        link.href = source.url; link.target = "_blank"; link.rel = "noopener noreferrer";
        links.append(link);
      });
      if (links.childElementCount) container.append(links);
    }
    return true;
  }

// 画本层的评价摘要区（没有就隐藏）。
  function renderFloorReviewSummary() {
    const target = $("#floor-review-summary");
    target.replaceChildren();
    target.hidden = !appendReviewSummary(target, state.floor && state.floor.reviewSummary,
      "本层个人评价摘要 · 非评分");
  }

  let currentDetailTab = "menu";
// 在"菜品 / 评价 / 排队"三个详情标签页之间切换显示。
  function showDetailTab(tab) {
    currentDetailTab = tab;
    $("#detail-tabs").querySelectorAll("button").forEach(button => {
      button.classList.toggle("active", button.dataset.detailTab === tab);
      button.setAttribute("aria-selected", String(button.dataset.detailTab === tab));
    });
    $("#stall-detail-content").querySelectorAll(".detail-section").forEach(section => {
      section.hidden = section.dataset.panel !== tab;
    });
  }
// 点详情标签页按钮：切换标签。
  $("#detail-tabs").addEventListener("click", event => {
    const button = event.target.closest("button[data-detail-tab]");
    if (button) showDetailTab(button.dataset.detailTab);
  });
// 点详情面板的 ×：关闭详情回到欢迎状态，窄屏滚回地图。
  $("#detail-close").addEventListener("click", () => {
    resetDetailPanel();
    if (matchMedia("(max-width: 970px)").matches) $("#map-view").scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start"
    });
  });
// 把一道菜的价格写成带口径的字符串：活动价带原价、历史价注明类型并加"现价待核"，没价就写"现价待核"。
  function dishPrice(dish) {
    if (dish.offer) return dish.offer.date + " 活动价 ¥" + dish.offer.promotionalPrice +
      (dish.offer.originalPrice != null ? " · 当期原价 ¥" + dish.offer.originalPrice : "");
    if (dish.historical && dish.historical.value != null) {
      const labels = { historical_promotion: "活动价", personal_promotion: "个人优惠价",
        personal_purchase: "学生当次消费", historical_reported_price: "历史资料价",
        menu_screenshot: "截图标价", illustrated_plan: "图示标价" };
      return dish.historical.date + " · " + (labels[dish.historical.type] || "历史记录价") + " ¥" + dish.historical.value + " · 现价待核";
    }
    return dish.price == null ? "现价待核" : "资料价 ¥" + dish.price + " · 现价待核";
  }

// 选中一个档口并加载详情：请求 /api/stalls/{id}，画出评分、菜单、评价、排队等；中途又选了别的档口就丢弃这次结果。
  async function selectStall(id) {
    state.selectedStall = id;
    map.setSelected(id);
    $("#map-walk-status").textContent = map.statusText();
    renderStallList();
    $("#detail-panel").classList.add("open");
    if (matchMedia("(max-width: 970px)").matches) $("#detail-panel").scrollIntoView({
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start"
    });
    $("#detail-panel").scrollTop = 0;
    $("#stall-detail-content").scrollTop = 0;
    $("#detail-close").hidden = false;
    $("#detail-tabs").querySelectorAll("button").forEach(button => { button.disabled = false; });
    $("#detail-question").disabled = false;
    $("#detail-ask-form button").disabled = false;
    showDetailTab("menu");
    map.sayAtStall(id, "孩子，想问什么？");
    $("#detail-question").value = "";
    $("#detail-chat-answer").textContent = "问这位阿姨菜单、营业时间或口碑；回答会存进你的对话历史。";
    const container = $("#stall-detail-content");
    container.replaceChildren(element("p", "detail-empty", "正在读取档口资料…"));
    try {
      const data = await api("/api/stalls/" + encodeURIComponent(id));
      if (state.selectedStall !== id) return;
      container.replaceChildren();
      const heading = element("div", "detail-name");
      heading.append(element("span", "", data.stall.name));
      heading.append(element("span", "detail-score", data.rating.score == null ? "暂无逐条评分" :
        data.rating.score.toFixed(1) + " 分 · " + data.rating.count + " 条"));
      container.append(heading);
      $("#detail-ask-form label").textContent = "问「" + data.stall.name + "」阿姨";
      container.append(element("p", "detail-meta", data.location.canteen + " · " + data.location.floorLabel + " · " + data.stall.summary));
      const scoreProof = element("details", "detail-proof");
      scoreProof.append(element("summary", "", "评分依据"));
      scoreProof.append(element("p", "score-method", data.rating.score == null
        ? "灰色表示暂无可计算的逐条评价，不代表差评。"
        : "评分来源：用户评价 " + data.rating.userCount + " 条、人工核对后导入 " + data.rating.importedCount +
          " 条；按时间衰减加权。最近更新 " + new Date(data.rating.updatedAt).toLocaleString("zh-CN") + "。"));
      container.append(scoreProof);

      const menuSection = element("section", "detail-section"); menuSection.dataset.panel = "menu";
      const menuRefs = new Set();
      if (data.stall.hours.length) {
        menuSection.append(element("p", "detail-label", "资料时段 · 当天以现场为准"));
        data.stall.hours.forEach(row => {
          menuSection.append(element("p", "detail-line", row.text));
          (row.evidence || []).forEach(id => menuRefs.add(id));
        });
      }
      const dishes = data.stall.dishes;
      menuSection.append(element("p", "detail-label", "点开查看的菜品价格 · 图示与截图标价并非实时售价"));
      for (const dish of dishes) {
        const row = element("div", "dish-row");
        const name = element("span", "", dish.name + (dish.priceNote ? " · " + dish.priceNote : ""));
        row.append(name);
        row.append(element("strong", "", dishPrice(dish)));
        menuSection.append(row);
        (dish.evidence || []).forEach(id => menuRefs.add(id));
      }
      if (!dishes.length) {
        menuSection.append(element("p", "detail-empty", data.stall.kind === "placeholder"
          ? "这是位置示意位，尚不知真实窗口名和菜单。"
          : "还没有可归属到这个窗口的可靠菜单。"));
        menuSection.append(element("p", "detail-demo", "其他菜品资料请展开地图下方的「本层有来源的菜品线索」查看；它们尚未归属到此窗口。"));
      }
      if (data.stall.locationEvidence && data.stall.locationEvidence.length) {
        data.stall.locationEvidence.forEach(id => menuRefs.add(id));
      } else if (data.stall.evidence && data.stall.evidence.length) {
        data.stall.evidence.forEach(id => menuRefs.add(id));
      }
      if (menuRefs.size) {
        const proof = element("details", "detail-proof");
        proof.append(element("summary", "", "菜单与位置依据"));
        appendSourcePills(proof, Array.from(menuRefs));
        menuSection.append(proof);
      }
      container.append(menuSection);

      const reviewSection = element("section", "detail-section"); reviewSection.dataset.panel = "reviews";
      reviewSection.append(element("p", "detail-label", "逐条评价 · 评分只从这里计算"));
      if (data.reviewSummary && data.reviewSummary.summary !== state.floor.reviewSummary?.summary) {
        const summary = element("div", "window-review-summary");
        if (appendReviewSummary(summary, data.reviewSummary, "个人评价摘要 · 非评分")) reviewSection.append(summary);
      }
      if (!data.reviews.length) reviewSection.append(element("p", "detail-empty", "还没有可归到此窗口的逐条评价。聊天里说出真实体验后才会更新分数。"));
      for (const review of data.reviews) {
        const item = element("div", "review-item");
        item.append(element("div", "", review.content));
        const date = new Date(review.createdAt).toLocaleString("zh-CN", { dateStyle: "short", timeStyle: "short" });
        item.append(element("small", "", date + (review.rating ? " · 口味 " + review.rating + " 分" : "") +
          (review.queueMinutes != null ? " · 排队 " + review.queueMinutes + " 分钟" : "") +
          (review.source === "imported" ? " · 核对后导入" : " · 用户反馈")));
        if (review.sourceRef) {
          const link = element("a", "source-pill", "查看原文");
          link.href = review.sourceRef; link.target = "_blank"; link.rel = "noopener noreferrer";
          item.append(link);
        }
        reviewSection.append(item);
      }
      if (data.sourceReviews && data.sourceReviews.length) {
        reviewSection.append(element("p", "detail-label", "公开个人评价摘录 · 不计入评分"));
        data.sourceReviews.slice(0, 8).forEach(review => {
          const item = element("div", "review-item public-review");
          item.append(element("div", "", review.excerpt));
          item.append(element("small", "", (review.date || "日期待核") + " · 公开资料摘录"));
          if (review.evidence && review.evidence.length) {
            const proof = element("details", "detail-proof");
            proof.append(element("summary", "", "查看原文"));
            appendSourcePills(proof, review.evidence);
            item.append(proof);
          }
          reviewSection.append(item);
        });
      }
      const canteen = state.catalog.canteens.find(item => item.id === data.location.canteenId);
      if (canteen.reviewSummary.length) {
        const more = element("details", "detail-proof");
        more.append(element("summary", "", "更多公开资料摘要 · 非评分"));
        canteen.reviewSummary.forEach(item => {
          more.append(element("p", "detail-line", item.text));
          appendSourcePills(more, item.evidence);
        });
        reviewSection.append(more);
      }
      container.append(reviewSection);
      const queueSection = element("section", "detail-section"); queueSection.dataset.panel = "queue";
      queueSection.append(element("p", "detail-label", "最近三小时的排队反馈"));
      queueSection.append(element("p", "detail-line", data.queue
        ? "最近一条用户报告：排队约 " + data.queue.minutes + " 分钟，报告于 " +
          new Date(data.queue.reportedAt).toLocaleString("zh-CN") + "。队伍随时会变。"
        : "暂无最近三小时的排队反馈，无法判断此刻人数或等待时间。"));
      queueSection.append(element("p", "detail-demo", "这里显示同学主动提交的时间记录，不是摄像头或实时人数统计。"));
      container.append(queueSection);
      showDetailTab(currentDetailTab);
    } catch (error) {
      container.replaceChildren(element("p", "detail-empty", error.message));
    }
  }

// 右侧"向窗口阿姨提问"表单提交：把问题发给阿姨，回答直接显示在右侧面板里。
  $("#detail-ask-form").addEventListener("submit", async event => {
    event.preventDefault();
    const id = state.selectedStall;
    const input = $("#detail-question");
    const question = input.value.trim();
    if (!id || !question) return;
    const answerNode = $("#detail-chat-answer");
    // [QODER-FIX #23] 右侧提问的答案直接显示在右侧同一个面板里，
    // 不再只写一句“请看左侧对话”（用户反馈生成结果全跑到左边）。
    answerNode.classList.remove("detail-answer-ready");
    answerNode.classList.add("detail-answer-pending");
    answerNode.textContent = "阿姨正在查资料…";
    const result = await sendMessage(question, id);
    if (state.selectedStall !== id) return;
    answerNode.classList.remove("detail-answer-pending");
    if (!result) { answerNode.textContent = $("#chat-error").textContent || "提问没有发出，请再试一次。"; return; }
    input.value = "";
    answerNode.textContent = "阿姨：" + result.reply;
    answerNode.classList.add("detail-answer-ready");
    map.sayAtStall(id, result.reply);
  });

// 键盘按键 → 移动方向的对照表：方向键和 WASD 都能控制阿姨。
  const movementKeys = {
    arrowleft: "left", a: "left", arrowright: "right", d: "right",
    arrowup: "up", w: "up", arrowdown: "down", s: "down"
  };
// 判断按键来源是不是输入框 / 按钮 / 链接等控件：是的话方向键让给输入，不控制阿姨。
  const editing = target => target instanceof Element &&
    !!target.closest("input,textarea,select,button,a,summary,[contenteditable='true']");
// 全局键盘按下：方向键/WASD 走动，E 或空格交互，+/- 缩放，0/1 回 100%。
  document.addEventListener("keydown", event => {
    if (appScreen.hidden || editing(event.target)) return;
    const direction = movementKeys[event.key.toLowerCase()];
    if (direction) {
      event.preventDefault();
      if (!event.repeat) map.nudge(direction);
      map.setControl(direction, true);
      return;
    }
    if (event.key.toLowerCase() === "e" || event.key === " ") {
      event.preventDefault();
      map.interact();
    }
    if (event.key === "+" || event.key === "=") { event.preventDefault(); changeZoom(.25); }
    if (event.key === "-" || event.key === "_") { event.preventDefault(); changeZoom(-.25); }
    if (event.key === "0" || event.key === "1") { event.preventDefault(); setZoom(1); }
  });
// 全局键盘松开：停止对应方向的移动。
  document.addEventListener("keyup", event => {
    const direction = movementKeys[event.key.toLowerCase()];
    if (direction) map.setControl(direction, false);
  });
// 窗口失焦时松开所有方向键，防止阿姨一直走。
  window.addEventListener("blur", () => map.clearControls());
// 切到别的标签页时松开所有方向键。
  document.addEventListener("visibilitychange", () => { if (document.hidden) map.clearControls(); });
// 屏幕方向键：按下立刻挪一步并持续移动，抬起/取消就停止。
  $("#control-pad").querySelectorAll("button[data-move]").forEach(button => {
    const direction = button.dataset.move;
    button.addEventListener("pointerdown", event => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      map.nudge(direction);
      map.setControl(direction, true);
    });
    const release = () => map.setControl(direction, false);
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
    button.addEventListener("click", event => { if (event.detail === 0) map.nudge(direction); });
  });
// 点"查看邻近档口"按钮：交互最近档口，没靠近就提示。
  $("#interact-window").addEventListener("click", () => {
    if (!map.interact()) $("#map-walk-status").textContent = "再靠近一点窗口，或直接点击窗口查看。";
  });
// 设置地图缩放比例，并把百分比显示在缩放标签上。
  function setZoom(value) {
    $("#map-zoom-label").textContent = Math.round(map.setZoom(value) * 100) + "%";
  }
// 在当前缩放比例上加或减（给按钮、滚轮、键盘 +/- 用）。
  function changeZoom(delta) { setZoom(map.zoom + delta); }
// 地图缩放按钮：放大 / 缩小 / 看全图。
  $("#map-zoom-in").addEventListener("click", () => changeZoom(.25));
  $("#map-zoom-out").addEventListener("click", () => changeZoom(-.25));
  $("#map-zoom-fit").addEventListener("click", () => setZoom(1));
// 鼠标滚轮在地图上滚动：放大或缩小。
  $("#floor-map").addEventListener("wheel", event => {
    event.preventDefault();
    changeZoom(event.deltaY < 0 ? .25 : -.25);
  }, { passive: false });

// 把来源编号画成一排可点击的来源链接（没有网址就画成文字）。
  function appendSourcePills(container, ids) {
    const wrapper = element("div", "detail-sources");
    ids.forEach(id => {
      const source = state.catalog.sources[id];
      if (!source) return;
      const node = element(source.url ? "a" : "span", "source-pill", source.title);
      if (source.url) { node.href = source.url; node.target = "_blank"; node.rel = "noopener noreferrer"; }
      wrapper.append(node);
    });
    if (wrapper.children.length) container.append(wrapper);
  }

  let lastAnimation = "";
// 动画主循环（约每秒 60 次）：推进地图移动逻辑、按需重画地图和阿姨、同步行走提示文字。
  function animate(now) {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const mode = reduced ? "idle" : now < state.talkUntil ? "talk" : "idle";
    const mapVisible = !appScreen.hidden;
    const mapMoved = mapVisible && map.tick(now, reduced);
    const phase = reduced ? 0 : Math.floor(now / (map.player.moving ? 140 : mode === "talk" ? 220 : 700));
    const key = [mode, phase, state.emotion, authScreen.hidden, mapVisible].join("|");
    if (key !== lastAnimation || mapMoved) {
      lastAnimation = key;
      if (mapVisible) {
        map.draw(phase, mode);
        const status = map.statusText();
        if ($("#map-walk-status").textContent !== status) $("#map-walk-status").textContent = status;
      }
    }
    requestAnimationFrame(animate);
  }

// 页面开场：初始化语音、启动动画循环、请求 /api/me 判断是否已登录，决定进主界面还是显示登录页。
  async function start() {
    setupVoiceInput();
    requestAnimationFrame(animate);
    try { await showApp(await api("/api/me")); }
    catch (_) { showAuth(); }
  }
  start();
})();
