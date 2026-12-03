#!/usr/bin/env python3
"""fetch_labyrinth_md.py — 用 MythicDrake 详情页抓金多赞兑换装备的权威属性。

damijing 的装等与属性是旧装等量级（例：272230 真实 321，damijing 给 206），
这些装备必须以 MythicDrake 为准。

MD 详情页 URL：https://mythicdrake.com/items/<slug>-<id>/，slug 由英文名生成。
物品 ID 取自 damijing 索引（damijing 用的是游戏内真实 item id）。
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

# 瓦杜商店装备：英文名 → (中文名, 部位)
ITEMS = [
    ("Pledgebearer's Pall", "誓言使者挂披", "back"),
    ("Galerider's Veil", "驭风者面纱", "back"),
    ("Miststalker's Shroud", "雾猎者罩衫", "back"),
    ("Pyrewalker's Mantle", "蹈火者的护肩", "back"),
    ("Anguine Gyre", "长蛇绕环", "finger"),
    ("Ouroboric Signet", "衔尾蛇印玺", "finger"),
    ("Pledgebearer's Splints", "誓言使者板腕", "wrist"),
    ("Pledgebearer's Girdle", "誓言使者束带", "waist"),
    ("Pledgebearer's Pauldrons", "誓言使者肩铠", "shoulder"),
    ("Pledgebearer's Poleyns", "誓言使者胫甲", "legs"),
    ("Pledgebearer's Mask", "誓言使者面甲", "head"),
    ("Pledgebearer's Gauntlets", "誓言使者护手", "hands"),
    ("Pledgebearer's Sabatons", "誓言使者战靴", "feet"),
    ("Pledgebearer's Cuirass", "誓言使者胸甲", "chest"),
    ("Galerider's Mesh Wraps", "驭风者网甲护腕", "wrist"),
    ("Galerider's Mail Skirt", "驭风者锁甲裙", "waist"),
    ("Galerider's Mantle", "驭风者斗篷", "shoulder"),
    ("Galerider's Chausses", "驭风者马靴", "legs"),
    ("Galerider's Gaze", "驭风者视面盔", "head"),
    ("Galerider's Chain Clasps", "驭风者链扣护手", "hands"),
    ("Galerider's Footguards", "驭风者马靴", "feet"),
    ("Galerider's Byrnie", "驭风者锁衫", "chest"),
    ("Miststalker's Wristbands", "雾猎者腕带", "wrist"),
    ("Miststalker's Cinch", "雾猎者腰带", "waist"),
    ("Miststalker's Spaulders", "雾猎者护肩", "shoulder"),
    ("Miststalker's Cuisses", "雾猎者腿甲", "legs"),
    ("Miststalker's Cowl", "雾猎者风帽", "head"),
    ("Miststalker's Grips", "雾猎者手套", "hands"),
    ("Miststalker's Striders", "雾猎者皮靴", "feet"),
    ("Miststalker's Brigandine", "雾猎者镶甲", "chest"),
    ("Pyrewalker's Wraps", "蹈火者的裹腕", "wrist"),
    ("Pyrewalker's Obi", "蹈火者的宽腰带", "waist"),
    ("Pyrewalker's Mantlet", "蹈火者的肩垫", "shoulder"),
    ("Pyrewalker's Treads", "蹈火者的长裤", "legs"),
    ("Pyrewalker's Miter", "蹈火者的法冠", "head"),
    ("Pyrewalker's Gloves", "蹈火者的手套", "hands"),
    ("Pyrewalker's Buskins", "蹈火者的短靴", "feet"),
    ("Pyrewalker's Doublet", "蹈火者的长衣", "chest"),
]
# 项链/武器 damijing 未收录英文名，用 MD 详情页按 slug+已知 id 试
EXTRA = [
    ("Serpentine Talisman", "neck"), ("Whispering Periapt", "neck"),
    ("Hex Loop", "finger"), ("Colubrine Band", "finger"),
    ("Spirit-Reaver", "mainHand"), ("Wailing Bulwark", "offHand"),
    ("Soulsinger's Horn", "offHand"), ("Realm Splitter", "mainHand"),
    ("Enshrined Ceremonial Scepter", "mainHand"), ("Harrowed Partisan", "mainHand"),
    ("Exhumed Soul-Cleaver", "mainHand"), ("Recurve Wisp-Shooter", "mainHand"),
    ("Spiritbound Focus", "mainHand"), ("Bonedust Pestle", "mainHand"),
    ("Soulsealer's Headstone", "mainHand"), ("Forgotten Eidolon's Dagger", "mainHand"),
    ("Mask-Etcher", "mainHand"), ("Unconfined Labrys", "mainHand"),
]

STAT_MAP = {
    "STAMINA": "stamina", "STRENGTH": "strength", "AGILITY": "agility", "INTELLECT": "intellect",
    "CRIT_RATING": "crit", "HASTE_RATING": "haste", "MASTERY_RATING": "mastery",
    "VERSATILITY": "versatility", "COMBAT_RATING_AVOIDANCE": "avoidance",
    "COMBAT_RATING_SPEED": "speed", "COMBAT_RATING_LIFESTEAL": "leech",
}


def slugify(name):
    s = name.lower().replace("'", "").replace("’", "")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def fetch(url, tries=2):
    for _ in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:
            pass
    return None


def parse_md(page):
    m = re.search(r'data-gear-details="([^"]*)"', page)
    if not m:
        return None
    try:
        return json.loads(html.unescape(m.group(1)))
    except Exception:
        return None


def main():
    idx = json.load(open(os.path.join(INT, "damijing-index.json"), encoding="utf-8"))
    by_name = {n: int(i) for i, n in idx.items()}

    results = {}

    def work(t):
        en, zh, slot = t
        iid = by_name.get(zh)
        if not iid:
            return None
        slug = slugify(en)
        p = fetch(f"https://mythicdrake.com/items/{slug}-{iid}/")
        if not p:
            return None
        j = parse_md(p)
        if not j or j.get("itemId") != iid:
            return None
        stats = {"primary": 0, "stamina": 0, "crit": 0, "haste": 0, "mastery": 0, "versatility": 0}
        primaries = {"strength": 0, "agility": 0, "intellect": 0}
        types = j.get("statTypes") or []
        for k, txt in enumerate(j.get("stats") or []):
            num = re.search(r"([\d,]+)", txt)
            if not num:
                continue
            val = int(num.group(1).replace(",", ""))
            key = STAT_MAP.get(types[k] if k < len(types) else "")
            if key in primaries:
                primaries[key] = val
            elif key in stats:
                stats[key] = val
        stats["primary"] = max(primaries.values()) if any(primaries.values()) else 0
        return en, {"id": iid, "zh": zh, "slot": slot,
                    "ilvl": j.get("itemLevel") or 0, "stats": stats,
                    "primaries": primaries, "mdSlot": j.get("inventoryType")}

    with ThreadPoolExecutor(max_workers=8) as ex:
        for r in ex.map(work, ITEMS):
            if r:
                results[r[0]] = r[1]
    print(f"MD 详情页命中 {len(results)}/{len(ITEMS)}")

    # EXTRA（项链/武器）：用 MD 列表页全量 slug 表反查
    import subprocess
    out = subprocess.run(["node", "-e", """
