// Loads a page in a phone-sized Chromium and reports load time, JS heap, total browser memory (RSS of all
// Chromium processes, so decoded images and canvases count) and frame time at 1x and 4x/6x CPU throttle.
const {chromium}=require('playwright');const {execSync}=require('child_process');
const url=process.argv[2],ready=process.argv[3]||'true',drive=process.argv[4]==='drive';
const rss=()=>{const o=execSync("ps -eo rss,comm | grep -i -E 'chrom|headless' | awk '{s+=$1} END{print s}'").toString();return +o/1024};
(async()=>{const r0=rss();const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,isMobile:true,hasTouch:true});
const p=await ctx.newPage();const cdp=await ctx.newCDPSession(p);await cdp.send('Performance.enable');const errs=[];p.on('pageerror',e=>errs.push(String(e)));
const rIdle=rss();const t0=Date.now();await p.goto(url);await p.waitForFunction(ready,null,{timeout:300000});const tl=Date.now()-t0;
await p.waitForTimeout(2000);
const heap=async()=>{const m=(await cdp.send('Performance.getMetrics')).metrics;const g=n=>(m.find(x=>x.name===n)||{}).value;return Math.round(g('JSHeapUsedSize')/1048576)};
const out={load_ms:tl,js_heap_mb:await heap(),browser_rss_mb:Math.round(rss()-rIdle)};
if(drive){for(const th of [1,4,6]){await cdp.send('Emulation.setCPUThrottlingRate',{rate:th});
  await p.evaluate(()=>{__drive.startAP(Object.keys(__drive.routes||{})[0]||'City garage to Warm Lake garage')}).catch(()=>{});
  const ft=await p.evaluate(()=>new Promise(res=>{const ts=[];let last=performance.now();function f(t){ts.push(t-last);last=t;if(ts.length<90)requestAnimationFrame(f);else{ts.sort((a,b)=>a-b);res([ts[45],ts[81]])}}requestAnimationFrame(f)}));
  out['frame_ms_p50_p90_cpu'+th+'x']=ft.map(v=>Math.round(v))}
  out.js_heap_mb_after_drive=await heap();out.browser_rss_mb_after=Math.round(rss()-rIdle)}
out.errors=errs.slice(0,3);console.log(JSON.stringify(out));await b.close()})();
