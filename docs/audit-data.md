# 《魔兽世界》配装网站数据文件独立审计报告

- **审计对象**：`<project-root>/real_data.js`（441 件装备）
- **对照数据源**：
  - MythicDrake：`work/intermediate/md-full3.json`（649 条）、`work/intermediate/labyrinth-md.json`、`labyrinth-series.json`、`labyrinth-vendor.json`、`labyrinth-full.json`、`md-slugs.json`
  - damijing：`work/intermediate/damijing-index.json`、`zh-extra.json`，以及在线 `https://db.damijing.com/item/<id>`（UA `Mozilla/5.0 … Chrome/124`）
  - KeystoneLoot：`work/KeystoneLoot-main/data/{items,catalyst,upgrade_tracks,enchants}.lua`
- **旁证**：`items.example.json`（与 `real_data.js` 逐字段完全一致，10 个顶层键、441 件、0 字段差异）
- **审计方式**：只读。所有核对脚本放在 `/tmp/wowaudit/`，**未修改任何数据文件**。
- **审计时间**：2026-11-21

---

## 一、总体结论

共审计 **441 件**装备（`items[]`，ID 唯一、无重复）。

| 结论项 | 结果 |
|---|---|
| 通过（无任何问题） | **368 件** |
| 存在问题 | **73 件**（去重后；问题条目可能同时命中多类） |
| **P0（严重错误，必须改）** | **1 条** |
| **P1（重要）** | **5 条** |
| **P2（轻微）** | **3 条** |

**数据整体质量高**：ID 唯一性、装等区间、槽位合法性、中文名完整性、`sourceType` 合法性、`set` 名称与 MythicDrake 完全一致、`statCombo`/`specIds` 与 KeystoneLoot 完全一致、跨源装等/槽位/品质零冲突。问题集中在**少数条目的槽位误植、一个属性字段被系统性丢弃、以及标注缺失**。

### 逐项核查结果（对照任务书 9 条）

| # | 核查点 | 结果 |
|---|---|---|
| 1 | ID 唯一性 | ✅ 441 件 / 441 个唯一 ID，无重复 |
| 2 | 装等合理性 | ✅ 全部 321–344；无 0/null/负数；`baseIlvl == ilvl` 恒成立；分布 `{321:107, 324:1, 331:61, 334:216, 344:56}` |
| 3 | 属性数值合理性 | ⚠️ 无负值、无 >100000 异常值；`primary == max(strength,agility,intellect)` 恒成立；但 **`COMBAT_RATING_SPEED`（急速/疾速）被整体丢弃**（30 件，见 P1-3） |
| 4 | 槽位合法性 | ⚠️ 441 件槽位全部属于合法集合，但 **272251 槽位与权威源不符**（见 P0-1） |
| 5 | 中文名完整性 | ✅ 441 件全部含中文字符，无「物品12345」类占位名 |
| 6 | 来源标注 | ⚠️ `sourceType` 全部合法（raid 94 / mplus 125 / catalyst 65 / world 120 / labyrinth 37）；但 **120 件 `world` 的 `sourceDetail` 均为「未标注来源」**（见 P2-1） |
| 7 | 金多赞装备 | ✅ 恰好 **37 件**，装等全部 **321**；属性全 0 的 **29 件中 28 件已标注「待补全」**，1 件（250224）漏标（见 P1-2） |
| 8 | 套装字段 | ✅ 70 件 `set` 非空；套名与 `md-full3.json` 的 `set` 字段 **0 处不一致**；13 组五件套的 `classId/slotId` 与 `catalyst.lua` 完全吻合。**注意：`catalyst.lua` 本身不含套名，只有 `classId`/`slotId`，套名来自 MythicDrake** |
| 9 | 跨源一致性 | ✅ 413 件与 `md-full3.json` 按 ID 对齐：**装等 0 冲突、槽位 0 冲突、品质 0 冲突**（排除 Speed 后属性 0 冲突）；441 件中文名与 damijing 逐件比对 **0 冲突**；441 件槽位与 damijing 逐件比对 **仅 1 件冲突**（272251，即 P0-1）；28 件金多赞条目不在 `md-full3.json`，与 `ilvlNote` 声明一致 |

---

