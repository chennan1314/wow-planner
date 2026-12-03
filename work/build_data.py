#!/usr/bin/env python3
"""build_data.py — 解析 KeystoneLoot Lua，抓取 damijing 真实数据，产出结构化中间 JSON。

数据来源：
  A. KeystoneLoot（GitHub codeload zip）：物品骨架、槽位、副属性组合、专精、掉落表、升级轨道、套装、附魔
  B. damijing.com：中文名、基础装等、主属性、耐力、四条副属性、掉落 boss
"""
import html
import json
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

BASE = os.path.dirname(os.path.abspath(__file__))
KL_DIR = os.path.join(BASE, "KeystoneLoot-main")
OUT_DIR = os.path.join(BASE, "intermediate")
os.makedirs(OUT_DIR, exist_ok=True)

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120"}

# ---------- 槽位映射（WoW 标准 slotId） ----------
SLOT_MAP = {
    1: "head", 2: "neck", 3: "shoulder", 4: "chest", 5: "waist",
    6: "legs", 7: "feet", 8: "wrist", 9: "hands", 10: "finger",
    11: "trinket", 12: "back", 13: "mainHand", 14: "offHand",
    15: "shirt", 16: "tabard",
}
SLOT_LABEL = {
    "head": "头部", "neck": "颈部", "shoulder": "肩部", "chest": "胸甲",
    "waist": "腰部", "legs": "腿部", "feet": "脚部", "wrist": "腕部",
    "hands": "手部", "finger": "戒指", "trinket": "饰品", "back": "披风",
    "mainHand": "主手", "offHand": "副手", "shirt": "衬衣", "tabard": "战袍",
}

# 副属性组合编码（KeystoneLoot stats = {a, b}）
# 0=暴击 1=急速 2=精通 3=全能
STAT_COMBO = {0: "crit", 1: "haste", 2: "mastery", 3: "versatility"}


