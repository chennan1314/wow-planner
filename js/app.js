/* ============================================================================
 * 魔兽世界 12.1.5 第二赛季 · 配装工作台
 * 应用逻辑 —— 对齐 docs/product-spec.md（M1–M12）
 *
 * 数据红线：全部装备数据来自 real_data.js，禁止编造。
 *  装等口径：统一采用 KeystoneLoot 神话轨道最高装等 334。
 *  属性/来源/中文名分别来自 MythicDrake / KeystoneLoot / damijing。
 * ==========================================================================*/
(function () {
'use strict';

var D = window.WOW_REAL_DATA;

/* ==========================================================================
 * 0. 常量与元数据
 * ========================================================================*/

// —— 16 个装备槽位（14 类，戒指/饰品各 2）——
var SLOTS = [
  { key: 'head',     name: '头部',   count: 1 },
  { key: 'neck',     name: '颈部',   count: 1 },
  { key: 'back',     name: '背部',   count: 1 },
  { key: 'shoulder', name: '肩部',   count: 1 },
  { key: 'chest',    name: '胸甲',   count: 1 },
  { key: 'wrist',    name: '腕部',   count: 1 },
  { key: 'hands',    name: '手部',   count: 1 },
  { key: 'waist',    name: '腰部',   count: 1 },
  { key: 'legs',     name: '腿部',   count: 1 },
  { key: 'feet',     name: '脚部',   count: 1 },
  { key: 'finger',   name: '戒指',   count: 2 },
  { key: 'trinket',  name: '饰品',   count: 2 },
  { key: 'mainHand', name: '主手',   count: 1 },
  { key: 'offHand',  name: '副手',   count: 1 },
];
var TOTAL_SLOTS = SLOTS.reduce(function (n, s) { return n + s.count; }, 0); // 16

// —— 14 个附魔槽位（与装备槽位口径一致，去掉重复）——
var ENCHANT_SLOTS = [
  { k: 'head', n: '头部' }, { k: 'shoulder', n: '肩部' }, { k: 'chest', n: '胸甲' },
  { k: 'finger', n: '戒指' }, { k: 'feet', n: '脚部' }, { k: 'mainHand', n: '主手' },
  { k: 'offHand', n: '副手' }, { k: 'legs', n: '腿部' }, { k: 'back', n: '背部' },
  { k: 'wrist', n: '腕部' }, { k: 'hands', n: '手部' }, { k: 'waist', n: '腰部' },
  { k: 'neck', n: '颈部' }, { k: 'trinket', n: '饰品' },
];

// —— 7 类装备来源（与 real_data counts.bySource 保持单一真源，勿硬编码数量）——
var SOURCES = [
  { id: 'raid',      name: '团本',       cls: 'src-raid' },
  { id: 'mplus',     name: '大秘境',     cls: 'src-mplus' },
  { id: 'catalyst',  name: '兑换（化生台）', cls: 'src-catalyst' },
  { id: 'labyrinth', name: '金多赞迷宫', cls: 'src-labyrinth' },
  { id: 'crafted',   name: '制造业',     cls: 'src-crafted' },
  { id: 'pvp',       name: 'PvP',       cls: 'src-pvp' },
  { id: 'other',     name: '其他',       cls: 'src-other' },
];
var SOURCE_LABEL = { raid: '团本', mplus: '大秘境', catalyst: '化生台', labyrinth: '金多赞', crafted: '制造业', pvp: 'PvP', other: '其他' };
var SOURCE_SHORT = { raid: '团本', mplus: '大秘境', catalyst: '化生台', labyrinth: '金多赞', crafted: '制造业', pvp: 'PvP', other: '其他' };

// —— 属性语义（名称与颜色全站统一）——
var STAT_META = {
  primary:     { label: '主属性', cls: 'primary' },
  stamina:     { label: '耐力',   cls: 'stam' },
  crit:        { label: '暴击',   cls: 'crit',   color: 'var(--c-crit)' },
  haste:       { label: '急速',   cls: 'haste',  color: 'var(--c-haste)' },
  mastery:     { label: '精通',   cls: 'mastery', color: 'var(--c-mastery)' },
  versatility: { label: '全能',   cls: 'versatility', color: 'var(--c-versatility)' },
};
var SUB_STATS = ['crit', 'haste', 'mastery', 'versatility'];

// statCombo 数值下标 → 属性键（0=暴击 1=急速 2=精通 3=全能）；字符串键直接映射
var COMBO_INDEX = { 0: 'crit', 1: 'haste', 2: 'mastery', 3: 'versatility' };
var COMBO_LABEL = { crit: '暴击', haste: '急速', mastery: '精通', versatility: '全能' };

// —— 品质色 ——
var QUALITY_COLOR = { legendary: 'var(--q-legendary)', epic: 'var(--q-epic)', rare: 'var(--q-rare)', uncommon: 'var(--q-uncommon)', common: 'var(--q-common)' };
var QUALITY_LABEL = { legendary: '传说', epic: '史诗', rare: '稀有', uncommon: '优秀', common: '普通' };

// —— 升级轨道配色 ——
var TRACK_COLOR = { veteran: '#8a93a3', champion: '#5aa9ff', hero: '#b97fe8', myth: '#e8c35a' };

// —— 职责权重（评分用，口径公开）——
var ROLE_WEIGHTS = {
  melee:    { crit: 1.0, haste: 0.8, mastery: 0.7, versatility: 0.6 },
  caster:   { crit: 1.0, haste: 0.9, mastery: 0.8, versatility: 0.6 },
  tank:     { crit: 0.5, haste: 0.5, mastery: 0.8, versatility: 0.9 },
  heal:     { crit: 0.8, haste: 0.9, mastery: 0.7, versatility: 0.7 },
};
// 专精 ID → 职责（按 12.1.5 标准分工）
var SPEC_ROLE = {
  73: 'tank', 70: 'tank', 250: 'tank', 102: 'tank', 581: 'tank',
  66: 'heal', 255: 'heal', 264: 'heal', 269: 'heal', 270: 'heal', 1473: 'heal',
};

// 真实职业 / 专精图标（Blizzard render CDN；图标名来自 WoW 客户端公开 spell/class icon）
var WOW_ICON_CDN = 'https://render.worldofwarcraft.com/us/icons/56/';
var CLASS_ICON_NAME = {
  '战士': 'classicon_warrior', '圣骑士': 'classicon_paladin', '猎人': 'classicon_hunter',
  '盗贼': 'classicon_rogue', '牧师': 'classicon_priest', '死亡骑士': 'classicon_deathknight',
  '萨满祭司': 'classicon_shaman', '法师': 'classicon_mage', '术士': 'classicon_warlock',
  '德鲁伊': 'classicon_druid', '武僧': 'classicon_monk', '唤魔师': 'classicon_evoker', '恶魔猎手': 'classicon_demonhunter'
};
var SPEC_ICON_NAME = {
  '战士·武器': 'ability_warrior_savageblow', '战士·狂暴': 'ability_warrior_innerrage', '战士·防护': 'ability_warrior_defensivestance',
  '圣骑士·神圣': 'spell_holy_holybolt', '圣骑士·防护': 'ability_paladin_shieldofthetemplar', '圣骑士·惩戒': 'spell_holy_auraoflight',
  '猎人·野兽掌握': 'ability_hunter_beasttaming', '猎人·射击': 'ability_marksmanship', '猎人·生存': 'ability_hunter_survivalinstincts',
  '盗贼·奇袭': 'ability_rogue_eviscerate', '盗贼·战斗': 'ability_backstab', '盗贼·敏锐': 'ability_ambush',
  '牧师·戒律': 'spell_holy_powerwordshield', '牧师·神圣': 'spell_holy_guardianspirit', '牧师·暗影': 'spell_shadow_shadowwordpain',
  '死亡骑士·鲜血': 'spell_deathknight_bloodpresence', '死亡骑士·冰霜': 'spell_deathknight_frostpresence', '死亡骑士·邪恶': 'spell_deathknight_unholypresence',
  '萨满·元素': 'spell_nature_lightning', '萨满·增强': 'spell_nature_lightningshield', '萨满·恢复': 'spell_nature_magicimmunity',
  '法师·奥术': 'spell_holy_magicalsentry', '法师·火焰': 'spell_fire_firebolt02', '法师·冰霜': 'spell_frost_frostbolt02',
  '术士·痛苦': 'spell_shadow_deathcoil', '术士·恶魔学识': 'spell_shadow_metamorphosis', '术士·毁灭': 'spell_shadow_rainoffire',
  '德鲁伊·平衡': 'spell_nature_starfal', '德鲁伊·野性': 'ability_druid_catform', '德鲁伊·守护': 'ability_racial_bearform', '德鲁伊·恢复': 'spell_nature_healingtouch',
  '武僧·酒仙': 'spell_monk_dragonkick', '武僧·踏风': 'ability_monk_risingsunkick', '武僧·织雾': 'spell_monk_renewingmist', '武僧·通用': 'ability_monk_primalstomp',
  '唤魔师·湮灭': 'ability_evoker_disintegrate', '唤魔师·恩护': 'ability_evoker_masterylifebinder', '唤魔师·增辉': 'ability_evoker_ebonmight',
  '恶魔猎手·浩劫': 'ability_demonhunter_chaosnova', '恶魔猎手·复仇': 'ability_demonhunter_soulcleave'
};
function wowIconUrl(name) { return name ? WOW_ICON_CDN + name + '.jpg' : ''; }
function iconImg(url, alt, cls) {
  var img = document.createElement('img'); img.src = url; img.alt = alt || ''; img.loading = 'lazy';
  if (cls) img.className = cls;
  img.onerror = function () { this.style.display = 'none'; };
  return img;
}
function classIconUrl(className) { return wowIconUrl(CLASS_ICON_NAME[className]); }
function specIconUrl(specName) {
  return wowIconUrl(SPEC_ICON_NAME[specName] || SPEC_ICON_NAME[specName.replace('萨满祭司', '萨满')]);
}
function roleForSpec(specId) {
  if (!specId) return 'melee';
  var sid = String(specId);
  if (SPEC_ROLE[sid]) return SPEC_ROLE[sid];
  var name = D.specMap[sid] || '';
  if (/(防护|坦克|坦|酒仙|鲜血|复仇)/.test(name)) return 'tank';
  if (/(治疗|织雾|恢复|神圣|戒律|恩护)/.test(name)) return 'heal';
  if (/(奥术|火焰|冰霜|暗影|痛苦|毁灭|元素|平衡|湮灭|增辉)/.test(name)) return 'caster';
  return 'melee';
}
// 评分权重（仅参与总分的三维，合计 1.00）
// 说明：装等维度已移出总分——全库装等统一 334，ilvlScore 恒为 100，
// 作为权重会让每个方案固定白拿 20 分、把真实差异压缩到 20–100 区间。
// 来源可得性也不再计入强度总分（它衡量获取难度，不是强度），单独展示。
var DIM_WEIGHTS = [
  { key: 'primary', label: '主属性', weight: 0.44, color: 'var(--c-primary)' },
  { key: 'sub',     label: '副属性构成', weight: 0.44, color: 'var(--c-crit)' },
  { key: 'set',     label: '套装完整度', weight: 0.12, color: 'var(--c-mastery)' },
];

// —— 方案存储 ——
var STORE_PLANS = 'wow-planner.plans.v1';
var STORE_CURRENT = 'wow-planner.current.v1';
var STORE_FILTERS = 'wow-planner.filters.v1';
var PLAN_CAPACITY = 60; // 远超规范要求的 30 个，UI 中标注

/* ==========================================================================
 * 1. 通用工具
 * ========================================================================*/
function $(id) { return document.getElementById(id); }
function el(tag, cls, text) {
  var n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}
function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
function fmt(n) { return n ? Math.round(n).toLocaleString('en-US') : '0'; }
function uid(prefix) { return (prefix || 'p') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function esc(s) { return String(s == null ? '' : s); }

// 百分比 = 属性值 / 每 1% 所需点数（返回 0–100 的百分数）
function pct(val, per) { return per ? (val / per) : 0; }

function getItem(id) {
  if (id === null || id === undefined || id === '') return null;
  var key = String(id);
  for (var i = 0; i < D.items.length; i++) { if (String(D.items[i].id) === key) return D.items[i]; }
  return null;
}
function getItemByIdMap() {
  var m = {};
  D.items.forEach(function (it) { m[String(it.id)] = it; });
  return m;
}
// 数值型 statCombo → 属性键数组
function comboToStats(it) {
  var out = [];
  (it.statCombo || []).forEach(function (c) {
    if (COMBO_INDEX[c]) out.push(COMBO_INDEX[c]);
    else if (COMBO_LABEL[c]) out.push(c);
  });
  return out;
}
function comboText(it) {
  var s = comboToStats(it);
  return s.map(function (k) { return COMBO_LABEL[k]; }).join(' / ');
}

// Toast
var toastTimers = [];
function toast(msg, kind) {
  var wrap = $('toastWrap');
  var t = el('div', 'toast ' + (kind || ''), msg);
  wrap.appendChild(t);
  setTimeout(function () { t.classList.add('show'); }, 10);
  var timer = setTimeout(function () {
    t.classList.remove('show');
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 300);
  }, 2600);
  toastTimers.push(timer);
}

/* ==========================================================================
 * 2. 方案数据模型（M1）
 * ========================================================================*/
function blankSlots() {
  var s = {};
  SLOTS.forEach(function (sl) {
    for (var i = 0; i < sl.count; i++) s[sl.key + '_' + i] = null;
  });
  return s;
}
function newPlan(name, classId, specId, targetTrack) {
  return {
    id: uid('plan_'),
    name: name || '未命名方案',
    classId: classId || '',
    specId: specId || '',
    targetTrack: targetTrack || (D.tracks.length ? D.tracks[D.tracks.length - 1].id : ''),
    slots: blankSlots(),
    gems: {},      // { slotKey: { count, stat } }
    enchants: {},  // { slotKey: enchantItemId }
    createdAt: Date.now(),
    updatedAt: Date.now(),
    score: null,
    dirty: false,
  };
}

var plans = [];
var currentId = null;

function loadStore() {
  try {
    var raw = localStorage.getItem(STORE_PLANS);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.plans)) plans = parsed.plans;
    }
    currentId = localStorage.getItem(STORE_CURRENT);
  } catch (e) {
    console.warn('读取本地方案失败，将使用空列表', e);
    plans = [];
  }
  // 兼容/校验
  plans = plans.filter(function (p) { return p && p.id; });
  plans.forEach(function (p) {
    if (!p.slots) p.slots = blankSlots();
    if (!p.gems) p.gems = {};
    if (!p.enchants) p.enchants = {};
    p.dirty = false;
  });
  if (!currentId || !getPlan(currentId)) {
    currentId = plans.length ? plans[0].id : null;
  }
}
function persistPlans() {
  try {
    localStorage.setItem(STORE_PLANS, JSON.stringify({ plans: plans }));
    localStorage.setItem(STORE_CURRENT, currentId || '');
  } catch (e) {
    toast('本地存储写入失败（可能空间不足）', 'err');
  }
}
function getPlan(id) {
  for (var i = 0; i < plans.length; i++) { if (plans[i].id === id) return plans[i]; }
  return null;
}
function currentPlan() { return getPlan(currentId) || plans[0] || null; }

// 保存当前工作副本（记录时间戳与评分快照）
function saveCurrent(silent) {
  var p = currentPlan();
  if (!p) return false;
  var stats = planStats(p.slots);
  p.score = computeScore(p, stats);
  p.updatedAt = Date.now();
  p.dirty = false;
  persistPlans();
  renderAll();
  if (!silent) toast('已保存方案「' + p.name + '」', 'ok');
  return true;
}

// 切换方案：若有未保存改动，先自动保存，保证不丢失（验收 #1）
function switchPlan(id, opts) {
  if (!opts && currentPlan() && currentPlan().dirty) {
    saveCurrent(true);
    toast('已自动保存未保存的改动');
  }
  currentId = id;
  persistPlans();
  renderAll();
  if (!opts) toast('已切换到「' + (getPlan(id) ? getPlan(id).name : '') + '」');
}

/* ==========================================================================
 * 3. 属性与评分计算（M8 / M11）
 * ========================================================================*/
function planStats(slots) {
  var sum = { primary: 0, stamina: 0, crit: 0, haste: 0, mastery: 0, versatility: 0 };
  var triggers = {};
  var setCount = {};
  var srcTypes = {};
  var ilvlSum = 0, count = 0, minIlvl = Infinity;
  var itemMap = getItemByIdMap();
  SLOTS.forEach(function (sl) {
    for (var i = 0; i < sl.count; i++) {
      var it = itemMap[String(slots[sl.key + '_' + i])];
      if (!it) continue;
      count++;
      var st = it.stats || {};
      sum.primary += st.primary || 0;
      sum.stamina += st.stamina || 0;
      SUB_STATS.forEach(function (k) { sum[k] += st[k] || 0; });
      if (it.triggerStats) {
        Object.keys(it.triggerStats).forEach(function (k) {
          triggers[k] = (triggers[k] || 0) + (it.triggerStats[k] || 0);
        });
      }
      if (it.set) setCount[it.set] = (setCount[it.set] || 0) + 1;
      srcTypes[it.sourceType] = (srcTypes[it.sourceType] || 0) + 1;
      var il = it.ilvl || 0;
      ilvlSum += il;
      if (il < minIlvl) minIlvl = il;
    }
  });
  return {
    sum: sum, triggers: triggers, setCount: setCount,
    srcTypes: srcTypes, ilvlSum: ilvlSum, count: count,
    avgIlvl: count ? ilvlSum / count : 0,
    minIlvl: count ? minIlvl : 0,
    sourceCount: Object.keys(srcTypes).length,
    sourceBreakdown: srcTypes,
  };
}

// —— 职业 → 可穿护甲类型（暴雪规则，固定不变）——
var CLASS_ARMOR = {
  1: 'plate', 2: 'plate', 3: 'mail', 4: 'leather', 5: 'cloth', 6: 'plate',
  7: 'mail', 8: 'cloth', 9: 'cloth', 10: 'leather', 11: 'leather', 12: 'mail', 13: 'leather'
};
var ARMOR_LABEL = { cloth: '布甲', leather: '皮甲', mail: '锁甲', plate: '板甲' };
// —— 职业 → 可装备的武器/副手类别（weaponClass 取值与 real_data 一致）——
var CLASS_WEAPONS = {
  1:  ['1HAxe', '2HAxe', '1HMace', '2HMace', '1HSword', '2HSword', 'Polearm', 'Dagger', 'Fist', 'Shield'],
  2:  ['1HAxe', '2HAxe', '1HMace', '2HMace', '1HSword', '2HSword', 'Polearm', 'Shield'],
  3:  ['1HAxe', '2HAxe', '1HSword', '2HSword', 'Polearm', 'Staff', 'Bow', 'Gun', 'Crossbow', 'Fist'],
  4:  ['1HAxe', '1HMace', '1HSword', 'Dagger', 'Fist'],
  5:  ['1HMace', 'Staff', 'Dagger', 'Wand'],
  6:  ['1HAxe', '2HAxe', '1HMace', '2HMace', '1HSword', '2HSword', 'Polearm'],
  7:  ['1HAxe', '2HAxe', '1HMace', '2HMace', 'Staff', 'Dagger', 'Fist', 'Shield'],
  8:  ['1HSword', 'Staff', 'Dagger', 'Wand'],
  9:  ['1HSword', 'Staff', 'Dagger', 'Wand'],
  10: ['1HMace', '2HMace', 'Polearm', 'Staff', 'Dagger', 'Fist'],
  11: ['1HAxe', '1HMace', '1HSword', 'Polearm', 'Staff', 'Dagger', 'Fist'],
  12: ['1HMace', '1HSword', 'Staff', 'Dagger', 'Wand'],
  13: ['1HAxe', '1HSword', 'Fist', 'Warglaive']
};
// 可持有「副手物品」的职业（法系/治疗向）
var OFFHAND_FRILL_CLASSES = [2, 5, 7, 8, 9, 10, 12];
// 通用部位：所有职业通用，不受护甲/武器类型限制
var UNIVERSAL_SLOTS = ['neck', 'back', 'finger', 'trinket'];

