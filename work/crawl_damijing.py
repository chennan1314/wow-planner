#!/usr/bin/env python3
"""crawl_damijing.py — 翻页抓取 db.damijing.com 的物品索引（中文名 + 物品 ID）。

用途：为金多赞迷宫（Labyrinth of Kindo'jan）兑换装备等 MD 快照未收录的条目补齐
中文名、装等与属性。

damijing 列表：https://db.damijing.com/item/search/-1?pagesize=N&pageindex=M
每页最多返回约 80 条，需持续翻页直到没有新条目。
"""
import html
import json
import os
import re
import sys
import time
import urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(BASE, "intermediate", "damijing-index.json")
UA = {"User-Agent": "Mozilla/5.0 Chrome/120"}


def fetch(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read().decode("utf-8", "replace")
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(1 + i)
    return ""


def parse_page(page):
    """从列表页提取 {itemId: 中文名}。

    条目结构：<a href="https://db.damijing.com/item/12345"> ... <span>中文名</span> ... </a>
    """
    out = {}
    pat = re.compile(
        r'href="(?:https://db\.damijing\.com)?/item/(\d+)"[^>]*>(.*?)</a>', re.S)
    for m in pat.finditer(page):
        iid, inner = m.group(1), m.group(2)
        sp = re.search(r"<span>([^<]+)</span>", inner)
        if sp:
            name = html.unescape(sp.group(1)).strip()
            if name:
                out[iid] = name
    return out


def main():
    pagesize = 80
    index = {}
    seen_pages = 0
    page = 1
    while True:
        url = f"https://db.damijing.com/item/search/-1?pagesize={pagesize}&&pageindex={page}"
        try:
            p = fetch(url)
        except Exception as e:
            print(f"  第 {page} 页失败：{e}")
            break
        got = parse_page(p)
        new = {k: v for k, v in got.items() if k not in index}
        seen_pages += 1
        if not got:
            print(f"  第 {page} 页无条目，停止")
            break
        index.update(got)
        print(f"  第 {page} 页：本页 {len(got)} 条，新增 {len(new)} 条，累计 {len(index)}")
        if not new:
            print("  无新增条目，停止")
            break
        page += 1
        if page > 400:
            break
        time.sleep(0.25)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(index, f, ensure_ascii=False, indent=1)
    print(f"\n完成：{len(index)} 条物品索引（翻页 {seen_pages} 页）→ {OUT}")


if __name__ == "__main__":
    main()
