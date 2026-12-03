#!/usr/bin/env python3
"""merge_ww_stats.py — 把从 Wowhead 抓到的金多赞装备真实属性合并进 rebuild 流程。

读取 ww-stats-1.json ~ ww-stats-4.json，产出 labyrinth-ww-all.json，
供 rebuild3.py 在重建金多赞条目时使用。
"""
import json
import os

BASE = os.path.dirname(os.path.abspath(__file__))
INT = os.path.join(BASE, "intermediate")

out = {}
for i in range(1, 5):
    p = os.path.join(INT, f"ww-stats-{i}.json")
    if not os.path.exists(p):
        continue
    data = json.load(open(p, encoding="utf-8"))
    for iid, v in data.items():
        out[str(iid)] = v

json.dump(out, open(os.path.join(INT, "labyrinth-ww-all.json"), "w", encoding="utf-8"),
          ensure_ascii=False, indent=1)
print(f"合并完成：{len(out)} 件金多赞装备属性")
for iid, v in list(out.items())[:8]:
    print(f"  {iid}: ilvl={v.get('ilvl')} stats={v.get('stats')}")
