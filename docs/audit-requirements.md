# 需求审计报告 —— 魔兽世界 12.1.5 第二赛季在线配装网站

- 审计对象：`index.html`（36.8 KB）、`real_data.js`（372.5 KB）、`items.example.json`（441.9 KB）
- 审计方式：静态代码审查 + Node vm 语法校验 + Node+jsdom 端到端渲染实测 + 数据抽样比对（对 MythicDrake 权威值）
- 审计时间：2026-11-21；审计原则：只审计，未修改任何交付文件

---

## 一、总体结论

**交付物整体骨架符合要求**：纯静态零后端、441 件真实数据装备、16 槽位、4 页签、分享链接往返、副属性系数 46/44/46/54、检查清单 11 项等硬性指标均实测通过。

**但存在 3 个 P0 级问题**，集中在「中文简中界面」与「9 类来源做全」两条核心要求上：

1. **P0-1 萨满祭司职业无法选专精**（classMap「萨满祭司」与 specMap「萨满·」前缀不匹配，专精列表恒为空）——核心链路「选职业专精→配装」对萨满玩家完全失效。
2. **P0-2 「数据来源」页团本/大秘境清单大面积德文**：3 个团本名全部德文（Die Gezeitengebundene Grotte / Der Giftige Abgrund / Die Entfesslung von Kith'ix），8 个大秘境中 5 个德文（Die Königsruh、Der Tempel von Sethraliss、Das blendende Tal、Mördergasse、Altar der Fänge），10 个 boss 名约半数为德/英文。违反「中文简中界面」与「来源标签为中文」的验收标准。
3. **P0-3 9 类来源中 4 类（PvP / 宏伟宝库 / 兑换·催化 / 额外拾取）数据为空**，卡片显示「0 件」；且物品选择器的来源筛选只有 5 个选项（团本/大秘境/金多赞/化生台/世界），即使将来补数据也无法筛选其余 4 类。其中「兑换/催化」与「化生台」两类在 SOURCES 中并列，语义重复且催化实为空类。

**另有 P1 级「搜索功能失效」**：物品选择器搜索框对中文关键词无过滤效果（实测搜「皇冠」26 行原样返回，含无任何「皇冠」字样的装备），验收项「物品选择器支持搜索」不成立。

**符合率估算**：逐项对照 40 项检查点，完全达标 28 项、部分达标 6 项、不达标 6 项，约 **70% 完全达标**。P0 问题 3 个、P1 问题 6 个、P2 问题 4 个。

---

## 二、逐项对照表（要求 vs 现状 vs 结论）

### A. 架构与硬性要求

| # | 要求 | 现状（证据） | 结论 |
|---|------|------------|------|
| A1 | 纯静态、零后端、零构建 | index.html 仅一个 `<script src="real_data.js">`（同目录相对路径），无 fetch/XMLHttpRequest（grep 计数 0），无任何 http(s) 外链 script/link/img；`items.example.json` 未被页面加载 | ✅ |
| A2 | 双击 index.html 即可运行（file://） | 普通 `<script src>` 相对引用，file:// 下同目录可加载；jsdom 以 `file://` URL 模拟加载 + 执行，渲染正常 | ✅ |
| A3 | 单文件 HTML + 内联 CSS/JS | CSS 内联 `<style>` 94 行规则，JS 内联 497 行 IIFE；无框架（Vue/React 均无） | ✅ |
| A4 | real_data.js 独立数据文件 + items.example.json 模板 | 两者并存；实测 items.example.json 与 real_data.js 物品数一致（441）、逐件 id 全同序相同（模板实为数据副本而非「可编辑模板」样例） | ⚠️ 部分（模板非示意样例） |

### B. 数据真实性与结构

