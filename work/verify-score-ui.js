const { chromium } = require('../node_modules/playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto('https://120.53.93.82/wow-plan/?v=20261205d', { waitUntil: 'networkidle' });
  await p.waitForTimeout(500);

  // 评分维度表
  const rows = await p.locator('#scoreDims tr').evaluateAll(rs => rs.map(r => Array.from(r.children).map(c => c.textContent.trim()).join(' | ')));
  console.log('评分表行:'); rows.forEach(r => console.log('  ', r));
  const total = await p.locator('#planScore').textContent().catch(() => '(无)');
  console.log('空方案总分:', total);

  // 装两件装备后再看分数是否变化
  await p.evaluate(() => window.WOWPlanner.app.createPlanFlow());
  await p.waitForTimeout(250);
  await p.locator('#formGrid select[data-field=classId]').selectOption('1');
  await p.locator('#formOk').click(); await p.waitForTimeout(250);
  const sp = p.locator('#formGrid select[data-field=specId]');
  const os = await sp.locator('option').evaluateAll(o => o.map(x => ({ v: x.value, t: x.textContent })));
  await sp.selectOption(os[1].v);
  await p.locator('#formOk').click(); await p.waitForTimeout(500);
  console.log('建方案后总分:', await p.locator('#planScore').textContent());

  const cards = await p.locator('#planGrid .fav-btn').count();
  await p.locator('.nav-tab[data-view="plans"]').click(); await p.waitForTimeout(400);
  const favBtns = await p.locator('#planGrid .fav-btn').count();
  console.log('收藏按钮数:', favBtns);
  if (favBtns) { await p.locator('#planGrid .fav-btn').first().click(); await p.waitForTimeout(400); }
  const favOn = await p.locator('#planGrid .fav-btn.on').count();
  console.log('点击后已收藏数:', favOn, '| JS错误:', errs);
  await p.screenshot({ path: '/docs/score-fix.png' }).catch(() => {});
  await b.close();
})();
