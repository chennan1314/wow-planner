const fs=require('fs'),path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const dir=path.join(__dirname,'..');
let html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const rd=fs.readFileSync(path.join(dir,'real_data.js'),'utf8');
html=html.replace('<script src="real_data.js"></script>','<script>'+rd+'</script>');
html=html.replace('// ---------- 初始化 ----------','window.__A={setState,getState,renderAll};\nwindow.__getSel=function(){return {classVal:document.getElementById(\"classSel\").value,specVal:document.getElementById(\"specSel\").value};};// ---------- 初始化 ----------');
const errors=[];
const vc=new VirtualConsole(); vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{url:'http://localhost/index.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document,A=w.__A;
function setVal(el,v){el.value=v;el.dispatchEvent(new w.Event('change',{bubbles:true}));}
const out={};
// 1) stale slot merging on partial import
A.setState({slots:{head_0:271510,neck_0:268252}}); A.renderAll();
out.beforeImportSlots=JSON.stringify(A.getState().slots);
A.setState({name:'partial',slots:{finger_0:268251}}); // import only finger
out.afterImportSlots=JSON.stringify(A.getState().slots);
out.staleRetained = A.getState().slots.head_0===271510 && A.getState().slots.neck_0===268252;

// 2) class selector not updated by import -> spec mismatch
A.setState({classId:'1',specId:'71'});
setVal(d.getElementById('classSel'),'1'); // UI = warrior
setVal(d.getElementById('specSel'),'71');
out.beforeImportUI=w.__getSel();
// now import mage plan
A.setState({classId:'8',specId:'62',slots:{}});
out.afterImportUI=w.__getSel();
out.afterImportState=JSON.stringify({classId:A.getState().classId,specId:A.getState().specId});
A.renderAll();
out.scoreWithForeignSpec=d.getElementById('planScore').textContent;
out.errors=errors.slice();

// 3) loadFromHash with foreign class (class already 1, hash says mage)
A.setState({classId:'1'});
setVal(d.getElementById('classSel'),'1');
const st={classId:'8',specId:'62',name:'外来方案',slots:{}};
const enc=w.b64encode(JSON.stringify(st));
w.location.hash=enc;
out.beforeHashUI=w.__getSel();
out.locationHashAssigned=w.location.hash.length>0;
out.errors3=errors.slice();
console.log(JSON.stringify(out,null,2));
dom.window.close();
