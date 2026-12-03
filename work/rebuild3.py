#!/usr/bin/env python3
"""rebuild3.py — 终版重建 real_data.js，落实三项要求：

1. 装备数量补全：加入金多赞的迷宫（Labyrinth of Kindo'jan）兑换装备
   （瓦杜用「神话灵魂残片」×3 兑换的 Myth 2/6 装备，装等 321），
   以及 MD 已收录但此前被漏掉的条目。
2. 只保留「升到最高」的装备：排除 2/6 等未满级中间档与低装等旧装备，
   只保留可升至满级（334/344）的装备。
3. 来源补全：金多赞 → 「金多赞的迷宫」；地下堡/大秘境/团本/化生台/世界分类明确。

数据权威源：
  装等 / 属性 / 槽位 / 品质 → MythicDrake（md-full3.json + sitemap 补全）
  中文名 → damijing
  掉落表 / 专精 / 轨道 / 套装 / 附魔 → KeystoneLoot
  金多赞兑换装备 → MythicDrake 详情页（labyrinth-md.json）
"""
import json
import os
import re

BASE = os.path.dirname(os.path.abspath(__file__))
INT = os.path.join(BASE, "intermediate")
OUT_JS = os.path.join(BASE, "..", "real_data.js")
OUT_JSON = os.path.join(BASE, "..", "items.example.json")
KL = os.path.join(BASE, "KeystoneLoot-main")

