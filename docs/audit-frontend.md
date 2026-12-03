# 《魔兽世界》配装网站前端审计报告

**审计对象**：`wow-planner/index.html`（当前 725 行，内联 CSS/JS，引用 `real_data.js`，441 件装备数据）
**审计方式**：**只读审计**，未修改 `index.html` 与 `real_data.js`。验证脚本与临时文件写在 `wow-planner/work/` 与 `/tmp/` 下。
**审计日期**：2026-11-21

> **重要说明（审计期间目标文件被并发修改）**：本次审计过程中，`index.html` 在 21:24 被同机的并发会话修改（行数 717 → 725）。修改前发现的「搜索/筛选 `renderItemList` 未暴露到 window」P0 缺陷**在修改后已被修复**（改用 `addEventListener` 绑定，见 `index.html:712-713`）；萨满祭司专精过滤也一并修复。本报告所有行号与结论均**以 21:24 之后的最终版本重新验证**为准，文中同时标注了修改前→后的状态。

---

## 总体结论

页面**能正常初始化**：jsdom 加载无错误，16 个槽位、11 项检查清单、9 张来源卡、4 条升级轨道、数据页 11 条信息均正常渲染。但仍有 **1 个 P0 致命数值缺陷**：属性面板副属性百分比换算 `pct()` 多乘了 `100`，导致所有百分比展示放大 100 倍。此外 `roleForSpec()` 分类对 4 个专精给出**错误权重分类**（3 个坦克专精被判成近战、1 个治疗专精被判成近战），直接影响配装评分。

汇总：

| 严重度 | 数量 |
|---|---|
| **P0（会出错 / 功能不可用）** | **1** |
| **P1（重要）** | **6** |
| **P2（轻微）** | **5** |

其余核对项（JS 语法、jsdom 加载渲染、16 槽渲染/点击选装/卸下、4 页签切换、13 职业→专精联动、搜索与来源筛选、导入导出 JSON 往返、分享链接 base64 中文往返、`getItem` 兜底、属性加法边界、副属性换算除零保护）经实测**均正常，无问题**。

---

## P0 — 会出错 / 功能不可用

### P0-1 属性面板副属性百分比公式整体放大 100 倍（`pct` 多乘了 100）

- **现象**：属性面板四根副属性条（暴击/急速/精通/全能）的进度条宽度与数值显示为真实百分比的 **100 倍**。暴击合计 2471 点时，进度条文字显示 **`5371.7%`**（应为 `53.7%`），进度条被 `Math.min(100, p)` 截断在 100% 满格。
- **影响**：**所有副属性百分比展示均错误**；进度条在绝大多数正常配装下恒为 100% 满格，失去比较意义，用户无法判断副属性堆叠水平。这是核心数值展示缺陷。
- **具体位置**：
  - `index.html:291` — `function pct(val,per){return per? (val/per*100):0;}`
  - 调用处：`index.html:450` `var p=pct(b.val,b.per);`；用于 `index.html:452` `bar.style.width=Math.min(100,p)+'%';` 与 `index.html:453` `bar.textContent=p.toFixed(1)+'%';`
- **复现方式 / 证据**：
  - 数据：`M.ratingPerPercent = {crit:46, haste:44, mastery:46, versatility:54}`；递减线 `dr.crit[0]=1380`，即 1380 点对应 **30%**（`1380/46 = 30`）。
  - 实测：将 16 个槽位按暴击最大化配满后 `sum.crit = 2471`，面板显示 `critBarText = "5371.7%"`、`critBarWidth = "100%"`。正确值应为 `2471/46 = 53.7%`。
  - 直接调用 `pct(2471,46)` 返回 `5371.739130434783`，应为 `53.717…`。误差恒为 ×100。
- **建议改法**：改为 `function pct(val,per){return per? (val/per):0;}`（或保留 `*100` 的同时把显示改成 `(val/per).toFixed(1)+'%'`）。注意该函数同时影响 `Math.min(100,p)` 的宽度裁剪，修正后进度条即可正确反映比例。

