const fs = require('fs');
const path = require('path');
const https = require('https');

const NEW_IDS = [237848, 239660, 239661, 239662, 239677, 244605, 244743, 244744, 244747, 244748, 244749, 244750, 244771, 244774, 265337];
const EXIST_IDS = [237846, 237847, 239651, 239652, 239653, 239656, 239664, 239678, 244745, 244746, 244772, 244773, 245769, 245770, 245771];

function get(url, redirects = 0) {
  return new Promise(resolve => {
    const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } }, res => {
      if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && redirects < 5) {
        res.resume();
        const next = res.headers.location.startsWith('http') ? res.headers.location : new URL(res.headers.location, url).href;
        return resolve(get(next, redirects + 1));
      }
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve({ status: res.statusCode, body: data, finalUrl: url }));
    });
    req.on('error', () => resolve({ status: 0, body: '', finalUrl: url }));
    req.setTimeout(25000, () => { req.destroy(); resolve({ status: 0, body: '', finalUrl: url }); });
  });
}

function textOf(html) {
  let s = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ');
  s = s.replace(/<[^>]+>/g, ' ');
  s = s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
  return s.replace(/\s+/g, ' ');
}

// Peavers 图标库：英文名 -> icon fileID
function loadPeavers() {
  const lua = fs.readFileSync(path.join(__dirname, 'intermediate', 'PeaversItemIcons.lua'), 'utf8');
  const map = new Map();
  for (const line of lua.split('\n')) {
    if (line.indexOf('\t') < 0) continue;
    const left = line.split('\t')[0];
    const p = left.split(':');
    const icon = p.length >= 3 ? p[1] : p[0];
    const name = (p.length >= 3 ? p.slice(2).join(':') : (p[1] || '')).trim();
    if (/^\d+$/.test(icon) && name) map.set(name.toLowerCase(), icon);
  }
  return map;
}

const SLOT_BY_INV = { 1: 'head', 2: 'neck', 3: 'shoulder', 5: 'chest', 6: 'waist', 7: 'legs', 8: 'feet', 9: 'wrist', 10: 'hands', 11: 'finger', 12: 'trinket', 14: 'offHand', 15: 'mainHand', 16: 'back', 17: 'mainHand', 21: 'mainHand', 22: 'offHand' };
const ARMOR_SUB = { 1: 'cloth', 2: 'leather', 3: 'mail', 4: 'plate' };
const WEAPON_SUB = { 0: '1HAxe', 1: '2HAxe', 2: 'Bow', 3: 'Gun', 4: '1HMace', 5: '2HMace', 6: 'Polearm', 7: '1HSword', 8: '2HSword', 9: 'OffhandWeapon', 10: 'Staff', 13: 'Fist', 15: 'Dagger', 18: 'Crossbow', 19: 'Wand' };

(async () => {
  const peavers = loadPeavers();
  const out = [];
  for (const id of NEW_IDS) {
    const r = await get('https://thewowdb.com/item/' + id);
    const t = textOf(r.body);
    const nameM = t.match(/([A-Z][A-Za-z'’\- ]{3,60})\s+Item Level \d+/);
    const en = nameM ? nameM[1].trim() : '';
    const ilvlM = t.match(/Item Level (\d+)/);
    const stats = {};
    const grab = (label, key) => {
      const m = t.match(new RegExp('\\+' + '(\\d[\\d,]*)\\s+' + label));
      if (m) stats[key] = Number(m[1].replace(/,/g, ''));
    };
    grab('Intellect', 'intellect'); grab('Agility', 'agility'); grab('Strength', 'strength');
    grab('Stamina', 'stamina'); grab('Critical Strike', 'crit'); grab('Haste', 'haste');
    grab('Mastery', 'mastery'); grab('Versatility', 'versatility');
    const binding = /Binds when equipped/.test(t) ? 'boe' : (/Warband/.test(t) ? 'warband' : 'bop');
    const d = await get('https://db.damijing.com/item/' + id);
    const tm = d.body.match(/<title>([\s\S]*?)<\/title>/);
    let zh = tm ? tm[1].replace(/&amp;/g, '&').trim() : '';
    zh = zh.replace(/[-－].*$/, '').trim();
    const icon = peavers.get(en.toLowerCase()) || '';
    out.push({ id, en, zh, ilvl: ilvlM ? Number(ilvlM[1]) : null, stats, binding, icon });
    console.log(id, '|', zh || '(无中文)', '|', en || '(无英文)', '| ilvl', ilvlM ? ilvlM[1] : '?', '|', JSON.stringify(stats), '| icon', icon ? 'OK' : '缺');
  }
  fs.writeFileSync(path.join(__dirname, 'intermediate', 'crafted-new.json'), JSON.stringify(out, null, 2));
  console.log('\n已保存 crafted-new.json');
})();
