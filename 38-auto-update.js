
/* Atualização automática: compara a data do index.html publicado (GitHub) com a da versão aberta.
   No menu inicial recarrega sozinho; durante a partida avisa, salva o jogo e só então recarrega. */
(()=>{'use strict';
const PREF='eldora_auto_update', TRIED='eldora_update_tried';
const el=id=>document.getElementById(id);
const read=(st,k)=>{ try{ return window[st].getItem(k); }catch(e){ return null; } };
const write=(st,k,v)=>{ try{ window[st].setItem(k,v); }catch(e){} };
const loadedAt=Date.parse(document.lastModified);   // data do arquivo que está aberto
let baseTag=null, pending=null, dismissed=null, lastCheck=0, busy=false, saveFailed=false;
const auto=()=>read('localStorage',PREF)!=='0';
const status=t=>{ const s=el('update-status'); if(s) s.textContent=t; };

const bar=document.createElement('div'); bar.id='update-bar'; bar.hidden=true;
bar.innerHTML='<span></span><button type="button" data-up="now">Atualizar</button><button type="button" data-up="later">Depois</button>';
document.body.appendChild(bar);
const say=t=>{ bar.querySelector('span').textContent=t; bar.hidden=false; };

// só recarrega sem perguntar quando não há nada a perder
function idle(){
  if(typeof G!=='undefined' && (G.playing || G.inSettings || (G.menuStep && G.menuStep!=='title'))) return false;
  if(typeof MP!=='undefined' && MP.mode!=='offline') return false;
  return !['slots','chap','mp-panel'].some(id=>{ const e=el(id); return e && !e.hidden && e.getClientRects().length; });
}
function reload(){
  write('sessionStorage',TRIED,pending);
  const u=new URL(location.href); u.searchParams.set('u',Date.now()); location.replace(u.href);
}
function updateNow(){
  if(typeof G!=='undefined' && G.playing && !G.over && !saveFailed){
    let ok=false; try{ ok=saveGame(true); }catch(e){}
    if(!ok){ saveFailed=true; say('Não consegui salvar. Toque de novo para atualizar mesmo assim.'); return; }
  }
  reload();
}
function offer(){
  if(!pending) return;
  // TRIED evita recarregar em círculo se o servidor ainda estiver entregando a cópia antiga
  if(auto() && idle() && read('sessionStorage',TRIED)!==pending){ reload(); return; }
  if(dismissed!==pending && bar.hidden) say('Nova versão disponível. Seu jogo será salvo antes.');
}
async function check(manual){
  if(busy) return;
  if(!location.protocol.startsWith('http')){ if(manual) status('Só funciona no app publicado na internet.'); return; }
  if(!manual && (!auto() || Date.now()-lastCheck<20000)) return;
  busy=true; lastCheck=Date.now();
  try{
    const u=new URL(location.href); u.hash=''; u.searchParams.set('check',Date.now());
    const r=await fetch(u.href,{method:'HEAD',cache:'no-store'});
    if(!r.ok) throw new Error(r.status);
    const date=r.headers.get('last-modified'), tag=r.headers.get('etag');
    let stamp=null;
    if(date){ if(Date.parse(date)>loadedAt+1000) stamp=date; }
    else if(tag){ if(baseTag===null) baseTag=tag; else if(tag!==baseTag) stamp=tag; }
    if(stamp){ pending=stamp; if(manual) dismissed=null; status('Há uma versão nova.'); offer(); }
    else status('Você já está na versão mais recente.');
  }catch(e){ if(manual) status('Sem conexão. Tente de novo mais tarde.'); }
  finally{ busy=false; }
}
bar.addEventListener('click',e=>{ const a=e.target.dataset.up; if(a==='now') updateNow(); if(a==='later'){ dismissed=pending; bar.hidden=true; } });
['pointerdown','touchstart'].forEach(t=>bar.addEventListener(t,e=>e.stopPropagation(),{passive:true}));
const box=el('cfg-auto-update');
if(box){ box.checked=auto(); box.addEventListener('change',()=>{ write('localStorage',PREF,box.checked?'1':'0'); if(box.checked){ lastCheck=0; check(); } }); }
el('check-update')?.addEventListener('click',()=>check(true));
setTimeout(check,3000);
setInterval(()=>{ if(!document.hidden) check(); },5*60*1000);
setInterval(()=>{ if(pending && auto() && !document.hidden) offer(); },4000);
document.addEventListener('visibilitychange',()=>{ if(!document.hidden) check(); });
addEventListener('online',()=>check());
})();