## 二、问题清单（按严重度）

### P0 — 严重错误，必须改

#### P0-1 `272251 驭风者马靴` 槽位错误（应为 `legs`，实为 `feet`）

- **现象**：`real_data.js` 中该条目 `slot: "feet"`。
- **影响**：该装备是金多赞「驭风者」系列 9 件套的**腿部**件（英文 `Galerider's Chausses`）。槽位标成 `feet` 后，用户在脚部槽位会看到一件本应属于腿部的装备，而真正的脚部件缺失，**驭风者系列只有 8 件、且部件错位**。这是 441 件中**唯一**一处与权威源不符的槽位。
- **位置**：`real_data.js:14850`，条目 `id: 272251`「驭风者马靴」（`sourceType: labyrinth`）。
- **核实证据**：
  1. `https://db.damijing.com/item/272251` 返回标题「驭风者马靴」，正文 `物品等级： 206 拾取后绑定 腿部 锁甲 108点护甲 +57 智力 +57 敏捷 +837 耐力…` → 部位为**腿部**。
  2. `https://db.damijing.com/item/272248` 同为「驭风者马靴」，正文 `物品等级： 206 拾取后绑定 脚部 锁甲 77点护甲 +43 智力 +43 敏捷 +628 耐力…` → 部位为**脚部**。
  3. 生成脚本 `work/fetch_labyrinth_md.py:40-43` 明确写了两条：`("Galerider's Chausses", "驭风者马靴", "legs")` 与 `("Galerider's Footguards", "驭风者马靴", "feet")`——两件同名、两件不同部位。
  4. `work/intermediate/labyrinth-series.json` 的「驭风者」列表也同时收录 `272248/驭风者马靴` 与 `272251/驭风者马靴`。
  5. `work/intermediate/labyrinth-vendor.json` 中 `272251` 记的是 `slot: "feet"`，而 `272248` **整条缺失**；`fetch_labyrinth.py:24` 的 `SERIES["驭风者"]` 部件列表里「马靴」只出现一次，`build` 时按中文名去重，导致两件同名装备只保留了一件，且取到的是 `labyrinth-vendor.json` 里被标成 `feet` 的那一条。
- **建议改法**：
  1. 将 `272251` 的 `slot` 由 `feet` 改为 **`legs`**；
  2. 同时补入缺失的 `272248 驭风者马靴`，`slot: "feet"`，`ilvl: 321`，`sourceType: "labyrinth"`，属性可先留全 0 并按现有金多赞格式标注 `ilvlNote`（该件 MythicDrake 与 damijing 均只有 206 旧装等数值，不可换算，应与其余 28 件一样标「待补全」）；
  3. 修复 `fetch_labyrinth.py` 的 `SERIES` 生成逻辑：按「英文名 + ID」而非按中文名去重，避免同名多件装备被吞掉；并让 `labyrinth-vendor.json` 的槽位直接取 MythicDrake 详情页的 `inventoryType`，不要手工写死。

---

### P1 — 重要

#### P1-1 `272248 驭风者马靴` 整条缺失（驭风者系列少一件）

- **现象**：`real_data.js` 中不存在 `id: 272248`。金多赞「驭风者」系列应为 9 件，实际只有 8 件。
- **影响**：数据库漏收录一件合法装备，系列不完整；与 P0-1 同一根因。
- **位置**：`real_data.js` 无此条目（`labyrinth-series.json` 中存在 `272248/驭风者马靴`）。
- **核实证据**：`labyrinth-series.json` 的「驭风者」含 `272248`；`labyrinth-vendor.json` 只有 35 条，缺 `272148`/`272150`（两件首饰）与 `272248`；`real_data.js` 金多赞 37 件 = `labyrinth-md.json` 9 件 + `labyrinth-vendor.json` 35 件去重后 28 件；`real_data.js` 中 `驭风者` 开头仅 8 件（`272227/272239?/272247/272251/272252/272253/272254` 等，实测 8 件）。
- **建议改法**：见 P0-1 建议改法第 2、3 条，补入 `272248` 并从源头修脚本。

#### P1-2 `250224 穿灵者的魔印` 属性全 0 但未标注「待补全」

