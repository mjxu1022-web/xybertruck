const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:800}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto('http://localhost:8765/');await p.waitForFunction(()=>!document.getElementById('load'),null,{timeout:180000});
await p.keyboard.down('w');await p.waitForTimeout(5000);await p.keyboard.up('w');console.log('manual',JSON.stringify(await p.evaluate(()=>__drive.stats())));
await p.evaluate(()=>__drive.startAP('Horseshoe Bend to Cascade on SH-55 (over the cut)'));
for(let i=0;i<60;i++){const s=await p.evaluate(()=>__drive.sim(30));console.log(JSON.stringify(s));if(i==2||i==5||i==9){await p.waitForTimeout(300);await p.screenshot({path:`/tmp/out/seam-drive-${i}.png`})}if(s.done)break}
console.log(errs);await b.close()})();
