const fs=require('fs'),path=require('path');
const {JSDOM,VirtualConsole}=require('jsdom');
const dir=path.join(__dirname,'..');
let html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const rd=fs.readFileSync(path.join(dir,'real_data.js'),'utf8');
html=html.replace('<script src="real_data.js"></script>','<script>'+rd+'</script>');
html=html.replace('// ---------- 初始化 ----------','window.__A={setState,getState,b64encode,b64decode,renderAll};// ---------- 初始化 ----------');
const errors=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>errors.push(e.message));
const dom=new JSDOM(html,{url:'http://localhost/index.html',runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document,A=w.__A;
const out={};

// build a state with Chinese name + emoji
const st={classId:'8',specId:'62',name:'我的方案🎮「测试」',slots:{head_0:271510,finger_0:268252}};
A.setState(st);
const encoded=A.b64encode(JSON.stringify(st));
out.encoded=encoded;
out.decoded=A.b64decode(encoded);
out.roundtrip = JSON.parse(A.b64decode(encoded)).name === st.name;

// simulate hash load with new JSDOM
const hash=encoded;
const dom2=new JSDOM(html.replace('<script src="real_data.js"></script>','<script>'+rd+'</script>'),{url:'http://localhost/index.html#'+hash,runScripts:'dangerously',pretendToBeVisual:true,virtualConsole:vc});
const w2=dom2.window;
setTimeout(()=>{
  out.hashLoadedName=w2.document.getElementById('planName').value;
  out.hashLoadedSlots=JSON.stringify(w2.__A.getState().slots);
  out.hashLoadedSpec=w2.__A.getState().specId;
  out.hashToast=w2.document.getElementById('toast').textContent;
  out.errors2=errors.slice();
  console.log(JSON.stringify(out,null,2));
  dom2.window.close();
},500);
dom.window.close();