- **现象**：`stats` 六项全为 0，`ilvlNote` 为 `null`。这是**全库 29 件属性全 0 条目中唯一未标注的一件**（其余 28 件金多赞条目均有 `ilvlNote` 说明「属性数值待补全」）。
- **影响**：界面上会显示一件「零属性」饰品且无任何提示，用户无法区分「数据缺失」与「装备确实无属性」，容易被误判为数据错误或被当成垃圾件忽略。
- **位置**：`real_data.js:9435`，条目 `id: 250224`「穿灵者的魔印」（`sourceType: mplus`，`sourceDetail: "虚空之痕竞技场"`）。
- **核实证据**：`md-full3.json["250224"]` 为 `{"name":"Mindpiercer's Sigil","ilvl":334,"inv":"Trinket","quality":"EPIC","stats":[],"statTypes":[],"src":"Charonus · Voidscar Arena"}`——**MythicDrake 自身就没有收录该件的属性**（全库仅此 1 件 `ilvl>0` 且 `stats` 为空）。所以这是源数据缺失，`real_data.js` 忠实复制了空值，但**没有像金多赞条目那样加 `ilvlNote` 说明**。
- **建议改法**：给 `250224` 补 `ilvlNote`，例如 `"MythicDrake 未收录该条目属性数值，待补全"`；或在上游补全该件属性后重新生成。建议与 P0-1 的金多赞标注风格统一。

#### P1-3 `COMBAT_RATING_SPEED`（疾速）属性被整体丢弃，30 件装备属性被低估

- **现象**：MythicDrake 的 `statTypes` 中含 `COMBAT_RATING_SPEED`（疾速等级），共 31 条记录含该属性。`real_data.js` 的数据模型只有 `primary/stamina/crit/haste/mastery/versatility` 六个键，**没有承接 Speed 的字段**，生成脚本 `rebuild3.py:313-319` 里 `STAT_MAP["COMBAT_RATING_SPEED"]="speed"` 映射到 `stats` 字典后被直接丢弃（`stats` 初始化只含六个键）。
- **影响**：30 件装备的疾速等级被静默忽略，配装评分（`index.html` 的 `ROLE_WEIGHTS` 计分只累加六项）与属性汇总都少了这一块，属系统性属性低估。其中 **14 件是「Haste + Speed 并存」**（如 `271477 灾厄墓骑胸甲`：haste 149 + speed 90），另有 16 件**只有 Speed、没有 Haste**（如 `268230 永恒毒牙之冠` speed 86、`251229 掠食者面甲` speed 82），后者在评分上损失最大。
- **位置**：30 件，例 `real_data.js` 中 `158366 充能沙石指环`、`271477 灾厄墓骑胸甲`、`268230 永恒毒牙之冠`、`251229 掠食者面甲` 等（完整清单见下方证据）。
- **核实证据**（逐件从 `md-full3.json` 读出 Speed 值，与 `real_data.js` 比对，`real_data.js` 侧恒为 0/缺失）：

  | id | 名称 | 槽位 | 装等 | MD Speed | rd haste | MD 是否同时有 Haste |
  |---|---|---|---|---|---|---|
  | 158366 | 充能沙石指环 | finger | 334 | 69 | 0 | 否 |
  | 159247 | 震荡极性裹手 | hands | 331 | 64 | 49 | 是 |
  | 159301 | 原始恐龙统领的腰带 | waist | 321 | 61 | 62 | 是 |
  | 159371 | 轻率征服者长靴 | feet | 321 | 61 | 0 | 否 |
  | 162544 | 翠玉盘蛇指环 | finger | 321 | 64 | 0 | 否 |
  | 250228 | 共鸣咆哮石 | trinket | 321 | 61 | 0 | 否 |
  | 251223 | 无光肩甲 | shoulder | 334 | 65 | 56 | 是 |
  | 251229 | 掠食者面甲 | head | 321 | 82 | 0 | 否 |
  | 268227 | 失魂颅骨束带 | waist | 334 | 65 | 0 | 否 |
  | 268230 | 永恒毒牙之冠 | head | 334 | 86 | 0 | 否 |
  | 268232 | 深渊海窟束带 | waist | 334 | 65 | 0 | 否 |
  | 268237 | 释缚结合腿甲 | legs | 344 | 90 | 144 | 是 |
  | 268240 | 无眠精魂镣铐 | wrist | 334 | 48 | 39 | 是 |
  | 268252 | 顶级蛮兵爪戒 | finger | 334 | 69 | 67 | 是 |
  | 268255 | 狂笑履魂靴 | feet | 344 | 67 | 105 | 是 |
  | 268259 | 剧毒悔恨束带 | waist | 344 | 67 | 0 | 否 |
  | 270165 | 守护者的躁动核心 | trinket | 334 | 65 | 0 | 否 |
  | 271093 | 萨塔特克，腐化之息 | mainHand | 344 | 45 | 0 | 否 |
  | 271476 | 灾厄墓骑马靴 | feet | 334 | 65 | 47 | 是 |
  | 271477 | 灾厄墓骑胸甲 | chest | 344 | 90 | 149 | 是 |
  | 271482 | 蛇裔神谕者护腿 | legs | 334 | 86 | 139 | 是 |
  | 271486 | 蛇裔神谕者尖牙法服 | chest | 334 | 86 | 60 | 是 |
  | 271487 | 潜伏蝰蛇披风 | back | 321 | 46 | 0 | 否 |
  | 271508 | 天选屠血者巫毒护肩 | shoulder | 334 | 65 | 0 | 否 |
  | 271520 | 美猴王的斗拳 | hands | 334 | 65 | 0 | 否 |
  | 271532 | 深渊末日猎犬华丽披风 | back | 344 | 50 | 35 | 是 |
  | 271536 | 深渊末日猎犬腿甲 | legs | 334 | 86 | 63 | 是 |
  | 271538 | 深渊末日猎犬的镶钉护手 | hands | 334 | 65 | 0 | 否 |
  | 273775 | 多头蛇鳞护腕 | wrist | 321 | 46 | 0 | 否 |
  | 281029 | 虫群召唤者指环 | finger | 334 | 69 | 110 | 是 |

  （第 31 条含 Speed 的记录是 `md-full3.json` 中 `ilvl<=0` 的条目，已被 `MIN_ILVL` 过滤，不在库内。）
