const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1000,height:700}});
await p.goto('http://localhost:8765/');await p.waitForFunction(()=>!document.getElementById('load'),null,{timeout:180000});
await p.evaluate(()=>__drive.startAP('City garage to Warm Lake garage'));
for(let i=0;i<12;i++){const s=await p.evaluate(()=>__drive.sim(30));console.log(JSON.stringify(s));if(s.hits>0){break}}
await p.evaluate(()=>{const d=__drive;});await p.waitForTimeout(300);await p.screenshot({path:'/tmp/out/dbg.png'});
console.log(await p.evaluate(()=>{const A=__drive.AP;return JSON.stringify({i:A.i,n:A.pts.length,near:A.pts.slice(A.i-3,A.i+6),cls:A.cls.slice(A.i-3,A.i+6)})}));
await b.close()})();
