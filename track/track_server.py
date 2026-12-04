# -*- coding: utf-8 -*-
"""像素校园 · 操场跑步 多人房间中继

只做分座位、房间列表、广播、转发；不做服务端权威，位置和动作由客户端上报后转发。

房间规则（2026-11-26）：
- 最多 4 人；座位号最小的玩家 = 房主；房主离开后另一位自动成为房主。
- 非房主在房间里只有「准备 / 取消准备」；房主在满 2 人（最多 4 人）且非房主都已准备时开始。
- 一局跑完（结果页）后，在场的人都点「再跑一次」才重开（服务端计数，全员同意才广播 go）。
- 「退出跑步」回房间（back）：本局作废，回到房间页，准备与再来一局状态清零。

用法：python track_server.py [port]   （默认 8140，只听 127.0.0.1）
"""
import asyncio
import json
import random
import sys

import websockets

ROOMS = {}        # code -> {slot: {"ws": ws, "name": str, "ready": bool, "again": bool}}
RACING = {}       # code -> True：本局进行中（含结果页，直到 back / 重开）
WATCHERS = set()
MAX_PLAYERS = 4
MIN_PLAYERS = 2   # 有 2 个人就能开跑，不必等满


def new_code():
    for _ in range(200):
        code = "".join(random.choice("0123456789") for _ in range(4))
        if code not in ROOMS:
            return code
    return "0000"


def clean_name(v):
    s = str(v or "玩家")[:12].strip()
    return s or "玩家"


def host_of(code):
    rm = ROOMS.get(code) or {}
    return min(rm) if rm else 0


def players_of(code):
    rm = ROOMS.get(code, {})
    host = host_of(code)
    return [{"slot": s, "name": rm[s]["name"], "ready": bool(rm[s].get("ready")),
             "avatar": rm[s].get("avatar", 0), "again": bool(rm[s].get("again")), "host": s == host}
            for s in sorted(rm)]


def room_reset(code):
    """本局结束：清掉比赛标记、准备、再来一局意愿。"""
    RACING.pop(code, None)
    for p in ROOMS.get(code, {}).values():
        p["ready"] = False
        p["again"] = False


def rooms_list():
    out = []
    for code, rm in ROOMS.items():
        if RACING.get(code):
            continue
        out.append({
            "code": code,
            "count": len(rm),
            "max": MAX_PLAYERS,
            "names": [rm[s]["name"] for s in sorted(rm)],
        })
    return out


async def send(ws, obj):
    try:
        await ws.send(json.dumps(obj, ensure_ascii=False))
    except Exception:
        pass


async def broadcast(code, obj, skip=None):
    for s, p in list(ROOMS.get(code, {}).items()):
        if skip is not None and s == skip:
            continue
        await send(p["ws"], obj)


async def broadcast_rooms():
    if not WATCHERS:
        return
    msg = {"t": "rooms", "rooms": rooms_list()}
    for w in list(WATCHERS):
        await send(w, msg)


