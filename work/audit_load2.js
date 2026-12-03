const fs = require('fs');
const { JSDOM, VirtualConsole } = require('jsdom');

const errors = [], logs = [];
const vc = new VirtualConsole();
vc.on('jsdomError', function(e){ errors.push({type:'jsdomError', message: e.message, detail: (e.detail&&e.detail.stack)||''}); });
vc.on('error', function(){ errors.push({type:'console.error', message: Array.prototype.map.call(arguments,String).join(' ')}); });
vc.on('warn', function(){ logs.push({type:'warn', message: Array.prototype.map.call(arguments,String).join(' ')}); });
vc.on('log', function(){ logs.push({type:'log', message: Array.prototype.map.call(arguments,String).join(' ')}); });

JSDOM.fromURL('http://localhost:8137/index.html', {
  runScripts:'dangerously', resources:'usable', pretendToBeVisual:true, virtualConsole:vc,
}).then(function(dom){
  setTimeout(function(){
    const w=dom.window;
    console.log('window errors:', JSON.stringify(errors,null,2));
    console.log('logs:', JSON.stringify(logs,null,2));
    console.log('dataBadge:', w.document.getElementById('dataBadge').textContent);
    console.log('classSel opts:', w.document.getElementById('classSel').options.length);
    console.log('specSel opts:', w.document.getElementById('specSel').options.length);
    console.log('slot cards:', w.document.querySelectorAll('.slot-card').length);
    console.log('checklist:', w.document.querySelectorAll('#checklist li').length);
    console.log('source cards:', w.document.querySelectorAll('#sourceGrid .source-card').length);
    console.log('track items:', w.document.querySelectorAll('#trackList .track-item').length);
    console.log('sourceInfo li:', w.document.querySelectorAll('#sourceInfo li').length);
    console.log('raidList divs:', w.document.querySelectorAll('#raidList div').length);
    console.log('dungeonList divs:', w.document.querySelectorAll('#dungeonList div').length);
    console.log('dataNote len:', w.document.getElementById('dataNote').textContent.length);
    console.log('gemPanel:', w.document.getElementById('gemPanel').textContent.slice(0,80));
    dom.window.close();
  },3000);
}).catch(function(e){ console.log('fromURL err',e); });
