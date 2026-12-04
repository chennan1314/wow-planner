const { chromium } = require('../node_modules/playwright-core');

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  await p.goto('https://120.53.93.82/wow-plan/?v=20261204b', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);

  await p.evaluate(() => window.WOWPlanner.app.createPlanFlow());
  await p.waitForTimeout(300);
  await p.locator('#formGrid select[data-field=classId]').selectOption('7');
  await p.locator('#formOk').click();
  await p.waitForTimeout(250);
  const specSel = p.locator('#formGrid select[data-field=specId]');
  const opts = await specSel.locator('option').evaluateAll(os => os.map(o => ({ v: o.value, t: o.textContent })));
  await specSel.selectOption(opts.find(o => /元素/.test(o.t)).v);
  await p.locator('#formOk').click();
  await p.waitForTimeout(500);

  // 打开胸部槽位（金多赞有胸甲，便于观察）
  await p.locator('[data-slot="chest_0"]').click();
  await p.waitForTimeout(600);

  async function state(label) {
    const on = await p.locator('#sourceFilters .source-tag.on').evaluateAll(xs => xs.map(x => x.textContent.trim()));
    const rows = await p.locator('#itemList .item-row').evaluateAll(rs => rs.map(r => ({
      n: r.querySelector('.ir-name')?.textContent,
      src: Array.from(r.querySelectorAll('.item-row-meta .badge')).map(x => x.textContent.trim())[0]
    })));
    const srcCount = {};
    rows.forEach(r => srcCount[r.src] = (srcCount[r.src] || 0) + 1);
    console.log(`\n[${label}] 选中来源:`, on.length ? on.join(' + ') : '(无=全部)');
    console.log('  列表件数:', rows.length, '按徽章:', JSON.stringify(srcCount));
    return rows;
  }

  await state('初始');

  // 只点「世界掉落」
  await p.locator('#sourceFilters .source-tag[data-src="world"]').click();
  await p.waitForTimeout(500);
  await state('仅世界掉落');

  // 再点「金多赞」= 多选
  await p.locator('#sourceFilters .source-tag[data-src="labyrinth"]').click();
  await p.waitForTimeout(500);
  await state('世界掉落+金多赞');

  await p.screenshot({ path: '/tmp/source-filter.png' });
  await b.close();
})();
