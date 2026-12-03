const { chromium }=require('playwright-core');
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || undefined,args:['--no-sandbox']});
for(const cfg of [{name:'desktop',w:1440,h:900,mobile:false},{name:'mobile',w:390,h:844,mobile:true}]){
 const ctx=await browser.newContext({viewport:{width:cfg.w,height:cfg.h},deviceScaleFactor:1,ignoreHTTPSErrors:true,isMobile:cfg.mobile,hasTouch:cfg.mobile});
 const page=await ctx.newPage(); const errors=[];const bad=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});page.on('response',r=>{if(r.status()>=400)bad.push(r.status()+' '+r.url())});
 await page.goto('https://120.53.93.82/wow-plan/',{waitUntil:'networkidle',timeout:60000});await page.waitForTimeout(1000);
 const dims=await page.evaluate(()=>({body:document.body.scrollWidth,doc:document.documentElement.clientWidth,height:document.body.scrollHeight}));
 console.log(cfg.name,'viewport',cfg.w,'bodyWidth',dims.body,'height',dims.height,'overflow',dims.body>dims.doc);
 if(cfg.name==='mobile') await page.screenshot({path:'/tmp/final-mobile.png',fullPage:false});
 // open first slot and check chooser
 await page.locator('#slotGrid .slot-card').first().click(); await page.waitForTimeout(500);
 const picker=await page.locator('#itemPicker').evaluate(e=>{const r=e.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),t:Math.round(r.top),b:Math.round(r.bottom)}});
 const icons=await page.locator('#itemList img').evaluateAll(xs=>({total:xs.length,loaded:xs.filter(x=>x.complete&&x.naturalWidth>0).length,broken:xs.filter(x=>x.complete&&x.naturalWidth===0).length}));
 console.log(cfg.name,'picker',picker,'icons',icons,'errors',errors.slice(0,3),'httpErrors',bad.slice(0,3));
 if(cfg.name==='mobile') await page.screenshot({path:'/tmp/final-mobile-picker.png',fullPage:false});
 else await page.screenshot({path:'/tmp/final-desktop-picker.png',fullPage:false});
 await ctx.close();
}
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