| # | 要求 | 现状 | 结论 |
|---|------|------|------|
| B1 | 加载即真实数据、无编造 | `meta.demo=false`；全文无「示例/演示/demo」字样；物品名 441 件全部含中文且链接 wowhead/damijing 齐全；work/ 目录有 KeystoneLoot-main 源码与 damijing/MythicDrake 中间产物佐证管道 | ✅ |
| B2 | 顶层结构 {meta, items, tracks, raids, dungeons, setNames, specMap, classMap, counts} | 实测顶层键为上述 9 个 **+ 额外的 `enchants`**（110 条）。多出的字段无害，但与「结构一致」字面要求有偏差 | ⚠️ 部分 |
| B3 | item 字段齐全 | 字段并集 20 个：要求的 19 个全在，额外多 `setPiece`、`ilvlNote`；441 件逐件 wowhead/damijing 字段非空 | ✅（超集） |
| B4 | 数据与 MythicDrake 一致 | 抽查父任务给出的 14 个权威样本 id，**13 个不在 441 件清单中**（235309/242664/248094/235484/235315/235329/235334/235488/249919/248113/235326/235501/235321），无法逐项比对；命中的 268214（恶毒齿缘巨剑）ilvl=334 吻合，但数值字段在 stats 子对象内，与样本扁平字段不可直接比。物品覆盖率存疑（见 P1-6） | ⚠️ 部分 |
| B5 | 中文界面/中文来源标签 | 物品名全中文 ✅；但**团本名 3/3 德文、大秘境名 5/8 德文、boss 名约半数德/英文、30 件大秘境装备 sourceDetail 为英文（"Kings&#39; Rest" 等，且含 HTML 实体转义残留）、套装名 15 个全英文（槽位徽标与套装面板直接显示英文）** | ❌ P0/P1 |
| B6 | 团本 3 / 大秘境 8 | 实测 raids=3、dungeons=8，数量达标；但团本含「巢穴、单首领」仅以 1-boss 团本形式体现（Grotte 1 boss、Kith'ix 1 boss），boss 清单语言不合格 | ⚠️ 部分 |

### C. 页面结构与功能

| # | 要求 | 现状 | 结论 |
|---|------|------|------|
| C1 | 顶部：职业/专精联动、方案名、导入/导出/分享、徽章 | 全部存在；徽章「真实数据 · 12.1.5」实测渲染；**但萨满祭司专精联动失效（P0-1）** | ⚠️ 部分 |
| C2 | 4 页签齐全 | 「配装 / 宝石·附魔·制造业 / 装备来源 / 数据来源」4 个 tab 实测渲染 | ✅ |
| C3 | 16 槽位 | SLOTS 定义 14 类、戒指/饰品各 2，实测渲染 16 张 slot-card | ✅ |
| C4 | 品质色/装等/来源标签/套装标记 | 品质色以左边框呈现 ✅、装等 ✅、来源标签中文（经 SOURCE_LABEL 映射）✅、套装标记 ✅ —— 但套装标记文本为英文名 | ⚠️ 部分 |
| C5 | 物品选择器：来源筛选、卸下、搜索 | 来源筛选 ✅（5 选项，缺 4 类）、卸下按钮 ✅、**搜索失效（P1-1）** | ❌ |
| C6 | 宝石/附魔/制造业页 | 宝石槽统计（所有装备 sockets=0，恒显示 0）、14 附魔槽位行 ✅、制造业 6 项（槽位/公函/美化/纹章/星级/火花）✅ 但全部仅为静态文案，「本版保留框架」 | ⚠️ 部分 |
| C7 | 装备来源页：9 类 + 5 轨道 + 赛季资源上限 | 9 卡片齐全但 4 类 0 件（P0-3）；**轨道只有 4 条（veteran/champion/hero/myth），要求 5 条**；资源上限仅一句静态文案 | ❌ |
| C8 | 数据来源页 | 来源说明、团本 boss 清单（语言不合格）、大秘境清单、管道说明均存在 | ⚠️ 部分 |
| C9 | 分享链接 base64 URL 安全 | b64encode：JSON→encodeURIComponent→btoa→`+→-`、`/→_`、去 `=` ✅；b64decode 逆向还原 ✅；实测 hash 载入还原装备/方案名成功 | ✅ |

### D. 计算逻辑

