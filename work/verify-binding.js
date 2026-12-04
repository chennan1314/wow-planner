const { chromium } = require('../node_modules/playwright-core');

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('https://120.53.93.82/wow-plan/?v=20261204e', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);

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

  // 主手槽位：应能看到战团绑定团本武器
  await p.locator('[data-slot="mainHand_0"]').click();
  await p.waitForTimeout(700);
  const rows = await p.locator('#itemList .item-row').evaluateAll(rs => rs.map(r => ({
    n: r.querySelector('.ir-name')?.textContent,
    badges: Array.from(r.querySelectorAll('.item-row-meta .badge')).map(x => x.textContent.trim())
  })));
  const withBind = rows.filter(r => r.badges.some(b => b === '战团绑定' || b === '装绑'));
  console.log('主手候选:', rows.length);
  console.log('带绑定标签的:', withBind.length);
  withBind.slice(0, 6).forEach(r => console.log('  ', r.n, '|', r.badges.join(' / ')));

  // 来源筛选面板计数
  const chips = await p.locator('#sourceFilters .source-tag').evaluateAll(xs => xs.map(x => x.textContent.trim()));
  console.log('\n来源标签:', chips.join(' | '));
  console.log('JS错误:', errs);
  await p.screenshot({ path: '/tmp/binding-check.png' });
  await b.close();
})();
