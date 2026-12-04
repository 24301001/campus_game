#!/usr/bin/env python3
"""斗地主中继。只做三件事：分座位、广播、转发。

为什么不做服务端权威：三家的手牌要藏住，正经做法是牌在服务器、只发"你可出的牌"。
这一版为了和 3d_room 用同一套中继思路，选的是"房主权威 + 中继广播"，
所以房主会把三份视图一起发出来，客户端自己挑自己那份 —— 改控制台能看到别人的手牌。
学生项目可接受，但要清楚这是作弊面，不是安全设计。

用法：python room_server.py 8130

2026-11-12 加「教室舞台 stage」：
  3D 斗地主把三个房间放进同一间教室（品字形三张桌），所以同一 stage 的
  三个房间要互相看见谁坐在哪、椅子转到哪、谁走了。老网页版不带 stage，
  完全不参与，行为不变。
"""
import asyncio
import json
import os
import sys

import websockets

ROOMS = {}          # code -> {slot: {"ws": ws, "name": str, "yaw": float, "look": dict|None}}
STARTED = {}        # code -> True（房主点了开始，列表里不再显示）
WATCHERS = set()    # 正在看房间列表的连接
LB_WATCHERS = set() # 正在看积分排行榜的连接
MAX_PLAYERS = 3

# ── 教室舞台（只有 3D 斗地主用） ──────────────────────────────────────
ROOM_STAGE = {}     # room -> stage 名（同一 stage 的房间互相可见）
ROOM_SEATS = {}     # room -> {slot: {"name": str, "ai": bool, "look": dict|None}}

# 形象配方白名单：跟 mp/look.js 的 norm 同一套字段，别的一概不转发。
# 客户端把真实形象（个人中心捏的那套）随 hi 发上来，另外两张桌和同桌
# 才能把同一个人画成同一个样子 —— 以前只发昵称，3D 里按昵称哈希另拼一套，
# 和地图上的像素小人根本不是一个人。
LOOK_COLORS = ("skin", "hairColor", "eyeColor", "cloth", "clothAlt",
               "pants", "accColor", "packColor")
LOOK_ENUM = {
    "hairStyle": ("short", "mid", "long", "ponytail", "bun", "twintails"),
    "eye": ("round", "narrow", "dot"),
    "acc": ("none", "glasses", "cap", "scarf"),
    "clothPattern": ("solid", "stripe"),
    "mouth": ("soft", "smile"),
    "faceShape": ("square", "round"),
}


def clean_look(value):
    """只留合法字段，限长，避免有人往中继里塞大对象。"""
    if not isinstance(value, dict):
        return None
    out = {}
    for k in LOOK_COLORS:
        v = value.get(k)
        if isinstance(v, str) and len(v) == 7 and v[0] == "#":
            try:
                int(v[1:], 16)
                out[k] = v.lower()
            except ValueError:
                pass
    for k, allowed in LOOK_ENUM.items():
        if value.get(k) in allowed:
            out[k] = value[k]
    return out or None

# 累计积分写在本文件旁边，服务重启后还在；与前端/中继同一目录，wr 可写。
LB_FILE = os.environ.get("DDZ_LB_FILE") or os.path.join(
    os.path.dirname(os.path.abspath(__file__)), "leaderboard.json"
)


def load_lb():
    try:
        with open(LB_FILE, encoding="utf-8") as f:
            data = json.load(f)
        return {str(k)[:12]: int(v) for k, v in data.items() if str(k).strip()}
    except Exception:
        return {}


LEADERBOARD = load_lb()


def lb_rows():
    rows = [{"name": k, "score": v} for k, v in LEADERBOARD.items()]
    rows.sort(key=lambda r: (-r["score"], r["name"]))
    return rows[:20]


def save_lb():
    try:
        tmp = LB_FILE + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(LEADERBOARD, f, ensure_ascii=False, indent=1)
        os.replace(tmp, LB_FILE)
    except Exception as exc:
        print("leaderboard save failed:", exc, flush=True)