| # | 要求 | 现状 | 结论 |
|---|------|------|------|
| D1 | 属性汇总拆四份（装备+宝石+附魔+公函） | breakdownPanel 有四份结构，但**宝石/附魔/公函三份恒为 0**（无宝石数据、无附魔选择交互、无公函选择交互），仅装备份有值 | ⚠️ 部分 |
| D2 | 副属性百分比 = sum/ratingPerPercent，一位小数，递减线标注 | 系数 46/44/46/54 ✅，`toFixed(1)` ✅，过递减线置灰 + 「过递减线」标注 ✅（实测装备后显示 475.0%） | ✅ |
| D3 | 套装计数（head/shoulder/chest/hands/legs 同 set） | 逻辑正确（SET_SLOTS 限定 5 槽）；数据中有 13 套完整 5 件套装；另有 3 个 set 挂在武器/饰品/鞋腰上（见 P2-3） | ✅ |
| D4 | 配装评分按专精类型权重 | ROLE_WEIGHTS 四类（melee/caster/tank/heal）按专精名正则映射，标注「通用估算」——**页面上未出现「通用估算」字样**（h3 只有「副属性（含递减线标注）」，评分框 label 为「配装评分」），「明示通用估算」不成立 | ⚠️ 部分 |
| D5 | 检查清单约 11 项 | 实测渲染 11 项 ✅；但「戒指成对（0-2 件）」「饰品成对（0-2 件）」条件恒真（<=2 永远成立），为无效检查项 | ⚠️ 部分 |
| D6 | 平均装等/主属性/耐力面板 | 实测装备 1 件后 avgIlvl=344、主属性合计正常 | ✅ |

---

## 三、问题清单（按严重度）

### P0-1 萨满祭司无法选择专精，职业-专精联动断裂
- **现象**：选择职业「萨满祭司」后，专精下拉只有「全部专精」一项。
- **影响**：13 个职业中 1 个完全无法按设计链路配装；专精适配（specIds 过滤）对其失效。
- **位置**：real_data.js `classMap["7"]="萨满祭司"` 与 `specMap` 中 `"262":"萨满·元素"` 等的前缀「萨满」不匹配；index.html `buildSelectors()` 用 `D.classMap[cid]===cls` 严格相等过滤（index.html:320）。
- **证据**：jsdom 实测 `classSel.value='7'` 触发 change 后 specSel options = `['全部专精']`；脚本比对 spec 类名 token 与 classMap 值，唯一不匹配项为「萨满」。
- **建议**：统一为「萨满祭司·元素/增强/恢复」或将 classMap[7] 改为「萨满」；并加一条构建期断言：每个 specMap 前缀必须命中某个 classMap 值。

### P0-2 数据来源页团本/大秘境/boss 清单大面积非中文
- **现象**：团本清单显示 Die Gezeitengebundene Grotte / Der Giftige Abgrund / Die Entfesslung von Kith'ix；大秘境 8 个中 5 个德文名（Die Königsruh、Der Tempel von Sethraliss、Das blendende Tal、Mördergasse、Altar der Fänge）；boss 名如「Nymrissa Wellenrufer」「Nek'zali die Seelenwinderin」「Eingeschlossene Wächter」为德文。
- **影响**：违反「中文简中界面」产品决策与验收项「来源标签为中文」；数据来源页核心内容（团本 boss 清单、大秘境清单）对中文用户不可读。
- **位置**：real_data.js `raids[].name`、`raids[].bosses[].name`、`dungeons[].name`（数据管道取用了 KeystoneLoot 的 deDE 语言字段）；index.html `renderDataTab()` 直接渲染。
- **证据**：jsdom 渲染 `#raidList b` / `#dungeonList b` 文本快照（见第五节实测输出）；而 items.sourceDetail 中对应副本已有中文名（红玉新生法池、塞塔里斯神庙、夺目谷、密谋小径、纳洛拉克的洞穴、毒牙祭坛等），说明中文数据可得、是清单字段取错语言。
- **建议**：用 damijing/中文映射重写 raids/dungeons 名称与 boss 名；构建期加断言：raids/dungeons 名称必须含 CJK 字符。