// 专精 ID → 职业 ID（specMap 形如「萨满·元素」）
function classIdForSpec(specId) {
  if (!specId) return '';
  var name = D.specMap[String(specId)];
  if (!name) return '';
  var cls = name.split('·')[0];
  var found = '';
  Object.keys(D.classMap).forEach(function (k) {
    var n = D.classMap[k];
    var nn = n.replace(/(祭司|德鲁伊|法师|术士|武僧|恶魔猎手|死亡骑士|圣骑士|唤魔师)$/, '');
    if (n === cls || nn === cls) found = k;
  });
  return found;
}
function classArmorLabel(classId) {
  var t = CLASS_ARMOR[classId];
  return t ? ARMOR_LABEL[t] : '';
}
// 该职业能否装备这件
function classAllowsItem(classId, it) {
  if (!classId) return true;
  if (UNIVERSAL_SLOTS.indexOf(it.slot) >= 0) return true;
  if (it.armorType) return it.armorType === CLASS_ARMOR[classId];
  if (it.weaponClass) {
    if (it.weaponClass === 'OffhandFrill') return OFFHAND_FRILL_CLASSES.indexOf(Number(classId)) >= 0;
    var list = CLASS_WEAPONS[classId] || [];
    return list.indexOf(it.weaponClass) >= 0;
  }
  return true;
}

// 候选池：按职业过滤护甲类型与武器熟练度
// 说明：历史 specIds 字段存在错配（布甲被标猎人等），已停用，改用暴雪 DB2 的护甲/武器分类
function poolForSpec(specId) {
  var cid = classIdForSpec(specId);
  if (!cid) return D.items.slice();
  return D.items.filter(function (it) { return classAllowsItem(cid, it); });
}
// 参考上限：同专精候选池中，每个槽位类的最高主属性 / 最高加权副属性
function computeRefs(specId) {
  var pool = poolForSpec(specId);
  var role = roleForSpec(specId);
  var w = ROLE_WEIGHTS[role];
  var bySlot = {};
  SLOTS.forEach(function (sl) { bySlot[sl.key] = { primary: 0, weighted: 0 }; });
  pool.forEach(function (it) {
    var slot = it.slot;
    if (!bySlot[slot]) return;
    var st = it.stats || {};
    var p = st.primary || 0;
    var wsum = (st.crit || 0) * w.crit + (st.haste || 0) * w.haste +
               (st.mastery || 0) * w.mastery + (st.versatility || 0) * w.versatility;
    if (p > bySlot[slot].primary) bySlot[slot].primary = p;
    if (wsum > bySlot[slot].weighted) bySlot[slot].weighted = wsum;
  });
  var primaryMax = 0, subMax = 0;
  Object.keys(bySlot).forEach(function (k) {
    primaryMax += bySlot[k].primary;
    subMax += bySlot[k].weighted;
  });
  return { primaryMax: primaryMax, subMax: subMax, bySlot: bySlot, role: role, weight: w };
}

// 计算方案评分（0–100，分维度，口径公开）
function computeScore(plan, stats) {
  if (!plan) return { total: 0, dims: [] };
  if (!stats) stats = planStats(plan.slots);
  var refs = computeRefs(plan.specId);
  var sum = stats.sum;

  // 主属性维度
  var primaryScore = refs.primaryMax > 0 ? Math.min(100, (sum.primary / refs.primaryMax) * 100) : 0;
  // 副属性维度（按职责加权）
  var weightedSub = sum.crit * refs.weight.crit + sum.haste * refs.weight.haste +
                    sum.mastery * refs.weight.mastery + sum.versatility * refs.weight.versatility;
  var subScore = refs.subMax > 0 ? Math.min(100, (weightedSub / refs.subMax) * 100) : 0;
  // 装等：口径恒定（全库 334），只做展示，不计入总分
  var ilvlScore = stats.count ? Math.min(100, (stats.avgIlvl / 334) * 100) : 0;
  // 套装维度：取完整度最高的套装，按 5 件 + 激活情况计
  var setScore = 0;
  Object.keys(stats.setCount).forEach(function (set) {
    var c = stats.setCount[set];
    var total = setTotalPieces(set);
    var ratio = total > 0 ? c / total : 0;
    var s = ratio * 60 + (c >= 2 ? 15 : 0) + (c >= 4 ? 25 : 0);
    if (s > setScore) setScore = s;
  });
  setScore = Math.min(100, setScore);
  // 来源可得性：与强度无关，单独展示。口径 = 单一来源越集中越易获取
  // （旧口径 sourceCount/SOURCES.length 是"来源越杂越高分"，语义相反，已废弃）
  var distinct = Object.keys(stats.sourceBreakdown || {}).length;
  var maxShare = 0;
  var bd = stats.sourceBreakdown || {};
  Object.keys(bd).forEach(function (k) {
    var share = stats.count ? bd[k] / stats.count : 0;
    if (share > maxShare) maxShare = share;
  });
  var availability = Math.round(maxShare * 100);

  var dims = {
    primary: Math.round(primaryScore),
    sub: Math.round(subScore),
    ilvl: Math.round(ilvlScore),
    set: Math.round(setScore),
    source: availability,
  };
  var total = 0;
  DIM_WEIGHTS.forEach(function (dm) { total += dims[dm.key] * dm.weight; });
  return {
    total: Math.round(Math.min(100, total)),
    dims: dims, refs: refs,
    availability: availability,
    distinctSources: distinct,
  };
}
function setTotalPieces(setName) {
  var n = 0;
  D.items.forEach(function (it) { if (it.set === setName) n++; });
  return n;
}

/* ==========================================================================
 * 4. 筛选状态（M4 · 按 docs/filter-design.md 重做）
 * 设计红线：只保留数据有区分度的维度。已移除死控件：
 *   - 品质 quality：588 件中 582 件史诗，无区分度 → 移除
 *   - 注意：制造业为独立来源（sourceType=crafted，61 件），不是筛选开关，勿按旧注释误删
 *   - 装等区间 ilvl：装备装等全为 334，无区分度 → 移除
 *   - 品质 quality：588 件中 582 件史诗，无区分度 → 移除
 *   - 轨道档位过滤联动：非 334 档位恒为空 → 移除（轨道仅展示）
 * ========================================================================*/
var filters = { sources: [], search: '', slot: '', socketOnly: false, weaponType: '', stats: [], comboMode: 'any', set: '', sort: 'ilvl', presetId: '' };
var savedFilters = [];
// 结构化筛选条件快照（跨槽位保留；切换槽位只重算结果）
function filterSnapshot() {
  return JSON.parse(JSON.stringify({
    sources: filters.sources, search: filters.search, socketOnly: filters.socketOnly,
    weaponType: filters.weaponType, stats: filters.stats, comboMode: filters.comboMode,
    set: filters.set, sort: filters.sort,
  }));
}

function loadFilters() {
  try {
    var raw = localStorage.getItem(STORE_FILTERS);
    if (raw) { var p = JSON.parse(raw); if (Array.isArray(p.presets)) savedFilters = p.presets; }
  } catch (e) { savedFilters = []; }
}
function persistFilters() {
  try { localStorage.setItem(STORE_FILTERS, JSON.stringify({ presets: savedFilters })); } catch (e) {}
}
function matchFilters(it, slotKey) {
  if (slotKey && it.slot !== slotKey) return false;
  // 来源多选
  if (filters.sources.length && filters.sources.indexOf(it.sourceType) < 0) return false;
  // 宝石槽开关
  if (filters.socketOnly && !(it.sockets > 0)) return false;
  // 套装
  if (filters.set && it.set !== filters.set) return false;
  // 武器类型：仅对主手武器生效（数据中 weaponType 只在 mainHand 上有值）
  if (filters.weaponType && it.slot === 'mainHand') {
    if (it.weaponType !== filters.weaponType) return false;
  }
  // 副属性筛选：按实际属性数值判断（statCombo 有 44.6% 为空，不能作为口径）
  // comboMode = 'any' 任一命中 / 'all' 同时具备
  if (filters.stats && filters.stats.length) {
    var st = it.stats || {};
    function hasStat(k) { return Number(st[k] || 0) > 0; }
    if (filters.comboMode === 'all') {
      for (var si = 0; si < filters.stats.length; si++) {
        if (!hasStat(filters.stats[si])) return false;
      }
    } else {
      var hit = false;
      for (var si2 = 0; si2 < filters.stats.length; si2++) {
        if (hasStat(filters.stats[si2])) { hit = true; break; }
      }
      if (!hit) return false;
    }
  }
  // 搜索：装备名 / 来源详情 / 套装名
  if (filters.search) {
    var kw = filters.search.toLowerCase();
    var hay = (it.name + ' ' + it.ilvl + ' ' + (it.sourceDetail || '') + ' ' + (it.set || '')).toLowerCase();
    if (hay.indexOf(kw) < 0) return false;
  }
  return true;
}

// 某槽位在当前专精+来源筛选下是否有候选装备（学习 KeystoneLoot 的 SlotHasItems 门控）
function slotHasItems(slotKey) {
  var p = currentPlan();
  var pool = poolForSpec(p ? p.specId : '');
  var has = pool.some(function (it) {
    if (it.slot !== slotKey) return false;
    return matchFilters(it, slotKey);
  });
  return has;
}
// 构建槽位下拉：无匹配装备的槽位标记禁用并加"（无）"（学习 KeystoneLoot slot_dropdown 门控）
function buildSlotOptions() {
  var sel = $('itemSlotSel'); if (!sel) return;
  var cur = sel.value; // 先记录当前选择，重建后恢复，避免清空后读不到值
  sel.innerHTML = '';
  var slotEmpty = el('option', '', '当前槽位'); slotEmpty.value=''; sel.appendChild(slotEmpty);
  SLOTS.forEach(function (sl) {
    var has = slotHasItems(sl.key);
    var o = el('option', '', sl.name + (sl.count > 1 ? ' ×' + sl.count : '') + (has ? '' : '（无）'));
    o.value = sl.key;
    if (!has) o.disabled = true;
    o.title = has ? '该槽位有可筛选装备' : '当前筛选下该槽位无匹配装备';
    sel.appendChild(o);
  });
  // 保持当前选中项不被禁用破坏
  if (cur && sel.querySelector('option[value="'+cur+'"]:not([disabled])')) {
    sel.value = cur;
  } else {
    sel.value = '';
  }
}

/* ==========================================================================
 * 5. 渲染：顶部 / 状态栏
 * ========================================================================*/
function renderTopbar() {
  var sel = $('planSelect');
  clear(sel);
  if (!plans.length) {
    var o = el('option', '', '（暂无方案）');
    o.value = ''; sel.appendChild(o);
  }
  plans.forEach(function (p) {
    var opt = el('option', '', p.name + (p.dirty ? ' *' : ''));
    opt.value = p.id;
    if (p.id === currentId) opt.selected = true;
    sel.appendChild(opt);
  });
  $('dirtyDot').classList.toggle('on', !!(currentPlan() && currentPlan().dirty));
  $('planSelect').disabled = plans.length === 0;
}

function renderStatusbar() {
  var p = currentPlan();
  var stats = p ? planStats(p.slots) : null;
  var score = p ? computeScore(p, stats) : { total: 0 };
  var sb = $('statusbar');
  clear(sb);
  var nameItem = el('span', 'sb-item');
  nameItem.appendChild(el('span', '', '当前方案：'));
  nameItem.appendChild(el('b', '', p ? p.name : '（无）'));
  sb.appendChild(nameItem);
  sb.appendChild(el('span', 'sb-item', '评分 ' + score.total));
  sb.appendChild(el('span', 'sb-item', '已装备 ' + (stats ? stats.count : 0) + '/' + TOTAL_SLOTS));
  sb.appendChild(el('span', 'sb-spacer'));
  sb.appendChild(el('span', 'sb-item', '数据更新 ' + (D.meta.updated || '—')));
  sb.appendChild(el('span', 'sb-item', '版本 ' + D.meta.patch + ' · ' + D.meta.season));
  sb.appendChild(el('span', 'sb-item', '装等口径 334（神话轨道最高）'));
}

/* ==========================================================================
 * 6. 渲染：配装工作台
 * ========================================================================*/
function renderWorkbench() {
  renderOnboard();
  renderSummary();
  renderSlotGrid();
  renderAttrs();
  renderTriggers();
  renderScore();
  renderDiagnosis();
  renderSetPanel();
  renderGemEnchantCraft();
  renderSideTracks();
  renderFilterPanel();
}

// L1 摘要条
function renderSummary() {
  var p = currentPlan();
  var strip = $('summaryStrip'); clear(strip);
  if (!p) {
    // 无方案：不铺 5 个 0，改为一条轻量提示（引导条已给出下一步）
    strip.classList.add('is-empty');
    strip.appendChild(emptyBox('尚未创建方案', '点击顶部「＋ 新建」，或按下方引导开始配装。'));
    return;
  }
  var stats = planStats(p.slots);
  var score = computeScore(p, stats);
  var activeSets = Object.keys(stats.setCount).filter(function (s) { return stats.setCount[s] >= 2; }).length;
  // 空方案（一件没装）：弱化统计卡，避免"满屏 0"
  strip.classList.toggle('is-empty', stats.count === 0);

  strip.appendChild(summaryBox('score', '配装评分', score.total, '/ 100', '口径公开', 'score-box'));
  strip.appendChild(summaryBox('ilvl', '平均装等', stats.count ? Math.round(stats.avgIlvl) : 0, '334 上限', stats.count + ' 件已装'));
  strip.appendChild(summaryBox('equipped', '已装备槽位', stats.count + '/' + TOTAL_SLOTS, '', p.dirty ? '未保存' : '已保存'));
  strip.appendChild(summaryBox('primary', '主属性合计', fmt(stats.sum.primary), '耐力 ' + fmt(stats.sum.stamina), ''));
  strip.appendChild(summaryBox('set', '套装激活', activeSets + ' 套', '2 件套', stats.count ? '' : '空方案'));
}
function summaryBox(id, label, value, sub, sub2, cls) {
  var box = el('div', 'summary-box ' + (cls || ''));
  box.appendChild(el('div', 'label', label));
  box.appendChild(el('div', 'value', value));
  var s = (sub ? sub : '') + (sub2 ? ' · ' + sub2 : '');
  if (s) box.appendChild(el('div', 'sub', s));
  return box;
}

// 空状态占位块（统一风格）
function emptyStateBlock(title, desc) {
  var b = el('div', 'empty-block');
  b.appendChild(el('div', 'eb-title', title));
  if (desc) b.appendChild(el('div', 'eb-desc', desc));
  return b;
}

function emptyBox(title, desc) {
  var b = el('div', 'summary-box');
  b.appendChild(el('div', 'label', title));
  b.appendChild(el('div', 'value sm muted', desc));
  return b;
}

// 槽位网格（M3）——紧凑卡片：品质色图标 + 槽位名 + 装备名/属性
var SLOT_GLYPH = {
  head: '头', neck: '颈', back: '背', shoulder: '肩', chest: '胸', wrist: '腕',
  hands: '手', waist: '腰', legs: '腿', feet: '脚', finger: '戒', trinket: '饰',
  mainHand: '主', offHand: '副'
};
function renderSlotGrid() {
  var grid = $('slotGrid'); clear(grid);
  var p = currentPlan();
  var slots = p ? p.slots : blankSlots();
  var count = 0;
  SLOTS.forEach(function (sl) {
    for (var i = 0; i < sl.count; i++) {
      var key = sl.key + '_' + i;
      var itId = slots[key];
      var it = itId ? getItem(itId) : null;
      if (it) count++;
      var label = sl.name + (sl.count > 1 ? ' #' + (i + 1) : '');
      var card = el('div', 'slot-card' + (it ? '' : ' empty') + (activeSlot === key ? ' active' : ''));
      card.dataset.slot = key;
      card.title = label + ' · 点击选择装备';

      // 真实图标优先（MythicDrake → Blizzard CDN）；缺失时保留品质色槽位图标
      var icon = el('div', 'slot-icon' + (it ? ' q-' + (it.quality || 'epic') : ''));
      if (it && it.icon) {
        var img = document.createElement('img');
        img.src = it.icon; img.alt = it.name; img.loading = 'lazy';
        img.onerror = function () { this.remove(); icon.textContent = SLOT_GLYPH[sl.key] || sl.name.charAt(0); };
        icon.appendChild(img);
      } else {
        icon.textContent = SLOT_GLYPH[sl.key] || sl.name.charAt(0);
      }
      card.appendChild(icon);

      var body = el('div', 'slot-body');
      var head = el('div', 'slot-name');
      head.appendChild(el('span', '', label));
      if (it) head.appendChild(el('span', 'ilvl-hint', String(it.ilvl)));
      body.appendChild(head);

      if (it) {
        card.style.borderLeftColor = QUALITY_COLOR[it.quality] || 'var(--dim-2)';
        var link = el('a', 'item-link', it.name);
        link.href = it.wowhead || '#';
        link.target = '_blank';
        link.rel = 'noopener';
        link.dataset.modal = String(it.id);
        body.appendChild(link);

        var st = it.stats || {};
        var parts = [];
        if (st.primary) parts.push(['主', st.primary, 'primary']);
        if (st.stamina) parts.push(['耐', st.stamina, 'stam']);
        SUB_STATS.forEach(function (k) { if (st[k]) parts.push([STAT_META[k].label.charAt(0), st[k], k]); });
        var stats = el('div', 'slot-stats');
        parts.forEach(function (pr) { stats.appendChild(el('span', 'st ' + pr[2], pr[0] + fmt(pr[1]))); });
        body.appendChild(stats);

        var btn = el('button', 'unequip small', '卸下');
        btn.dataset.unequip = key;
        card.appendChild(btn);
      } else {
        body.appendChild(el('div', 'slot-empty', '点击装备'));
      }
      card.appendChild(body);
      grid.appendChild(card);
    }
  });
  $('slotFilled').textContent = count + '/' + TOTAL_SLOTS;
}

// 属性总览（含百分比 + 递减线）
function renderAttrs() {
  var panel = $('attrPanel'); clear(panel);
  var p = currentPlan();
  if (!p) { panel.appendChild(el('div', 'muted', '请先创建或选择方案。')); return; }
  var stats = planStats(p.slots);
  var sum = stats.sum;
  var per = D.meta.ratingPerPercent;
  // 空方案：不展示一排 0，给出下一步提示
  if (stats.count === 0) {
    panel.appendChild(emptyStateBlock(
      '还没有装备',
      '点击左侧任一槽位即可从 ' + D.items.length + ' 件真实装备中挑选，属性会实时汇总到这里。'
    ));
    return;
  }

  // 主属性 / 耐力
  [['primary', sum.primary], ['stamina', sum.stamina]].forEach(function (row) {
    panel.appendChild(attrRow(STAT_META[row[0]].label, row[1], null, null, row[0]));
  });
  // 四项副属性（百分比 + 递减线）
  SUB_STATS.forEach(function (k) {
    var dr = D.meta.dr[k];
    var over = dr && sum[k] >= dr[0];
    panel.appendChild(attrRow(STAT_META[k].label, sum[k], per[k], dr, k, over));
  });
}
function attrRow(label, val, per, dr, key, over) {
  var row = el('div', 'attr-row');
  row.appendChild(el('span', 'attr-label', label));
  var wrap = el('div', 'attr-bar-wrap');
  var bar = el('div', 'attr-bar ' + (STAT_META[key] ? STAT_META[key].cls : ''));
  bar.style.background = STAT_META[key] ? STAT_META[key].color : 'var(--c-stam)';
  var p = per ? pct(val, per) : 0;
  var width = per ? Math.min(100, p) : (val > 0 ? 12 : 0);
  bar.style.width = width + '%';
  bar.textContent = per ? p.toFixed(1) + '%' : fmt(val);
  if (over) bar.classList.add('dim');
  wrap.appendChild(bar);
  row.appendChild(wrap);
  var valSpan = el('span', 'attr-val', fmt(val));
  if (per) valSpan.appendChild(el('span', 'pct', (p).toFixed(1) + '%'));
  if (over) valSpan.appendChild(el('span', 'dr-mark', '过递减线'));
  row.appendChild(valSpan);
  return row;
}