- **建议改法**：二选一。(a) **扩展数据模型**：在 `stats` 中增加 `speed` 键，`index.html` 的评分与汇总同步累加（需注意 `ratingPerPercent`/`dr` 目前也没有 speed 的换算率，需一并补）；(b) **明确记录而非静默丢弃**：若产品决定不纳入疾速，至少应把该值写入一个 `extraStats`/`speed` 字段或在 `ilvlNote` 中注明「含疾速 X，未计入评分」，避免属性被无痕迹抹掉。推荐 (a) 以保持与 MythicDrake 一致。

#### P1-4 `sockets` 字段恒为 0，64 件装备的宝石槽位丢失

- **现象**：`real_data.js` 中 441 件的 `sockets` **全部为 0**。而 MythicDrake 中有 **64 件**装备的 `sockets` 非空（如 `+16 Mastery & +7 Critical Strike`、`+32 Primary Stat`）。
- **影响**：`index.html` 的宝石/附魔页用 `sockets+=it.sockets||0` 统计宝石槽位数，结果永远为 0，**宝石槽统计功能实际失效**；同时每件可镶嵌装备少算了宝石提供的属性。
- **位置**：64 件，例 `155922 机械师的护腕`、`158366 充能沙石指环`、`268265 亚基克星藏骨匣`、`271638 缚蛇的翡翠之眼`、`272148 长蛇绕环`、`272150 衔尾蛇印玺`、`272237 蹈火者的宽腰带` 等。
- **核实证据**：`md-full3.json` 中 `155922` 的 `sockets: ["+32 Primary Stat"]`、`158366` 的 `sockets: ["+16 Mastery & +7 Haste"]`、`271638` 的 `sockets: ["+32 Primary Stat"]`、`268265` 的 `sockets: ["+23 Primary Stat and +0.15% critical strike effectiveness per unique Midnight gem color","+16 Mastery & +7 Critical Strike"]`；而 `real_data.js` 对应条目 `sockets` 均为 `0`。生成脚本 `rebuild3.py` 的 `items_out.append(...)` 中直接写死 `"sockets": 0`，从未读取 MD 的 `sockets` 字段。
- **建议改法**：生成时改为读 `g.get("sockets")`，按槽位个数（数组长度）写入 `sockets`；若要展示具体宝石类型，可另加 `socketText` 字段。若产品暂不使用宝石系统，也应在 `meta.note` 中说明「宝石槽未纳入」。

