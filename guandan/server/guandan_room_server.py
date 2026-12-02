#!/usr/bin/env python3
"""教室掼蛋 4 人中继：分座位、广播、转发；房主权威。
用法：python guandan_room_server.py 8134
"""
import asyncio, json, sys
import websockets

ROOMS = {}
STARTED = {}
WATCHERS = set()
MAX_PLAYERS = 4


def peers_of(room):
    return [{"slot": s, "name": ROOMS[room][s]["name"]} for s in sorted(ROOMS.get(room, {}))]


TABLE_CODES = ("301", "302", "303")


def rooms_list():
    out = []
    for code, slots in ROOMS.items():
        out.append({"room": code, "count": len(slots), "max": MAX_PLAYERS,
                    "started": bool(STARTED.get(code)),
                    "names": [slots[s]["name"] for s in sorted(slots)]})
    out.sort(key=lambda r: r["room"])
    return out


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


async def broadcast_rooms():
    msg = {"t": "rooms", "rooms": rooms_list()}
    for w in list(WATCHERS):
        await send(w, msg)


async def handler(ws, path=None):
    room = slot = None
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
            return
        if hello.get("t") != "hi":
            await send(ws, {"t": "err", "msg": "第一帧必须是 hi"})
            return
        room = str(hello.get("room", "301"))[:8]
        if room not in TABLE_CODES:
            await send(ws, {"t": "err", "msg": "没有这张牌桌"})
            return
        if STARTED.get(room):
            await send(ws, {"t": "err", "msg": "房间已经开始了"})
            return
        rm = ROOMS.get(room)
        if hello.get("create") and rm:
            await send(ws, {"t": "err", "msg": "这张牌桌已经有人了，请点“加入”"})
            return
        rm = ROOMS.setdefault(room, {})
        free = [s for s in range(1, MAX_PLAYERS + 1) if s not in rm]
        if not free:
            await send(ws, {"t": "err", "msg": "房间满了"})
            return
        slot = free[0]
        rm[slot] = {"ws": ws, "name": str(hello.get("name", "玩家"))[:12]}
        await send(ws, {"t": "welcome", "slot": slot, "room": room, "peers": peers_of(room)})
        await broadcast(room, {"t": "peer", "peers": peers_of(room)}, skip=slot)
        await broadcast_rooms()
        async for raw in ws:
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            t = msg.get("t")
            if t in ("g", "state"):
                if slot == 1 and STARTED.get(room):
                    msg["from"] = slot
                    await broadcast(room, msg, skip=slot)
            elif t == "act":
                msg["from"] = slot
                msg["room"] = room
                await broadcast(room, msg, skip=slot)
            elif t == "start":
                if slot == 1 and not STARTED.get(room) and len(rm) >= MAX_PLAYERS:
                    STARTED[room] = True
                    await broadcast(room, {"t": "started"})
                    await broadcast_rooms()
    except Exception:
        pass
    finally:
        if room and slot and slot in ROOMS.get(room, {}):
            started = STARTED.pop(room, None)
            del ROOMS[room][slot]
            if not ROOMS[room]:
                ROOMS.pop(room, None)
            else:
                if slot == 1:
                    await broadcast(room, {"t": "closed", "reason": "房主退出，房间关闭"})
                elif started:
                    await broadcast(room, {"t": "closed", "reason": "有玩家退出，对局结束"})
                else:
                    await broadcast(room, {"t": "peer", "peers": peers_of(room)})
            await broadcast_rooms()


async def main(port):
    async with websockets.serve(handler, "127.0.0.1", port, max_size=256 * 1024):
        print(f"Guandan relay on 127.0.0.1:{port}, max {MAX_PLAYERS}", flush=True)
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main(int(sys.argv[1]) if len(sys.argv) > 1 else 8134))