// 触发属性（单独标注，非常驻）
function renderTriggers() {
  var panel = $('triggerPanel'); clear(panel);
  var p = currentPlan();
  if (!p) return;
  var stats = planStats(p.slots);
  var keys = Object.keys(stats.triggers);
  if (!keys.length) return;
  panel.appendChild(el('h3', '', '触发属性（Equip 触发，非常驻）'));
  var list = el('div', 'stat-pills');
  keys.forEach(function (k) {
    list.appendChild(el('span', 'stat-pill trigger', STAT_META[k] ? STAT_META[k].label : k, ' ' + fmt(stats.triggers[k])));
  });
  panel.appendChild(list);
  panel.appendChild(el('p', 'note', '触发属性为词条提示，不含触发概率数值；不做精确模拟。'));
}

// 评分（可解释，分维度）
function renderScore() {
  var p = currentPlan();
  var panel = $('planScore');
  var score = p ? computeScore(p, planStats(p.slots)) : { total: 0, dims: {} };
  panel.textContent = score.total;

  var delta = $('scoreDelta');
  clear(delta);
  if (p && p.score != null && p.dirty) {
    var diff = score.total - (p.score.total || 0);
    if (diff > 0) { delta.className = 'score-delta up'; delta.textContent = '（较上次 ' + (diff > 0 ? '+' : '') + diff + '）'; }
    else if (diff < 0) { delta.className = 'score-delta down'; delta.textContent = '（较上次 ' + diff + '）'; }
    else { delta.className = 'score-delta same'; delta.textContent = '（较上次无变化）'; }
  } else if (p && p.score != null) {
    delta.className = 'score-delta same';
    delta.textContent = '（已保存基准）';
  }

  var tbl = $('scoreDims'); clear(tbl);
  var thead = el('tr');
  ['维度', '小分', '权重', '加权'].forEach(function (h) { thead.appendChild(el('th', '', h)); });
  tbl.appendChild(thead);
  DIM_WEIGHTS.forEach(function (dm) {
    var tr = el('tr');
    tr.appendChild(el('td', '', dm.label));
    var dv = score.dims[dm.key] || 0;
    tr.appendChild(el('td', 'num', dv));
    tr.appendChild(el('td', 'num', (dm.weight * 100) + '%'));
    var td = el('td', 'num');
    var barWrap = el('div', 'dim-bar');
    barWrap.appendChild(el('div', '', '')).style.width = Math.min(100, dv) + '%';
    barWrap.firstChild.style.background = dm.color;
    td.appendChild(barWrap);
    td.appendChild(el('span', 'muted', ' +' + Math.round(dv * dm.weight)));
    tr.appendChild(td);
    tbl.appendChild(tr);
  });
  // 不计入总分的参考项：装等口径恒定、来源可得性单独展示
  var trRef = el('tr', 'dim-ref');
  trRef.appendChild(el('td', '', '装等（不计分）'));
  trRef.appendChild(el('td', 'num', score.dims.ilvl || 0));
  trRef.appendChild(el('td', 'num', '—'));
  var refTd1 = el('td', '');
  refTd1.appendChild(el('span', 'muted', '全库统一 334，口径恒定'));
  trRef.appendChild(refTd1);
  tbl.appendChild(trRef);

  var trAv = el('tr', 'dim-ref');
  trAv.appendChild(el('td', '', '来源可得性（不计分）'));
  trAv.appendChild(el('td', 'num', score.availability + '%'));
  trAv.appendChild(el('td', 'num', '—'));
  var refTd2 = el('td', '');
  refTd2.appendChild(el('span', 'muted', '单一来源占比越高越易获取 · 共 ' + score.distinctSources + ' 类来源'));
  trAv.appendChild(refTd2);
  tbl.appendChild(trAv);
}

// 短板诊断与建议（M11）
function renderDiagnosis() {
  var panel = $('diagnosis'); clear(panel);
  var p = currentPlan();
  if (!p) return;
  var stats = planStats(p.slots);
  var score = computeScore(p, stats);

  if (!stats.count) {
    panel.appendChild(diagCard('info', '空方案提示', '当前方案尚未装配任何装备。点击槽位开始配装，评分与诊断将随装配实时更新。'));
    return;
  }

  // 主属性
  if (stats.sum.primary <= 0) {
    panel.appendChild(diagCard('warn', '主属性缺失', '当前方案没有任何主属性来源，建议检查是否全部装配了正确职业的装备。'));
  }

  // 副属性短板：与四项副属性均值对比
  var pcts = {};
  var totalPct = 0;
  SUB_STATS.forEach(function (k) {
    pcts[k] = pct(stats.sum[k], D.meta.ratingPerPercent[k]);
    totalPct += pcts[k];
  });
  var avgPct = totalPct / SUB_STATS.length;
  var weak = [];
  SUB_STATS.forEach(function (k) {
    if (pcts[k] > 0 && pcts[k] < avgPct * 0.65) weak.push(k);
  });
  SUB_STATS.forEach(function (k) {
    if (stats.sum[k] <= 0 && pcts[k] === 0) { /* 完全未堆叠，若其他有堆叠则提示 */ }
  });
  if (weak.length === 0) {
    var anyZero = SUB_STATS.filter(function (k) { return stats.sum[k] <= 0; });
    if (anyZero.length === 0) {
      panel.appendChild(diagCard('ok', '副属性均衡', '四项副属性均有一定堆叠且相对均衡，无明显短板。'));
    } else {
      // 完全未堆叠的属性：给出可替换候选（满槽时同样计算同槽位替换收益）
      panel.appendChild(diagCard('warn', '副属性缺失', '以下副属性完全未堆叠：' + anyZero.map(function (k) { return STAT_META[k].label; }).join('、') + '。可考虑用下列候选替换补强。'));
      anyZero.forEach(function (k) {
        panel.appendChild(suggestCard(p, k, stats, score));
      });
    }
  }
  weak.forEach(function (k) {
    panel.appendChild(suggestCard(p, k, stats, score));
  });

  // 套装
  var setKeys = Object.keys(stats.setCount);
  if (!setKeys.length) {
    panel.appendChild(diagCard('info', '套装未激活', '当前方案未携带任何套装部件。若目标玩法重视套装收益，可在套装面板查看候选套装。'));
  } else {
    var near = setKeys.filter(function (s) { return stats.setCount[s] === 1; });
    if (near.length) {
      panel.appendChild(diagCard('warn', '套装差 1 件', '「' + near[0] + '」已穿 1 件，再穿 1 件即可激活 2 件套。'));
    }
    var noActive = setKeys.every(function (s) { return stats.setCount[s] < 2; });
    if (noActive) panel.appendChild(diagCard('info', '套装未激活 2 件套', '已携带套装部件但未达到 2 件套激活条件。'));
  }

  // 来源覆盖
  if (stats.sourceCount < 2) {
    panel.appendChild(diagCard('info', '来源单一', '当前方案装备来源较单一（' + stats.sourceCount + ' 类），实际获取难度可能偏高，可考虑替换为更易获取的同源装备。'));
  }
}
function diagCard(kind, title, desc, cands) {
  var c = el('div', 'diag-card ' + kind);
  var head = el('div', 'diag-head');
  head.appendChild(el('span', 'diag-title', title));
  if (kind === 'ok') head.appendChild(el('span', 'badge ok', '正常'));
  c.appendChild(head);
  c.appendChild(el('div', 'diag-desc', desc));
  if (cands) {
    var wrap = el('div', 'diag-cands');
    cands.forEach(function (item) {
      var action = item.mode === 'replace' ? '替换' : '补强';
      var gainText = item.gain != null ? '，评分 ' + (item.gain > 0 ? '+' : '') + item.gain : '';
      var chip = el('button', 'cand', '【' + action + '】' + item.name + '（+' + item.stat + ' ' + STAT_META[item.statKey].label + gainText + '）');
      chip.dataset.suggestId = item.id;
      chip.dataset.suggestSlot = item.slotKey;
      chip.dataset.suggestStat = item.statKey;
      wrap.appendChild(chip);
    });
    c.appendChild(wrap);
  }
  return c;
}
// 生成某短板属性的候选建议（收益 = 实际替换后评分变化，真实计算，不编造）
function suggestCard(plan, statKey, stats, score) {
  var label = STAT_META[statKey].label;
  var pool = poolForSpec(plan.specId).filter(function (it) {
    return (it.stats || {})[statKey] > 0;
  });
  pool.sort(function (a, b) { return (b.stats[statKey] || 0) - (a.stats[statKey] || 0); });
  var cands = [];
  var equippedIds = {};
  SLOTS.forEach(function (sl) { for (var i = 0; i < sl.count; i++) { var v = plan.slots[sl.key + '_' + i]; if (v) equippedIds[String(v)] = 1; } });

  // 为每个候选计算最佳落位与收益：
  //   有空位 → 填入空位（新增，不损失现有装备）
  //   满槽   → 尝试同类型每个已占用槽位的替换，取收益最高者（场景B最常见状态）
  pool.forEach(function (it) {
    if (cands.length >= 3) return;
    if (equippedIds[String(it.id)]) return; // 排除已在方案中的装备

    var placement = bestPlacement(plan, it, score);
    if (!placement) return;
    cands.push({
      id: it.id, name: it.name, slot: placement.key.split('_')[0], slotKey: placement.key,
      stat: it.stats[statKey], statKey: statKey, gain: placement.gain, mode: placement.mode,
    });
  });

  var current = stats.sum[statKey];
  var statState = current <= 0 ? '完全未堆叠' : '偏低';
  var desc = label + statState + '（当前 ' + fmt(current) + ' 点，' + pct(current, D.meta.ratingPerPercent[statKey]).toFixed(1) + '%）。以下候选可补强该属性，收益为实际装配后的评分变化。';
  // 按收益从高到低排序，把最优的替换/补强候选排在前面
  cands.sort(function (a, b) { return b.gain - a.gain; });
  return diagCard('warn', '副属性短板：' + label, desc, cands);
}

// 为候选装备计算最佳落位与收益：
//   有空位 → 直接填入空位（新增，不破坏现有装备）
//   满槽   → 尝试同类型每个已占用槽位的替换，取收益最高者
function bestPlacement(plan, it, score) {
  var slotType = it.slot;
  var emptyKeys = [], occupiedKeys = [];
  SLOTS.forEach(function (sl) {
    if (sl.key !== slotType) return;
    for (var i = 0; i < sl.count; i++) {
      var key = sl.key + '_' + i;
      if (plan.slots[key]) occupiedKeys.push(key); else emptyKeys.push(key);
    }
  });
  // 有空位：直接填入（新增，收益通常为正）
  if (emptyKeys.length) {
    var testSlots = JSON.parse(JSON.stringify(plan.slots));
    testSlots[emptyKeys[0]] = String(it.id);
    var sAdd = computeScore(plan, planStats(testSlots)).total;
    return { key: emptyKeys[0], mode: 'add', gain: sAdd - score.total };
  }
  // 满槽：遍历同类型已占用槽位，替换后取收益最高
  var best = null;
  occupiedKeys.forEach(function (key) {
    var curId = plan.slots[key];
    if (String(curId) === String(it.id)) return; // 与自身替换无意义
    var testSlots = JSON.parse(JSON.stringify(plan.slots));
    testSlots[key] = String(it.id);
    var s = computeScore(plan, planStats(testSlots)).total;
    var gain = s - score.total;
    if (!best || gain > best.gain) best = { key: key, mode: 'replace', gain: gain, replacedId: curId };
  });
  return best;
}

// 套装状态（M6）
function renderSetPanel() {
  var panel = $('setPanel'); clear(panel);
  var p = currentPlan();
  var sumEl = $('setSummary');
  if (!p) { panel.appendChild(el('div', 'muted', '请先创建方案。')); if (sumEl) sumEl.textContent = '0/16 激活'; return; }
  var stats = planStats(p.slots);
  // 折叠头摘要：已激活（≥2 件）的套装数 / 总套装数
  if (sumEl) {
    var allSetNames = {};
    D.items.forEach(function (it) { if (it.set) allSetNames[it.set] = true; });
    var activeN = Object.keys(stats.setCount).filter(function (s) { return stats.setCount[s] >= 2; }).length;
    sumEl.textContent = activeN + '/' + Object.keys(allSetNames).length + ' 激活';
  }

  // 本方案已涉及的套装 + 候选套装（按是否已穿排序）
  var involved = {};
  Object.keys(stats.setCount).forEach(function (s) { involved[s] = true; });
  var allSets = [];
  D.items.forEach(function (it) { if (it.set && allSets.indexOf(it.set) < 0) allSets.push(it.set); });
  allSets.sort(function (a, b) {
    var aOn = involved[a] ? 1 : 0, bOn = involved[b] ? 1 : 0;
    if (aOn !== bOn) return bOn - aOn;
    return a.localeCompare(b, 'zh');
  });

  if (!allSets.length) { panel.appendChild(el('div', 'muted', '数据中未收录套装。')); return; }
  allSets.forEach(function (setName) {
    var c = stats.setCount[setName] || 0;
    var total = setTotalPieces(setName);
    var active2 = c >= 2, active4 = c >= 4;
    var status, cls;
    if (active4) { status = '已激活 4 件套'; cls = 'on4'; }
    else if (active2) { status = '已激活 2 件套'; cls = 'on2'; }
    else if (c === 1) { status = '差 1 件激活 2 件套'; cls = 'near'; }
    else { status = '未激活'; cls = 'off'; }
    var item = el('div', 'set-item' + (active4 ? ' active-4' : (active2 ? ' active-2' : (c === 1 ? ' near' : ''))) + (involved[setName] ? '' : ''));
    item.dataset.setName = setName;
    item.title = '点击查看套装「' + setName + '」的全部部件';
    var name = el('span', 'set-name', setName);
    if (!involved[setName]) name.classList.add('muted');
    item.appendChild(name);
    item.appendChild(el('span', 'set-count', c + ' / ' + total + ' 件'));
    item.appendChild(el('span', 'set-status ' + cls, status));
    panel.appendChild(item);
  });
}

// 宝石 / 附魔 / 制造业（M7）
function renderGemEnchantCraft() {
  var p = currentPlan();

  // 宝石：按已装备装备的 sockets 提供登记入口
  var gem = $('gemPanel'); clear(gem);
  var socketTotal = 0;
  var gemSlots = []; // [{slotKey, index, itemId}]
  if (p) {
    SLOTS.forEach(function (sl) {
      for (var i = 0; i < sl.count; i++) {
        var key = sl.key + '_' + i;
        var it = getItem(p.slots[key]);
        if (it && it.sockets > 0) {
          socketTotal += it.sockets;
          for (var g = 0; g < it.sockets; g++) gemSlots.push({ slotKey: key, index: g, itemId: it.id });
        }
      }
    });
  }
  gem.appendChild(el('span', 'gem-chip', '宝石槽 ' + socketTotal + ' 个'));
  var registered = 0, byStat = {};
  if (p) {
    Object.keys(p.gems).forEach(function (k) {
      var g = p.gems[k];
      if (g && g.stat) { registered++; byStat[g.stat] = (byStat[g.stat] || 0) + 1; }
    });
  }
  gem.appendChild(el('span', 'gem-chip', '已登记 ' + registered + ' 颗'));

  // 宝石登记入口：每个宝石槽提供属性偏好选择
  if (gemSlots.length) {
    var list = el('div', 'ench-grid');
    list.style.marginTop = '8px';
    gemSlots.forEach(function (gs) {
      var it = getItem(gs.itemId);
      var row = el('div', 'ench-row');
      var nm = el('span', 'en-name', (it ? it.name : '') + ' · 槽 ' + (gs.index + 1));
      nm.title = '该宝石槽的宝石属性偏好';
      row.appendChild(nm);
      var sel = document.createElement('select');
      sel.dataset.gemSlot = gs.slotKey + '@' + gs.index;
      var opt0 = el('option', '', '未选择'); opt0.value = ''; sel.appendChild(opt0);
      SUB_STATS.forEach(function (k) {
        var o = el('option', '', STAT_META[k].label);
        o.value = k;
        var cur = p && p.gems[gs.slotKey + '@' + gs.index];
        if (cur && cur.stat === k) o.selected = true;
        sel.appendChild(o);
      });
      row.appendChild(sel);
      list.appendChild(row);
    });
    gem.appendChild(list);
  } else {
    gem.appendChild(el('span', 'help-text', socketTotal === 0 ? '当前装备无宝石槽。' : '可在此为宝石槽登记属性偏好。'));
  }
  if (registered > 0) {
    Object.keys(byStat).forEach(function (k) {
      gem.appendChild(el('span', 'stat-pill ' + k, STAT_META[k].label + ' ×' + byStat[k]));
    });
  }
  gem.appendChild(el('span', 'help-text', '注：数据源未提供宝石属性数值，登记仅记录属性偏好，不凭空计入评分。'));

  // 附魔槽位（数据源提供 110 条附魔 ID，无属性数值，登记后不计入评分）
  var ench = $('enchantPanel'); clear(ench);
  var enchCovered = 0;
  ENCHANT_SLOTS.forEach(function (es) {
    var equipped = 0;
    if (p) SLOTS.forEach(function (sl) {
      if (sl.key !== es.k) return;
      for (var i = 0; i < sl.count; i++) if (p.slots[sl.key + '_' + i]) equipped++;
    });
    if (equipped > 0) enchCovered++;
    var row = el('div', 'ench-row' + (equipped > 0 ? ' covered' : ''));
    row.appendChild(el('span', 'en-name', es.n));
    var sel = document.createElement('select');
    sel.dataset.enchSlot = es.k;
    var opt0 = el('option', '', equipped > 0 ? '选择附魔' : '无装备'); opt0.value = ''; sel.appendChild(opt0);
    D.enchants.forEach(function (e) {
      var o = el('option', '', '附魔 #' + e.itemId);
      o.value = String(e.itemId);
      if (p && p.enchants[es.k] === String(e.itemId)) o.selected = true;
      sel.appendChild(o);
    });
    sel.disabled = equipped === 0;
    row.appendChild(sel);
    row.appendChild(el('span', 'en-state', equipped > 0 ? (p && p.enchants[es.k] ? '已登记' : '可附魔') : '未覆盖'));
    ench.appendChild(row);
  });
  ench.appendChild(el('span', 'help-text', '注：数据源仅提供附魔 ID，未提供属性数值，登记后不凭空计入评分。'));
  var gemSumEl = $('gemSummary');
  if (gemSumEl) gemSumEl.textContent = '附魔 ' + enchCovered + '/' + ENCHANT_SLOTS.length + ' 覆盖';

  // 制造业
  var craft = $('craftPanel'); clear(craft);
  var craftedCount = D.items.filter(function (it) { return it.crafted; }).length;
  craft.appendChild(el('div', 'help-text', '数据库中 ' + craftedCount + ' 件装备标记为可制造（crafted=true）。'));
  if (craftedCount === 0) {
    craft.appendChild(el('div', 'help-text', '当前数据集未包含可制造装备；装备卡片与候选列表会为可制造装备显示「可制造」标签。'));
  }
  craft.appendChild(el('div', 'help-text', '可制造装备可填入对应槽位，与来源筛选联动。'));
}

/* ==========================================================================
 * 7. 渲染：侧栏（升级轨道，仅展示） + 筛选面板（属性 / 来源 / 更多 / 结果）
 * ========================================================================*/
