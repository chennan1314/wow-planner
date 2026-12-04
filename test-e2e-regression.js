/* ============================================================================
 * wow-planner 修复项独立回归验证（第二轮）
 * 验证开发 4 项修复，全部用 jsdom 真实加载页面驱动 DOM，独立断言。
 * 运行：node test-e2e-regression.js
 * ==========================================================================*/
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = __dirname;
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const realDataSrc = fs.readFileSync(path.join(ROOT, 'real_data.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');

const RESULTS = [];
const ISSUES = [];
function check(id, name, pass, evidence) {
  RESULTS.push({ id, name, pass: !!pass, evidence: evidence == null ? '' : String(evidence) });
  return !!pass;
}
function issue(severity, title, detail, evidence) {
  ISSUES.push({ severity, title, detail, evidence: evidence == null ? '' : String(evidence) });
}

const errors = [];
const consoleErrors = [];
const dom = new JSDOM(html, {
  url: 'http://localhost/index.html',
  runScripts: 'outside-only',
  pretendToBeVisual: true,
  beforeParse(window) {
    window.addEventListener('error', (e) => { errors.push(e.error ? (e.error.stack || String(e.error)) : String(e.message || e)); });
    const oErr = window.console.error;
    window.console.error = function (...a) { consoleErrors.push(a.map(String).join(' ')); oErr.apply(window.console, a); };
    window.onerror = function (msg, src, line, col, err) { errors.push((err && err.stack) || String(msg)); return false; };
    window.scrollTo = function () {};
  },
});
const w = dom.window;
try { w.eval(realDataSrc); w.eval(appSrc); } catch (e) { errors.push('load: ' + (e.stack || e)); }
const A = w.WOWPlanner && w.WOWPlanner.app;
const D = w.WOW_REAL_DATA;
const document = w.document;
function q(sel) { try { return document.querySelector(sel); } catch (e) { return null; } }
function qAll(sel) { try { return Array.from(document.querySelectorAll(sel)); } catch (e) { return []; } }
function text(node) { return node ? node.textContent.replace(/\s+/g, ' ').trim() : ''; }
function click(node) { node.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true })); }
function fire(node, type) { node.dispatchEvent(new w.Event(type, { bubbles: true, cancelable: true })); }
function setVal(node, v) { node.value = v; fire(node, 'change'); }
function setIlvl(node, v) { node.value = v; fire(node, 'input'); }

const slotKeys = A.SLOTS.flatMap((s) => Array.from({ length: s.count }, (_, i) => s.key + '_' + i));

console.log('=== 4 项修复独立回归验证 ===\n');

/* =========================================================================
 * 修复 1：P1-1 方案对比 A 列恒空
 * ========================================================================= */
