#!/usr/bin/env python3
"""rebuild_realdata.py — 用真实数据源重建 real_data.js。

数据权威性（本轮修复核心）：
  - 装等 / 属性 / 槽位 / 品质：MythicDrake（md-full.json，649 件完整 JSON，装等 263-344 合理）
    * 这是唯一可信的装等来源。此前误用 damijing 的「物品等级」字段，其值为废数据
      （如 158366 真实 334，damijing 标 19），导致整库装等错误。
  - 中文名 / 掉落 boss：damijing（中文名正确，仅装等属性不可用）
  - 槽位 / 专精 / 掉落表 / 升级轨道 / 套装 / 附魔：KeystoneLoot 官方仓库
"""
import json
import os
import re

BASE = os.path.dirname(os.path.abspath(__file__))
INT = os.path.join(BASE, "intermediate")
OUT_JS = os.path.join(BASE, "..", "real_data.js")
OUT_JSON = os.path.join(BASE, "..", "items.example.json")
KL = os.path.join(BASE, "KeystoneLoot-main")

SLOT_MAP = {
    "Head": "head", "Neck": "neck", "Shoulder": "shoulder", "Chest": "chest",
    "Waist": "waist", "Legs": "legs", "Feet": "feet", "Wrist": "wrist",
    "Hands": "hands", "Finger": "finger", "Trinket": "trinket", "Back": "back",
    "Main Hand": "mainHand", "One-Hand": "mainHand", "Two-Hand": "mainHand",
    "Ranged": "mainHand", "Off Hand": "offHand", "Held In Off-hand": "offHand",
    "Shield": "offHand",
}
STAT_MAP = {
    "STAMINA": "stamina", "STRENGTH": "strength", "AGILITY": "agility", "INTELLECT": "intellect",
    "CRIT_RATING": "crit", "HASTE_RATING": "haste", "MASTERY_RATING": "mastery",
    "VERSATILITY": "versatility", "COMBAT_RATING_AVOIDANCE": "avoidance",
    "COMBAT_RATING_SPEED": "speed", "COMBAT_RATING_LIFESTEAL": "leech",
    "COMBAT_RATING_STURDINESS": "sturdiness",
}
QUALITY_MAP = {"EPIC": "epic", "RARE": "rare", "UNCOMMON": "uncommon", "COMMON": "common", "LEGENDARY": "legendary"}

# KeystoneLoot 的团本/副本/boss 名是德语注释，映射为简体中文官方名
DUNGEON_ZH = {
    "Die Königsruh": "诸王之眠",
    "Der Tempel von Sethraliss": "塞塔里斯神庙",
    "Rubinlebensbecken": "红玉新生法池",
    "Das blendende Tal": "夺目谷",
    "Arena der Leerennarbe": "虚空之痕竞技场",
    "Nalorakks Bau": "纳洛拉克的洞穴",
    "Mördergasse": "密谋小径",
    "Altar der Fänge": "毒牙祭坛",
}
RAID_ZH = {
    "Die Gezeitengebundene Grotte": "潮缚石窟",
    "Der Giftige Abgrund": "烈毒之渊",
    "Die Entfesslung von Kith'ix": "基希克斯破封",
}
BOSS_ZH = {
    "Nymrissa Wellenrufer": "尼姆瑞莎·唤波者",
    "Nek'zali die Seelenwinderin": "盘魂者内克扎莉",
    "Eingeschlossene Wächter": "陵寝哨兵",
    "Die verirrten Entdecker": "迷失的探险者",
    "Vashnik der Bösartige": "万毒邪祟者瓦什尼克",
    "Sszorak": "斯索拉克",
    "Die Zwillingsfänge": "双子毒牙",
    "Der Gewundene Altar": "盘卷祭坛",
    "Ula'tek": "乌拉特克",
    "Kith'ix": "基希克斯",
}


def zh_dungeon(name):
    return DUNGEON_ZH.get(name, name)


def zh_raid(name):
    return RAID_ZH.get(name, name)


def zh_boss(name):
    return BOSS_ZH.get(name, name)

CLASS_MAP = {1: "战士", 2: "圣骑士", 3: "猎人", 4: "盗贼", 5: "牧师", 6: "死亡骑士",
             7: "萨满祭司", 8: "法师", 9: "术士", 10: "德鲁伊", 11: "武僧",
             12: "唤魔师", 13: "恶魔猎手"}
