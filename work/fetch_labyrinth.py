#!/usr/bin/env python3
"""fetch_labyrinth.py — 抓取金多赞迷宫（Labyrinth of Kindo'jan）兑换装备的完整数据。

装备来源：瓦杜（Wah'du）用「神话灵魂残片」×3 兑换的 Myth 2/6 装备（装等 321）。
涵盖 4 套护甲（誓言使者/板甲、驭风者/锁甲、雾猎者/皮甲、蹈火者/布甲）
与项链、戒指、武器。

数据源：damijing.com（中文名 + 属性）+ MythicDrake 详情页（英文名 + 权威属性）。
"""
import json
import os
import re
import html
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = os.path.dirname(os.path.abspath(__file__))
INT = os.path.join(BASE, "intermediate")
UA = {"User-Agent": "Mozilla/5.0 Chrome/120"}

# 四个护甲系列（含全部部位）
SERIES = {
    "誓言使者": ["挂披", "胸甲", "战靴", "护手", "面甲", "胫甲", "肩铠", "束带", "板腕"],
    "驭风者": ["面纱", "锁衫", "马靴", "链扣护手", "视面盔", "锁甲裙", "斗篷", "网甲护腕", "斗篷"],
    "雾猎者": ["罩衫", "镶甲", "皮靴", "手套", "风帽", "腿甲", "护肩", "腰带", "腕带"],
    "蹈火者": ["护肩", "长衣", "短靴", "手套", "法冠", "长裤", "肩垫", "宽腰带", "裹腕"],
}


def fetch(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:
            if i == tries - 1:
                return None
    return None


def parse_damijing(page):
    out = {"name": None, "stats": {}, "ilvl": None}
    m = re.search(r"<title>([^<]+?)-魔兽世界", page)
    if m:
        out["name"] = html.unescape(m.group(1)).strip()
    il = re.search(r"global-item-level\">[^<]*?(\d+)", page)
    if il:
        out["ilvl"] = int(il.group(1))
    STAT = {"力量": "strength", "敏捷": "agility", "智力": "intellect",
            "耐力": "stamina", "暴击": "crit", "急速": "haste",
            "精通": "mastery", "全能": "versatility", "闪避": "avoidance",
            "吸血": "leech", "攻击强度": "attackPower"}
    for a in re.finditer(r"color: rgba\([^)]*\)\">\+([0-9,]+)\s*([^<]+?)<", page):
        val = int(a.group(1).replace(",", ""))
        key = STAT.get(html.unescape(a.group(2)).strip())
        if key:
            out["stats"][key] = val
    return out


def main():
    idx = json.load(open(os.path.join(INT, "damijing-index.json"), encoding="utf-8"))
    # 建立 中文名 → id
    by_name = {n: i for i, n in idx.items()}

    targets = []   # (中文名, 期望英文名关键词)
    for series, parts in SERIES.items():
        for p in parts:
            for n in by_name:
                if n.startswith(series) and p in n:
                    targets.append((n, series))
                    break
    # 去重
    seen = set()
    uniq = []
    for n, s in targets:
        if n not in seen:
            seen.add(n)
            uniq.append((n, s))
    # 项链/戒指（MD 已确认 ID）
    for n, iid in [("长蛇绕环", 272148), ("衔尾蛇印玺", 272150)]:
        if n not in seen:
            uniq.append((n, "首饰"))
            seen.add(n)

    print(f"待抓取 {len(uniq)} 件金多赞兑换装备")
    result = {}

    def work(item):
        n, series = item
        iid = by_name.get(n)
        if not iid:
            return n, None
        page = fetch(f"https://db.damijing.com/item/{iid}")
        if not page:
            return n, None
        d = parse_damijing(page)
        d["id"] = int(iid)
        d["series"] = series
        return n, d

    with ThreadPoolExecutor(max_workers=8) as ex:
        for n, d in ex.map(work, uniq):
            if d:
                result[n] = d
    print(f"成功抓取 {len(result)} 件")
    # 统计属性完整度
    withstats = sum(1 for v in result.values() if v["stats"])
    print(f"含属性数值 {withstats} 件")
    for n, v in list(result.items())[:6]:
        print(f"  {n} ({v['id']}): ilvl={v['ilvl']} {v['stats']}")
    json.dump(result, open(os.path.join(INT, "labyrinth-full.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
