const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:900}});const errs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>{if(m.type()=='error')errs.push(m.text())});
await p.goto('file:///tmp/out/realmap.html');await p.waitForFunction(()=>!document.getElementById('load'),null,{timeout:120000});
const views=JSON.parse(process.argv[2]);
for(const [name,js] of views){await p.evaluate(js);await p.waitForTimeout(600);const t=Date.now();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await p.screenshot({path:'/tmp/out/'+name+'.png'});console.log(name,Date.now()-t,'ms')}
console.log('errors',errs);await b.close()})();
