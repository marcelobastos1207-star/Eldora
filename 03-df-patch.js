
(()=>{'use strict';
const mk=(t,id)=>{const e=document.createElement(t);e.id=id;document.body.appendChild(e);return e;};
mk('div','df-grain');const blood=mk('div','df-blood'),ash=mk('canvas','df-ash'),dth=mk('div','df-death'),gc=$('game');
const actx=ash.getContext('2d');let AW=0,AH=0;
const sizeAsh=()=>{AW=ash.width=innerWidth;AH=ash.height=innerHeight;};sizeAsh();addEventListener('resize',sizeAsh);
const flakes=Array.from({length:70},()=>({x:Math.random(),y:Math.random(),r:.6+Math.random()*1.8,s:.03+Math.random()*.08,d:Math.random()*6}));
document.title='Eldora · Cinzas dos Sete Cristais';
const sub=document.querySelector('#splash .sp-sub');if(sub)sub.textContent='Onde os mortos não descansam · As Cinzas dos Sete Cristais';
try{renderer.toneMappingExposure=1.02;}catch(e){}

/* atmosfera: névoa densa, cores frias, Lua de Sangue */
const _udn=updateDayNightCycle;
window.updateDayNightCycle=function(dt,f){
  _udn(dt,f);
  if(G.inDungeon)return;
  scene.fog.density*=1.3;hemiLight.intensity*=.72;moon.intensity*=.8;
  scene.fog.color.multiplyScalar(.72);
  const bm=G.bloodMoon&&G.isNight;
  if(bm){scene.fog.color.lerp(new THREE.Color(0x3a0a0c),.55);moonMat.color.setHex(0xc42222);moon.color.setHex(0xff5a4a);moonMesh.scale.setScalar(1.35);}
  else{moonMat.color.setHex(0xe6f2ef);moonMesh.scale.setScalar(1);}
  scene.background.copy(scene.fog.color);
  const pill=$('time-pill');if(bm&&pill){pill.textContent=pill.textContent.replace('Noite','Lua de Sangue');pill.classList.add('df-bm');}
};
/* Lua de Sangue: inimigos +30% de dano, recompensas +50% */
const _hp=hurtPlayer;
window.hurtPlayer=function(raw,from){
  if(G.bloodMoon&&G.isNight&&!G.inDungeon)raw*=1.3;
  const h=P.hp;_hp(raw,from);
  if(P.hp<h){blood.classList.remove('hit');void blood.offsetWidth;blood.classList.add('hit');}
};
const _ke=killEnemy;
window.killEnemy=function(e,remote){
  const was=e.dead;_ke(e,remote);
  if(!was&&!remote&&G.bloodMoon&&G.isNight&&!G.inDungeon){
    gainXp(Math.round((e.xp||10)*.5));const g=Math.round((e.gold||12)*.5);P.gold+=g;
    try{syncGoldQuests();}catch(x){}
  }
};
/* alma perdida: recupere ouro e XP onde caiu */
let R=null;
function dropRemains(pos,lg,lx){
  clearRemains();
  const g=new THREE.Group();
  const orb=new THREE.Mesh(new THREE.IcosahedronGeometry(.45,1),new THREE.MeshBasicMaterial({color:0x9fe8ff,transparent:true,opacity:.9,fog:false}));
  const beam=new THREE.Mesh(new THREE.CylinderGeometry(.18,.5,16,10,1,true),new THREE.MeshBasicMaterial({color:0x6fcfff,transparent:true,opacity:.22,depthWrite:false}));
  beam.position.y=7;const li=new THREE.PointLight(0x7fd8ff,1.6,16,1.6);
  g.add(orb,beam,li);g.position.set(pos.x,terrainH(pos.x,pos.z)+1.1,pos.z);scene.add(g);
  R={g,orb,lg,lx,stage:G.stageIdx};
}
function clearRemains(){if(!R)return;scene.remove(R.g);R=null;}
const _pd=playerDeath;
window.playerDeath=function(){
  if(G.dying||!P)return _pd();
  const base=(G.inDungeon&&G.savedOverworldPos)?G.savedOverworldPos.clone():P.pos.clone();
  const g0=P.gold,x0=P.xp||0;
  _pd();
  const lg=g0-P.gold,lx=x0-(P.xp||0);
  if(lg>0||lx>0)dropRemains(base,lg,lx);
  dth.innerHTML='Você sucumbiu<small>'+(R?'Sua alma aguarda onde você caiu…':'A escuridão cobra o seu preço.')+'</small>';
  dth.classList.remove('on');void dth.offsetWidth;dth.classList.add('on');
};
/* introdução sombria ao iniciar nova jornada */
const _sg=startGame;
window.startGame=function(d){
  const r=_sg.apply(this,arguments);clearRemains();G.bloodMoon=false;
  if(!d)setTimeout(intro,500);return r;
};
function intro(){
  const o=document.createElement('div');o.id='df-intro';
  const L=['Os deuses criaram o mundo. Os homens construíram os reinos.','Mas ninguém perguntou o que existia antes deles.','À meia-noite, o sino de Eldoria tocou — e um dos Sete Cristais desapareceu.','Em sua pele, uma cicatriz antiga começa a arder. Levante-se, herdeiro sem nome.'];
  o.innerHTML=L.map((t,i)=>`<p style="animation-delay:${i*2.4}s">${t}</p>`).join('')+'<small>toque para pular</small>';
  const end=()=>{o.classList.add('out');setTimeout(()=>o.remove(),900);};
  o.addEventListener('pointerdown',end);document.body.appendChild(o);setTimeout(end,11200);
}

// Editor de posicionamento dos controles móveis.
// Cada controle é salvo pelo CENTRO, em fração da tela, separado para retrato e paisagem.
// Os estilos são aplicados com !important porque o tema da HUD também usa !important.
const TOUCH_IDS=['stick','t-interact','t-potion','t-crouch','t-jump','t-dodge','t-block','t-attack','t-heavy'];
const TOUCH_NAMES={stick:'Joystick','t-interact':'Interagir','t-potion':'Poção','t-crouch':'Agachar','t-jump':'Pular','t-dodge':'Esquiva','t-block':'Defesa','t-attack':'Ataque','t-heavy':'Ataque forte'};
const TOUCH_KEY='eldoria_touch_layout_v2', TOUCH_OLD_KEY='eldoria_touch_layout';
const TOUCH_PROPS=['position','left','top','right','bottom','transform','transform-origin'];
let touchLayoutEditing=false, touchDraft=null, touchSel='t-attack', touchRestore=null, touchMem=null;
const touchOrient=()=>innerWidth>innerHeight?'land':'port';
const clampN=(v,a,b)=>Math.max(a,Math.min(Math.max(a,b),v));
function touchSize(el){ const cs=getComputedStyle(el); return {w:parseFloat(cs.width)||el.offsetWidth||60, h:parseFloat(cs.height)||el.offsetHeight||60}; }
function touchLabelH(el){ const lb=el.querySelector('.lb'); return lb ? (parseFloat(getComputedStyle(lb).fontSize)||9)*1.4 : 0; }
// mantém o controle (com o rótulo) inteiro dentro da tela
function touchClamp(el,v){
  const {w,h}=touchSize(el), s=clampN(Number(v.s)||1,.6,1.5);
  const cx=clampN(v.x*innerWidth, w*s/2, innerWidth-w*s/2);
  const cy=clampN(v.y*innerHeight, h*s/2, innerHeight-h*s/2-touchLabelH(el)*s);
  return {cx,cy,w,h,s};
}
function loadTouchLayout(){
  let all=null;
  try{ all=JSON.parse(localStorage.getItem(TOUCH_KEY)||'null'); }catch(e){}
  if(!all && !touchMem){   // converte o formato antigo (canto superior esquerdo em px)
    try{
      const old=JSON.parse(localStorage.getItem(TOUCH_OLD_KEY)||'null');
      if(old){
        all={}; const o=all[touchOrient()]={};
        TOUCH_IDS.forEach(id=>{ const el=$(id),v=old[id]; if(!el||!v)return; const l=parseFloat(v.left),t=parseFloat(v.top); if(!isFinite(l)||!isFinite(t)||(l<=1&&t<=1))return;
          const {w,h}=touchSize(el), s=clampN(Number(v.scale)||1,.6,1.5); o[id]={x:(l+w*s/2)/innerWidth, y:(t+h*s/2)/innerHeight, s}; });
        localStorage.setItem(TOUCH_KEY,JSON.stringify(all)); localStorage.removeItem(TOUCH_OLD_KEY);
      }
    }catch(e){}
  }
  return all||touchMem||{};
}
function storeTouchLayout(all){ touchMem=all; try{localStorage.setItem(TOUCH_KEY,JSON.stringify(all));}catch(e){} }
function applyTouchControl(el,v){
  TOUCH_PROPS.forEach(p=>el.style.removeProperty(p));
  if(!v){ delete el.dataset.touchScale; return; }
  const c=touchClamp(el,v), set=(p,val)=>el.style.setProperty(p,val,'important');
  set('position','fixed'); set('left',(c.cx-c.w/2)+'px'); set('top',(c.cy-c.h/2)+'px'); set('right','auto'); set('bottom','auto');
  set('transform-origin','50% 50%'); set('transform',`scale(${c.s})`);
  el.dataset.touchScale=String(c.s);
}
function applyTouchLayout(){
  const all=touchLayoutEditing?touchDraft:loadTouchLayout(), cfg=all[touchOrient()]||{};
  TOUCH_IDS.forEach(id=>{ const el=$(id); if(el) applyTouchControl(el,cfg[id]); });
}
// posição atual de um controle no formato salvo
function touchCurrent(id){
  const v=(touchDraft[touchOrient()]||{})[id]; if(v) return {...v};
  const r=$(id).getBoundingClientRect();
  return {x:(r.left+r.width/2)/innerWidth, y:(r.top+r.height/2)/innerHeight, s:1};
}
function touchPut(id,v){
  const el=$(id), c=touchClamp(el,v);
  const o=touchDraft[touchOrient()] || (touchDraft[touchOrient()]={});
  o[id]={x:c.cx/innerWidth, y:c.cy/innerHeight, s:c.s};
  applyTouchControl(el,o[id]);
}
function touchSelect(id){
  touchSel=id;
  TOUCH_IDS.forEach(i=>$(i)?.classList.toggle('tl-selected',i===id));
  const bar=$('touch-layout-bar'); if(!bar)return;
  bar.querySelector('[data-tl="name"]').textContent=TOUCH_NAMES[id];
  bar.querySelector('[data-tl="size"]').textContent=Math.round((Number($(id).dataset.touchScale)||1)*100)+'%';
}
// o painel vai para a altura onde cobre menos controles
function placeTouchBar(){
  const bar=$('touch-layout-bar'); if(!bar)return;
  const boxes=TOUCH_IDS.map(id=>$(id).getBoundingClientRect());
  const h=bar.offsetHeight, w=bar.offsetWidth, H=innerHeight, W=innerWidth;
  let best=null;
  for(const fy of [.44,.4,.48,.36,.52,.32,.56,.28,.6,.24,.64,.2,.68,.16,.72,.12,.8]) for(const fx of [.5,.2,.8]){
    const cx=clampN(fx*W,w/2+6,W-w/2-6), cy=clampN(fy*H,h/2+6,H-h/2-6);
    const hit=boxes.reduce((n,r)=>n+Math.max(0,Math.min(r.right,cx+w/2)-Math.max(r.left,cx-w/2))*Math.max(0,Math.min(r.bottom,cy+h/2)-Math.max(r.top,cy-h/2)),0);
    if(!best||hit<best.hit) best={hit,cx,cy};
  }
  bar.style.left=best.cx+'px'; bar.style.top=best.cy+'px';
}
function touchCommand(cmd){
  if(cmd==='save'){ storeTouchLayout(touchDraft); endTouchLayout('Posições salvas neste dispositivo.'); return; }
  if(cmd==='cancel'){ endTouchLayout('Alterações descartadas.'); return; }
  if(cmd==='reset'){ delete touchDraft[touchOrient()]; applyTouchLayout(); touchSelect(touchSel); placeTouchBar(); return; }
  const v=touchCurrent(touchSel);
  if(cmd==='bigger') v.s=(v.s||1)+.1;
  if(cmd==='smaller') v.s=(v.s||1)-.1;
  if(cmd==='left') v.x-=4/innerWidth;
  if(cmd==='right') v.x+=4/innerWidth;
  if(cmd==='up') v.y-=4/innerHeight;
  if(cmd==='down') v.y+=4/innerHeight;
  v.s=Math.round(clampN(v.s||1,.6,1.5)*100)/100;
  touchPut(touchSel,v); touchSelect(touchSel);
}
function beginTouchLayout(){
  const root=$('touch'); if(!root||touchLayoutEditing)return;
  touchRestore={mode:G.touchMode, hud:$('hud').hidden, root:root.hidden};
  enableTouch(true); $('hud').hidden=false; root.hidden=false;
  G.joy.id=null; G.joy.x=G.joy.y=0; $('knob').style.transform=''; if(P) P.blocking=false;
  touchDraft=JSON.parse(JSON.stringify(loadTouchLayout()));
  touchLayoutEditing=true; root.classList.add('layout-editing'); document.body.classList.add('touch-editing');
  const bar=document.createElement('div'); bar.id='touch-layout-bar';
  const btn=(c,t,l)=>`<button type="button" data-cmd="${c}" aria-label="${l||t}">${t}</button>`;
  bar.innerHTML=`<p>Toque e arraste um controle</p><b data-tl="name"></b>
    <div class="tl-row">${btn('smaller','−','Diminuir')}<span data-tl="size"></span>${btn('bigger','+','Aumentar')}</div>
    <div class="tl-row">${btn('left','←','Mover para a esquerda')}${btn('up','↑','Mover para cima')}${btn('down','↓','Mover para baixo')}${btn('right','→','Mover para a direita')}</div>
    <div class="tl-row">${btn('reset','Padrão')}${btn('cancel','Cancelar')}${btn('save','Salvar')}</div>`;
  bar.addEventListener('click',e=>{ const b=e.target.closest('[data-cmd]'); if(b) touchCommand(b.dataset.cmd); });
  document.body.appendChild(bar);
  applyTouchLayout(); touchSelect('t-attack'); placeTouchBar();
}
function endTouchLayout(msg){
  touchLayoutEditing=false;
  $('touch').classList.remove('layout-editing'); document.body.classList.remove('touch-editing');
  $('touch-layout-bar')?.remove();
  TOUCH_IDS.forEach(id=>$(id)?.classList.remove('tl-selected'));
  applyTouchLayout();
  $('hud').hidden=touchRestore.hud; $('touch').hidden=touchRestore.root;
  if(!touchRestore.mode) enableTouch(false);
  const st=$('touch-layout-status'); if(st) st.textContent=msg;
}
function resetTouchLayout(){
  touchMem=null; try{localStorage.removeItem(TOUCH_KEY);localStorage.removeItem(TOUCH_OLD_KEY);}catch(e){}
  applyTouchLayout();
  const st=$('touch-layout-status'); if(st) st.textContent='Posições e tamanhos padrão restaurados.';
}
// Arraste: no modo de edição os toques não chegam aos botões (nada de atacar ou andar sem querer).
(()=>{
  const root=$('touch'); if(!root)return;
  let drag=null;
  ['touchstart','touchend','touchcancel','touchmove','click'].forEach(type=>root.addEventListener(type,e=>{
    if(!touchLayoutEditing)return; e.stopPropagation(); if(e.cancelable) e.preventDefault();
  },{capture:true,passive:false}));
  root.addEventListener('pointerdown',e=>{
    if(!touchLayoutEditing)return; e.preventDefault(); e.stopPropagation();
    const el=e.target.closest('.stick,.act'); if(!el||drag)return;
    const r=el.getBoundingClientRect();
    drag={id:el.id, pid:e.pointerId, dx:e.clientX-(r.left+r.width/2), dy:e.clientY-(r.top+r.height/2), x0:e.clientX, y0:e.clientY, moved:false};
    try{ root.setPointerCapture(e.pointerId); }catch(err){}
    touchSelect(el.id);
  },true);
  root.addEventListener('pointermove',e=>{
    if(!drag||e.pointerId!==drag.pid)return;
    if(!drag.moved && Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)<4)return;   // toque simples só seleciona
    drag.moved=true; $('touch-layout-bar')?.classList.add('tl-dragging');
    touchPut(drag.id,{x:(e.clientX-drag.dx)/innerWidth, y:(e.clientY-drag.dy)/innerHeight, s:touchCurrent(drag.id).s});
  });
  const up=e=>{ if(!drag||e.pointerId!==drag.pid)return; const moved=drag.moved; drag=null; $('touch-layout-bar')?.classList.remove('tl-dragging'); if(moved) placeTouchBar(); };
  root.addEventListener('pointerup',up); root.addEventListener('pointercancel',up);
})();
// enquanto edita, o teclado não move o herói nem fecha o menu de pausa; Esc cancela
addEventListener('keydown',e=>{ if(!touchLayoutEditing)return; e.stopImmediatePropagation(); if(e.key==='Escape'){ e.preventDefault(); touchCommand('cancel'); } },true);
$('edit-touch-layout')?.addEventListener('click',beginTouchLayout);
$('reset-touch-layout')?.addEventListener('click',resetTouchLayout);
addEventListener('resize',()=>{ applyTouchLayout(); if(touchLayoutEditing){ touchSelect(touchSel); placeTouchBar(); } });
// o tema da HUD (que define o tamanho dos botões) vem depois deste script: aplica após a leitura completa
if(document.readyState==='loading') addEventListener('DOMContentLoaded',applyTouchLayout); else applyTouchLayout();

/* laço de efeitos */
let wasNight=null,lastF='',bad=0,t0=performance.now();
function tick(now){
  requestAnimationFrame(tick);if(bad>5)return;
  try{
    if(!G.playing||!P)return;
    if(wasNight!==G.isNight){
      if(wasNight!==null&&G.isNight&&Math.random()<.3){G.bloodMoon=true;toast({name:'Lua de Sangue!',rarity:'Epic',icon:'skull'},'Inimigos mais violentos, recompensas maiores.');}
      if(!G.isNight)G.bloodMoon=false;wasNight=G.isNight;
    }
    const r=Math.max(0,Math.min(1,P.hp/P.maxHp)),t=(now-t0)/1000;
    blood.style.opacity=r<.45?((.45-r)/.45*(.55+.25*Math.sin(t*(3+(1-r)*5)))).toFixed(3):0;
    const f=`saturate(${(0.84-(r<.45?(.45-r)*.7:0)).toFixed(2)}) contrast(1.06)`;
    if(f!==lastF){gc.style.filter=f;lastF=f;}
    actx.clearRect(0,0,AW,AH);actx.fillStyle=G.bloodMoon&&G.isNight?'rgba(255,120,100,.5)':'rgba(190,185,170,.42)';
    for(const p of flakes){p.y+=p.s*.016;p.x+=Math.sin(t*.6+p.d)*.0004;if(p.y>1.02){p.y=-.02;p.x=Math.random();}
      actx.beginPath();actx.arc(p.x*AW,p.y*AH,p.r,0,6.283);actx.fill();}
    if(R){R.g.visible=!G.inDungeon&&R.stage===G.stageIdx;R.orb.rotation.y=t*1.5;R.orb.position.y=Math.sin(t*2)*.25;
      if(R.stage!==G.stageIdx)clearRemains();
      else if(R.g.visible&&Math.hypot(P.pos.x-R.g.position.x,P.pos.z-R.g.position.z)<2.6){
        const{lg,lx}=R;clearRemains();P.gold+=lg;if(lx>0)gainXp(lx);try{syncGoldQuests();}catch(x){}
        toast({name:'Alma Recuperada',rarity:'Legendary',icon:'aura'},`+${lg} ouro · +${lx} XP devolvidos.`);try{sound.levelS();}catch(x){}
      }}
  }catch(e){bad++;console.warn('dark-fantasy',e);}
}
requestAnimationFrame(tick);
})();