def read(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


# ---------- 解析 items.lua ----------
def parse_items():
    """解析 KeystoneLoot.ItemDatabase，返回 {itemId: {slotId, stats, specIds}}。

    坑：classes = { ... } 内部是嵌套的 {...}，不能非贪婪匹配到第一个 }。
    正确做法：从 "classes = {" 截到 "}, stats" 或 "}, slotId"。
    """
    raw = read(os.path.join(KL_DIR, "data", "items.lua"))
    items = {}
    # 只匹配行首的 [ID] = {，避免误匹配 classes 内部的 [N] = {
    for m in re.finditer(r"^\s*\[(\d+)\] = \{", raw, re.MULTILINE):
        item_id = int(m.group(1))
        start = m.end()
        # 每条条目是单行，直接用换行截到行尾
        line_end = raw.find("\n", start)
        if line_end == -1:
            line_end = len(raw)
        entry_text = raw[start:line_end]

        slot_m = re.search(r"slotId\s*=\s*(\d+)", entry_text)
        stats_m = re.search(r"stats\s*=\s*\{([^}]*)\}", entry_text)
        classes_m = re.search(r"classes\s*=\s*\{", entry_text)

        slot_id = int(slot_m.group(1)) if slot_m else None
        stats_combo = []
        if stats_m:
            stats_combo = [int(x.strip()) for x in stats_m.group(1).split(",") if x.strip()]

        spec_ids = []
        if classes_m:
            # 从 classes = { 截到 "}, stats" 或 "}, slotId"
            cls_start = classes_m.end()
            cls_end_markers = [entry_text.find("}, stats", cls_start), entry_text.find("}, slotId", cls_start)]
            cls_end_markers = [x for x in cls_end_markers if x != -1]
            cls_end = min(cls_end_markers) if cls_end_markers else len(entry_text)
            classes_text = entry_text[cls_start:cls_end]
            # 提取所有专精 ID（数字）
            spec_ids = sorted(set(int(x) for x in re.findall(r"\d+", classes_text)))

        items[item_id] = {
            "slotId": slot_id,
            "stats": stats_combo,
            "specIds": spec_ids,
        }
    return items


# ---------- 解析 raids.lua ----------
def parse_raids():
    """解析 3 个团本的 boss 掉落表。"""
    raw = read(os.path.join(KL_DIR, "data", "raids.lua"))
    raids = []
    # 每个团本块
    for raid_m in re.finditer(r"\{\s*--\[\[name = \"([^\"]+)\",\]\]\s*journalInstanceId", raw):
        name_de = raid_m.group(1)
        block_start = raid_m.start()
        # 找到匹配的 } 结束（用括号计数）
        depth = 0
        i = block_start
        while i < len(raw):
            if raw[i] == "{":
                depth += 1
            elif raw[i] == "}":
                depth -= 1
                if depth == 0:
                    break
            i += 1
        block = raw[block_start:i + 1]
        bosses = []
        for boss_m in re.finditer(r"\{\s*--\[\[name = \"([^\"]+)\",\]\]\s*bossId = (\d+)", block):
            boss_name_de = boss_m.group(1)
            boss_id = int(boss_m.group(2))
            # 找 lootTable 里的 item IDs
            lt_offset = boss_m.start() + len(boss_m.group(0))
            loot_m = re.search(r"lootTable\s*=\s*\{", block[lt_offset:])
            if loot_m:
                lt_start = loot_m.end()
                lt_text = block[lt_start:lt_start + 2000]
                # 提取所有数字 ID（排除 lootTable 的 key）
                loot_ids = []
                for lm in re.finditer(r"\[(\d+)\]\s*=\s*\{([^}]*)\}", lt_text):
                    for x in lm.group(2).split(","):
                        x = x.strip()
                        if x:
                            loot_ids.append(int(x))
                loot_ids = sorted(set(loot_ids))
            else:
                loot_ids = []
            bosses.append({"id": boss_id, "nameDe": boss_name_de, "items": loot_ids})
        raids.append({"nameDe": name_de, "bosses": bosses})
    return raids


# ---------- 解析 dungeons.lua ----------
def parse_dungeons():
    """解析 8 个大秘境的掉落表。"""
    raw = read(os.path.join(KL_DIR, "data", "dungeons.lua"))
    dungeons = []
    for dm in re.finditer(r"\{\s*--\[\[name = \"([^\"]+)\",\]\]\s*challengeModeId", raw):
        name_de = dm.group(1)
        # lootTable 是平铺列表
        d_offset = dm.start() + len(dm.group(0))
        loot_m = re.search(r"lootTable\s*=\s*\{([^}]*)\}", raw[d_offset:])
        loot_ids = []
        if loot_m:
            loot_ids = [int(x.strip()) for x in loot_m.group(1).split(",") if x.strip()]
        dungeons.append({"nameDe": name_de, "loot": sorted(set(loot_ids))})
    return dungeons


# ---------- 解析 upgrade_tracks.lua ----------
def parse_tracks():
    raw = read(os.path.join(KL_DIR, "data", "upgrade_tracks.lua"))
    tracks = []
    for tm in re.finditer(r"(\w+)\s*=\s*\{\s*trackId\s*=\s*(\d+)", raw):
        key = tm.group(1)
        track_id = int(tm.group(2))
        block_start = tm.end()
        block = raw[block_start:block_start + 800]
        ranks = []
        for rm in re.finditer(r"ilvl\s*=\s*(\d+)", block):
            ranks.append(int(rm.group(1)))
        tracks.append({"id": key, "name": key, "trackId": track_id, "ranks": ranks})
    return tracks


# ---------- 解析 catalyst.lua ----------
def parse_catalyst():
    raw = read(os.path.join(KL_DIR, "data", "catalyst.lua"))
    catalyst = {}
    for cm in re.finditer(r"\[(\d+)\]\s*=\s*\{\s*classId\s*=\s*(\d+)\s*,\s*slotId\s*=\s*(\d+)\s*\}", raw):
        catalyst[int(cm.group(1))] = {"classId": int(cm.group(2)), "slotId": int(cm.group(3))}
    return catalyst


# ---------- 解析 enchants.lua ----------
def parse_enchants():
    raw = read(os.path.join(KL_DIR, "data", "enchants.lua"))
    enchants = {}
    for em in re.finditer(r"\[(\d+)\]\s*=\s*(\d+)", raw):
        enchants[int(em.group(1))] = int(em.group(2))
    return enchants


# ---------- 抓取 damijing ----------
def fetch_damijing(item_id, retries=3):
    url = f"https://db.damijing.com/item/{item_id}"
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=15) as resp:
                page = resp.read().decode("utf-8", errors="replace")
            return parse_damijing(page, item_id)
        except Exception as e:
            if attempt == retries - 1:
                return {"id": item_id, "name": f"物品{item_id}", "ilvl": None,
                        "stats": {}, "drop": None, "error": str(e)}
            time.sleep(1 + attempt)
    return {"id": item_id, "name": f"物品{item_id}", "ilvl": None,
            "stats": {}, "drop": None, "error": "unreachable"}


