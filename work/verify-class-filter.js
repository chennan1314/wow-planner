const fs = require('fs');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync('index.html', 'utf8');
const dom = new JSDOM(html, { url: 'http://localhost/index.html', runScripts: 'outside-only', pretendToBeVisual: true });
const w = dom.window;
w.scrollTo = () => {};
w.eval(fs.readFileSync('real_data.js', 'utf8'));
w.eval(fs.readFileSync('js/app.js', 'utf8'));

const A = w.WOWPlanner.app;
const D = w.WOW_REAL_DATA;

// 专精 → 期望护甲/武器
const CASES = [
  { spec: '262', cls: '萨满', armor: 'mail' },
  { spec: '71',  cls: '战士', armor: 'plate' },
  { spec: '256', cls: '猎人', armor: 'mail' },
  { spec: '62',  cls: '法师', armor: 'cloth' },
  { spec: '253', cls: '德鲁伊', armor: 'leather' },
  { spec: '250', cls: '死亡骑士', armor: 'plate' },
  { spec: '577', cls: '恶魔猎手', armor: 'leather' },
  { spec: '1467', cls: '唤魔师', armor: 'mail' },
  { spec: '259', cls: '盗贼', armor: 'leather' },
  { spec: '268', cls: '牧师', armor: 'cloth' },
  { spec: '265', cls: '术士', armor: 'cloth' },
  { spec: '102', cls: '武僧', armor: 'leather' },
  { spec: '65',  cls: '圣骑士', armor: 'plate' }
];

const ARMOR_SLOTS = ['head', 'shoulder', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet'];
let fail = 0;

for (const c of CASES) {
  const pool = A.poolForSpec ? A.poolForSpec(c.spec) : null;
  if (!pool) { console.log('poolForSpec 未导出，跳过'); break; }
  const armorTypes = {};
  const wrong = [];
  const weaponTypes = {};
  for (const it of pool) {
    if (ARMOR_SLOTS.indexOf(it.slot) >= 0) {
      armorTypes[it.armorType] = (armorTypes[it.armorType] || 0) + 1;
      if (it.armorType !== c.armor) wrong.push(it.name + '(' + it.armorType + ')');
    }
    if (it.slot === 'mainHand' || it.slot === 'offHand') weaponTypes[it.weaponClass] = (weaponTypes[it.weaponClass] || 0) + 1;
  }
  const ok = wrong.length === 0;
  if (!ok) fail++;
  console.log((ok ? '✓' : '✗'), c.cls.padEnd(5), '池', String(pool.length).padStart(4),
    '护甲:', JSON.stringify(armorTypes),
    '武器:', Object.keys(weaponTypes).join(','));
  if (!ok) console.log('   违规:', wrong.slice(0, 5).join(' / '));
}
console.log('\n失败职业数:', fail);