---

## P1 — 重要

### P1-1 `textContent` 写入 HTML 片段，「过递减线」标记以纯文本原样显示（渲染问题）

- **现象**：当某副属性超过第一段递减线时，`stat-val` 里期望出现红色的「过递减线」小标签；实际显示为**未经渲染的完整 HTML 字符串**，`.dr-mark` 元素并不存在，CSS 样式（橙色、`margin-left`）完全失效。
- **影响**：面板出现类似 `2,471<span class="dr-mark">过递减线</span>` 的乱码式文本，视觉异常，递减提示失效。
- **具体位置**：`index.html:456`
  ```js
  var val=document.createElement('span');val.className='stat-val';
  val.textContent=fmt(b.val)+(overDr?'<span class="dr-mark">过递减线</span>':'');
  ```
- **复现方式 / 证据**：jsdom 实测，暴击超过递减线后：
  - `statValTexts[0] = "2,471<span class=\"dr-mark\">过递减线</span>"`（原样字符串）
  - `drMarkElementExists = false`（`document.querySelector('#attrPanel .dr-mark')` 查不到）
  - 对照实验：同一字符串分别设 `textContent` 与 `innerHTML`，只有 `innerHTML` 能生成可被 `querySelector('.dr-mark')` 命中的元素。
- **建议改法**：改用 `innerHTML`；或先 `val.textContent=fmt(b.val)`，再 `if(overDr){var m=document.createElement('span');m.className='dr-mark';m.textContent='过递减线';val.appendChild(m);}`。

### P1-2 `roleForSpec` 分类错误：3 个坦克专精 + 1 个治疗专精被判为近战，评分权重用错

- **现象**：评分按 `roleForSpec` 把专精映射到 `melee/caster/tank/heal` 四套权重。正则关键字只覆盖了部分职业专精名，导致以下专精**落到错误的分类**：
  - `死亡骑士·鲜血`（Blood DK，**坦克**）→ 代码返回 `melee`（错误，应为 `tank`）
  - `恶魔猎手·复仇`（Vengeance DH，**坦克**）→ 代码返回 `melee`（错误，应为 `tank`）
  - `武僧·酒仙`（Brewmaster，**坦克**）→ 代码返回 `melee`（错误，应为 `tank`）
  - `唤魔师·恩护`（Preservation，**治疗**）→ 代码返回 `melee`（错误，应为 `heal`）
- **影响**：这 4 个专精的「配装评分」使用近战权重（`crit 1.0 / haste 0.8 / mastery 0.7 / vers 0.6`），而坦克权重为（`crit 0.5 / haste 0.5 / mastery 0.8 / vers 0.9`）、治疗为（`crit 0.8 / haste 0.9 / mastery 0.7 / vers 0.7`）。坦克用户会被高估暴击/急速、低估全能，评分方向性错误，用户无法据其比较配装优劣。
- **具体位置**：
  - `index.html:264-270` — `function roleForSpec(spec){ … }`（tank 关键字仅 `/(防护|坦克|坦)/`，heal 关键字仅 `/(治疗|织雾|恢复|神圣|戒律)/`）
  - 调用处：`index.html:475` `var role=roleForSpec(state.specId?D.specMap[state.specId]:'');`；权重取用 `index.html:476-478`
- **复现方式 / 证据**：对全部 40 个专精名逐一调用 `roleForSpec`，输出：
  - `死亡骑士·鲜血 → melee`、`恶魔猎手·复仇 → melee`、`武僧·酒仙 → melee`、`唤魔师·恩护 → melee`
  - 对照正确分类：`战士·防护/圣骑士·防护 → tank`（正则命中「防护」），`牧师·戒律 → heal`（命中「戒律」），但「鲜血/复仇/酒仙/恩护」均无对应关键字。
