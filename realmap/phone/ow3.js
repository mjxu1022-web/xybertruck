const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const ctx=await b.newContext({viewport:{width:412,height:915},deviceScaleFactor:2,isMobile:true,hasTouch:true});const p=await ctx.newPage();
const errs=[];p.on('pageerror',e=>errs.push(String(e)));
await p.goto('http://localhost:8770/');await p.waitForFunction("!document.getElementById('load')",null,{timeout:120000});
const shots=[[4,1,'cut-close'],[4,2,'cut-far'],[2,1,'warm-close'],[5,2,'boise-far']];
for(const [si,vm,name] of shots){await p.evaluate(([si,vm])=>{const s=__ow.HEAD.spots[si];__ow.teleport(s[1],s[2]);},[si,vm]);await p.evaluate(()=>__ow.decodeAll());
 // set view mode by clicking the button until it matches
 for(let k=0;k<3;k++){const t=await p.textContent('#zoomb');if(t.endsWith(['auto','close','far'][vm]))break;await p.click('#zoomb')}
 await p.waitForTimeout(6000);await p.screenshot({path:`/tmp/out/ow-${name}.png`});console.log(name,JSON.stringify(await p.evaluate(()=>__ow.stats())))}
console.log(errs);await b.close()})();