STAT_MAP = {
    "力量": "strength", "敏捷": "agility", "智力": "intellect",
    "耐力": "stamina", "暴击": "crit", "急速": "haste",
    "精通": "mastery", "全能": "versatility", "闪避": "avoidance",
    "吸血": "leech", "移速": "speed", "攻击强度": "attackPower",
}


def parse_damijing(page, item_id):
    result = {"id": item_id, "name": None, "ilvl": None, "stats": {}, "drop": None, "error": None}
    # 中文名
    tm = re.search(r"<title>([^<]+?)-魔兽世界", page)
    if tm:
        result["name"] = html.unescape(tm.group(1).strip())
    # 装等
    il = re.search(r"global-item-level\">[^<]*?(\d+)", page)
    if il:
        result["ilvl"] = int(il.group(1))
    # 属性
    for sm in re.finditer(r"rgba\([^)]*\)\">\+([0-9,]+)\s*([^<]+?)<", page):
        val = int(sm.group(1).replace(",", ""))
        key = STAT_MAP.get(sm.group(2).strip())
        if key:
            result["stats"][key] = val
    # 掉落 boss
    dm = re.search(r"掉落[：:]\s*([^<\n]+)", page)
    if dm:
        drop = dm.group(1).strip()
        if drop and drop not in ("", "-", "无"):
            result["drop"] = drop
    return result