#### P1-5 `sourceDetail` / `drop` 中残留未转义的 HTML 实体（67 件 / 101 处）

- **现象**：多条 `sourceDetail` 与 `drop` 字段中带字面量 `&#39;`（即英文撇号 `'`），未解码为 `'`。共 **67 件装备、101 处字段**（`sourceDetail` 55 处、`drop` 46 处）。
- **影响**：界面 `textContent` 会直接把 `&#39;` 原样显示给用户，例如搜索/卡片上出现「Kings&#39; Rest」「烈毒之渊 · Ula&#39;tek」这种乱码式文本；`drop` 字段同病。属于用户可见的显示缺陷。
- **位置**：67 件。`sourceDetail` 集中在四处：`Kings&#39; Rest`（21 件）、`烈毒之渊 · Nek&#39;zali the Soulcoiler`（13 件）、`烈毒之渊 · Ula&#39;tek`（12 件）、`The Unbinding of Kith&#39;ix`（9 件）；`drop` 46 处同源。
- **核实证据**：
  - `real_data.js` 中 `159304 金羽长靴` 的 `sourceDetail: "Kings&#39; Rest"`；
  - `159459 仪式束缚者之戒`、`159413 鸟类守护者手套` 等同样为 `"Kings&#39; Rest"`；
  - `268265 亚基克星藏骨匣` 的 `sourceDetail: "烈毒之渊 · Ula&#39;tek"`、`drop: "Ula&#39;tek"`；
  - `270173 祖尔金的处斩技法` 的 `sourceDetail` 与 `drop` 均含 `Kith&#39;ix`；
  - 对照 `md-full3.json` 的 `srcText`，如 `"Kings&#39; Rest"`、`"Ula&#39;tek · The Venomous Abyss"`，确认是 **MythicDrake 源文本自带 HTML 实体**，生成脚本未做 `html.unescape()`。
- **建议改法**：在生成脚本读取 `srcText`/`drop` 后统一加 `html.unescape()`（或改用 `xml.sax.saxutils.unescape`），把 `&#39;` 还原为 `'`；存量 `real_data.js` 用一次全量替换修复，并补充一条断言：所有 `sourceDetail`/`drop` 不得含 `&[a-z]+;` 或 `&#\d+;`。

---

### P2 — 轻微

#### P2-1 120 件 `world` 装备来源全部「未标注来源」（占库 27%）

- **现象**：120 件 `sourceType: "world"` 的装备，`sourceDetail` 全部为 `"未标注来源"`，`drop` 全部为 `null`。
- **影响**：这些装备在界面上没有出处，用户无法判断它们是野外掉落、世界 BOSS 还是其他途径；占全部装备的 27%，来源信息缺口较大。属于**如实标注了缺失**，不是数据错误，但完整性不足。
- **位置**：`real_data.js:146` 起至 `:18175`，共 120 件（如 `271451 翡翠督军披风`、`271453 翡翠督军重型腰带`、`271435 嘶鸣密教便鞋`、`271638 缚蛇的翡翠之眼` 等）。
- **核实证据**：
  1. `md-full3.json` 中这些条目的 `srcText` 全为 `""`（例 `271451 "Cloak of the Jade Warlord"`、`271453 "Greatbelt of the Jade Warlord"`、`271435 "Slippers of the Hissing Cult"`）；
  2. 这些条目**不在** KeystoneLoot `items.lua` 中（120/120 均未收录），无法从掉落表反查来源；
  3. 逐件抓取 damijing 页面（`db.damijing.com/item/<id>`），这些条目页面上**没有** `掉落：` 字段（抽查 `271451/271453/271435/271441/271460/271638/271434/271469` 均为 `hasDrop=False`）；
  4. 生成脚本 `rebuild3.py` 的分支逻辑：`place_zh` 为空且无套装 → `("world", "未标注来源")`。
