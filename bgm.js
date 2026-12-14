/* Xybertruck BGM: "Lawn Patrol" (original chiptune, procedurally played with Web Audio)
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
function use(id){if(!SONGS[id])return false;if(started)pendingSwitch=id;else load(id);return true}
function load(id){const S=SONGS[id];cur=id;SONG=S.steps;LEN=S.len;STEP=60/S.bpm/4;step=0}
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
  case 'lead':{const dur=e.len*STEP*(e.len>=3?.95:.8);
   tone(e.pass?waves.p50:waves.p25,hz(e.m),t,dur,.16,{vib:true});
   if(e.pass)tone(waves.p12,hz(e.m)*1.003,t+STEP*.75,dur,.045); // light echo on repeat
   break}
  case 'bass':tone(null,hz(e.m),t,e.len*STEP*.8,.42,{type:'triangle'});break;
  case 'arp':{const n=e.ms.length,sub=STEP/n;
   e.ms.forEach((m,i)=>tone(waves.p12,hz(m),t+i*sub,sub*.9,.07));break}
  case 'drum':
   if(e.d==='k')tone(null,150,t,.11,.7,{type:'triangle',slide:.3});
   else if(e.d==='s'){noise(t,.12,.35,1800,true);tone(null,220,t,.05,.18,{type:'triangle',slide:.5})}
   else if(e.d==='h')noise(t,.03,.12,7000);
   else if(e.d==='o')noise(t,.14,.1,6000);
   break;
 }
}
function tick(){
 if(pendingSwitch){load(pendingSwitch);pendingSwitch=null;nextT=Math.max(nextT,ac.currentTime+.05)}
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
 if(e.key.toLowerCase()==='m'&&!e.repeat&&!/INPUT|TEXTAREA|SELECT/.test((e.target&&e.target.tagName)||'')){setMuted(!muted);return}
 if(!muted)start();
},true);
addEventListener('pointerdown',()=>{if(!muted)start()},true);
document.addEventListener('visibilitychange',()=>{if(!ac)return;document.hidden?ac.suspend():(started&&ac.resume())});

window.XyberBGM={start,addSong,use,songs:()=>Object.keys(SONGS),current:()=>cur,toggle:()=>setMuted(!muted),setMuted,setVolume,isMuted:()=>muted,_song:()=>({steps:LEN,seconds:LEN*STEP})};
})();