### P0-3 9 类来源中 4 类无数据，来源筛选器缺 4 类
- **现象**：PvP（卡片自注「框架，暂无逐件清单」）、宏伟宝库、兑换/催化、额外拾取四类物品数均为 0；物品选择器来源筛选下拉仅 5 项（团本/大秘境/金多赞/化生台/世界），无 PvP/宝库/兑换/额外拾取选项。
- **影响**：「9 类装备来源必须做全」硬性要求不成立；宝库/兑换/额外拾取是 S2 赛季装备的重要组成部分，用户无法把这些来源的装备纳入方案。
- **位置**：index.html `SOURCES`（9 项文案齐）vs `itemSrcFilter`（5 个 option，index.html:131-138）；real_data.js `counts.bySource` 仅 5 类有数。
- **证据**：实测 `counts by source: {raid:94, world:120, catalyst:65, mplus:125, labyrinth:37}`，pvp/vault/token/pickup 均为 undefined/0；jsdom 渲染 source-card 计数「0 件」。
- **建议**：至少补宏伟宝库与兑换（纹章商）清单；筛选器选项应由 SOURCES 动态生成而非硬编码 5 项。

### P1-1 物品选择器搜索功能失效
- **现象**：搜索框输入中文关键词后列表不过滤。实测：法师·火焰下头部 26 件，输入「皇冠」后仍 26 件，且结果含「天选屠血者精魂兜帽」「美猴王的不屈面容」等不含「皇冠」的装备。
- **影响**：验收项「物品选择器支持……搜索」不成立；441 件装备无法检索。
- **位置**：index.html `renderItemList()` 关键词过滤逻辑（index.html:386）——`it.name.toLowerCase().indexOf(kw)` 对中文本应有效，实测未生效，疑似 `oninput` 内联处理器在部分环境下未触发或过滤结果被后续 sort/重渲染覆盖；需开发者复查（jsdom 下 `fire(si,'input')` 后行数不变）。
- **证据**：见第五节实测记录「search 皇冠 rows: 26」。
- **建议**：改为 `addEventListener('input', renderItemList)` 并在过滤后断言结果数；补一条搜索的端到端用例。

### P1-2 装备来源页只有 4 条升级轨道，要求 5 条
- **现象**：tracks = veteran(279-295)/champion(292-308)/hero(305-321)/myth(318-334) 共 4 条；页面渲染 4 个 track-item。
- **影响**：「5 条升级轨道」要求不满足（S2 应含「探险者/老兵/勇士/英雄/神话」5 条或同级划分）。
- **位置**：real_data.js `tracks`；index.html `renderSourceTab()` labels 也只有 4 项。
- **证据**：`tracks detail` 输出；`D.counts.tracks=4`。
- **建议**：补第 5 条轨道（如探险者）或在需求侧确认 4 条为最终口径。

### P1-3 套装名全英文显示，套装徽标/套装面板非中文
- **现象**：槽位套装徽标与「套装 2/4 件」面板显示 `Chosen Bloodslayer's Hexweave` 等英文名；real_data.js 的 `setNames`（S2·战士→战士 等 13 项）在 index.html 中**完全没有被引用**（grep `setNames` 命中 0），中文映射成为死数据。
- **影响**：中文界面要求不达标；套装计数虽正确但用户看不懂是哪套。
- **位置**：real_data.js items[].set（英文）；index.html:357-358（徽标）、:461-466（套装面板）。
- **建议**：将 set 字段本地化为中文套装名，或在渲染层经 setNames 映射；并打通 setNames 引用。

### P1-4 30 件大秘境装备来源为英文且含 HTML 实体残留
- **现象**：sourceDetail 为 `Kings&#39; Rest`、`The Unbinding of Kith&#39;ix` 共 30 件（`&#39;` 未解码，页面以 textContent 渲染会原样显示「&#39;」）。
- **影响**：中文化不完整 + 显示乱码。
- **位置**：real_data.js mplus 类物品；index.html item 行渲染仅显示 SOURCE_TOKEN 映射所以列表页被掩盖，但搜索框会匹配 sourceDetail、且详情/提示中可见。
- **建议**：构建期做 HTML 实体解码 + 副本名中文映射。

### P1-5 441 件装备覆盖率存疑，对照权威样本 13/14 缺失
- **现象**：用父任务提供的 MythicDrake 14 个样本 id 核对，13 个不在 items 中（含 235309/242664/249919/248113 等 334/344 档常见件）；每槽位件数偏少（戒指 16、副手 12、饰品 29）。
- **影响**：「加载即真实数据」满足，但「数据完整」存疑：玩家常用的多件毕业装在列表中找不到。
- **位置**：real_data.js items（work/ 管道脚本 rebuild_realdata.py 等可复查过滤条件，meta.note 自述「仅收录可升级到满级的装备」）。
- **建议**：与 MythicDrake 全量清单对账，统计缺失率并在数据来源页披露收录口径。

