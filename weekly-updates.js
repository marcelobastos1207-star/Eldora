
/* =================== ATUALIZAÇÕES SEMANAIS AUTOMÁTICAS ===================
   Toda segunda-feira (hora do aparelho): nova bênção + novo desafio.
   Cada desafio concluído soma +1% de XP e ouro permanentes ao herói (máx. +20%). */
(()=>{'use strict';
const EVENTS=[
  {name:'Semana do Saber',   desc:'+25% de experiência',            xp:.25, gold:0,   luck:0, goal:30},
  {name:'Semana do Ouro',    desc:'+35% de ouro',                   xp:0,   gold:.35, luck:0, goal:35},
  {name:'Semana da Fortuna', desc:'+3 de Sorte (saques melhores)',  xp:0,   gold:0,   luck:3, goal:40},
  {name:'Semana da Caçada',  desc:'+15% de experiência e ouro',     xp:.15, gold:.15, luck:0, goal:50},
  {name:'Semana dos Cristais',desc:'+10% de XP e ouro, +2 de Sorte',xp:.10, gold:.10, luck:2, goal:45}
];
const LEGACY_STEP=.01, LEGACY_MAX=20;
const weekOf=(d=new Date())=>Math.floor((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(2026,0,5))/6048e5);
const eventOf=w=>EVENTS[((w%EVENTS.length)+EVENTS.length)%EVENTS.length];
const daysLeft=()=>7-((new Date().getDay()+6)%7);
const inGame=()=>!!(G.playing&&P);
function data(){
  if(!G.story||typeof G.story!=='object') G.story={};
  const s=G.story.weekly||(G.story.weekly={week:null,kills:0,done:false,legacy:0});
  const w=weekOf();
  if(s.week===null||w>s.week){ s.week=w; s.kills=0; s.done=false; }   // relógio atrasado não reinicia o desafio
  return s;
}
const ev=()=>eventOf(weekOf());
const legacy=()=>inGame()?Math.min(LEGACY_MAX,data().legacy)*LEGACY_STEP:0;

const _xp=window.gainXp;
window.gainXp=function(n){ return _xp.call(this, inGame()?Number(n)*(1+ev().xp+legacy()):n); };
const _luck=window.luckLvl;
window.luckLvl=function(){ return _luck()+(inGame()?ev().luck:0); };

function bonusGold(before){
  const extra=Math.round(Math.max(0,P.gold-before)*(ev().gold+legacy()));
  if(extra>0){ P.gold+=extra; syncGoldQuests(); }
}
function complete(s){
  s.done=true; s.legacy=Math.min(LEGACY_MAX,s.legacy+1);
  const gold=150+P.lvl*40; P.gold+=gold;
  _xp(60+P.lvl*30);
  receiveOrDrop(makeItem(rollLoot(P.lvl+5,true)));
  sound.levelS();
  toast({name:'Desafio semanal concluído!',rarity:'Legendary',icon:'aura'},`+${gold} ouro, item especial e Legado +${s.legacy}%`);
  syncGoldQuests(); saveGame(true);
}
function countKill(){
  const s=data(); if(s.done) return;
  s.kills++;
  if(s.kills>=ev().goal) complete(s);
}
function wrapReward(name){
  const orig=window[name];
  window[name]=function(e){
    if(!inGame()||!e) return orig.apply(this,arguments);
    const had=e.rewarded, before=P.gold;
    const r=orig.apply(this,arguments);
    if(!had&&e.rewarded){ bonusGold(before); countKill(); render(); }
    return r;
  };
}
wrapReward('grantKillRewards'); wrapReward('grantSharedKillXp');

/* ---------- painel ---------- */
const css=document.createElement('style');
css.textContent=`#wk-btn{position:fixed;right:calc(12px + env(safe-area-inset-right,0px));bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:9000;background:rgba(10,8,8,.9);color:#e8d3a0;border:1px solid #c9a24b;border-radius:8px;padding:8px 12px;font:600 13px serif;cursor:pointer}
#wk-box{position:fixed;inset:0;z-index:9001;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.7);padding:16px}
#wk-box[hidden],#wk-btn[hidden]{display:none}
#wk-box>div{max-width:360px;width:100%;background:#141011;color:#eadfc4;border:1px solid #c9a24b;border-radius:12px;padding:18px;font:15px/1.5 serif}
#wk-box h3{margin:0 0 8px;color:#e8c673}#wk-box button{width:100%;margin-top:12px;padding:10px;background:#8c1d1d;color:#fff;border:0;border-radius:8px}`;
document.head.appendChild(css);
const btn=document.createElement('button'); btn.id='wk-btn'; btn.type='button'; btn.textContent='✦ Semana';
const box=document.createElement('div'); box.id='wk-box'; box.hidden=true;
document.body.append(btn,box);
function render(){
  if(box.hidden) return;
  const e=ev(), s=inGame()?data():null, d=daysLeft();
  box.innerHTML=`<div><h3>${e.name}</h3><p><b>Bênção:</b> ${e.desc}<br><b>Desafio:</b> derrote ${e.goal} inimigos${s?` — ${s.done?'concluído ✓':s.kills+'/'+e.goal}`:''}<br>`+
    `<b>Legado:</b> ${s?`+${Math.min(LEGACY_MAX,s.legacy)}% de XP e ouro (máx. ${LEGACY_MAX}%)`:'carregue um herói para ver'}<br>`+
    `<b>Próxima atualização:</b> em ${d} dia${d>1?'s':''} (${eventOf(weekOf()+1).name})</p><button type="button">Fechar</button></div>`;
  box.querySelector('button').onclick=()=>{box.hidden=true;};
}
btn.onclick=()=>{box.hidden=false;render();};
box.addEventListener('pointerdown',e=>{if(e.target===box)box.hidden=true;});

/* aparece só no menu inicial e na pausa, para não cobrir os controles em combate;
   também detecta a virada da semana com o jogo aberto */
let seen=weekOf();
setInterval(()=>{
  btn.hidden=!(!$('splash').hidden||!$('overlay').hidden);
  const w=weekOf();
  if(w!==seen){ seen=w; if(inGame()){ data(); toast({name:'Nova atualização semanal',rarity:'Epic',icon:'aura'},`${ev().name}: ${ev().desc}`); } render(); }
},1000);
const _start=window.startGame;
window.startGame=function(){
  const r=_start.apply(this,arguments);
  setTimeout(()=>{ if(inGame()){ data(); toast({name:ev().name,rarity:'Epic',icon:'aura'},`${ev().desc} · desafio: ${ev().goal} abates`); } },1500);
  return r;
};
window.WEEKLY={weekOf,eventOf,data};
})();
