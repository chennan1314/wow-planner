#!/usr/bin/env python3
"""gen_frontend_data.py — 把中间 JSON 转成前端 real_data.js。

产出 window.WOW_REAL_DATA = {...}，schema 见提示词第六节。
"""
import json
import os

BASE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.join(BASE, "intermediate", "real_data_raw.json")
OUT_JS = os.path.join(BASE, "..", "real_data.js")
OUT_JSON = os.path.join(BASE, "..", "items.example.json")

# 专精/职业映射（WoW 标准）
CLASS_MAP = {
    1: "战士", 2: "圣骑士", 3: "猎人", 4: "盗贼", 5: "牧师",
    6: "死亡骑士", 7: "萨满祭司", 8: "法师", 9: "术士", 10: "德鲁伊",
    11: "武僧", 12: "唤魔师", 13: "恶魔猎手",
}

# 专精 ID → 名称（常用专精）
SPEC_NAMES = {
    # 战士
    71: "战士·武器", 72: "战士·狂暴", 73: "战士·防护",
    # 圣骑士
    65: "圣骑士·惩戒", 66: "圣骑士·神圣", 70: "圣骑士·防护",
    # 死亡骑士
    250: "死亡骑士·鲜血", 251: "死亡骑士·冰霜", 252: "死亡骑士·邪恶",
    # 德鲁伊
    253: "德鲁伊·平衡", 254: "德鲁伊·野性", 255: "德鲁伊·恢复",
    # 猎人
    256: "猎人·野兽掌握", 257: "猎人·生存", 258: "猎人·射击",
    # 盗贼
    259: "盗贼·刺杀", 260: "盗贼·战斗", 261: "盗贼·敏锐",
    # 萨满
    262: "萨满·元素", 263: "萨满·增强", 264: "萨满·恢复",
    # 法师
    62: "法师·奥术", 63: "法师·火焰", 64: "法师·冰霜",
    # 术士
    265: "术士·痛苦", 266: "术士·恶魔", 267: "术士·毁灭",
    # 牧师
    268: "牧师·戒律", 269: "牧师·神圣", 270: "牧师·暗影",
    # 武僧
    102: "武僧·酒仙", 103: "武僧·踏风", 104: "武僧·织雾", 105: "武僧·通用",
    # 唤魔师
    1467: "唤魔师·湮灭", 1468: "唤魔师·增辉", 1473: "唤魔师·恩护",
    # 恶魔猎手
    577: "恶魔猎手·浩劫", 581: "恶魔猎手·复仇", 1480: "恶魔猎手·通用",
}

# 副属性组合编码 → 名称
STAT_COMBO_NAME = {0: "暴击", 1: "急速", 2: "精通", 3: "全能"}

# 来源类型中文名
SOURCE_LABELS = {
    "raid": "团本", "mplus": "大秘境", "catalyst": "化生台", "world": "世界",
}


def main():
    with open(RAW, encoding="utf-8") as f:
        raw = json.load(f)

    items = raw["items"]
    raids = raw["raids"]
    dungeons = raw["dungeons"]
    tracks = raw["tracks"]
    enchants = raw["enchants"]
    catalyst = raw["catalyst"]

    # 构建 setNames（套装名，来自 catalyst 的 classId）
    set_names = {}
    for c in catalyst:
        cid = c["classId"]
        class_name = CLASS_MAP.get(cid, f"职业{cid}")
        set_names[f"S2 · {class_name}"] = class_name

    # 构建 specMap / classMap
    spec_map = {}
    for sid, sname in SPEC_NAMES.items():
        spec_map[str(sid)] = sname

    class_map = {str(k): v for k, v in CLASS_MAP.items()}

    # 统计
    by_source = {"raid": 0, "mplus": 0, "catalyst": 0, "world": 0}
    for it in items:
        by_source[it["sourceType"]] = by_source.get(it["sourceType"], 0) + 1

    counts = {
        "items": len(items),
        "raids": len(raids),
        "dungeons": len(dungeons),
        "tracks": len(tracks),
        "enchants": len(enchants),
        "catalyst": len(catalyst),
        "bySource": by_source,
    }

    meta = {
        "patch": "12.1.5",
        "season": "第二赛季",
        "seasonNum": 17,
        "build": 70448,
        "region": "CN",
        "demo": False,
        "updated": "2026-11-20",
        "source": "KeystoneLoot (items.lua) + damijing.com",
        "note": (
            "装备名称、装等、属性、掉落 boss 均来自 damijing.com 真实抓取；"
            "槽位、专精适配、副属性组合、掉落表、升级轨道来自 KeystoneLoot 官方仓库。"
            "装等为物品原始掉落形态，赛季可通过纹章升级，面板不模拟升级增长。"
        ),
        "ratingPerPercent": {"crit": 46, "haste": 44, "mastery": 46, "versatility": 54},
        "dr": {
            "crit": [1380, 1840, 2300],
            "haste": [1320, 1760, 2200],
            "mastery": [1380, 1840, 2300],
            "versatility": [1620, 2160, 2700],
        },
    }

    # 装备数据：把 specIds 的 key 统一为字符串
    out_items = []
    for it in items:
        out_items.append({
            "id": it["id"],
            "name": it["name"],
            "slot": it["slot"],
            "baseIlvl": it["baseIlvl"],
            "ilvl": it["ilvl"],
            "quality": it["quality"],
            "stats": it["stats"],
            "primaries": it["primaries"],
            "specIds": [str(x) for x in it["specIds"]] if it["specIds"] else None,
            "set": it["set"],
            "sourceType": it["sourceType"],
            "sourceDetail": it["sourceDetail"],
            "statCombo": it["statCombo"],
            "drop": it["drop"],
            "wowhead": it["wowhead"],
            "damijing": it["damijing"],
            "crafted": it["crafted"],
            "sockets": it["sockets"],
        })

    data = {
        "meta": meta,
        "items": out_items,
        "tracks": tracks,
        "raids": raids,
        "dungeons": dungeons,
        "enchants": [{"id": e["id"], "itemId": e["itemId"]} for e in enchants],
        "setNames": set_names,
        "specMap": spec_map,
        "classMap": class_map,
        "counts": counts,
    }

    # 写 real_data.js
    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("/**\n * 《魔兽世界》12.1.5 第二赛季真实装备数据库\n *\n")
        f.write(" * 数据来源：KeystoneLoot 官方仓库（槽位/专精/掉落表/升级轨道）\n")
        f.write(" *            + damijing.com（中文名/装等/属性/掉落 boss）\n")
        f.write(" * 加载方式：<script src=\"real_data.js\"></script>\n")
        f.write(" */\n")
        f.write("window.WOW_REAL_DATA = ")
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write(";\n")

    # 写 items.example.json（模板）
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"real_data.js: {len(out_items)} 件物品")
    print(f"来源分布: {by_source}")
    print(f"团本 {len(raids)}，大秘境 {len(dungeons)}，轨道 {len(tracks)}，附魔 {len(enchants)}，套装 {len(catalyst)}")


if __name__ == "__main__":
    main()
