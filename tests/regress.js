// Regression test for bugs that once shipped: run before every push.  node tests/regress.js   (needs playwright with chromium)
// Saves (closed tab, damaged save, two tabs, full storage), hordes on Day 2 and at Night Run start, talent points, Open World and Hard starts, phone pop-ups.
const path=require('path'),http=require('http'),fs=require('fs');const {chromium,devices}=require('playwright');
const root=path.resolve(__dirname,'..'),TY={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.bin':'application/octet-stream'};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
 r.writeHead(200,{'Content-Type':TY[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
const KEY='xybertruck.save.v1';
(async()=>{await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+srv.address().port+'/index.html?smoke';
 const b=await chromium.launch(),fails=[],errs=[];
 const open=async ctx=>{const p=await ctx.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto(url);
  p.E=f=>p.evaluate(f=>window.__ev(f),f);
  p.until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){try{if(await p.E(f)===true)return true}catch(e){}await p.waitForTimeout(100)}return false};
  p.check=async(name,f)=>{let v;try{v=await p.E(f)}catch(e){v='THREW '+e.message.slice(0,200)}console.log((v===true?'ok   ':'FAIL ')+name+(v===true?'':' -> '+v));if(v!==true)fails.push(name)};
  p.run=async(mode='normal')=>{await p.E(`startRun();pickMode(RUNMODS.field.findIndex(m=>m.id==='${mode}'));'k'`);if(!await p.until(`state==='run'`,30000)){console.log('FAIL run did not start: '+mode);fails.push('start '+mode)}};
  if(!await p.until(`state==='garage'`,20000))throw new Error('garage never opened: '+errs[0]);return p};
 const ctx=o=>b.newContext(o||{viewport:{width:640,height:360}});
 const items=`JSON.stringify([...save.stash.items,...KIT().items].map(i=>i.id).filter(i=>['ch5','icecore','obsidian'].includes(i)).sort())`;

 const saves=async()=>{const c=await ctx(),p=await open(c);
  await p.E(`addItem(KIT(),'ch5');addItem(KIT(),'obsidian');save.bank=1000;persist();'k'`);await p.run();await p.waitForTimeout(1500);await p.E(`save.bank=1000;persist();'k'`);
  await p.E(`addItem(R.inv,'icecore');R.scrap=900;'k'`);await p.reload();await p.until(`state==='garage'`);
  await p.check('reload mid-run brings the bag and half the scrap home',`(${items}==='["ch5","icecore","obsidian"]'&&save.bank===1450&&!save.trip)||${items}+save.bank`);
  await p.reload();await p.until(`state==='garage'`);await p.check('a second reload pays nothing more',`(${items}==='["ch5","icecore","obsidian"]'&&save.bank===1450)||${items}+save.bank`);
  await p.run();await p.E(`R.scrap=100;R.inv.items=[];addItem(R.inv,'icecore');tripSave();endRun(true);showGarage();'k'`);const n=await p.E(`${items}+save.bank`);
  await p.reload();await p.until(`state==='garage'`);await p.check('a finished run is not paid twice',`${items}+save.bank===${JSON.stringify(n)}`);
  // damaged save
  await p.E(`save.bank=77777;save.runs=40;persist();asFlush().then(()=>1)`);await p.waitForTimeout(400);
  await p.evaluate(k=>localStorage.setItem(k,localStorage.getItem(k).slice(0,-40)),KEY);await p.reload();await p.until(`save.bank===77777&&state==='garage'`,6000);
  await p.check('damaged save is repaired from the backup',`save.bank===77777&&save.runs===40`);
  await p.check('backup is intact',`idbGet('latest').then(j=>JSON.parse(j).bank===77777)`);
  await p.E(`asSnap('t').then(()=>idbPut('latest','{oops'))`);await p.evaluate(k=>localStorage.setItem(k,'{"lv'),KEY);await p.reload();await p.until(`save.bank===77777&&state==='garage'`,6000);
  await p.check('damaged save and backup fall back to a run snapshot',`save.bank===77777`);
  await p.evaluate(k=>localStorage.removeItem(k),KEY);await p.evaluate(()=>sessionStorage.clear());await p.E(`idbPut('latest',JSON.stringify(save))`);await p.reload();await p.until(`save.bank===77777&&state==='garage'`,6000);
  await p.check('missing save is restored',`save.bank===77777`);
  // two tabs
  const q=await open(c);await p.waitForTimeout(300);await p.check('older tab parks itself',`state==='frozen'&&!!$('tabx')`);
  await q.E(`save.bank=9000;persist();'k'`);await p.E(`save.bank=1;persist();'k'`);await q.check('older tab cannot overwrite the save',`JSON.parse(localStorage.getItem(KEY)).bank===9000`);
  await p.click('#tabx button');await p.waitForTimeout(300);await p.until(`state==='garage'`);await p.check('taking the game back loads the newest save',`save.bank===9000&&!$('tabx')`);await q.close();
  // full storage
  await p.evaluate(()=>{Storage.prototype.setItem=()=>{throw new Error('quota')}});await p.E(`persist();'k'`);await p.waitForTimeout(200);
  await p.check('full storage warns the player',`asFull===1&&$('gdt').textContent.includes('STORAGE IS FULL')`);await c.close()};

 const sim=`const step=(to)=>{let h=[],nh=R.nextHorde,d=R.day||1,pk=0;const T0=performance.now();while(R.t<to&&(R.day||1)===d&&performance.now()-T0<20000){while(state==='levelup')pickCard(0);if(state!=='run')break;R.hp=S.maxHp;R.shield=99;update(1/20);if(R.nextHorde!==nh){h.push(Math.round(R.t));nh=R.nextHorde}if(R.zs.length>150)R.zs=R.zs.slice(-60)}return h};`;
 const hordes=async()=>{const c=await ctx(),p=await open(c);await p.run();
  await p.check('hordes on Day 1',`(()=>{${sim}const h=step(220);return h.join()==='50,100,150,200'||h.join()})()`);
  await p.check('hordes come back on Day 2 and Infinity days',`(()=>{${sim}R.t=590;R.nextHorde=620;R.sweepHit=590;R.sweep=null;newDay();const h=step(220);return h.length>=3||JSON.stringify([h,R.t,state])})()`);
  await p.check('a Day 2 wreck is not blamed on the strike',`(()=>{while(state==='levelup')pickCard(0);R.inf=null;R.shield=0;R.shU=0;R.hp=.01;hurtTruck(50);return state==='results'&&$('resT').textContent==='WRECKED'||[state,$('resT').textContent].join()})()`);
  await p.E(`showGarage();'k'`);
  await p.E(`window.pt0=TALS()[driverId()].pts;'k'`);await p.run();await p.E(`endRun(false,'ABANDONED');showGarage();'k'`);await p.check('quitting at once pays no talent point',`TALS()[driverId()].pts===window.pt0`);
  await p.run();await p.E(`R.tt=90;endRun(false,'WRECKED');showGarage();'k'`);await p.check('a real run still pays one',`TALS()[driverId()].pts===window.pt0+1`);
  await p.run('hard');await p.check('Hard mode starts with tougher zombies',`R.hard===true&&R.zs.some(z=>ZT[z.t]&&z.mhp>=ZT[z.t].hp*hardM()*.99)`);await p.E(`endRun(false,'WRECKED');showGarage();'k'`);
  await p.E(`startRun();'k'`);await p.keyboard.press('Escape');await p.check('Esc backs out of the mode picker',`state==='garage'&&$('modm').hidden`);await c.close()};

 const night=async()=>{const c=await ctx(),p=await open(c);await p.E(`save.night=1;persist();'k'`);await p.run();
  await p.check('Night Run starts without a horde pile-up',`(()=>{let nh=R.nextHorde,n=0;const t0=R.t;for(let i=0;i<60;i++){if(state!=='run')break;R.hp=S.maxHp;R.shield=99;update(1/60);if(R.nextHorde!==nh){n++;nh=R.nextHorde}}return R.t>=NT()&&n===0||n+' hordes '+[R.t,NT(),state]})()`);
  await p.E(`endRun(false,'WRECKED');showGarage();save.night=0;save.stat.deploys=0;'k'`);await p.run('open');
  await p.check('Open World counts as one deploy',`save.stat.deploys===1&&R.ow===true||save.stat.deploys`);await c.close()};

 const phone=async()=>{const {defaultBrowserType,...d}=devices['iPhone 13 landscape'];const c=await ctx(d),p=await open(c);
  const hit=(a,b)=>p.evaluate(([a,b])=>{const A=document.querySelector(a),B=document.querySelector(b);if(!A||!B||A.hidden||B.closest('[hidden]'))return false;const x=A.getBoundingClientRect(),y=B.getBoundingClientRect();return x.width>0&&y.width>0&&x.left<y.right&&y.left<x.right&&x.top<y.bottom&&y.top<x.bottom},[a,b]);
  const no=(name,v)=>{console.log((v?'FAIL ':'ok   ')+name);if(v)fails.push(name)};
  await p.run();await p.E(`gdToast('FIELD GUIDE ✓ Deploy: walk to the garage door, or press DEPLOY','x');R.xp=9999;'k'`);await p.until(`state==='levelup'`,8000);await p.waitForTimeout(700);
  await p.check('pop-ups wait while the level-up menu is open',`state==='levelup'&&!$('gdt').classList.contains('on')`);
  await p.E(`while(state==='levelup')pickCard(0);'k'`);await p.waitForTimeout(900);await p.check('and come back afterwards',`$('gdt').classList.contains('on')||state`);
  no('pop-up stays off the run message',await hit('#gdt','#msg'));await c.close()};

 await Promise.all([saves(),hordes(),night()].map(x=>x.catch(e=>{console.log('FAIL script: '+e.message);fails.push('script')})));
 await phone().catch(e=>{console.log('FAIL script: '+e.message);fails.push('script')});
 if(errs.length){console.log('PAGE ERRORS:\n'+[...new Set(errs)].slice(0,10).join('\n'));fails.push('page errors')}
 await b.close();srv.close();console.log(fails.length?`\nREGRESSION FAILED: ${fails.length}`:'\nREGRESSION PASSED');process.exit(fails.length?1:0)})();
