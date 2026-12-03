/* ============================================================================
 * wow-planner P2-6 修复独立回归（聚焦卸下路径）
 * 验证 unequipSlot() + setActivationChanges()：
 *   1. 2件套已激活时卸下其中1件 → "「XX」2件套失效"
 *   2. 卸下不参与套装的装备 → 仅"已卸下该槽位装备"，无失效提示
 *   3. 4件套卸下导致失效 → "「XX」4件套失效"
 * 运行：node test-p2-6-regression.js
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
function clearToast() { document.getElementById('toastWrap').textContent = ''; }
function lastToast() { return text(document.getElementById('toastWrap')); }

const slotKeys = A.SLOTS.flatMap((s) => Array.from({ length: s.count }, (_, i) => s.key + '_' + i));

console.log('=== P2-6 卸下路径套装失效提示 · 独立回归 ===\n');

// 找一个覆盖 head/shoulder/chest/hands/legs 的完整 5 件套
const setCounts = {};
D.items.forEach((i) => { if (i.set) setCounts[i.set] = (setCounts[i.set] || 0) + 1; });
const aSet = Object.keys(setCounts).find((s) => {
  const items = D.items.filter((i) => i.set === s);
  return ['head', 'shoulder', 'chest', 'hands', 'legs'].every((sl) => items.some((i) => i.slot === sl));
});
check('P2-6-0', '存在完整套装样本', !!aSet, aSet || '无');

const setItems = aSet ? D.items.filter((i) => i.set === aSet) : [];

/* ---------- 场景 1：2 件套已激活，卸下其中 1 件 → 2 件套失效 ---------- */
console.log('【场景 1】2 件套激活 → 卸下其中 1 件');
A.switchPlan(A.plans[0].id, true);
A.plans[0].specId = '';
Object.keys(A.plans[0].slots).forEach((k) => { A.plans[0].slots[k] = null; });
A.renderAll();
if (aSet) {
  A.equipItem('head_0', setItems.find((i) => i.slot === 'head').id);
  A.equipItem('shoulder_0', setItems.find((i) => i.slot === 'shoulder').id);
  A.renderAll();
  // 确认 2 件套已激活
  const activeBefore = A.computeStats(A.plans[0].slots).setCount[aSet] >= 2;
  check('S1-pre', '前置：2 件套已激活', activeBefore, '已穿 ' + (A.computeStats(A.plans[0].slots).setCount[aSet] || 0) + ' 件');
  clearToast();
  A.unequipSlot('head_0'); // 卸下 1 件 → 剩 1 件，2 件套失效
  const toast1 = lastToast();
  check('S1-1', '卸下触发套装失效 toast', /失效/.test(toast1), 'toast=' + toast1.slice(-60));
  check('S1-2', 'toast 明确报告该套装 2 件套失效', new RegExp('「' + aSet + '」').test(toast1) && /2 件套失效/.test(toast1), 'toast=' + toast1.slice(-60));
  check('S1-3', 'toast 保留"已卸下"主提示', /已卸下/.test(toast1), 'toast=' + toast1.slice(-60));
}

/* ---------- 场景 2：卸下不参与套装的装备 → 无失效提示 ---------- */
console.log('\n【场景 2】卸下不参与套装的装备');
Object.keys(A.plans[0].slots).forEach((k) => { A.plans[0].slots[k] = null; });
A.renderAll();
const nonSetItem = D.items.find((i) => !i.set && i.slot === 'head');
if (nonSetItem) {
  A.equipItem('head_0', nonSetItem.id);
  A.renderAll();
  clearToast();
  A.unequipSlot('head_0');
  const toast2 = lastToast();
  check('S2-1', '仅显示"已卸下"，无失效提示', /已卸下/.test(toast2) && !/失效/.test(toast2), 'toast=' + toast2.slice(-40));
} else {
  check('S2-1', '仅显示"已卸下"，无失效提示', false, '数据中无非套装头部装备');
}

/* ---------- 场景 3：4 件套卸下导致失效 ---------- */
console.log('\n【场景 3】4 件套 → 卸下其中 1 件');
Object.keys(A.plans[0].slots).forEach((k) => { A.plans[0].slots[k] = null; });
A.renderAll();
if (aSet) {
  A.equipItem('head_0', setItems.find((i) => i.slot === 'head').id);
  A.equipItem('shoulder_0', setItems.find((i) => i.slot === 'shoulder').id);
  A.equipItem('chest_0', setItems.find((i) => i.slot === 'chest').id);
  A.equipItem('hands_0', setItems.find((i) => i.slot === 'hands').id);
  A.renderAll();
  const cnt4 = A.computeStats(A.plans[0].slots).setCount[aSet] || 0;
  check('S3-pre', '前置：4 件套已激活', cnt4 >= 4, '已穿 ' + cnt4 + ' 件');
  clearToast();
  A.unequipSlot('head_0'); // 4 → 3，4 件套失效
  const toast3 = lastToast();
  check('S3-1', '卸下触发 4 件套失效 toast', /失效/.test(toast3) && /4 件套失效/.test(toast3), 'toast=' + toast3.slice(-60));
  check('S3-2', 'toast 明确报告该套装名称', new RegExp('「' + aSet + '」').test(toast3), 'toast=' + toast3.slice(-60));
  // 进一步：再卸下 1 件（3 → 2），4 件套仍失效、2 件套仍激活，应不再报 4 件套失效
  clearToast();
  A.unequipSlot('shoulder_0');
  const toast3b = lastToast();
  check('S3-3', '3→2 件（4 件套仍失效但 2 件套仍激活）不重复报 4 件套失效', !/4 件套失效/.test(toast3b), 'toast=' + toast3b.slice(-40));
}

/* ---------- 汇总 ---------- */
check('Z1', 'P2-6 回归无 JS 异常', errors.length === 0, errors.slice(0, 3).join(' | '));
check('Z2', 'P2-6 回归无 console.error', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));

const passed = RESULTS.filter((r) => r.pass).length;
const failed = RESULTS.filter((r) => !r.pass);
console.log('\n=== P2-6 回归结果 ===');
console.log('总计 ' + RESULTS.length + ' 项，通过 ' + passed + ' 项，失败 ' + failed.length + ' 项');
if (failed.length) {
  console.log('\n--- 失败项 ---');
  failed.forEach((r) => console.log('  ✗ [' + r.id + '] ' + r.name + ' :: ' + r.evidence));
}
console.log('\n--- 问题清单 ---');
if (!ISSUES.length) console.log('  （无）');
ISSUES.forEach((i) => console.log('  [' + i.severity + '] ' + i.title + ' :: ' + i.detail));

fs.writeFileSync(path.join(ROOT, 'test-p2-6-regression.result.json'),
  JSON.stringify({ summary: { total: RESULTS.length, passed: passed, failed: failed.length }, results: RESULTS, issues: ISSUES, errors, consoleErrors }, null, 2));
console.log('\n结构化结果已写入 test-p2-6-regression.result.json');
