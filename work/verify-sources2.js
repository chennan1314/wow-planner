const { chromium } = require('../node_modules/playwright-core');

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  await p.goto('https://120.53.93.82/wow-plan/?v=20261205a', { waitUntil: 'networkidle' });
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

  await p.locator('#slotGrid [data-slot="head_0"]').click();
  await p.waitForTimeout(600);
  const chips = await p.locator('#sourceFilters .source-tag').evaluateAll(xs => xs.map(x => x.textContent.trim()));
  console.log('来源标签:', chips.join(' | '));

  // 点击团本，看杂兵掉落条目
  await p.locator('#sourceFilters .source-tag[data-src="raid"]').click();
  await p.waitForTimeout(500);
  const raidRows = await p.locator('#itemList .item-row').evaluateAll(rs => rs.map(r => ({
    n: r.querySelector('.ir-name')?.textContent,
    b: Array.from(r.querySelectorAll('.item-row-meta .badge')).map(x => x.textContent.trim()).join('/')
  })));
  const trash = raidRows.filter(r => r.b.indexOf('杂兵') >= 0);
  console.log('\n团本命中:', raidRows.length, '其中杂兵掉落:', trash.length);
  trash.slice(0, 5).forEach(r => console.log('  ', r.n, '|', r.b));

  // PvP 分类
  await p.locator('#sourceFilters .source-tag[data-src="raid"]').click();
  await p.locator('#sourceFilters .source-tag[data-src="pvp"]').click();
  await p.waitForTimeout(500);
  const pvpRows = await p.locator('#itemList .item-row').evaluateAll(rs => rs.map(r => r.querySelector('.ir-name')?.textContent));
  console.log('\nPvP 命中:', pvpRows.length, pvpRows.slice(0, 5).join(', '));
  console.log('JS错误:', errs);
  await b.close();
})();
