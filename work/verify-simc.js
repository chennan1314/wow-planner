const { chromium } = require('../node_modules/playwright-core');

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('https://120.53.93.82/wow-plan/?v=20261204f', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);

  // 建萨满·元素方案
  await p.evaluate(() => window.WOWPlanner.app.createPlanFlow());
  await p.waitForTimeout(250);
  await p.locator('#formGrid select[data-field=classId]').selectOption('7');
  await p.locator('#formOk').click();
  await p.waitForTimeout(250);
  const specSel = p.locator('#formGrid select[data-field=specId]');
  const opts = await specSel.locator('option').evaluateAll(os => os.map(o => ({ v: o.value, t: o.textContent })));
  await specSel.selectOption(opts.find(o => /元素/.test(o.t)).v);
  await p.locator('#formOk').click();
  await p.waitForTimeout(500);

  // 装两件头，再打开头部看增量
  await p.locator("#slotGrid [data-slot=\"head_0\"]").click();
  await p.waitForTimeout(600);
  await p.locator('#itemList .item-row').first().click();
  await p.waitForTimeout(400);
  await p.locator("#slotGrid [data-slot=\"head_0\"]").click();
  await p.waitForTimeout(600);
  const deltas = await p.locator('#itemList .item-row-delta').count();
  const sample = await p.locator('#itemList .item-row-delta').first().textContent().catch(() => '(无)');
  console.log('增量行数量:', deltas, '| 样例:', (sample || '').trim());
  await p.evaluate(() => {
    window.WOWPlanner.app.closeItemPicker && window.WOWPlanner.app.closeItemPicker();
    ['itemModal', 'itemPicker'].forEach(function (id) {
      var el = document.getElementById(id); if (el) el.classList.remove('open');
    });
    document.body.classList.remove('picker-open');
  });
  await p.waitForTimeout(400);

  // SimC 导出
  await p.locator('.nav-tab[data-view="plans"]').click();
  await p.waitForTimeout(400);
  await p.locator('#btnSimcExport').click();
  await p.waitForTimeout(400);
  const simcText = await p.locator('#simcText').inputValue();
  console.log('\nSimC 导出内容:\n' + simcText);
  await p.locator('#simcClose').click();

  // SimC 导入
  await p.locator('#btnSimcImport').click();
  await p.waitForTimeout(300);
  await p.locator('#simcText').fill('head=,id=268219\nfinger1=,id=272148\ntrinket1=,id=250462\nbogus=,id=999');
  await p.locator('#simcAction1').click();
  await p.waitForTimeout(600);
  const planCount = await p.locator('#planGrid .plan-card').count();
  console.log('\n导入后方案卡片数:', planCount);
  console.log('JS错误:', errs);
  await p.screenshot({ path: '/tmp/simc-delta.png' });
  await b.close();
})();