SPEC_NAMES = {
    71: "战士·武器", 72: "战士·狂暴", 73: "战士·防护",
    65: "圣骑士·惩戒", 66: "圣骑士·神圣", 70: "圣骑士·防护",
    250: "死亡骑士·鲜血", 251: "死亡骑士·冰霜", 252: "死亡骑士·邪恶",
    253: "德鲁伊·平衡", 254: "德鲁伊·野性", 255: "德鲁伊·恢复",
    256: "猎人·野兽掌握", 257: "猎人·生存", 258: "猎人·射击",
    259: "盗贼·刺杀", 260: "盗贼·战斗", 261: "盗贼·敏锐",
    262: "萨满·元素", 263: "萨满·增强", 264: "萨满·恢复",
    62: "法师·奥术", 63: "法师·火焰", 64: "法师·冰霜",
    265: "术士·痛苦", 266: "术士·恶魔", 267: "术士·毁灭",
    268: "牧师·戒律", 269: "牧师·神圣", 270: "牧师·暗影",
    102: "武僧·酒仙", 103: "武僧·踏风", 104: "武僧·织雾", 105: "武僧·通用",
    1467: "唤魔师·湮灭", 1468: "唤魔师·增辉", 1473: "唤魔师·恩护",
    577: "恶魔猎手·浩劫", 581: "恶魔猎手·复仇", 1480: "恶魔猎手·通用",
}


def load(p):
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def parse_kl_items():
    """KeystoneLoot items.lua → {id: {slotId, stats, specIds}}"""
    raw = read(os.path.join(KL, "data", "items.lua"))
    out = {}
    for m in re.finditer(r"^\s*\[(\d+)\] = \{", raw, re.MULTILINE):
        iid = int(m.group(1))
        end = raw.find("\n", m.end())
        if end == -1:
            end = len(raw)
        t = raw[m.end():end]
        sm = re.search(r"slotId\s*=\s*(\d+)", t)
        stm = re.search(r"stats\s*=\s*\{([^}]*)\}", t)
        cm = re.search(r"classes\s*=\s*\{", t)
        specs = []
        if cm:
            cs = cm.end()
            cands = [x for x in [t.find("}, stats", cs), t.find("}, slotId", cs)] if x != -1]
            ce = min(cands) if cands else len(t)
            specs = sorted(set(int(x) for x in re.findall(r"\d+", t[cs:ce])))
        out[iid] = {
            "slotId": int(sm.group(1)) if sm else None,
            "stats": [int(x.strip()) for x in stm.group(1).split(",") if x.strip()] if stm else [],
            "specIds": specs,
        }
    return out


def _match_brace(text, open_pos):
    """从 open_pos 处的 '{' 开始，返回匹配的 '}' 位置（含）。"""
    d = 0
    i = open_pos
    while i < len(text):
        c = text[i]
        if c == "{":
            d += 1
        elif c == "}":
            d -= 1
            if d == 0:
                return i
        i += 1
    return len(text) - 1


def parse_raids():
    raw = read(os.path.join(KL, "data", "raids.lua"))
    raids = []
    for rm in re.finditer(r"\{\s*--\[\[name = \"([^\"]+)\",\]\]\s*journalInstanceId", raw):
        start = rm.start()
        end = _match_brace(raw, start)
        block = raw[start:end + 1]
        bosses = []
        for bm in re.finditer(r"\{\s*--\[\[name = \"([^\"]+)\",\]\]\s*bossId = (\d+)", block):
            b_start = bm.start()
            b_end = _match_brace(block, b_start)
            b_block = block[b_start:b_end + 1]     # 只在本 boss 块内解析，避免越界
            lm = re.search(r"lootTable\s*=\s*\{", b_block)
            ids = []
            if lm:
                lt_start = lm.end() - 1
                lt_end = _match_brace(b_block, lt_start)
                lt = b_block[lt_start + 1:lt_end]
                for em in re.finditer(r"\[(\d+)\]\s*=\s*\{([^}]*)\}", lt):
                    for x in em.group(2).split(","):
                        if x.strip():
                            ids.append(int(x))
            bosses.append({"id": int(bm.group(2)), "name": bm.group(1), "items": sorted(set(ids))})
        raids.append({"name": rm.group(1), "bosses": bosses})
    return raids