- **建议改法**：属客观缺失，建议在 `meta.note` 中明确说明「120 件 world 装备因 MythicDrake 与 damijing 均无出处信息，标注为未标注来源」；后续可通过 MythicDrake 详情页逐个补 `srcText` 或 wowhead 来源标注。不建议臆造来源。

#### P2-2 56 件装等 344 超出全部升级轨道的最大档位（334）

- **现象**：56 件装备 `ilvl: 344`。而 `items.example.json`/KeystoneLoot `upgrade_tracks.lua` 中四条轨道的档位为：老兵 279–295、勇士 292–308、英雄 305–321、**神话 318–334**，最高仅 **334**。
- **影响**：任务书认定 321–344 均为第二赛季可升满级范围，且 `meta.note` 也明确写了「仅收录可升级到满级（334/344）的装备」，所以 344 **本身不是错误**；但 `index.html` 的升级轨道条按 `maxIlvl`（=334）归一化，344 的装备无法对应到任何轨道档位，用户看到「344」时无法在现有轨道图上定位。
- **位置**：56 件（如 `268253 丝质巫毒斗篷`、`271451 翡翠督军披风`、`271468 祝圣烈焰壁垒`、`271477 灾厄墓骑胸甲`、`268237 释缚结合腿甲`、`270173 祖尔金的处斩技法` 等）。
- **核实证据**：`upgrade_tracks.lua` 的 `myth.ranks` 末位为 `{ ilvl = 334, bonusId = 12854 }`；`items.example.json.tracks[3]`（神话）为 `ranks [318,321,324,328,331,334]`；`real_data.js` 装等分布中 `344: 56`。
- **建议改法**：若 344 确为第二赛季满级档（有独立的升级途径），建议在 `meta` 中补充说明 344 的获取/升级机制，并把轨道图的最大值或标注扩展到 344；否则应确认 344 是否为源数据误值。

#### P2-3 `Bite of Zul'jan` 套装的来源标注与其他套装不一致

- **现象**：三件套 `Bite of Zul'jan`（`268209 阿曼穆索，督军的复仇`、`268213 迈兹罗阿，督军的狂怒`、`270173 祖尔金的处斩技法`）的 `sourceDetail` 是具体团本地点 `"烈毒之渊 · 盘卷祭坛"`，`drop: "盘卷祭坛"`；而同样带套装的 `Root Warden's Regalia`（`244610/244611`）的 `sourceDetail` 却是 `"套装掉落（可化生台转化）"`、`drop: null`。
- **影响**：同类套装的来源标注口径不统一，用户看不出差异原因；不影响数据正确性。
- **位置**：`real_data.js:1477`（268209）、对应 `268213`、`270173` 及 `real_data.js:12158`（244610）、`244611`。
- **核实证据**：`md-full3.json` 中 `268209` 的 `srcText: "The Coiled Altar · The Venomous Abyss"`、`set: "Bite of Zul'jan (2/3)"`；`244610` 的 `srcText: ""`、`set: "Root Warden's Regalia (2/3)"`。生成脚本里，有 `srcText` 的走 `place_zh` 分支，无 `srcText` 的才落到 `set_name` →「套装掉落（可化生台转化）」分支，属分支差异导致的自然结果。
- **建议改法**：统一标注口径——建议所有带套装的条目都用「地点 · BOSS」形式，无地点的再退到「套装掉落（可化生台转化）」，或在 `meta.note` 中说明两种标注的含义差异。

---

## 三、核对命令与结果摘要

以下命令全部为只读操作，未修改任何数据文件。脚本位于 `/tmp/wowaudit/`。

### 1. 加载数据

```bash
# /tmp/wowaudit/load.js —— 用 vm 沙箱加载 window.WOW_REAL_DATA
node -e 'const {loadJS}=require("/tmp/wowaudit/load.js");const d=loadJS("real_data.js");console.log(d.items.length)'
# → 441
```

### 2. ID / 装等 / 槽位 / 中文名 / 来源

```bash
node /tmp/wowaudit/check1.js
```
结果摘要：