// 来源标签：显示装备数，选中高亮，可单点取消（C4）
function renderSourceFilters() {
  var box = $('sourceFilters'); if (!box) return;
  clear(box);
  SOURCES.forEach(function (s) {
    var n = D.items.filter(function (it) { return it.sourceType === s.id; }).length;
    var on = filters.sources.indexOf(s.id) >= 0;
    var tag = el('button', 'source-tag ' + s.cls + (on ? ' on' : ''), '');
    tag.type = 'button';
    tag.dataset.src = s.id;
    tag.appendChild(el('span', '', s.name));
    tag.appendChild(el('span', 'st-count', ' ' + n + ' 件'));
    // 选中态加勾选标记，避免与未选中混淆
    if (on) tag.insertBefore(el('span', 'st-check', '✓'), tag.firstChild);
    box.appendChild(tag);
  });
  // 明确告知当前是「全部来源」还是「已多选来源」
  var hint = $('sourceFilterHint');
  if (hint) {
    if (!filters.sources.length) {
      hint.textContent = '可多选 · 当前显示全部来源';
      hint.classList.remove('has-pick');
    } else {
      var picked = SOURCES.filter(function (s) { return filters.sources.indexOf(s.id) >= 0; })
        .map(function (s) { return s.name; });
      hint.textContent = '已选 ' + picked.length + ' 个：' + picked.join(' + ');
      hint.classList.add('has-pick');
    }
  }
}
function renderSideTracks() {
  var box = $('sideTrackViz'); clear(box);
  var p = currentPlan();
  var equippedIlvls = [];
  if (p) SLOTS.forEach(function (sl) {
    for (var i = 0; i < sl.count; i++) {
      var it = getItem(p.slots[sl.key + '_' + i]);
      if (it) equippedIlvls.push(it.ilvl);
    }
  });
  var maxRank = 0;
  D.tracks.forEach(function (t) { t.ranks.forEach(function (r) { if (r > maxRank) maxRank = r; }); });
  D.tracks.forEach(function (t) {
    var row = el('div', 'track-row');

    // 第一行：色点 + 轨道名 + 装等区间
    var head = el('div', 'tr-head');
    var name = el('span', 'tr-name');
    var dot = el('span', 'tr-dot', '');
    dot.style.background = TRACK_COLOR[t.id];
    name.appendChild(dot);
    name.appendChild(el('span', '', t.name));
    head.appendChild(name);
    head.appendChild(el('span', 'tr-range', t.ranks[0] + '–' + t.ranks[t.ranks.length - 1]));
    row.appendChild(head);

    // 第二行：6 段刻度条，命中方案装等的段高亮，悬停显示档位
    var bar = el('div', 'track-bar');
    t.ranks.forEach(function (r) {
      var seg = el('div', 'track-seg' + (equippedIlvls.indexOf(r) >= 0 ? ' has-plan' : ''));
      seg.style.setProperty('--tc', TRACK_COLOR[t.id]);
      seg.dataset.track = t.id;
      seg.dataset.rank = r;
      seg.style.cursor = 'pointer';
      seg.title = t.name + ' · 装等 ' + r + (equippedIlvls.indexOf(r) >= 0 ? '（方案已选）' : '');
      bar.appendChild(seg);
    });
    row.appendChild(bar);
    box.appendChild(row);
  });
}
// 套装下拉：仅列出当前候选池中存在的套装，避免"选了必空"的无效选项（C5）
function renderSetFilterOptions() {
  var sel = $('setFilterSel'); if (!sel) return;
  var cur = sel.value;
  clear(sel);
  var empty = el('option', '', '全部套装');
  empty.value = '';
  sel.appendChild(empty);
  // 候选池 = 当前专精下所有装备；列出其中出现的套装
  var p = currentPlan();
  var pool = poolForSpec(p ? p.specId : '');
  var sets = [];
  pool.forEach(function (it) { if (it.set && sets.indexOf(it.set) < 0) sets.push(it.set); });
  sets.sort(function (a, b) { return a.localeCompare(b, 'zh'); });
  sets.forEach(function (s) {
    var o = el('option', '', s);
    o.value = s; sel.appendChild(o);
  });
  // 当前选中的套装若不在候选池，回退为空，避免死选项
  if (cur && sets.indexOf(cur) < 0) cur = '';
  sel.value = cur;
  filters.set = cur;
}

/* ==========================================================================
 * 8. 渲染：方案管理视图（M1）
 * ========================================================================*/
function renderPlansView() {
  var grid = $('planGrid'); clear(grid);
  $('planCountLabel').textContent = plans.length + ' 个方案';
  $('planCapacityNote').textContent = '本地存储（localStorage）持久化，最多可保存 ' + PLAN_CAPACITY + ' 个方案，刷新与关闭浏览器后不丢失。';
  if (!plans.length) {
    grid.appendChild(el('div', 'empty-state',
      '暂无方案').appendChild(el('div', 'es-title', '还没有保存任何方案')).parentNode);
    var es = grid.lastChild;
    es.appendChild(el('div', 'help-text', '点击右上角「＋ 新建」创建第一个方案。'));
    return;
  }
  // 收藏方案置顶，其余保持原有顺序
  var ordered = plans.slice().sort(function (a, b) {
    var fa = a.favorite ? 1 : 0, fb = b.favorite ? 1 : 0;
    return fb - fa;
  });
  ordered.forEach(function (p) {
    var stats = planStats(p.slots);
    var score = computeScore(p, stats);
    var card = el('div', 'plan-card' + (p.id === currentId ? ' current' : '') + (p.favorite ? ' is-fav' : ''));
    var head = el('div', 'pc-head');
    var nameWrap = el('div', 'pc-name');
    var nameBtn = el('button', '', p.name + (p.dirty ? ' *' : ''));
    nameBtn.dataset.renameId = p.id;
    nameWrap.appendChild(nameBtn);
    head.appendChild(nameWrap);
    if (p.id === currentId) head.appendChild(el('span', 'badge info', '当前'));
    if (p.dirty) head.appendChild(el('span', 'badge dirty', '已修改'));
    card.appendChild(head);

    var pstats = el('div', 'pc-stats');
    pstats.appendChild(el('span', '', '专精：<b>' + (p.specId && D.specMap[p.specId] ? D.specMap[p.specId] : '未选') + '</b>'));
    pstats.appendChild(el('span', '', '装等：<b>' + (stats.count ? Math.round(stats.avgIlvl) : '—') + '</b>'));
    pstats.appendChild(el('span', '', '评分：<b>' + score.total + '</b>'));
    card.appendChild(pstats);

    var dt = new Date(p.updatedAt || p.createdAt);
    card.appendChild(el('div', 'help-text', '更新：' + (isNaN(dt) ? '—' : dt.toLocaleString('zh-CN')) + ' · 已装备 ' + stats.count + '/' + TOTAL_SLOTS + ' 件'));

    var actions = el('div', 'pc-actions');
    var cur = p.id === currentId;
    // 收藏（星标）：标记常用方案并置顶
    var fav = el('button', 'small fav-btn' + (p.favorite ? ' on' : ''), p.favorite ? '★ 已收藏' : '☆ 收藏');
    fav.dataset.favId = p.id;
    fav.title = p.favorite ? '取消收藏' : '收藏并置顶';
    actions.appendChild(fav);
    var openBtn = el('button', 'small', cur ? '打开' : '切换到此方案');
    openBtn.dataset.openId = p.id;
    actions.appendChild(openBtn);
    var cp = el('button', 'small', '复制');
    cp.dataset.copyId = p.id;
    actions.appendChild(cp);
    var cmp = el('button', 'small', '对比');
    cmp.dataset.cmpId = p.id;
    actions.appendChild(cmp);
    var sh = el('button', 'small', '分享');
    sh.dataset.shareId = p.id;
    actions.appendChild(sh);
    var del = el('button', 'small danger', '删除');
    del.dataset.delId = p.id;
    actions.appendChild(del);
    card.appendChild(actions);
    grid.appendChild(card);
  });
}

/* ==========================================================================
 * 9. 渲染：方案对比视图（M9）
 * ========================================================================*/
function renderCompareOptions() {
  [['A', 'cmpSelectA'], ['B', 'cmpSelectB']].forEach(function (pair) {
    var sel = $(pair[1]);
    var prev = sel.value;
    clear(sel);
    if (!plans.length) { var noPlanOpt = el('option', '', '（无方案）'); noPlanOpt.value=''; sel.appendChild(noPlanOpt); sel.disabled = true; return; }
    sel.disabled = false;
    plans.forEach(function (p) {
      var o = el('option', '', p.name);
      o.value = p.id; sel.appendChild(o);
    });
    if (prev && getPlan(prev)) sel.value = prev;
  });
}
function renderCompare() {
  renderCompareOptions();
  var aId = $('cmpSelectA').value, bId = $('cmpSelectB').value;
  var body = $('compareBody'); clear(body);
  if (!aId || !bId) {
    body.appendChild(el('div', 'empty-state', '请选择两个方案进行对比。'));
    return;
  }
  var A = getPlan(aId), B = getPlan(bId);
  if (!A || !B) { body.appendChild(el('div', 'empty-state', '方案数据异常，无法对比。')); return; }
  var sa = planStats(A.slots), sb = planStats(B.slots);
  var scoreA = computeScore(A, sa), scoreB = computeScore(B, sb);

  // 评分对比条
  var bar = el('div', 'compare-scorebar');
  bar.appendChild(scoreBox('方案 A', scoreA.total, 'var(--accent)'));
  var diff = scoreA.total - scoreB.total;
  var dcls = diff > 0 ? 'a-win' : (diff < 0 ? 'b-win' : 'tie');
  var dtext = diff > 0 ? 'A 高 ' + diff : (diff < 0 ? 'B 高 ' + (-diff) : '持平');
  var dEl = el('div', 'compare-diff ' + dcls, dtext);
  bar.appendChild(dEl);
  bar.appendChild(scoreBox('方案 B', scoreB.total, 'var(--danger)'));
  body.appendChild(bar);

  // 属性对比表
  var tbl = el('table', 'cmp-table');
  var thead = el('tr');
  thead.appendChild(el('th', 'rowlabel', '属性'));
  thead.appendChild(el('th', '', '方案 A'));
  thead.appendChild(el('th', '', '方案 B'));
  thead.appendChild(el('th', '', '差异'));
  tbl.appendChild(thead);
  var rows = [
    ['主属性', sa.sum.primary, sb.sum.primary],
    ['耐力', sa.sum.stamina, sb.sum.stamina],
    ['暴击', sa.sum.crit, sb.sum.crit],
    ['急速', sa.sum.haste, sb.sum.haste],
    ['精通', sa.sum.mastery, sb.sum.mastery],
    ['全能', sa.sum.versatility, sb.sum.versatility],
    ['平均装等', Math.round(sa.avgIlvl), Math.round(sb.avgIlvl)],
  ];
  rows.forEach(function (r) {
    var tr = el('tr');
    tr.appendChild(el('td', 'rowlabel', r[0]));
    tr.appendChild(el('td', 'num', fmt(r[1])));
    tr.appendChild(el('td', 'num', fmt(r[2])));
    var dd = r[1] - r[2];
    var td = el('td', 'num');
    if (dd > 0) { td.className = 'num diff-a'; td.textContent = 'A +' + fmt(dd); }
    else if (dd < 0) { td.className = 'num diff-b'; td.textContent = 'B +' + fmt(-dd); }
    else { td.className = 'num muted'; td.textContent = '相同'; }
    tr.appendChild(td);
    tbl.appendChild(tr);
  });
  body.appendChild(el('h3', '', '属性对比'));
  body.appendChild(tbl);

  // 槽位对比：A / B 各列独立构建节点（DOM 节点只能移动不能共享，
  // 若把同一个 pair 先后 append 到两列，节点会从 A 列被搬到 B 列，导致 A 列恒空）
  body.appendChild(el('h3', '', '槽位对比'));
  var slotsWrap = el('div', 'cmp-slots');
  var colA = el('div', 'cmp-slot-col'); colA.appendChild(el('h4', '', '方案 A'));
  var colB = el('div', 'cmp-slot-col b'); colB.appendChild(el('h4', '', '方案 B'));
  SLOTS.forEach(function (sl) {
    for (var i = 0; i < sl.count; i++) {
      var key = sl.key + '_' + i;
      var ia = getItem(A.slots[key]), ib = getItem(B.slots[key]);
      var diffSlot = (String(ia && ia.id) !== String(ib && ib.id));
      // A 列、B 列各创建独立的 pair 与 slotBox
      var pairA = el('div', 'cmp-slot-pair');
      pairA.appendChild(slotBox(ia, sl.name, diffSlot));
      var pairB = el('div', 'cmp-slot-pair');
      pairB.appendChild(slotBox(ib, sl.name, diffSlot));
      colA.appendChild(pairA);
      colB.appendChild(pairB);
    }
  });
  slotsWrap.appendChild(colA);
  slotsWrap.appendChild(colB);
  body.appendChild(slotsWrap);

  // 套装对比
  body.appendChild(el('h3', '', '套装激活对比'));
  var setTbl = el('table', 'cmp-table');
  var sh = el('tr');
  sh.appendChild(el('th', 'rowlabel', '套装'));
  sh.appendChild(el('th', '', '方案 A'));
  sh.appendChild(el('th', '', '方案 B'));
  setTbl.appendChild(sh);
  var allSets = [];
  D.items.forEach(function (it) { if (it.set && allSets.indexOf(it.set) < 0) allSets.push(it.set); });
  allSets.forEach(function (s) {
    var ca = sa.setCount[s] || 0, cb = sb.setCount[s] || 0;
    var tr = el('tr');
    tr.appendChild(el('td', 'rowlabel', s));
    tr.appendChild(el('td', '', ca + ' 件' + (ca >= 2 ? ' · 已激活' : '')));
    tr.appendChild(el('td', '', cb + ' 件' + (cb >= 2 ? ' · 已激活' : '')));
    setTbl.appendChild(tr);
  });
  if (!allSets.length) setTbl.appendChild(el('tr', '', el('td', 'muted', '数据中未收录套装')));
  body.appendChild(setTbl);

  // 差异 Top 项
  body.appendChild(el('h3', '', '差异要点'));
  var tops = [];
  if (sa.sum.primary !== sb.sum.primary) tops.push('主属性 ' + (sa.sum.primary > sb.sum.primary ? 'A 高 ' : 'B 高 ') + fmt(Math.abs(sa.sum.primary - sb.sum.primary)));
  SUB_STATS.forEach(function (k) {
    if (sa.sum[k] !== sb.sum[k]) tops.push(STAT_META[k].label + ' ' + (sa.sum[k] > sb.sum[k] ? 'A 高 ' : 'B 高 ') + fmt(Math.abs(sa.sum[k] - sb.sum[k])));
  });
  var topEl = tops.length ? el('ul', 'checklist') : el('div', 'muted', '两套方案属性一致，无显著差异。');
  tops.forEach(function (t) { topEl.appendChild(el('li', '', el('span', 'check-icon ok', '•'), t)); });
  body.appendChild(topEl);
}
function scoreBox(label, num, color) {
  var b = el('div', 'cs-box');
  b.appendChild(el('div', 'cs-label', label));
  var n = el('div', 'cs-num', num);
  n.style.color = color;
  b.appendChild(n);
  return b;
}
function slotBox(it, label, diff) {
  var box = el('div', 'cmp-slot-box' + (diff ? ' diff' : '') + (it ? '' : ' empty'));
  if (it) {
    box.appendChild(el('div', '', label + '：' + it.name));
    box.appendChild(el('div', 'help-text', '装等 ' + it.ilvl + ' · ' + (SOURCE_LABEL[it.sourceType] || it.sourceType) + (it.set ? ' · ' + it.set : '')));
  } else {
    box.textContent = label + '：未装备';
  }
  return box;
}

/* ==========================================================================
 * 10. 渲染：数据说明视图（M10）
 * ========================================================================*/
function renderDataView() {
  var ov = $('dataOverview'); clear(ov);
  var entries = [
    ['版本', D.meta.patch + ' · ' + D.meta.season + '（Season ' + D.meta.seasonNum + '）'],
    ['构建号', D.meta.build],
    ['数据更新日期', D.meta.updated],
    ['装备总数', D.counts.items + ' 件'],
    ['团本 / 大秘境', D.counts.raids + ' 个 / ' + D.counts.dungeons + ' 个'],
    ['升级轨道', D.counts.tracks + ' 条'],
    ['套装', D.counts.sets + ' 套'],
    ['附魔', D.counts.enchants + ' 条'],
    ['副属性系数', '暴击 ' + D.meta.ratingPerPercent.crit + ' / 急速 ' + D.meta.ratingPerPercent.haste + ' / 精通 ' + D.meta.ratingPerPercent.mastery + ' / 全能 ' + D.meta.ratingPerPercent.versatility],
    ['装等口径', '统一采用 KeystoneLoot 神话轨道最高装等 334'],
  ];
  entries.forEach(function (e) {
    var li = el('li');
    li.appendChild(el('span', 'il-key', e[0]));
    li.appendChild(el('span', 'il-val', e[1]));
    ov.appendChild(li);
  });
  $('dataNote').textContent = D.meta.note;

  var sp = $('sourceSplit'); clear(sp);
  var split = [
    ['KeystoneLoot', '装备清单、装等口径、升级轨道、掉落表、专精适配（items.lua / raids.lua / dungeons.lua / upgrade_tracks.lua / catalyst.lua / enchants.lua）'],
    ['MythicDrake', '装等 / 属性 / 槽位 / 品质 / 来源（至暗之夜第 2 赛季快照）'],
    ['damijing', '每件装备的中文名、基础装等、主属性、耐力、四条副属性与掉落 boss'],
    ['Icy Veins', '金多赞兑换装备的「护甲类型 × 槽位 → 副属性组合」权威规则'],
  ];
  split.forEach(function (e) {
    var li = el('li');
    li.appendChild(el('span', 'il-key', e[0]));
    li.appendChild(el('span', 'il-val', e[1]));
    sp.appendChild(li);
  });

  var db = $('dataBounds'); clear(db);
  db.appendChild(diagCard('info', '装等口径统一 334', '所有装备装等统一采用 KeystoneLoot 神话轨道最高装等 334，不采用 MythicDrake 快照中的 344 等数值（口径不一致）。金多赞迷宫兑换装备同样按神话轨道最高 334 记录。'));
  db.appendChild(diagCard('warn', '金多赞 29 件属性数值未公开', '金多赞迷宫 29 件装备的属性数值全网未公开，已按 Icy Veins 权威规则标注副属性组合（不含数值），未做任何编造。数据中该部分条目以「副属性组合已标注，数值未公开」显式标注。'));
  db.appendChild(diagCard('info', '触发属性不做精确模拟', '饰品触发属性（statCombo / triggerStats）仅作「是否携带触发词条」提示，不模拟 RPPM 触发概率，不给出编造的精确数值。'));
  db.appendChild(diagCard('info', '制造业装备覆盖 ' + D.items.filter(function (it) { return it.sourceType === 'crafted'; }).length + ' 件（已核实）',
    '通过潮汐火花（Spark of Tides）配方清单核实 15 件制造业装备并单独归类；另有 15 件同系列配方（如以太流明腕带、奥纹护腕）公开数据库只提供基础品级属性（物品等级 197），与本工具统一的 334 口径不可直接比较，暂未收录，避免给出误导性的属性对比。'));
  db.appendChild(diagCard('info', '地下堡仅收录金多赞神话装备',
    '按要求，地下堡来源只保留金多赞迷宫瓦杜兑换的神话轨道装备（38 件，已归类为「金多赞迷宫」），不收录其他地下堡层级奖励。'));
  db.appendChild(diagCard('warn', '梦魇狩猎装备未收录',
    '梦魇狩猎宝箱装备在本赛季为可选来源，按要求不纳入本工具；如需可后续单独补充。'));
  db.appendChild(diagCard('info', '装绑 / 战团绑定已标注',
    '按装备绑定方式标注「装绑（装备后绑定）」与「战团绑定」。团本中通过战团绑定或装绑产出的装备仍需按团本归类，绑定只是获取后的交易属性，不等于来源。'));
  db.appendChild(diagCard('info', '宝石 / 附魔数值未在数据源中提供', '数据源仅提供附魔 ID 清单与装备宝石槽数量，未提供宝石、附魔的具体属性数值。方案中宝石、附魔可登记与管理，但其属性贡献不做无依据的精确化，避免误导。'));

  var sc = $('sourceCards'); clear(sc);
  SOURCES.forEach(function (s) {
    var n = D.items.filter(function (it) { return it.sourceType === s.id; }).length;
    var card = el('div', 'source-card ' + s.id);
    var h = el('h4');
    h.appendChild(el('span', '', s.name));
    var cnt = el('span', 'sc-count', n + ' 件');
    h.appendChild(cnt);
    card.appendChild(h);
    card.appendChild(el('p', '', sourceDesc(s.id)));
    card.dataset.source = s.id;
    sc.appendChild(card);
  });

  // 团本清单
  var rl = $('raidList'); clear(rl);
  D.raids.forEach(function (r) {
    var div = el('div', '');
    div.style.marginBottom = '12px';
    var b = el('b', '', r.name);
    b.style.fontSize = '14px';
    div.appendChild(b);
    r.bosses.forEach(function (boss) {
      var bl = el('div', 'help-text');
      bl.style.marginLeft = '16px'; bl.style.marginTop = '3px';
      bl.textContent = '· ' + boss.name + '（' + boss.items.length + ' 件掉落）';
      div.appendChild(bl);
    });
    rl.appendChild(div);
  });

  // 大秘境清单
  var dl = $('dungeonList'); clear(dl);
  D.dungeons.forEach(function (d) {
    var div = el('div', '');
    div.style.marginBottom = '6px';
    div.appendChild(el('b', '', d.name));
    div.appendChild(el('span', 'muted help-text', '（' + d.loot.length + ' 件掉落）'));
    dl.appendChild(div);
  });

  // 附魔清单
  var el2 = $('enchantList'); clear(el2);
  D.enchants.forEach(function (e) {
    var div = el('div', 'dump-item', '附魔 #' + e.itemId + '（ID ' + e.id + '）');
    el2.appendChild(div);
  });
}
function sourceDesc(id) {
  return {
    raid: '含随机 / 普通 / 英雄 / 神话难度，含巢穴与单首领。',
    mplus: '8 个大秘境的掉落装备。',
    catalyst: '化生台套装物品（65 件）。',
    labyrinth: '9 房间、难度 1–11；瓦杜用神话灵魂残片兑换 Myth 2/6 装备，另有 5 级珍玩与手部附魔。',
    crafted: '使用潮汐火花（Spark of Tides）经专业制造的装备，基础装等 292–305，可用纹章与晋升毒液石继续提升；可按需选择部位与副属性。',
    pvp: '烈毒候选者与烈毒角斗士装备，来自 PvP 赛季奖励与征服点兑换。',
    other: '非赛季主线的少量装备：奥杜尔时光漫游、暗月马戏团、地下堡饰品等，已在明细中标注具体出处。',
  }[id] || '';
}

