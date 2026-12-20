// Drives the two real routes on the open-world page with a test autopilot (same input a player gives),
// on a phone-size screen, and reports time, top speed, crashes, off-road time and memory.
const {chromium}=require('playwright');const fs=require('fs');
const meta=JSON.parse(fs.readFileSync('/home/user/rm/drive/meta.json'));
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,isMobile:true,hasTouch:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto('http://localhost:8770/');await p.waitForFunction("!document.getElementById('load')",null,{timeout:120000});
await p.evaluate(()=>{window.requestAnimationFrame=()=>0});
for(const name of Object.keys(meta.routes).reverse()){const pts=meta.routes[name].pts;
 await p.evaluate(pts=>__ow.startTAP(pts),pts);let s,mem=0,k=0;
 for(;k<400;k++){s=await p.evaluate(()=>__ow.sim(30));mem=Math.max(mem,s.mem[0]);if(k%20==0)console.log(JSON.stringify(s));if(s.mph===0&&k>2){const t=await p.evaluate(()=>__ow.tap());if(t.done)break}const t=await p.evaluate(()=>__ow.tap());if(t.done)break}
 if(name.includes('SH-55')){await p.evaluate(()=>{__ow.setCam(1);__ow.draw()});}
 console.log('ROUTE',name,JSON.stringify(s),'peak map MB',mem,JSON.stringify(await p.evaluate(()=>__ow.tap())))}
console.log(errs.slice(0,5));await b.close()})();
