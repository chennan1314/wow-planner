const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'work', 'KeystoneLoot-main', 'data');

function read(f) { return fs.readFileSync(path.join(DIR, f), 'utf8'); }

// 解析 raids.lua：{} 块内含 bossList -> bossId + lootTable
function parseRaids(src) {
  const out = new Map(); // itemId -> { instanceId, bossId }
  // 按 instanceId 切块
  const blocks = src.split(/\{\s*--\[\[name = /).slice(1);
  for (const b of blocks) {
    const inst = (b.match(/instanceId = (\d+)/) || [])[1];
    // 逐个 boss
    const bossParts = b.split(/bossId = /).slice(1);
    for (const bp of bossParts) {
      const bossId = (bp.match(/^(\d+)/) || [])[1];
      // lootTable { [14] = { ids }, ... }
      const lootStart = bp.indexOf('lootTable');
      if (lootStart < 0) continue;
      const tail = bp.slice(lootStart, lootStart + 4000);
      const ids = tail.match(/\d{5,6}/g) || [];
      for (const id of ids) {
        if (!out.has(id)) out.set(id, { instanceId: inst, bossId });
      }
    }
  }
  return out;
}

// 解析 dungeons.lua：每行一个地城，含 challengeModeId / instanceId / lootTable = { ids }
function parseDungeons(src) {
  const out = new Map();
  const lines = src.split('\n');
  for (const line of lines) {
    if (line.indexOf('challengeModeId') < 0) continue;
    const cm = (line.match(/challengeModeId = (\d+)/) || [])[1];
    const inst = (line.match(/instanceId = (\d+)/) || [])[1];
    const lt = line.indexOf('lootTable');
    if (lt < 0) continue;
    const ids = (line.slice(lt).match(/\d{5,6}/g) || []);
    for (const id of ids) {
      if (!out.has(id)) out.set(id, { challengeModeId: cm, instanceId: inst });
    }
  }
  return out;
}

const raids = parseRaids(read('raids.lua'));
const dungeons = parseDungeons(read('dungeons.lua'));
console.log('raids 掉落条目:', raids.size, ' dungeons 掉落条目:', dungeons.size);

global.window = {};
require('../real_data.js');
const d = window.WOW_REAL_DATA;

const cat = {};
let raidHit = 0, dungHit = 0, neither = 0;
const mislabeled = [];
for (const it of d.items) {
  const id = String(it.id);
  const isRaid = raids.has(id);
  const isDung = dungeons.has(id);
  if (isRaid) raidHit++; else if (isDung) dungHit++; else neither++;
  const truth = isRaid ? 'raid' : (isDung ? 'mplus' : null);
  if (truth && it.sourceType !== truth && it.sourceType !== 'catalyst' && it.sourceType !== 'labyrinth') {
    mislabeled.push({ id: it.id, name: it.name, now: it.sourceType, truth });
  }
  const k = (truth || 'none');
  cat[k] = (cat[k] || 0) + 1;
}
console.log('当前 588 件在 KeystoneLoot 掉落表中的分布:', JSON.stringify(cat));
console.log('需要纠正来源的件数:', mislabeled.length);
mislabeled.slice(0, 25).forEach(m => console.log('  ', m.id, m.name, m.now, '->', m.truth));

fs.writeFileSync(path.join(__dirname, '..', 'work', 'intermediate', 'kl-loot-tables.json'),
  JSON.stringify({ raids: [...raids], dungeons: [...dungeons] }));
console.log('\n已保存 work/intermediate/kl-loot-tables.json');
