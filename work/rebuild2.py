#!/usr/bin/env python3
"""rebuild2.py — 最终重建 real_data.js（真实数据）。

权威源：
  装等/属性/槽位/品质/掉落来源 → MythicDrake（md-full3.json，649 件完整卡片）
  中文名 → damijing（zh-extra.json 补全，全部 563 件有中文名）
  掉落表/专精/轨道/套装/附魔 → KeystoneLoot 官方仓库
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

PLACE_ZH = {
    "Ulduar": "奥杜尔",
    "Kings' Rest": "诸王之眠",
    "Temple of Sethraliss": "塞塔里斯神庙",
    "Ruby Life Pools": "红玉新生法池",
    "The Venomous Abyss": "烈毒之渊",
    "The Blinding Vale": "夺目谷",
    "Murder Row": "密谋小径",
    "Voidscar Arena": "虚空之痕竞技场",
    "Den of Nalorakk": "纳洛拉克的洞穴",
    "Midnight": "至暗之夜",
    "The Tidebound Grotto": "潮缚石窟",
    "Altar of Fangs": "毒牙祭坛",
    "The Unbinding of Kith'ix": "基希克斯破封",
}
RAID_PLACES = {"烈毒之渊", "潮缚石窟", "基希克斯破封", "奥杜尔"}
# KeystoneLoot 的副本/团本注释为德语，需单独映射
KL_PLACE_ZH = {
    "Die Königsruh": "诸王之眠",
    "Der Tempel von Sethraliss": "塞塔里斯神庙",
    "Rubinlebensbecken": "红玉新生法池",
    "Das blendende Tal": "夺目谷",
    "Arena der Leerennarbe": "虚空之痕竞技场",
    "Nalorakks Bau": "纳洛拉克的洞穴",
    "Mördergasse": "密谋小径",
    "Altar der Fänge": "毒牙祭坛",
    "Die Gezeitengebundene Grotte": "潮缚石窟",
    "Der Giftige Abgrund": "烈毒之渊",
    "Die Entfesslung von Kith'ix": "基希克斯破封",
}
KL_BOSS_ZH = {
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
BOSS_ZH = {
    "Flame Leviathan": "烈焰巨兽", "Razorscale": "锋鳞", "The Assembly of Iron": "钢铁议会",
    "XT-002 Deconstructor": "XT-002 拆解者", "Dazar, The First King": "始皇达萨",
    "Galvazzt": "加瓦兹特", "Merektha": "米利克萨", "Avatar of Sethraliss": "塞塔里斯的化身",
    "Adderis and Aspix": "阿德里斯和阿斯匹克斯", "The Council of Tribes": "部族议会",
    "The Golden Serpent": "黄金风蛇", "Mchimba the Embalmer": "殓尸者姆沁巴",
    "Kyrakka and Erkhart Stormvein": "基拉卡与厄克哈特·风脉",
    "Melidrussa Chillworn": "梅莉杜莎·寒妆", "Kokia Blazehoof": "柯姬雅·焰蹄",
    "Sszorak": "斯索拉克", "Lightwarden Ruia": "护光者鲁伊亚", "Zaen Bladesorrow": "赞恩·刃悲",
    "Charonus": "煞戎努斯", "Taz'Rah": "塔兹拉尔", "Xathuux the Annihilator": "歼灭者萨祖克斯",
    "Nalorakk": "纳洛拉克", "Ikuzz the Light Hunter": "圣光猎手伊库兹",
    "Kystia Manaheart": "凯斯媞亚·魔力之心", "Sentinel of Winter": "寒冬哨兵",
    "Atroxus": "阿特洛苏斯", "The Hoardmonger": "囤宝狂人",
    "Lightblossom Trinity": "光明众花", "Lithiel Cinderfury": "利希尔·烬怒",
    "Ziekket": "兹欧凯特", "Cragpine": "克拉格平", "Lu'ashal": "鲁阿夏尔",
    "Predaxas": "普雷达萨斯", "Thorm'belan": "索姆贝兰",
    "Entombed Sentinels": "陵寝哨兵", "The Lost Explorers": "迷失的探险者",
    "Nymrissa Wavecaller": "尼姆瑞莎·唤波者", "Ula'tek": "乌拉特克",
    "Nek'zali the Soulcoiler": "盘魂者内克扎莉", "Vashnik the Malignant": "万毒邪祟者瓦什尼克",
    "The Coiled Altar": "盘卷祭坛", "The Twin Fangs": "双子毒牙",
    "Zul'jan": "祖尔加", "The Writhing Coil": "扭缠盘蛇", "Rav'i": "拉维",
    "Kith'ix": "基希克斯",
}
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


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def match_brace(text, open_pos):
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


def parse_kl_items():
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
        out[iid] = {"stats": [int(x.strip()) for x in stm.group(1).split(",") if x.strip()] if stm else [],
                    "specIds": specs}
    return out


def parse_raids():
    raw = read(os.path.join(KL, "data", "raids.lua"))
    raids = []
    for rm in re.finditer(r"\{\s*--\[\[name = \"([^\"]+)\",\]\]\s*journalInstanceId", raw):
        start = rm.start()
        end = match_brace(raw, start)
        block = raw[start:end + 1]
        bosses = []
        for bm in re.finditer(r"\{\s*--\[\[name = \"([^\"]+)\",\]\]\s*bossId = (\d+)", block):
            b_start = bm.start()
            b_end = match_brace(block, b_start)
            bb = block[b_start:b_end + 1]
            lm = re.search(r"lootTable\s*=\s*\{", bb)
            ids = []
            if lm:
                lt_start = lm.end() - 1
                lt_end = match_brace(bb, lt_start)
                for em in re.finditer(r"\[(\d+)\]\s*=\s*\{([^}]*)\}", bb[lt_start + 1:lt_end]):
                    ids += [int(x) for x in em.group(2).split(",") if x.strip()]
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
    labels = {"veteran": "老兵", "champion": "勇士", "hero": "英雄", "myth": "神话"}
    out = []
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


def main():
    md = load(os.path.join(INT, "md-full3.json"))
    zh_extra = load(os.path.join(INT, "zh-extra.json"))
    kl_raw = load(os.path.join(INT, "real_data_raw.json"))
    kl_items = parse_kl_items()
    catalyst = parse_catalyst()
    enchants = parse_enchants()
    tracks = parse_tracks()
    raids = parse_raids()
    dungeons = parse_dungeons()

    zh = {}
    for it in kl_raw["items"]:
        zh[str(it["id"])] = it.get("name")
    zh.update(zh_extra)

    items_out = []
    varies = 0
    for sid, g in md.items():
        try:
            iid = int(sid)
        except ValueError:
            continue
        slot = SLOT_MAP.get(g.get("inventoryType"))
        if not slot:
            continue

        stats_txt = g.get("stats") or []
        types = g.get("statTypes") or []
        stats = {"primary": 0, "stamina": 0, "crit": 0, "haste": 0, "mastery": 0, "versatility": 0}
        primaries = {"strength": 0, "agility": 0, "intellect": 0}
        for k, txt in enumerate(stats_txt):
            num = re.search(r"([\d,]+)", txt)
            if not num:
                continue
            val = int(num.group(1).replace(",", ""))
            key = STAT_MAP.get(types[k] if k < len(types) else "")
            if not key:
                continue
            if key in primaries:
                primaries[key] = val
            elif key in stats:
                stats[key] = val
        stats["primary"] = max(primaries.values()) if any(primaries.values()) else 0

        # 来源：MD 卡片 srcText（"Boss · Place"）
        src_text = (g.get("srcText") or "").strip()
        boss_zh = place_zh = ""
        if " · " in src_text:
            b, p = src_text.split(" · ", 1)
            boss_zh = BOSS_ZH.get(b.strip(), b.strip())
            place_zh = PLACE_ZH.get(p.strip(), p.strip())
        elif src_text:
            place_zh = PLACE_ZH.get(src_text, src_text)

        if iid in catalyst:
            stype, sdetail = "catalyst", "化生台"
        elif place_zh in RAID_PLACES:
            stype = "raid"
            sdetail = f"{place_zh} · {boss_zh}" if boss_zh else place_zh
        elif place_zh and place_zh not in ("至暗之夜",):
            stype, sdetail = "mplus", place_zh
        elif place_zh:
            stype, sdetail = "world", place_zh
        else:
            stype, sdetail = "world", "未标注来源"

        ilvl = g.get("itemLevel") or 0
        if ilvl <= 0:
            varies += 1

        name = zh.get(sid) or g.get("name") or f"物品{sid}"

        items_out.append({
            "id": iid, "name": name, "slot": slot,
            "baseIlvl": ilvl if ilvl > 0 else None,
            "ilvl": ilvl if ilvl > 0 else None,
            "quality": QUALITY_MAP.get(g.get("quality", "EPIC"), "epic"),
            "stats": stats, "primaries": primaries,
            "specIds": [str(x) for x in kl_items.get(iid, {}).get("specIds", [])] or None,
            "set": None, "sourceType": stype, "sourceDetail": sdetail,
            "statCombo": kl_items.get(iid, {}).get("stats", []),
            "drop": boss_zh or None,
            "wowhead": f"https://www.wowhead.com/item={iid}",
            "damijing": f"https://db.damijing.com/item={iid}",
            "crafted": False, "sockets": 0,
            "ilvlNote": "装等随难度变化" if ilvl <= 0 else None,
        })

    items_out.sort(key=lambda x: (-(x["ilvl"] or 0), x["slot"]))
    with_ilvl = [x for x in items_out if x["ilvl"]]
    by_source = {"raid": 0, "mplus": 0, "catalyst": 0, "world": 0}
    for x in items_out:
        by_source[x["sourceType"]] = by_source.get(x["sourceType"], 0) + 1

    meta = {
        "patch": "12.1.5", "season": "第二赛季", "seasonNum": 17, "build": 70448,
        "region": "CN", "demo": False, "updated": "2026-11-21",
        "source": "MythicDrake（装等/属性/来源）+ damijing（中文名）+ KeystoneLoot（掉落表/专精/轨道）",
        "note": ("装等与属性全部来自 MythicDrake 至暗之夜第 2 赛季快照（2026-10-17，649 件），"
                 "中文名来自 damijing。旧版本误用 damijing 的「物品等级」字段（该字段为废数据，"
                 "例如充能沙石指环真实 334、该字段标 19），已全部改用 MythicDrake 权威值。"
                 "「装等随难度变化」的物品由团本难度或大秘境层数决定，本表不固定其装等。"),
        "ratingPerPercent": {"crit": 46, "haste": 44, "mastery": 46, "versatility": 54},
        "dr": {"crit": [1380, 1840, 2300], "haste": [1320, 1760, 2200],
               "mastery": [1380, 1840, 2300], "versatility": [1620, 2160, 2700]},
    }

    data = {
        "meta": meta, "items": items_out, "tracks": tracks,
        "raids": [{"name": KL_PLACE_ZH.get(r["name"], r["name"]),
                   "bosses": [{"id": b["id"], "name": KL_BOSS_ZH.get(b["name"], b["name"]), "items": b["items"]}
                              for b in r["bosses"]]} for r in raids],
        "dungeons": [{"name": KL_PLACE_ZH.get(d["name"], d["name"]), "loot": d["loot"]} for d in dungeons],
        "enchants": [{"id": k, "itemId": v} for k, v in sorted(enchants.items())],
        "setNames": {f"S2 · {CLASS_MAP.get(c, c)}": CLASS_MAP.get(c, c)
                     for c in sorted({v["classId"] for v in catalyst.values()})},
        "specMap": {str(k): v for k, v in SPEC_NAMES.items()},
        "classMap": {str(k): v for k, v in CLASS_MAP.items()},
        "counts": {"items": len(items_out), "withIlvl": len(with_ilvl), "variesIlvl": varies,
                   "raids": len(raids), "dungeons": len(dungeons), "tracks": len(tracks),
                   "enchants": len(enchants), "catalyst": len(catalyst), "bySource": by_source},
    }

    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("/**\n * 《魔兽世界》12.1.5 第二赛季真实装备数据库\n")
        f.write(" * 装等/属性/来源：MythicDrake | 中文名：damijing | 掉落表/专精：KeystoneLoot\n */\n")
        f.write("window.WOW_REAL_DATA = ")
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write(";\n")
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"物品 {len(items_out)}（确定装等 {len(with_ilvl)}，随难度 {varies}）")
    print(f"来源 {by_source}")
    print(f"团本 {len(raids)} | 大秘境 {len(dungeons)} | 轨道 {len(tracks)} | 附魔 {len(enchants)} | 套装 {len(catalyst)}")


if __name__ == "__main__":
    main()
