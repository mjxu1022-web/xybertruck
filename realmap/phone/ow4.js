// Real-time frame timing at 1x and 4x CPU throttle while driving the SH-55 route at speed, plus browser memory vs a blank page.
const {chromium}=require('playwright');const fs=require('fs');const {execSync}=require('child_process');
const rss=()=>+execSync("ps -eo rss,comm | grep -i -E 'chrom|headless' | awk '{s+=$1} END{print s}'").toString()/1024;
const meta=JSON.parse(fs.readFileSync('/home/user/rm/drive/meta.json'));
(async()=>{const b=await chromium.launch();const out={};
for(const url of ['http://localhost:8765/blank.html','http://localhost:8770/']){const ctx=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,isMobile:true,hasTouch:true});
 const p=await ctx.newPage();const cdp=await ctx.newCDPSession(p);await cdp.send('Performance.enable');const r0=rss();const t0=Date.now();await p.goto(url);
 if(url.includes('8770')){await p.waitForFunction("!document.getElementById('load')",null,{timeout:120000});out.load_ms=Date.now()-t0;
  const pts=meta.routes[Object.keys(meta.routes)[1]].pts;await p.evaluate(pts=>{__ow.startTAP(pts)},pts);await p.waitForTimeout(4000);
  for(const th of [1,4]){await cdp.send('Emulation.setCPUThrottlingRate',{rate:th});
   out['frame_ms_p50_p90_cpu'+th+'x']=await p.evaluate(()=>new Promise(res=>{const ts=[];let last=performance.now();function f(t){ts.push(t-last);last=t;if(ts.length<240)requestAnimationFrame(f);else{ts.sort((a,b)=>a-b);res([Math.round(ts[120]),Math.round(ts[216])])}}requestAnimationFrame(f)}));
   out['stats_'+th]=await p.evaluate(()=>__ow.stats())}
 }else await p.waitForTimeout(3000);
 const m=(await cdp.send('Performance.getMetrics')).metrics;out[url.includes('blank')?'blank':'ow']={heap_mb:Math.round(m.find(x=>x.name==='JSHeapUsedSize').value/1048576),rss_mb:Math.round(rss()-r0)};await ctx.close()}
console.log(JSON.stringify(out,null,1));await b.close()})();
