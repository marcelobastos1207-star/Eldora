
(()=>{'use strict';
let mv=70;try{const s=localStorage.getItem('df_music_vol');if(s!==null&&+s>=0&&+s<=100)mv=+s;}catch(e){}
let bus,pad,bell,drum,heart,L={},ready=false,mood='',step=0,chordI=0,lastCombat=0;
const vr=$('cfg-vol')&&$('cfg-vol').parentElement;
if(vr){vr.insertAdjacentHTML('afterend',`<div class="set-row"><label for="cfg-mus">Volume da Trilha Sonora</label><span id="cfg-mus-v">${mv}%</span><input id="cfg-mus" type="range" min="0" max="100" step="5" value="${mv}"></div>`);
  $('cfg-mus').addEventListener('input',e=>{mv=+e.target.value;$('cfg-mus-v').textContent=mv+'%';try{localStorage.setItem('df_music_vol',mv);}catch(x){}if(bus)bus.gain.rampTo(mv/100*.72,.2);});}
/* Ré menor / frígio: calmo, sombrio, maligno */
const CH={
  calm:[['D3','A3','F4'],['Bb2','F3','D4'],['G2','D3','Bb3'],['A2','E3','C#4']],
  dark:[['D3','A3','F4'],['Eb3','Bb3','Gb4'],['Bb2','F3','Db4'],['A2','E3','G4']],
  evil:[['D2','A2','Eb3'],['D2','Ab2','C3'],['Bb1','F2','Gb3'],['A1','Eb2','Ab2']]};
const BELLS={menu:['D5','F5','A5','C6'],day:['D5','F5','A5','E5'],night:['D5','Eb5','A5','Bb5','F5'],blood:['D5','Eb5','Ab5','Gb5'],dungeon:['A6','E7','D7'],boss:['D4','Ab4','Eb5']};
const BP={menu:.5,day:.2,night:.35,blood:.4,dungeon:.3,combat:0,boss:.15};
const M={menu:{d:.5,p:.6,b:.5,r:0},day:{d:.3,p:.5,b:.35,r:0},night:{d:.55,p:.55,b:.5,r:0},blood:{d:.8,p:.6,b:.55,r:1},dungeon:{d:.85,p:.3,b:.3,r:0},combat:{d:.6,p:.4,b:.1,r:1},boss:{d:.85,p:.6,b:.25,r:1}};
const set=m=>m==='blood'||m==='boss'||m==='combat'?CH.evil:(m==='night'||m==='dungeon')?CH.dark:CH.calm;
async function build(){
  if(ready||!sound.ok)return;ready=true;
  bus=new Tone.Gain(mv/100*.72).connect(sound.comp);
  const rev=new Tone.Reverb({decay:7,wet:.55}).connect(bus),mk=n=>new Tone.Gain(0).connect(n||bus);
  L={drone:mk(),pad:mk(rev),bell:mk(rev),drum:mk(),heart:mk()};L.heart.gain.value=.8;
  const lp=new Tone.Filter(180,'lowpass').connect(L.drone);
  new Tone.LFO(.05,100,320).connect(lp.frequency).start();
  [['D1',0],['D2',7],['A1',-6]].forEach(([n,d])=>{const o=new Tone.Oscillator(n,'sawtooth');o.detune.value=d;o.volume.value=-14;o.connect(lp);o.start();});
  pad=new Tone.PolySynth(Tone.Synth,{oscillator:{type:'fatsawtooth',count:3,spread:28},envelope:{attack:3,decay:1,sustain:.8,release:5}}).connect(new Tone.Filter(1100,'lowpass').connect(L.pad));pad.volume.value=-16;
  bell=new Tone.PolySynth(Tone.FMSynth,{harmonicity:3.01,modulationIndex:6,envelope:{attack:.01,decay:2.4,sustain:0,release:3},modulationEnvelope:{attack:.01,decay:1,sustain:0,release:1}}).connect(L.bell);bell.volume.value=-20;
  drum=new Tone.MembraneSynth({pitchDecay:.08,octaves:3,envelope:{attack:.005,decay:.7,sustain:0,release:.4}}).connect(L.drum);drum.volume.value=-6;
  heart=new Tone.MembraneSynth({pitchDecay:.05,octaves:2,envelope:{attack:.005,decay:.25,sustain:0}}).connect(L.heart);heart.volume.value=-4;
  Tone.Transport.bpm.value=100;Tone.Transport.scheduleRepeat(onStep,'16n');Tone.Transport.start();
}
function setMood(m){
  if(m===mood)return;mood=m;const c=M[m],t=(m==='combat'||m==='boss')?1.2:4;
  L.drone.gain.rampTo(c.d,t);L.pad.gain.rampTo(c.p,t);L.bell.gain.rampTo(c.b,t);L.drum.gain.rampTo(c.r,.8);
}
function onStep(t){
  try{
    step++;const s=step%16;
    if(step%48===1){chordI=(chordI+1)%4;pad.triggerAttackRelease(set(mood)[chordI],7.5,t);}
    if(s%8===0&&Math.random()<(BP[mood]||0)){const n=BELLS[mood]||BELLS.day;bell.triggerAttackRelease(n[Math.floor(Math.random()*n.length)],'2n',t,.35+Math.random()*.3);}
    let hit=0;
    if(mood==='combat')hit=[0,3,8,11].includes(s)?(s%8===0?1:.7):0;
    else if(mood==='boss')hit=s%2===0?(s%8===0?1:.55):0;
    else if(mood==='blood')hit=s%8===0?.9:0;
    if(hit)drum.triggerAttackRelease('D1','8n',t,hit);
    if(P&&G.playing&&P.hp/P.maxHp<.3&&(step%8===0||step%8===2))heart.triggerAttackRelease('C1','16n',t,step%8===0?.9:.6);
  }catch(e){}
}
function pick(){
  if(!G.playing||!P)return'menu';
  const b=$('boss');if(b&&!b.hidden)return'boss';
  const now=performance.now();
  for(const e of G.enemies){if(e.dead||!e.aggro||!e.group)continue;
    if(Math.hypot(e.group.position.x-P.pos.x,e.group.position.z-P.pos.z)<28){lastCombat=now;break;}}
  if(now-lastCombat<6000)return'combat';
  if(G.inDungeon)return'dungeon';
  if(G.isNight)return G.bloodMoon?'blood':'night';
  return'day';
}
['pointerdown','pointerup','keydown','touchstart','touchend'].forEach(ev=>addEventListener(ev,()=>sound.init(),{capture:true}));
setInterval(()=>{try{if(!ready&&sound.ok)build();else if(ready)setMood(pick());}catch(e){}},700);
document.addEventListener('visibilitychange',()=>{try{const c=Tone.getContext().rawContext;document.hidden?c.suspend():c.resume();}catch(e){}});
})();
