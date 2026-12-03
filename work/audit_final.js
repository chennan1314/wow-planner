const fs=require('fs'),path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const dir=path.join(__dirname,'..');
let html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const rd=fs.readFileSync(path.join(dir,'real_data.js'),'utf8');
html=html.replace('<script src="real_data.js"></script>','<script>'+rd+'</script>');
html=html.replace('// ---------- 初始化 ----------','window.__A={SLOTS,getItem,getItems,getItemsForSpec,roleForSpec,setState,getState,renderAll,renderChecklist,switchTab};\nwindow.__inject=function(){};// ---------- 初始化 ----------');
const errors=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{url:'http://localhost/index.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document,A=w.__A;
const out={};
function setVal(el,v){el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}));}
function clickCard(i){d.querySelectorAll('.slot-card')[i].dispatchEvent(new w.Event('click',{bubbles:true}));}

// A) all classes -> spec counts
out.classSpecCounts={};
d.getElementById('classSel').options;
Array.from(d.getElementById('classSel').options).forEach(o=>{ if(o.value){ setVal(d.getElementById('classSel'),o.value); const specs=Array.from(d.getElementById('specSel').options).map(x=>x.value+':'+x.textContent); out.classSpecCounts[o.value+' '+o.textContent]=specs; }});
// clear class
setVal(d.getElementById('classSel'),'');
out.specCountWhenNoClass=Array.from(d.getElementById('specSel').options).length;

// B) DR mark rendering with high totals
setVal(d.getElementById('classSel'),'8'); setVal(d.getElementById('specSel'),'62');
const all=A.getItems();
const byslot={}; all.forEach(i=>{(byslot[i.slot]=byslot[i.slot]||[]).push(i);});
Object.keys(byslot).forEach(k=>byslot[k].sort((a,b)=>((b.stats.crit||0)-(a.stats.crit||0))));
const slots=['head','neck','back','shoulder','chest','wrist','hands','waist','legs','feet','mainHand','offHand','finger','finger','trinket','trinket'];
const s={}; slots.forEach((k,idx)=>{ s[k+'_'+(k==='finger'||k==='trinket'? idx-12 : 0)] = byslot[k][0].id; });
// fix indices for finger/trinket
s['finger_0']=byslot['finger'][0].id; s['finger_1']=byslot['finger'][1].id;
s['trinket_0']=byslot['trinket'][0].id; s['trinket_1']=byslot['trinket'][1].id;
A.setState({slots:s}); A.renderAll();
out.drMarkElementExists = !!d.querySelector('#attrPanel .dr-mark');
out.statValTexts = Array.from(d.querySelectorAll('#attrPanel .stat-val')).map(e=>e.textContent);
out.statValHtmls = Array.from(d.querySelectorAll('#attrPanel .stat-val')).map(e=>e.innerHTML);
out.critBarText = d.querySelector('#attrPanel .stat-bar').textContent;
out.critBarOpacity = d.querySelector('#attrPanel .stat-bar').style.opacity;
out.checklistWhenDr = Array.from(d.querySelectorAll('#checklist li')).map(li=>li.textContent);

// C) breakdown panel gem/ench/writ always zero
const bd=d.getElementById('breakdownPanel').textContent;
out.breakdownText=bd;
out.gemEnchWritZero = /宝石 主 0/.test(bd) && /附魔 主 0/.test(bd) && /公函 主 0/.test(bd);

// D) DR-mark literal text confirmation
const one=byslot['head'][0];
A.setState({slots:{}}); A.setState({slots:{'head_0':one.id}}); A.renderAll();
out.singleItemStatValText=d.querySelector('#attrPanel .stat-val').textContent;

// E) duplicate same item in two slots allowed?
A.setState({slots:{'head_0':one.id,'neck_0':one.id}}); A.renderAll();
out.duplicateAllowed = A.getState().slots['head_0']===one.id && A.getState().slots['neck_0']===one.id;
out.dupChecklist = Array.from(d.querySelectorAll('#checklist li')).map(li=>li.textContent).filter(t=>t.includes('重复'));

// F) import with spec from another class / unknown ids
A.setState({slots:{}});
A.setState({classId:'1',specId:'71'});
setVal(d.getElementById('classSel'),'1');
out.specSelValueAfterImport = d.getElementById('specSel').value;
A.setState({specId:'1467'}); // 唤魔师 spec while classSel=战士
out.afterForeignSpecImport_stateSpecId = w.__A ? A.getState().specId : null;
out.specSelOptionCountAfterForeignSpec = Array.from(d.getElementById('specSel').options).map(o=>o.value);
out.specSelValueAfterForeignSpec = d.getElementById('specSel').value;
A.renderAll();
out.renderAfterForeignSpec_errors = errors.slice();

// G) unknown item id in slots
A.setState({slots:{'head_0':'BOGUS-999'}}); A.renderAll();
out.unknownIdRenderedCards = Array.from(d.querySelectorAll('.slot-card')).slice(0,1).map(c=>c.textContent);

// H) roleForSpec table from names
out.roleTable = Object.keys(w.WOW_REAL_DATA.specMap).map(k=>[w.WOW_REAL_DATA.specMap[k],A.roleForSpec(w.WOW_REAL_DATA.specMap[k])]);

// I) tabs
out.tabDisplay={};
['plan','gem','source','data'].forEach(t=>{ A.switchTab(t); ['plan','gem','source','data'].forEach(k=>{ out.tabDisplay[t+'_'+k]=d.getElementById('tab-'+k).style.display; }); });

out.runtimeErrors=errors.slice();
console.log(JSON.stringify(out,null,2));
dom.window.close();
