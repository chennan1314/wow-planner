#!/usr/bin/env python3
"""regen_vendor.py — 从 damijing-index.json 重新生成金多赞货架清单。

关键点：
- 保留全部 ID，**不按中文名去重**（同名不同部位，如「驭风者马靴」272248 脚部 / 272251 腿部）。
- 按名称里的部件词匹配槽位。
"""
import json
import os

BASE = os.path.dirname(os.path.abspath(__file__))
INT = os.path.join(BASE, "intermediate")

SERIES = ["誓言使者", "驭风者", "雾猎者", "蹈火者"]

# 部件 → 槽位（按出现顺序优先匹配，避免「马靴」误匹配「胫甲」等）
PART_SLOT = [
    ("挂披", "back"), ("面纱", "back"), ("罩衫", "chest"), ("锁衫", "chest"),
    ("斗篷", "shoulder"), ("披风", "back"),
    ("胸甲", "chest"), ("锁甲", "chest"), ("镶甲", "chest"), ("长衣", "chest"),
    ("外衣", "chest"), ("锁甲裙", "waist"), ("战裙", "waist"),
    ("护肩", "shoulder"), ("肩垫", "shoulder"), ("肩铠", "shoulder"),
    ("面甲", "head"), ("视面盔", "head"), ("风帽", "head"), ("兜帽", "head"),
    ("法冠", "head"), ("头饰", "head"), ("面具", "head"),
    ("护手", "hands"), ("链扣护手", "hands"), ("手套", "hands"), ("板腕", "wrist"),
    ("胫甲", "legs"), ("腿甲", "legs"), ("长裤", "legs"),
    ("马靴", "feet"), ("短靴", "feet"), ("皮靴", "feet"), ("长靴", "feet"),
    ("战靴", "feet"), ("束带", "waist"), ("宽腰带", "waist"), ("腰带", "waist"),
    ("裹腕", "wrist"), ("护腕", "wrist"), ("腕带", "wrist"), ("护肩片", "shoulder"),
]


def main():
    idx = json.load(open(os.path.join(INT, "damijing-index.json"), encoding="utf-8"))
    md = json.load(open(os.path.join(INT, "md-full3.json"), encoding="utf-8"))
    md_ids = {int(k) for k in md.keys()}

    out = {}
    # 同名部件但实测部位不同（damijing 实测）：名称匹配会误判，按 ID 修正。
    OVERRIDE = {272251: "legs", 272248: "feet"}
    for iid, name in idx.items():
        iid = int(iid)
        if not any(name.startswith(s) for s in SERIES):
            continue
        slot = None
        for part, s in PART_SLOT:
            if part in name:
                slot = s
                break
        if not slot:
            continue
        if iid in OVERRIDE:
            slot = OVERRIDE[iid]
        out[str(iid)] = {"id": iid, "zh": name, "slot": slot, "inMD": iid in md_ids}

    json.dump(out, open(os.path.join(INT, "labyrinth-vendor.json"), "w", encoding="utf-8"),
              ensure_ascii=False, indent=1)
    total = len(out)
    inmd = sum(1 for v in out.values() if v["inMD"])
    print(f"瓦杜货架清单：{total} 件（其中 MD 有权威属性 {inmd} 件）")
    # 同名但不同部位的告警
    byname = {}
    for v in out.values():
        byname.setdefault(v["zh"], []).append((v["id"], v["slot"]))
    dup = {n: lst for n, lst in byname.items() if len(lst) > 1}
    if dup:
        print("同名多部位（已按 ID 保留）：")
        for n, lst in dup.items():
            print(f"  {n}: " + ", ".join(f"{i}({s})" for i, s in lst))


if __name__ == "__main__":
    main()