### P1-6 制造业页/宝石页/附魔页为静态框架，无真实数据交互
- **现象**：14 附魔槽位仅显示「已覆盖 n 件」（按装备是否穿上统计，与附魔无关）；real_data.js 有 110 条 enchants 但 index.html 未用其做任何选择/加属性；所有物品 sockets=0，宝石槽恒 0，「永歌钻石」文案提及的宝石在数据中不存在；制造业 6 项为纯文案（「本版保留框架」）；属性拆分四份中宝石/附魔/公函恒 0。
- **影响**：页签 b 的核心诉求（宝石方案、附魔、制造业定制计入属性）未实现，只有展示框架。
- **位置**：index.html `renderGemTab()`；real_data.js `enchants`（110 条 id/itemId 对，无名称无属性）。
- **建议**：若本期不做交互，应在页面明示「仅框架」；至少把 enchants 补名称/属性并允许勾选计入。

### P2-1 数据页「套装 65 套」语义错误
- **现象**：`['套装', D.counts.catalyst+' 套']` 渲染为「套装 65 套」——catalyst 实为 65 件化生台装备，对应 13 个套装。
- **位置**：index.html:609。
- **建议**：改为「化生台装备 65 件 / 套装 13 套」。

### P2-2 「兑换/催化」与「化生台」来源语义重复
- **现象**：SOURCES 同时有 `catalyst 化生台` 与 `token 兑换/催化` 两类，后者 0 件。
- **建议**：合并或重新定义 token 为纹章兑换商装备。

### P2-3 5 件非套装槽装备带 set 标记
- **现象**：`Bite of Zul'jan`（主手×2+饰品）、`Root Warden's Regalia`（鞋+腰）挂在非 5 套装槽位，套装计数逻辑会忽略它们（不计入），但槽位徽标仍显示英文 set 名。
- **影响**：轻微显示歧义（若是武器/饰品套装属正常，则需单独的计数逻辑）。
- **建议**：明确这类 mini-set 的计数与展示规则。

### P2-4 评分未按承诺「明示通用估算」
- **现象**：页面评分框仅标「配装评分」，无「通用估算」字样；权重表写死在代码里未展示。
- **位置**：index.html:148（summary-box）、ROLE_WEIGHTS。
- **建议**：评分旁加 title/脚注「按专精类型的通用权重估算，非模拟 DPS」。

---

## 四、要求核查点 12 项逐条结论

1. **纯静态/零后端**：✅ 无 fetch/XHR/CDN；数据全部内联于 real_data.js（`window.WOW_REAL_DATA`）。
2. **真实数据**：✅ 无编造迹象（demo=false，无示例字样，物品带权威外链）；但覆盖率存疑（P1-5），德文清单属数据管道语言字段错误而非编造（P0-2）。
3. **4 页签**：✅ 齐全且内容对位。
4. **16 槽位**：✅ 实测渲染 16 张卡片，槽位类型 14 种与要求一致。
5. **品质色/装等/来源标签/套装标记**：✅ 均显示；套装标记为英文（P1-3）。
6. **选择器筛选/卸下/搜索**：筛选 ✅（选项不全，P0-3）、卸下 ✅、**搜索 ❌（P1-1）**。
7. **宝石/附魔/制造业页**：14 附魔槽位行 ✅、制造业 6 项 ✅（均静态框架，P1-6）；宝石数据缺失（sockets 全 0）。
8. **9 类来源**：卡片 9 张 ✅、金多赞的迷宫单列 ✅（desc 含 9 房间/难度 1-11/瓦杜 3 枚神话灵魂残片兑换 Myth 2/6 321/英雄残片 Hero 2/6/5 级珍玩与手部附魔；37 件兑换装备 ilvl=321 带 ilvlNote 说明）；但 4 类空数据（P0-3）。
9. **数据结构**：⚠️ 顶层多 `enchants`；item 字段为要求字段的超集（多 setPiece/ilvlNote）。
10. **计算逻辑**：百分比/递减/套装计数/分享 base64 ✅；四份拆分结构在但三份恒 0；评分权重在但未明示「通用估算」（P2-4）；检查清单 11 项中 2 项恒真。
11. **实测**：全部完成（语法、jsdom 渲染、分享往返、系数、来源语言、实体残留、职业联动），证据见下节。
12. **验证方法实测度**：本报告第 1/2/3 项（语法、端到端、file:// 加载）均已实测；**第 4 项截图目检无法执行——本机无 chromium/chrome（`which chromium chromium-browser google-chrome` 均无结果），布局溢出/重叠/黄标未做像素级目检**，已用 jsdom DOM 快照替代验证文本内容，视觉项列为未验证。

