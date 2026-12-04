#!/usr/bin/env python3
"""像素篮球 1v1 中继：只分房、转发，不管物理。

房主权威：房主跑整局物理，队友只发输入、只收状态快照。
房间最多 2 人，开局后从房间列表隐藏。

用法：python room_server.py 8132
"""
import asyncio
import json
import sys

import websockets

ROOMS = {}          # code -> {slot: {"ws": ws, "name": str}}
STARTED = {}        # code -> True
WATCHERS = set()    # 看房间列表的连接
MAX_PLAYERS = 2


def rooms_list():
    out = []
    for code, slots in ROOMS.items():
        if STARTED.get(code) or len(slots) >= MAX_PLAYERS:
            continue
        out.append({
            "room": code,
            "count": len(slots),
            "max": MAX_PLAYERS,
            "names": [slots[s]["name"] for s in sorted(slots)],
        })
    out.sort(key=lambda r: r["room"])
    return out


async def broadcast_rooms():
    if not WATCHERS:
        return
    msg = {"t": "rooms", "rooms": rooms_list()}
    for w in list(WATCHERS):
        await send(w, msg)


def peers_of(room):
    return [{"slot": s, "name": ROOMS[room][s]["name"]} for s in sorted(ROOMS.get(room, {}))]


async def send(ws, obj):
    try:
        await ws.send(json.dumps(obj, ensure_ascii=False))
    except Exception:
        pass


async def broadcast(room, obj, skip=None):
    for s, p in list(ROOMS.get(room, {}).items()):
        if skip is not None and s == skip:
            continue
        await send(p["ws"], obj)


async def handler(ws, path=None):
    room = None
    slot = None
    try:
        hello = json.loads(await asyncio.wait_for(ws.recv(), timeout=15))
        if hello.get("t") == "list":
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
        if hello.get("t") != "hi":
            await send(ws, {"t": "err", "msg": "第一帧必须是 hi"})
            return

        room = str(hello.get("room", "101"))[:8]
        if STARTED.get(room):
            await send(ws, {"t": "err", "msg": "房间已经开始了"})
            return
        name = str(hello.get("name", "玩家"))[:12]
        rm = ROOMS.setdefault(room, {})
        free = [s for s in range(1, MAX_PLAYERS + 1) if s not in rm]
        if not free:
            await send(ws, {"t": "err", "msg": "房间满了"})
            return
        slot = free[0]
        rm[slot] = {"ws": ws, "name": name}
        print(f"[bball {room}] slot {slot} joined: {name} ({len(rm)})", flush=True)

        await send(ws, {"t": "welcome", "slot": slot, "room": room, "peers": peers_of(room)})
        await broadcast(room, {"t": "peer", "peers": peers_of(room)}, skip=slot)
        await send(ws, {"t": "peer", "peers": peers_of(room)})
        await broadcast_rooms()

        async for raw in ws:
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            t = msg.get("t")
            if t == "start":
                if slot == 1:
                    STARTED[room] = True
                    await broadcast(room, {"t": "start"})
                    await broadcast_rooms()
            elif t == "in":                    # 队友输入 → 房主
                msg["from"] = slot
                await broadcast(room, msg, skip=slot)
            elif t == "st":                    # 房主快照 → 队友
                if slot == 1:
                    await broadcast(room, msg, skip=slot)
            elif t == "quit":
                if STARTED.pop(room, None):
                    await broadcast(room, {"t": "closed", "reason": "对手退出了比赛"}, skip=slot)
                break
            elif t == "ping":
                await send(ws, {"t": "pong"})
    except asyncio.TimeoutError:
        pass
    except websockets.ConnectionClosed:
        pass
    finally:
        WATCHERS.discard(ws)
        if room and slot and slot in ROOMS.get(room, {}):
            started = STARTED.pop(room, None)
            del ROOMS[room][slot]
            print(f"[bball {room}] slot {slot} left ({len(ROOMS[room])})", flush=True)
            if not ROOMS[room]:
                del ROOMS[room]
            else:
                if slot == 1:
                    # 房主离开：房间不再保留（未开局也必须通知客机）
                    reason = "房主退出，对局结束" if started else "房主已离开，房间关闭"
                    await broadcast(room, {"t": "closed", "reason": reason})
                elif started:
                    await broadcast(room, {"t": "closed", "reason": "对手断线了"})
                await broadcast(room, {"t": "peer", "peers": peers_of(room)})
            await broadcast_rooms()


async def main(port, host="127.0.0.1"):
    async with websockets.serve(handler, host, port, ping_interval=20, ping_timeout=20):
        print(f"Basketball relay listening: ws://{host}:{port}", flush=True)
        await asyncio.Future()


if __name__ == "__main__":
    p = int(sys.argv[1]) if len(sys.argv) > 1 else 8132
    h = sys.argv[2] if len(sys.argv) > 2 else "127.0.0.1"
    try:
        asyncio.run(main(p, h))
    except KeyboardInterrupt:
        print("stopped")
