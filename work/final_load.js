const {JSDOM,VirtualConsole}=require('jsdom');
const errors=[],logs=[];
const vc=new VirtualConsole();
vc.on('jsdomError',e=>errors.push(e.message));
vc.on('error',function(){errors.push('err:'+Array.prototype.map.call(arguments,String).join(' '));});
JSDOM.fromURL('http://localhost:8139/index.html',{runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,virtualConsole:vc}).then(dom=>{
  setTimeout(()=>{
    const w=dom.window,d=w.document;
    console.log('errors:',JSON.stringify(errors));
    console.log('slotCards',d.querySelectorAll('.slot-card').length,'checklist',d.querySelectorAll('#checklist li').length,'sourceCards',d.querySelectorAll('#sourceGrid .source-card').length,'tracks',d.querySelectorAll('#trackList .track-item').length,'sourceInfo',d.querySelectorAll('#sourceInfo li').length,'raidDivs',d.querySelectorAll('#raidList div').length,'dungeonDivs',d.querySelectorAll('#dungeonList div').length);
    dom.window.close();
  },3000);
});
