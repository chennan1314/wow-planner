const fs = require('fs');
const path = require('path');
global.window = {};
require('../real_data.js');
const d = window.WOW_REAL_DATA;
const md = require('./intermediate/md-full3.json');
const sections = require('./intermediate/kl-item-sections.json');
const labIds = require('./intermediate/labyrinth-ids.json');

// 金多赞 ID 集合
const labSet = new Set(Object.values(labIds).map(String));
const labZh = new Set(Object.keys(labIds));

let boe = 0, warband = 0, reRaid = 0, reLab = 0;
const raidFixed = [];

for (const it of d.items) {
  const g = md[String(it.id)];
  const binding = (g && g.binding) || '';
  // 绑定类型：boe=装绑，warband=战团绑定，bop=拾绑
  let bind = 'bop';
  if (/Binds when equipped/i.test(binding)) bind = 'boe';
  else if (/Warband/i.test(binding)) bind = 'warband';
  else if (!binding) bind = 'unknown';
  it.binding = bind;
  if (bind === 'boe') boe++;
  if (bind === 'warband') warband++;

  const sec = sections[String(it.id)];
  // 金多赞优先（本地已核实的兑换列表）
  if (labSet.has(String(it.id)) || labZh.has(it.name)) {
    if (it.sourceType !== 'labyrinth') reLab++;
    continue;
  }
  // KeystoneLoot 分段：团本段 / 地城段
  if (sec === 'raid' && it.sourceType !== 'raid' && it.sourceType !== 'catalyst') {
    it.sourceType = 'raid';
    const place = (g && g.srcText) ? g.srcText.replace(/\s*·\s*Midnight$/, '') : '';
    it.sourceDetail = place ? (it.drop ? it.drop + ' · ' + place : place) : (it.sourceDetail || '团本');
    reRaid++;
    raidFixed.push([it.id, it.name, place]);
  } else if (sec === 'mplus' && it.sourceType !== 'mplus' && it.sourceType !== 'catalyst') {
    it.sourceType = 'mplus';
  }
}

fs.writeFileSync(path.join(__dirname, '..', 'real_data.js'), 'window.WOW_REAL_DATA = ' + JSON.stringify(d, null, 2) + ';\n');

const c = {};
d.items.forEach(x => c[x.sourceType] = (c[x.sourceType] || 0) + 1);
console.log('绑定分布: boe', boe, 'warband', warband, '其余拾绑');
console.log('纠正为团本:', reRaid, ' 纠正为金多赞:', reLab);
console.log('来源分布:', JSON.stringify(c));
console.log('\n纠正明细:');
raidFixed.forEach(r => console.log('  ', r[0], r[1], '|', r[2]));
console.log('\n装绑装备一览:');
d.items.filter(x => x.binding === 'boe').forEach(x => console.log('  ', x.id, String(x.slot).padEnd(9), x.name.padEnd(18), x.sourceType, '/', x.sourceDetail));
