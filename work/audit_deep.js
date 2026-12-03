const fs=require('fs'),path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const dir=path.join(__dirname,'..');
let html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const rd=fs.readFileSync(path.join(dir,'real_data.js'),'utf8');
html=html.replace('<script src="real_data.js"></script>','<script>'+rd+'</script>');
html=html.replace('// ---------- 初始化 ----------','window.__A={SLOTS,getItems,getItem,getItemsForSpec,roleForSpec,setState,getState,renderAll,renderItemList,SET_SLOTS_EXPORT:["head","shoulder","chest","hands","legs"]};// ---------- 初始化 ----------');
const errors=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{url:'http://localhost/index.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document;
const A=w.__A;
const out={};
out.renderItemListOnWindow = typeof w.renderItemList;
out.switchTabOnWindow = typeof w.switchTab;
out.exportPlanOnWindow = typeof w.exportPlan;

// role classification by spec NAME
out.roleByName = Object.keys(w.WOW_REAL_DATA.specMap).map(k=>[w.WOW_REAL_DATA.specMap[k], A.roleForSpec(w.WOW_REAL_DATA.specMap[k])]);

// dr-mark textContent check: equip an item with crit >= 1380
setVal(d.getElementById('classSel'),'8');
setVal(d.getElementById('specSel'),'62');
clickCard(0);
// equip an item with high crit to trigger DR
const items=A.getItemsForSpec('head');
// find item with crit>1380 among all items
const all=A.getItems();
const highCrit=all.filter(i=>(i.stats&&i.stats.crit||0)>=1380 && i.slot==='head')[0];
if(highCrit){ d.querySelectorAll('#itemList .item-row')[0] && 0; }
// Just directly set state and render
out.roleForCurrent = A.roleForSpec(w.WOW_REAL_DATA.specMap['62']);

// set counting test: equip Bite of Zul'jan pieces (mainHand x2? trinket) and Root Warden Regalia (feet, waist)
const biteItems=all.filter(i=>i.set==="Bite of Zul'jan");
const rootItems=all.filter(i=>i.set==="Root Warden's Regalia");
out.biteSlots=biteItems.map(i=>i.slot+'_'+(i.slot==='mainHand'?0:0)+' '+i.id);
out.rootSlots=rootItems.map(i=>i.slot+' '+i.id);
// equip mainHand_0, trinket_0, feet_0, waist_0
A.setState({slots:{}});
const s={};
s['mainHand_0']=biteItems[0]?biteItems[0].id:null;
s['trinket_0']=biteItems[biteItems.length-1]?biteItems[biteItems.length-1].id:null;
s['feet_0']=rootItems[0]?rootItems[0].id:null;
s['waist_0']=rootItems[1]?rootItems[1].id:null;
A.setState({slots:s});
A.renderAll();
out.setPanelWithNonListedSlots = d.getElementById('setPanel').textContent;
out.setPanelHtml = d.getElementById('setPanel').innerHTML;
out.checklistWithNonListedSets = Array.from(d.querySelectorAll('#checklist li')).map(li=>li.textContent);

// dr-mark rendering: find any item where crit>=1380 and equip
const high=all.find(i=>(i.stats.crit||0)>=1380);
out.hasHighCritItem = high? [high.id,high.name,high.slot,high.stats.crit]:null;
if(high){
  A.setState({slots:{}});
  A.setState({slots:{'head_0':high.id}});
  A.renderAll();
  const statVal=d.querySelector('#attrPanel .stat-val');
  out.statValText = statVal?statVal.textContent:'none';
  out.statValHtml = statVal?statVal.innerHTML:'none';
  out.drMarkPresent = d.querySelector('#attrPanel .dr-mark')?true:false;
}

// source panel "套装" label vs actual
out.counts = w.WOW_REAL_DATA.counts;
out.uniqueSetNames = [...new Set(w.WOW_REAL_DATA.items.filter(i=>i.set).map(i=>i.set))].length;
out.catalystItems = w.WOW_REAL_DATA.items.filter(i=>i.sourceType==='catalyst').length;
out.dataSourceInfoText = Array.from(d.querySelectorAll('#sourceInfo li')).map(li=>li.textContent);

// raid/dungeon structure
out.raids = w.WOW_REAL_DATA.raids.map(r=>({name:r.name,bosses:r.bosses.length, itemFieldOk:r.bosses.every(b=>Array.isArray(b.items))}));
out.dungeons = w.WOW_REAL_DATA.dungeons.map(x=>({name:x.name,loot:Array.isArray(x.loot)?x.loot.length:typeof x.loot}));

// renderItemList brokenness proof
clickCard(0);
const before=d.querySelectorAll('#itemList .item-row').length;
const search=d.getElementById('itemSearch');
search.value='zzz绝对不存在zzz';
search.dispatchEvent(new w.Event('input',{bubbles:true}));
const after=d.querySelectorAll('#itemList .item-row').length;
out.searchBefore=before; out.searchAfter=after;
out.searchNoResultText = d.getElementById('itemList').textContent;
// source filter change
const sf=d.getElementById('itemSrcFilter');
sf.value='raid'; sf.dispatchEvent(new w.Event('change',{bubbles:true}));
out.srcFilterAfter = d.querySelectorAll('#itemList .item-row').length;

out.runtimeErrors=errors;
console.log(JSON.stringify(out,null,2));
dom.window.close();

function setVal(el,v){el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}));}
function clickCard(i){d.querySelectorAll('.slot-card')[i].dispatchEvent(new w.Event('click',{bubbles:true}));}