/* ==========================================================================
 * 11. 装备详情弹层（M2）
 * ========================================================================*/
var modalTrack = 'myth';
var lastModalId = null;
function openItemModal(id) {
  var it = getItem(id);
  if (!it) return;
  lastModalId = id;
  modalTrack = 'myth';
  $('modalTitle').textContent = it.name;
  var sub = $('modalSub'); clear(sub);
  sub.appendChild(el('span', 'badge ' + 'quality', QUALITY_LABEL[it.quality] || it.quality));
  sub.appendChild(el('span', 'badge', '装等 ' + it.ilvl));
  sub.appendChild(el('span', 'badge ' + 'src-' + it.sourceType, SOURCE_LABEL[it.sourceType] || it.sourceType));
  sub.appendChild(el('span', 'badge', it.slot ? slotName(it.slot) : ''));
  if (it.set) sub.appendChild(el('span', 'badge set', it.set));
  renderModalBody(it);
  $('itemModal').classList.add('open');
}
function renderModalBody(it) {
  var body = $('modalBody'); clear(body);
  body.onclick = null; // 清除套装/来源弹层遗留的委托处理器，避免误触发

  // 轨道档位切换（数据源按神话轨道最高装等记录，其余轨道数值未区分）
  body.appendChild(el('h4', '', '升级轨道档位'));
  var seg = el('div', 'track-seg');
  D.tracks.forEach(function (t) {
    var b = el('button', 'small' + (modalTrack === t.id ? ' on' : ''), t.name);
    b.dataset.trackSeg = t.id;
    seg.appendChild(b);
  });
  body.appendChild(seg);
  var trackInfo = D.tracks.filter(function (t) { return t.id === modalTrack; })[0] || D.tracks[0];
  var rank = trackInfo && trackInfo.ranks.indexOf(it.ilvl) >= 0 ? it.ilvl : (trackInfo ? trackInfo.ranks[trackInfo.ranks.length - 1] : it.ilvl);
  body.appendChild(el('p', 'note',
    '该装备装等 ' + it.ilvl + '，位于「' + (trackInfo ? trackInfo.name : '神话') + '」轨道最高档（' + rank + '）。数据源按神话轨道最高装等 334 记录，各轨道属性数值未在数据中区分。'));

  // 属性
  body.appendChild(el('h4', '', '装备属性'));
  var st = it.stats || {};
  var list = el('div', 'attr-list');
  [['primary', st.primary], ['stamina', st.stamina]].forEach(function (r) {
    list.appendChild(attrRow(STAT_META[r[0]].label, r[1] || 0, null, null, r[0]));
  });
  SUB_STATS.forEach(function (k) {
    list.appendChild(attrRow(STAT_META[k].label, st[k] || 0, D.meta.ratingPerPercent[k], D.meta.dr[k], k));
  });
  body.appendChild(list);

  // 触发属性
  if (it.triggerStats) {
    body.appendChild(el('h4', '', '触发属性'));
    var ts = el('div', 'stat-pills');
    Object.keys(it.triggerStats).forEach(function (k) {
      ts.appendChild(el('span', 'stat-pill trigger', (STAT_META[k] ? STAT_META[k].label : k) + ' ' + it.triggerStats[k]));
    });
    body.appendChild(ts);
    body.appendChild(el('p', 'note', '触发属性为 Equip 触发效果，非常驻；数据源未提供触发概率，不做精确模拟。'));
  }

  // 副属性组合 / 宝石槽 / 制造
  body.appendChild(el('h4', '', '其他信息'));
  var info = el('ul', 'info-list');
  var combo = comboText(it);
  info.appendChild(infoRow('副属性组合', combo || '无'));
  info.appendChild(infoRow('宝石槽', (it.sockets || 0) + ' 个'));
  info.appendChild(infoRow('可制造', it.crafted ? '是' : '否'));
  var BIND_ZH = { boe: '装备后绑定', warband: '装备后战团绑定', bop: '拾取后绑定', unknown: '未标注' };
  info.appendChild(infoRow('绑定', BIND_ZH[it.binding || 'unknown'] || '未标注'));
  info.appendChild(infoRow('来源明细', esc(it.sourceDetail || '未标注来源')));
  info.appendChild(infoRow('掉落', esc(it.drop || '未标注')));
  if (it.ilvlNote) info.appendChild(infoRow('数据备注', esc(it.ilvlNote)));
  body.appendChild(info);

  // 来源链接（L4 佐证，始终可见）
  body.appendChild(el('h4', '', '数据来源链接'));
  var links = el('div', 'src-links');
  if (it.wowhead) {
    var a1 = el('a', '', 'Wowhead 核对');
    a1.href = it.wowhead; a1.target = '_blank'; a1.rel = 'noopener';
    links.appendChild(a1);
  }
  if (it.damijing) {
    var a2 = el('a', '', 'damijing 核对');
    a2.href = it.damijing; a2.target = '_blank'; a2.rel = 'noopener';
    links.appendChild(a2);
  }
  body.appendChild(links);
}
function infoRow(k, v) {
  var li = el('li');
  li.appendChild(el('span', 'il-key', k));
  li.appendChild(el('span', 'il-val', v));
  return li;
}
function slotName(key) {
  for (var i = 0; i < SLOTS.length; i++) if (SLOTS[i].key === key) return SLOTS[i].name;
  return key;
}
function closeItemModal() { $('itemModal').classList.remove('open'); }

/* ==========================================================================
 * 12. 弹窗：确认 / 表单
 * ========================================================================*/
var confirmCb = null;
function showConfirm(title, text, okText, cb) {
  $('confirmTitle').textContent = title;
  $('confirmText').textContent = text;
  $('confirmOk').textContent = okText || '确认';
  confirmCb = cb;
  $('confirmModal').classList.add('open');
}
function closeConfirm() { $('confirmModal').classList.remove('open'); confirmCb = null; }

var formCb = null;
function openForm(title, fields, values, cb) {
  $('formTitle').textContent = title;
  var grid = $('formGrid'); clear(grid);
  fields.forEach(function (f) {
    var lab = el('label');
    lab.appendChild(el('span', '', f.label));
    var input;
    if (f.type === 'select') {
      input = document.createElement('select');
      f.options.forEach(function (o) {
        var opt = el('option', '', o.label);
        opt.value = o.value;
        if (String(o.value) === String(values[f.name])) opt.selected = true;
        input.appendChild(opt);
      });
    } else {
      input = document.createElement('input');
      input.type = f.type || 'text';
      input.value = values[f.name] || '';
      if (f.placeholder) input.placeholder = f.placeholder;
    }
    input.dataset.field = f.name;
    // 职业 / 专精字段旁显示真实图标，原生 select 仍负责键盘选择
    if (f.name === 'classId' || f.name === 'specId') {
      var preview = el('img', 'form-icon-preview');
      var val = values[f.name];
      var labelName = f.name === 'classId' ? (D.classMap[val] || '') : (D.specMap[val] || '');
      preview.src = f.name === 'classId' ? classIconUrl(labelName) : specIconUrl(labelName);
      preview.alt = labelName;
      preview.onerror = function(){this.style.display='none'};
      lab.classList.add('icon-field');
      lab.appendChild(input);
      lab.insertBefore(preview, input);
      input.addEventListener('change', function(){
        var name = this.dataset.field === 'classId' ? (D.classMap[this.value] || '') : (D.specMap[this.value] || '');
        preview.src = this.dataset.field === 'classId' ? classIconUrl(name) : specIconUrl(name);
        preview.style.display = name ? '' : 'none';
      });
    }
    if (!lab.contains(input)) lab.appendChild(input);
    grid.appendChild(lab);
  });
  formCb = cb;
  $('formModal').classList.add('open');
}
function closeForm() { $('formModal').classList.remove('open'); formCb = null; }
function readForm() {
  var out = {};
  var nodes = $('formGrid').querySelectorAll('[data-field]');
  nodes.forEach(function (n) { out[n.dataset.field] = n.value; });
  return out;
}

/* ==========================================================================
 * 13. 操作：方案 CRUD / 装配 / 宝石附魔
 * ========================================================================*/
var activeSlot = null;

function openItemPicker(slotKey) {
  activeSlot = slotKey;
  $('itemPicker').classList.remove('hidden');
  document.body.classList.add('picker-open'); // 浮层打开：遮罩 + 禁止背景滚动
  // 同步控件到当前筛选状态（E3：关闭再开筛选状态延续，不清空搜索框）
  syncFilterControls();
  if ($('setFilterSel')) $('setFilterSel').value = filters.set;
  $('itemSlotSel').value = slotKey ? slotKey.split('_')[0] : '';
  // 选中开关高亮态与筛选状态保持一致
  renderStatToggles();
  renderItemList();
}
function closeItemPicker() {
  activeSlot = null;
  $('itemPicker').classList.add('hidden');
  document.body.classList.remove('picker-open');
}

function equipItem(slotKey, itemId) {
  var p = currentPlan();
  if (!p) { toast('请先创建方案', 'err'); return; }
  // 记录换装前的套装激活状态（M6：换装时实时重算并提示激活变化）
  var setBefore = setActivationMap(p.slots);
  p.slots[slotKey] = String(itemId);
  p.dirty = true;
  renderAll();
  var it = getItem(itemId);
  var changes = setActivationChanges(setBefore, p.slots);
  if (changes.length) {
    toast('已装备：' + (it ? it.name : '') + '　套装激活变化：' + changes.join('；'), 'ok');
  } else {
    toast('已装备：' + (it ? it.name : ''), 'ok');
  }
}
// 计算方案当前的套装激活状态：{ setName: {count, active2, active4} }
function setActivationMap(slots) {
  var map = {};
  SLOTS.forEach(function (sl) {
    for (var i = 0; i < sl.count; i++) {
      var it = getItem(slots[sl.key + '_' + i]);
      if (!it || !it.set) continue;
      var e = map[it.set] || { count: 0, active2: false, active4: false };
      e.count++;
      map[it.set] = e;
    }
  });
  Object.keys(map).forEach(function (k) {
    map[k].active2 = map[k].count >= 2;
    map[k].active4 = map[k].count >= 4;
  });
  return map;
}
// 对比前后套装激活状态，返回变化描述数组（含新增激活与失效，覆盖装配与卸下两条路径）
function setActivationChanges(before, slots) {
  var after = setActivationMap(slots);
  var changes = [];
  // 遍历前后并集，确保"卸下导致某套装从激活掉到 0 件"也能被捕捉
  var allSets = Object.keys(before).concat(Object.keys(after)).filter(function (k, i, arr) {
    return arr.indexOf(k) === i;
  });
  allSets.forEach(function (set) {
    var b = before[set], a = after[set];
    // 仅判断激活状态，失效口径在装配与卸下路径保持一致
    if (!b) {
      // 新激活
      if (a.active4) changes.push('「' + set + '」激活 4 件套');
      else if (a.active2) changes.push('「' + set + '」激活 2 件套');
      return;
    }
    if (!a) {
      // 已全部卸下：按卸下前的激活状态报告失效
      if (b.active4) changes.push('「' + set + '」4 件套失效');
      else if (b.active2) changes.push('「' + set + '」2 件套失效');
      return;
    }
    if (!b.active2 && a.active2 && !a.active4) changes.push('「' + set + '」激活 2 件套');
    if (!b.active4 && a.active4) changes.push('「' + set + '」激活 4 件套');
    if (b.active2 && !a.active2) changes.push('「' + set + '」2 件套失效');
    if (b.active4 && !a.active4) changes.push('「' + set + '」4 件套失效');
  });
  return changes;
}
function unequipSlot(slotKey) {
  var p = currentPlan();
  if (!p) return;
  if (!p.slots[slotKey]) return;
  // 卸下前记录该槽位原有装备参与的套装激活状态（M6：卸下导致激活变化时提示，口径与装配路径一致）
  var setBefore = setActivationMap(p.slots);
  p.slots[slotKey] = null;
  p.dirty = true;
  renderAll();
  var changes = setActivationChanges(setBefore, p.slots);
  if (changes.length) {
    toast('已卸下该槽位装备　套装失效变化：' + changes.join('；'), 'ok');
  } else {
    toast('已卸下该槽位装备');
  }
}

function equipFromSuggest(id, slotKey) {
  var p = currentPlan();
  if (!p) return;
  // slotKey 现在是具体槽位键（如 head_0）：优先精确装配到该槽位（替换或补强，与建议收益计算一致）
  if (slotKey && p.slots[slotKey] !== undefined) {
    equipItem(slotKey, id);
    return;
  }
  // 兜底：按槽位类型找第一个空位，满则替换同类型第一个
  var sl = SLOTS.filter(function (s) { return s.key === slotKey; })[0];
  if (!sl) return;
  for (var i = 0; i < sl.count; i++) {
    if (!p.slots[sl.key + '_' + i]) { equipItem(sl.key + '_' + i, id); return; }
  }
  p.slots[sl.key + '_0'] = String(id);
  p.dirty = true;
  renderAll();
  toast('已应用建议：装备 ' + (getItem(id) ? getItem(id).name : ''));
}

function createPlanFlow() {
  var opts = [{ value: '', label: '请选择职业' }];
  Object.keys(D.classMap).sort(function (a, b) { return a - b; }).forEach(function (k) {
    opts.push({ value: k, label: D.classMap[k] });
  });
  var trackOpts = D.tracks.map(function (t) { return { value: t.id, label: t.name + '（' + t.ranks[t.ranks.length - 1] + '）' }; });
  openForm('新建方案', [
    { name: 'name', label: '方案名称', type: 'text', placeholder: '如：毕业配装 · 武器战' },
    { name: 'classId', label: '职业（必选）', type: 'select', options: opts },
    { name: 'specId', label: '专精 / 职责（必选）', type: 'select', options: [{ value: '', label: '先选择职业' }] },
    { name: 'targetTrack', label: '目标装等档位', type: 'select', options: trackOpts },
  ], { name: '新方案', classId: '', specId: '', targetTrack: D.tracks.length ? D.tracks[D.tracks.length - 1].id : '' }, function (vals) {
    if (!vals.classId) { toast('请先选择职业', 'err'); return false; }
    // 专精选项依赖职业，按职业名归一化后动态填充（与 syncSelectors 口径一致）
    var clsName = D.classMap[vals.classId];
    var clsNorm = clsName.replace(/(祭司|德鲁伊|法师|术士|武僧|恶魔猎手|死亡骑士|圣骑士|唤魔师)$/, '');
    var specOpts = [{ value: '', label: '请选择专精' }];
    Object.keys(D.specMap).forEach(function (k) {
      var sname = D.specMap[k];
      var scls = sname.split('·')[0];
      if (scls === clsName || scls === clsNorm) specOpts.push({ value: k, label: sname });
    });
    if (specOpts.length <= 1) { toast('该职业暂无专精数据', 'err'); return false; }
    // 第二步：显示职业（锁定）+ 专精（带选项），避免用户丢失已选职业
    openForm('新建方案 · 选择专精', [
      { name: 'name', label: '方案名称', type: 'text', placeholder: '如：毕业配装 · 武器战' },
      { name: 'classId', label: '职业（已选）', type: 'select', options: [{ value: vals.classId, label: clsName }] },
      { name: 'specId', label: '专精 / 职责（必选）', type: 'select', options: specOpts },
      { name: 'targetTrack', label: '目标装等档位', type: 'select', options: trackOpts },
    ], { name: vals.name || '新方案', classId: vals.classId, specId: '', targetTrack: vals.targetTrack }, function (vals2) {
      if (!vals2.specId) { toast('请先选择专精', 'err'); return false; }
      var plan = newPlan(vals2.name || '未命名方案', vals2.classId, vals2.specId, vals2.targetTrack);
      if (plans.length >= PLAN_CAPACITY) { toast('已达方案数量上限（' + PLAN_CAPACITY + ' 个）', 'err'); return false; }
      plans.unshift(plan);
      currentId = plan.id;
      persistPlans();
      // 同步顶部选择器
      state.classId = plan.classId; state.specId = plan.specId; state.targetTrack = plan.targetTrack;
      syncSelectors();
      renderAll();
      closeForm();
      toast('已新建方案「' + plan.name + '」', 'ok');
      return true;
    });
    return false; // 重新打开表单
  });
}

