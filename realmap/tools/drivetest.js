const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:800}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()=='error')errs.push(m.text())});
const t0=Date.now();await p.goto('http://localhost:8765/');await p.waitForFunction(()=>!document.getElementById('load'),null,{timeout:180000});console.log('load ms',Date.now()-t0);
await p.waitForTimeout(1500);await p.screenshot({path:'/tmp/out/d-start.png'});
// manual drive: gas 6 s
await p.keyboard.down('w');await p.waitForTimeout(6000);await p.keyboard.up('w');await p.screenshot({path:'/tmp/out/d-manual.png'});console.log('manual',JSON.stringify(await p.evaluate(()=>__drive.stats())));
const R=Object.keys(await p.evaluate(()=>Object.fromEntries(Object.keys(__drive).map(k=>[k,1]))));
const route=process.argv[2]||'City garage to Warm Lake garage';
await p.evaluate(r=>__drive.startAP(r),route);
let n=0;const shots=JSON.parse(process.argv[3]||'[]');
for(let i=0;i<200;i++){const s=await p.evaluate(()=>__drive.sim(60));
 if(i%5==0)console.log(JSON.stringify(s));
 if(shots.includes(i)){await p.waitForTimeout(400);await p.screenshot({path:`/tmp/out/d-ap-${i}.png`})}
 if(s.done){console.log('DONE',JSON.stringify(s));break}}
// real-time fps check while driving on autopilot
await p.evaluate(r=>__drive.startAP(r),route);await p.waitForTimeout(8000);console.log('realtime',JSON.stringify(await p.evaluate(()=>__drive.stats())));
console.log('errors',errs.slice(0,5));await b.close()})();
