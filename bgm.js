/* Xybertruck BGM: original chiptunes played with Web Audio. Lawn Patrol (garage), Highway 55 (road), Lights Out (raids),
 * Big Game (bosses), Air Raid (dawn strike), Last Call (results). The game picks the track with XyberBGM.use(id).
 * Self-contained. Load with <script src="bgm.js"></script>. No other hooks needed.
 * - Starts on the first click/keypress (browsers block audio before that).
 * - Press M or click the ♪ button (bottom right) to mute/unmute. Choice is saved.
 * - API: window.XyberBGM.{start(), toggle(), setMuted(bool), setVolume(0..1), isMuted(), use(id), songs(), current()}
 */
(()=>{
'use strict';
let STEP=60/140/4;                         // one 16th note in seconds (per song)
const LS_KEY='xyber.bgm.muted';

/* ---------- score ---------- */
// Lead: tokens "Note:len" with len in 16ths; "." is a rest.
const LEAD_A=[
 'C5:2 .:1 F5:1 .:2 E5:1 F5:1 A5:2 G5:2 F5:2 .:2',
 'D5:2 .:2 F5:2 A5:1 G#5:1 A5:4 .:4',
 'Bb5:2 A5:2 G5:2 F5:2 D5:2 .:2 F5:1 .:1 G5:2',
 'E5:3 .:1 C5:2 .:2 Bb4:2 C5:2 E5:2 G5:2',
 'A5:2 .:1 A5:1 G5:2 F5:2 .:2 C5:1 D5:1 F5:2 .:2',
 'E5:2 .:2 C#5:2 E5:2 G5:4 .:2 A5:1 .:1',
 'F5:2 E5:1 F5:1 D5:2 A4:2 D5:2 .:2 E5:2 F5:2',
 'G5:2 .:2 B4:2 .:2 C5:2 .:2 C6:1 .:3',
];
const LEAD_B=[
 'D6:2 .:2 Bb5:2 .:2 F5:2 G5:2 Bb5:4',
 'Db6:2 .:2 Bb5:2 .:2 F5:2 Gb5:1 F5:1 Db5:4',
 'C6:3 .:1 A5:2 F5:2 .:2 E5:1 F5:1 A5:2 C6:2',
 'D6:2 C6:2 A5:2 F#5:2 D5:4 .:2 F#5:1 A5:1',
 'G5:2 .:1 G5:1 Bb5:2 D6:2 C6:2 Bb5:2 A5:2 G5:2',
 'E5:2 F5:1 G5:1 Bb5:2 G5:2 E5:4 .:4',
 'F5:2 .:2 A5:1 .:1 C6:2 F6:2 .:2 E6:1 Eb6:1 D6:1 Db6:1',
 'C6:2 .:2 G4:1 .:1 A4:1 .:1 Bb4:2 C5:2 E5:2 .:2',
];
// Chords per half bar: [bass root, chord tones...]
const CH={F:['F2','A3','C4','F4'],Dm:['D2','F3','A3','D4'],Bb:['Bb1','D3','F3','Bb3'],C7:['C2','E3','G3','Bb3'],
 A7:['A1','C#3','E3','G3'],G7:['G1','B2','D3','F3'],Bbm:['Bb1','Db3','F3','Bb3'],FA:['A1','A3','C4','F4'],
 D7:['D2','F#3','A3','C4'],Gm:['G1','G3','Bb3','D4']};
const CHORDS_A=['F F','Dm Dm','Bb Bb','C7 C7','F F','A7 A7','Dm Dm','G7 C7'];
const CHORDS_B=['Bb Bb','Bbm Bbm','FA FA','D7 D7','Gm Gm','C7 C7','F F','C7 C7'];
// Drums per bar (16 steps): k kick, s snare, h hat, o open hat, . nothing
const DR_MAIN='k.h.s.h.k.hkshoh', DR_FILL='k.h.s.hkk.sss.ss', DR_B='k.h.s.h.k.h.s.ho';

/* ---------- build event list ---------- */
const NOTE={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function midi(n){const m=/^([A-G])([#b]?)(-?\d)$/.exec(n);let v=NOTE[m[1]]+(m[2]==='#'?1:m[2]==='b'?-1:0);return v+12*(+m[3]+1)}
const hz=m=>440*Math.pow(2,(m-69)/12);
let SONG=[], LEN=0;
const SONGS={};let cur='lawn',pendingSwitch=null;
function toSteps(ev,len){const a=Array.from({length:len},()=>[]);for(const e of ev)if(e.t>=0&&e.t<len)a[e.t].push(e);return a}
function buildLawn(){
 const sections=[[LEAD_A,CHORDS_A,0],[LEAD_B,CHORDS_B,0],[LEAD_A,CHORDS_A,1],[LEAD_B,CHORDS_B,1]];
 let bar=0;const ev=[];
 for(const [lead,chords,pass] of sections){
  for(let b=0;b<8;b++,bar++){
   const base=bar*16;let s=0;
   for(const t of lead[b].split(' ')){const [n,l]=t.split(':');const len=+l;
    if(n!=='.')ev.push({t:base+s,ch:'lead',m:midi(n),len,pass});s+=len}
   if(s!==16)console.warn('[bgm] bar',bar,'has',s,'steps');
   const hc=chords[b].split(' ');
   for(let h=0;h<2;h++){const c=CH[hc[h]],o=base+h*8,r=midi(c[0]);
    // bouncy bass: root, octave, fifth, octave
    [[0,r],[2,r+12],[4,r+7],[6,r+12]].forEach(([d,m])=>ev.push({t:o+d,ch:'bass',m,len:1.6}));
    // off-beat chord stabs (quick arpeggio on the second pulse)
    [2,6].forEach(d=>ev.push({t:o+d,ch:'arp',ms:c.slice(1).map(midi),len:1}));
   }
   const dr=(b===7)?DR_FILL:(lead===LEAD_B?DR_B:DR_MAIN);
   for(let i=0;i<16;i++){const d=dr[i];if(d!=='.')ev.push({t:base+i,ch:'drum',d})}
  }
 }
 SONGS.lawn={name:'Lawn Patrol',bpm:140,len:bar*16,steps:toSteps(ev,bar*16)};
}
buildLawn();
// data: {bpm, steps, lead:[[t,midi,len]], bass:[[t,midi,len]], drumBars:[bar...]}
function addSong(id,d){
 const ev=[];
 for(const [t,m,len] of d.lead)ev.push({t,ch:'lead',m,len,pass:0});
 for(const [t,m,len] of d.bass)ev.push({t,ch:'bass',m,len:Math.min(len,4)*.9});
 (d.drumBars||[]).forEach((b,i,arr)=>{const fill=!arr.includes(b+1)||(b%8===7);const dr=fill?DR_FILL:DR_MAIN;
  for(let k=0;k<16;k++)if(dr[k]!=='.')ev.push({t:b*16+k,ch:'drum',d:dr[k]})});
 SONGS[id]={name:d.name||id,bpm:d.bpm||120,len:d.steps,steps:toSteps(ev,d.steps)};
 use(id);
}
function use(id){if(!SONGS[id])return false;if(id===cur&&!pendingSwitch)return true;if(started)pendingSwitch=id;else load(id);return true}
function load(id){const S=SONGS[id];cur=id;SONG=S.steps;LEN=S.len;STEP=60/S.bpm/4;step=0}
/* ---------- more original tracks, one per occasion ---------- */
// chord names -> [bass root, tones...]: 'Am','E7','F#m','Bb','Gsus','Cmaj7','Bdim'
function chordOf(n){if(CH[n])return CH[n].map(midi);const m=/^([A-G][#b]?)(maj7|m7|m|7|dim|sus|5)?$/.exec(n);if(!m)throw new Error('chord '+n);
 let r=midi(m[1]+'2');if(r>=42)r-=12;const iv={'':[0,4,7],m:[0,3,7],'7':[0,4,7,10],m7:[0,3,7,10],maj7:[0,4,7,11],dim:[0,3,6],sus:[0,5,7],'5':[0,7,12]}[m[2]||''];
 let b=r+24;while(b<52)b+=12;return [r,...iv.map(i=>b+i)]}
const PAT={rock:'k.h.s.hkk.h.s.h.',rockF:'k.h.s.hkk.sss.ss',sneak:'k...h...s...h..h',sneakF:'k...h...s.s.sss.',boss:'k.hsk.hsk.hskkhs',bossF:'kkssk.sskkssssss',march:'k.s.k.s.kss.k.ss',marchF:'k.s.kssssssssssss',shuf:'k..h.s.hk.h..s.h',shufF:'k..h.s.hk.sss.ss'};
function buildSong(id,d){const ev=[];let bar=0;
 for(const sec of d.form){const S=d.sec[sec.s],pass=sec.p|0;
  for(let b=0;b<S.lead.length;b++,bar++){const base=bar*16;let st=0;
   for(const t of S.lead[b].split(' ')){const [n,l,sl]=t.split(':');const len=+l;if(n!=='.')ev.push({t:base+st,ch:'lead',m:midi(n),len,pass,w:d.wave||'p25',v:d.lv||.16,sl:sl?+sl:0});st+=len}
   if(st!==16)console.warn('[bgm]',id,'bar',bar,'has',st);
   const hc=S.ch[b].split(' ');
   for(let h=0;h<2;h++){const c=chordOf(hc[h]),o=base+h*8,r=c[0],tn=c.slice(1);
    const B={bounce:[[0,r],[2,r+12],[4,r+7],[6,r+12]],drive:[[0,r],[1,r],[2,r+12],[3,r],[4,r],[5,r],[6,r+12],[7,r]],pulse:[0,1,2,3,4,5,6,7].map(k=>[k,r]),gallop:[[0,r],[2,r],[3,r],[4,r+12],[6,r],[7,r]],walk:[[0,r],[4,r+7]],slow:[[0,r]]}[d.bass];
    const bl={bounce:1.6,drive:.9,pulse:.7,gallop:.8,walk:3.4,slow:7.5}[d.bass];
    for(const [k,m] of B)ev.push({t:o+k,ch:'bass',m,len:bl,v:d.bv||.42});
    if(d.arp==='stab')[2,6].forEach(k=>ev.push({t:o+k,ch:'arp',ms:tn,len:1}));
    if(d.arp==='roll')for(let k=0;k<8;k++)ev.push({t:o+k,ch:'blip',m:tn[k%tn.length]+12,v:d.av||.045});
    if(d.arp==='pad')ev.push({t:o,ch:'pad',ms:tn,len:7.5,v:d.av||.035})}
   const dr=(b===S.lead.length-1)?PAT[d.dr+'F']:PAT[d.dr];for(let i=0;i<16;i++){const x=dr[i];if(x!=='.')ev.push({t:base+i,ch:'drum',d:x,v:d.dv||1})}}}
 SONGS[id]={name:d.name,bpm:d.bpm,len:bar*16,steps:toSteps(ev,bar*16)}}
// Highway 55: driving the open road
buildSong('road',{name:'Highway 55',bpm:150,wave:'p25',bass:'drive',arp:'stab',dr:'rock',bv:.36,form:[{s:'A'},{s:'B'},{s:'A',p:1},{s:'B',p:1}],sec:{
 A:{ch:['Am Am','F F','C C','G G','Am Am','F F','C G','E7 E7'],lead:[
  'A4:2 .:1 A4:1 C5:2 E5:2 A5:3 .:1 G5:2 E5:2','F5:4 E5:2 D5:2 C5:2 .:2 A4:2 C5:2','E5:2 .:1 E5:1 G5:2 E5:2 C5:4 .:2 D5:2','B4:2 D5:2 G5:4 F#5:2 G5:2 .:4',
  'A5:2 .:1 A5:1 G5:2 E5:2 C6:3 .:1 B5:2 A5:2','F5:2 A5:2 C6:4 A5:2 F5:2 .:2 E5:2','G5:2 E5:2 C5:2 E5:2 D5:2 B4:2 G4:2 B4:2','E5:4 G#5:4 B5:4 .:2 E5:1 .:1']},
 B:{ch:['Dm Dm','Am Am','Bb Bb','F E7','Dm Dm','Am Am','Bb C','E7 E7'],lead:[
  'D5:3 .:1 F5:2 A5:2 D6:4 C6:2 A5:2','E5:4 .:2 C5:1 D5:1 E5:4 A4:4','F5:2 .:1 F5:1 Bb5:2 D6:2 F6:4 D6:2 Bb5:2','A5:4 C6:2 A5:2 G#5:4 E5:4',
  'D6:2 .:1 D6:1 C6:2 A5:2 F5:2 D5:2 F5:2 A5:2','C6:2 B5:2 A5:2 E5:2 C5:4 .:2 E5:2','F5:2 G5:2 Bb5:2 D6:2 C6:2 E6:2 G6:2 E6:2','G#5:4 B5:2 .:2 E6:4 .:2 E5:1 .:1']}}});
// Lights Out: creeping through a raid
buildSong('raid',{name:'Lights Out',bpm:108,wave:'tri',lv:.2,bass:'pulse',bv:.3,arp:'pad',av:.03,dr:'sneak',dv:.7,form:[{s:'A'},{s:'B'},{s:'A',p:1},{s:'B',p:1}],sec:{
 A:{ch:['Dm Dm','Dm Dm','Bb Bb','A A','Dm Dm','Gm Gm','Eb Eb','A7 A7'],lead:[
  '.:4 D5:4 .:2 F5:2 E5:4','D5:8 .:8','.:4 D5:2 F5:2 Bb5:6 A5:2','A5:8 .:4 C#5:4','.:4 D5:4 .:2 F5:2 A5:4','Bb5:6 A5:2 G5:8','.:2 G5:2 Bb5:2 Eb6:6 D6:4','C#6:8 .:4 A5:2 .:2']},
 B:{ch:['Gm Gm','Dm Dm','Eb Eb','Dm Dm','Gm Gm','Bb Bb','Eb Eb','A A'],lead:[
  'G5:4 Bb5:4 D6:6 C6:2','A5:8 .:4 F5:4','G5:4 Bb5:4 Eb6:4 D6:2 C6:2','D6:8 .:8','Bb5:2 .:2 G5:2 .:2 D5:4 G5:4','F5:4 D5:4 Bb4:8','Eb5:4 G5:4 Bb5:4 Eb6:4','E6:4 C#6:4 A5:4 .:4']}}});
// Big Game: boss fights, on the road and in the raids
buildSong('boss',{name:'Big Game',bpm:168,wave:'p50',lv:.15,bass:'gallop',bv:.38,arp:'roll',av:.04,dr:'boss',form:[{s:'A'},{s:'B'},{s:'A',p:1},{s:'B',p:1}],sec:{
 A:{ch:['Em Em','C C','D D','B7 B7','Em Em','C C','Am B7','Em Em'],lead:[
  'E5:1 .:1 E5:1 .:1 G5:2 B5:2 E6:4 D6:2 B5:2','C6:3 .:1 B5:2 G5:2 E5:4 G5:2 A5:2','D6:2 .:1 D6:1 F#6:2 D6:2 A5:4 .:2 F#5:2','D#6:4 B5:2 F#5:2 A5:2 G5:2 F#5:2 D#5:2',
  'E5:1 .:1 E5:1 .:1 G5:2 B5:2 E6:2 G6:2 F#6:2 E6:2','G6:4 E6:2 C6:2 E6:4 G6:4','A6:2 G6:2 E6:2 C6:2 B5:2 D#6:2 F#6:2 A6:2','G6:2 F#6:2 E6:4 .:2 B4:1 .:1 E5:2 .:2']},
 B:{ch:['Am Am','Em Em','F F','B7 B7','Am Am','G G','C D','B7 B7'],lead:[
  'A5:4 C6:2 E6:2 A6:4 G6:2 E6:2','G6:4 B5:2 E6:2 D6:4 B5:4','C6:2 F6:2 A6:4 G6:2 F6:2 C6:4','B5:2 D#6:2 F#6:2 A6:2 B6:4 .:4',
  'A5:2 .:1 A5:1 C6:2 E6:2 A6:2 .:2 G6:2 E6:2','D6:2 .:1 D6:1 G6:2 B6:2 D7:4 B6:4','C7:4 B6:2 G6:2 D7:4 A6:4','F#6:2 D#6:2 B5:2 F#5:2 B5:4 .:4']}}});
// Air Raid: the siren and the dawn strike
buildSong('dawn',{name:'Air Raid',bpm:132,wave:'p12',lv:.17,bass:'drive',bv:.34,arp:'stab',dr:'march',form:[{s:'A'},{s:'B'},{s:'A',p:1},{s:'B',p:1}],sec:{
 A:{ch:['Cm Cm','Ab Ab','Fm Fm','G G','Cm Cm','Ab Ab','Bb Bb','G G'],lead:[
  'C5:8:2 C6:8:.5','Eb5:4 D5:2 C5:2 Eb5:4 G5:4','F5:4 Ab5:4 C6:4 Ab5:4','G5:4 B5:4 D6:6 .:2','C5:8:2 C6:8:.5','Eb6:4 D6:2 C6:2 Ab5:4 Eb5:4','Bb5:4 D6:4 F6:4 D6:4','B5:8 G5:4 .:4']},
 B:{ch:['Fm Fm','Cm Cm','Ab Ab','G G','Fm Fm','Cm Cm','Ab Ab','G G'],lead:[
  'F5:2 .:1 F5:1 Ab5:2 C6:2 F6:4 Eb6:2 C6:2','Eb6:4 D6:2 C6:2 G5:4 .:4','Ab5:2 .:1 Ab5:1 C6:2 Eb6:2 Ab6:4 G6:2 Eb6:2','D6:4 B5:4 G5:4 .:4',
  'C5:8:2 C6:8:.5','G5:2 .:2 G5:2 .:2 Eb6:4 D6:4','C6:2 Ab5:2 Eb5:2 Ab5:2 C6:2 Eb6:2 Ab6:4','G6:8:.5 .:8']}}});
// Last Call: the results screen, a lazy shuffle at Xay's bar
buildSong('results',{name:'Last Call',bpm:96,wave:'p50',lv:.13,bass:'walk',bv:.4,arp:'pad',av:.04,dr:'shuf',dv:.6,form:[{s:'A'},{s:'A',p:1}],sec:{
 A:{ch:['F F','Dm Dm','Gm Gm','C7 C7','F F','Bb Bb','Gm C7','F F'],lead:[
  'A5:3 .:1 G5:2 F5:2 C5:4 .:2 D5:2','F5:4 A5:2 .:2 D5:6 .:2','Bb5:3 .:1 A5:2 G5:2 D5:4 .:2 E5:2','G5:4 E5:2 C5:2 E5:6 .:2',
  'A5:2 C6:2 A5:2 F5:2 A5:4 .:2 G5:2','F5:2 D5:2 Bb4:2 D5:2 F5:6 .:2','G5:3 .:1 Bb5:2 A5:2 G5:4 E5:4','F5:8 .:4 C5:2 .:2']}}});
load('lawn');

/* ---------- audio graph ---------- */
var ac=null,master=null,bus=null,noiseBuf=null,waves={},timer=null,nextT=0,step=0,started=false;
let muted=localStorage.getItem(LS_KEY)==='1', volume=0.32;
function pulseWave(duty){
 const N=48,re=new Float32Array(N),im=new Float32Array(N);
 for(let n=1;n<N;n++)re[n]=2/(n*Math.PI)*Math.sin(n*Math.PI*duty);
 return ac.createPeriodicWave(re,im);
}
function init(){
 const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;
 ac=new AC();
 master=ac.createGain();master.gain.value=muted?0:volume;
 const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=9000;
 const comp=ac.createDynamicsCompressor();comp.threshold.value=-14;comp.ratio.value=3;
 bus=ac.createGain();bus.connect(lp);lp.connect(comp);comp.connect(master);master.connect(ac.destination);
 waves={p12:pulseWave(.125),p25:pulseWave(.25),p50:pulseWave(.5)};
 noiseBuf=ac.createBuffer(1,ac.sampleRate*.5,ac.sampleRate);
 const d=noiseBuf.getChannelData(0);let lfsr=1;          // NES-ish LFSR noise
 for(let i=0;i<d.length;i++){const bit=(lfsr^(lfsr>>1))&1;lfsr=(lfsr>>1)|(bit<<14);d[i]=(lfsr&1)?.8:-.8}
 return true;
}
function tone(wave,f,t,dur,vol,{type,vib,slide}={}){
 const o=ac.createOscillator(),g=ac.createGain();
 if(type)o.type=type;else o.setPeriodicWave(wave);
 o.frequency.setValueAtTime(f,t);
 if(slide)o.frequency.exponentialRampToValueAtTime(f*slide,t+dur);
 if(vib&&dur>.25){const l=ac.createOscillator(),lg=ac.createGain();l.frequency.value=6;lg.gain.setValueAtTime(0,t);
  lg.gain.linearRampToValueAtTime(18,t+dur);l.connect(lg);lg.connect(o.detune);l.start(t);l.stop(t+dur+.05)}
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.004);
 g.gain.setTargetAtTime(vol*.65,t+.01,.06);g.gain.setTargetAtTime(0,t+dur,.015);
 o.connect(g);g.connect(bus);o.start(t);o.stop(t+dur+.12);
}
function noise(t,dur,vol,hp,bp){
 const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();
 s.buffer=noiseBuf;s.loop=true;f.type=bp?'bandpass':'highpass';f.frequency.value=hp;
 g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.001,t+dur);
 s.connect(f);f.connect(g);g.connect(bus);s.start(t,Math.random()*.4);s.stop(t+dur+.02);
}
function play(e,t){
 switch(e.ch){
  case 'lead':{const dur=e.len*STEP*(e.len>=3?.95:.8),v=e.v||.16;
   if(e.w==='tri')tone(null,hz(e.m),t,dur,v,{type:'triangle',vib:true,slide:e.sl||0});
   else tone(e.w?waves[e.w]:(e.pass?waves.p50:waves.p25),hz(e.m),t,dur,v,{vib:!e.sl,slide:e.sl||0});
   if(e.pass)tone(waves.p12,hz(e.m)*1.003,t+STEP*.75,dur,.045); // light echo on repeat
   break}
  case 'bass':tone(null,hz(e.m),t,e.len*STEP*.8,e.v||.42,{type:'triangle'});break;
  case 'blip':tone(waves.p12,hz(e.m),t,STEP*.7,e.v||.045);break;
  case 'pad':e.ms.forEach(m=>tone(null,hz(m),t,e.len*STEP,e.v||.035,{type:'sine',vib:true}));break;
  case 'arp':{const n=e.ms.length,sub=STEP/n;
   e.ms.forEach((m,i)=>tone(waves.p12,hz(m),t+i*sub,sub*.9,.07));break}
  case 'drum':{const v=e.v||1;
   if(e.d==='k')tone(null,150,t,.11,.7*v,{type:'triangle',slide:.3});
   else if(e.d==='s'){noise(t,.12,.35*v,1800,true);tone(null,220,t,.05,.18*v,{type:'triangle',slide:.5})}
   else if(e.d==='h')noise(t,.03,.12*v,7000);
   else if(e.d==='o')noise(t,.14,.1*v,6000);}
   break;
 }
}
function tick(){
 if(pendingSwitch){load(pendingSwitch);pendingSwitch=null;nextT=Math.max(nextT,ac.currentTime+.05);if(!muted){const g=master.gain,n=ac.currentTime;g.cancelScheduledValues(n);g.setValueAtTime(volume*.15,n);g.linearRampToValueAtTime(volume,n+.6)}}
 while(nextT<ac.currentTime+.12){for(const e of SONG[step])play(e,nextT);nextT+=STEP;step=(step+1)%LEN}
}
function start(){
 if(!ac&&!init())return;
 if(ac.state==='suspended')ac.resume();
 if(started)return;started=true;
 nextT=ac.currentTime+.08;step=0;timer=setInterval(tick,25);tick();
}
function setMuted(m){muted=!!m;localStorage.setItem(LS_KEY,muted?'1':'0');
 if(ac)master.gain.setTargetAtTime(muted?0:volume,ac.currentTime,.05);
 if(!muted)start();btnSync()}
function setVolume(v){volume=Math.max(0,Math.min(1,v));if(ac&&!muted)master.gain.setTargetAtTime(volume,ac.currentTime,.05)}

/* ---------- UI: mute button + M key ---------- */
let btn=null;
function btnSync(){if(!btn)return;btn.textContent=muted?'♪ OFF':'♪ ON';btn.setAttribute('aria-pressed',String(!muted));
 btn.title=(muted?'Music off':'Music on')+' (M)'}
function mkBtn(){
 btn=document.createElement('button');btn.id='bgmBtn';btn.type='button';btn.setAttribute('aria-label','Toggle music');
 btn.style.cssText='position:fixed;right:10px;bottom:10px;z-index:9999;padding:6px 9px;font:10px/1 "Press Start 2P",ui-monospace,monospace;'+
  'background:#1d1914;color:#ffd34d;border:2px solid #4a3e31;border-radius:0;cursor:pointer;opacity:.85';
 btn.addEventListener('click',e=>{e.stopPropagation();setMuted(!muted);btn.blur()});
 document.body.appendChild(btn);btnSync();
}
if(document.body)mkBtn();else addEventListener('DOMContentLoaded',mkBtn);
addEventListener('keydown',e=>{
 if(e.key.toLowerCase()==='m'&&!e.repeat&&!(window.XyberBGM&&XyberBGM.claimM&&XyberBGM.claimM())&&!/INPUT|TEXTAREA|SELECT/.test((e.target&&e.target.tagName)||'')){setMuted(!muted);return}
 if(!muted)start();
},true);
addEventListener('pointerdown',()=>{if(!muted)start()},true);
document.addEventListener('visibilitychange',()=>{if(!ac)return;document.hidden?ac.suspend():(started&&ac.resume())});

window.XyberBGM={start,addSong,use,songs:()=>Object.keys(SONGS),names:()=>Object.fromEntries(Object.entries(SONGS).map(([k,v])=>[k,v.name])),current:()=>cur,toggle:()=>setMuted(!muted),setMuted,setVolume,isMuted:()=>muted,_song:()=>({steps:LEN,seconds:LEN*STEP})};
})();
