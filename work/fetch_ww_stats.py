#!/usr/bin/env python3
"""fetch_ww_stats.py — 从 Wowhead 逐件抓取金多赞装备的真实属性。

Wowhead 页面包含该装备的完整属性（含 Item Level 321 档的数值），
此前仅查了 MythicDrake / damijing，未逐件抓 Wowhead，导致误以为无数值。
"""
import html
import json
import os
import re
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = os.path.dirname(os.path.abspath(__file__))
INT = os.path.join(BASE, "intermediate")
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0"}


def fetch(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except Exception as e:
            if i == tries - 1:
                print(f"  失败 {url}: {e}")
                return None
    return None


# 属性名 → 标准键
STAT_MAP = {
    "strength": "strength", "agility": "agility", "intellect": "intellect",
    "stamina": "stamina", "critical strike": "crit", "crit": "crit",
    "haste": "haste", "mastery": "mastery", "versatility": "versatility",
    "avoidance": "avoidance", "attack power": "attackPower",
    "leech": "leech", "speed": "speed", "mana": "mana",
}


def parse_ww(page, iid):
    out = {"id": iid, "ilvl": None, "stats": {}, "primaries": {"strength": 0, "agility": 0, "intellect": 0}}
    # 装等：Item Level N
    m = re.search(r"Item Level\s*(\d+)", page, re.I)
    if m:
        out["ilvl"] = int(m.group(1))
    # 属性行：+N 属性名（可能出现 Strength or Intellect 形式）
    # 解析所有 +数字 属性 的行
    for a in re.finditer(r"\+(\d[\d,]*)\s+([A-Za-z][A-Za-z /]+?)(?:\s*\(|<|$)", page):
        val = int(a.group(1).replace(",", ""))
        name = a.group(2).strip().lower()
        # "strength or intellect" → 两个主属性都记
        if "or" in name:
            parts = [p.strip() for p in name.split("or")]
            for p in parts:
                k = STAT_MAP.get(p)
                if k:
                    out["stats"][k] = val
            continue
        k = STAT_MAP.get(name)
        if k:
            out["stats"][k] = val
    # 主属性
    for k in ("strength", "agility", "intellect"):
        if k in out["stats"]:
            out["primaries"][k] = out["stats"][k]
    # 主属性合计
    out["stats"]["primary"] = max(out["primaries"].values())
    return out


def main():
    # 待补全的 29 件（金多赞、无属性）
    raw = json.load(open(os.path.join(INT, "labyrinth-vendor.json"), encoding="utf-8"))
    # 已有真实属性的 9 件（labyrinth-md.json）
    lab = json.load(open(os.path.join(INT, "labyrinth-md.json"), encoding="utf-8"))
    have = {v["id"] for v in lab.values()}

    targets = [(int(iid), v["zh"]) for iid, v in raw.items() if int(iid) not in have]
    print(f"待抓取 {len(targets)} 件金多赞装备属性")

    results = {}
    def work(item):
        iid, zh = item
        # 先尝试带名称的 URL，失败则用纯 ID
        for url in [
            f"https://www.wowhead.com/item={iid}/",
        ]:
            page = fetch(url)
            if page:
                return iid, parse_ww(page, iid)
        return iid, None

    with ThreadPoolExecutor(max_workers=6) as ex:
        for iid, res in ex.map(work, targets):
            if res and res["stats"]:
                results[str(iid)] = res
                print(f"  ✓ {iid}: ilvl={res['ilvl']} {res['stats']}")
            else:
                print(f"  ✗ {iid} 未抓到")
    print(f"\n成功 {len(results)}/{len(targets)}")
    json.dump(results, open(os.path.join(INT, "ww-labyrinth-stats.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