- **建议改法**：按专精语义补全关键字，例如 tank 增补 `/(鲜血|复仇|酒仙|血|坦)/`，heal 增补 `/(恩护|治愈|治疗)/`；更稳妥的做法是改为查表：在 `real_data.js` 的 `specMap` 或新增 `specRole` 字段里为每个专精显式标注 role，避免依赖名称正则。

### P1-3 数据源面板「套装 65 套」口径错误，实为化生台物品数

- **现象**：「数据来源」页签的 `info-list` 中，`['套装', D.counts.catalyst+' 套']` 显示为 **「套装 65 套」**，但 `counts.catalyst` 是「化生台」物品的**数量**（65 件），并非套装套数。
- **影响**：数据来源页向用户展示**错误的统计口径**，易误导（真实套装名共 15 个），属于数据展示错误。
- **具体位置**：`index.html:614` — `['套装', D.counts.catalyst+' 套'],`
- **复现方式 / 证据**：
  - `real_data.js` 中 `counts.catalyst = 65`，且 `items.filter(sourceType==='catalyst').length === 65`。
  - 实测 `uniqueSetNames = 15`（`D.items.filter(i=>i.set)` 去重后仅 15 个套装名）。
  - jsdom 实测 `sourceInfo` 文本含 `"套装65 套"`，与「物品总数 441 件 / 团本 3 个」并列，口径明显不一致。
- **建议改法**：标签与来源对齐，如改为 `['化生台物品', D.counts.catalyst+' 件']`，并另起一条用真实计数 `D.items.filter(i=>i.set).length`（或新增 `counts.sets`）显示「套装 N 套」。

### P1-4 导入（及分享链接载入）不重置槽位，旧配装残留并被混入新方案

- **现象**：`setState()` 只覆盖传入 JSON 中**存在的槽位 key**，未传入的槽位保留旧值。导入一个只含部分槽位的 JSON 时，旧装备会**残留在新方案中**；分享链接载入同理。
- **影响**：用户导入/分享载入后，属性面板与检查清单统计的是**新旧混合的装备**，结果与预期方案不符，属静默的数据污染。
- **具体位置**：`index.html:667` — `setState(s)`：
  ```js
  if(s.slots)SLOTS.forEach(function(sl){for(var i=0;i<sl.count;i++){var k=sl.key+'_'+i;
    if(s.slots[k]!==undefined)state.slots[k]=s.slots[k];}});
  ```
- **复现方式 / 证据**：先配 `head_0=271510, neck_0=268252`；再调用 `setState({name:'partial', slots:{finger_0:268251}})`。
  - 导入后 `state.slots` 仍含 `{"head_0":271510,"neck_0":268252,…,"finger_0":268251,…}`。
  - `staleRetained = true`（`head_0`、`neck_0` 原样保留）。
- **建议改法**：导入时先清空槽位再写入，例如把 `if(s.slots)` 分支改为先 `SLOTS.forEach(...) state.slots[k]=null;` 再遍历赋值；或在 `importPlan`/`loadFromHash` 中先调用一次全空 `setState({slots:{}})`。

### P1-5 导入/分享载入只更新内部 `state.specId`，不同步职业/专精下拉框

- **现象**：`setState()` 更新了 `state.classId/specId` 并给 `specSel.value` 赋值，但**从不更新 `classSel`**；且当 `specSel` 的当前选项里不存在该 spec 时，`specSel.value` 赋值会**静默失败**（保留空值或旧值）。UI 与内部状态不一致，评分按新专精计算，而下拉框显示别的。
- **影响**：导入一个法师方案时，职业框仍显示「战士」，专精框显示空；用户看到的专精与评分所用权重不一致，属状态/UI 脱节。
- **具体位置**：`index.html:664-669` — `setState(s)`；尤其 `index.html:665-666` 只写 `state.classId` 与 `specSel.value`，无 `classSel` 同步、无选项重建。
- **复现方式 / 证据**：
  - 设 UI 职业=`1`（战士）、专精=`71`；`setState({classId:'8',specId:'62'})`。
  - 之后下拉框返回 `{classVal:"1", specVal:""}`（职业未变、专精置空），而内部 `getState()` 返回 `{classId:"8", specId:"62"}`。
  - 更极端：职业=战士（specSel 只有 71/72/73）时 `setState({specId:'1467'})`（唤魔师），`specSel.value` 变为空，内部 `state.specId` 仍是 `1467`，`renderAll()` 评分按唤魔师权重算但界面无对应专精（且触发 P1-2 的分类偏差）。
