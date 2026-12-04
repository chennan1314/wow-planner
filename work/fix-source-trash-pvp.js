const fs = require('fs');
const path = require('path');
global.window = {};
require('../real_data.js');
const d = window.WOW_REAL_DATA;

let raidTrash = 0, pvp = 0;
for (const it of d.items) {
  if (it.sourceType !== 'world') continue;
  // 团本杂兵掉落：2714xx–2716xx 成套（背部/腕部/腰部/脚部），经 wiki 与 MythiStone 证实为毒液深渊杂兵掉落
  if (it.id >= 271400 && it.id < 271700) {
    it.sourceType = 'raid';
    it.sourceDetail = '团本杂兵掉落';
    raidTrash++;
    continue;
  }
  // PvP：烈毒候选者（Aspirant）/ 烈毒角斗士（Gladiator）
  if (/烈毒候选者|烈毒角斗士/.test(it.name)) {
    it.sourceType = 'pvp';
    it.sourceDetail = /角斗士/.test(it.name) ? 'PvP · 角斗士' : 'PvP · 候选者';
    pvp++;
  }
}

fs.writeFileSync(path.join(__dirname, '..', 'real_data.js'),
  'window.WOW_REAL_DATA = ' + JSON.stringify(d, null, 2) + ';\n');

const c = {};
d.items.forEach(x => c[x.sourceType] = (c[x.sourceType] || 0) + 1);
console.log('团本杂兵改判:', raidTrash, ' PvP 改判:', pvp);
console.log('来源分布:', JSON.stringify(c));
console.log('\nPvP 明细:');
d.items.filter(x => x.sourceType === 'pvp').forEach(x => console.log('  ', x.id, x.slot, x.name, '|', x.sourceDetail, '| 绑定', x.binding));
