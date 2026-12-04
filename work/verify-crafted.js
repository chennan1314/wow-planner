const { chromium } = require('../node_modules/playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('https://120.53.93.82/wow-plan/?v=20261205b', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  await p.evaluate(() => window.WOWPlanner.app.createPlanFlow());
  await p.waitForTimeout(250);
  await p.locator('#formGrid select[data-field=classId]').selectOption('1');
  await p.locator('#formOk').click(); await p.waitForTimeout(250);
  const sp = p.locator('#formGrid select[data-field=specId]');
  const os = await sp.locator('option').evaluateAll(o => o.map(x => ({ v: x.value, t: x.textContent })));
  await sp.selectOption(os[1].v);
  await p.locator('#formOk').click(); await p.waitForTimeout(500);
  await p.locator('#slotGrid [data-slot="head_0"]').click();
  await p.waitForTimeout(600);
  const chips = await p.locator('#sourceFilters .source-tag').evaluateAll(xs => xs.map(x => x.textContent.trim()));
  console.log('来源标签:', chips.join(' | '));
  await p.locator('#sourceFilters .source-tag[data-src="crafted"]').click();
  await p.waitForTimeout(500);
  const rows = await p.locator('#itemList .item-row').evaluateAll(rs => rs.map(r => ({
    n: r.querySelector('.ir-name')?.textContent,
    b: Array.from(r.querySelectorAll('.item-row-meta .badge')).map(x => x.textContent.trim()).join('/')
  })));
  console.log('\n制造业命中:', rows.length);
  rows.slice(0, 6).forEach(r => console.log('  ', r.n, '|', r.b));
  console.log('JS错误:', errs);
  await b.close();
})();
