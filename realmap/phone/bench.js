// Draw-cost bench on a phone-size screen (412x915 @2.6, capped to DPR 2 by the page) with CPU throttled 4x:
// per-frame draw time for the current renderer vs the tile cache, standing still and driving at 90 km/h.
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const out={};
for(const mode of ['full','tiles']){
 const ctx=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2.6,isMobile:true});const p=await ctx.newPage();const cdp=await ctx.newCDPSession(p);
 await p.goto('http://localhost:8765/index.html'+(mode=='tiles'?'?tiles=1':''));await p.waitForFunction("!document.getElementById('load')",null,{timeout:300000});
 await p.evaluate(()=>{window.requestAnimationFrame=()=>0});await p.waitForTimeout(500);  // stop the page's own loop
 await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
 out[mode]=await p.evaluate(()=>{const D=__drive;D.startAP('City garage to Warm Lake garage');const AP=D.AP;const T=D.T;
  const run=(n,move,zoom)=>{const ts=[];for(let i=0;i<n;i++){if(move)D.sim(1/60*1);else{}
    zs=zoom;camx=T.x;camy=T.y;const t=performance.now();draw();ts.push(performance.now()-t)}ts.sort((a,b)=>a-b);return [+ts[n>>1].toFixed(1),+ts[Math.floor(n*.9)].toFixed(1)]};
  // town streets (zoomed in) and highway (zoomed out) views; move = advance the sim 1/60 s per frame
  const r={};D.sim(60);r.town_still=run(30,false,3.5);r.town_drive=run(120,true,3.5);D.sim(900);r.hwy_still=run(30,false,1.2);r.hwy_drive=run(120,true,1.2);
  if(window.__tiles)r.tiles=__tiles();return r});
 await ctx.close()}
console.log(JSON.stringify(out));await b.close()})();
