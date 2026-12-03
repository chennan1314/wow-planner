const { chromium } = require('../node_modules/playwright-core');

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, ignoreHTTPSErrors: true });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => m.type() === 'error' && errs.push(m.text()));

  await p.goto('https://120.53.93.82/wow-plan/?v=20261204a', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);

  // 新建萨满·元素 方案
  await p.evaluate(() => window.WOWPlanner.app.createPlanFlow());
  await p.waitForTimeout(300);
  await p.locator('#formGrid select[data-field=classId]').selectOption('7');
  await p.locator('#formOk').click();
  await p.waitForTimeout(300);
  const specSel = p.locator('#formGrid select[data-field=specId]');
  const opts = await specSel.locator('option').evaluateAll(os => os.map(o => ({ v: o.value, t: o.textContent })));
  const elemental = opts.find(o => /元素/.test(o.t));
  await specSel.selectOption(elemental.v);
  await p.locator('#formOk').click();
  await p.waitForTimeout(600);

  // 头部槽位
  await p.locator('[data-slot="head_0"]').click();
  await p.waitForTimeout(700);

  const scope = await p.locator('#pickerCount .class-scope').textContent().catch(() => '(无)');
  const names = await p.locator('#itemList .item-row .ir-name').evaluateAll(xs => xs.map(x => x.textContent));
  const nonMail = names.filter(n => /长袍|法衣|胸甲|板|锁甲裙/.test(n));

  console.log('专精选项:', elemental.t);
  console.log('职业范围提示:', scope);
  console.log('头部候选中含明显非锁甲名:', nonMail.length ? nonMail.join(', ') : '无');
  console.log('头部候选数:', names.length);
  console.log('JS错误:', errs);

  await p.screenshot({ path: '/tmp/shaman-head.png' });
  await b.close();
})();