function renamePlan(id) {
  var p = getPlan(id);
  if (!p) return;
  openForm('重命名方案', [
    { name: 'name', label: '方案名称', type: 'text' },
  ], { name: p.name }, function (vals) {
    var n = (vals.name || '').trim();
    if (!n) { toast('方案名不能为空', 'err'); return false; }
    p.name = n; p.dirty = true;
    persistPlans(); renderAll(); closeForm();
    toast('已重命名', 'ok');
    return true;
  });
}
// 收藏切换：收藏方案在列表中置顶
function toggleFavorite(id) {
  var p = getPlan(id);
  if (!p) return;
  p.favorite = !p.favorite;
  p.dirty = true;
  persistPlans();
  renderAll();
  toast(p.favorite ? '已收藏「' + p.name + '」并置顶' : '已取消收藏「' + p.name + '」', 'ok');
}
function copyPlan(id) {
  var p = getPlan(id);
  if (!p) return;
  if (plans.length >= PLAN_CAPACITY) { toast('已达方案数量上限（' + PLAN_CAPACITY + ' 个）', 'err'); return; }
  var c = JSON.parse(JSON.stringify(p));
  c.id = uid('plan_');
  c.name = p.name + '（副本）';
  c.createdAt = Date.now(); c.updatedAt = Date.now();
  c.dirty = true;
  plans.unshift(c);
  persistPlans();
  // 不切换，避免打断当前工作
  renderAll();
  toast('已复制为「' + c.name + '」', 'ok');
}
function deletePlan(id) {
  var p = getPlan(id);
  if (!p) return;
  var stats = planStats(p.slots);
  var score = computeScore(p, stats);
  showConfirm('删除方案',
    '即将删除方案「' + p.name + '」。\n专精：' + (p.specId && D.specMap[p.specId] ? D.specMap[p.specId] : '未选') +
    '\n平均装等：' + (stats.count ? Math.round(stats.avgIlvl) : '—') +
    '\n评分：' + score.total +
    '\n此操作不可撤销。',
    '确认删除', function () {
      var idx = plans.findIndex(function (x) { return x.id === id; });
      if (idx >= 0) plans.splice(idx, 1);
      if (currentId === id) currentId = plans.length ? plans[0].id : null;
      persistPlans();
      renderAll();
      toast('已删除方案', 'ok');
    });
}

/* ==========================================================================
 * 14. 选择器同步（职业 / 专精 / 目标档位）
 * ========================================================================*/
var state = { classId: '', specId: '', targetTrack: '' };
function syncSelectors() {
  var p = currentPlan();
  if (!p) { state.classId = ''; state.specId = ''; state.targetTrack = ''; }
  else { state.classId = p.classId; state.specId = p.specId; state.targetTrack = p.targetTrack; }

  var classSel = $('classSel');
  clear(classSel);
  var classEmpty = el('option', '', '请选择职业'); classEmpty.value=''; classSel.appendChild(classEmpty);
  Object.keys(D.classMap).sort(function (a, b) { return a - b; }).forEach(function (k) {
    var o = el('option', '', D.classMap[k]);
    o.value = k; if (String(k) === String(state.classId)) o.selected = true;
    classSel.appendChild(o);
  });
  // 原生 select 不能渲染图片，旁侧放可视图标（选择仍由原 select 驱动）
  var classWrap = classSel.parentNode;
  var oldClassIcon = classWrap.querySelector('.select-icon-preview'); if (oldClassIcon) oldClassIcon.remove();
  if (state.classId && D.classMap[state.classId]) {
    var ci = el('img', 'select-icon-preview'); ci.src = classIconUrl(D.classMap[state.classId]); ci.alt = D.classMap[state.classId];
    ci.onerror = function(){this.remove()}; classWrap.insertBefore(ci, classSel);
  }

  var specSel = $('specSel');
  clear(specSel);
  var specEmpty = el('option', '', '全部专精'); specEmpty.value=''; specSel.appendChild(specEmpty);
  Object.keys(D.specMap).sort(function (a, b) { return a - b; }).forEach(function (k) {
    var sname = D.specMap[k];
    var cls = sname.split('·')[0];
    var cn = state.classId ? D.classMap[state.classId] : '';
    // 职业名归一化（萨满祭司 / 萨满）
    var cnNorm = cn ? cn.replace(/(祭司|德鲁伊|法师|术士|武僧|恶魔猎手|死亡骑士|圣骑士|唤魔师)$/, '') : '';
    if (!state.classId || cls === cn || cls === cnNorm) {
      var o = el('option', '', sname);
      o.value = k; if (String(k) === String(state.specId)) o.selected = true;
      specSel.appendChild(o);
    }
  });
  var specWrap = specSel.parentNode;
  var oldSpecIcon = specWrap.querySelector('.select-icon-preview'); if (oldSpecIcon) oldSpecIcon.remove();
  if (state.specId && D.specMap[state.specId]) {
    var si = el('img', 'select-icon-preview'); si.src = specIconUrl(D.specMap[state.specId]); si.alt = D.specMap[state.specId];
    si.onerror = function(){this.remove()}; specWrap.insertBefore(si, specSel);
  }

  var trackSel = $('targetTrackSel');
  clear(trackSel);
  D.tracks.forEach(function (t) {
    var o = el('option', '', t.name + '（' + t.ranks[0] + '–' + t.ranks[t.ranks.length - 1] + '）');
    o.value = t.id; if (t.id === state.targetTrack) o.selected = true;
    trackSel.appendChild(o);
  });
}

/* ==========================================================================
 * 15. 候选列表渲染（M4 · 重设计：结果反馈 + 排序 + 空态归因）
 * ========================================================================*/
function activeSlotType() { return activeSlot ? activeSlot.split('_')[0] : ''; }
function renderItemList() {
  var list = $('itemList'); if (!list) return;
  if (!activeSlot) return;
  buildSlotOptions(); // 筛选变化时实时刷新槽位可用性门控
  var slotKey = activeSlotType();
  var p = currentPlan();
  var all = poolForSpec(p ? p.specId : '');
  // 逐项试探，用于空态归因：记录移除每个条件后的结果数
  var items = all.filter(function (it) {
    if (it.slot !== slotKey) return false;
    return matchFilters(it, slotKey);
  });

  // 排序：装等↓ / 副属性组合数↓ / 名称；勾选某副属性时该属性装备前置（D6）
  items.sort(function (a, b) {
    if (filters.sort === 'name') return String(a.name).localeCompare(String(b.name), 'zh');
    if (filters.sort === 'stat') {
      // 副属性组合数↓，再按装等
      var cn = comboCount(b) - comboCount(a);
      if (cn !== 0) return cn;
      return b.ilvl - a.ilvl;
    }
    // 默认装等↓；勾选副属性时，命中该属性的装备优先
    if (filters.stats.length) {
      var sa = hitsAnyStat(a, filters.stats);
      var sb = hitsAnyStat(b, filters.stats);
      if (sa !== sb) return sa ? -1 : 1;
    }
    if (b.ilvl !== a.ilvl) return b.ilvl - a.ilvl;
    return String(a.name).localeCompare(String(b.name), 'zh');
  });

  // 结果反馈：命中数 + 生效条件数
  var enabledCount = countEnabledConditions();
  var countEl = $('pickerCount');
  clear(countEl);
  countEl.appendChild(el('span', '', '命中 ' + items.length + ' 件 · 已启用 ' + enabledCount + ' 个条件'));
  // 职业限制说明：让用户知道候选池已按职业护甲/武器过滤
  var pid = p ? p.specId : '';
  var cid = classIdForSpec(pid);
  if (cid) {
    var cname = D.classMap[cid] || '';
    var arm = classArmorLabel(cid);
    countEl.appendChild(el('span', 'class-scope', cname + (arm ? ' · 仅' + arm : '') + ' 与可用武器'));
    countEl.lastChild.title = '候选池已按职业可穿护甲类型与武器熟练度过滤；项链/背部/戒指/饰品所有职业通用';
  }
  if (items.length > 0 && items.length < 5) {
    countEl.appendChild(el('span', 'result-low', '结果较少，可尝试放宽条件'));
  }

  // 空态归因与建议
  var emptyBoxEl = $('filterEmpty');
  if (!items.length) {
    clear(list);
    renderEmptyAttribution(all, slotKey, emptyBoxEl);
    return;
  }
  if (emptyBoxEl) { emptyBoxEl.style.display = 'none'; emptyBoxEl.innerHTML = ''; }
  clear(list); // 重建列表，避免上次渲染的行残留

  var currentIds = {};
  if (p) SLOTS.forEach(function (sl) { for (var i = 0; i < sl.count; i++) { var v = p.slots[sl.key + '_' + i]; if (v) currentIds[String(v)] = 1; } });
  // 当前槽位已装备物品，用于「换装属性增量」对比
  var equippedItem = (p && activeSlot && p.slots[activeSlot]) ? getItem(p.slots[activeSlot]) : null;

  items.forEach(function (it) {
    var row = el('div', 'item-row' + (currentIds[String(it.id)] ? ' selected' : ''));
    row.dataset.itemId = String(it.id);
    row.dataset.slot = activeSlot;

    // 真实图标优先，缺失时品质色槽位字回退
    var ico = el('div', 'ir-icon q-' + (it.quality || 'epic'));
    if (it.icon) {
      var img2 = document.createElement('img');
      img2.src = it.icon; img2.alt = it.name; img2.loading = 'lazy';
      img2.onerror = function () { this.remove(); ico.textContent = SLOT_GLYPH[it.slot] || '装'; };
      ico.appendChild(img2);
    } else {
      ico.textContent = SLOT_GLYPH[it.slot] || '装';
    }
    row.appendChild(ico);

    var content = el('div', 'ir-content');
    var top = el('div', 'item-row-top');
    top.appendChild(el('span', 'ir-name', it.name));
    top.appendChild(el('span', 'ir-ilvl', '装等 ' + it.ilvl));
    content.appendChild(top);

    var detail = el('div', 'item-row-stats');
    var st = it.stats || {};
    [['主属性', st.primary, 'primary'], ['耐力', st.stamina, 'stam']].forEach(function (r) {
      if (r[1]) detail.appendChild(statPill(r[0], r[1], r[2]));
    });
    SUB_STATS.forEach(function (k) { if (st[k]) detail.appendChild(statPill(STAT_META[k].label, st[k], k)); });
    if (it.triggerStats) {
      Object.keys(it.triggerStats).forEach(function (k) {
        detail.appendChild(statPill((STAT_META[k] ? STAT_META[k].label : k) + '触发', it.triggerStats[k], 'trigger'));
      });
    }
    content.appendChild(detail);

    // 换装增量：与当前槽位已装备对比（与主流配装站的「升级评估」一致）
    if (equippedItem && equippedItem.id !== it.id && hasRealStats(it) && hasRealStats(equippedItem)) {
      var dEl = buildDeltaLine(equippedItem, it);
      if (dEl) content.appendChild(dEl);
    }

    var meta = el('div', 'item-row-meta');
    var sdef = SOURCES.filter(function (s) { return s.id === it.sourceType; })[0] || { cls: '' };
    meta.appendChild(el('span', 'badge ' + sdef.cls, SOURCE_LABEL[it.sourceType] || it.sourceType));
    if (it.sockets > 0) meta.appendChild(el('span', 'badge', '宝石 ' + it.sockets));
    if (it.crafted) meta.appendChild(el('span', 'badge craft', '可制造'));
    if (it.set) meta.appendChild(el('span', 'badge set', it.set));
    if (it.ilvlNote && !hasRealStats(it)) meta.appendChild(el('span', 'badge miss', '数值未公开'));
    if (it.binding === 'boe') meta.appendChild(el('span', 'badge boe', '装绑'));
    else if (it.binding === 'warband') meta.appendChild(el('span', 'badge warband', '战团绑定'));
    if (it.sourceDetail) meta.appendChild(el('span', 'badge', esc(it.sourceDetail)));
    content.appendChild(meta);

    row.appendChild(content);
    list.appendChild(row);
  });
}
// 是否具有可用于展示的真实属性数值（避免属性齐全却打「数值未公开」）
function hasRealStats(it) {
  var s = (it && it.stats) || {};
  if ((s.primary || 0) > 0 || (s.stamina || 0) > 0) return true;
  return SUB_STATS.some(function (k) { return (s[k] || 0) > 0; });
}
// 换装增量行：展示相对当前装备的属性差值，帮助判断是否值得换
function buildDeltaLine(base, cand) {
  var a = base.stats || {}, b = cand.stats || {};
  var rows = [
    ['主属性', 'primary'], ['耐力', 'stamina'],
    ['暴击', 'crit'], ['急速', 'haste'], ['精通', 'mastery'], ['全能', 'versatility']
  ];
  var parts = [];
  rows.forEach(function (r) {
    var d = (Number(b[r[1]]) || 0) - (Number(a[r[1]]) || 0);
    if (!d) return;
    var span = el('span', 'delta ' + (d > 0 ? 'up' : 'down'), r[0] + ' ' + (d > 0 ? '+' : '') + fmt(d));
    parts.push(span);
  });
  if (!parts.length) return null;
  var line = el('div', 'item-row-delta');
  line.appendChild(el('span', 'delta-label', '较当前'));
  parts.forEach(function (x) { line.appendChild(x); });
  return line;
}

function statPill(label, val, cls) {
  var p = el('span', 'stat-pill ' + cls);
  p.appendChild(el('span', 'pill-dot', ''));
  p.appendChild(el('span', '', label + ' ' + fmt(val)));
  return p;
}

// 副属性开关映射（构建为标签式 toggle）
var STAT_FILTER_KEYS = [
  { key: 'crit', cls: 'crit' },
  { key: 'haste', cls: 'haste' },
  { key: 'mastery', cls: 'mastery' },
  { key: 'versatility', cls: 'versatility' }
];
// 构建副属性开关组（标签式 toggle，选中高亮，C1/C2）
function renderStatToggles() {
  var box = $('statToggles'); if (!box) return;
  clear(box);
  STAT_FILTER_KEYS.forEach(function (s) {
    var label = el('label', 'stat-toggle ' + s.cls);
    var cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.dataset.statKey = s.key;
    cb.checked = filters.stats.indexOf(s.key) >= 0;
    if (cb.checked) label.classList.add('on');
    label.appendChild(cb);
    label.appendChild(el('span', '', STAT_META[s.key].label));
    box.appendChild(label);
  });
}
// 同步副属性与组合模式控件的选中状态（供移除 chip / 清空 / 套用预设调用）
function syncStatFilters() {
  var boxes = $('statToggles') ? $('statToggles').querySelectorAll('input[data-stat-key]') : [];
  boxes.forEach(function (cb) {
    var on = filters.stats.indexOf(cb.dataset.statKey) >= 0;
    cb.checked = on;
    if (cb.parentNode) cb.parentNode.classList.toggle('on', on);
  });
  var radios = document.querySelectorAll('input[name="comboMode"]');
  radios.forEach(function (r) { r.checked = (r.value === filters.comboMode); });
}

// 统计当前生效的结构化条件数量（D1）
function countEnabledConditions() {
  var n = 0;
  if (filters.search) n++;
  n += filters.stats.length;
  if (filters.comboMode === 'all' && filters.stats.length > 1) n++; // 组合模式算一个附加条件
  n += filters.sources.length;
  if (filters.set) n++;
  if (filters.weaponType) n++;
  if (filters.socketOnly) n++;
  return n;
}
function comboCount(it) { return (it.statCombo || []).length; }
function hitsAnyStat(it, keys) {
  var st = it.stats || {};
  for (var i = 0; i < keys.length; i++) { if (Number(st[keys[i]] || 0) > 0) return true; }
  return false;
}

// 筛选面板整体渲染（属性/来源/更多/结果同步）
function renderFilterPanel() {
  renderStatToggles();
  syncStatFilters();
  renderSourceFilters();
  renderSetFilterOptions();
  renderFilterChips();
  renderPresetOptions();
  if (activeSlot) renderItemList();
}

// 筛选芯片：列出全部已启用条件，每项可单独移除（D2/D3）
function renderFilterChips() {
  var box = $('filterChips'); if (!box) return;
  clear(box);
  var chips = [];
  if (filters.search) chips.push({ k: 'search', label: '关键词：' + filters.search });
  filters.stats.forEach(function (s) {
    chips.push({ k: 'stat:' + s, label: '副属性：' + COMBO_LABEL[s] });
  });
  if (filters.stats.length > 1) {
    chips.push({ k: 'mode', label: '模式：' + (filters.comboMode === 'all' ? '同时具备' : '任一命中') });
  }
  filters.sources.forEach(function (s) {
    chips.push({ k: 'src:' + s, label: '来源：' + SOURCE_LABEL[s] });
  });
  if (filters.set) chips.push({ k: 'set', label: '套装：' + filters.set });
  if (filters.weaponType) chips.push({ k: 'weapon', label: '武器：' + ({ dagger: '匕首', oneHand: '单手', twoHand: '双手' }[filters.weaponType] || filters.weaponType) });
  if (filters.socketOnly) chips.push({ k: 'socket', label: '仅含宝石槽' });
  chips.forEach(function (c) {
    var chip = el('span', 'filter-chip', c.label);
    var btn = el('button', '', '×');
    btn.dataset.chip = c.k;
    chip.appendChild(btn);
    box.appendChild(chip);
  });
}
// 移除单个条件并同步控件与结果（chips 与控件双向同步，D3）
function removeChip(k) {
  if (k.indexOf('src:') === 0) {
    var s = k.slice(4);
    filters.sources = filters.sources.filter(function (x) { return x !== s; });
  } else if (k === 'search') { filters.search = ''; if ($('itemSearch')) $('itemSearch').value = ''; }
  else if (k.indexOf('stat:') === 0) {
    var st = k.slice(5);
    filters.stats = filters.stats.filter(function (x) { return x !== st; });
  } else if (k === 'mode') { filters.comboMode = 'any'; }
  else if (k === 'set') { filters.set = ''; if ($('setFilterSel')) $('setFilterSel').value = ''; }
  else if (k === 'weapon') { filters.weaponType = ''; if ($('itemWeaponTypeSel')) $('itemWeaponTypeSel').value = ''; }
  else if (k === 'socket') { filters.socketOnly = false; if ($('itemSocketOnly')) $('itemSocketOnly').checked = false; }
  syncStatFilters();
  renderFilterChips();
  renderSourceFilters();
  renderSetFilterOptions();
  renderItemList();
}

// 空态归因：逐个移除条件试探，指出致空关键条件并给可执行建议（D4）
function renderEmptyAttribution(all, slotKey, boxEl) {
  if (!boxEl) return;
  boxEl.style.display = '';
  clear(boxEl);
  boxEl.className = 'empty-state filter-empty';

  // 试探每个条件：移除后若结果恢复，则该条件是致空关键
  var candidates = [];
  var base = function () {
    return all.filter(function (it) {
      if (it.slot !== slotKey) return false;
      return matchFilters(it, slotKey);
    }).length;
  };
  var total = base();
  var culprits = [];
  if (filters.search) {
    var fs = filters.search; filters.search = '';
    if (base() > total) culprits.push({ k: 'search', label: '关键词「' + fs + '」' });
    filters.search = fs;
  }
  filters.stats.forEach(function (sk) {
    var idx = filters.stats.indexOf(sk);
    filters.stats.splice(idx, 1);
    if (base() > total) culprits.push({ k: 'stat:' + sk, label: '副属性「' + COMBO_LABEL[sk] + '」' });
    filters.stats.splice(idx, 0, sk);
  });
  if (filters.comboMode === 'all') {
    filters.comboMode = 'any';
    if (base() > total) culprits.push({ k: 'mode', label: '「同时具备」模式' });
    filters.comboMode = 'all';
  }
  filters.sources.forEach(function (sk) {
    filters.sources = filters.sources.filter(function (x) { return x !== sk; });
    if (base() > total) culprits.push({ k: 'src:' + sk, label: '来源「' + SOURCE_LABEL[sk] + '」' });
    filters.sources.push(sk);
  });
  if (filters.set) {
    var setLabel = filters.set;
    filters.set = '';
    if (base() > total) culprits.push({ k: 'set', label: '套装「' + setLabel + '」' });
    // 恢复：renderSetFilterOptions 会重置，此处手动复原
    filters.set = $('setFilterSel') ? $('setFilterSel').value : setLabel;
  }
  if (filters.weaponType) {
    var wt = filters.weaponType; filters.weaponType = '';
    if (base() > total) culprits.push({ k: 'weapon', label: '武器类型筛选' });
    filters.weaponType = wt;
  }
  if (filters.socketOnly) {
    filters.socketOnly = false;
    if (base() > total) culprits.push({ k: 'socket', label: '「仅含宝石槽」' });
    filters.socketOnly = true;
  }

  boxEl.appendChild(el('div', 'fe-title', '无匹配装备'));
  if (culprits.length) {
    boxEl.appendChild(el('div', 'fe-cause', '当前条件使结果为空，主要受限于：' + culprits.map(function (c) { return c.label; }).join('、') + '。'));
  } else {
    boxEl.appendChild(el('div', 'fe-cause', '当前槽位在该专精与筛选条件下没有匹配装备。'));
  }

  // 可执行建议按钮
  var suggest = el('div', 'fe-suggest', '建议：');
  boxEl.appendChild(suggest);
  var btns = el('div', 'fe-btns');
  // 建议1：改为任一命中（仅当 comboMode=all 且有副属性）
  if (filters.comboMode === 'all' && filters.stats.length > 1) {
    var b1 = el('button', 'small', '改为任一命中');
    b1.dataset.suggest = 'mode-any';
    btns.appendChild(b1);
  }
  // 建议2：移除首个致空条件
  if (culprits.length) {
    var b2 = el('button', 'small', '移除「' + culprits[0].label + '」');
    b2.dataset.suggest = culprits[0].k;
    btns.appendChild(b2);
  }
  // 建议3：仅看本槽位可用（保留槽位、清空筛选）
  var b3 = el('button', 'small', '仅看本槽位可用');
  b3.dataset.suggest = 'slot-only';
  btns.appendChild(b3);
  // 建议4：清空全部筛选
  var b4 = el('button', 'small', '清空全部筛选');
  b4.dataset.suggest = 'clear-all';
  btns.appendChild(b4);
  boxEl.appendChild(btns);
}