def main():
    print("[1/6] 解析 KeystoneLoot Lua ...")
    items_kl = parse_items()
    raids = parse_raids()
    dungeons = parse_dungeons()
    tracks = parse_tracks()
    catalyst = parse_catalyst()
    enchants = parse_enchants()
    print(f"  items: {len(items_kl)}, raids: {len(raids)}, dungeons: {len(dungeons)}, "
          f"tracks: {len(tracks)}, catalyst: {len(catalyst)}, enchants: {len(enchants)}")

    # 收集所有需要抓 damijing 的物品 ID
    all_ids = set()
    all_ids.update(items_kl.keys())
    all_ids.update(catalyst.keys())
    for r in raids:
        for b in r["bosses"]:
            all_ids.update(b["items"])
    for d in dungeons:
        all_ids.update(d["loot"])
    all_ids = sorted(all_ids)
    print(f"[2/6] 需抓 damijing 的物品数: {len(all_ids)}")

    print("[3/6] 并发抓取 damijing ...")
    dj_data = {}
    with ThreadPoolExecutor(max_workers=8) as ex:
        futures = {ex.submit(fetch_damijing, i): i for i in all_ids}
        done = 0
        for fut in as_completed(futures):
            i = futures[fut]
            dj_data[i] = fut.result()
            done += 1
            if done % 50 == 0:
                print(f"  已抓 {done}/{len(all_ids)}")
    ok = sum(1 for v in dj_data.values() if v.get("ilvl"))
    print(f"  抓取完成，有装等 {ok}/{len(all_ids)}")

    # 构建物品
    print("[4/6] 构建物品数据 ...")
    all_items = []
    for item_id in sorted(set(all_ids)):
        kl = items_kl.get(item_id)
        dj = dj_data.get(item_id, {})
        cat = catalyst.get(item_id)
        slot_id = kl["slotId"] if kl else (cat["slotId"] if cat else None)
        slot = SLOT_MAP.get(slot_id) if slot_id else None
        spec_ids = kl["specIds"] if kl else []
        stats = dj.get("stats", {})
        # 来源分类
        source_type = "world"
        source_detail = ""
        drop = dj.get("drop")
        for r in raids:
            for b in r["bosses"]:
                if item_id in b["items"]:
                    source_type = "raid"
                    source_detail = f"{r['nameDe']} · {b['nameDe']}"
                    drop = drop or b["nameDe"]
        for d in dungeons:
            if item_id in d["loot"]:
                if source_type == "world":
                    source_type = "mplus"
                    source_detail = d["nameDe"]
        if cat:
            source_type = "catalyst"
            source_detail = "化生台"

        all_items.append({
            "id": item_id,
            "name": dj.get("name") or f"物品{item_id}",
            "slot": slot,
            "slotId": slot_id,
            "baseIlvl": dj.get("ilvl"),
            "ilvl": dj.get("ilvl"),
            "quality": "epic",
            "stats": {
                "primary": stats.get("strength", stats.get("agility", stats.get("intellect", 0))),
                "stamina": stats.get("stamina", 0),
                "crit": stats.get("crit", 0),
                "haste": stats.get("haste", 0),
                "mastery": stats.get("mastery", 0),
                "versatility": stats.get("versatility", 0),
            },
            "primaries": {
                "strength": stats.get("strength", 0),
                "agility": stats.get("agility", 0),
                "intellect": stats.get("intellect", 0),
            },
            "specIds": spec_ids if spec_ids else None,
            "set": None,
            "sourceType": source_type,
            "sourceDetail": source_detail,
            "statCombo": kl["stats"] if kl else [],
            "drop": drop,
            "wowhead": f"https://www.wowhead.com/item={item_id}",
            "damijing": f"https://db.damijing.com/item={item_id}",
            "crafted": False,
            "sockets": 0,
        })

    print("[5/6] 构建 raids/dungeons/tracks ...")
    # raids 中文名用标注
    raid_list = []
    for r in raids:
        # 用 boss 名
        raid_list.append({
            "name": r["nameDe"],
            "bosses": [{"id": b["id"], "name": b["nameDe"], "items": b["items"]} for b in r["bosses"]],
        })
    dungeon_list = [{"name": d["nameDe"], "loot": d["loot"]} for d in dungeons]
    track_list = [{"id": t["id"], "name": t["name"], "trackId": t["trackId"], "ranks": t["ranks"]} for t in tracks]

    print("[6/6] 写出中间 JSON ...")
    intermediate = {
        "items": all_items,
        "raids": raid_list,
        "dungeons": dungeon_list,
        "tracks": track_list,
        "enchants": [{"id": k, "itemId": v} for k, v in sorted(enchants.items())],
        "catalyst": [{"id": k, "classId": v["classId"], "slotId": v["slotId"]} for k, v in sorted(catalyst.items())],
    }
    with open(os.path.join(OUT_DIR, "real_data_raw.json"), "w", encoding="utf-8") as f:
        json.dump(intermediate, f, ensure_ascii=False, indent=1)
    print(f"完成。物品 {len(all_items)}，团本 {len(raid_list)}，大秘境 {len(dungeon_list)}，轨道 {len(track_list)}")


if __name__ == "__main__":
    main()