- **建议改法**：`setState` 中同步重建下拉框——先 `classSel.value=s.classId` 并触发与 `classSel.onchange` 相同的选项重建逻辑，再 `specSel.value=s.specId`；对未知/不匹配的 id 做兜底（回退到「全部专精」并提示）。

### P1-6 分享链接 `loadFromHash()` 仅初始化时调用一次，hash 变化不重新载入

- **现象**：`loadFromHash()` 只在脚本末尾初始化时执行一次。用户复制分享链接后在**同一个已打开的页面**上改 hash（或浏览器前进/后退、从别的页面导航回带 hash 的地址但脚本已运行）不会触发载入，需整页刷新。
- **影响**：分享链接「回到本页粘贴 hash」的常见路径体验不连贯；用户以为改了链接就会载入，实际无反应。属交互缺陷（非致命，刷新可绕过）。
- **具体位置**：`index.html:703-707` — `loadFromHash()` 定义；`index.html:715` — 仅初始化调用一次；全文件**无** `window.addEventListener('hashchange', loadFromHash)`（`grep hashchange` 无命中）。
- **复现方式 / 证据**：jsdom 中先赋值 `w.location.hash = enc`，由于脚本已执行完毕，`loadFromHash` 不会再次运行，页面状态不变；只有重新创建 JSDOM（模拟整页刷新）才载入（该路径实测成功，`hashToast = "已从分享链接载入配装"`，中文名与槽位正确还原，`roundtrip: true`）。
- **建议改法**：初始化段追加 `window.addEventListener('hashchange', loadFromHash);`（建议加去抖，避免重复 toast）。

---

## P2 — 轻微

### P2-1 检查清单「装等无短板」在空配装时恒为通过

- **现象**：第 10 项文案「装等无短板（最低 ≥ 平均-15）」，实现为 `ilvlOk=equipped===0||minIlvl>=avgIlvl-15`。空配装时 `equipped===0` 恒为 `true`，直接判「通过」。
- **影响**：未装备任何物品时，清单显示「✓ 装等无短板」，给用户「空配装合格」的错误印象；同时「最低 ≥ 平均-15」阈值口径本身也较宽松（16 件平均 334、最低 321 时 `321 ≥ 319` 即通过），标题与判据易误导。
- **具体位置**：`index.html:500` — `var ilvlOk=equipped===0||minIlvl>=avgIlvl-15;`；`index.html:511` — `{ok:ilvlOk,text:'装等无短板（最低 ≥ 平均-15）'}`
- **复现方式 / 证据**：将 16 个槽位全部置为 `null` 后 `renderAll()`，空状态清单中第 10 项为 `"✓装等无短板（最低 ≥ 平均-15）"`（其余存在性项如「主属性/耐力已堆叠」在真正空配装下正确显示 ✗）。
- **建议改法**：改为 `var ilvlOk=equipped>0 && minIlvl>=avgIlvl-15;`，空配装时统一显示 ✗ 或「—/未检测」。

### P2-2 `SOURCE_TOKEN` 重复声明，第 255 行那份是死代码