def rooms_list():
    out = []
    for code, slots in ROOMS.items():
        in_stage = bool(ROOM_STAGE.get(code))
        # 3D 教室的三张桌要一直显示（含已开局、已坐满），别桌的人要看得到；
        # 网页版的房间照旧：开局或满员就不在列表里。
        if not in_stage and (STARTED.get(code) or len(slots) >= MAX_PLAYERS):
            continue
        out.append({
            "room": code,
            "count": len(slots),
            "max": MAX_PLAYERS,
            "started": bool(STARTED.get(code)),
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
    return [{"slot": s, "name": ROOMS[room][s]["name"], "look": ROOMS[room][s].get("look"),
             "ready": bool(ROOMS[room][s].get("ready"))}
            for s in sorted(ROOMS.get(room, {}))]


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


# ── 舞台：把同一间教室的三个房间拼成一份座位表 ────────────────────────
def stage_rooms(stage):
    return [r for r in ROOMS if ROOM_STAGE.get(r) == stage]


def stage_snapshot(stage):
    """整间教室的座位表：哪张桌（room）上坐着谁、是不是机器人、椅子转到哪。

    机器人是房主在本地跑的，服务器不知道；由房主的 {t:'seats'} 上报。
    """
    rooms = {}
    for room in stage_rooms(stage):
        info = ROOM_SEATS.get(room, {})
        seats = []
        for slot in sorted(info):
            live = ROOMS.get(room, {}).get(slot)
            seats.append({
                "slot": slot,
                "name": info[slot]["name"],
                "ai": bool(info[slot]["ai"]),
                "yaw": round(float(live.get("yaw", 0.0)), 3) if live else 0.0,
                # 真人以连接里的 look 为准；机器人用房主上报的那套
                "look": (live.get("look") if live else None) or info[slot].get("look"),
            })
        rooms[room] = {"seats": seats}
    return {"t": "stage", "rooms": rooms}


async def broadcast_stage(stage):
    if not stage:
        return
    msg = stage_snapshot(stage)
    for room in stage_rooms(stage):
        for slot, p in list(ROOMS.get(room, {}).items()):
            await send(p["ws"], msg)


async def forward_stage(stage, room, obj):
    """把一条消息转发给同舞台的**其它**房间。"""
    for r2 in stage_rooms(stage):
        if r2 == room:
            continue
        for s2, p2 in list(ROOMS.get(r2, {}).items()):
            await send(p2["ws"], obj)


async def broadcast_lb():
    if not LB_WATCHERS:
        return
    msg = {"t": "leaderboard", "rows": lb_rows()}
    for w in list(LB_WATCHERS):
        await send(w, msg)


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
        if hello.get("t") == "lb":
            LB_WATCHERS.add(ws)
            print("[lb] watcher connected", flush=True)
            await send(ws, {"t": "leaderboard", "rows": lb_rows()})
            async for raw in ws:
                try:
                    msg = json.loads(raw)
                except Exception:
                    continue
                if msg.get("t") == "ping":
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
        stage = str(hello.get("stage") or "")[:16]
        rm = ROOMS.setdefault(room, {})
        free = [s for s in range(1, MAX_PLAYERS + 1) if s not in rm]
        if not free:
            await send(ws, {"t": "err", "msg": "房间满了"})
            return
        slot = free[0]
        look = clean_look(hello.get("look"))
        rm[slot] = {"ws": ws, "name": name, "yaw": 0.0, "look": look, "ready": False}
        if stage:
            ROOM_STAGE[room] = stage
        ROOM_SEATS.setdefault(room, {})[slot] = {"name": name, "ai": False, "look": look}
        print(f"[{room}] slot {slot} joined: {name} ({len(rm)} online)"
              + (f" stage={stage}" if stage else ""), flush=True)

        await send(ws, {"t": "welcome", "slot": slot, "room": room, "peers": peers_of(room)})
        await broadcast(room, {"t": "peer", "peers": peers_of(room)}, skip=slot)
        await send(ws, {"t": "peer", "peers": peers_of(room)})
        st = ROOM_STAGE.get(room)
        if st:
            await broadcast_stage(st)
        await broadcast_rooms()

        async for raw in ws:
            try:
                msg = json.loads(raw)
            except Exception:
                continue
            t = msg.get("t")
            if t == "g":                       # 房主发的状态：三份视图，广播
                if slot == 1 and (not stage or STARTED.get(room)):
                    msg["from"] = slot
                    await broadcast(room, msg)
            elif t == "ready":                 # 真人准备状态由中继保存，广播给整桌
                if not STARTED.get(room):
                    rm[slot]["ready"] = bool(msg.get("ready"))
                    await broadcast(room, {"t": "peer", "peers": peers_of(room)})
            elif t == "act":                   # 玩家动作
                msg["from"] = slot
                msg["room"] = room
                kind = (msg.get("s") or {}).get("kind") if isinstance(msg.get("s"), dict) else None
                if kind == "look":
                    # 转身：房间内照旧，另外再发给同教室的其它两张桌
                    try:
                        rm[slot]["yaw"] = float(msg["s"].get("yaw") or 0)
                    except Exception:
                        pass
                    await broadcast(room, msg, skip=slot)
                    if st:
                        await forward_stage(st, room, msg)
                else:
                    await broadcast(room, msg, skip=slot)
            elif t == "seats":                 # 房主上报整桌座位（含机器人），给别桌看
                if slot == 1:
                    arr = msg.get("seats") or []
                    seats = dict(ROOM_SEATS.get(room, {}))
                    for s in arr[:MAX_PLAYERS]:
                        try:
                            sl = int(s.get("slot"))
                        except Exception:
                            continue
                        if 1 <= sl <= MAX_PLAYERS:
                            seats[sl] = {"name": str(s.get("name") or "")[:12],
                                         "ai": bool(s.get("ai")),
                                         "look": clean_look(s.get("look"))}
                    for sl, p in rm.items():       # 真人座位以连接为准，不信上报
                        seats[sl] = {"name": p["name"], "ai": False, "look": p.get("look")}
                    ROOM_SEATS[room] = seats
                    if st:
                        await broadcast_stage(st)
            elif t == "start":
                if slot == 1:
                    if stage and (len(rm) < 2 or not all(p.get("ready") for p in rm.values())):
                        await send(ws, {"t": "start-denied", "msg": "至少两名真人都准备后才能开始"})
                    elif not STARTED.get(room):
                        STARTED[room] = True
                        await send(ws, {"t": "started"})
                        await broadcast_rooms()
            elif t == "vote":                  # 再来一局投票进度
                await broadcast(room, {"t": "vote", "n": msg.get("n"), "total": msg.get("total")})
            elif t == "result":                # 房主上报本局真人得分，累计进排行榜
                if slot == 1:
                    added = 0
                    for r in (msg.get("rows") or [])[:3]:
                        name = str(r.get("name") or "").strip()[:12]
                        if not name:
                            continue
                        try:
                            score = int(r.get("score") or 0)
                        except Exception:
                            continue
                        score = max(-9999, min(9999, score))
                        LEADERBOARD[name] = LEADERBOARD.get(name, 0) + score
                        added += 1
                    if added:
                        save_lb()
                        await broadcast_lb()
            elif t == "leave":                 # 主动退出对局：通知其他人一起回开房页
                if STARTED.pop(room, None):
                    await broadcast(room, {"t": "closed", "reason": "有玩家退出，对局结束"}, skip=slot)
                break
            elif t == "ping":
                await send(ws, {"t": "pong"})
    except asyncio.TimeoutError:
        pass
    except websockets.ConnectionClosed:
        pass
    finally:
        WATCHERS.discard(ws)
        LB_WATCHERS.discard(ws)
        if room and slot and slot in ROOMS.get(room, {}):
            st = ROOM_STAGE.get(room)
            started = STARTED.pop(room, None)
            name = ROOMS[room][slot]["name"]
            del ROOMS[room][slot]
            if ROOM_SEATS.get(room):
                ROOM_SEATS[room].pop(slot, None)
            print(f"[{room}] slot {slot} left: {name} ({len(ROOMS[room])} online)", flush=True)
            if not ROOMS[room]:
                del ROOMS[room]
                ROOM_STAGE.pop(room, None)
                ROOM_SEATS.pop(room, None)
            else:
                if slot == 1:
                    # 房主离开：房间不再继续（未开局也必须通知客机，否则客机会一直等开始）
                    reason = "房主退出，对局结束" if started else "房主已离开，房间关闭"
                    await broadcast(room, {"t": "closed", "reason": reason})
                elif started:
                    # 对局中普通玩家关页面/掉线：按约定全员退回开房页
                    await broadcast(room, {"t": "closed", "reason": "有玩家退出，对局结束"})
                await broadcast(room, {"t": "peer", "peers": peers_of(room)})
            if st:
                await broadcast_stage(st)
            await broadcast_rooms()


async def main(port, host="127.0.0.1"):
    async with websockets.serve(handler, host, port, ping_interval=20, ping_timeout=20):
        print(f"DDZ relay listening: ws://{host}:{port}", flush=True)
        print("3D rooms: at least two ready humans, host starts; empty third seat = AI", flush=True)
        await asyncio.Future()


if __name__ == "__main__":
    p = int(sys.argv[1]) if len(sys.argv) > 1 else 8130
    h = sys.argv[2] if len(sys.argv) > 2 else "127.0.0.1"
    try:
        asyncio.run(main(p, h))
    except KeyboardInterrupt:
        print("stopped")