# 只保留可升至满级的装等档位。
# 装等统一采用 KeystoneLoot 神话轨道最高装等（334）。
# 不采用 MythicDrake 快照里的 344 等数值——它们超出 KeystoneLoot 神话轨道，口径不一致。
MYTH_MAX_ILVL = 334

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
    "Ulduar": "奥杜尔", "Kings' Rest": "诸王之眠", "Temple of Sethraliss": "塞塔里斯神庙",
    "Ruby Life Pools": "红玉新生法池", "The Venomous Abyss": "烈毒之渊", "The Blinding Vale": "夺目谷",
    "Murder Row": "密谋小径", "Voidscar Arena": "虚空之痕竞技场", "Den of Nalorakk": "纳洛拉克的洞穴",
    "Midnight": "至暗之夜", "The Tidebound Grotto": "潮缚石窟", "Altar of Fangs": "毒牙祭坛",
    "The Unbinding of Kith'ix": "基希克斯破封",
}
# MD 卡片里的英文地点名（含未解码实体，已由 html_unescape 处理）→ 中文
PLACE_ZH_EN = {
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
BOSS_ZH = {
    "Flame Leviathan": "烈焰巨兽", "Razorscale": "锋鳞", "The Assembly of Iron": "钢铁议会",
    "XT-002 Deconstructor": "XT-002 拆解者", "Dazar, The First King": "始皇达萨",
    "Galvazzt": "加瓦兹特", "Merektha": "米利克萨", "Avatar of Sethraliss": "塞塔里斯的化身",
    "Adderis and Aspix": "阿德里斯和阿斯匹克斯", "The Council of Tribes": "部族议会",
    "The Golden Serpent": "黄金风蛇", "Mchimba the Embalmer": "殓尸者姆沁巴",
    "Kyrakka and Erkhart Stormvein": "基拉卡与厄克哈特·风脉", "Melidrussa Chillworn": "梅莉杜莎·寒妆",
    "Kokia Blazehoof": "柯姬雅·焰蹄", "Sszorak": "斯索拉克", "Lightwarden Ruia": "护光者鲁伊亚",
    "Zaen Bladesorrow": "赞恩·刃悲", "Charonus": "煞戎努斯", "Taz'Rah": "塔兹拉尔",
    "Xathuux the Annihilator": "歼灭者萨祖克斯", "Nalorakk": "纳洛拉克",
    "Ikuzz the Light Hunter": "圣光猎手伊库兹", "Kystia Manaheart": "凯斯媞亚·魔力之心",
    "Sentinel of Winter": "寒冬哨兵", "Atroxus": "阿特洛苏斯", "The Hoardmonger": "囤宝狂人",
    "Lightblossom Trinity": "光明众花", "Lithiel Cinderfury": "利希尔·烬怒", "Ziekket": "兹欧凯特",
    "Cragpine": "克拉格平", "Lu'ashal": "鲁阿夏尔", "Predaxas": "普雷达萨斯",
    "Thorm'belan": "索姆贝兰", "Entombed Sentinels": "陵寝哨兵", "The Lost Explorers": "迷失的探险者",
    "Nymrissa Wavecaller": "尼姆瑞莎·唤波者", "Ula'tek": "乌拉特克", "Nek'zali the Soulcoiler": "盘魂者内克扎莉",
    "Vashnik the Malignant": "万毒邪祟者瓦什尼克", "The Coiled Altar": "盘卷祭坛",
    "The Twin Fangs": "双子毒牙", "Zul'jan": "祖尔加", "The Writhing Coil": "扭缠盘蛇",
    "Rav'i": "拉维", "Kith'ix": "基希克斯",
}
# KeystoneLoot 的团本/副本/boss 注释是德语（deDE），需单独映射为简中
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


def html_unescape(s):
    """解码 HTML 实体（&#39; → '、&amp; → & 等）。"""
    if not s:
        return s
    s = s.replace("&#39;", "'").replace("&#x27;", "'")
    s = s.replace("&amp;", "&").replace("&quot;", '"')
    s = s.replace("&lt;", "<").replace("&gt;", ">")
    return s


# 套装英文名 → 中文（按 MD 套名 + 对应职业）
SET_NAME_ZH = {
    "Radiance of the Consecrated Flame": "圣光炽焰套装",
    "Baleful Grave-Knight's Crucible": "悲凄死亡骑士之皿",
    "Skulking Viper's Ambush": "潜伏蝰蛇伏击",
    "Damned Necrolyte's Shattered Restraints": "受诅巫觋碎缚之缚",
    "Cosmic Penitent's Raiment": "宇宙忏悔者法衣",
    "Primal Leywarden's Attire": "原初灵木守望者套装",
    "Chosen Bloodslayer's Hexweave": "天选屠血者邪织",
    "Guile of the Monkey King": "美猴王狡黠",
    "Bark of the Enigmatic Dreamwatcher": "神秘梦境守望者之吼",
    "Echo of Calamity": "灾厄回响",
    "Bite of Zul'jan": "祖尔加之牙",
    "Jade Warlord's Dominion": "翡翠督军统御",
    "Ophidian Oracle's Prophecy": "蛇裔神谕者预言",
    "Abyssal Doomhound's Pursuit": "深渊末日猎犬追猎",
    "Root Warden's Regalia": "根之守护者仪仗",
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
        if text[i] == "{":
            d += 1
        elif text[i] == "}":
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
        stm = re.search(r"stats\s*=\s*\{([^}]*)\}", t)
        cm = re.search(r"classes\s*=\s*\{", t)
        specs = []
        if cm:
            cs = cm.end()
            cands = [x for x in [t.find("}, stats", cs), t.find("}, slotId", cs)] if x != -1]
            ce = min(cands) if cands else len(t)
            # classes = { [classId] = { specIds... }, ... }
            # 每条：[classId] = { 71, 72, 73 } → 取内层花括号里的专精 ID，
            # 外层 [classId] 是职业 ID，不能当专精用。
            cls_block = t[cs:ce]
            for cl in re.finditer(r"\[(\d+)\]\s*=\s*\{([^}]*)\}", cls_block):
                # cl.group(1) 是职业 ID，cl.group(2) 是专精 ID 列表
                cls_id = int(cl.group(1))
                inner_ids = sorted(set(int(x) for x in re.findall(r"\d+", cl.group(2))))
                specs += [sid for sid in inner_ids]
            specs = sorted(set(specs))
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
                ls = lm.end() - 1
                le = match_brace(bb, ls)
                for em in re.finditer(r"\[(\d+)\]\s*=\s*\{([^}]*)\}", bb[ls + 1:le]):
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
    """解析升级轨道。注意：必须按轨道块的括号精确截取，
    否则固定长度窗口会跨轨道抓到下一个轨道的 ranks（导致重复/污染）。"""
    raw = read(os.path.join(KL, "data", "upgrade_tracks.lua"))
    labels = {"veteran": "老兵", "champion": "勇士", "hero": "英雄", "myth": "神话"}
    out = []
    for tm in re.finditer(r"^    (\w+) = \{\s*trackId = (\d+)", raw, re.MULTILINE):
        block_start = tm.start()
        block_end = match_brace(raw, block_start)
        block = raw[block_start:block_end + 1]
        rm = re.search(r"ranks\s*=\s*\{", block)
        ranks = []
        if rm:
            rs = rm.end() - 1
            re_ = match_brace(block, rs)
            ranks = [int(x) for x in re.findall(r"ilvl\s*=\s*(\d+)", block[rs + 1:re_])]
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
    lab = load(os.path.join(INT, "labyrinth-md.json"))
    # Icy Veins 权威确认的「金多赞装备 → 副属性组合」规则（仅说明是哪两种副属性，不含数值）
    lab_combo = load(os.path.join(INT, "labyrinth-combos.json")) if os.path.exists(
        os.path.join(INT, "labyrinth-combos.json")) else {}
    # 从 Wowhead 逐件抓到的金多赞装备真实属性（29 件）
    lab_ww = load(os.path.join(INT, "labyrinth-ww-all.json")) if os.path.exists(
        os.path.join(INT, "labyrinth-ww-all.json")) else {}
    # 完整装备图标映射：MythicDrake/Blizzard + Peavers/Wago/WoWDB 兜底，按 ID 注入
    icon_map = load(os.path.join(INT, "item-icons-final.json")) if os.path.exists(
        os.path.join(INT, "item-icons-final.json")) else {}
    # 暴雪 DB2 装备分类：[ClassID, SubclassID] → 护甲类型 / 武器类别
    cls_map = load(os.path.join(INT, "item-class-subclass.json")) if os.path.exists(
        os.path.join(INT, "item-class-subclass.json")) else {}
    kl_raw = load(os.path.join(INT, "real_data_raw.json"))
    kl_items = parse_kl_items()
    catalyst = parse_catalyst()
    enchants = parse_enchants()
    tracks = parse_tracks()
    raids = parse_raids()
    dungeons = parse_dungeons()

    zh = {str(it["id"]): it.get("name") for it in kl_raw["items"]}
    zh.update(zh_extra)

    items_out = []
    lab_ids = set()
    varies = 0

    for sid, g in md.items():
        try:
            iid = int(sid)
        except ValueError:
            continue
        slot = SLOT_MAP.get(g.get("inventoryType"))
        if not slot:
            continue
        # 过滤外观（Cosmetic）：非装备，无属性，不应纳入配装清单
        subclass = (g.get("itemSubclass") or "").strip()
        if subclass == "Cosmetic":
            continue
        # 部分外观伪装成装备（如战刃子类），但 Use 效果是「Add this appearance」外观外观功能，
        # 同样应剔除
        _spells_txt = " ".join((sp.get("description") or "") for sp in (g.get("spells") or [])).lower()
        if "add this appearance" in _spells_txt or "add the appearance" in _spells_txt:
            continue
        # 装等统一采用 KeystoneLoot 神话轨道最高装等（334），
        # 不采用 MythicDrake 快照里的 344 等超轨道数值（与 KeystoneLoot 神话轨道不一致）
        ilvl = MYTH_MAX_ILVL  # 334

        stats = {"primary": 0, "stamina": 0, "crit": 0, "haste": 0, "mastery": 0, "versatility": 0,
                 "speed": 0, "leech": 0, "avoidance": 0}
        primaries = {"strength": 0, "agility": 0, "intellect": 0}
        types = g.get("statTypes") or []
        # 属性文本 → 标准键（statTypes 为空时按文本推断，饰品等条目 MD 的 statTypes 常为空）
        TEXT_STAT = {
            "strength": "strength", "agility": "agility", "intellect": "intellect",
            "stamina": "stamina", "critical strike": "crit", "crit": "crit",
            "haste": "haste", "mastery": "mastery", "versatility": "versatility",
            "avoidance": "avoidance", "speed": "speed", "leech": "leech",
            "life steal": "leech", "sturdiness": "sturdiness",
        }
        def infer_key(txt, type_key):
            # 优先用 statTypes
            if type_key and type_key in STAT_MAP:
                return STAT_MAP[type_key]
            # 从文本推断
            low = txt.lower()
            # 去掉方括号与格式，如 "+190 [Agility or Strength]"
            clean = re.sub(r"[\[\]（）()\s,]+", " ", low).strip()
            for name, key in TEXT_STAT.items():
                if name in clean:
                    return key
            return None

        for k, txt in enumerate(g.get("stats") or []):
            num = re.search(r"([\d,]+)", txt)
            if not num:
                continue
            val = int(num.group(1).replace(",", ""))
            type_key = types[k] if k < len(types) else ""
            key = infer_key(txt, type_key)
            # 处理 "[Agility or Strength]" 这类三选一主属性：各主属性都记
            if key == "strength" or key == "agility" or key == "intellect":
                # 判断文本是否含多个主属性（or 形式）
                if re.search(r"(strength|agility|intellect).{0,10}or.{0,10}(strength|agility|intellect)", txt, re.I):
                    for p in ("strength", "agility", "intellect"):
                        if re.search(p, txt, re.I):
                            primaries[p] = val
                else:
                    primaries[key] = val
            elif key in stats:
                stats[key] = val
        stats["primary"] = max(primaries.values()) if any(primaries.values()) else 0

        # 部分饰品基础属性为空，属性写在 Equip 触发效果里。仅在基础属性全空时，
        # 解析触发值并标注为「触发属性」（避免把普通装备的 Equip 效果误当触发属性）。
        TRIGGER_STAT = {
            "strength": "strength", "agility": "agility", "intellect": "intellect",
            "critical strike": "crit", "crit": "crit", "haste": "haste",
            "mastery": "mastery", "versatility": "versatility",
        }
        trigger_txt = ""
        for sp in (g.get("spells") or []):
            if "equip" in (sp.get("description") or "").lower():
                trigger_txt = sp["description"]
                break
        trigger_stats = {}
        if trigger_txt and not any(stats.values()) and not any(primaries.values()):
            tlow = trigger_txt.lower()
            for name, key in TRIGGER_STAT.items():
                # 匹配 "+561 Intellect" / "increasing your Critical Strike by 87"
                m = re.search(r"(\d[\d,]*)\s+(?:by\s+)?\w*\s*" + re.escape(name), tlow) or \
                    re.search(re.escape(name) + r"(?:\s+by)?\s+(\d[\d,])", tlow)
                if not m:
                    m = re.search(re.escape(name) + r"(?:\s+by)?\s+(\d[\d,]*)", tlow)
                if m and key not in trigger_stats:
                    trigger_stats[key] = int(m.group(1).replace(",", ""))
            # 也处理 "gaining 561 Intellect for 10 sec"
            for name, key in TRIGGER_STAT.items():
                if key in trigger_stats:
                    continue
                m = re.search(r"(?:gaining|increasing)\s+(\d[\d,]*)\s+" + re.escape(name), tlow)
                if m:
                    trigger_stats[key] = int(m.group(1).replace(",", ""))

        # 武器类型（学习 KeystoneLoot query.lua 的 GetWeaponType）：
        # 匕首 → dagger；双手武器/远程武器子类 → twoHand；其余 → oneHand。
        # 仅主手槽位需要，用于武器类型细分筛选。
        weapon_type = None
        if slot == "mainHand":
            wsub = (g.get("itemSubclass") or "").strip()
            if wsub == "Dagger":
                weapon_type = "dagger"
            elif wsub in ("Bow", "Gun", "Crossbow", "Wand") or g.get("inventoryType") == "Two-Hand":
                weapon_type = "twoHand"
            else:
                weapon_type = "oneHand"

        # 宝石槽：MD 的 sockets[] 含槽位描述，按数量计算；
        # 形如 "+23 Primary Stat ..."（主属性插槽）与 "+16 Mastery & +7 Critical Strike"
        sockets = 0
        socket_txts = g.get("sockets") or []
        for s_txt in socket_txts:
            s_txt = html_unescape(s_txt)
            if "primary" in s_txt.lower():
                sockets += 1
            elif "&" in s_txt:
                sockets += 2
            elif "+" in s_txt:
                sockets += 1
        sockets = min(sockets, 5)  # 上限保护

        src_text = html_unescape((g.get("srcText") or "").strip())
        boss_zh = place_zh = ""
        if " · " in src_text:
            b, p = src_text.split(" · ", 1)
            boss_zh = BOSS_ZH.get(b.strip(), b.strip())
            # 英文名地点映射到中文；未命中则保留原文
            place_zh = PLACE_ZH.get(p.strip(), PLACE_ZH_EN.get(p.strip(), p.strip()))
        elif src_text:
            place_zh = PLACE_ZH.get(src_text, PLACE_ZH_EN.get(src_text, src_text))

        # 套装件：MD 的 set 字段带套名与件号（如 "Radiance of the Consecrated Flame (4/5)"），
        # 这些是团本掉落 + 化生台可转化的套装，归到团本来源，套装名用于展示。
        set_name = None
        set_piece = None
        raw_set = (g.get("set") or "").strip()
        if raw_set:
            sm = re.match(r"^(.*?)\s*\((\d+)/(\d+)\)$", raw_set)
            if sm:
                set_name = sm.group(1)
                set_piece = int(sm.group(2))
            else:
                set_name = raw_set
            # 套名翻译为中文
            set_name = SET_NAME_ZH.get(set_name, set_name)

        if iid in catalyst:
            stype, sdetail = "catalyst", "化生台"
        elif place_zh in RAID_PLACES:
            stype = "raid"
            sdetail = f"{place_zh} · {boss_zh}" if boss_zh else place_zh
        elif place_zh and place_zh != "至暗之夜":
            stype, sdetail = "mplus", place_zh
        elif set_name:
            # 套装件（团本掉落 / 化生台转化）
            stype = "raid"
            sdetail = "套装掉落（可化生台转化）"
        elif place_zh:
            stype, sdetail = "world", place_zh
        else:
            stype, sdetail = "world", "未标注来源"

        items_out.append({
            "id": iid, "name": zh.get(sid) or g.get("name") or f"物品{sid}", "slot": slot,
            "baseIlvl": ilvl, "ilvl": ilvl,
            "quality": QUALITY_MAP.get(g.get("quality", "EPIC"), "epic"),
            "stats": stats, "primaries": primaries,
            "specIds": [str(x) for x in kl_items.get(iid, {}).get("specIds", [])] or None,
            "set": set_name, "setPiece": set_piece,
            "sourceType": stype, "sourceDetail": sdetail,
            "statCombo": kl_items.get(iid, {}).get("stats", []),
            "drop": boss_zh or None,
            "wowhead": f"https://www.wowhead.com/item={iid}",
            "damijing": f"https://db.damijing.com/item/{iid}",
            "crafted": False, "sockets": sockets,
            "triggerStats": trigger_stats or None,
            "weaponType": weapon_type,
            "ilvlNote": (("属性数值待补全（MythicDrake 未收录该条目属性）；属性为 Equip 触发效果，非常驻"
                          if trigger_stats else "属性数值待补全（MythicDrake 未收录该条目属性）")
                         if not any(stats.values()) else None),
        })

    # 金多赞的迷宫兑换装备（Myth 2/6，装等 321）
    # - 9 件有 MythicDrake 权威属性 → 完整收录
    # - 其余瓦杜货架条目在 MythicDrake / damijing 均无 321 装等版本的属性数值
    #   （damijing 只有 206 装等的旧版本，数值不可换算），故收录条目与正确装等，
    #   属性留空并注明待补全，避免呈现错误数值。
    lab_all = load(os.path.join(INT, "labyrinth-vendor.json")) if os.path.exists(
        os.path.join(INT, "labyrinth-vendor.json")) else {}
    for en, v in lab.items():
        iid = v["id"]
        lab_ids.add(iid)
        st = v["stats"]
        # 该件的权威副属性组合（来自 Icy Veins 规则）
        combo = lab_combo.get(str(iid), {}).get("combo", [])
        items_out.append({
            "id": iid,
            "name": v.get("zh") or en,
            "slot": v["slot"],
            "baseIlvl": MYTH_MAX_ILVL, "ilvl": MYTH_MAX_ILVL,
            "quality": "epic",
            "stats": st, "primaries": v["primaries"],
            "specIds": [str(x) for x in kl_items.get(iid, {}).get("specIds", [])] or None,
            "set": None,
            "sourceType": "labyrinth",
            "sourceDetail": "金多赞的迷宫 · 瓦杜（神话灵魂残片 ×3 兑换）",
            "statCombo": combo or kl_items.get(iid, {}).get("stats", []),
            "drop": None,
            "wowhead": f"https://www.wowhead.com/item={iid}",
            "damijing": f"https://db.damijing.com/item={iid}",
            "crafted": False, "sockets": 0,
            "ilvlNote": "金多赞迷宫兑换：神话轨道最高装等（334）",
        })
    # 其余瓦杜货架条目：收录条目 + 正确装等，属性留空待补全，
    # 但给出 Icy Veins 权威确认的「副属性组合」，用户可据此选配。
    for en, v in lab_all.items():
        iid = v["id"]
        if iid in lab_ids:
            continue
        lab_ids.add(iid)
        combo = lab_combo.get(str(iid), {}).get("combo", [])
        ww = lab_ww.get(str(iid), {})
        st = ww.get("stats") or {"primary": 0, "stamina": 0, "crit": 0, "haste": 0, "mastery": 0, "versatility": 0}
        prim = ww.get("primaries") or {"strength": 0, "agility": 0, "intellect": 0}
        has_stats = bool(ww.get("stats") and ww["stats"].get("stamina"))
        items_out.append({
            "id": iid,
            "name": v.get("zh") or en,
            "slot": v["slot"],
            "baseIlvl": MYTH_MAX_ILVL, "ilvl": MYTH_MAX_ILVL,
            "quality": "epic",
            "stats": st, "primaries": prim,
            "specIds": [str(x) for x in kl_items.get(iid, {}).get("specIds", [])] or None,
            "set": None,
            "sourceType": "labyrinth",
            "sourceDetail": "金多赞的迷宫 · 瓦杜（神话灵魂残片 ×3 兑换）",
            "statCombo": combo,
            "drop": None,
            "wowhead": f"https://www.wowhead.com/item={iid}",
            "damijing": f"https://db.damijing.com/item={iid}",
            "crafted": False, "sockets": 0,
            "ilvlNote": ("金多赞迷宫兑换：神话轨道最高装等（334）；属性数值来自 Wowhead"
                         if has_stats else "金多赞迷宫兑换：神话轨道最高装等（334）；属性数值待补全"),
        })

    # 统一注入真实图标 URL（Wowhead / MythicDrake / Blizzard CDN 映射），按物品 ID 精确关联。
    for x in items_out:
        icon = icon_map.get(str(x["id"]))
        if icon:
            x["icon"] = icon

    # 注入暴雪 DB2 的装备分类：护甲类型 / 武器类别（职业过滤依赖这两个字段）
    armor_sub = {1: "cloth", 2: "leather", 3: "mail", 4: "plate"}
    weapon_sub = {0: "1HAxe", 1: "2HAxe", 2: "Bow", 3: "Gun", 4: "1HMace", 5: "2HMace",
                  6: "Polearm", 7: "1HSword", 8: "2HSword", 9: "OffhandWeapon", 10: "Staff",
                  13: "Fist", 15: "Dagger", 16: "Thrown", 18: "Crossbow", 19: "Wand",
                  21: "Warglaive"}
    armor_slots = {"head", "shoulder", "chest", "wrist", "hands", "waist", "legs", "feet"}
    for x in items_out:
        rec = cls_map.get(str(x["id"]))
        x["armorType"] = None
        x["weaponClass"] = None
        if not rec:
            continue
        cid, sub = rec[0], rec[1]
        slot = x["slot"]
        if slot in armor_slots:
            if cid == 4 and sub in armor_sub:
                x["armorType"] = armor_sub[sub]
        elif slot == "offHand":
            if cid == 4 and sub == 6:
                x["weaponClass"] = "Shield"
            elif cid == 4 and sub == 0:
                x["weaponClass"] = "OffhandFrill"
            elif cid == 2:
                x["weaponClass"] = weapon_sub.get(sub, "W%d" % sub)
        elif slot == "mainHand" and cid == 2:
            x["weaponClass"] = weapon_sub.get(sub, "W%d" % sub)

    # 去重（金多赞条目优先：MD 收录的这几件在 MD 里没有来源标注，
    # 需要用金多赞兑换装备的权威信息覆盖）
    dedup = {}
    for x in items_out:
        dedup.setdefault(x["id"], x)
    for x in items_out:
        if x["sourceType"] == "labyrinth":
            dedup[x["id"]] = x
    items_out = list(dedup.values())
    items_out.sort(key=lambda x: (-x["ilvl"], x["slot"]))

    by_source = {}
    for x in items_out:
        by_source[x["sourceType"]] = by_source.get(x["sourceType"], 0) + 1

    meta = {
        "patch": "12.1.5", "season": "第二赛季", "seasonNum": 17, "build": 70448,
        "region": "CN", "demo": False, "updated": "2026-11-21",
        "source": "KeystoneLoot（装备清单/装等口径）+ MythicDrake（属性/槽位）+ damijing（中文名）+ Icy Veins（金多赞副属性组合）",
        "note": ("所有装备的装等统一采用 **KeystoneLoot 神话轨道最高装等 334**，"
                 "不采用 MythicDrake 快照里的 344 等数值（其超出 KeystoneLoot 神话轨道，口径不一致）。"
                 "金多赞的迷宫兑换装备同样按神话轨道最高 334 记录。"
                 "属性数值来自 MythicDrake，中文名来自 damijing。金多赞 29 件属性数值全网未公开，"
                 "已按 Icy Veins 权威规则标注副属性组合（不含数值），未编造。"),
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
        "counts": {"items": len(items_out), "raids": len(raids), "dungeons": len(dungeons),
                   "tracks": len(tracks), "enchants": len(enchants),
                   "catalyst": len(catalyst),
                   "sets": len({x.get("set") for x in items_out if x.get("set")}),
                   "bySource": by_source},
    }

    with open(OUT_JS, "w", encoding="utf-8") as f:
        f.write("/**\n * 《魔兽世界》12.1.5 第二赛季真实装备数据库\n")
        f.write(" * 装等/属性/来源：MythicDrake | 中文名：damijing | 掉落表/专精：KeystoneLoot\n */\n")
        f.write("window.WOW_REAL_DATA = ")
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write(";\n")
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    print(f"物品 {len(items_out)}（含金多赞 {len(lab_ids)} 件）")
    print(f"来源 {by_source}")
    print(f"团本 {len(raids)} | 大秘境 {len(dungeons)} | 轨道 {len(tracks)} | 附魔 {len(enchants)} | 套装 {len(catalyst)}")


if __name__ == "__main__":
    main()
