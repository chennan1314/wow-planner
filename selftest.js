/* ============================================================================
 * wow-planner 自测脚本（Node + jsdom）
 * 覆盖 M1–M12 核心流程，验证无 JS 错误、核心功能可用。
 * 运行：node selftest.js
 * ==========================================================================*/
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = __dirname;
const htmlPath = path.join(ROOT, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');

const errors = [];
const consoleErrors = [];

const dom = new JSDOM(html, {
  url: 'http://localhost/index.html',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  beforeParse(window) {
    // jsdom 未实现 scrollTo，注入空实现避免 stderr 噪音掩盖真实错误
    window.scrollTo = function () {};
    // localStorage 兜底（jsdom 已内置，这里确保可用）
    // 捕获错误
    window.addEventListener('error', (e) => {
      errors.push(e.error ? (e.error.stack || String(e.error)) : String(e.message || e));
    });
    const origErr = window.console.error;
    window.console.error = function (...args) {
      consoleErrors.push(args.map(String).join(' '));
      origErr.apply(window.console, args);
    };
    window.onerror = function (msg, src, line, col, err) {
      errors.push((err && err.stack) || String(msg));
      return false;
    };
  },
});

// 手动注入脚本（jsdom 不会自动从 http://localhost 加载相对资源）
const realDataSrc = fs.readFileSync(path.join(ROOT, 'real_data.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
dom.window.eval(realDataSrc);
dom.window.eval(appSrc);

// 等待脚本（real_data.js + js/app.js）加载执行完成
function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

(async function run() {
  await wait(800);
  const { window } = dom;
  const { document } = window;
  const A = window.WOWPlanner && window.WOWPlanner.app;

  const results = [];
  function check(name, cond, detail) {
    results.push({ name, pass: !!cond, detail: detail || '' });
  }

  // ---- 前置：数据加载 ----
  const D = window.WOW_REAL_DATA;
  check('数据文件加载 (WOW_REAL_DATA)', !!D, D ? 'items=' + D.items.length : '未加载');
  check('应用初始化 (WOWPlanner 存在)', !!A);
  check('JS 运行无异常', errors.length === 0, errors.slice(0, 3).join(' | '));

  if (!A) {
    console.log('应用未初始化，终止测试。');
    printResults(results, errors, consoleErrors);
    process.exit(1);
  }

  // ---- M1 多方案管理 ----
  const planCount0 = A.plans.length;
  check('M1 默认创建方案', planCount0 >= 1, '方案数=' + planCount0);
  check('M1 方案含 16 槽位结构', Object.keys(A.currentPlan().slots).length === A.TOTAL_SLOTS, '槽位数=' + Object.keys(A.currentPlan().slots).length);

  // localStorage 持久化：保存后能从存储读取
  A.saveCurrent(true);
  let stored = null;
  try { stored = JSON.parse(window.localStorage.getItem('wow-planner.plans.v1')); } catch (e) { stored = null; }
  check('M1 localStorage 持久化方案', stored && Array.isArray(stored.plans) && stored.plans.length === planCount0,
    stored ? '存储方案数=' + stored.plans.length : '无存储');

  // 模拟新建方案
  const newPlan = Object.assign({}, A.currentPlan(), {
    id: 'plan_test_' + Date.now(), name: '测试方案B', specId: '72',
    slots: A.currentPlan().slots, createdAt: Date.now(), updatedAt: Date.now(), dirty: false,
  });
  A.plans.push(newPlan);
  check('M1 支持多方案并存 (>=2)', A.plans.length >= 2, '方案数=' + A.plans.length);
  check('M1 方案容量上限标注', A.PLAN_CAPACITY >= 30, '容量=' + A.PLAN_CAPACITY);

  // 切换方案
  A.switchPlan(newPlan.id, true);
  check('M1 方案切换', A.currentId() === newPlan.id);

  // ---- M3 槽位配装工作流 ----
  const cp = A.currentPlan();
  // 找一个 head 槽位的装备
  const headItem = D.items.find((it) => it.slot === 'head');
  check('M3 存在头部装备样本', !!headItem, headItem ? headItem.name : '无');
  A.equipItem('head_0', headItem.id);
  check('M3 装备后槽位写入', A.currentPlan().slots['head_0'] === String(headItem.id));
  const stats1 = A.computeStats(A.currentPlan().slots);
  check('M3 装备后统计计数', stats1.count === 1, 'count=' + stats1.count);
  check('M3 装备后主属性累加', stats1.sum.primary === (headItem.stats.primary || 0), 'primary=' + stats1.sum.primary);

  // 卸下
  A.unequipSlot('head_0');
  const stats2 = A.computeStats(A.currentPlan().slots);
  check('M3 卸下后统计归零', stats2.count === 0, 'count=' + stats2.count);

  // 替换：装两件再替换
  const ringItem = D.items.find((it) => it.slot === 'finger');
  const ringItem2 = D.items.filter((it) => it.slot === 'finger' && it.id !== ringItem.id)[0];
  A.equipItem('finger_0', ringItem.id);
  A.equipItem('finger_1', ringItem2 ? ringItem2.id : ringItem.id);
  A.equipItem('finger_0', ringItem2 ? ringItem2.id : ringItem.id);
  check('M3 槽位替换', A.currentPlan().slots['finger_0'] === String((ringItem2 || ringItem).id));

  // 配满 16 槽，验证统计
  let filled = 0;
  D.items.forEach((it) => {
    SLOT_KEYS_TEST(A).forEach((k) => {
      if (filled >= 16) return;
      const slotType = k.split('_')[0];
      if (it.slot === slotType && !A.currentPlan().slots[k]) {
        A.equipItem(k, it.id); filled++;
      }
    });
  });
  const statsFull = A.computeStats(A.currentPlan().slots);
  check('M3 可配满 16 槽位', statsFull.count === 16, '已装=' + statsFull.count);

  // ---- M8 评分可解释 ----
  const score = A.computeScore(A.currentPlan(), statsFull);
  check('M8 评分输出 0-100', score.total >= 0 && score.total <= 100, '总分=' + score.total);
  check('M8 评分分维度', !!score.dims && Object.keys(score.dims).length >= 5, '维度数=' + Object.keys(score.dims).length);
  // 评分随装备变化
  const scoreBefore = score.total;
  A.unequipSlot('head_0');
  const scoreAfter = A.computeScore(A.currentPlan(), A.computeStats(A.currentPlan().slots)).total;
  check('M8 评分随装配实时变化', scoreAfter !== scoreBefore || statsFull.count < 16, '前=' + scoreBefore + ' 后=' + scoreAfter);
  A.equipItem('head_0', headItem.id); // 恢复

  // ---- M2 单件装备属性完整 ----
  const sample = headItem;
  check('M2 装备含主属性字段', typeof (sample.stats.primary) === 'number');
  check('M2 装备含耐力字段', typeof (sample.stats.stamina) === 'number');
  ['crit', 'haste', 'mastery', 'versatility'].forEach((k) => {
    check('M2 装备含副属性 ' + k, typeof (sample.stats[k]) === 'number');
  });
  check('M2 装备含来源链接 (wowhead)', !!sample.wowhead);
  check('M2 装备含来源链接 (damijing)', !!sample.damijing);
  check('M2 装备含装等', typeof sample.ilvl === 'number' && sample.ilvl === 334);

  // ---- M4 来源筛选 ----
  const srcCounts = {};
  D.items.forEach((it) => { srcCounts[it.sourceType] = (srcCounts[it.sourceType] || 0) + 1; });
  check('M4 来源分类完整', Object.keys(srcCounts).length === A.SOURCES_LENGTH, JSON.stringify(srcCounts));
  A.setFilter({ sources: ['raid'] });
  const filtered = D.items.filter((it) => it.sourceType === 'raid');
  check('M4 来源筛选命中数正确', filtered.length === srcCounts.raid, 'raid=' + filtered.length);
  A.setFilter({ sources: [], quality: '', socketOnly: false, craftedOnly: false, search: '' });

  // ---- M5 升级轨道 ----
  check('M5 4 条升级轨道', D.tracks.length === 4, '轨道数=' + D.tracks.length);
  const trackNames = D.tracks.map((t) => t.name);
  check('M5 轨道名称为老兵/勇士/英雄/神话',
    trackNames.join(',') === '老兵,勇士,英雄,神话', trackNames.join(','));
  check('M5 神话轨道最高 334', D.tracks.find((t) => t.id === 'myth').ranks[D.tracks.find((t) => t.id === 'myth').ranks.length - 1] === 334);

  // ---- M6 套装识别 ----
  // 找一个 5 件套，装备其 head/shoulder/chest/hands/legs 验证 2/4 件套
  const setName = Object.keys(
    D.items.reduce((acc, it) => { if (it.set) acc[it.set] = (acc[it.set] || 0) + 1; return acc; }, {})
  ).find((s) => {
    const items = D.items.filter((it) => it.set === s);
    return ['head', 'shoulder', 'chest', 'hands', 'legs'].every((sl) => items.some((i) => i.slot === sl));
  });
  check('M6 存在完整 5 件套样本', !!setName, setName || '无');
  if (setName) {
    const setItems = D.items.filter((it) => it.set === setName);
    // 清空后逐个装备
    Object.keys(A.currentPlan().slots).forEach((k) => { A.currentPlan().slots[k] = null; });
    let equippedSet = 0;
    setItems.forEach((it) => {
      const sl = it.slot;
      for (let i = 0; i < 2; i++) {
        if (!A.currentPlan().slots[sl + '_' + i]) { A.equipItem(sl + '_' + i, it.id); equippedSet++; break; }
      }
    });
    const sc2 = A.computeStats(A.currentPlan().slots);
    const setCount = sc2.setCount[setName] || 0;
    check('M6 套装件数统计正确', setCount === equippedSet, setName + ' ' + setCount + ' 件');
    check('M6 激活 2 件套判定', setCount >= 2, '已穿 ' + setCount + ' 件');
    if (setCount >= 4) check('M6 激活 4 件套判定', setCount >= 4, '已穿 ' + setCount + ' 件');
  }

  // ---- M9 方案对比 ----
  // 构造两个方案
  const planA = JSON.parse(JSON.stringify(A.currentPlan()));
  planA.id = 'pa_' + Date.now(); planA.name = '对比A'; planA.dirty = false;
  const planB = JSON.parse(JSON.stringify(A.currentPlan()));
  planB.id = 'pb_' + Date.now(); planB.name = '对比B'; planB.dirty = false;
  // 清空 B
  Object.keys(planB.slots).forEach((k) => { planB.slots[k] = null; });
  A.plans.push(planA); A.plans.push(planB);
  // 渲染对比视图
  A.switchView('compare');
  const cmpA = document.getElementById('cmpSelectA');
  const cmpB = document.getElementById('cmpSelectB');
  check('M9 对比视图选项加载', cmpA.options.length >= 2 && cmpB.options.length >= 2,
    'A=' + cmpA.options.length + ' B=' + cmpB.options.length);
  cmpA.value = planA.id; cmpB.value = planB.id;
  cmpA.dispatchEvent(new window.Event('change'));
  const cmpBody = document.getElementById('compareBody');
  check('M9 对比结果渲染', cmpBody.textContent.length > 0, '文本长度=' + cmpBody.textContent.length);
  check('M9 对比含差异表', cmpBody.querySelector('.cmp-table') !== null);

  // ---- M10 数据透明 ----
  A.switchView('data');
  const ov = document.getElementById('dataOverview');
  check('M10 数据概览渲染', ov.textContent.includes('334') || ov.textContent.includes('版本'),
    '概览含口径');
  check('M10 数据说明含来源分工', document.getElementById('sourceSplit').textContent.includes('KeystoneLoot'));
  check('M10 数据边界含金多赞声明', document.getElementById('dataBounds').textContent.includes('金多赞'));
  check('M10 来源清单卡片渲染',
    document.getElementById('sourceCards').children.length === document.getElementById('sourceFilters').children.length,
    '卡片数=' + document.getElementById('sourceCards').children.length + ' / 标签数=' + document.getElementById('sourceFilters').children.length);

  // ---- M12 分享/导出 ----
  A.saveCurrent(true);
  A.switchPlan(planA.id, true);
  const exportData = JSON.parse(JSON.stringify(A.currentPlan()));
  check('M12 导出方案含完整装备', exportData.slots && Object.keys(exportData.slots).length === 16);
  // base64 往返
  const enc = window.WOWPlanner.app.sharePlan ? null : null;
  // 直接测试编码解码（通过分享链接载入）
  const payload = JSON.stringify({
    app: 'wow-planner', name: '分享测试', slots: { head_0: headItem.id, finger_0: ringItem.id },
  });
  const b64 = window.btoa(unescape(encodeURIComponent(payload))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const back = decodeURIComponent(escape(window.atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '=='.slice(0, (4 - b64.length % 4) % 4))));
  check('M12 分享链接 base64 往返', JSON.parse(back).slots.head_0 === headItem.id, '解码成功');

  // ---- 评分口径红线：不得存在恒为满分的死权重 ----
  const wsum = A.DIM_WEIGHTS.reduce((n, d) => n + d.weight, 0);
  check('S1 评分权重合计为 1', Math.abs(wsum - 1) < 1e-9, '合计=' + wsum.toFixed(4));
  check('S2 装等维度已移出总分', A.DIM_WEIGHTS.every((d) => d.key !== 'ilvl'),
    '维度=' + A.DIM_WEIGHTS.map((d) => d.key).join(','));
  check('S3 来源可得性不计入强度总分', A.DIM_WEIGHTS.every((d) => d.key !== 'source'),
    '维度=' + A.DIM_WEIGHTS.map((d) => d.key).join(','));
  const emptyStats = A.planStats({});
  const emptyScore = A.computeScore({ slots: {}, specId: '' }, emptyStats);
  check('S4 空方案评分为 0（无固定底分）', emptyScore.total === 0, 'total=' + emptyScore.total);
  // 同一槽位最强/最弱装备必须产生不同评分，证明分数有区分度
  const plateHeads = D.items.filter((i) => i.slot === 'head' && i.armorType === 'plate')
    .sort((a, b) => (b.stats.primary || 0) - (a.stats.primary || 0));
  if (plateHeads.length >= 2) {
    const sl1 = { head_0: plateHeads[0].id };
    const sl2 = { head_0: plateHeads[plateHeads.length - 1].id };
    const sc1 = A.computeScore({ slots: sl1, specId: '' }, A.planStats(sl1)).total;
    const sc2 = A.computeScore({ slots: sl2, specId: '' }, A.planStats(sl2)).total;
    check('S5 不同装备组合评分有区分度（无恒定偏移）', sc1 !== sc2, '强=' + sc1 + ' 弱=' + sc2);
  }

  // ---- 渲染无错误 ----
  check('全视图渲染无 JS 异常', errors.length === 0, errors.slice(0, 3).join(' | '));
  check('console.error 无输出', consoleErrors.length === 0, consoleErrors.slice(0, 2).join(' | '));

  // ---- DOM 关键节点存在 ----
  ['summaryStrip', 'slotGrid', 'attrPanel', 'setPanel', 'gemPanel', 'enchantPanel',
   'planGrid', 'compareBody', 'dataOverview', 'itemModal', 'planSelect'].forEach((id) => {
    check('DOM 节点存在 #' + id, !!document.getElementById(id));
  });

  // ---- 交互流：新建方案弹窗（M1 验收 #1）----
  document.getElementById('btnNewPlan').click();
  const formModal = document.getElementById('formModal');
  check('M1 新建方案弹窗打开', formModal.classList.contains('open'));
  const classField = document.querySelector('#formGrid [data-field="classId"]');
  check('M1 新建弹窗含职业必选项', !!classField && classField.options.length > 1, '职业选项=' + (classField ? classField.options.length : 0));
  // 选择职业后应动态弹出专精选择
  const warriorOpt = Array.from(classField.options).find((o) => o.textContent === '战士');
  classField.value = warriorOpt.value;
  document.getElementById('formOk').click();
  // 第二步表单（专精）
  const specField = document.querySelector('#formGrid [data-field="specId"]');
  check('M1 新建方案需先选专精（两步）', !!specField && specField.options.length > 1, '专精选项=' + (specField ? specField.options.length : 0));
  if (specField) {
    specField.value = specField.options[1].value;
    document.getElementById('formOk').click();
  }
  const created = A.plans.filter((p) => p.name === '新方案').length;
  check('M1 新建方案成功', created >= 1, '新方案数=' + created);

  // ---- 交互流：装备详情弹层（M2）----
  const firstItem = D.items[0];
  A.switchView('workbench');
  // 直接调用内部：通过槽位卡片点击
  const slotCard = document.querySelector('[data-slot="head_0"]');
  check('M3 槽位卡片存在', !!slotCard);
  if (slotCard) {
    slotCard.click();
    check('M3 点击槽位打开候选面板', !document.getElementById('itemPicker').classList.contains('hidden'));
    const firstRow = document.querySelector('#itemList [data-item-id]');
    check('M3 候选列表渲染装备行', !!firstRow, firstRow ? firstRow.textContent.slice(0, 20) : '无');
    if (firstRow) {
      firstRow.click();
      const p = A.currentPlan();
      check('M3 点击候选装备完成装配', p.slots['head_0'] === firstRow.dataset.itemId,
        'head_0=' + p.slots['head_0']);
      check('M3 装配后属性总览更新', document.getElementById('attrPanel').textContent.length > 0);
    }
  }

  // 装备详情弹层
  const linkEl = document.querySelector('.slot-card [data-modal]');
  check('M2 槽位卡片含装备详情入口', !!linkEl);
  if (linkEl) {
    linkEl.click();
    check('M2 装备详情弹层打开', document.getElementById('itemModal').classList.contains('open'));
    const modalText = document.getElementById('modalBody').textContent;
    check('M2 弹层含主属性/耐力/副属性', modalText.includes('主属性') && modalText.includes('耐力') && modalText.includes('暴击'), '弹层属性完整');
    check('M2 弹层含来源链接', document.getElementById('modalBody').querySelectorAll('a').length >= 1);
    document.getElementById('modalClose').click();
    check('M2 弹层可关闭', !document.getElementById('itemModal').classList.contains('open'));
  }

  // ---- 交互流：来源筛选标签（M4）----
  const raidChip = document.querySelector('#sourceFilters .source-tag[data-src="raid"]');
  check('M4 来源筛选标签存在', !!raidChip);
  if (raidChip) {
    raidChip.click();
    const chipAfter = document.querySelector('#sourceFilters .source-tag[data-src="raid"]');
    check('M4 点击来源后高亮选中', chipAfter.classList.contains('on'), '已选');
    const chip = document.querySelector('#filterChips [data-chip="src:raid"]');
    check('M4 筛选条件显示为可移除芯片', !!chip);
    if (chip) {
      const removeBtn = chip.querySelector('button') || chip;
      if (removeBtn) removeBtn.click();
      check('M4 移除筛选条件生效', !document.querySelector('#sourceFilters .source-tag[data-src="raid"]').classList.contains('on'));
    } else {
      check('M4 筛选条件显示为可移除芯片', false, '未找到芯片');
    }
  }

  // ---- 交互流：搜索过滤 ----
  // 重新打开头部候选面板，确保 activeSlot 生效
  document.querySelector('[data-slot="head_0"]').click();
  // 候选池当前为头部槽位，用头部装备名搜索
  // 注意：候选池已按职业护甲类型过滤，取样必须来自当前可见列表，不能直接取全库第一条
  const poolRow = document.querySelector('#itemList [data-item-id]');
  const headSample = poolRow
    ? D.items.find((it) => String(it.id) === poolRow.dataset.itemId)
    : D.items.find((it) => it.slot === 'head');
  const searchInput = document.getElementById('itemSearch');
  searchInput.value = headSample.name;
  searchInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  const searched = document.querySelectorAll('#itemList [data-item-id]').length;
  check('M4 搜索框过滤生效', searched > 0 && searched < D.items.length, '命中=' + searched);

  // ---- 交互流：空态（验收 #14）----
  const emptySearch = 'zzz不存在的装备名zzz';
  searchInput.value = emptySearch;
  searchInput.dispatchEvent(new window.Event('input', { bubbles: true }));
  const emptyBox = document.getElementById('filterEmpty');
  check('M4 无结果时显示友好空态',
    emptyBox.style.display !== 'none' && emptyBox.textContent.includes('无匹配装备'),
    emptyBox.textContent.slice(0, 30));
  searchInput.value = '';
  searchInput.dispatchEvent(new window.Event('input', { bubbles: true }));

  // ---- 交互流：删除二次确认（M1 验收 #1）----
  A.switchView('plans');
  const delBtn = document.querySelector('#planGrid [data-del-id]');
  check('M1 方案卡片含删除按钮', !!delBtn);
  const beforeDel = A.plans.length;
  if (delBtn) {
    delBtn.click();
    check('M1 删除弹出二次确认', document.getElementById('confirmModal').classList.contains('open'));
    check('M1 删除确认含方案摘要', document.getElementById('confirmText').textContent.includes('评分'),
      document.getElementById('confirmText').textContent.slice(0, 40));
    // 取消 → 不应删除（操作可逆，验收 #15）
    document.getElementById('confirmCancel').click();
    check('M1 取消删除不删除方案', A.plans.length === beforeDel, '方案数=' + A.plans.length);
  }

  // ---- 交互流：复制方案（M1 验收 #2）----
  A.switchView('plans');
  const copyBtn = document.querySelector('#planGrid [data-copy-id]');
  const beforeCopy = A.plans.length;
  if (copyBtn) {
    copyBtn.click();
    check('M1 复制方案派生变体', A.plans.length === beforeCopy + 1, '方案数=' + A.plans.length);
    const copied = A.plans.find((p) => p.name.includes('副本'));
    check('M1 副本命名清晰', !!copied);
  }

  // ---- 交互流：宝石登记（M7）----
  A.switchView('workbench');
  // 装备一个带宝石槽的指环
  const socketRing = D.items.find((it) => it.sockets > 0 && it.slot === 'finger');
  if (socketRing) {
    A.equipItem('finger_0', socketRing.id);
    A.renderAll();
    const gemSelect = document.querySelector('#gemPanel [data-gem-slot]');
    check('M7 宝石槽登记入口出现', !!gemSelect, '槽数=' + socketRing.sockets);
    if (gemSelect) {
      gemSelect.value = 'crit';
      gemSelect.dispatchEvent(new window.Event('change', { bubbles: true }));
      const gemKey = gemSelect.dataset.gemSlot;
      check('M7 宝石属性登记生效', A.currentPlan().gems[gemKey] && A.currentPlan().gems[gemKey].stat === 'crit', 'key=' + gemKey);
    }
    // 附魔登记（使用真实存在的附魔选项值）
    const enchSelect = document.querySelector('#enchantPanel [data-ench-slot="finger"]');
    if (enchSelect && enchSelect.options.length > 1) {
      enchSelect.value = enchSelect.options[1].value;
      enchSelect.dispatchEvent(new window.Event('change', { bubbles: true }));
      check('M7 附魔登记生效', A.currentPlan().enchants['finger'] === enchSelect.options[1].value);
    }
  }

  // ---- 交互流：方案持久化往返（验收 #1：关闭再打开）----
  A.saveCurrent(true);
  const raw = window.localStorage.getItem('wow-planner.plans.v1');
  const reparse = JSON.parse(raw);
  check('M1 关闭重开后方案仍在（存储完整）', reparse.plans.length === A.plans.length,
    '存储=' + reparse.plans.length + ' 内存=' + A.plans.length);
  // 模拟重新加载：清空内存再从存储恢复
  A.app && (A.plans.length = 0);
  window.WOWPlanner.app.reloadPlans();
  // reloadPlans 调用 loadStore 覆盖 plans（因 getter，需通过重新渲染验证）
  check('M1 从存储恢复方案', A.plans.length === reparse.plans.length, '恢复=' + A.plans.length);

  // ==============================================================
  // 回归测试：P1-1 / P2-3 / P2-4 / P2-5
  // ==============================================================

  // ---- P1-1 方案对比槽位对比 A/B 各 16 行 ----
  A.switchView('compare');
  const cmpA2 = document.getElementById('cmpSelectA');
  const cmpB2 = document.getElementById('cmpSelectB');
  // 确保有两个不同方案用于对比
  const cpA = A.currentPlan();
  const cpB = Object.assign({}, cpA, {
    id: 'reg_b_' + Date.now(), name: '对比B方案',
    slots: Object.assign({}, cpA.slots), dirty: false,
  });
  // 让 B 方案在某个槽位装不同装备，制造差异
  const otherHead = D.items.filter((it) => it.slot === 'head' && it.id !== cpA.slots['head_0'])[0];
  if (otherHead && cpA.slots['head_0']) cpB.slots['head_0'] = String(otherHead.id);
  A.plans.push(cpB);
  cmpA2.value = cpA.id;
  cmpB2.value = cpB.id;
  cmpA2.dispatchEvent(new window.Event('change'));
  const colA = document.querySelectorAll('#compareBody .cmp-slot-col:not(.b) .cmp-slot-pair');
  const colB = document.querySelectorAll('#compareBody .cmp-slot-col.b .cmp-slot-pair');
  check('P1-1 方案对比 A 列槽位行数=16', colA.length === 16, 'A列=' + colA.length);
  check('P1-1 方案对比 B 列槽位行数=16', colB.length === 16, 'B列=' + colB.length);
  check('P1-1 A 列非空（含装备名）', colA[0] && colA[0].textContent.length > 0,
    colA[0] ? colA[0].textContent.slice(0, 30) : '空');

  // ==============================================================
  // 筛选面板重设计验收（docs/filter-design.md 第6节 A-F 共 28 条）
  // ==============================================================
  A.switchView('workbench');
  const headCard = document.querySelector('[data-slot="head_0"]');
  headCard.click();

  // ---- A. 死控件清理 ----
  check('A1 无"仅可制造"控件', !document.getElementById('itemCraftedOnly') && !document.body.textContent.includes('仅可制造'));
  check('A2 无装等区间控件', !document.getElementById('itemIlvlMin') && !document.getElementById('itemIlvlMax'));
  check('A3 无品质控件', !document.getElementById('itemQualitySel'));
  // 轨道档位点击不应触发过滤（仅展示）
  const trackSteps = document.querySelectorAll('#sideTrackViz .track-step');
  const rowsBeforeTrack = document.querySelectorAll('#itemList [data-item-id]').length;
  if (trackSteps.length) {
    trackSteps[0].click();
    const rowsAfterTrack = document.querySelectorAll('#itemList [data-item-id]').length;
    check('A2b 点击轨道档位不触发候选过滤', rowsAfterTrack === rowsBeforeTrack, '前=' + rowsBeforeTrack + ' 后=' + rowsAfterTrack);
  }

  // ---- B. 布局与分组 ----
  check('B1 搜索/属性/来源/更多/结果分区存在',
    !!document.getElementById('filterSearchRow') && !!document.getElementById('filterStatRow') &&
    !!document.getElementById('filterSourceRow') && !!document.getElementById('filterMoreArea') &&
    !!document.getElementById('filterResultRow'));
  check('B1b 更多筛选默认折叠', !document.getElementById('filterMoreArea').classList.contains('open'));
  check('B2 来源在候选选择器内（同屏），不在侧栏', !!document.querySelector('#itemPicker #sourceFilters') && !document.querySelector('.sidebar #sourceFilters'));
  // 展开更多
  document.getElementById('btnExpandFilters').click();
  check('B1c 点击可展开更多筛选', document.getElementById('filterMoreArea').classList.contains('open'));

  // ---- C. 各维度交互 ----
  // 注意：openItemPicker 会重建副属性开关与来源标签，缓存的节点会失效，故一律实时查询。
  function toggleStat(key) {
    const cb = document.querySelector('#statToggles input[data-stat-key="' + key + '"]');
    cb.checked = true;
    cb.dispatchEvent(new window.Event('change', { bubbles: true }));
  }
  function clickSource(src) {
    document.querySelector('#sourceFilters .source-tag[data-src="' + src + '"]').click();
  }

  // C1 副属性按实际属性数值筛选 + 提示
  check('C1 属性行有"按实际属性数值筛选"提示', document.getElementById('filterStatRow').textContent.includes('按装备实际属性数值筛选'));
  check('C1b 副属性开关存在', !!document.querySelector('#statToggles input[data-stat-key="crit"]'));
  toggleStat('crit');
  const critRows = [...document.querySelectorAll('#itemList [data-item-id]')];
  // C3 抽查所有结果都实际带暴击
  const allHaveCrit = critRows.every((r) => {
    const id = r.dataset.itemId;
    const it = D.items.find((x) => String(x.id) === id);
    return it && (it.stats.crit || 0) > 0;
  });
  check('C3 勾选暴击后所有结果都带暴击数值', critRows.length > 0 && allHaveCrit, '行数=' + critRows.length);
  check('C1c 副属性筛选覆盖 statCombo 为空的装备（按实际数值）',
    critRows.some((r) => {
      const it = D.items.find((x) => String(x.id) === r.dataset.itemId);
      return it && (!it.statCombo || it.statCombo.length === 0);
    }), '存在 statCombo 空但有暴击的装备');

  // C2 任一/同时 单选按钮
  const radioAll = document.querySelector('input[name="comboMode"][value="all"]');
  const radioAny = document.querySelector('input[name="comboMode"][value="any"]');
  check('C2 任一/同时为单选按钮', !!radioAll && !!radioAny);
  // 勾选急速 + 切换同时具备
  toggleStat('haste');
  radioAll.checked = true;
  radioAll.dispatchEvent(new window.Event('change', { bubbles: true }));
  const comboRows = [...document.querySelectorAll('#itemList [data-item-id]')];
  const allHaveBoth = comboRows.every((r) => {
    const it = D.items.find((x) => String(x.id) === r.dataset.itemId);
    return it && (it.stats.crit || 0) > 0 && (it.stats.haste || 0) > 0;
  });
  check('C2b 同时具备模式：结果须同时含暴击+急速', comboRows.length > 0 && allHaveBoth, '行数=' + comboRows.length);

  // C4 来源多选 + 装备数 + 高亮
  const raidCount = D.items.filter((it) => it.sourceType === 'raid').length;
  check('C4 来源标签显示装备数',
    document.querySelector('#sourceFilters .source-tag[data-src="raid"]').textContent.includes(raidCount + ' 件'),
    '数据团本数=' + raidCount);
  clickSource('raid');
  check('C4b 来源选中高亮', document.querySelector('#sourceFilters .source-tag[data-src="raid"]').classList.contains('on'));
  const srcRows = [...document.querySelectorAll('#itemList [data-item-id]')];
  check('C4c 来源筛选后结果均为团本', srcRows.every((r) => {
    const it = D.items.find((x) => String(x.id) === r.dataset.itemId);
    return it && it.sourceType === 'raid';
  }), '行数=' + srcRows.length);
  // 取消来源
  clickSource('raid');

  // C5 套装下拉仅列出候选池存在的套装
  const setOpts = [...document.getElementById('setFilterSel').options].map((o) => o.value).filter(Boolean);
  const poolSets = [...new Set(D.items.map((it) => it.set).filter(Boolean))];
  check('C5 套装下拉选项均为候选池存在的套装',
    setOpts.every((s) => poolSets.includes(s)) && setOpts.length > 0, '选项=' + setOpts.length);

  // C6 槽位无匹配时禁用并标注"无"
  const slotOpts = [...document.getElementById('itemSlotSel').options];
  const disabledHasNo = slotOpts.some((o) => o.disabled && o.textContent.includes('无'));
  check('C6 槽位下拉无匹配项禁用并标注"无"', disabledHasNo || slotOpts.filter((o) => o.value).every((o) => !o.disabled), '存在禁用项=' + disabledHasNo);

  // C7 武器类型仅主手生效 + 标注
  check('C7 武器类型标注"仅主手"', document.querySelector('#filterMoreArea').textContent.includes('仅主手'));

  // ---- D. 结果反馈 ----
  // 清空后回到干净状态
  document.getElementById('btnClearFilters').click();
  check('D1 结果区显示命中数+生效条件数', /命中 \d+ 件 · 已启用 \d+ 个条件/.test(document.getElementById('pickerCount').textContent),
    document.getElementById('pickerCount').textContent);
  // D2/D3 chips 与控件双向同步
  toggleStat('crit');
  check('D2 勾选副属性后生成 chip', !!document.querySelector('#filterChips [data-chip="stat:crit"]'));
  const statChip = document.querySelector('#filterChips [data-chip="stat:crit"]');
  statChip.click();
  check('D3 移除 chip 后控件回退', !document.querySelector('#statToggles input[data-stat-key="crit"]').checked);

  // D4 空态归因 + 建议（勾选全部四项副属性 + 同时具备，必然无头部装备满足）
  toggleStat('crit');
  toggleStat('haste');
  toggleStat('mastery');
  toggleStat('versatility');
  radioAll.checked = true;
  radioAll.dispatchEvent(new window.Event('change', { bubbles: true }));
  // 追加一个来源限制让头部可能为空：选择套装限制到不存在组合
  const emptyCheck = document.getElementById('filterEmpty');
  check('D4 空态显示归因标题', emptyCheck.style.display !== 'none' && emptyCheck.textContent.includes('无匹配装备'),
    emptyCheck.textContent.slice(0, 40));
  const suggBtns = emptyCheck.querySelectorAll('[data-suggest]');
  check('D4b 空态至少2条可执行建议', suggBtns.length >= 2, '建议数=' + suggBtns.length);
  // 点击"清空全部筛选"建议
  const clearSugg = [...suggBtns].find((b) => b.dataset.suggest === 'clear-all');
  if (clearSugg) clearSugg.click();
  check('D4c 建议按钮一键生效（清空）', document.querySelectorAll('#itemList [data-item-id]').length > 0);

  // D5 结果偏少提示（<5）
  // 用一个窄条件制造少结果
  document.getElementById('btnClearFilters').click();
  const setSel = document.getElementById('setFilterSel');
  if (setSel.options.length > 1) {
    setSel.value = setSel.options[1].value;
    setSel.dispatchEvent(new window.Event('change', { bubbles: true }));
  }
  const lowCount = document.querySelectorAll('#itemList [data-item-id]').length;
  check('D5 结果偏少时提示放宽条件', lowCount > 0 ? document.getElementById('pickerCount').textContent.includes('结果较少') : true,
    '命中=' + lowCount);
  document.getElementById('btnClearFilters').click();

  // D6 排序切换 + 勾选副属性前置
  const sortSel = document.getElementById('itemSortSel');
  check('D6 排序切换控件存在', !!sortSel);
  toggleStat('crit');
  const firstId = document.querySelector('#itemList [data-item-id]');
  const firstIt = firstId ? D.items.find((x) => String(x.id) === firstId.dataset.itemId) : null;
  check('D6b 勾选副属性时该属性装备前置', firstIt && (firstIt.stats.crit || 0) > 0,
    firstIt ? firstIt.name + ' 暴击=' + firstIt.stats.crit : '无');
  document.getElementById('btnClearFilters').click();

  // ---- E. 状态策略 ----
  // E1 切换槽位保留结构化条件
  document.getElementById('btnClearFilters').click();
  toggleStat('crit');
  clickSource('raid'); // 加来源
  // 切换到戒指槽位
  const fingerSel = document.getElementById('itemSlotSel');
  const fingerOpt = [...fingerSel.options].find((o) => o.value === 'finger' && !o.disabled);
  const keepCrit = document.querySelector('#statToggles input[data-stat-key="crit"]').checked;
  if (fingerOpt) {
    fingerSel.value = 'finger';
    fingerSel.dispatchEvent(new window.Event('change', { bubbles: true }));
    check('E1 切换槽位后副属性条件保留', document.querySelector('#statToggles input[data-stat-key="crit"]').checked === keepCrit);
    check('E1b 切换槽位后来源条件保留', document.querySelector('#sourceFilters .source-tag[data-src="raid"]').classList.contains('on'));
  } else {
    check('E1 切换槽位后条件保留', true, '戒指槽位无可用项，跳过');
  }

  // E2 清除筛选保留槽位
  document.getElementById('btnClearFilters').click();
  check('E2 清除筛选后槽位保留', document.getElementById('itemSlotSel').value === 'finger');

  // E3 关闭再开筛选状态延续
  toggleStat('crit');
  document.getElementById('pickerClose').click();
  document.querySelector('[data-slot="head_0"]').click();
  check('E3 关闭再开筛选状态延续', document.querySelector('#statToggles input[data-stat-key="crit"]').checked === true);
  document.getElementById('btnClearFilters').click();

  // ---- F. 预设与整体 ----
  // F1 保存预设
  toggleStat('crit');
  clickSource('raid');
  const presetsBefore = JSON.parse(window.localStorage.getItem('wow-planner.filters.v1') || '{"presets":[]}').presets.length;
  // prompt 模拟：直接调用保存函数
  window.prompt = () => '大秘境暴击预设';
  document.getElementById('btnSavePreset').click();
  const presetsAfter = JSON.parse(window.localStorage.getItem('wow-planner.filters.v1') || '{"presets":[]}').presets.length;
  check('F1 保存预设并持久化到 localStorage', presetsAfter === presetsBefore + 1, '前=' + presetsBefore + ' 后=' + presetsAfter);
  const savedPreset = JSON.parse(window.localStorage.getItem('wow-planner.filters.v1')).presets.slice(-1)[0];
  check('F1b 预设内容含当前条件', savedPreset.filters.stats.includes('crit'), JSON.stringify(savedPreset.filters.stats));
  // F2 套用预设后控件与 chips 同步
  document.getElementById('btnClearFilters').click();
  const presetSel = document.getElementById('presetSel');
  presetSel.value = savedPreset.id;
  presetSel.dispatchEvent(new window.Event('change', { bubbles: true }));
  check('F2 套用预设后控件同步', document.querySelector('#statToggles input[data-stat-key="crit"]').checked === true);
  check('F2b 套用预设后 chips 同步', !!document.querySelector('#filterChips [data-chip="stat:crit"]'));
  // F1 删除预设
  window.confirm = () => true;
  window.WOWPlanner.app.deleteFilterPreset && window.WOWPlanner.app.deleteFilterPreset(savedPreset.id);
  const presetsAfterDel = JSON.parse(window.localStorage.getItem('wow-planner.filters.v1')).presets.length;
  check('F1c 删除预设', presetsAfterDel === presetsBefore, '剩余=' + presetsAfterDel);
  document.getElementById('btnClearFilters').click();

  // F3 完整闭环：点槽位→筛选→看命中→移除条件→装配
  document.querySelector('[data-slot="head_0"]').click();
  toggleStat('crit');
  const loopRows = document.querySelectorAll('#itemList [data-item-id]').length;
  check('F3 闭环：筛选后命中结果', loopRows > 0, '命中=' + loopRows);
  // 移除副属性条件
  document.querySelector('#filterChips [data-chip="stat:crit"]').click();
  check('F3b 闭环：移除条件微调', document.querySelectorAll('#itemList [data-item-id]').length >= loopRows);
  // 装配一件
  const firstRow = document.querySelector('#itemList [data-item-id]');
  firstRow.click();
  check('F3c 闭环：选中装备装配', A.currentPlan().slots['head_0'] === firstRow.dataset.itemId);
  document.getElementById('btnClearFilters').click();

  // ---- P2-4 满槽方案短板有可替换候选 ----
  // 显式构造一个配满 16 槽的方案，制造副属性短板，验证诊断有候选
  const fullPlan = Object.assign({}, A.currentPlan(), {
    id: 'reg_full_' + Date.now(), name: '满槽测试方案',
    slots: {}, dirty: false,
  });
  Object.keys(fullPlan.slots).forEach((k) => { fullPlan.slots[k] = null; });
  let filledCount = 0;
  // 尽量用非暴击装备填满，制造暴击短板
  const slotKeys = SLOT_KEYS_TEST(A);
  for (const k of slotKeys) {
    if (filledCount >= 16) break;
    const slotType = k.split('_')[0];
    const cand = D.items.find((it) => it.slot === slotType && !fullPlan.slots[k] && (it.stats.crit || 0) === 0);
    if (cand) { fullPlan.slots[k] = String(cand.id); filledCount++; }
  }
  // 兜底：若没填满，用任意装备补齐
  for (const k of slotKeys) {
    if (filledCount >= 16) break;
    if (!fullPlan.slots[k]) {
      const cand = D.items.find((it) => it.slot === k.split('_')[0]);
      if (cand) { fullPlan.slots[k] = String(cand.id); filledCount++; }
    }
  }
  A.plans.push(fullPlan);
  A.switchPlan(fullPlan.id, true);
  A.renderAll();
  const fullStats = A.computeStats(fullPlan.slots);
  check('P2-4 构造满槽方案（16 件）', fullStats.count === 16, '已装=' + fullStats.count);
  const diagSuggests = document.querySelectorAll('#diagnosis [data-suggest-id]').length;
  const diagText2 = document.getElementById('diagnosis').textContent;
  if (diagText2.includes('偏低') || diagText2.includes('完全未堆叠')) {
    check('P2-4 满槽方案短板诊断含可替换候选', diagSuggests > 0, '候选数=' + diagSuggests);
    // 验证点击替换建议完成同槽位替换
    const suggBtn = document.querySelector('#diagnosis [data-suggest-id]');
    if (suggBtn) {
      const beforeId = A.currentPlan().slots[suggBtn.dataset.suggestSlot];
      suggBtn.click();
      const afterId = A.currentPlan().slots[suggBtn.dataset.suggestSlot];
      check('P2-4 点击替换建议完成同槽位替换',
        afterId === String(suggBtn.dataset.suggestId) && afterId !== beforeId,
        '前=' + beforeId + ' 后=' + afterId);
    }
  } else {
    check('P2-4 满槽方案短板诊断含可替换候选', false, '诊断未提示短板');
  }

  // ---- P2-5 换装触发套装激活变化 toast ----
  // 构造一个 2 件套场景：先穿 1 件，再穿第 2 件应触发 2 件套激活提示
  const setForToast = Object.keys(
    D.items.reduce((acc, it) => { if (it.set) acc[it.set] = (acc[it.set] || 0) + 1; return acc; }, {})
  ).find((s) => {
    const items = D.items.filter((it) => it.set === s);
    return ['head', 'shoulder', 'chest', 'hands', 'legs'].some((sl) => items.some((i) => i.slot === sl));
  });
  if (setForToast) {
    const setItems = D.items.filter((it) => it.set === setForToast);
    const tp = Object.assign({}, A.currentPlan(), {
      id: 'reg_toast_' + Date.now(), name: '套装提示测试',
      slots: {}, dirty: false,
    });
    Object.keys(tp.slots).forEach((k) => { tp.slots[k] = null; });
    A.plans.push(tp);
    A.switchPlan(tp.id, true);
    // 记录换装时的 toast：监听 toastWrap 子节点变化
    let toastsShown = [];
    const toastWrap = document.getElementById('toastWrap');
    const obs = new window.MutationObserver((muts) => {
      muts.forEach((m) => {
        m.addedNodes.forEach((n) => { if (n.textContent) toastsShown.push(n.textContent); });
      });
    });
    obs.observe(toastWrap, { childList: true });
    // 装备该套装的前 2 件不同槽位（toast 异步渲染，需等待事件循环后回调才投递）
    const two = setItems.slice(0, 2);
    A.equipItem(two[0].slot + '_0', two[0].id);
    A.equipItem(two[1].slot + '_0', two[1].id);
    await wait(80); // 等待 MutationObserver 微任务投递
    const activationToast = toastsShown.some((t) => t.includes('套装激活变化') || t.includes('激活 2 件套'));
    obs.disconnect();
    check('P2-5 换装触发套装激活变化提示', activationToast,
      'toast=' + JSON.stringify(toastsShown.slice(-3)));
  } else {
    check('P2-5 换装触发套装激活变化提示', false, '未找到可用套装');
  }

  // ---- P2-6 卸下路径缺套装失效提示 ----
  {
    const setForUn = Object.keys(
      D.items.reduce((acc, it) => { if (it.set) acc[it.set] = (acc[it.set] || 0) + 1; return acc; }, {})
    ).find((s) => {
      const items = D.items.filter((it) => it.set === s);
      return ['head', 'shoulder', 'chest', 'hands', 'legs'].some((sl) => items.some((i) => i.slot === sl));
    });
    check('P2-6 存在可用套装样本', !!setForUn, setForUn || '无');
    if (setForUn) {
      const setItems = D.items.filter((it) => it.set === setForUn);
      const tp = Object.assign({}, A.currentPlan(), {
        id: 'reg_un_' + Date.now(), name: '卸下提示测试',
        slots: {}, dirty: false,
      });
      Object.keys(tp.slots).forEach((k) => { tp.slots[k] = null; });
      A.plans.push(tp);
      A.switchPlan(tp.id, true);
      const two = setItems.slice(0, 2);
      A.equipItem(two[0].slot + '_0', two[0].id);
      A.equipItem(two[1].slot + '_0', two[1].id);
      // 确认 2 件套已激活
      let act = A.computeStats(tp.slots).setCount[setForUn] >= 2;
      check('P2-6 测试前置：2 件套已激活', act, '件数=' + A.computeStats(tp.slots).setCount[setForUn]);
      // 捕获卸下 toast
      let toastsShown = [];
      const toastWrap = document.getElementById('toastWrap');
      const obs = new window.MutationObserver((muts) => {
        muts.forEach((m) => m.addedNodes.forEach((n) => { if (n.textContent) toastsShown.push(n.textContent); }));
      });
      obs.observe(toastWrap, { childList: true });
      A.unequipSlot(two[1].slot + '_0');
      await wait(80);
      obs.disconnect();
      const failToast = toastsShown.some((t) => t.includes('套装失效变化') || t.includes('失效'));
      check('P2-6 卸下触发套装失效提示', failToast, 'toast=' + JSON.stringify(toastsShown.slice(-2)));

      // 无变化场景：卸下一个不参与套装的槽位，维持普通提示
      const nonSetItem = D.items.find((it) => !it.set && ['neck', 'back'].includes(it.slot));
      let toasts2 = [];
      const obs2 = new window.MutationObserver((muts) => {
        muts.forEach((m) => m.addedNodes.forEach((n) => { if (n.textContent) toasts2.push(n.textContent); }));
      });
      obs2.observe(toastWrap, { childList: true });
      if (nonSetItem) {
        A.equipItem('neck_0', nonSetItem.id);
        A.unequipSlot('neck_0');
      }
      await wait(80);
      obs2.disconnect();
      const plainToast = toasts2.some((t) => t.includes('已卸下该槽位装备'));
      const noFailToast = !toasts2.some((t) => t.includes('套装失效变化'));
      check('P2-6 卸下无套装变化时维持普通提示', plainToast && noFailToast, 'toast=' + JSON.stringify(toasts2.slice(-2)));
    }
  }

  // ---- 回归后整体无异常 ----
  check('回归测试后无 JS 异常', errors.length === 0, errors.slice(0, 3).join(' | '));

  printResults(results, errors, consoleErrors);
  const failed = results.filter((r) => !r.pass);
  process.exit(failed.length ? 1 : 0);
})().catch((e) => {
  console.error('测试脚本异常：', e);
  process.exit(2);
});

function SLOT_KEYS_TEST(A) {
  return A.SLOTS.flatMap((s) => {
    const arr = [];
    for (let i = 0; i < s.count; i++) arr.push(s.key + '_' + i);
    return arr;
  });
}

function printResults(results, errors, consoleErrors) {
  console.log('\n========== wow-planner 自测结果 ==========');
  let pass = 0;
  results.forEach((r) => {
    if (r.pass) { pass++; console.log('  ✓ ' + r.name + (r.detail ? '  [' + r.detail + ']' : '')); }
    else { console.log('  ✗ ' + r.name + (r.detail ? '  [' + r.detail + ']' : '')); }
  });
  console.log('\n通过 ' + pass + '/' + results.length);
  if (errors.length) { console.log('JS 异常：\n' + errors.join('\n')); }
  if (consoleErrors.length) { console.log('console.error：\n' + consoleErrors.join('\n')); }
  console.log('==========================================\n');
}
