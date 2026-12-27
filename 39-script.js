
/* =================== BACKUP DE SAVE =================== */
(()=>{
const KEEP=3, GAP=10*60*1000;
const bakKey=n=>slotKey(n)+'_bak';
const valid=d=>!!(d && d.v===10 && d.player && typeof d.player==='object');
const history=n=>{ try{ const a=JSON.parse(localStorage.getItem(bakKey(n))||'[]'); return Array.isArray(a)?a.filter(valid):[]; }catch(e){ return []; } };
// guarda o save atual do espaço antes que ele seja substituído ou apagado
function snapshot(n,force){
  const d=loadSaveData(n); if(!d) return true;
  const h=history(n);
  if(h[0] && (h[0].savedAt===d.savedAt || (!force && d.savedAt-h[0].savedAt<GAP))) return true;
  h.unshift(d);
  try{ localStorage.setItem(bakKey(n),JSON.stringify(h.slice(0,KEEP))); return true; }catch(e){ return false; }
}
const _save=window.saveGame;
window.saveGame=function(silent){
  if(P && G.slot){
    const d=loadSaveData(G.slot);
    // outro herói ou nível menor no mesmo espaço: guarda a cópia na hora
    if(d) snapshot(G.slot, d.player.cls!==P.cls || (d.player.name||'')!==(P.name||'') || d.player.lvl>P.lvl);
  }
  return _save.apply(this,arguments);
};
$('slots-list').addEventListener('click',e=>{
  const del=e.target.closest('[data-del]');
  if(del && slotArmed==='del'+del.dataset.del) snapshot(Number(del.dataset.del),true);
},true);

const status=t=>{ $('bk-status').textContent=t; };
const blocked=()=>{ if(!G.playing) return false; status('Volte ao Menu Principal antes de importar ou restaurar.'); return true; };
function refresh(){ initSlot(); updateSaveBanner(); }
const label=(n,d)=>{ const h=slotInfo(d); return `<span><b>Espaço ${n}: ${h.who} · Nv.${h.lvl}</b><small>${h.where}</small><small>${h.when}</small></span>`; };

$('bk-export').addEventListener('click',()=>{
  if(G.playing) saveGame(true);
  const slots={};
  for(const n of slotList()){ const d=loadSaveData(n); if(d) slots[n]=d; }
  const total=Object.keys(slots).length;
  if(!total){ status('Ainda não há nenhum save para exportar.'); return; }
  const url=URL.createObjectURL(new Blob([JSON.stringify({app:'eldora',type:'backup',version:1,date:Date.now(),slots})],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url; a.download=`eldora-backup-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),4000);
  status(`Backup com ${total} personagem(ns) gerado. Confira seus downloads.`);
});
$('bk-import').addEventListener('click',()=>{ if(!blocked()) $('bk-file').click(); });
$('bk-file').addEventListener('change',async e=>{
  const file=e.target.files[0]; e.target.value='';
  if(!file || blocked()) return;
  try{
    const data=JSON.parse(await file.text());
    if(data.app!=='eldora' || !data.slots) throw 0;
    const list=slotList().filter(n=>valid(data.slots[n]));
    if(!list.length) throw 0;
    if(!confirm(`Importar ${list.length} personagem(ns)? Os espaços ${list.join(', ')} serão substituídos.`)) return;
    for(const n of list){
      if(!snapshot(n,true)) throw new Error('quota');
      localStorage.setItem(slotKey(n),JSON.stringify(data.slots[n]));
    }
    refresh(); status(`Importado nos espaços ${list.join(', ')}.`);
  }catch(err){ status(err && err.message==='quota' ? 'Sem espaço no navegador para concluir a importação.' : 'Esse arquivo não é um backup válido do Eldora.'); }
});
function renderList(){
  const rows=slotList().flatMap(n=>history(n).map((d,i)=>`<button type="button" class="chap-item" data-slot="${n}" data-i="${i}">${label(n,d)}<em>Restaurar</em></button>`));
  $('bk-list').innerHTML=rows.join('') || '<small>Nenhuma cópia ainda. Elas são criadas conforme você joga.</small>';
}
$('bk-history').addEventListener('click',()=>{ const l=$('bk-list'); l.hidden=!l.hidden; if(!l.hidden) renderList(); });
$('bk-list').addEventListener('click',e=>{
  const b=e.target.closest('[data-slot]'); if(!b || blocked()) return;
  const n=Number(b.dataset.slot), d=history(n)[Number(b.dataset.i)];
  if(!d || !confirm(`Restaurar esta cópia no espaço ${n}?`)) return;
  if(!snapshot(n,true)){ status('Sem espaço no navegador para restaurar.'); return; }
  try{ localStorage.setItem(slotKey(n),JSON.stringify(d)); refresh(); renderList(); status(`Cópia restaurada no espaço ${n}.`); }
  catch(err){ status('Não foi possível restaurar.'); }
});
})();

/* =================== CONTROLE (GAMEPAD) =================== */
(()=>{
if(!navigator.getGamepads) return;
const DEAD=.2;
let prev=[], moving=false, blocking=false, sprint=false, navAt=0, last=0;
// comando: [nome, botão padrão]
const ACTIONS={attack:['Atacar',2],attack2:['Atacar (2º botão)',7],heavy:['Ataque forte',3],dodge:['Esquivar',1],jump:['Pular',0],block:['Defender',4],interact:['Interagir',5],skills:['Habilidades (segurar)',6],potion:['Elixir',12],mount:['Montaria',13],sprint:['Correr',10],crouch:['Agachar',11],inventory:['Inventário',8],pause:['Pausa',9]};
const NAMES=['A','B','X','Y','LB','RB','LT','RT','Select','Start','L3','R3','Direcional cima','Direcional baixo','Direcional esquerda','Direcional direita'];
const MAP_KEY='eldora_gamepad_map';
const defaults=()=>Object.fromEntries(Object.entries(ACTIONS).map(([k,v])=>[k,v[1]]));
let map=defaults(), capture=null;
try{ const m=JSON.parse(localStorage.getItem(MAP_KEY)||'{}'); for(const k in map) if(Number.isInteger(m[k]) && m[k]>=0 && m[k]<NAMES.length) map[k]=m[k]; }catch(e){}
if(new Set(Object.values(map)).size!==Object.keys(map).length) map=defaults();
function renderMap(){
  $('gp-map').innerHTML=Object.entries(ACTIONS).map(([k,v])=>`<button type="button" class="chap-item" data-act="${k}" style="min-height:44px"><span><b>${v[0]}</b></span><em>${capture?.act===k?'Aperte um botão…':NAMES[map[k]]}</em></button>`).join('');
}
function saveMap(){ try{ localStorage.setItem(MAP_KEY,JSON.stringify(map)); }catch(e){} }
function endCapture(msg){ const act=capture.act; capture=null; renderMap(); $('gp-status').textContent=msg; const el=$('gp-map').querySelector(`[data-act="${act}"]`); if(document.querySelector('.gp-focus') || padUsed) focus(el); }
let padUsed=false;
$('gp-map').addEventListener('click',e=>{
  const b=e.target.closest('[data-act]'); if(!b || capture) return;
  if(![...navigator.getGamepads()].some(p=>p && p.connected)){ $('gp-status').textContent='Conecte o controle e aperte qualquer botão.'; return; }
  padUsed=!!document.querySelector('.gp-focus');
  capture={act:b.dataset.act, ready:false, until:performance.now()+6000};
  renderMap(); $('gp-status').textContent='Aperte o novo botão (cancela em 6 segundos).';
});
$('gp-reset').addEventListener('click',()=>{ capture=null; map=defaults(); saveMap(); renderMap(); $('gp-status').textContent='Botões restaurados.'; });
renderMap();

const style=document.createElement('style');
style.textContent='.gp-focus{outline:3px solid #f0d58c!important;outline-offset:2px}';
document.head.appendChild(style);

const shown=el=>{ if(!el || !el.getClientRects().length) return false; const c=getComputedStyle(el); return c.visibility!=='hidden' && c.pointerEvents!=='none' && c.opacity!=='0'; };
// telas em ordem de prioridade: a primeira visível recebe o controle
const LAYERS=['coop-modal','slots','chap','skill-tree-screen','chestui','shop','inv','overlay','splash','dialog-choices'];
const layer=()=>LAYERS.map(id=>$(id)).find(el=>shown(el) && (el.id!=='dialog-choices' || el.children.length));
const items=root=>[...root.querySelectorAll('button,input:not([type=hidden]):not([type=file]),select,[tabindex="0"]')].filter(el=>!el.disabled && shown(el));

function focus(el){
  document.querySelector('.gp-focus')?.classList.remove('gp-focus');
  if(!el) return;
  el.classList.add('gp-focus'); el.focus({preventScroll:true}); el.scrollIntoView({block:'nearest',inline:'nearest'});
}
function move(root,cur,dx,dy){
  if(!cur){ focus(items(root)[0]); return; }
  if(dx && cur.type==='range'){ dx>0?cur.stepUp():cur.stepDown(); cur.dispatchEvent(new Event('input',{bubbles:true})); cur.dispatchEvent(new Event('change',{bubbles:true})); return; }
  if(dx && cur.tagName==='SELECT'){ cur.selectedIndex=Math.max(0,Math.min(cur.options.length-1,cur.selectedIndex+dx)); cur.dispatchEvent(new Event('change',{bubbles:true})); return; }
  const a=cur.getBoundingClientRect(); let best=null, score=Infinity;
  for(const el of items(root)){
    if(el===cur) continue;
    const b=el.getBoundingClientRect();
    const x=b.x+b.width/2-a.x-a.width/2, y=b.y+b.height/2-a.y-a.height/2;
    const ahead=x*dx+y*dy; if(ahead<=1) continue;
    const s=ahead+2.5*Math.abs(x*dy-y*dx);
    if(s<score){ score=s; best=el; }
  }
  if(best) focus(best);
}
function back(root){
  const id=root.id;
  if(id==='shop' || id==='chestui') closeShop();
  else if(id==='inv') toggleInv(false);
  else if(id==='dialog-choices') hideDialog();
  else if(id==='overlay' && G.playing && G.paused && !G.inSettings) setPaused(false);
  else {
    const b=['#slots-close','#chap-close','#sts-close','#back-step-btn','[data-close]','[data-cl]','.x'].map(q=>root.querySelector(q)).find(shown);
    b?.click();
  }
}
function release(){
  if(moving){ G.joy.x=G.joy.y=0; moving=false; }
  if(blocking){ if(P) P.blocking=false; blocking=false; }
  if(sprint){ G.keys['shift']=false; sprint=false; }
}

function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(.05,(now-last)/1000); last=now;
  const pad=[...navigator.getGamepads()].find(p=>p && p.connected && p.mapping==='standard') || [...navigator.getGamepads()].find(p=>p && p.connected);
  if(!pad || document.hidden){ release(); prev=[]; return; }
  const down=pad.buttons.map(b=>b.pressed || b.value>.5);
  const hit=i=>down[i] && !prev[i];
  const [lx=0,ly=0,,ry=0]=pad.axes;
  if(down.some((v,i)=>v && !prev[i])) sound.init();
  if(capture){
    release();
    if(!shown($('gp-map')) || now>capture.until) endCapture('Alteração cancelada.');
    else if(!capture.ready) capture.ready=!down.some(Boolean); // espera soltar o botão que abriu a captura
    else {
      const i=down.findIndex((v,i)=>v && i<NAMES.length);
      if(i>=0){
        const act=capture.act, old=map[act], other=Object.keys(map).find(k=>k!==act && map[k]===i);
        if(other) map[other]=old;
        map[act]=i; saveMap();
        endCapture(other?`${ACTIONS[other][0]} passou para ${NAMES[old]}.`:'Botão alterado.');
      }
    }
    prev=down; return;
  }
  const root=layer();

  if(root){
    release();
    let cur=document.querySelector('.gp-focus');
    if(cur && (!root.contains(cur) || !shown(cur))) cur=null;
    const dx=(down[15]||lx>.6?1:0)-(down[14]||lx<-.6?1:0), dy=(down[13]||ly>.6?1:0)-(down[12]||ly<-.6?1:0);
    if((dx||dy) && now>navAt){ move(root,cur,dx,dx?0:dy); navAt=now+200; }
    else if(!dx && !dy) navAt=0;
    if(hit(0)){ if(cur) cur.click(); else focus(items(root)[0]); }
    if(hit(1)) back(root);
    if(root.id==='inv'){
      if(hit(map.inventory) && map.inventory>1) toggleInv(false);
      if(hit(4)||hit(5)){ const t=[...root.querySelectorAll('.tab')], i=t.findIndex(x=>x.classList.contains('on')); t[(i+1)%t.length]?.click(); }
    }
    if(hit(map.pause) && map.pause>1 && root.id==='overlay' && G.playing && !G.over) setPaused(false);
    if(Math.abs(ry)>DEAD){
      let el=cur||items(root)[0];
      while(el && el!==document.body && !(el.scrollHeight>el.clientHeight+2 && /auto|scroll/.test(getComputedStyle(el).overflowY))) el=el.parentElement;
      if(el) el.scrollTop+=ry*700*dt;
    }
  } else if(G.playing && !G.paused && !G.over && P){
    const f=document.querySelector('.gp-focus');
    if(f){ f.classList.remove('gp-focus'); f.blur(); }
    const mag=Math.hypot(lx,ly);
    if(mag>DEAD && G.joy.id===null){ const k=Math.min(1,(mag-DEAD)/(1-DEAD))/mag; G.joy.x=lx*k; G.joy.y=ly*k; moving=true; }
    else if(moving){ G.joy.x=G.joy.y=0; moving=false; }
    const held=k=>down[map[k]], tap=k=>hit(map[k]);
    if(tap('sprint')) sprint=true;
    if(sprint){ G.keys['shift']=mag>DEAD; if(mag<=DEAD) sprint=false; }
    if(held('block')){ P.blocking=true; blocking=true; } else if(blocking){ P.blocking=false; blocking=false; }
    const combo=held('skills'), SKILL=[2,3,1,0,5,7];
    if(combo) SKILL.forEach((btn,i)=>{ if(hit(btn)) useHeroAbility(i); });
    // com Habilidades seguro, os botões de habilidade não executam o comando normal
    const free=k=>!(combo && SKILL.includes(map[k]));
    const atk=['attack','attack2'].filter(k=>free(k) && held(k));
    if(atk.length && P.atkCd<=0 && (atk.some(tap) || P.st>=16)) tryAttack();
    const run=(k,fn)=>{ if(free(k) && tap(k)) fn(); };
    run('heavy',()=>tryAttack(true));
    run('dodge',tryDodge);
    run('jump',tryJump);
    run('interact',interact);
    run('potion',usePotion);
    run('mount',toggleMount);
    run('crouch',()=>{ if(!P.mounted) P.crouching=!P.crouching; });
    run('inventory',toggleInv);
    run('pause',()=>setPaused(true));
    if(Math.abs(ry)>DEAD){
      ISO.dist=THREE.MathUtils.clamp(ISO.dist+ry*12*dt,ISO.min,ISO.max);
      try{ localStorage.setItem('eldoria_iso_zoom',String(ISO.dist)); }catch(e){}
    }
  } else release();
  prev=down;
}
requestAnimationFrame(frame);
addEventListener('gamepadconnected',()=>toast({name:'Controle conectado', rarity:'Rare', icon:'aura'}, 'Veja os botões em Opções.'));
})();