console.log('【修复 1】P1-1 方案对比槽位对比 A 列');
A.plans[0].specId = ''; A.plans[0].classId = '';
// 方案 A：配满 16 槽；方案 B：配满但部分换装
Object.keys(A.plans[0].slots).forEach((k) => { A.plans[0].slots[k] = null; });
slotKeys.forEach((k) => { const it = D.items.find((i) => i.slot === k.split('_')[0]); if (it) A.equipItem(k, it.id); });
A.saveCurrent(true);
const pA = JSON.parse(JSON.stringify(A.plans[0])); pA.id = 'rgA'; pA.name = '回归A';
const pB = JSON.parse(JSON.stringify(A.plans[0])); pB.id = 'rgB'; pB.name = '回归B';
// B 换成不同装备，制造槽位差异
Object.keys(pB.slots).forEach((k) => {
  const type = k.split('_')[0];
  const cur = D.items.find((i) => String(i.id) === String(pB.slots[k]));
  const alt = D.items.filter((i) => i.slot === type && i.id !== (cur && cur.id))[0];
  pB.slots[k] = alt ? String(alt.id) : pB.slots[k];
});
A.plans.push(pA, pB);
A.switchView('compare');
setVal(document.getElementById('cmpSelectA'), pA.id);
setVal(document.getElementById('cmpSelectB'), pB.id);
const colA = q('#compareBody .cmp-slot-col');
const colB = qAll('#compareBody .cmp-slot-col')[1];
const rowsA = colA ? colA.querySelectorAll('.cmp-slot-pair').length : -1;
const rowsB = colB ? colB.querySelectorAll('.cmp-slot-pair').length : -1;
check('R1-1', 'A 列渲染 16 个槽位行', rowsA === 16, 'A列=' + rowsA);
check('R1-2', 'B 列渲染 16 个槽位行', rowsB === 16, 'B列=' + rowsB);
check('R1-3', 'A 列非空且显示方案 A 装备名', rowsA === 16 && /回归A|装备|装等/.test(text(colA)) && text(colA).length > 50, 'A列文本长度=' + text(colA).length);
// 逐件核对：A 列每行应显示装备名（非"未装备"），且与方案 A 槽位一一对应
const aBoxes = colA ? Array.from(colA.querySelectorAll('.cmp-slot-box')) : [];
const aFilled = aBoxes.filter((b) => !b.classList.contains('empty')).length;
check('R1-4', 'A 列各槽位显示已装配装备（逐件可核对）', aFilled === 16, 'A列已装备盒=' + aFilled + '/16');
// 差异高亮：A/B 换装后应有 diff 标记
const diffPairs = qAll('#compareBody .cmp-slot-box.diff').length;
check('R1-5', '差异槽位被高亮标记', diffPairs > 0, 'diff 盒数=' + diffPairs);
// A 列与 B 列内容应不同（确实在对比，而非复制同一列）
check('R1-6', 'A 列与 B 列内容确实不同（独立节点）', text(colA) !== text(colB), 'A=' + text(colA).slice(0, 40) + ' vs B=' + text(colB).slice(0, 40));

/* =========================================================================
 * 修复 2：装等区间筛选已移除（设计红线，勿复活）
 * 背景：全部装备装等统一 334，区间筛选无区分度，app.js 已删除 itemIlvlMin/Max。
 * 本组用例改为断言控件确实不存在，防止有人为了过测试把死控件加回来。
 * ========================================================================= */
console.log('\n【修复 2】装等区间筛选已移除（红线校验）');
A.switchPlan(A.plans[0].id, true);
A.plans[0].specId = '';
A.setFilter({ sources: [], search: '', socketOnly: false });
A.renderAll();
check('R2-1', '装等区间控件已移除（itemIlvlMin/itemIlvlMax 不存在）',
  !q('#itemIlvlMin') && !q('#itemIlvlMax'),
  q('#itemIlvlMin') || q('#itemIlvlMax') ? '控件被重新加回，违反设计红线' : '已移除');
check('R2-2', '筛选状态不再包含 ilvlMin/ilvlMax 字段',
  A.filters ? (A.filters.ilvlMin === undefined && A.filters.ilvlMax === undefined) : true,
  'filters 键=' + Object.keys(A.filters || {}).join(','));
// 打开头部候选面板，确认槽位筛选仍可用（基线不回归）
const headCard = qAll('#slotGrid .slot-card').find((c) => c.dataset.slot === 'head_0');
click(headCard);
const totalRows = qAll('#itemList .item-row').filter((r) => r.dataset.itemId).length;
check('R2-3', '移除装等控件后槽位候选仍正常渲染', totalRows > 0, '候选行数=' + totalRows);
check('R2-4', '装等列统一显示 334',
  qAll('#itemList .item-row .ir-ilvl').every((e) => /334/.test(text(e))),
  '样例=' + (qAll('#itemList .item-row .ir-ilvl')[0] ? text(qAll('#itemList .item-row .ir-ilvl')[0]) : '无'));

/* =========================================================================
 * 修复 3：P2-4 满槽短板无可替换候选
 * ========================================================================= */
