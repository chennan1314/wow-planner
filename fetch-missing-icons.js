const fs=require('fs'),https=require('https');
global.window={};require('./real_data.js');const items=window.WOW_REAL_DATA.items;const icons=require('./work/intermediate/item-icons.json');const md=require('./work/intermediate/md-full3.json');
function slug(s){return String(s).normalize('NFKD').replace(/[^\x00-\x7F]/g,'').replace(/['’]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')}
function get(u){return new Promise(resolve=>{https.get(u,{headers:{'User-Agent':'Mozilla/5.0'}},r=>{let s='';r.on('data',c=>s+=c);r.on('end',()=>resolve({status:r.statusCode,text:s,url:u}));}).on('error',()=>resolve({status:0,text:'',url:u}))})}
(async()=>{const miss=items.filter(x=>!icons[String(x.id)]);const q=miss.slice();let out={...icons},done=0;
 async function worker(){while(q.length){const it=q.shift();const g=md[String(it.id)];if(!g||!g.name){done++;continue}const u='https://www.mythicdrake.com/items/'+slug(g.name)+'-'+it.id+'/';const r=await get(u);const m=r.text.match(/https:\/\/render\.worldofwarcraft\.com\/[^"'\\]+?\/icons\/56\/\d+\.jpg/);if(m)out[it.id]=m[0];done++;if(done%20===0)console.log(done+'/'+miss.length)}}
 await Promise.all(Array.from({length:8},worker));fs.writeFileSync('work/intermediate/item-icons.json',JSON.stringify(out,null,2));console.log('coverage',Object.keys(out).length+'/'+items.length,'new',Object.keys(out).length-Object.keys(icons).length)
})()
