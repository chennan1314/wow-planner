const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const dir = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const rd = fs.readFileSync(path.join(dir, 'real_data.js'), 'utf8');
// inline real_data.js and expose internals for auditing (temp copy only)
html = html.replace('<script src="real_data.js"></script>', '<script>'+rd+'</script>');
html = html.replace('// ---------- 初始化 ----------',
  'window.__audit={SLOTS,SOURCES,STATE_INIT:state,getItems,getItem,getItemsBySlot,getItemsForSpec,roleForSpec,ROLE_WEIGHTS,fmt,pct,b64encode,b64decode,renderAll,renderAttrs,renderChecklist,renderSlots,renderItemList,switchTab,setState,getState,setStateRaw:setState};' +
  '// ---------- 初始化 ----------');

const errors = [], logs = [];
const vc = new VirtualConsole();
vc.on('jsdomError', function(e){ errors.push('jsdomError: '+e.message+'\n'+((e.detail&&e.detail.stack)||'')); });
vc.on('error', function(){ errors.push('console.error: '+Array.prototype.map.call(arguments,String).join(' ')); });

const dom = new JSDOM(html, { url:'http://localhost/index.html', runScripts:'dangerously', pretendToBeVisual:true, virtualConsole:vc });
const w = dom.window;
const d = w.document;

function click(el){ if(!el) throw new Error('click: element missing'); el.dispatchEvent(new w.Event('click',{bubbles:true})); }
function setVal(el,v){ el.value=v; el.dispatchEvent(new w.Event('change',{bubbles:true})); }
function txt(id){ const e=d.getElementById(id); return e?e.textContent:'<missing '+id+'>'; }

const out = {};
try {
  out.errorsAtLoad = errors.slice();
  const A = w.__audit;
  out.hasAudit = !!A;

  // 1) class/spec selector
  out.classOptions = Array.from(d.getElementById('classSel').options).map(o=>o.value+':'+o.textContent);
  setVal(d.getElementById('classSel'),'8'); // 法师
  out.specOptionsAfterClass8 = Array.from(d.getElementById('specSel').options).map(o=>o.value+':'+o.textContent);
  setVal(d.getElementById('specSel'),'62'); // 法师奥术
  out.stateSpec = A.SLOTS ? w.__audit : null;

  // 2) equip a head item for spec 62
  const headItems = A.getItemsForSpec('head');
  out.headItemsCountSpec62 = headItems.length;
  out.headItemsSample = headItems.slice(0,3).map(i=>i.id+':'+i.name+' ilvl'+i.ilvl);
  const first = headItems[0];
  if(first){
    // click first slot card (head_0)
    const cards = d.querySelectorAll('.slot-card');
    out.slotCards = cards.length;
    click(cards[0]);
    out.pickerVisible = d.getElementById('itemPicker').style.display;
    const rows = d.querySelectorAll('#itemList .item-row');
    out.itemRowsAfterOpen = rows.length;
    // click first row
    click(rows[0]);
    out.equippedAfter = A.getState().slots;
    out.avgIlvl = txt('avgIlvl');
    out.equippedCount = txt('equippedCount');
    out.planScore = txt('planScore');
    out.primarySum = txt('primarySum');
    out.attrRows = d.querySelectorAll('#attrPanel .stat-row').length;
    out.checklistTexts = Array.from(d.querySelectorAll('#checklist li')).map(li=>li.textContent);
    out.setPanel = txt('setPanel');
    // remove
    const btns = d.querySelectorAll('.slot-card .btn');
    out.unloadBtns = btns.length;
    if(btns[0]){ click(btns[0]); out.afterUnload = txt('equippedCount'); }
  }

  // 3) source filter + search
  click(d.querySelectorAll('.slot-card')[0]);
  setVal(d.getElementById('itemSrcFilter'),'raid');
  out.rowsRaidFilter = d.querySelectorAll('#itemList .item-row').length;
  const si = d.getElementById('itemSearch'); si.value='不存在的装备xyz'; si.dispatchEvent(new w.Event('input',{bubbles:true}));
  out.rowsNoResult = d.querySelectorAll('#itemList .item-row').length;
  out.noResultText = txt('itemList');
  si.value=''; si.dispatchEvent(new w.Event('input',{bubbles:true}));
  setVal(d.getElementById('itemSrcFilter'),'');

  // 4) tabs
  ['gem','source','data','plan'].forEach(t=>{ w.switchTab(t); out['tab_'+t+'_planDisplay'] = d.getElementById('tab-plan').style.display; });

  // 5) b64 roundtrip unicode
  const samples=['我的配装','测试🎮emoji','套装「光明使者」','{\"name\":\"中文\",\"slots\":{}}'];
  out.b64 = samples.map(s=>{ const e=A.b64encode(s); const d2=A.b64decode(e); return {ok:d2===s, enc:e, dec:d2}; });
  // roundtrip through JSON
  out.jsonRoundtrip = samples.map(s=>{ const enc=A.b64encode(JSON.stringify(s)); const dec=JSON.parse(A.b64decode(enc)); return {ok:dec===s}; });

  // 6) roleForSpec classification for all specs
  const ROLE = A.roleForSpec;
  out.roleMap = Object.keys(w.WOW_REAL_DATA.specMap).map(k=>[w.WOW_REAL_DATA.specMap[k], ROLE(k)]);

  // 7) import/export roundtrip via setState
  const st = A.getState(); st.slots['head_0']=first?first.id:null;
  A.setStateRaw(st);
  const st2 = JSON.parse(JSON.stringify(st));
  A.setStateRaw(st2);
  out.importExportRoundtrip = JSON.stringify(A.getState().slots)===JSON.stringify(st.slots);

  // 8) getItem missing id
  out.getItemMissing = A.getItem('no-such-id-999999');

  // 9) pct edge: per=0
  out.pctZero = A.pct(100,0);

  // 10) empty state checklist
  A.SLOTS.forEach(s=>{for(let i=0;i<s.count;i++){ w.__audit.setStateRaw({slots:{}}); }});
  // reset all
  A.setStateRaw({slots:{}});
  w.__audit.setStateRaw({slots:{}});
  A.renderAll();
  out.emptyChecklist = Array.from(d.querySelectorAll('#checklist li')).map(li=>li.textContent);
  out.emptyScore = txt('planScore');
  out.emptyAvg = txt('avgIlvl');

  out.runtimeErrors = errors.slice();
} catch(e){
  out.harnessError = e.message + '\n' + e.stack;
  out.runtimeErrors = errors.slice();
}
console.log(JSON.stringify(out,null,2));
dom.window.close();