/* ==========================================================================
 * 15.1 筛选预设（P1：保存 / 套用 / 重命名 / 删除，localStorage 持久化）
 * ========================================================================*/
var PRESET_MAX = 20;
// 预设下拉选项
function renderPresetOptions() {
  var sel = $('presetSel'); if (!sel) return;
  clear(sel);
  var empty = el('option', '', '暂无预设');
  empty.value = '';
  sel.appendChild(empty);
  savedFilters.forEach(function (pr) {
    var o = el('option', '', pr.name);
    o.value = pr.id;
    if (pr.id === filters.presetId) o.selected = true;
    sel.appendChild(o);
  });
}
// 保存当前条件为预设
function saveFilterPreset() {
  var name = window.prompt('为当前筛选命名预设：', '预设 ' + (savedFilters.length + 1));
  if (name === null) return;
  name = String(name).trim();
  if (!name) { toast('预设名称不能为空', 'err'); return; }
  var payload = filterSnapshot();
  var preset = { id: uid('pre_'), name: name, filters: payload, createdAt: Date.now() };
  savedFilters.push(preset);
  if (savedFilters.length > PRESET_MAX) savedFilters = savedFilters.slice(savedFilters.length - PRESET_MAX);
  persistFilters();
  renderPresetOptions();
  toast('已保存预设「' + name + '」', 'ok');
}
// 套用预设：控件与 chips 同步到预设状态
function applyFilterPreset(id) {
  var pr = savedFilters.filter(function (x) { return x.id === id; })[0];
  if (!pr) { toast('预设不存在', 'err'); return; }
  var f = pr.filters || {};
  filters.sources = (f.sources || []).slice();
  filters.search = f.search || '';
  filters.socketOnly = !!f.socketOnly;
  filters.weaponType = f.weaponType || '';
  filters.stats = (f.stats || []).slice();
  filters.comboMode = f.comboMode || 'any';
  filters.set = f.set || '';
  filters.sort = f.sort || 'ilvl';
  filters.presetId = id;
  syncFilterControls();
  renderFilterChips();
  renderSourceFilters();
  renderSetFilterOptions();
  renderPresetOptions();
  renderItemList();
  toast('已套用预设「' + pr.name + '」', 'ok');
}
// 将筛选状态同步回所有控件（套用预设/清空时调用）
function syncFilterControls() {
  if ($('itemSearch')) $('itemSearch').value = filters.search;
  if ($('itemSocketOnly')) $('itemSocketOnly').checked = filters.socketOnly;
  if ($('itemWeaponTypeSel')) $('itemWeaponTypeSel').value = filters.weaponType;
  if ($('itemSortSel')) $('itemSortSel').value = filters.sort;
  syncStatFilters();
}
// 重命名预设
function renameFilterPreset(id) {
  var pr = savedFilters.filter(function (x) { return x.id === id; })[0];
  if (!pr) return;
  var name = window.prompt('重命名预设：', pr.name);
  if (name === null) return;
  name = String(name).trim();
  if (!name) { toast('预设名称不能为空', 'err'); return; }
  pr.name = name;
  persistFilters();
  renderPresetOptions();
  toast('已重命名预设', 'ok');
}
// 删除预设
function deleteFilterPreset(id) {
  var pr = savedFilters.filter(function (x) { return x.id === id; })[0];
  if (!pr) return;
  if (!window.confirm('删除预设「' + pr.name + '」？')) return;
  savedFilters = savedFilters.filter(function (x) { return x.id !== id; });
  if (filters.presetId === id) filters.presetId = '';
  persistFilters();
  renderPresetOptions();
  toast('已删除预设', 'ok');
}
// 管理预设弹窗
function showPresetModal() {
  $('modalTitle').textContent = '筛选预设管理';
  var sub = $('modalSub'); clear(sub);
  sub.appendChild(el('span', 'badge', savedFilters.length + ' 个预设'));
  var body = $('modalBody'); clear(body);
  body.onclick = null;
  if (!savedFilters.length) {
    body.appendChild(el('div', 'empty-state', '暂无预设，点击「存为预设」保存当前筛选。'));
  } else {
    var list = el('div', 'set-list');
    savedFilters.forEach(function (pr) {
      var item = el('div', 'set-item');
      item.appendChild(el('span', 'set-name', pr.name));
      var detail = el('span', 'set-count', (pr.filters.stats || []).length + ' 副属性 · ' + (pr.filters.sources || []).length + ' 来源');
      detail.style.fontSize = '11px';
      item.appendChild(detail);
      var acts = el('span', '');
      acts.style.marginLeft = 'auto'; acts.style.display = 'flex'; acts.style.gap = '6px';
      var bApply = el('button', 'small', '套用');
      bApply.dataset.presetApply = pr.id;
      var bRen = el('button', 'small', '重命名');
      bRen.dataset.presetRename = pr.id;
      var bDel = el('button', 'small danger', '删除');
      bDel.dataset.presetDelete = pr.id;
      acts.appendChild(bApply); acts.appendChild(bRen); acts.appendChild(bDel);
      item.appendChild(acts);
      list.appendChild(item);
    });
    body.appendChild(list);
  }
  body.onclick = function (e) {
    var a = e.target.closest('[data-preset-apply]');
    if (a) { applyFilterPreset(a.dataset.presetApply); closeItemModal(); }
    var r = e.target.closest('[data-preset-rename]');
    if (r) renameFilterPreset(r.dataset.presetRename);
    var d = e.target.closest('[data-preset-delete]');
    if (d) { deleteFilterPreset(d.dataset.presetDelete); showPresetModal(); }
  };
  $('itemModal').classList.add('open');
}

/* ==========================================================================
 * 16. 分享 / 导出 / 导入（M12）
 * ========================================================================*/
function b64encode(str) {
  return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64decode(str) {
  var s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return decodeURIComponent(escape(atob(s)));
}
function planToExport(p) {
  return {
    app: 'wow-planner', version: 1,
    id: p.id, name: p.name, classId: p.classId, specId: p.specId, targetTrack: p.targetTrack,
    slots: p.slots, gems: p.gems, enchants: p.enchants,
    score: p.score, exportedAt: Date.now(),
  };
}

/* ==========================================================================
 * SimC 字符串导入 / 导出（与 SimulationCraft / Raidbots / 插件导出格式互通）
 * 格式示例：head=,id=268219,bonus_id=12846
 * ========================================================================*/
var SIMC_SLOT_MAP = {
  head: 'head_0', neck: 'neck_0', shoulder: 'shoulder_0', back: 'back_0',
  chest: 'chest_0', wrist: 'wrist_0', hands: 'hands_0', waist: 'waist_0',
  legs: 'legs_0', feet: 'feet_0',
  finger1: 'finger_0', finger2: 'finger_1',
  trinket1: 'trinket_0', trinket2: 'trinket_1',
  main_hand: 'mainHand_0', off_hand: 'offHand_0'
};
var SIMC_REV = {};
Object.keys(SIMC_SLOT_MAP).forEach(function (k) { SIMC_REV[SIMC_SLOT_MAP[k]] = k; });

function buildSimcString(plan) {
  var lines = [];
  var clsName = plan.classId && D.classMap[plan.classId] ? D.classMap[plan.classId] : '';
  var specName = plan.specId && D.specMap[plan.specId] ? D.specMap[plan.specId] : '';
  lines.push('# wow-planner 方案：' + (plan.name || '未命名') + (clsName ? ' · ' + clsName : '') + (specName ? ' · ' + specName : ''));
  lines.push('# 仅导出装备，属性/天赋需在 SimC 中按专精补齐');
  SLOTS.forEach(function (sl) {
    for (var i = 0; i < sl.count; i++) {
      var key = sl.key + '_' + i;
      var id = plan.slots[key];
      if (!id) continue;
      var simcKey = SIMC_REV[key];
      if (!simcKey) continue;
      lines.push(simcKey + '=,id=' + id);
    }
  });
  return lines.join('\n');
}

function parseSimcString(text) {
  var out = {};
  var unknown = [];
  String(text || '').split(/\r?\n/).forEach(function (line) {
    var t = line.trim();
    if (!t || t.charAt(0) === '#') return;
    var eq = t.indexOf('=');
    if (eq < 0) return;
    var key = t.slice(0, eq).trim().toLowerCase();
    var rest = t.slice(eq + 1);
    var m = rest.match(/\bid\s*=\s*(\d+)/);
    if (!m) return;
    var slotKey = SIMC_SLOT_MAP[key];
    if (!slotKey) { unknown.push(key); return; }
    if (D.items.some(function (it) { return String(it.id) === m[1]; })) out[slotKey] = Number(m[1]);
  });
  return { slots: out, unknown: unknown };
}

var simcMode = 'export';
function openSimcModal(mode, text, hint, onOk) {
  simcMode = mode;
  $('simcTitle').textContent = mode === 'export' ? '导出 SimC 字符串' : '从 SimC 导入';
  $('simcHint').textContent = hint || '';
  $('simcText').value = text || '';
  $('simcText').readOnly = mode === 'export';
  $('simcAction1').textContent = mode === 'export' ? '复制并关闭' : '导入为新方案';
  $('simcAction2').textContent = mode === 'export' ? '关闭' : '取消';
  simcCb = onOk || null;
  $('simcModal').classList.add('open');
}
var simcCb = null;
function closeSimcModal() { $('simcModal').classList.remove('open'); simcCb = null; }

function simcExportCurrent() {
  var p = currentPlan();
  if (!p) { toast('当前没有方案可导出', 'err'); return; }
  var txt = buildSimcString(p);
  openSimcModal('export', txt, '已按 SimC 槽位格式导出当前方案；可直接粘贴到 SimulationCraft 的 profile 中使用。', null);
}

function simcImportDialog() {
  openSimcModal('import', '', '粘贴 SimC / 插件导出的装备行（形如 head=,id=268219）。仅识别数据集中存在的物品。', function () {
    var res = parseSimcString($('simcText').value);
    var n = Object.keys(res.slots).length;
    if (!n) { toast('未解析到可用装备，请检查格式或物品 ID', 'err'); return false; }
    var p = newPlan('SimC 导入方案', '', '', D.tracks.length ? D.tracks[D.tracks.length - 1].id : '');
    Object.keys(res.slots).forEach(function (k) { p.slots[k] = res.slots[k]; });
    plans.unshift(p);
    currentId = p.id;
    persistPlans(); renderAll(); closeSimcModal();
    toast('已导入 ' + n + ' 件装备' + (res.unknown.length ? '（忽略未知槽位 ' + res.unknown.length + ' 个）' : ''), 'ok');
    return true;
  });
}

function exportPlan() {
  var p = currentPlan();
  if (!p) { toast('当前没有方案可导出', 'err'); return; }
  var blob = new Blob([JSON.stringify(planToExport(p), null, 2)], { type: 'application/json' });
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url; a.download = (p.name || 'wow-plan') + '.json';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('已导出方案 JSON', 'ok');
}
function sharePlan(planId) {
  var p = planId ? getPlan(planId) : currentPlan();
  if (!p) { toast('没有可分享的方案', 'err'); return; }
  var data = planToExport(p);
  var hash = b64encode(JSON.stringify(data));
  var url = location.origin + location.pathname + '#' + hash;
  if (navigator.clipboard) {
    navigator.clipboard.writeText(url).then(function () { toast('分享链接已复制', 'ok'); },
      function () { fallbackCopy(url); });
  } else fallbackCopy(url);
}
function fallbackCopy(text) {
  var ta = document.createElement('textarea');
  ta.value = text; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); toast('分享链接已复制', 'ok'); } catch (e) { prompt('复制链接：', text); }
  document.body.removeChild(ta);
}
function importPlan() {
  var inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.json,application/json';
  inp.onchange = function () {
    var f = inp.files && inp.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var data = JSON.parse(r.result);
        if (!data || typeof data !== 'object' || !data.slots) throw new Error('缺少 slots 字段');
        var p = newPlan(data.name || '导入的方案', data.classId || '', data.specId || '', data.targetTrack || (D.tracks.length ? D.tracks[D.tracks.length - 1].id : ''));
        p.id = uid('plan_');
        p.slots = blankSlots();
        SLOTS.forEach(function (sl) {
          for (var i = 0; i < sl.count; i++) {
            var k = sl.key + '_' + i;
            var v = data.slots[k];
            if (v != null && getItem(String(v))) p.slots[k] = String(v);
          }
        });
        p.gems = data.gems || {};
        p.enchants = data.enchants || {};
        if (plans.length >= PLAN_CAPACITY) { toast('已达方案数量上限（' + PLAN_CAPACITY + ' 个）', 'err'); return; }
        plans.unshift(p);
        currentId = p.id;
        persistPlans();
        state.classId = p.classId; state.specId = p.specId; state.targetTrack = p.targetTrack;
        syncSelectors();
        renderAll();
        toast('已导入方案「' + p.name + '」', 'ok');
      } catch (e) {
        toast('导入失败：数据格式不正确（' + e.message + '）', 'err');
      }
    };
    r.readAsText(f);
  };
  inp.click();
}
function loadFromHash() {
  var h = location.hash.substring(1);
  if (!h) return false;
  try {
    var data = JSON.parse(b64decode(h));
    if (!data || !data.slots) throw new Error('数据不完整');
    var p = newPlan(data.name || '分享导入方案', data.classId || '', data.specId || '', data.targetTrack || '');
    p.id = uid('plan_');
    p.slots = blankSlots();
    SLOTS.forEach(function (sl) {
      for (var i = 0; i < sl.count; i++) {
        var k = sl.key + '_' + i;
        var v = data.slots[k];
        if (v != null && getItem(String(v))) p.slots[k] = String(v);
      }
    });
    if (plans.length >= PLAN_CAPACITY) { toast('方案已达上限，未载入分享方案', 'err'); return false; }
    plans.unshift(p);
    currentId = p.id;
    persistPlans();
    state.classId = p.classId; state.specId = p.specId; state.targetTrack = p.targetTrack;
    syncSelectors();
    renderAll();
    toast('已从分享链接载入方案', 'ok');
    return true;
  } catch (e) {
    toast('分享链接无法解析', 'err');
    return false;
  }
}

/* ==========================================================================
 * 17. 主渲染
 * ========================================================================*/
function renderAll() {
  renderTopbar();
  renderStatusbar();
  syncSelectors();
  renderWorkbench();
  renderPlansView();
  renderCompare();
  renderDataView();
  if (activeSlot) renderItemList();
  renderFilterChips();
}

// 空状态引导条 + 折叠块摘要（套装 / 附魔）
function renderOnboard() {
  var bar = $('onboardBar');
  if (!bar) return;
  var p = currentPlan();
  var equipped = 0;
  if (p) SLOTS.forEach(function (sl) {
    for (var i = 0; i < sl.count; i++) if (p.slots[sl.key + '_' + i]) equipped++;
  });
  // 无方案 或 一件都没装时显示引导
  bar.style.display = (!p || equipped === 0) ? '' : 'none';
}

/* ==========================================================================
 * 18. 事件绑定
 * ========================================================================*/