(async()=>{
  const r=await fetch("https://mythicdrake.com/items/?q=",{headers:{"User-Agent":"Mozilla/5.0"}});
  const t=await r.text();
  const m={};
  for(const x of t.matchAll(/href="\\/items\\/([a-z0-9-]+)-(\\d+)\\//g)) m[x[1]]=parseInt(x[2]);
  require("fs").writeFileSync(process.argv[1],JSON.stringify(m));
  console.log("slug表:",Object.keys(m).length);
})();
""", os.path.join(INT, "md-slugs.json")], capture_output=True, text=True)
    print(out.stdout.strip() or out.stderr.strip())

    slugs = json.load(open(os.path.join(INT, "md-slugs.json"), encoding="utf-8"))

    def work2(t):
        en, slot = t
        iid = slugs.get(slugify(en))
        if not iid:
            return None
        p = fetch(f"https://mythicdrake.com/items/{slugify(en)}-{iid}/")
        if not p:
            return None
        j = parse_md(p)
        if not j:
            return None
        stats = {"primary": 0, "stamina": 0, "crit": 0, "haste": 0, "mastery": 0, "versatility": 0}
        primaries = {"strength": 0, "agility": 0, "intellect": 0}
        types = j.get("statTypes") or []
        for k, txt in enumerate(j.get("stats") or []):
            num = re.search(r"([\d,]+)", txt)
            if not num:
                continue
            val = int(num.group(1).replace(",", ""))
            key = STAT_MAP.get(types[k] if k < len(types) else "")
            if key in primaries:
                primaries[key] = val
            elif key in stats:
                stats[key] = val
        stats["primary"] = max(primaries.values()) if any(primaries.values()) else 0
        return en, {"id": iid, "zh": None, "slot": slot,
                    "ilvl": j.get("itemLevel") or 0, "stats": stats,
                    "primaries": primaries, "mdSlot": j.get("inventoryType"),
                    "enName": j.get("itemName")}

    with ThreadPoolExecutor(max_workers=8) as ex:
        for r in ex.map(work2, EXTRA):
            if r:
                results[r[0]] = r[1]
    print(f"含项链/武器后共 {len(results)} 件")

    json.dump(results, open(os.path.join(INT, "labyrinth-md.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    for en, v in list(results.items())[:5]:
        print(f"  {en} ({v['id']}): ilvl={v['ilvl']} {v['stats']}")


if __name__ == "__main__":
    main()