async def handler(ws):
    code = None
    slot = None
    is_watcher = False
    try:
        hello = json.loads(await asyncio.wait_for(ws.recv(), timeout=15))
        mode = hello.get("t")

        if mode == "list":
            is_watcher = True
            WATCHERS.add(ws)
            await send(ws, {"t": "rooms", "rooms": rooms_list()})
            async for raw in ws:
                try:
                    msg = json.loads(raw)
                except Exception:
                    continue
                if msg.get("t") == "list":
                    await send(ws, {"t": "rooms", "rooms": rooms_list()})
                elif msg.get("t") == "ping":
                    await send(ws, {"t": "pong"})
            return

        if mode not in ("hi", "quick"):
            await send(ws, {"t": "err", "msg": "第一帧必须是 hi / quick / list"})
            return

        name = clean_name(hello.get("name"))

        if mode == "quick":
            target = None
            for c, rm in ROOMS.items():
                if len(rm) < MAX_PLAYERS and not RACING.get(c):
                    target = c
                    break
            code = target or new_code()
        else:
            code = str(hello.get("room") or "")[:8] or new_code()

        if RACING.get(code):
            await send(ws, {"t": "err", "msg": "房间已经开始了"})
            return

        rm = ROOMS.setdefault(code, {})
        free = [s for s in range(1, MAX_PLAYERS + 1) if s not in rm]
        if not free:
            await send(ws, {"t": "err", "msg": "房间满了"})
            return

        slot = free[0]
        rm[slot] = {"ws": ws, "name": name, "ready": False, "again": False, "avatar": (hello.get("avatar", 0) if type(hello.get("avatar", 0)) is int and hello.get("avatar", 0) in range(3) else 0)}
        print("[%s] slot %d joined: %s (quick=%s)" % (code, slot, name, mode == "quick"),
              flush=True)

        await send(ws, {"t": "welcome", "slot": slot, "room": code,
                        "host": host_of(code), "players": players_of(code)})
        await broadcast(code, {"t": "players", "players": players_of(code)})
        await broadcast_rooms()

        async for raw in ws:
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            t = msg.get("t")
            rm = ROOMS.get(code, {})
            host = host_of(code)

            if t == "avatar":
                value = msg.get("avatar")
                if not isinstance(value, int) or isinstance(value, bool) or value not in range(3):
                    continue
                if slot in rm and not RACING.get(code):
                    rm[slot]["avatar"] = value
                    rm[slot]["ready"] = False
                    await broadcast(code, {"t": "players", "players": players_of(code)})
            elif t == "start":
                if slot != host:
                    await send(ws, {"t": "err", "msg": "只有房主可以开始比赛"})
                elif len(rm) < MIN_PLAYERS:
                    await send(ws, {"t": "err", "msg": "至少两个人才能开始"})
                elif RACING.get(code):
                    await send(ws, {"t": "err", "msg": "比赛已经开始了"})
                elif any(not p.get("ready") for s, p in rm.items() if s != host):
                    await send(ws, {"t": "err", "msg": "还有玩家没准备"})
                else:
                    RACING[code] = True
                    for p in rm.values():
                        p["ready"] = False
                        p["again"] = False
                    await broadcast(code, {"t": "go"})
                    await broadcast_rooms()
                    print("[%s] started" % code, flush=True)

            elif t == "ready":
                if slot == host:
                    continue
                if slot in rm:
                    rm[slot]["ready"] = bool(msg.get("ready"))
                    await broadcast(code, {"t": "players", "players": players_of(code)})

            elif t == "again":
                if not RACING.get(code):
                    await send(ws, {"t": "err", "msg": "本局还没结束"})
                    continue
                if slot in rm:
                    rm[slot]["again"] = True
                    await broadcast(code, {"t": "players", "players": players_of(code)})
                if (len(rm) >= MIN_PLAYERS
                        and all(p.get("again") for p in rm.values())):
                    for p in rm.values():
                        p["again"] = False
                    RACING[code] = True
                    await broadcast(code, {"t": "go"})
                    print("[%s] rematch" % code, flush=True)

            elif t == "back":
                if RACING.get(code):
                    room_reset(code)
                    await broadcast(code, {"t": "room"})
                    await broadcast(code, {"t": "players", "players": players_of(code)})
                    await broadcast_rooms()
                    print("[%s] back to room" % code, flush=True)

            elif t == "state":
                msg["slot"] = slot   # 4 人时要分清这条状态是谁的
                await broadcast(code, msg, skip=slot)
            elif t == "leave":
                break
    except (asyncio.TimeoutError, websockets.ConnectionClosed):
        pass
    finally:
        if is_watcher:
            WATCHERS.discard(ws)
        if code and slot and code in ROOMS:
            ROOMS[code].pop(slot, None)
            if not ROOMS[code]:
                ROOMS.pop(code, None)
                RACING.pop(code, None)
            else:
                if RACING.get(code):
                    room_reset(code)
                    await broadcast(code, {"t": "room"})
                await broadcast(code, {"t": "players", "players": players_of(code)})
            await broadcast_rooms()
            print("[%s] slot %d left" % (code, slot), flush=True)


async def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8140
    async with websockets.serve(handler, "127.0.0.1", port, max_size=64 * 1024):
        print("track relay on ws://127.0.0.1:%d" % port, flush=True)
        await asyncio.Future()


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