def parse_dungeons():
    raw = read(os.path.join(KL, "data", "dungeons.lua"))
    out = []
    for dm in re.finditer(r"\{\s*--\[\[name = \"([^\"]+)\",\]\]\s*challengeModeId", raw):
        off = dm.start() + len(dm.group(0))
        lm = re.search(r"lootTable\s*=\s*\{([^}]*)\}", raw[off:])
        ids = [int(x.strip()) for x in lm.group(1).split(",") if x.strip()] if lm else []
        out.append({"name": dm.group(1), "loot": sorted(set(ids))})
    return out


def parse_tracks():
    raw = read(os.path.join(KL, "data", "upgrade_tracks.lua"))
    out = []
    labels = {"veteran": "老兵", "champion": "勇士", "hero": "英雄", "myth": "神话"}
    for tm in re.finditer(r"(\w+)\s*=\s*\{\s*trackId\s*=\s*(\d+)", raw):
        blk = raw[tm.end():tm.end() + 800]
        ranks = [int(x) for x in re.findall(r"ilvl\s*=\s*(\d+)", blk)]
        out.append({"id": tm.group(1), "name": labels.get(tm.group(1), tm.group(1)),
                    "trackId": int(tm.group(2)), "ranks": ranks})
    return out


def parse_catalyst():
    raw = read(os.path.join(KL, "data", "catalyst.lua"))
    return {int(m.group(1)): {"classId": int(m.group(2)), "slotId": int(m.group(3))}
            for m in re.finditer(r"\[(\d+)\]\s*=\s*\{\s*classId\s*=\s*(\d+)\s*,\s*slotId\s*=\s*(\d+)\s*\}", raw)}


