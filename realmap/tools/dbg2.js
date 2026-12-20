const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1000,height:700}});p.on('pageerror',e=>console.log('ERR',e));
await p.goto('http://localhost:8765/');await p.waitForFunction(()=>!document.getElementById('load'),null,{timeout:180000});
await p.evaluate(()=>__drive.startAP('City garage to Warm Lake garage'));
await p.evaluate(()=>__drive.sim(40));
await p.evaluate(()=>{window.__in=null});console.log(await p.evaluate(()=>JSON.stringify(__drive.apInput())));console.log(await p.evaluate(()=>{const A=__drive.AP,T=__drive.T;return JSON.stringify({i:A.i,near:A.pts.slice(A.i-2,A.i+4),cls:A.cls.slice(A.i-2,A.i+4),T:[T.x,T.y,T.h,T.v,T.steer],cum:A.cum.slice(A.i-2,A.i+4)})}));
await p.screenshot({path:'/tmp/out/dbg.png'});await b.close()})();
