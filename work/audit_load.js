const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');

const dir = process.env.WOW_PLANNER_DIR || process.cwd();
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');

const errors = [];
const logs = [];
const vc = new VirtualConsole();
vc.on('jsdomError', (e) => {
  errors.push({ type: 'jsdomError', message: e.message, detail: (e.detail && e.detail.stack) || '' });
});
vc.on('error', (...a) => { errors.push({type:'console.error', message: a.map(String).join(' ')}); });
vc.on('warn', (...a) => { logs.push({type:'console.warn', message: a.map(String).join(' ')}); });
vc.on('log', (...a) => { logs.push({type:'console.log', message: a.map(String).join(' ')}); });

const dom = new JSDOM(html, {
  url: 'http://localhost:8000/index.html',
  runScripts: 'dangerously',
  resources: 'usable',
  pretendToBeVisual: true,
  virtualConsole: vc,
});

setTimeout(() => {
  const w = dom.window;
  console.log('=== LOADED ===');
  console.log('window errors captured:', JSON.stringify(errors, null, 2));
  console.log('console logs:', JSON.stringify(logs, null, 2));
  console.log('has WOW_REAL_DATA:', !!w.WOW_REAL_DATA);
  console.log('dataBadge:', w.document.getElementById('dataBadge').textContent);
  console.log('classSel options:', w.document.getElementById('classSel').options.length);
  console.log('specSel options:', w.document.getElementById('specSel').options.length);
  console.log('slot cards:', w.document.querySelectorAll('.slot-card').length);
  console.log('checklist items:', w.document.querySelectorAll('#checklist li').length);
  console.log('planScore:', w.document.getElementById('planScore').textContent);
  console.log('avgIlvl:', w.document.getElementById('avgIlvl').textContent);
  console.log('setPanel:', w.document.getElementById('setPanel').textContent);
  console.log('source cards:', w.document.querySelectorAll('#sourceGrid .source-card').length);
  console.log('track items:', w.document.querySelectorAll('#trackList .track-item').length);
  console.log('sourceInfo li:', w.document.querySelectorAll('#sourceInfo li').length);
  console.log('raidList divs:', w.document.querySelectorAll('#raidList div').length);
  console.log('dungeonList divs:', w.document.querySelectorAll('#dungeonList div').length);
  dom.window.close();
}, 3000);
