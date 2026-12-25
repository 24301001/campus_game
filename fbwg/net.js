/* =====================================================================
   fbwg/net.js —— 双人联机的传输层（M5）
   只做三件事：把大厅那条 WebSocket 借来用、发帧、收帧。
   游戏规则（谁控哪个娃、关卡跟随谁）全部留在 game.js，这里不掺和。

   依赖：mp/lobby.js 暴露的 window.MPFbwgLink { send, uid, open, onState }
   —— 那条连接本来就是大厅在用的，这里只是复用，不另开连接、不打断大厅。
   ===================================================================== */
(function () {
  "use strict";
  if (window.MPFbwgNet) return;

  const N = { cb: null, hooked: null };

  function link() {
    const l = window.MPFbwgLink;
    return l && typeof l.send === "function" ? l : null;
  }
  function hook() {
    const l = link();
    if (!l || !N.cb || l === N.hooked) return;
    l.onState = function (m) { try { N.cb(m); } catch (e) { console.error("[fbwg]", e); } };
    N.hooked = l;
  }

  window.MPFbwgNet = {
    ver: "20261212-fbwg14",
    online: function () { const l = link(); return !!(l && l.open()); },
    uid: function () { const l = link(); return l && typeof l.uid === "function" ? l.uid() : 0; },
    send: function (payload) {
      const l = link();
      if (!l || !l.open()) return false;
      payload.type = "fbwg.state";
      return l.send(payload);
    },
    /* 联机控制信令：重开申请/同意拒绝/取消。服务端只转给配对的同伴。 */
    ctl: function (payload) {
      const l = link();
      if (!l || !l.open()) return false;
      payload.type = "fbwg.ctl";
      return l.send(payload);
    },
    /* 联机匹配：向服务端报告自己是否打开了游戏 / 是否已在联机 */
    presence: function (payload) {
      const l = link();
      if (!l || !l.open()) return false;
      return l.send({ type: "fbwg.presence", on: payload && payload.on ? 1 : 0,
                      busy: (payload && payload.busy) | 0 });
    },
    list: function () {
      const l = link();
      if (!l || !l.open()) return false;
      return l.send({ type: "fbwg.list" });
    },
    invite: function (to) {
      const l = link();
      if (!l || !l.open()) return false;
      return l.send({ type: "fbwg.invite", to: to | 0 });
    },
    reply: function (to, ok) {
      const l = link();
      if (!l || !l.open()) return false;
      return l.send({ type: "fbwg.reply", to: to | 0, ok: ok ? 1 : 0 });
    },
    leave: function (to) {
      const l = link();
      if (!l || !l.open()) return false;
      return l.send({ type: "fbwg.leave", to: to | 0 });
    },
    /* 八关全通后把总用时交给服务端排行（单人/双人分榜） */
    sendClear: function (payload) {
      const l = link();
      if (!l || !l.open()) return false;
      payload.type = "fbwg.clear";
      return l.send(payload);
    },
    requestRanks: function () {
      const l = link();
      if (!l || !l.open()) return false;
      return l.send({ type: "fbwg.rank" });
    },
    onMessage: function (cb) { N.cb = cb; hook(); }
  };

  /* 大厅的连接可能比本文件晚就绪（或断线重连换了对象），补挂一次即可。 */
  setInterval(hook, 800);
})();
