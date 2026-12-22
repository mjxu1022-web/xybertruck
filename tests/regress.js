// Regression test for bugs that once shipped: run before every push.  node tests/regress.js   (needs playwright with chromium)
// Saves (closed tab, damaged save, two tabs, full storage), hordes on Day 2 and at Night Run start, talent points, Open World and Hard starts, phone pop-ups, flying.
const path=require('path'),http=require('http'),fs=require('fs');const {chromium,devices}=require('playwright');
const root=path.resolve(__dirname,'..'),TY={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.bin':'application/octet-stream','.jpg':'image/jpeg','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
const net={off:false,page:null,slow:0,ver:null};// offline cuts every connection; page answers in place of the game
const srv=http.createServer((q,r)=>{if(net.off){q.socket.destroy();return}if(net.page&&/index\.html|\/\?|\/$/.test(q.url)){const h=net.page;setTimeout(()=>{r.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});r.end(h)},net.slow);return}if(net.ver&&/version\.json/.test(q.url)){r.writeHead(200,{'Content-Type':'application/json'});return r.end(JSON.stringify({v:net.ver}))}const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
 r.writeHead(200,{'Content-Type':TY[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
const KEY='xybertruck.save.v1',only=process.argv[2];// node tests/regress.js fly   runs one group: saves, hordes, night, fly, phone or offline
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

 const offline=async()=>{const list=require('child_process').spawnSync('node',[path.join(root,'tools/offline.js'),'--check'],{encoding:'utf8'});console.log((list.status?'FAIL ':'ok   ')+'offline file list is current');if(list.status)fails.push('offline list');
  const c=await ctx(),p=await open(c);await p.goto(url+'&sw');if(!await p.until(`state==='garage'&&offOK`,40000)){console.log('FAIL never saved for offline');fails.push('offline save');return}
  await p.E(`save.bank=4321;save.lv.solar=3;persist();'k'`);const gone=[];p.on('requestfailed',r=>{if(!r.url().includes('sw.js')&&!r.url().startsWith('blob:'))gone.push(r.url())});
  net.off=true;await p.goto(url.replace('index.html','')+'&sw');await p.until(`state==='garage'`,20000);await p.check('offline: the game opens with its save',`save.bank===4321`);
  await p.check('offline: fonts load',`document.fonts.load('12px "Press Start 2P"').then(f=>f.length===1)`);await p.run('open');await p.until(`SKY.ready()`,30000);await p.check('offline: Open World and the sky map load',`state==='run'&&R.ow&&SKY.ready()`);
  await p.check('offline: raid art loads',`new Promise(ok=>{const i=new Image();i.onload=()=>ok(true);i.onerror=()=>ok('no art');i.src=RAP+'mob_brute.png'+DQ})`);
  console.log((gone.length?'FAIL ':'ok   ')+'offline: nothing asks for a file that is missing '+gone.slice(0,3));if(gone.length)fails.push('offline missing');
  net.off=false;net.page='<html><title>Hotel Wi-Fi</title></html>';await p.goto(url+'&sw');await p.until(`state==='garage'`,20000);await p.check('a Wi-Fi sign-in page never replaces the game',`save.bank>=4321&&document.title==='Xybertruck'||save.bank`);
  const next=v=>fs.readFileSync(path.join(root,'index.html'),'utf8').replace(/const VERSION='[^']*'/,`const VERSION='${v}'`);
  net.page=next('new1');await p.goto(url+'&sw');await p.until(`state==='garage'`,20000);await p.check('with a signal the newest version opens at once',`VERSION==='new1'||VERSION`);
  net.page=next('new2')+'\n';net.slow=6000;await p.goto(url+'&sw');await p.until(`state==='garage'`,20000);await p.check('a slow signal opens the saved version',`VERSION==='new1'||VERSION`);
  await p.check('and says when the new one is in',`new Promise(ok=>{let n=0;const t=setInterval(()=>{const a=$('gdt').textContent+JSON.stringify(gdQ);if(a.includes('NEW VERSION')||++n>80){clearInterval(t);ok(n<=80||a)}},100)})`);
  net.slow=0;net.off=true;await p.goto(url+'&sw');await p.until(`state==='garage'`,20000);await p.check('which then opens without a signal',`VERSION==='new2'||VERSION`);
  // the update button: no signal, already newest, a broken download, a real update
  const tap=async(name,s)=>{await p.evaluate(()=>{if(!document.querySelector('#gbmenu.on'))document.getElementById('gbm').click()});await p.click('#gbmenu [data-upd]');await p.until(`UPD.s==='${s}'`,8000);await p.check('update button: '+name,`UPD.s==='${s}'&&document.querySelector('#gbmenu [data-upd]').textContent===updTxt()||UPD.s`)};
  await tap('says when there is no signal','off');net.off=false;net.ver='v0.0.0';await tap('says when this is the newest','same');
  net.ver='v99.0.0';await tap('finds a newer version','new');net.page=next('v99.0.0').slice(0,-300);await tap('a cut-off download changes nothing','fail');await p.check('and the game keeps running',`VERSION==='new2'`);
  net.page=next('v99.0.0');await p.E(`save.bank=5555;'k'`);await p.click('#gbmenu [data-upd]');await p.until(`VERSION==='v99.0.0'&&state==='garage'`,20000);await p.check('one tap installs it and keeps the save',`VERSION==='v99.0.0'&&save.bank===5555||[VERSION,save.bank].join()`);
  net.off=true;await p.goto(url+'&sw');await p.until(`state==='garage'`,20000);await p.check('and it opens without a signal',`VERSION==='v99.0.0'||VERSION`);net.off=false;net.page=net.ver=null;await c.close()};

 const phone=async()=>{const {defaultBrowserType,...d}=devices['iPhone 13 landscape'];const c=await ctx(d),p=await open(c);
  const hit=(a,b)=>p.evaluate(([a,b])=>{const A=document.querySelector(a),B=document.querySelector(b);if(!A||!B||A.hidden||B.closest('[hidden]'))return false;const x=A.getBoundingClientRect(),y=B.getBoundingClientRect();return x.width>0&&y.width>0&&x.left<y.right&&y.left<x.right&&x.top<y.bottom&&y.top<x.bottom},[a,b]);
  const no=(name,v)=>{console.log((v?'FAIL ':'ok   ')+name);if(v)fails.push(name)};
  await p.run();await p.E(`gdToast('FIELD GUIDE ✓ Deploy: walk to the garage door, or press DEPLOY','x');R.xp=9999;'k'`);await p.until(`state==='levelup'`,8000);await p.waitForTimeout(700);
  await p.check('pop-ups wait while the level-up menu is open',`state==='levelup'&&!$('gdt').classList.contains('on')`);
  await p.E(`while(state==='levelup')pickCard(0);'k'`);await p.waitForTimeout(900);await p.check('and come back afterwards',`$('gdt').classList.contains('on')||state`);
  no('pop-up stays off the run message',await hit('#gdt','#msg'));
  // two thumbs: the left one steers, also from the black bar beside the game, while the right one holds a button
  await p.E(`endRun(false,'WRECKED');showGarage();save.lv.solar=3;save.lv.stair=1;persist();'k'`);await p.run('open');await p.until(`SKY.ready()`);
  const bot=['#bagb','#mapb','#spdb','#flyb','#abar button'];for(let i=0;i<bot.length;i++)for(let j=i+1;j<bot.length;j++)if(await hit(bot[i],bot[j])||bot[j]==='#abar button'&&await p.evaluate(s=>{const a=document.querySelector(s).getBoundingClientRect(),b=document.querySelector('#abar').getBoundingClientRect();return a.left<b.right&&b.left<a.right},bot[i]))no('ground buttons overlap: '+bot[i]+' '+bot[j],true);
  await p.E(`while(state==='levelup')pickCard(0);R.zs=[];R.bat=S.maxBat;flyKey();'k'`);await p.until(`!!R.sky`);
  await p.E(`R.sky.flocks.forEach(f=>f.gone=99);'k'`);for(const q of['bk','ro'])no('phone: '+q+' button shows in free flight',!await p.locator('#skyb [data-b='+q+']').isVisible());
  for(const q of ['#autob','#flyb','#skyg','#mapb','#bagb','#spdb'])for(const k of['bk','ro'])if(await hit(q,'#skyb [data-b='+k+']'))no('sky buttons overlap: '+q+' '+k,true);await p.locator('#skyb [data-b=bk]').tap();await p.check('phone: tapping Back up reverses',`R.sky.back>0`);
  await p.E(`(()=>{const g=R.sky;SKY.auto(g.L.find(p=>p.id==='nampa'));g.busy=true;return 1})()`);await p.waitForTimeout(100);no('phone: Back up shows on autopilot',!await p.locator('#skyb [data-b=bk]').isVisible());await p.E(`SKY.takeWheel('');R.sky.pick=0;R.sky.flocks.forEach(f=>f.gone=99);'k'`);await p.waitForTimeout(100);
  await p.locator('#skyg').tap();await p.waitForTimeout(500);await p.check('tapping the sky garage opens it and it stays open',`state==='skyui'&&!$('skys').hidden`);await p.locator('#skysx').tap();await p.E(`R.sky.flocks.forEach(f=>f.gone=0);'k'`);
  await p.E(`(()=>{const g=R.sky,f=g.flocks[0];f.x=g.x+9;f.y=g.y;SKY.engage(f);return 1})()`);await p.waitForTimeout(200);
  const cd=await c.newCDPSession(p),touch=(type,pts)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:pts}),fb=await p.locator('#skyb [data-b=fi]').boundingBox(),V=p.viewportSize(),L={x:20,y:V.height*.7,id:1};
  for(const q of ['#bagb','#mapb','#flyb','#skyg'])no('no '+q+' under the thumb in a sky fight',await p.locator(q).isVisible());
  await touch('touchStart',[L]);await touch('touchMove',[{...L,x:60}]);await touch('touchStart',[{...L,x:60},{x:fb.x+fb.width/2,y:fb.y+fb.height/2,id:2}]);await p.waitForTimeout(100);
  await p.check('the bar steers while the other thumb holds rockets',`joy.on&&joy.dx>.9&&R.sky.hold===1||JSON.stringify([joy,R.sky.hold])`);
  await touch('touchEnd',[]);await p.check('letting go stops both',`!joy.on&&R.sky.hold===0`);
  await p.locator('#pzb').tap();await p.check('the pause button pauses',`state==='paused'`);await p.locator('#resume').tap();
  await p.E(`(()=>{const g=R.sky,q=g.L.find(p=>p.id==='nampa');g.en=[];g.res=[];g.fight=null;g.flocks=[];g.x=q.x;g.y=q.y;g.park=q;g.later=[];R.msgT=.01;return 1})()`);await p.until(`R.msgT<=0`);await p.waitForTimeout(100);const cb=await p.locator('#cv').boundingBox();await p.E(`R.sky.pick=0;'k'`);await p.touchscreen.tap(cb.x+cb.width/2,cb.y+cb.height*.35);
  await p.check('tapping the landing sign lands',`!!R.sky.dive`);await p.until(`if(state==='levelup')pickCard(0);!R.sky`);await p.waitForTimeout(200);no('the ground buttons come back after landing',!await p.locator('#bagb').isVisible());await c.close()};

// flying: Open World only, maxed solar; the sky view waits on its own, landing puts the truck on clear ground anywhere on the map
 const fly=async()=>{const c=await ctx(),p=await open(c),T=(n,f)=>p.check('flying: '+n,`(()=>{${f}})()`),calm=()=>p.E(`if(SKY.cardUp())SKY.pick(-1,1);if(R.sky){R.sky.pick=R.sky.wn=0;R.sky.cards={}}'k'`);
  await p.E(`save.lv.solar=3;save.night=0;persist();'k'`);await p.run();await T('stays off on the normal map',`flyKey();return !R.fly&&$('flyb').hidden`);await p.E(`endRun(false,'WRECKED');showGarage();save.lv.solar=2;'k'`);
  await p.run('open');await T('needs maxed solar panels',`flyKey();return !R.fly`);await p.E(`endRun(false,'WRECKED');showGarage();save.lv.solar=3;save.bank=1000;persist();'k'`);
  await p.run('open');await p.until(`SKY.ready()`);await T('stays grounded next to an awake boss',`const o=R.zs;R.zs=[{t:'boss',x:R.x+100,y:R.y,mode:'chase',hp:9,mhp:9}];flyKey();const ok=!R.fly;R.zs=o;return ok`);
  const up=async()=>{await p.E(`while(state==='levelup')pickCard(0);R.zs=R.zs.filter(z=>z.t!=='boss');R.flyCd=0;R.bat=S.maxBat;R.hp=S.maxHp;R.fly=null;flyKey();'k'`);return p.until(`!!R.sky`,8000)};
  const down=async(id)=>{await p.E(`(()=>{const q=${id?`R.sky.L.find(p=>p.id==='${id}')`:'null'};if(q){R.sky.x=q.x;R.sky.y=q.y}SKY.land(q);return 1})()`);const t=Date.now();while(Date.now()-t<15000){if(await p.E(`while(state==='levelup')pickCard(0);!R.sky&&!R.fly`)===true)return true;await p.waitForTimeout(60)}return false};
  const clear=`const i=tIdx(R.x,R.y);return !R.solid[i]&&!!R.m.reach[i]&&R.x>0&&R.y>0&&R.x<WS&&R.y<WS||JSON.stringify([R.x,R.y,R.solid[i],state])`;
  await up();await p.check('flying: takes off into the sky view',`!!R.sky&&!$('autob').hidden&&R.sky.L.length>=SKY.PLACES.length+1`);
  await T('the run on the ground waits',`const t=R.t,h=R.hp,n=R.zs.length;for(let i=0;i<120;i++)update(1/60);return R.t===t&&R.hp===h&&R.zs.length===n&&!!R.sky`);
  // the sky's own fights. fly(n,f) plays n seconds, calling f before every tick
  await p.E(`window.fly=(n,f)=>{for(let i=0;i<n*60&&R.sky;i++){if(f&&f(R.sky))return true;if(R.t>NT()-20)R.t=100;if(SKY.cardUp())SKY.pick(-1,1);update(1/60)}return false};window.shoo=g=>{g.en=[];g.haz=[];g.next=[];g.hp=100};'k'`);
  await T('autopilot reaches a far place and waits there',`const g=R.sky,q=g.L.find(p=>p.id==='nampa');g.flocks=[];g.dest=null;SKY.auto(q);const m=g.mode;const ok=fly(120,g=>{shoo(g);return g.park===q});g.flocks=[];update(1/60);const x=g.x,y=g.y;fly(5);return m==='run'&&ok&&g.near===q&&Math.hypot(g.x-x,g.y-y)<1.3||JSON.stringify([m,ok,g.mode,g.near&&g.near.n,g.x-x,g.y-y])`);
  await T('a place close by is a short hop',`const g=R.sky,q=g.L.find(p=>p.id==='costco'),b=g.L.find(p=>p.id==='bestbuy');g.flocks=[];g.x=b.x;g.y=b.y;SKY.auto(q);const m=g.mode,ok=fly(20,g=>g.park===q);update(1/60);return m==='open'&&ok&&g.near===q||JSON.stringify([m,ok,g.near&&g.near.n])`);
  await calm();await T('landing waits until the fight is over',`const g=R.sky;g.flocks=[{kind:'geese',x:g.x+9,y:g.y,crew:['goose',3],full:['goose',3],a:0,gone:0,d:9}];SKY.engage(g.flocks[0]);SKY.land();const no=!g.dive&&!!g.fight&&g.en.length===3;g.en[0].hp=g.en[1].hp=g.en[2].hp=.1;const c=save.sky.cnt;for(const e of g.en){e.x=g.x+Math.cos(g.a)*4;e.y=g.y+Math.sin(g.a)*4}fly(20,g=>!g.fight);return no&&save.sky.cnt===c+1&&!g.fight||JSON.stringify([no,save.sky.cnt-c,g.en.length])`);
  await T('losing in the sky costs nothing on the ground',`const g=R.sky,h=R.hp,s=R.scrap;g.hp=1;g.hurt=0;g.roll=0;SKY.ouch(50);const down=g.end===1;fly(3);return down&&!g.end&&g.hp>=100&&R.hp===h&&R.scrap===s&&state==='run'||JSON.stringify([down,g.end,g.hp,R.hp,state])`);
  await T('feathers buy sky upgrades and are saved',`save.sky.fea=5;save.sky.up.tur=0;const a=SKY.buy('tur'),b=SKY.buy('tur'),q=JSON.parse(localStorage.getItem(KEY)).sky;return a&&!b&&q.fea===3&&q.up.tur===1||JSON.stringify([a,b,q])`);
  await T('friend rigs unlock from their goal, fly differently and are saved',`const s=save.sky,k={...s};Object.assign(s,{rigs:{greg:1,mingjie:1,xay:1,santy:1},rig:'',up:{...s.up}});const h=R.sky.hp;SKY.pickRig('mingjie');const up=R.sky.hp-h;const q=JSON.parse(localStorage.getItem(KEY)).sky.rig;SKY.pickRig('');return up===60&&q==='mingjie'&&R.sky.hp<=100+12*s.up.hull||JSON.stringify([up,q,R.sky.hp])`);
  await T('a gold rig takes 40 feathers and a black box',`const s=save.sky;s.fea=45;s.bb=0;const a=SKY.gild('xay');s.bb=1;const b=SKY.gild('xay');const ok=!a&&b&&s.fea===5&&s.bb===0&&s.rigs.xay===2;s.rigs.xay=1;SKY.pickRig('');return ok`);
  await T('the Big Elk is left alone until he is spooked',`const g=R.sky,e={kind:'elk',x:g.x+Math.cos(g.a)*5,y:g.y+Math.sin(g.a)*5,crew:['elk',1],full:['elk',1],a:g.a,gone:0,d:5};g.flocks=[e];g.grace=0;fly(1.5);const calm=!g.fight;g.hold=1;fly(3,g=>!!g.fight);g.hold=0;const mad=!!g.fight&&g.en[0].k==='elk';const b=save.sky.fea;g.en[0].hp=1;fly(6,g=>!g.fight);const ok=calm&&mad&&!g.fight&&save.sky.fea>=b+3;g.flocks=[];g.food=[];return ok||JSON.stringify([calm,mad,!!g.fight,save.sky.fea-b])`);
  await T('GFB marks a new place and the gear is bought once',`const g=R.sky,s=save.sky;SKY.gfb();const q=g.L.filter(p=>p.gfb);SKY.gfb();s.fea=10;const a=SKY.buyGear('sock'),b=SKY.buyGear('sock');g.L=g.L.filter(p=>!p.gfb);s.gear.sock=0;return q.length===1&&a&&!b&&s.fea===6||JSON.stringify([q.length,a,b,s.fea])`);
  await calm();await T('back up works in free flight and on autopilot',`const g=R.sky;g.flocks=[];g.en=[];g.fight=null;g.bn=1;g.v=1;SKY.doBack();fly(.4);const a=g.v<0;fly(8);const again=g.bn===1;SKY.auto(g.L.find(p=>p.id==='nampa'));g.busy=true;g.amb=[];g.en=[];g.haz=[{k:'balloon',f:5,l:0,u:0,c:0}];SKY.doBack();fly(.5);const f=g.haz[0]&&g.haz[0].f;g.haz=[];SKY.takeWheel('');g.pick=0;g.wn=0;g.food=[];return a&&again&&g.bn===0&&f>5||JSON.stringify([a,again,g.bn,f])`);
  await T('clearing a wave brings three different cards',`const g=R.sky;g.flocks=[{kind:'geese',x:g.x+9,y:g.y,crew:['goose',1],full:['goose',1],a:0,gone:0,d:9}];SKY.engage(g.flocks[0]);const e=g.en[0];e.hp=.1;e.x=g.x+Math.cos(g.a)*4;e.y=g.y+Math.sin(g.a)*4;for(let i=0;i<1500&&!SKY.cardUp();i++)update(1/60);return SKY.cardUp()&&state==='skyui'&&new Set(g.offer.map(q=>q.k)).size===3&&g.wn===1||JSON.stringify([state,g.wn,g.pick])`);
  await p.keyboard.press('2');await T('a key pressed at once is ignored',`return SKY.cardUp()`);await p.waitForTimeout(500);await p.keyboard.press('2');await T('then it picks the card',`const g=R.sky;return state==='run'&&g.cards[g.offer[1].k]===1&&$('skyc').hidden||JSON.stringify([state,g.cards])`);
  await T('every card at full level survives a fight, and bubble wrap takes a hit',`const g=R.sky;g.pick=0;g.wn=5;for(const q of SKY.CARDS)g.cards[q.k]=3;g.bub=1;g.hurt=0;g.roll=0;g.hp=90;SKY.ouch(20);const b=g.hp===90&&g.bub===0;for(const kind of['geese','boss']){g.flocks=[{kind,x:g.x+9,y:g.y,crew:kind==='boss'?['boss',1]:['goose',9],full:['goose',9],a:0,gone:0,d:9}];SKY.engage(g.flocks[0]);let n=0;fly(90,g=>{if(++n%20===0)draw();return !g.fight});if(g.fight)return kind+' never ended'}g.pick=0;return b||g.hp+' '+g.bub`);
  await T('a boss card counts twice and maxed cards are not offered',`const g=R.sky;g.en=[];g.fight=null;g.flocks=[];for(const q of SKY.CARDS)g.cards[q.k]=3;g.cards.duck=0;g.grace=9;SKY.waveDone(true);for(let i=0;i<400&&!SKY.cardUp();i++){g.flocks=[];update(1/60)}const n=g.offer.length;SKY.pick(0,1);return n===1&&g.cards.duck===2||JSON.stringify([n,g.cards])`);
  await calm();await p.keyboard.press('u');await T('the sky garage stops the flight and Esc closes it',`return state==='skyui'&&!$('skys').hidden&&$('skys').contains($('skysg'))`);await p.keyboard.press('Escape');await T('and flying goes on',`return state==='run'&&$('skys').hidden&&!!R.sky`);
  await p.keyboard.press('e');await T('E opens the list of places',`return state==='skyui'&&$('skydl').children.length===R.sky.L.length||state`);await p.keyboard.press('e');
  await T('space locks on and never spends battery on a skill',`const b=R.cds[0];return state==='run'&&b<=0||state+b`);await p.keyboard.down(' ');await T('rockets held',`return R.sky.hold===1`);await p.keyboard.up(' ');await T('rockets let go',`return R.sky.hold===0`);
  await T('beating the boss opens the next storm level',`const g=R.sky,s=save.sky,t=s.top,q=g.L.find(p=>p.id==='cascade');g.flocks=[{kind:'boss',x:g.x+9,y:g.y,crew:['boss',1],full:['boss',1],a:0,gone:0,d:9}];q.hot=true;s.storm=t;SKY.engage(g.flocks[0]);g.en[0].hp=.1;g.en[0].x=g.x+Math.cos(g.a)*4;g.en[0].y=g.y+Math.sin(g.a)*4;fly(20,g=>!g.fight);update(1/60);const ok=s.top===t+1&&!q.hot&&s.bw===4&&!g.flocks.length;s.storm=0;return ok||JSON.stringify([s,q.hot,g.flocks.length])`);
  await calm();await p.E(`R.sky.food=[];R.sky.flocks=[];save.sky.mail=3;save.sky.vis={};window.fe0=save.sky.fea;window.cr0=R.crates.length;'k'`);
  await T('is free by day and costs battery at night',`const t=R.t;R.bat=50;update(.5);const d=R.bat;R.t=NT()+5;R.bat=50;update(.5);const n=R.bat;R.t=t;R.bat=S.maxBat;return d>=50&&n<50||d+' '+n`);
  const s0=await p.E(`R.scrap`);await down('costco');await T('landing at a new place marks it and pays',`return !!save.places.costco&&R.scrap>=${s0}+60`);await T('landing puts the truck on clear ground',clear);
  await T('air mail comes down with the truck, with a feather for the first landing',`return save.sky.mail===0&&!!save.sky.vis.costco&&save.sky.fea===window.fe0+1||JSON.stringify([save.sky,R.crates.length,window.cr0])`);
  await up();await down('warmlake');await T('landing across the map works too',`return OWF.global().ym>100000||OWF.global().ym`);await T('and is on clear ground',clear);
  await up();const s1=await p.E(`R.scrap`);await down('costco');await T('a second visit pays nothing',`return R.scrap-${s1}<60||R.scrap-${s1}`);
  await T('a flop on a crowd squashes it and bounces',`R.zs=[];const k=save.stat.flopped|0;flyDrop(R.x,R.y,60,.5,0);const q=R.fly.to;for(let i=0;i<14;i++)spawnZ('at',q.x,q.y,'sh');for(const z of R.zs){z.x=q.x+rnd(-12,12);z.y=q.y+rnd(-12,12);z.hp=1}let b=0;for(let i=0;i<90&&!b;i++){while(state==='levelup')pickCard(0);R.hp=S.maxHp;update(1/60);if(R.fly&&R.fly.chain===1)b=1}return b===1&&(save.stat.flopped|0)>k||JSON.stringify([R.fly,R.zs.length,state])`);
  await up();await p.E(`SKY.engage(R.sky.flocks[0]);R.t=NT()+5;R.bat=.2;'k'`);await p.until(`!R.sky`,15000);await T('a dead battery at night brings it down',`R.t=100;R.bat=S.maxBat;return !R.sky`);
  await up();await down('home');await T('flying home lands by the garage',`return Math.hypot(R.x-R.padX,R.y-R.padY)<200||Math.hypot(R.x-R.padX,R.y-R.padY)`);
  await up();await p.E(`R.scrap=900;R.inv.items=[];addItem(R.inv,'icecore');save.bank=1000;tripSave();persist();'k'`);await p.reload();await p.until(`state==='garage'`);await p.check('flying: closing the tab in the sky brings the loot home',`save.stash.items.concat(KIT().items).some(i=>i.id==='icecore')&&save.bank===1450||save.bank`);
  await p.check('flying: found places are saved',`!!save.places.costco&&!!save.places.warmlake`);
  await p.run('open');await p.until(`SKY.ready()`);await up();await p.E(`endRun(false,'ABANDONED');'k'`);await p.check('flying: quitting in the sky ends the run cleanly',`state==='results'&&!R.sky&&R.x>0&&R.x<WS`);await c.close()};

 await Promise.all(Object.entries({saves,hordes,night,fly}).filter(([n])=>!only||only===n).map(([,f])=>f().catch(e=>{console.log('FAIL script: '+e.message);fails.push('script')})));
 if(!only||only==='phone')await phone().catch(e=>{console.log('FAIL script: '+e.message);fails.push('script')});
 if(!only||only==='offline')await offline().catch(e=>{console.log('FAIL script: '+e.message);fails.push('script')});
 if(errs.length){console.log('PAGE ERRORS:\n'+[...new Set(errs)].slice(0,10).join('\n'));fails.push('page errors')}
 await b.close();srv.close();console.log(fails.length?`\nREGRESSION FAILED: ${fails.length}`:'\nREGRESSION PASSED');process.exit(fails.length?1:0)})();