- **现象**：`SOURCE_TOKEN` 被声明了两次：`index.html:255`（无 `labyrinth`）与 `index.html:297`（含 `labyrinth:'金多赞'`）。二者在同一 IIFE 作用域，第 255 行声明**在运行时被第 297 行整体覆盖**，是死代码。
- **影响**：无功能影响（第 297 行版本生效，`labyrinth` 标签正常显示）。但重复声明易误导，读者可能误以为 255 行生效。
- **具体位置**：`index.html:255` 与 `index.html:297`；使用处 `index.html:402` `src.textContent=SOURCE_TOKEN[it.sourceType]||'';`
- **复现方式 / 证据**：`grep -n 'SOURCE_TOKEN' index.html` 命中 255、297、402 三行；`real_data.js` 中 `labyrinth` 物品 37 件，当前物品行标签显示「金多赞」（如 `蹈火者的法冠装等 321…金多赞`），证明 297 行版本生效、255 行被覆盖。
- **建议改法**：删除第 255 行的重复声明，只保留一处（建议合并到 `SOURCE_LABEL` 附近统一管理）。

### P2-3 死代码：`getItemsBySlot`、`enchCount` 定义后从未使用

- **现象**：
  - `index.html:281` `function getItemsBySlot(slotKey){...}` 定义后全文件无任何调用（实际筛选走 `getItemsForSpec`）。
  - `index.html:527` `var sockets=0,enchCount=0;` 中 `enchCount` 从未被读写，始终为 0。
- **影响**：无功能影响，增加维护成本、易误导（读者可能以为存在未实现的「附魔计数」逻辑）。
- **具体位置**：`index.html:281`、`index.html:527`
- **复现方式 / 证据**：`grep -n 'getItemsBySlot' index.html` 仅命中定义行；`grep -n 'enchCount' index.html` 仅命中第 527 行声明。
- **建议改法**：删除未使用函数与变量，或若确要显示「已附魔槽位数」，用 `enchCount` 累计 `state.enchs` 并渲染（当前 `state.enchs` 也从未被写入）。

### P2-4 `MAX_TRACK_ILVL = 334` 与实际数据上限 344 不一致

- **现象**：`upgradeHint(it)` 在 `it.ilvl < 334` 时返回「可升至 334」。但数据里存在 `baseIlvl=344` 的装备（56 件），334 以上为已满级顶装；常量 334 与 344 顶装并存，提示口径易混淆。
- **影响**：对 334 以下的中间装等装备提示「可升至 334」；部分 321 装备（`ilvlNote` 亦写「可用纹章升级至 334」）确实对，但整体常量与 344 顶装并存易误导用户以为 334 是最终目标。
- **具体位置**：`index.html:300` `var MAX_TRACK_ILVL = 334;`；`index.html:301-305` `upgradeHint()`
- **复现方式 / 证据**：数据分布 `baseIlvl: {321:107, 324:1, 331:61, 334:216, 344:56}`，最大 344；`upgradeHint` 对 `ilvl>=334` 一律返回空，对 331/321 返回「可升至 334」。
- **建议改法**：将常量改为数据真实上限，或引入按轨道区分的上限表，文案区分「可升至轨道满级 334 / 顶级装备 344」。

### P2-5 「属性分解」面板中「宝石 / 附魔 / 公函」恒为 0，且这些输入在 UI 上无任何入口

- **现象**：`renderGemTab()` 的 `parts.gem/ench/writ` 三个对象在全文件中**从未被写入**（只有 `parts.gear` 从 `it.stats` 累加）。因此宝石/附魔/公函三项永远显示 `主 0 / 耐 0`，「合计」也等于装备值。数据里 441 件装备 `sockets` 全为 0，宝石槽位统计恒为 0。
- **影响**：属性分解面板名不副实，三个维度是空框架，显示误导性的 `0`。
- **具体位置**：
  - `index.html:566` — `parts` 初始化（gem/ench/writ 各字段初值 0）
  - `index.html:567` — 仅 `parts.gear` 累加
  - `index.html:570-573` — 输出宝石/附魔/公函（恒 0）
  - 状态定义 `index.html:273` `state={…,gems:{},enchs:{},writ:{}}` 也从未被写入
