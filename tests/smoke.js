// Smoke test: run before every push, together with tests/regress.js.  node tests/smoke.js   (needs playwright with chromium)
// Loads index.html?smoke, plays a field run (with drones fetching a crate) through night, the Dawn Strike and a new day, a raid floor,
// an Infinity day with a Blight, extracts, opens every garage tab, starts Open World, and fails on any page error.
const path=require('path');const {chromium}=require('playwright');
// served over http, because Open World fetches its map files and file:// blocks that
const http=require('http'),fs=require('fs'),root=path.resolve(__dirname,'..');
const TY={'.html':'text/html','.js':'text/javascript','.json':'application/json','.png':'image/png','.bin':'application/octet-stream'};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}
 r.writeHead(200,{'Content-Type':TY[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)});
(async()=>{await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));const url='http://127.0.0.1:'+srv.address().port+'/index.html?smoke';
 const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:720}});
 const errs=[];p.on('pageerror',e=>errs.push(e.message+' '+(e.stack||'').split('\n')[1]));
 const fails=[];const E=f=>p.evaluate(f=>window.__ev(f),f);const W=ms=>p.waitForTimeout(ms);
 const check=async(name,expr)=>{let v;try{v=await E(expr)}catch(e){v='THREW '+e.message}const ok=v===true;console.log((ok?'ok   ':'FAIL ')+name+(ok?'':' -> '+v));if(!ok)fails.push(name)};
 const tick=async(n,ms=400)=>{for(let i=0;i<n;i++){await E(`if(state==='levelup')pickCard(0);if(R&&state==='run'){R.shield=99;R.hp=S.maxHp}'k'`);await W(ms)}};
 await p.goto(url);await W(2500);
 await check('page loads, garage up',`state==='garage'&&!!save&&typeof VERSION==='string'`);
 await E(`save.bank=50000;save.lv.shield=1;save.night=0;persist();startRun();'k'`);await W(300);
 await check('mode picker opens before the map is built',`state==='mode'&&!R`);await p.keyboard.press('Enter');for(let i=0;i<40&&!(await E(`state==='run'`));i++)await W(250);await W(500);
 await check('field run starts',`state==='run'&&R.zs.length>0`);
 await tick(5);await check('day plays',`R.t>1`);
 // drones fetch crates: one 80 px away lands in the bag without the truck moving onto it, and none are touched with a full bag
 const crate=`if(state==='levelup')pickCard(0);S.drones=2;R.jc=0;R.drones=[];R.crates=[{x:R.x+80,y:R.y,items:['obsidian'],far:0,zid:R.Z.id}];R.bat=S.maxBat;R.cds[1]=0;SKL[1].use();`;
 await E(crate+`R.inv.items=[];'k'`);await tick(6);
 await check('drone brings a crate',`R.jc===1&&!R.crates.length&&!R.drones.some(d=>d.car)&&R.inv.items.some(i=>i.id==='obsidian')||JSON.stringify([R.jc,R.crates.length,R.drones,R.inv.items,state])`);
 await E(crate+`R.inv0=[R.inv.grow,R.inv.n];R.inv.grow=0;R.inv.n=0;R.inv.items=[];for(let y=0;y<R.inv.h;y++)for(let x=0;x<R.inv.w;x++)R.inv.items.push({id:'casing',x,y,r:false,n:1});'k'`);await tick(4);
 await check('drone leaves crates when the bag is full',`R.jc===0&&R.crates.length===1||JSON.stringify([R.jc,R.crates.length])`);
 // same for loot bags and shell casings; something the player threw out stays out
 await E(crate+`[R.inv.grow,R.inv.n]=R.inv0;R.inv.items=[];R.crates=[];R.bags=[{x:R.x+80,y:R.y,items:['turf']},{x:R.x,y:R.y-80,items:['casing'],cas:1},{x:R.x-80,y:R.y,items:['icecore'],drop:1}];'k'`);await tick(6);
 await check('drones bring loot bags and casings, not dropped items',`R.inv.items.map(i=>i.id).filter(i=>i==='turf'||i==='casing'||i==='icecore').sort().join()==='casing,turf'&&R.bags.some(b=>b.drop)||JSON.stringify([R.inv.items,R.bags])`);
 await E(`R.bags=[];'k'`);
 await E(`R.inv.items=[];[R.inv.grow,R.inv.n]=R.inv0;R.droneT=0;R.drones=[];R.crates=[];S.drones=0;'k'`);
 await E(`R.t=NT()+1;'k'`);await tick(6);await check('night draws',`R.t>NT()&&state!=='results'`);
 // Deflector dome: a shell blast lights it up, a melee hit does not
 await E(`if(state==='levelup')pickCard(0);save.lv.deflect=3;R.shield=0;R.hp=S.maxHp;window.__dome=null;'k'`);
 // hit and look in one step: in between frames a real shot could light it
 await check('melee leaves the dome dark',`(R.dome=null,hurtTruck(1),!R.dome)`);
 await E(`R.slams.push({x:R.x+10,y:R.y,t:.1,T:.1,r:22,dmg:1,kind:'shell',zd:0,fall:'#222'});'k'`);await W(600);
 await check('shell lights the dome',`(!!R.dome&&R.dome.h.length>0)||JSON.stringify([R.dome,R.shield,state])`);
 await E(`while(state==='levelup')pickCard(0);R.zs=[];R.pend=0;Object.assign(R.wv,{on:0,pick:0,t:30});save.lv.deflect=0;R.dome=null;R.shU=2;hurtTruck(1);'k'`);await W(300);
 await check('Shield skill lights the dome without a Deflector',`(!!R.dome&&R.dome.h.length>0&&state==='run')||JSON.stringify([R.dome,R.shU,R.pend,R.wv,state])`);
 // Shield layers block 50%, 75%, 100%; duration and cooldown have their own cards
 await check('Shield layers block 50/75/100%',`(()=>{const o=[R.inf,R.hp,R.shield];R.inf=null;R.shield=0;R.shU=2;const g=n=>{R.shR=n;R.hp=100;hurtTruck(10);return 100-R.hp};const v=[1,2,3].map(g).join();[R.inf,R.hp,R.shield]=o;R.shR=1;return v==='5,2.5,0'||v})()`);
 await check('Shield cards change layers, time and cooldown',`(()=>{R.shR=1;R.shD=R.shC=0;for(const n of ['Shield layer','Shield battery','Shield capacitor'])CARDS.find(c=>c.name===n).f(S,R);const v=[shLay(),shDur(),SKL[4].cd].join();R.shR=1;R.shD=R.shC=0;return v==='2,4,28'||v})()`);
 await E(`R.shU=0;save.lv.deflect=3;'k'`);
 // strike, held outside the rings, should start Infinity
 await E(`let best=null,bd=0;for(let k=0;k<20000;k++){const i=owPick();if(!R.m.reach[i]||R.solid[i])continue;const x=(i%N)*T+8,y=(i/N|0)*T+8,d=Math.min(...R.m.pads.map(q=>Math.hypot(q[0]*T-x,q[1]*T-y)));if(d>bd){bd=d;best=[x,y]}}R.x=best[0];R.y=best[1];R.left=true;R.t=ST()-3;'k'`);
 for(let i=0;i<10;i++){await E(`if(state==='levelup'&&!R.blPick)pickCard(0);R.shield=99;R.hp=S.maxHp;if(R.sos)for(const f of R.sos)if(Math.hypot(f.x-R.x,f.y-R.y)<200)f.x+=3000;'k'`);await W(400)}
 await check('Dawn Strike runs',`!!R.sweep`);
 await E(`if(R.sweep)R.sweep.end=R.t+.3;'k'`);
 for(let i=0;i<30;i++){if(await E(`if(state==='levelup'&&!R.blPick)pickCard(0);!!(R.sweep&&R.sweep.wind)`))break;await W(300)}
 await check('strike wind-down holds casings',`(dropCas(R.x+60,R.y),!!(R.sweep&&R.sweep.wind)&&(R.day||1)===1&&R.bags.some(b=>b.cas))||JSON.stringify([!!R.sweep,R.sweep&&R.sweep.wind,R.t,R.day,state])`);
 await E(`if(R.sweep&&R.sweep.wind)R.sweep.wind=R.t+.2;'k'`);
 for(let i=0;i<8;i++){await E(`if(state==='levelup'&&!R.blPick)pickCard(0);'k'`);await W(300)}
 await check('wind clears casings',`!R.bags.some(b=>b.cas)`);
 await check('new day and Infinity',`R.day===2&&!!R.inf||JSON.stringify([R.day,R.inf,R.infBroke,R.left,state,R.t,ST()])`);
 await check('blight card offered',`state==='levelup'&&R.blPick===1`);await E(`pickCard(0);'k'`);await tick(3);
 await check('back to driving',`state==='run'||state==='levelup'`);
 // raid floor
 await E(`if(state==='levelup')pickCard(0);enterRaid0(R.sites[0]);'k'`);await W(1500);
 await check('raid starts',`state==='raid'&&!!RD`);
 for(let i=0;i<6;i++){await E(`if(RD&&RD.P)RD.P.hp=RD.P.mhp;'k'`);await W(400)}
 await E(`leaveRaid('back');'k'`);await W(800);
 await check('raid exits to the road',`state==='run'||state==='levelup'`);
 await E(`if(state==='levelup')pickCard(0);R.scrap=100;endRun(true);'k'`);await W(800);
 await check('extract shows results',`state==='results'&&!$('res').hidden`);
 await E(`showGarage();'k'`);await W(500);
 await check('shell casing is legendary',`RAR[itemQ({id:'casing'})][0]==='Legendary'`);
 for(const t of ['u','w','s','i','c','k','j','t','g','p'])await check('garage tab '+t,`gtab='${t}';renderGarage();true`);
 await check('every garage station can be walked to and opens with keys 1 to 7',`(async()=>{const z0=gbTest.home,bad=[],w=ms=>new Promise(r=>setTimeout(r,ms));for(const z of [0,1,2]){gbTest.zone(z);await w(200);for(const id of ['door','lift','sky','stash','bench','crew','guide']){gbTest.open('shop',id);const u=gbTest.P.u,v=gbTest.P.v;gbTest.close();gbTest.at(11,12);gbTest.walkTo(u,v);const p=gbTest.P.path,e=p&&p[p.length-1];gbTest.P.path=null;if(!e||Math.hypot(e[0]-u,e[1]-v)>.1)bad.push(z+id)}}
  for(let k=1;k<8;k++){dispatchEvent(new KeyboardEvent('keydown',{key:''+k}));const on=[...$('gbrail').children].findIndex(b=>b.className==='on');if(on!==k-1||!$('gbdr').classList.contains('st'))bad.push('key'+k)}gbTest.close();gbTest.zone(z0);await w(200);return bad.length?bad.join():true})()`);
 await check('the sky garage opens at home and its rigs can be picked',`gtab='s';renderGarage();const s=save.sky,r=s.rigs.greg;s.rigs.greg=1;const ok=SKY.pickRig('greg')&&s.rig==='greg'&&!$('skyp').hidden&&$('skyp').contains($('skysg'));SKY.pickRig('');s.rigs.greg=r;gtab='u';renderGarage();ok`);
 await E(`asFlush()`);await W(300);
 await check('field guide ticks steps',`!!save.guide.done.r1&&!!save.guide.done.r5&&save.stat.kills>0`);
 await check('run log and records',`Array.isArray(save.log)&&save.log.length===1&&!!save.rec&&save.stat.banked>0`);
 await check('settings open',`stOpen();const ok=$('stm').style.display==='flex'&&$('stb').textContent.includes('Save slots');stClose();ok`);
 await check('auto-save mirrors',`idbGet('latest').then(j=>!!j&&JSON.parse(j).runs===save.runs)`);
 await E(`startOWRun();'k'`);
 for(let i=0;i<40;i++){await W(500);const st=await E(`state`);if(st!=='loading')break}
 await W(1500);await p.keyboard.press('Enter');await tick(4);
 await check('open world runs',`(state==='run'||state==='levelup')&&!!R&&!!R.ow||[state,$('loadt').textContent]+''`);
 if(errs.length){console.log('PAGE ERRORS:\n'+[...new Set(errs)].slice(0,10).join('\n'));fails.push('page errors')}
 await b.close();srv.close();
 console.log(fails.length?`\nSMOKE FAILED: ${fails.length}`:'\nSMOKE PASSED');process.exit(fails.length?1:0)})();
