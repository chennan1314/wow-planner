const fs=require('fs'),path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const dir=path.join(__dirname,'..');
let html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const rd=fs.readFileSync(path.join(dir,'real_data.js'),'utf8');
html=html.replace('<script src="real_data.js"></script>','<script>'+rd+'</script>');
html=html.replace('// ---------- 初始化 ----------','window.__A={SLOTS,getItem,getItems,getItemsForSpec,roleForSpec,setState,getState,renderAll,renderChecklist,renderItemList,switchTab,pct,b64encode,b64decode,upgradeHint};\nwindow.__getSel=function(){return {classVal:document.getElementById("classSel").value,specVal:document.getElementById("specSel").value};};// ---------- 初始化 ----------');
const errors=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{url:'http://localhost/index.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document,A=w.__A;
const out={};
function setVal(el,v){el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}));}
function setInput(el,v){el.value=v;el.dispatchEvent(new w.Event('input',{bubbles:true}));}
function clickCard(i){d.querySelectorAll('.slot-card')[i].dispatchEvent(new w.Event('click',{bubbles:true}));}

try{
out.errorsAtLoad=errors.slice();
out.windowHasRenderItemList = typeof w.renderItemList;
out.searchHandlersBound = true; // we'll test by behavior

// 1) selector per class (incl. shaman)
out.classSpecCounts={};
Array.from(d.getElementById('classSel').options).forEach(o=>{
  if(o.value){ setVal(d.getElementById('classSel'),o.value); out.classSpecCounts[o.value+' '+o.textContent]=Array.from(d.getElementById('specSel').options).map(x=>x.value+':'+x.textContent); }
});
setVal(d.getElementById('classSel'),'');
out.specCountNoClass=Array.from(d.getElementById('specSel').options).length;

// 2) search behavior (P0-1 fix verification)
setVal(d.getElementById('classSel'),'8'); setVal(d.getElementById('specSel'),'62');
clickCard(0);
const before=d.querySelectorAll('#itemList .item-row').length;
const s=d.getElementById('itemSearch');
setInput(s,'zz绝对不存在zz');
const after=d.querySelectorAll('#itemList .item-row').length;
out.searchBefore=before; out.searchAfterNoResult=after;
out.noResultText=d.getElementById('itemList').textContent;
setInput(s,'翡翠');
out.searchAfter翡翠=d.querySelectorAll('#itemList .item-row').length;
setInput(s,'');
const sf=d.getElementById('itemSrcFilter');
sf.value='labyrinth'; sf.dispatchEvent(new w.Event('change',{bubbles:true}));
out.rowsLabyrinthFilter=d.querySelectorAll('#itemList .item-row').length;
out.labyrinthRowText=d.getElementById('itemList').textContent.slice(0,120);
sf.value=''; sf.dispatchEvent(new w.Event('change',{bubbles:true}));
out.errorsDuringSearch=errors.slice();

// 3) DR mark + pct
const all=A.getItems();
const byslot={}; all.forEach(i=>{(byslot[i.slot]=byslot[i.slot]||[]).push(i);});
Object.keys(byslot).forEach(k=>byslot[k].sort((a,b)=>(b.stats.crit||0)-(a.stats.crit||0)));
const st={};
['head','neck','back','shoulder','chest','wrist','hands','waist','legs','feet','mainHand','offHand'].forEach(k=>{st[k+'_0']=byslot[k][0].id;});
st['finger_0']=byslot['finger'][0].id; st['finger_1']=byslot['finger'][1].id;
st['trinket_0']=byslot['trinket'][0].id; st['trinket_1']=byslot['trinket'][1].id;
A.setState({slots:st}); A.renderAll();
out.drMarkExists=!!d.querySelector('#attrPanel .dr-mark');
out.statValTexts=Array.from(d.querySelectorAll('#attrPanel .stat-val')).map(e=>e.textContent);
out.critBarText=d.querySelector('#attrPanel .stat-bar').textContent;
out.critBarWidth=d.querySelector('#attrPanel .stat-bar').style.width;
out.pct2471=A.pct(2471,46);

// 4) set counting non-listed sets
const bite=all.filter(i=>i.set==="Bite of Zul'jan");
const root=all.filter(i=>i.set==="Root Warden's Regalia");
A.setState({slots:{mainHand_0:bite[0].id,trinket_0:bite[2].id,feet_0:root[0].id,waist_0:root[1].id}});
A.renderAll();
out.setPanelNonListed=d.getElementById('setPanel').textContent;

// 5) empty checklist
A.setState({slots:{}}); A.renderAll();
out.emptyChecklist=Array.from(d.querySelectorAll('#checklist li')).map(li=>li.textContent);

// 6) import stale + selector sync
A.setState({slots:{head_0:271510,neck_0:268252}});
A.setState({name:'p',slots:{finger_0:268251}});
out.staleRetained=A.getState().slots.head_0===271510;
A.setState({classId:'1',specId:'71'}); setVal(d.getElementById('classSel'),'1'); setVal(d.getElementById('specSel'),'71');
A.setState({classId:'8',specId:'62',slots:{}});
out.afterImportUI=w.__getSel();
out.afterImportState=JSON.stringify({classId:A.getState().classId,specId:A.getState().specId});
out.afterForeignSpecRender_errors=errors.slice();

// 7) getItem missing + breakdown
out.getItemMissing=A.getItem('NOPE');
out.breakdownText=d.getElementById('breakdownPanel').textContent;

// 8) tabs
out.tabDisplay={};
['plan','gem','source','data'].forEach(t=>{A.switchTab(t);['plan','gem','source','data'].forEach(k=>{out.tabDisplay[t+'_'+k]=d.getElementById('tab-'+k).style.display;});});

// 9) role table
out.roleTable=Object.keys(w.WOW_REAL_DATA.specMap).map(k=>[w.WOW_REAL_DATA.specMap[k],A.roleForSpec(w.WOW_REAL_DATA.specMap[k])]);

// 10) b64 roundtrip
const sm=['我的方案🎮「测试」','套装「光明使者」'];
out.b64=sm.map(x=>{const e=A.b64encode(JSON.stringify(x));return {ok:JSON.parse(A.b64decode(e))===x};});

out.runtimeErrors=errors.slice();
}catch(e){ out.harnessError=e.message+'\n'+e.stack; }
console.log(JSON.stringify(out,null,2));
dom.window.close();