---

## 五、实测命令与结果摘录

```bash
# 1) 语法检查（Node vm.Script）
node -e "new (require('vm').Script)(require('fs').readFileSync('real_data.js','utf8'))"
# → real_data.js syntax OK；index.html 内联脚本 syntax OK

# 2) 静态依赖检查
# external http refs: 0；script srcs: ['real_data.js']；fetch: 0；XHR: 0；demo/示例/演示: 0

# 3) 数据结构（vm 加载 real_data.js）
# top keys: meta,items,tracks,raids,dungeons,enchants,setNames,specMap,classMap,counts
# items=441 raids=3 dungeons=8 tracks=4(要求5) demo=false
# ratingPerPercent={crit:46,haste:44,mastery:46,versatility:54}
# bySource={raid:94,world:120,catalyst:65,mplus:125,labyrinth:37}（pvp/vault/token/pickup=0）
# item 字段并集 20 个（要求 19 个全含，多 setPiece/ilvlNote）

# 4) jsdom 端到端（file:// URL，先 eval real_data.js 再 eval 内联脚本）
# slot cards=16；tabs=4；badge=「真实数据 · 12.1.5」；stat rows=4；checklist=11；source cards=9；track items=4
# raidList=[Die Gezeitengebundene Grotte, Der Giftige Abgrund, Die Entfesslung von Kith'ix] ← P0-2
# dungeonList 8 个中 5 个德文 ← P0-2
# 页面文本无「示例系数」「演示」
# class options=14（含「请选择职业」占位）；法师专精=[全部专精,奥术,火焰,冰霜]
# 萨满祭司专精=[全部专精] ← P0-1
# 装备 1 件后 equippedCount=1/16、avgIlvl=344、副属性条显示 475.0%（系数生效）

# 5) 选择器实测
# 搜索「皇冠」：26 行 → 仍 26 行（未过滤）← P1-1
# 来源筛选 mplus：行数不变且来源标签混杂（化生台/团本/世界）← P1-1 同源
# 来源筛选下拉仅 5 项 ← P0-3
# 槽位卡片：「头部天选屠血者精魂兜帽 装等344·化生台 [Chosen Bloodslayer's Hexweave] 卸下」← 套装英文 P1-3

# 6) 分享往返
# b64encode(JSON)→无 +/= 字符；b64decode 逆还原全等
# file:///x/index.html#<hash> 重载后 equippedCount=1/16、方案名「测试分享」、装备名还原 ✓

# 7) 数据抽样（MythicDrake 14 个权威 id）
# 13/14 不在 items 中；命中的 268214 ilvl=334 ✓（stats 结构差异不可直接比字段）← P1-5

# 8) 语言/实体检查
# 英文 sourceDetail 30 件（Kings&#39; Rest / The Unbinding of Kith&#39;ix，实体未解码）← P1-4
# spec class token 不匹配项=[萨满] ← P0-1 根因
# 套装名 15 个全英文；setNames 在 index.html 中 0 引用 ← P1-3

# 9) 截图目检
# 本机无 chromium/chrome，未执行像素级截图（声明为未验证项）
```

---

## 六、复核建议优先级

1. 修 P0-1（萨满专精联动）——一行数据统一即可，但必须加构建断言防回归。
2. 修 P0-2（团本/大秘境/boss 中文名）——数据管道取错语言字段，重跑管道时指定 zhCN。
3. 修 P0-3（4 类来源空数据 + 筛选器动态化）。
4. 修 P1-1（搜索/筛选过滤失效）——功能级 bug，影响主链路。
5. 其余 P1/P2 按清单推进；截图目检需在有浏览器的机器补做。
