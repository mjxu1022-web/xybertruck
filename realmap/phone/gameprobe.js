const {chromium}=require('playwright');const {execSync}=require('child_process');
const rss=()=>+execSync("ps -eo rss,comm | grep -i -E 'chrom|headless' | awk '{s+=$1} END{print s}'").toString()/1024;
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,isMobile:true});
const p=await ctx.newPage();const cdp=await ctx.newCDPSession(p);await cdp.send('Performance.enable');const r0=rss();
const heap=async()=>{const m=(await cdp.send('Performance.getMetrics')).metrics;return Math.round(m.find(x=>x.name==='JSHeapUsedSize').value/1048576)};
const t0=Date.now();await p.goto('http://localhost:8766/index.html');await p.waitForLoadState('load');await p.waitForTimeout(3000);
const a={load_ms:Date.now()-t0,heap_title:await heap(),rss_title:Math.round(rss()-r0)};
const t1=Date.now();const n=await p.evaluate(()=>{const m=composeWorld();window.__m=m;return Object.keys(m).length});a.compose_ms=Date.now()-t1;await p.waitForTimeout(1500);
a.heap_world=await heap();a.rss_world=Math.round(rss()-r0);console.log(JSON.stringify(a));await b.close()})();
