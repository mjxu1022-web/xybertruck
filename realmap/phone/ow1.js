const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,isMobile:true,hasTouch:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
const t0=Date.now();await p.goto('http://localhost:8770/');await p.waitForFunction("!document.getElementById('load')",null,{timeout:120000});console.log('load ms',Date.now()-t0);
await p.waitForTimeout(3000);await p.screenshot({path:'/tmp/out/ow-start.png'});console.log(JSON.stringify(await p.evaluate(()=>__ow.stats())));
await p.keyboard.down('w');await p.keyboard.down('d');await p.waitForTimeout(6000);await p.screenshot({path:'/tmp/out/ow-drive.png'});await p.keyboard.up('w');await p.keyboard.up('d');
console.log(JSON.stringify(await p.evaluate(()=>__ow.stats())));console.log(errs.slice(0,5));await b.close()})();