- **复现方式 / 证据**：配满 16 件后 `breakdownText` 为 `"…宝石主 0 / 耐 0附魔主 0 / 耐 0公函主 0 / 耐 0合计主 1,950"`；`items.filter(i=>i.sockets>0).length === 0`（441 件 `sockets` 全为 0）。
- **建议改法**：若本期不做宝石/附魔输入，明确标注「宝石/附魔/公函暂未纳入统计」，避免误导性 `0`；若要做，需补 UI 与 `state.gems/enchs/writ` 写入逻辑，并修复 `real_data.js` 的 `sockets` 全为 0。

### P2-6 来源面板 `SOURCES` 列 9 类，但数据仅 5 类，4 类恒显示「0 件」

- **现象**：`SOURCES` 定义了 `raid/mplus/catalyst/labyrinth/world/pvp/vault/token/pickup` 共 9 项，而数据里 `sourceType` 只有 5 种。`pvp/vault/token/pickup` 四类在「装备来源」页签会显示「0 件」；筛选器下拉也只有 6 项（raid/mplus/labyrinth/catalyst/world + 全部），与来源面板的 9 类口径不一致。
- **影响**：来源面板出现 4 个恒为 0 的空卡片，信息冗余；筛选器与来源面板口径不一致。
- **具体位置**：`index.html:244-254`（`SOURCES` 9 项）；`index.html:131-138`（筛选器仅 6 项）；`index.html:581-585`（渲染用 `counts[s.id]||0`）
- **复现方式 / 证据**：数据 `sourceTypes = ['raid','world','catalyst','mplus','labyrinth']`；jsdom 实测来源页渲染 9 张卡，其中 4 张计数为 0。
- **建议改法**：来源面板按数据实际来源动态渲染（`Object.keys(counts)`），或对框架类来源明确标注「暂无数据」；筛选器与来源面板共用同一来源集合。

---

## 已核查且确认正常的项

| 核查项 | 结论 | 证据 |
|---|---|---|
| JS 语法 | ✅ 通过 | `node --check /tmp/inline_1.js` → `SYNTAX OK`；`node --check real_data.js` → `REAL_DATA SYNTAX OK` |
| 运行时错误（加载阶段） | ✅ 无错误 | jsdom 经本地静态服务加载最终版，`errors: []`；16 槽、11 项检查清单、9 来源卡、4 轨道、数据页 11 条均正常 |
| 搜索框 / 来源筛选器 | ✅ 已修复（审计期间并发修复） | `renderItemList` 现经 `addEventListener` 绑定（`index.html:712-713`）。输入不存在关键词后列表变 `1` 行、文案「该专精下此槽位暂无装备」；按 `labyrinth` 筛选得 4 行；搜索/筛选过程无 `ReferenceError` |
| 16 槽渲染 / 点击选装 / 卸下 | ✅ 正常 | `slot cards: 16`；点击头部卡片 → 选择器出现（`display:block`）；点选一行 → `state.slots['head_0']` 正确写入，`avgIlvl=344`；「卸下」按钮 → `0/16` |
| 4 页签切换 | ✅ 正常 | `switchTab` 后仅当前页 `display:''`，其余为 `none`（plan/gem/source/data 四组验证一致） |
| 职业→专精联动（含萨满） | ✅ 已修复 | 13 个职业的专精列表均正确过滤；「萨满祭司」现正确显示 萨满·元素/增强/恢复（修改前漏过滤，已修复）；未选职业时显示全部 40 专精 +「全部专精」 |
| 分享链接 base64 中文往返 | ✅ 正常 | `+/=` 替换与还原对称；`"我的方案🎮「测试」"`、`"套装「光明使者」"` 经 JSON→encode→decode→JSON 完整还原（`ok:true`）；hash 整页载入后 `planName`、槽位、spec 均正确 |
| 导入/导出 JSON 往返 | ✅ 正常 | `JSON.stringify(getState()) → setState → getState()` 槽位完全一致（`importExportRoundtrip: true`） |
| `getItem()` 查不到 id | ✅ 有兜底 | `getItem('NOPE')` 返回 `null`；`renderSlots`/`renderAttrs` 均对 `null` 结果做了 `if(it)` 保护，未报错 |
| 属性加法边界（负数/缺字段） | ✅ 正常 | 数据中无负属性；`sum` 累加用 `st.xxx||0` 兜底，缺字段不报错 |
| 副属性换算除零 | ✅ 安全 | `pct(val,per)` 对 `per=0` 返回 0，不会 NaN/Infinity（注：公式本身仍有 P0-1 的 ×100 问题） |
| 套装 2/4 件计数（head/shoulder/chest/hands/legs） | ✅ 逻辑正确 | `SET_SLOTS` 与数据一致；实测 5 件身体套装正确显示「5 件 ✅ 4 件套」、2 件正确显示「2 件 ✅ 2 件套」。**已知边界**：非身体槽位的套装（`Bite of Zul'jan` 主手+饰品、`Root Warden's Regalia` 脚+腰）因不在 `SET_SLOTS` 内不计入套装计数——此为设计口径限制（游戏内这些套装确实跨槽位），仅提示，不计为缺陷 |
| 检查清单引用未定义变量 | ✅ 无 | 11 项判定所用变量（`setCount/equipped/sum/slotCount/slotIds/srcTypes/minIlvl`）均已定义，无 ReferenceError |
| 事件冒泡误操作 | ✅ 正确 | 卸下按钮用 `e.stopPropagation()`，不会误触槽位卡片；槽位卡片与物品行的 onclick 目标明确 |
| 数据校验面板（validation） | — | 页面中**不存在** validation 面板，任务点所列的校验显示逻辑无对应代码，无此项可审计 |
| 目标装等（目标装等为 0/负数） | — | 页面中**不存在**「目标装等」输入项，无此项可审计 |

