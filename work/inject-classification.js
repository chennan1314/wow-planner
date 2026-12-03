const fs = require('fs');
global.window = {};
require('../real_data.js');
const d = window.WOW_REAL_DATA;
const CT = require('./intermediate/item-class-subclass.json');

const ARMOR_SUB = { 1: 'cloth', 2: 'leather', 3: 'mail', 4: 'plate' };
const WEAPON_SUB = {
  0: '1HAxe', 1: '2HAxe', 2: 'Bow', 3: 'Gun', 4: '1HMace', 5: '2HMace',
  6: 'Polearm', 7: '1HSword', 8: '2HSword', 9: 'OffhandWeapon', 10: 'Staff',
  13: 'Fist', 15: 'Dagger', 16: 'Thrown', 18: 'Crossbow', 19: 'Wand', 21: 'Warglaive'
};
const AS = ['head', 'shoulder', 'chest', 'wrist', 'hands', 'waist', 'legs', 'feet'];

for (const it of d.items) {
  const c = CT[String(it.id)];
  it.armorType = null;
  it.weaponClass = null;
  if (!c) continue;
  const cls = c[0], sub = c[1];
  if (AS.indexOf(it.slot) >= 0) {
    if (cls === 4 && ARMOR_SUB[sub]) it.armorType = ARMOR_SUB[sub];
  } else if (it.slot === 'offHand') {
    if (cls === 4 && sub === 6) it.weaponClass = 'Shield';
    else if (cls === 4 && sub === 0) it.weaponClass = 'OffhandFrill';
    else if (cls === 2) it.weaponClass = WEAPON_SUB[sub] || ('W' + sub);
  } else if (it.slot === 'mainHand') {
    if (cls === 2) it.weaponClass = WEAPON_SUB[sub] || ('W' + sub);
  }
}

fs.writeFileSync('../real_data.js', 'window.WOW_REAL_DATA = ' + JSON.stringify(d, null, 2) + ';\n');

const at = {}, wc = {};
d.items.forEach(x => { if (x.armorType) at[x.armorType] = (at[x.armorType] || 0) + 1; });
d.items.forEach(x => { if (x.weaponClass) wc[x.weaponClass] = (wc[x.weaponClass] || 0) + 1; });
console.log('护甲:', JSON.stringify(at), '合计', Object.values(at).reduce((a, b) => a + b, 0));
console.log('武器/副手:', JSON.stringify(wc), '合计', Object.values(wc).reduce((a, b) => a + b, 0));
console.log('护甲槽位缺类型:', d.items.filter(x => AS.indexOf(x.slot) >= 0 && !x.armorType).length);
console.log('主副手缺武器类:', d.items.filter(x => ['mainHand', 'offHand'].indexOf(x.slot) >= 0 && !x.weaponClass).length);
console.log('\n副手明细:');
d.items.filter(x => x.slot === 'offHand').forEach(x => console.log('  ', x.id, x.name, '->', x.weaponClass));