console.log('\n【修复 3】P2-4 满槽方案短板替换候选');
A.switchPlan(A.plans[0].id, true);
A.plans[0].specId = '';
// 构造满槽偏科方案：优先堆暴击、急速偏低的装备，确保有副属性短板
Object.keys(A.plans[0].slots).forEach((k) => { A.plans[0].slots[k] = null; });
// 选暴击高、其他副属性低的装备填满槽位
const critHeavy = D.items.filter((i) => (i.stats.crit || 0) > 0)
  .sort((a, b) => (b.stats.crit || 0) - (a.stats.crit || 0));
let filled = 0;
for (const k of slotKeys) {
  if (filled >= 16) break;
  const it = critHeavy.find((i) => i.slot === k.split('_')[0]);
  if (it) { A.equipItem(k, it.id); filled++; }
}
// 若仍有空槽，用任意装备填满，确保满槽
for (const k of slotKeys) {
  if (!A.plans[0].slots[k]) { const it = D.items.find((i) => i.slot === k.split('_')[0]); if (it) A.equipItem(k, it.id); }
}
check('R3-1', '构造满槽方案（16 槽全装配）', A.computeStats(A.plans[0].slots).count === 16, '已装=' + A.computeStats(A.plans[0].slots).count);
A.renderAll();
const diagFull = text(document.getElementById('diagnosis'));
const fullCands = qAll('#diagnosis [data-suggest-id]').length;
check('R3-2', '满槽方案给出短板诊断', /短板|偏低|缺失/.test(diagFull), diagFull.slice(0, 70));
check('R3-3', '满槽方案提供可替换候选按钮', fullCands > 0, '候选按钮=' + fullCands);
// 验证候选标注为替换模式且含收益（用 qAll 稳健获取）
const candBtns = qAll('#diagnosis [data-suggest-id]');
const candBtn = candBtns[0] || null;
check('R3-4', '候选按钮含替换候选与评分收益', !!candBtn && /评分/.test(text(document.getElementById('diagnosis'))), candBtn ? text(candBtn) : '无按钮');
// 点击候选，验证实际更换装备（满槽替换：按槽位类型找到被替换的槽位）
if (candBtn) {
  const slotKeyFull = candBtn.dataset.suggestSlot;
  const slotType = String(slotKeyFull).split('_')[0];
  const suggestId = candBtn.dataset.suggestId;
  const typeKeys = slotKeys.filter((k) => k.split('_')[0] === slotType);
  const beforeIds = typeKeys.map((k) => A.plans[0].slots[k]);
  click(candBtn);
  const afterIds = typeKeys.map((k) => A.plans[0].slots[k]);
  const replaced = typeKeys.findIndex((k, i) => afterIds[i] === suggestId);
  check('R3-5', '点击替换候选后实际更换该槽位类型装备', replaced >= 0 && afterIds[replaced] !== beforeIds[replaced], '槽位键=' + slotKeyFull + '：' + beforeIds.join(',') + ' → ' + afterIds.join(','));
  check('R3-6', '替换后方案仍为满槽', A.computeStats(A.plans[0].slots).count === 16, '已装=' + A.computeStats(A.plans[0].slots).count);
} else {
  check('R3-5', '点击替换候选后实际更换该槽位装备', false, '无候选按钮');
  check('R3-6', '替换后方案仍为满槽', false, '无候选按钮');
}

/* =========================================================================
 * 修复 4：P2-5 套装激活变化提示
 * ========================================================================= */