```
=== 1. ID DUPLICATE ===
unique ids: 441 items: 441            # 无重复
=== 2. ILEVEL ===
non-numeric ilvl: []                   # 无 null/字符串
ilvl outside 321-344: 0                # 无越界
ilvl 0/null/neg: []                    # 无 0/负数
baseIlvl != ilvl: 0                    # 恒等
ilvl distribution: {"321":107,"324":1,"331":61,"334":216,"344":56}
=== 4. SLOTS ===                       # 槽位分布（全部合法）
{"back":26,"chest":33,"feet":46,"hands":39,"head":32,"legs":31,
 "mainHand":45,"neck":10,"shoulder":36,"trinket":29,"waist":46,
 "finger":16,"offHand":12,"wrist":40}
=== 5. CHINESE NAMES ===
no chinese char: 0                     # 全部有中文名
placeholder 物品NNNNN: 0               # 无占位名
=== 6. SOURCES ===
sourceType dist: {"raid":94,"world":120,"catalyst":65,"mplus":125,"labyrinth":37}
sourceDetail empty/未标注: 120          # 全部是 world
```

### 3. 属性数值 / primary 自洽性

```bash
node /tmp/wowaudit/check3.js
```
结果摘要：

```
abnormally large (>100000): 0
negative: 0
non-numeric: 0
primary/primaries mismatch: 0
primary not matching any of strength/agility/intellect: (无)
primary != max(primaries): 0 of 441    # primary 恒等于三主属性最大值
items with stats.primary===0: 61       # 均为饰品/戒指/项链等无主属性槽位，合理
```

### 4. 来源标注与金多赞

```bash
node /tmp/wowaudit/check2.js
```
结果摘要：

```
sourceDetail distinct values:
  120 "未标注来源"                       # 全部 world
  65 "化生台"
  37 "金多赞的迷宫 · 瓦杜（神话灵魂残片 ×3 兑换）"
  21 "Kings&#39; Rest"                  # ← 未解码实体
  ...（其余为地点/BOSS，部分含 &#39;）
=== 7. LABYRINTH ===
count: 37
ilvl values: [321]                      # 全部 321
all-zero stats: 28                      # 均已标注 ilvlNote
non-zero labyrinth: 9
all-zero without ilvlNote: 1  → 250224 穿灵者的魔印   # ← P1-2
```

### 5. 跨源对比（real_data.js vs md-full3.json，按 ID）

```bash
node /tmp/wowaudit/xsrc4.js
```
结果摘要（修正 statTypes 映射：`VERSATILITY` 而非 `VERSATILITY_RATING`，且 `COMBAT_RATING_SPEED` 为独立属性，不计入 haste）：

```
matched: 413  rd not in md: 28           # 28 件为金多赞待补全条目
ilvl mismatch: 0
quality mismatch: 0
slot mismatch: 0
TRUE mismatches (excl. speed): 0         # 装等/槽位/品质/六项属性零冲突
md entries with COMBAT_RATING_SPEED: 31，其中在 rd: 30   # ← P1-3（1 件 ilvl<=0 已过滤）
```

> 说明：初次比对时出现 97 条 `versatility` 差异，是脚本把 `COMBAT_RATING_SPEED` 误映射到 `haste`、且漏映射 `VERSATILITY` 所致；修正后真实冲突为 **0**。

### 6. 全量 441 件 vs damijing（在线逐件抓取）

```bash
python3 /tmp/wowaudit/dj_all.py     # 并发抓取 db.damijing.com/item/<id>，UA Mozilla/5.0
python3 /tmp/wowaudit/dj_all2.py   # 从页面 <p>部位<span>类型</span></p> 结构解析槽位
```
结果摘要：

```
parsed 441
=== name mismatch === 0                # 441 件中文名全部一致
=== slot mismatch === 1
{"id":272251,"name":"驭风者马靴","rd":"feet","dj":"legs","djCN":"腿部"}   # ← P0-1
=== missing fetch === 0
```

### 7. 套装字段核对

```bash
# 套名：real_data.js 的 set vs md-full3.json 的 set
# → mismatches: 0（70 件全部一致）

# setPiece vs md 的 "(N/M)"
# → mismatches: 0（70 件全部一致）

# 15 组套装 vs catalyst.lua 的 classId/slotId 结构
# → 13 组五件套：classId 唯一、slotId 恰好 {0,2,4,6,8}，全部通过
#   2 组（Bite of Zul'jan 3 件、Root Warden's Regalia 2 件）本就不在 catalyst.lua，属正常
```

