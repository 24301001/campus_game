/* 双人房间同步层：复用 Desktop/3d_room/room_server.py 的转发协议。
   房间服务器只做中转，主机权威模拟，客机只发按键、收状态。 */
const params = new URLSearchParams(location.search);
const ROOM_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function makeRoom() {
  let s = "";
  for (let i = 0; i < 4; i++) s += ROOM_CHARS[Math.floor(Math.random() * ROOM_CHARS.length)];
  return s;
}

let room = (params.get("room") || makeRoom()).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8) || makeRoom();
if (!params.get("room")) {
  const u = new URL(location.href);
  u.searchParams.set("room", room);
  history.replaceState(null, "", u);
}

const wsPort = params.get("wsPort") || "8126";
const wsPath = params.get("wsPath") || "";
const wsScheme = location.protocol === "https:" ? "wss" : "ws";
const wsUrl = wsPath
  ? `${wsScheme}://${location.host}${wsPath}/r/${room}`
  : `${wsScheme}://${location.hostname || "127.0.0.1"}:${wsPort}/r/${room}`;

let opts = {};
let ws = null;
let open = false;
let slot = 0;
let peerOnline = false;
let reconnectAt = 0;
let lastInput = null;
let lastStatus = "";

function send(obj) {
  if (!open || !ws || ws.readyState !== 1) return false;
  try {
    ws.send(JSON.stringify(obj));
    return true;
  } catch (e) {
    return false;
  }
}

function status(extra) {
  const peer = peerOnline ? "对手已进入" : "等待对手进入";
  const text = open
    ? peer + (extra ? " · " + extra : "")
    : "连接中断，正在重连…";
  if (text !== lastStatus) {
    lastStatus = text;
    opts.onStatus?.(text);
  }
}

function connect() {
  if (ws && (ws.readyState === 0 || ws.readyState === 1)) return;
  opts.onStatus?.("正在连接…");
  try {
    ws = new WebSocket(wsUrl);
  } catch (e) {
    reconnectAt = performance.now() + 1200;
    return;
  }
  ws.onopen = () => {
    open = true;
    status();
  };
  ws.onmessage = (ev) => {
    let d;
    try {
      d = JSON.parse(ev.data);
    } catch (e) {
      return;
    }
    if (d.t === "welcome") {
      slot = Number(d.slot) || 0;
      peerOnline = Number(d.peer) > 0;
      opts.onWelcome?.({ slot, peerOnline, isHost: slot === 1, room });
      status();
    } else if (d.t === "hello") {
      if (slot === 1) {
        peerOnline = true;
        opts.onPeerJoin?.();
        status();
      }
    } else if (d.t === "peerleft") {
      peerOnline = false;
      opts.onPeerLeave?.();
      status();
    } else if (d.t === "full") {
      opts.onFull?.();
      status("房间已满");
    } else if (d.t === "g") {
      if (slot !== 1) opts.onState?.(d);
    } else if (d.t === "i") {
      if (slot === 1) opts.onInput?.(d);
    } else if (d.t === "r") {
      if (slot === 1) opts.onRestartRequest?.();
    }
  };
  ws.onclose = () => {
    open = false;
    slot = 0;
    peerOnline = false;
    status();
    opts.onDisconnect?.();
    reconnectAt = performance.now() + 1200;
  };
  ws.onerror = () => {
    try {
      ws.close();
    } catch (e) {}
  };
}

function loop() {
  requestAnimationFrame(loop);
  if (reconnectAt && performance.now() > reconnectAt) {
    reconnectAt = 0;
    connect();
  }
}

export function initNet(o) {
  opts = o;
  connect();
  requestAnimationFrame(loop);
  setInterval(() => {
    if (open && slot === 2 && lastInput) {
      send({ t: "i", l: lastInput.l ? 1 : 0, r: lastInput.r ? 1 : 0,
             jp: lastInput.jp ? 1 : 0, j: lastInput.j ? 1 : 0, k: lastInput.k ? 1 : 0 });
    }
  }, 25);
}

export function netSendInput(input) {
  lastInput = {
    l: !!input.l, r: !!input.r, jp: !!input.jp, j: !!input.j, k: !!input.k,
  };
  send({ t: "i", l: lastInput.l ? 1 : 0, r: lastInput.r ? 1 : 0,
         jp: lastInput.jp ? 1 : 0, j: lastInput.j ? 1 : 0, k: lastInput.k ? 1 : 0 });
}

export function netSendState(state) {
  if (!open || slot !== 1 || !peerOnline) return;
  send(state);
}

export function netSendRestart() {
  send({ t: "r" });
}

export function netInfo() {
  return {
    room, wsUrl, slot, isHost: slot === 1, peerOnline, open,
  };
}