console.log('\n【修复 4】P2-5 套装激活状态变化提示');
A.switchPlan(A.plans[0].id, true);
A.plans[0].specId = '';
const setCounts = {};
D.items.forEach((i) => { if (i.set) setCounts[i.set] = (setCounts[i.set] || 0) + 1; });
const aSet = Object.keys(setCounts).find((s) => {
  const items = D.items.filter((i) => i.set === s);
  return ['head', 'shoulder', 'chest', 'hands', 'legs'].every((sl) => items.some((i) => i.slot === sl));
});
check('R4-1', '存在完整套装样本', !!aSet, aSet || '无');
if (aSet) {
  const setItems = D.items.filter((i) => i.set === aSet);
  Object.keys(A.plans[0].slots).forEach((k) => { A.plans[0].slots[k] = null; });
  A.renderAll();
  // 清空 toast 后穿第 1 件（不应有激活提示）
  document.getElementById('toastWrap').textContent = '';
  A.equipItem('head_0', setItems.find((i) => i.slot === 'head').id);
  const toast1 = text(document.getElementById('toastWrap'));
  check('R4-2', '穿第 1 件无激活提示（仅装备提示）', !/激活/.test(toast1), 'toast=' + toast1.slice(-40));
  // 穿第 2 件 → 应触发 2 件套激活提示
  document.getElementById('toastWrap').textContent = '';
  A.equipItem('shoulder_0', setItems.find((i) => i.slot === 'shoulder').id);
  const toast2 = text(document.getElementById('toastWrap'));
  check('R4-3', '穿第 2 件触发 2 件套激活变化提示', /激活/.test(toast2) && /2 件套/.test(toast2), 'toast=' + toast2.slice(-60));
  // 穿第 4 件 → 4 件套激活
  document.getElementById('toastWrap').textContent = '';
  A.equipItem('chest_0', setItems.find((i) => i.slot === 'chest').id);
  A.equipItem('hands_0', setItems.find((i) => i.slot === 'hands').id);
  const toast4 = text(document.getElementById('toastWrap'));
  check('R4-4', '穿第 4 件触发 4 件套激活变化提示', /激活/.test(toast4) && /4 件套/.test(toast4), 'toast=' + toast4.slice(-60));
  // 卸下导致失效提示
  document.getElementById('toastWrap').textContent = '';
  A.unequipSlot('head_0'); // 该套装剩 3 件，4 件套失效
  const toastDeact = text(document.getElementById('toastWrap'));
  check('R4-5', '卸下导致套装激活失效提示', /失效|激活/.test(toastDeact), 'toast=' + toastDeact.slice(-60));
  if (!/失效|激活/.test(toastDeact)) {
    issue('P2', 'M6 卸下装备未提示套装激活失效',
      '修复 4 只在 equipItem（装配）路径检测套装激活状态变化并提示，但 unequipSlot（卸下）路径仅提示"已卸下该槽位装备"，未检测卸下导致的 2/4 件套失效。用户卸下部件导致套装失效时无任何提示，与规范 M6"换装时实时重算并提示激活变化"不符（卸下亦属换装）。',
      '卸下第 1 件后 toast=' + toastDeact);
  }
}

/* =========================================================================
 * 汇总
 * ========================================================================= */
check('Z1', '回归全流程无 JS 异常', errors.length === 0, errors.slice(0, 3).join(' | '));
check('Z2', '回归全流程无 console.error', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

const passed = RESULTS.filter((r) => r.pass).length;
const failed = RESULTS.filter((r) => !r.pass);
console.log('\n=== 回归结果汇总 ===');
console.log('总计 ' + RESULTS.length + ' 项，通过 ' + passed + ' 项，失败 ' + failed.length + ' 项');
if (failed.length) {
  console.log('\n--- 失败项 ---');
  failed.forEach((r) => console.log('  ✗ [' + r.id + '] ' + r.name + ' :: ' + r.evidence));
}
console.log('\n--- 问题清单 ---');
if (!ISSUES.length) console.log('  （无）');
ISSUES.forEach((i) => console.log('  [' + i.severity + '] ' + i.title + ' :: ' + i.detail));

fs.writeFileSync(path.join(ROOT, 'test-e2e-regression.result.json'),
  JSON.stringify({ summary: { total: RESULTS.length, passed: passed, failed: failed.length }, results: RESULTS, issues: ISSUES, errors, consoleErrors }, null, 2));
console.log('\n结构化结果已写入 test-e2e-regression.result.json');
