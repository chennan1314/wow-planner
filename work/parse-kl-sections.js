const fs = require('fs');
const path = require('path');

const itemLua = fs.readFileSync(path.join(__dirname, '..', 'work', 'KeystoneLoot-main', 'data', 'items.lua'), 'utf8');
const lines = itemLua.split('\n');

// 按分段注释切分：-- Dungeons / -- Raids
let section = null;
const membership = new Map(); // id -> 'raid' | 'mplus'
for (const line of lines) {
  const s = line.trim();
  if (s === '-- Dungeons') { section = 'mplus'; continue; }
  if (s === '-- Raids') { section = 'raid'; continue; }
  const m = s.match(/^\[(\d{5,6})\]\s*=/);
  if (m && section) membership.set(m[1], section);
}
const cnt = {};
membership.forEach(v => cnt[v] = (cnt[v] || 0) + 1);
console.log('items.lua 分段归属:', JSON.stringify(cnt), '合计', membership.size);

global.window = {};
require('../real_data.js');
const d = window.WOW_REAL_DATA;
const lab = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'work', 'intermediate', 'labyrinth-ids.json'), 'utf8'));

// 只看当前 279 个不在掉落表里的
const tables = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'work', 'intermediate', 'kl-loot-tables.json'), 'utf8'));
const raidSet = new Set(tables.raids.map(x => x[0]));
const dungSet = new Set(tables.dungeons.map(x => x[0]));

const groups = { inRaidSec: 0, inDungSec: 0, none: 0 };
const samples = { inRaidSec: [], inDungSec: [] };
for (const it of d.items) {
  const id = String(it.id);
  if (raidSet.has(id) || dungSet.has(id)) continue;
  const sec = membership.get(id);
  if (sec === 'raid') { groups.inRaidSec++; if (samples.inRaidSec.length < 25) samples.inRaidSec.push([it.id, it.name, it.sourceType, it.sourceDetail]); }
  else if (sec === 'mplus') { groups.inDungSec++; if (samples.inDungSec.length < 15) samples.inDungSec.push([it.id, it.name, it.sourceType]); }
  else groups.none++;
}
console.log('\n掉落表之外 279 件在 items.lua 的归属:', JSON.stringify(groups));
console.log('\n--- 属 Raids 段（当前来源）---');
samples.inRaidSec.forEach(s => console.log('  ', s[0], s[1], '| 现在:', s[2], '/', s[3]));
console.log('\n--- 属 Dungeons 段 ---');
samples.inDungSec.forEach(s => console.log('  ', s[0], s[1], '| 现在:', s[2]));

fs.writeFileSync(path.join(__dirname, '..', 'work', 'intermediate', 'kl-item-sections.json'),
  JSON.stringify(Object.fromEntries(membership)));
console.log('\n已保存 work/intermediate/kl-item-sections.json');