---

## 附：实际运行的验证命令与结果

以下命令均在 `<project-root>` 下执行，**未修改 `index.html` / `real_data.js`**。

### 1. 提取内联脚本并做语法校验
```bash
cd <project-root>
node -e "
const fs=require('fs');
const html=fs.readFileSync('index.html','utf8');
const re=/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g;
let m,i=0;
while((m=re.exec(html))){ i++; fs.writeFileSync('/tmp/inline_'+i+'.js',m[1]); }
console.log('inline scripts',i);
"
node --check /tmp/inline_1.js && echo "SYNTAX OK"
node --check real_data.js && echo "REAL_DATA SYNTAX OK"
```
**结果**：`inline scripts 1`；`SYNTAX OK`；`REAL_DATA SYNTAX OK`。

### 2. 本地静态服务 + jsdom 加载，捕获渲染错误
```bash
# 8139 端口起静态服务（后台）
node -e "…http.createServer…listen(8139)…"
curl -s -o /dev/null -w "%{http_code} " http://localhost:8139/index.html   # 200
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8139/real_data.js # 200
node work/final_load.js
```
**结果**：`errors: []`；`slotCards 16`、`checklist 11`、`sourceCards 9`、`tracks 4`、`sourceInfo 11`、`raidDivs 13`、`dungeonDivs 8`。
> 说明：以 `file://` 或不可达端口加载时 jsdom 会报 `Could not load script: real_data.js`，改用本地静态服务后脚本正常加载，证明问题仅是 jsdom 对相对资源的加载方式，非页面本身问题。

