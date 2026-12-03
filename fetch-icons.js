const fs=require('fs');
const https=require('https');
const path=require('path');
const base=process.cwd();
const data=(()=>{global.window={};require('./real_data.js');return window.WOW_REAL_DATA.items})();
function get(url){return new Promise(resolve=>{https.get(url,{headers:{'User-Agent':'Mozilla/5.0'}},r=>{let s='';r.on('data',c=>s+=c);r.on('end',()=>resolve(s));}).on('error',()=>resolve(''))})}
(async()=>{
 const xml=await get('https://www.mythicdrake.com/sitemap-items.xml');
 const urls=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
 const byId={};for(const u of urls){const m=u.match(/-(\d+)\/$/);if(m)byId[m[1]]=u}
 const out={}; let done=0; const queue=data.slice();
 async function worker(){while(queue.length){const it=queue.shift();const u=byId[String(it.id)];if(!u){done++;continue}const t=await get(u);const m=t.match(/https:\/\/render\.worldofwarcraft\.com\/[^"'\\]+?\/icons\/56\/\d+\.jpg/);if(m)out[it.id]=m[0];done++;if(done%50===0)console.log(done+'/'+data.length)}}
 await Promise.all(Array.from({length:12},worker));
 fs.writeFileSync('work/intermediate/item-icons.json',JSON.stringify(out,null,2));console.log('icons',Object.keys(out).length+'/'+data.length)
})()