def parse_enchants():
    raw = read(os.path.join(KL, "data", "enchants.lua"))
    return {int(m.group(1)): int(m.group(2)) for m in re.finditer(r"\[(\d+)\]\s*=\s*(\d+)", raw)}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def main():
    md = load(os.path.join(INT, "md-full2.json"))
    kl_raw = load(os.path.join(INT, "real_data_raw.json"))
    kl_items = parse_kl_items()
    raids = parse_raids()
    dungeons = parse_dungeons()
    tracks = parse_tracks()
    catalyst = parse_catalyst()
    enchants = parse_enchants()

    # damijing 中文名 + drop
    zh = {}
    for it in kl_raw["items"]:
        zh[str(it["id"])] = {"name": it.get("name"), "drop": it.get("drop")}

    # 建立 来源索引：itemId → (sourceType, sourceDetail)
    src_idx = {}
    for r in raids:
        for b in r["bosses"]:
            for iid in b["items"]:
                src_idx.setdefault(iid, ("raid", f"{zh_raid(r['name'])} · {zh_boss(b['name'])}"))
    for d in dungeons:
        for iid in d["loot"]:
            if iid not in src_idx:
                src_idx[iid] = ("mplus", zh_dungeon(d["name"]))
    for iid in catalyst:
        src_idx.setdefault(iid, ("catalyst", "化生台"))

    items_out = []
    skipped = 0
    varies = 0
    for sid, g in md.items():
        try:
            iid = int(sid)
        except ValueError:
            continue
        slot = SLOT_MAP.get(g.get("inventoryType"))
        if not slot:
            skipped += 1
            continue
        ilvl = g.get("itemLevel") or 0
        stats_txt = g.get("stats") or []
        stat_types = g.get("statTypes") or []
        stats = {"primary": 0, "stamina": 0, "crit": 0, "haste": 0, "mastery": 0, "versatility": 0}
        primaries = {"strength": 0, "agility": 0, "intellect": 0}
        for k, txt in enumerate(stats_txt):
            num = re.search(r"([\d,]+)", txt)
            if not num:
                continue
            val = int(num.group(1).replace(",", ""))
            key = STAT_MAP.get(stat_types[k] if k < len(stat_types) else "")
            if not key:
                continue
            if key in primaries:
                primaries[key] = val
            elif key in stats:
                stats[key] = val
        primary_val = max(primaries.values()) if any(primaries.values()) else 0
        stats["primary"] = primary_val

        # 中文名优先，否则英文名
        zh_name = zh.get(sid, {}).get("name")
        en_name = g.get("name")
        if zh_name and "物品" not in zh_name:
            name = zh_name
        elif en_name:
            name = en_name
        else:
            name = f"物品{sid}"

        source_type, source_detail = src_idx.get(iid, ("world", ""))
        if iid in catalyst:
            source_type, source_detail = "catalyst", "化生台"
        drop = zh.get(sid, {}).get("drop")

        is_varies = ilvl <= 0
        if is_varies:
            varies += 1

        items_out.append({
            "id": iid,
            "name": name,
            "slot": slot,
            "baseIlvl": ilvl if ilvl > 0 else None,
            "ilvl": ilvl if ilvl > 0 else None,
            "quality": QUALITY_MAP.get(g.get("quality", "EPIC"), "epic"),
            "stats": stats,
            "primaries": primaries,
            "specIds": [str(x) for x in kl_items.get(iid, {}).get("specIds", [])] or None,
            "set": None,
            "sourceType": source_type,
            "sourceDetail": source_detail,
            "statCombo": kl_items.get(iid, {}).get("stats", []),
            "drop": drop,
            "wowhead": f"https://www.wowhead.com/item={iid}",
            "damijing": f"https://db.damijing.com/item={iid}",
            "crafted": False,
            "sockets": 0,
            "ilvlNote": "装等随难度变化（团本难度/大秘境层数），此处未固定" if is_varies else None,
        })

    # 排序：装等降序，无装等排后
    items_out.sort(key=lambda x: (-(x["ilvl"] or 0), x["slot"]))

    with_ilvl = [x for x in items_out if x["ilvl"]]
    by_source = {"raid": 0, "mplus": 0, "catalyst": 0, "world": 0}
    for x in items_out:
        by_source[x["sourceType"]] = by_source.get(x["sourceType"], 0) + 1

    meta = {
        "patch": "12.1.5", "season": "第二赛季", "seasonNum": 17, "build": 70448,
        "region": "CN", "demo": False, "updated": "2026-11-21",
        "source": "MythicDrake（装等/属性/槽位/品质）+ KeystoneLoot（掉落表/专精/轨道）+ damijing（中文名）",
        "note": ("装等与属性全部来自 MythicDrake 至暗之夜第 2 赛季快照（2026-10-17，649 件），"
                 "中文名来自 damijing。此前版本误用 damijing 的「物品等级」字段，该字段为废数据"
                 "（例如充能沙石指环真实装等 334、该字段标 19），已全部改用 MythicDrake 权威值。"
                 "标注「装等随难度变化」的物品，其装等由团本难度或大秘境层数决定，本表不固定。"),
        "ratingPerPercent": {"crit": 46, "haste": 44, "mastery": 46, "versatility": 54},
        "dr": {"crit": [1380, 1840, 2300], "haste": [1320, 1760, 2200],
               "mastery": [1380, 1840, 2300], "versatility": [1620, 2160, 2700]},
    }

    counts = {
        "items": len(items_out), "withIlvl": len(with_ilvl), "variesIlvl": varies,
        "raids": len(raids), "dungeons": len(dungeons), "tracks": len(tracks),
        "enchants": len(enchants), "catalyst": len(catalyst),
        "bySource": by_source,
    }

    data = {
        "meta": meta, "items": items_out,
        "tracks": tracks,
        "raids": [{"name": zh_raid(r["name"]),
                   "bosses": [{"id": b["id"], "name": zh_boss(b["name"]), "items": b["items"]}
                              for b in r["bosses"]]} for r in raids],
        "dungeons": [{"name": zh_dungeon(d["name"]), "loot": d["loot"]} for d in dungeons],
        "enchants": [{"id": k, "itemId": v} for k, v in sorted(enchants.items())],
        "setNames": {f"S2 · {CLASS_MAP.get(c, c)}": CLASS_MAP.get(c, c) for c in
                     sorted({v["classId"] for v in catalyst.values()})},
        "specMap": {str(k): v for k, v in SPEC_MAP_ITEMS()},
        "classMap": {str(k): v for k, v in CLASS_MAP.items()},
        "counts": counts,
    }

    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("/**\n * 《魔兽世界》12.1.5 第二赛季真实装备数据库\n")
        f.write(" * 装等/属性：MythicDrake 快照 | 掉落表/专精：KeystoneLoot | 中文名：damijing\n */\n")
        f.write("window.WOW_REAL_DATA = ")
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write(";\n")
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"物品总数 {len(items_out)}（有确定装等 {len(with_ilvl)}，随难度 {varies}，跳过非装备 {skipped}）")
    print(f"来源分布 {by_source}")
    print(f"团本 {len(raids)} | 大秘境 {len(dungeons)} | 轨道 {len(tracks)} | 附魔 {len(enchants)} | 套装 {len(catalyst)}")


def SPEC_MAP_ITEMS():
    return sorted(SPEC_NAMES.items())


if __name__ == "__main__":
    main()
