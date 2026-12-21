// Regression test for bugs that once shipped: run before every push.  node tests/regress.js   (needs playwright with chromium)
// Saves (closed tab, damaged save, two tabs, full storage), hordes on Day 2 and at Night Run start, talent points, Open World and Hard starts, phone pop-ups, flying.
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

 // flying: Open World only, maxed solar, nothing on the ground counts while the truck is up
 const FL=`const fs=(n,each)=>{for(let i=0;i<n;i++){while(state==='levelup')pickCard(0);if(state!=='run')return;R.hp=S.maxHp;R.xp=0;update(1/60);if(each)each()}},up=()=>{R.bat=S.maxBat;R.flyCd=0;R.zs=[];if(!R.fly)flyKey();fs(45)},land=()=>{R.zs=[];if(R.fly&&R.fly.mode!=='down')flyKey();for(let i=0;i<900&&R.fly;i++){R.zs=[];fs(1)}},clear=()=>{const i=tIdx(R.x,R.y);return !R.solid[i]&&!!R.m.reach[i]};`;
 const fly=async()=>{const c=await ctx(),p=await open(c),T=(n,f)=>p.check('flying: '+n,`(()=>{${FL}${f}})()`);
  await p.E(`save.lv.solar=3;save.night=0;persist();'k'`);await p.run();await T('stays off on the normal map',`flyKey();return !R.fly&&$('flyb').hidden`);await p.E(`endRun(false,'WRECKED');showGarage();save.lv.solar=2;'k'`);
  await p.run('open');await T('needs maxed solar panels',`flyKey();return !R.fly`);await p.E(`endRun(false,'WRECKED');showGarage();save.lv.solar=3;save.bank=1000;persist();'k'`);
  await p.run('open');await T('takes off and climbs',`up();return !!R.fly&&R.fly.z===FLYZ||JSON.stringify(R.fly)`);
  await T('passes over walls and lands on clear ground',`const b=R.m.bl.find(b=>!b.home&&b.x>20&&b.y>20&&b.x<N-20&&b.y<N-20&&Math.hypot(b.x*16-R.x,b.y*16-R.y)<2400);if(!b)return 'no building';R.x=(b.x+b.w/2)*16;R.y=(b.y+b.h/2)*16;R.vx=60;R.vy=0;fs(2);if(!R.fly)return 'fell';land();return !R.fly&&clear()||JSON.stringify([R.fly,clear()])`);
  await T('zombies, crates and scrap are out of reach',`up();const h=()=>R.scrap;R.hp=S.maxHp;const s0=h(),k0=R.kills;for(let i=0;i<12;i++)spawnZ('at',R.x,R.y);let low=1e9;for(let i=0;i<40;i++){while(state==='levelup')pickCard(0);for(const z of R.zs){z.x=R.x;z.y=R.y}update(1/60);low=Math.min(low,R.hp)}return low>=S.maxHp-.01&&h()===s0||JSON.stringify([low,S.maxHp,s0,h()])`);
  await T('a belly flop on a crowd squashes it and bounces',`if(!R.fly)up();R.zs=[];const k=save.stat.flops|0;const t=landSpot(R.x,R.y,250);R.x=t.x;R.y=t.y;R.vx=R.vy=0;flyKey();const q=R.fly.to;for(let i=0;i<14;i++)spawnZ('at',q.x,q.y,'sh');for(const z of R.zs){z.x=q.x+rnd(-12,12);z.y=q.y+rnd(-12,12);z.hp=1}let b=0;for(let i=0;i<90&&!b;i++){while(state==='levelup')pickCard(0);update(1/60);if(R.fly&&R.fly.chain===1)b=1}return b===1||JSON.stringify([R.fly,R.zs.length,state])`);
  await T('stalls and lands without speed',`up();R.zs=[];for(let i=0;i<400&&R.fly;i++){R.vx=R.vy=0;R.zs=[];fs(1)}return !R.fly&&clear()`);
  await T('comes down when the battery dies',`up();R.t=NT()+1;R.bat=.01;for(let i=0;i<500&&R.fly;i++){R.zs=[];R.vx=150;fs(1)}return !R.fly&&clear()||JSON.stringify([R.fly,R.bat])`);
  await T('is free by day and costs battery at night',`const T0=R.t,B=S.maxBat;keys.add('w');const run=t=>{R.t=t;up();R.t=t;R.bat=B*.6;fs(90,()=>{R.zs=[];R.nextHorde=1e9});return R.bat-B*.6};const d=run(100);land();const n=run(NT()+5);keys.delete('w');land();R.t=T0;return d>=-.01&&n<-.5||'day '+d.toFixed(2)+' night '+n.toFixed(2)`);
  await T('a truck lost in the air leaves its wreck on reachable ground',`up();return !!R.fly&&(()=>{const g=gSpot(),i=tIdx(g.x,g.y);return !R.solid[i]&&!!R.m.reach[i]})()`);
  await p.E(`R.scrap=900;R.inv.items=[];addItem(R.inv,'icecore');save.bank=1000;tripSave();persist();'k'`);await p.reload();await p.until(`state==='garage'`);await p.check('flying: closing the tab in the air brings the loot home',`save.stash.items.concat(KIT().items).some(i=>i.id==='icecore')&&save.bank===1450||save.bank`);
  // cross a map edge in the air: the window slides, the truck keeps flying
  await p.run('open');await p.E(`window.w0=[OWRUN.WX,OWRUN.WY].join();R.bat=S.maxBat;flyKey();window.fk=setInterval(()=>{if(state==='levelup')pickCard(0);if(state!=='run')return;R.hp=S.maxHp;R.zs=R.zs.filter(z=>z.t!=='boss');R.bat=S.maxBat;if(!R.fly)flyKey();R.vx=Math.max(R.vx,300)},16);keys.add('d');keys.add('s');'k'`);
  const ok=await p.until(`[OWRUN.WX,OWRUN.WY].join()!==window.w0`,20000);await p.E(`clearInterval(window.fk);keys.clear();'k'`);await p.check('flying: the map slides along underneath',ok?`!!R.fly&&R.x>0&&R.x<WS`:`'map never slid '+[R.x,R.y,state]`);
  await T('and landing after that is on clear ground',`land();return !R.fly&&clear()`);
  await c.close()};

 await Promise.all([saves(),hordes(),night(),fly()].map(x=>x.catch(e=>{console.log('FAIL script: '+e.message);fails.push('script')})));
 await phone().catch(e=>{console.log('FAIL script: '+e.message);fails.push('script')});
 if(errs.length){console.log('PAGE ERRORS:\n'+[...new Set(errs)].slice(0,10).join('\n'));fails.push('page errors')}
 await b.close();srv.close();console.log(fails.length?`\nREGRESSION FAILED: ${fails.length}`:'\nREGRESSION PASSED');process.exit(fails.length?1:0)})();