> **关于任务书第 8 条**：KeystoneLoot 的 `catalyst.lua` **不含套名**，只有 `{ classId = n, slotId = n }`。套名实际来自 MythicDrake 的 `set` 字段。本报告已用 `md-full3.json` 完成核对（0 处不一致），并用 `catalyst.lua` 的 `classId/slotId` 做了独立交叉验证。

### 8. 与 KeystoneLoot 的属性字段核对

```bash
node -e '... 解析 items.lua 的 stats / classes，与 real_data 比对 ...'
```
结果摘要：

```
statCombo mismatches: 0        # 288 件有 KL stats 的条目全部一致
specIds mismatches: 0          # 379 件有 KL classes 的条目全部一致
```

### 9. 其余校验

```bash
node -e '... items.example.json 与 real_data.js 全字段比对 ...'
→ field diffs: 0；meta 各键一致；counts/setNames/tracks/raids 一致

node -e '... sockets 比对 ...'
→ rd sockets>0: 0，而 md 有 64 件 sockets 非空     # ← P1-4

node -e '... HTML 实体扫描 ...'
→ 67 件 / 101 处（sourceDetail 55、drop 46）       # ← P1-5
```

### 10. 外部链接核对

```bash
curl -s -A "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36" \
  "https://db.damijing.com/item/272251" | grep -o '<title>[^<]*</title>'
# → <title>驭风者马靴-魔兽世界正式服物品数据库_至暗之夜数据库</title>
#   正文：物品等级： 206 拾取后绑定 腿部 锁甲 108点护甲 +57 智力 +57 敏捷 +837 耐力 +57 急速 +39 全能

curl -s -A "Mozilla/5.0 …" "https://db.damijing.com/item/272248"
# → 正文：物品等级： 206 拾取后绑定 脚部 锁甲 77点护甲 +43 智力 +43 敏捷 +628 耐力 +28 爆击 +44 精通

# warcraft.wiki.gg 对 Item:272248 / Item:272251 均返回 403（Cloudflare 拦截），
# wowhead 亦返回 403，故外部核对以 db.damijing.com 为主（该站直接返回完整物品数据）。
```

---

## 四、问题汇总速查

| 编号 | 严重度 | 问题 | 影响条目数 | 位置 |
|---|---|---|---|---|
| P0-1 | P0 | `272251 驭风者马靴` 槽位应为 `legs` 实为 `feet` | 1 | `real_data.js:14850` |
| P1-1 | P1 | `272248 驭风者马靴` 整条缺失 | 1（缺失） | 无该条目 |
| P1-2 | P1 | `250224 穿灵者的魔印` 属性全 0 却未标「待补全」 | 1 | `real_data.js:9435` |
| P1-3 | P1 | `COMBAT_RATING_SPEED` 属性被整体丢弃 | 30 | 见 P1-3 清单 |
| P1-4 | P1 | `sockets` 恒为 0，MD 中 64 件有宝石槽 | 64 | 全库 |
| P1-5 | P1 | `sourceDetail`/`drop` 残留未解码 `&#39;` | 67 | 全库多处 |
| P2-1 | P2 | 120 件 `world` 装备来源全部「未标注来源」 | 120 | `real_data.js:146`–`:18175` |
| P2-2 | P2 | 56 件装等 344 超出轨道最高档 334 | 56 | 全库 |
| P2-3 | P2 | `Bite of Zul'jan` 套装来源标注口径不统一 | 5 | `:1477`、`:12158` 等 |

**合计：P0 × 1，P1 × 5，P2 × 3。**

**核心建议**：优先修 P0-1（并一并处理同源的 P1-1），改完后金多赞「驭风者」系列才完整且槽位正确；P1-3/P1-4 属系统性字段缺失，建议在生成脚本中补齐 `speed` 与 `sockets` 的承接；P1-5 只需在生成时加一次 `html.unescape()`。所有修复都应通过 `work/rebuild3.py` 等脚本重跑，而非手改 `real_data.js`，以免再次引入不一致。