### 3. 深度交互测试（搜索、筛选、套装、递减线、检查清单、导入、角色分类）
```bash
node work/audit_v2.js     # 最终版全面重测
node work/audit_deep.js   # 职业/专精、套装、dr-mark、搜索筛选（基于修改前版本）
node work/audit_harness.js
node work/audit_search.js
node work/audit_import.js
node work/audit_share.js
```
**关键结果摘录（最终版 `audit_v2.js`）**：
- 搜索：`searchBefore 26`；输入不存在关键词后 `searchAfterNoResult 1`、文案「该专精下此槽位暂无装备」；按 `labyrinth` 筛选 `rowsLabyrinthFilter 4`；`errorsDuringSearch: []`。
- 百分比：`critBarText "5371.7%"`、`critBarWidth "100%"`、`pct(2471,46) = 5371.739…`。
- 递减线：`drMarkExists false`、`statValTexts[0] = "2,471<span class=\"dr-mark\">过递减线</span>"`。
- 套装：`setPanelNonListed` 显示身体套装各 1 件；非身体套装在另一次专用测试中确认显示「未装备套装件」（`Bite of Zul'jan`、`Root Warden's Regalia`）。
- 空配装：`ilvlOk` 项显示 `✓`；真正空配装下「主属性/耐力已堆叠」正确显示 ✗。
- 导入：`staleRetained true`；导入外来职业后 `afterImportUI {classVal:"1",specVal:""}` 而内部 `{classId:"8",specId:"62"}`。
- 角色分类：`死亡骑士·鲜血→melee`、`恶魔猎手·复仇→melee`、`武僧·酒仙→melee`、`唤魔师·恩护→melee`。
- base64：`b64 [{ok:true},{ok:true}]`。

### 4. 数据层核验
```bash
node -e "global.window={};require('./real_data.js');const D=global.window.WOW_REAL_DATA;…"
```
**结果**：`items 441`；`counts.bySource {raid:94,world:120,catalyst:65,mplus:125,labyrinth:37}`；`unique set names 15`；`catalyst items 65`；`sourceTypes 5 类`；`baseIlvl dist {321:107,324:1,331:61,334:216,344:56}`；`items.filter(i=>i.sockets>0).length === 0`；无负属性字段。

> 临时脚本目录：`wow-planner/work/`（`audit_load.js`、`audit_load2.js`、`audit_harness.js`、`audit_deep.js`、`audit_final.js`、`audit_search.js`、`audit_import.js`、`audit_share.js`、`audit_v2.js`、`final_load.js`）。这些脚本仅用于审计，不影响 `index.html`。

---

## 问题汇总表

| 编号 | 严重度 | 问题 | 位置 |
|---|---|---|---|
| P0-1 | P0 | `pct()` 多乘 100，副属性百分比全部放大 100 倍 | `index.html:291, 450-453` |
| P1-1 | P1 | `textContent` 写 HTML，递减线标记原样显示为文本 | `index.html:456` |
| P1-2 | P1 | `roleForSpec` 误判 3 坦克 + 1 治疗为近战，评分权重用错 | `index.html:264-270, 475-478` |
| P1-3 | P1 | 数据源页「套装 65 套」口径错误（实为化生台物品数） | `index.html:614` |
| P1-4 | P1 | 导入/分享载入不重置槽位，旧装备残留 | `index.html:667` |
| P1-5 | P1 | 导入只更新内部 spec，不同步职业/专精下拉框 | `index.html:664-669` |
| P1-6 | P1 | 分享 hash 变化不触发重新载入（无 hashchange） | `index.html:703-707, 715` |
| P2-1 | P2 | 检查清单「装等无短板」空配装恒通过 | `index.html:500, 511` |
| P2-2 | P2 | `SOURCE_TOKEN` 重复声明，第 255 行为死代码 | `index.html:255, 297, 402` |
| P2-3 | P2 | `getItemsBySlot`、`enchCount` 死代码 | `index.html:281, 527` |
| P2-4 | P2 | `MAX_TRACK_ILVL=334` 与数据 344 顶装不一致 | `index.html:300-305` |
| P2-5 | P2 | 属性分解中宝石/附魔/公函恒为 0，无 UI 入口 | `index.html:566-573` |
| P2-6 | P2 | 来源面板 9 类 vs 数据 5 类，4 类恒为 0 且筛选器口径不一 | `index.html:131-138, 244-254` |