function bindEvents() {
  // 视图切换
  document.querySelectorAll('.nav-tab').forEach(function (tab) {
    tab.addEventListener('click', function () { switchView(tab.dataset.view); });
  });

  // 方案切换 / 保存 / 新建 / 导出 / 分享 / 导入
  $('planSelect').addEventListener('change', function () { switchPlan(this.value); });
  $('btnSave').addEventListener('click', function () {
    if (!currentPlan()) { toast('请先创建方案', 'err'); return; }
    saveCurrent();
  });
  $('btnNewPlan').addEventListener('click', createPlanFlow);
  if ($('onboardCta')) $('onboardCta').addEventListener('click', createPlanFlow);
  $('btnExport').addEventListener('click', exportPlan);
  if ($('btnSimcExport')) $('btnSimcExport').addEventListener('click', simcExportCurrent);
  if ($('btnSimcImport')) $('btnSimcImport').addEventListener('click', simcImportDialog);
  if ($('simcClose')) $('simcClose').addEventListener('click', closeSimcModal);
  if ($('simcAction2')) $('simcAction2').addEventListener('click', function () {
    if (simcMode === 'export' && navigator.clipboard) {
      navigator.clipboard.writeText($('simcText').value).then(function () { toast('已复制到剪贴板', 'ok'); closeSimcModal(); },
        function () { fallbackCopy($('simcText').value); closeSimcModal(); });
    } else closeSimcModal();
  });
  if ($('simcAction1')) $('simcAction1').addEventListener('click', function () {
    if (simcMode === 'export') {
      if (navigator.clipboard) navigator.clipboard.writeText($('simcText').value).then(function () { toast('已复制到剪贴板', 'ok'); }, function () { fallbackCopy($('simcText').value); });
      else fallbackCopy($('simcText').value);
      closeSimcModal();
      return;
    }
    if (simcCb) { if (simcCb() !== false) closeSimcModal(); }
    else closeSimcModal();
  });
  $('btnCopyShare').addEventListener('click', function () { sharePlan(); });

  // 顶部导入按钮挂在方案视图工具条（动态绑定一次）
  // （使用全局函数，此处无独立按钮，通过方案卡片入口触发）

  // 选择器
  $('classSel').addEventListener('change', function () {
    state.classId = this.value;
    if (currentPlan()) { currentPlan().classId = this.value; currentPlan().dirty = true; }
    syncSelectors(); renderAll();
  });
  $('specSel').addEventListener('change', function () {
    state.specId = this.value;
    if (currentPlan()) { currentPlan().specId = this.value; currentPlan().dirty = true; }
    renderAll();
  });
  // 侧栏轨道刻度：点击即把目标档位切到该轨道（重设计后恢复此联动）
  if ($('sideTrackViz')) $('sideTrackViz').addEventListener('click', function (e) {
    var seg = e.target.closest('.track-seg');
    if (!seg || !seg.dataset.track) return;
    var tk = seg.dataset.track;
    state.targetTrack = tk;
    var p0 = currentPlan();
    if (p0) { p0.targetTrack = tk; p0.dirty = true; }
    if ($('targetTrackSel')) $('targetTrackSel').value = tk;
    renderAll();
    toast('目标档位已设为 ' + tk, 'ok');
  });
  $('targetTrackSel').addEventListener('change', function () {
    state.targetTrack = this.value;
    if (currentPlan()) { currentPlan().targetTrack = this.value; currentPlan().dirty = true; }
    renderAll();
  });

  // 来源标签多选
  $('sourceFilters').addEventListener('click', function (e) {
    var tag = e.target.closest('[data-src]');
    if (!tag) return;
    var s = tag.dataset.src;
    var i = filters.sources.indexOf(s);
    if (i >= 0) filters.sources.splice(i, 1); else filters.sources.push(s);
    filters.presetId = '';
    renderSourceFilters();
    renderItemList();
    renderFilterChips();
    renderPresetOptions();
  });
  // 来源全选 / 清空
  $('linkAllSources').addEventListener('click', function (e) { e.preventDefault(); filters.sources = SOURCES.map(function (s) { return s.id; }); renderSourceFilters(); renderItemList(); renderFilterChips(); });
  $('linkClearSources').addEventListener('click', function (e) { e.preventDefault(); filters.sources = []; renderSourceFilters(); renderItemList(); renderFilterChips(); });

  // 清空全部筛选：清空结构化条件与搜索，保留当前槽位（E2）
  $('btnClearFilters').addEventListener('click', function () {
    filters.sources = []; filters.socketOnly = false; filters.weaponType = '';
    filters.stats = []; filters.comboMode = 'any'; filters.set = ''; filters.search = '';
    filters.presetId = '';
    syncFilterControls();
    if ($('setFilterSel')) $('setFilterSel').value = '';
    renderSourceFilters(); renderSetFilterOptions(); renderItemList(); renderFilterChips(); renderPresetOptions();
  });

  // 展开 / 收起"更多筛选"（默认折叠）
  $('btnExpandFilters').addEventListener('click', function () {
    var area = $('filterMoreArea');
    var open = area.classList.toggle('open');
    this.textContent = open ? '筛选 ▴' : '筛选 ▾';
  });

  // 轨道仅展示，不绑定过滤联动

  // 套装筛选
  $('setFilterSel').addEventListener('change', function () {
    filters.set = this.value;
    filters.presetId = '';
    renderItemList(); renderFilterChips();
  });

  // 槽位网格：点击选择 / 卸下 / 打开详情
  $('slotGrid').addEventListener('click', function (e) {
    var uneq = e.target.closest('[data-unequip]');
    if (uneq) { e.stopPropagation(); unequipSlot(uneq.dataset.unequip); return; }
    var link = e.target.closest('[data-modal]');
    if (link) { e.stopPropagation(); openItemModal(link.dataset.modal); return; }
    var card = e.target.closest('[data-slot]');
    if (!card) return;
    openItemPicker(card.dataset.slot);
  });

  // 关闭选择器：保留筛选状态（E3）
  $('pickerClose').addEventListener('click', closeItemPicker);

  // 候选列表：选择装备 / 打开详情
  $('itemList').addEventListener('click', function (e) {
    var row = e.target.closest('[data-item-id]');
    if (!row) return;
    equipItem(row.dataset.slot, row.dataset.itemId);
    closeItemPicker();
  });
  $('itemList').addEventListener('dblclick', function (e) {
    var row = e.target.closest('[data-item-id]');
    if (row) openItemModal(row.dataset.itemId);
  });

  // 搜索（即时过滤，与结构化条件正交）
  $('itemSearch').addEventListener('input', function () {
    filters.search = this.value.trim();
    filters.presetId = '';
    renderItemList(); renderFilterChips(); renderPresetOptions();
  });

  // 槽位切换：保留结构化条件，仅重算结果（E1）
  $('itemSlotSel').addEventListener('change', function () {
    var slotType = this.value;
    if (!slotType) { renderItemList(); renderFilterChips(); return; }
    var sl = SLOTS.filter(function (s) { return s.key === slotType; })[0];
    if (!sl) return;
    for (var i = 0; i < sl.count; i++) {
      var key = sl.key + '_' + i;
      if (!currentPlan() || !currentPlan().slots[key]) { activeSlot = key; openItemPicker(key); return; }
    }
    activeSlot = sl.key + '_0';
    openItemPicker(activeSlot);
  });

  // 武器类型（仅主手生效）
  $('itemWeaponTypeSel').addEventListener('change', function () {
    filters.weaponType = this.value;
    filters.presetId = '';
    renderItemList(); renderFilterChips(); renderPresetOptions();
  });

  // 宝石槽开关
  $('itemSocketOnly').addEventListener('change', function () {
    filters.socketOnly = this.checked;
    filters.presetId = '';
    renderItemList(); renderFilterChips(); renderPresetOptions();
  });

  // 副属性开关（标签式 toggle，按实际属性数值判断）
  $('statToggles').addEventListener('change', function (e) {
    var cb = e.target.closest('input[data-stat-key]');
    if (!cb) return;
    var key = cb.dataset.statKey;
    if (cb.checked) {
      if (filters.stats.indexOf(key) < 0) filters.stats.push(key);
    } else {
      filters.stats = filters.stats.filter(function (s) { return s !== key; });
    }
    filters.presetId = '';
    renderItemList(); renderFilterChips(); renderPresetOptions();
  });
  // 副属性模式：任一命中 / 同时具备（单选）
  document.querySelectorAll('input[name="comboMode"]').forEach(function (r) {
    r.addEventListener('change', function () {
      if (this.checked) {
        filters.comboMode = this.value;
        filters.presetId = '';
        renderItemList(); renderFilterChips(); renderPresetOptions();
      }
    });
  });

  // 结果排序
  $('itemSortSel').addEventListener('change', function () {
    filters.sort = this.value;
    renderItemList();
  });

  // 条件 chips：单个移除（D2/D3）
  $('filterChips').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-chip]');
    if (btn) removeChip(btn.dataset.chip);
  });

  // 空态建议按钮
  $('filterEmpty').addEventListener('click', function (e) {
    var btn = e.target.closest('[data-suggest]');
    if (!btn) return;
    var act = btn.dataset.suggest;
    if (act === 'mode-any') { filters.comboMode = 'any'; }
    else if (act === 'clear-all') {
      filters.sources = []; filters.socketOnly = false; filters.weaponType = '';
      filters.stats = []; filters.comboMode = 'any'; filters.set = ''; filters.search = '';
      syncFilterControls(); if ($('setFilterSel')) $('setFilterSel').value = '';
    } else if (act === 'slot-only') {
      filters.sources = []; filters.socketOnly = false; filters.weaponType = '';
      filters.stats = []; filters.comboMode = 'any'; filters.set = ''; filters.search = '';
      syncFilterControls(); if ($('setFilterSel')) $('setFilterSel').value = '';
    } else {
      removeChip(act);
      return;
    }
    renderSourceFilters(); renderSetFilterOptions(); renderItemList(); renderFilterChips();
  });

  // 筛选预设
  $('presetSel').addEventListener('change', function () {
    if (this.value) applyFilterPreset(this.value);
  });
  $('btnSavePreset').addEventListener('click', saveFilterPreset);
  $('btnManagePresets').addEventListener('click', showPresetModal);

  // 槽位下拉由全局 buildSlotOptions 维护，筛选变化时在 renderItemList 中刷新

  // 短板建议
  $('diagnosis').addEventListener('click', function (e) {
    var chip = e.target.closest('[data-suggest-id]');
    if (chip) equipFromSuggest(chip.dataset.suggestId, chip.dataset.suggestSlot);
  });

  // 套装项点击 → 查看套装部件
  $('setPanel').addEventListener('click', function (e) {
    var item = e.target.closest('[data-set-name]');
    if (!item) return;
    showSetModal(item.dataset.setName);
  });

  // 宝石登记
  $('gemPanel').addEventListener('change', function (e) {
    var sel = e.target.closest('[data-gem-slot]');
    if (!sel) return;
    var p = currentPlan();
    if (!p) return;
    var key = sel.dataset.gemSlot;
    if (sel.value) p.gems[key] = { stat: sel.value };
    else delete p.gems[key];
    p.dirty = true;
    renderGemEnchantCraft();
  });

  // 附魔选择
  $('enchantPanel').addEventListener('change', function (e) {
    var sel = e.target.closest('[data-ench-slot]');
    if (!sel) return;
    var p = currentPlan();
    if (!p) return;
    if (sel.value) p.enchants[sel.dataset.enchSlot] = sel.value;
    else delete p.enchants[sel.dataset.enchSlot];
    p.dirty = true;
    toast('已登记附魔（数值数据源未提供，不计入估算）');
  });

  // 方案管理视图
  $('planGrid').addEventListener('click', function (e) {
    var open = e.target.closest('[data-open-id]');
    if (open) { switchPlan(open.dataset.openId); switchView('workbench'); return; }
    var rn = e.target.closest('[data-rename-id]');
    if (rn) { renamePlan(rn.dataset.renameId); return; }
    var cp = e.target.closest('[data-copy-id]');
    if (cp) { copyPlan(cp.dataset.copyId); return; }
    var cm = e.target.closest('[data-cmp-id]');
    if (cm) {
      if (!$('cmpSelectA').value) $('cmpSelectA').value = cm.dataset.cmpId;
      else if (!$('cmpSelectB').value) $('cmpSelectB').value = cm.dataset.cmpId;
      else { $('cmpSelectA').value = cm.dataset.cmpId; }
      switchView('compare'); renderCompare(); return;
    }
    var sh = e.target.closest('[data-share-id]');
    if (sh) { sharePlan(sh.dataset.shareId); return; }
    var fv = e.target.closest('[data-fav-id]');
    if (fv) { toggleFavorite(fv.dataset.favId); return; }
    var dl = e.target.closest('[data-del-id]');
    if (dl) { deletePlan(dl.dataset.delId); return; }
  });

  // 对比视图
  $('btnRefreshCmp').addEventListener('click', renderCompare);
  $('btnSwapCmp').addEventListener('click', function () {
    var a = $('cmpSelectA').value, b = $('cmpSelectB').value;
    $('cmpSelectA').value = b; $('cmpSelectB').value = a;
    renderCompare();
  });
  $('btnNewFromA').addEventListener('click', function () { duplicateFromCompare($('cmpSelectA').value); });
  $('btnNewFromB').addEventListener('click', function () { duplicateFromCompare($('cmpSelectB').value); });
  $('cmpSelectA').addEventListener('change', renderCompare);
  $('cmpSelectB').addEventListener('change', renderCompare);

  // 弹层
  $('modalClose').addEventListener('click', closeItemModal);
  $('itemModal').addEventListener('click', function (e) { if (e.target === $('itemModal')) closeItemModal(); });
  $('modalBody').addEventListener('click', function (e) {
    var b = e.target.closest('[data-track-seg]');
    if (b) { modalTrack = b.dataset.trackSeg; renderModalBody(getItem(lastModalId)); }
  });
  $('confirmCancel').addEventListener('click', closeConfirm);
  $('confirmOk').addEventListener('click', function () { if (confirmCb) confirmCb(); closeConfirm(); });
  $('confirmModal').addEventListener('click', function (e) { if (e.target === $('confirmModal')) closeConfirm(); });
  $('formClose').addEventListener('click', closeForm);
  $('formCancel').addEventListener('click', closeForm);
  $('formOk').addEventListener('click', function () { if (formCb) { var r = formCb(readForm()); if (r !== false) closeForm(); } });
  $('formModal').addEventListener('click', function (e) { if (e.target === $('formModal')) closeForm(); });

  // 数据页来源卡片展开
  $('sourceCards').addEventListener('click', function (e) {
    var card = e.target.closest('[data-source]');
    if (!card) return;
    showSourceModal(card.dataset.source);
  });

  // 导入（通过方案视图；顶部无独立按钮，绑定快捷键不便，此处用方案卡片外入口）
  // 增加一个隐藏的导入触发：方案管理面板标题栏按钮
  // 动态创建一个导入按钮到方案面板
  var plansPanel = document.querySelector('#view-plans .panel');
  if (plansPanel && !document.getElementById('btnImport')) {
    var h2 = plansPanel.querySelector('h2');
    var imp = el('button', 'small', '导入 JSON');
    imp.id = 'btnImport';
    imp.addEventListener('click', importPlan);
    h2.appendChild(imp);
  }

  // 键盘 ESC
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeItemModal(); closeConfirm(); closeForm(); }
  });

  // 离开前保存，避免丢失
  window.addEventListener('beforeunload', function () {
    if (currentPlan() && currentPlan().dirty) saveCurrent(true);
  });

  // hash 变化（分享链接）
  window.addEventListener('hashchange', function () {
    var h = location.hash.substring(1);
    if (h) loadFromHash();
  });
}

function switchView(view) {
  ['workbench', 'plans', 'compare', 'data'].forEach(function (v) {
    $('view-' + v).classList.toggle('hidden', v !== view);
  });
  document.querySelectorAll('.nav-tab').forEach(function (t) {
    t.classList.toggle('active', t.dataset.view === view);
  });
  if (view === 'compare') renderCompare();
  if (view === 'data') renderDataView();
  if (view === 'plans') renderPlansView();
  if (typeof window.scrollTo === 'function') { try { window.scrollTo(0, 0); } catch (e) {} }
}

function duplicateFromCompare(id) {
  var src = getPlan(id);
  if (!src) { toast('请选择有效的源方案', 'err'); return; }
  if (plans.length >= PLAN_CAPACITY) { toast('已达方案数量上限', 'err'); return; }
  var c = JSON.parse(JSON.stringify(src));
  c.id = uid('plan_');
  c.name = src.name + '（新变体）';
  c.createdAt = Date.now(); c.updatedAt = Date.now();
  c.dirty = true;
  plans.unshift(c);
  currentId = c.id;
  persistPlans();
  renderAll();
  switchView('workbench');
  toast('已基于「' + src.name + '」新建变体', 'ok');
}

function showSetModal(setName) {
  $('modalTitle').textContent = '套装：' + setName;
  var sub = $('modalSub'); clear(sub);
  var pieces = D.items.filter(function (it) { return it.set === setName; });
  sub.appendChild(el('span', 'badge set', pieces.length + ' 件部件'));
  var p = currentPlan();
  var equippedCount = 0;
  if (p) SLOTS.forEach(function (sl) { for (var i = 0; i < sl.count; i++) { var it = getItem(p.slots[sl.key + '_' + i]); if (it && it.set === setName) equippedCount++; } });
  sub.appendChild(el('span', 'badge ' + (equippedCount >= 2 ? 'ok' : (equippedCount === 1 ? 'miss' : '')), '本方案已穿 ' + equippedCount + ' 件'));
  var body = $('modalBody'); clear(body);
  body.appendChild(el('h4', '', '套装部件'));
  pieces.sort(function (a, b) { return a.slot.localeCompare(b.slot); }).forEach(function (it) {
    var row = el('div', 'item-row');
    row.dataset.itemId = String(it.id);
    row.dataset.slot = it.slot;
    var top = el('div', 'item-row-top');
    top.appendChild(el('span', 'ir-name', it.name));
    top.appendChild(el('span', 'ir-ilvl', '装等 ' + it.ilvl + ' · ' + slotName(it.slot)));
    row.appendChild(top);
    var st = it.stats || {};
    var det = el('div', 'item-row-stats');
    if (st.primary) det.appendChild(statPill('主属性', st.primary, 'primary'));
    if (st.stamina) det.appendChild(statPill('耐力', st.stamina, 'stam'));
    SUB_STATS.forEach(function (k) { if (st[k]) det.appendChild(statPill(STAT_META[k].label, st[k], k)); });
    row.appendChild(det);
    body.appendChild(row);
  });
  body.appendChild(el('p', 'note', '点击部件可直接装配到对应槽位。'));
  $('itemModal').classList.add('open');
  // 套装弹层内点击部件 → 装配
  body.onclick = function (e) {
    var row = e.target.closest('[data-item-id]');
    if (row) {
      var sl = SLOTS.filter(function (s) { return s.key === row.dataset.slot; })[0];
      if (sl) {
        for (var i = 0; i < sl.count; i++) {
          if (!currentPlan().slots[sl.key + '_' + i]) { equipItem(sl.key + '_' + i, row.dataset.itemId); closeItemModal(); return; }
        }
      }
    }
  };
}

function showSourceModal(sourceId) {
  var items = D.items.filter(function (it) { return it.sourceType === sourceId; });
  $('modalTitle').textContent = '来源：' + (SOURCE_LABEL[sourceId] || sourceId);
  var sub = $('modalSub'); clear(sub);
  sub.appendChild(el('span', 'badge', items.length + ' 件装备'));
  sub.appendChild(el('span', 'badge ' + 'src-' + sourceId, sourceDesc(sourceId)));
  var body = $('modalBody'); clear(body);
  body.appendChild(el('h4', '', '该来源装备列表'));
  items.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'zh'); }).forEach(function (it) {
    var row = el('div', 'item-row');
    var top = el('div', 'item-row-top');
    var nm = el('span', 'ir-name', it.name);
    nm.style.cursor = 'pointer';
    nm.dataset.modal = String(it.id);
    top.appendChild(nm);
    top.appendChild(el('span', 'ir-ilvl', '装等 ' + it.ilvl));
    row.appendChild(top);
    var meta = el('div', 'item-row-meta');
    if (it.set) meta.appendChild(el('span', 'badge set', it.set));
    if (it.sockets > 0) meta.appendChild(el('span', 'badge', '宝石 ' + it.sockets));
    if (it.ilvlNote && !hasRealStats(it)) meta.appendChild(el('span', 'badge miss', '数值未公开'));
    row.appendChild(meta);
    body.appendChild(row);
  });
  $('itemModal').classList.add('open');
  body.onclick = function (e) {
    var nm = e.target.closest('[data-modal]');
    if (nm) { closeItemModal(); openItemModal(nm.dataset.modal); }
  };
}

/* ==========================================================================
 * 19. 初始化
 * ========================================================================*/
function init() {
  if (!D) {
    $('dataBadge').textContent = '数据未加载';
    $('dataBadge').style.color = 'var(--danger)';
    toast('数据文件未加载，功能不可用', 'err');
    return;
  }
  loadStore();
  loadFilters();
  // 若无任何方案，创建一个默认空方案（未保存状态由 dirty 控制）
  if (!plans.length) {
    var plan = newPlan('我的配装', '', '', D.tracks.length ? D.tracks[D.tracks.length - 1].id : '');
    plans.push(plan);
    currentId = plan.id;
    persistPlans();
  }
  bindEvents();
  renderAll();
  // 尝试从分享链接载入
  if (location.hash && location.hash.length > 1) loadFromHash();
}

// 调试 / 自测钩子
window.WOWPlanner = {
  app: {
    state: state,
    get plans() { return plans; },
    currentPlan: currentPlan, getCurrentPlan: currentPlan,
    currentId: function () { return currentId; },
    saveCurrent: saveCurrent, switchPlan: switchPlan, switchView: switchView,
    createPlanFlow: createPlanFlow, computeStats: planStats, computeScore: computeScore,
    poolForSpec: poolForSpec, classIdForSpec: classIdForSpec, classAllowsItem: classAllowsItem,
    DIM_WEIGHTS: DIM_WEIGHTS, planStats: planStats,
    buildSimcString: buildSimcString, parseSimcString: parseSimcString, simcExportCurrent: simcExportCurrent, simcImportDialog: simcImportDialog,
    CLASS_ARMOR: CLASS_ARMOR, CLASS_WEAPONS: CLASS_WEAPONS, SOURCES: SOURCES, SOURCES_LENGTH: SOURCES.length,
    getItem: getItem, filters: filters, renderAll: renderAll,
    equipItem: equipItem, unequipSlot: unequipSlot,
    exportPlan: exportPlan, sharePlan: sharePlan, importPlan: importPlan,
    SLOTS: SLOTS, TOTAL_SLOTS: TOTAL_SLOTS, SOURCES: SOURCES, PLAN_CAPACITY: PLAN_CAPACITY,
    setFilter: function (f) { for (var k in f) filters[k] = f[k]; },
    reloadPlans: function () { loadStore(); },
    saveFilterPreset: saveFilterPreset, applyFilterPreset: applyFilterPreset,
    deleteFilterPreset: deleteFilterPreset, renameFilterPreset: renameFilterPreset,
    getPresets: function () { return savedFilters; },
  },
};

init();
})();
