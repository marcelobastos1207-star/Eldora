
/* =================== CHAT DE VOZ (MULTIPLAYER) =================== */
(function(){
'use strict';
let stream = null, muted = false, busy = false, roster = [], msg = '';
const calls = new Map();   // peerId -> {call, audio, t}
const guests = new Set();  // só no anfitrião: convidados com voz ligada

const box = document.getElementById('mp-hud-box');
if(!box) return;
const row = document.createElement('div');
row.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;pointer-events:auto;align-items:center';
const mkBtn = fn => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'btn ghost sm';
  b.style.cssText = 'pointer-events:auto;padding:6px 10px;font-size:11px';
  b.addEventListener('pointerdown', e => e.stopPropagation());
  b.addEventListener('click', e => { e.stopPropagation(); b.blur(); fn(); });
  row.appendChild(b); return b;
};
const joinBtn = mkBtn(() => stream ? stop() : start());
const muteBtn = mkBtn(() => {
  muted = !muted;
  stream.getAudioTracks().forEach(t => t.enabled = !muted);
  draw();
});
const info = document.createElement('span');
info.setAttribute('role', 'status');
row.appendChild(info); box.appendChild(row);

const ice = c => c.call.peerConnection ? c.call.peerConnection.iceConnectionState : 'new';
  let net = '';

  function draw(){
  joinBtn.textContent = stream ? 'Sair da voz' : (busy ? 'Aguarde...' : 'Entrar na voz');
  muteBtn.hidden = !stream;
  muteBtn.textContent = muted ? 'Ativar microfone' : 'Silenciar';
  muteBtn.setAttribute('aria-pressed', muted);
  const all = [...calls.values()];
    const linked = all.filter(c => c.audio && ice(c) !== 'failed' && ice(c) !== 'disconnected').length;
    const mudo = all.some(c => c.audio && c.audio.paused);
  info.textContent = msg || (!stream ? '' : mudo ? 'Toque na tela para ouvir' : linked ? 'Ouvindo ' + linked : all.length ? 'Conectando…' : net || 'Aguardando outros');
}

async function start(){
  if(busy) return;
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){
    msg = window.isSecureContext ? 'Este navegador não libera o microfone' : 'Abra o jogo por um link https para usar a voz'; return draw();
  }
  busy = true; msg = ''; draw();
  try{
    const s = await navigator.mediaDevices.getUserMedia({
      audio:{echoCancellation:true, noiseSuppression:true, autoGainControl:true}
    });
    if(MP.mode === 'offline') s.getTracks().forEach(t => t.stop());
    else { stream = s; muted = false; }
  }catch(e){
    msg = e && e.name === 'NotAllowedError' ? 'Microfone bloqueado: libere nas permissões do site e abra fora de apps ou prévias' : e && e.name === 'NotReadableError' ? 'Microfone em uso por outro app' : 'Microfone indisponível';
  }
  busy = false; tick();
}

function drop(id){
  const c = calls.get(id);
  if(!c) return;
  calls.delete(id);
  if(c.audio){ c.audio.pause(); c.audio.srcObject = null; c.audio.remove(); }
  try{ c.call.close(); }catch(e){}
}

function stop(){
  if(stream) stream.getTracks().forEach(t => t.stop());
  stream = null; msg = ''; net = '';
  [...calls.keys()].forEach(drop);
  tick();
}

function wire(id, call){
  drop(id);
  const entry = {call, audio:null, t:Date.now()};
  calls.set(id, entry);
  call.on('stream', remote => {
    if(calls.get(id) !== entry) return;
    if(!entry.audio){ entry.audio = document.createElement('audio'); entry.audio.autoplay = true; entry.audio.setAttribute('playsinline',''); document.body.appendChild(entry.audio); }
    entry.audio.srcObject = remote;
    entry.audio.play().then(draw, draw);   // se bloqueado, toca no próximo toque
    draw();
  });
  const end = () => { if(calls.get(id) === entry){ drop(id); draw(); } };
  call.on('close', end);
  call.on('error', end);
}
document.addEventListener('pointerdown', () => {
  calls.forEach(c => { if(c.audio && c.audio.paused) c.audio.play().catch(() => {}); });
}, true);

document.addEventListener('touchend', () => calls.forEach(c => { if(c.audio && c.audio.paused) c.audio.play().then(draw, () => {}); }), true);

document.addEventListener('click', () => calls.forEach(c => { if(c.audio && c.audio.paused) c.audio.play().then(draw, () => {}); }), true);

// Mensagens sem "sender" são ignoradas pelo protocolo do jogo.
function onData(conn, d){
  if(!d || !d.vc) return;
  if(MP.mode === 'host' && d.vc === 'state') d.on ? guests.add(conn.peer) : guests.delete(conn.peer);
  if(MP.mode === 'client' && d.vc === 'roster' && Array.isArray(d.ids)) roster = d.ids;
}
const send = (c, d) => { if(c.open){ try{ c.send(d); }catch(e){} } };

function tick(){
  if(MP.mode === 'offline'){
    roster = []; guests.clear(); msg = '';
    if(stream) return stop();
    return draw();
  }
  const peer = MP.peer;
  if(peer && !peer._vc){
    peer._vc = true;
          peer.on('call', call => {
        let n = 0;
        (function atender(){
          if(!stream || MP.peer !== peer) return call.close();
          if(roster.includes(call.peer) || MP.conns.has(call.peer)){
            wire(call.peer, call); call.answer(stream); draw();
          } else if(++n < 16) setTimeout(atender, 500);
          else call.close();
        })();
      });
    }
MP.conns.forEach(c => {
    if(!c._vc){ c._vc = true; c.on('data', d => onData(c, d)); }
  });
  if(MP.mode === 'host'){
    guests.forEach(id => { const c = MP.conns.get(id); if(!c || !c.open) guests.delete(id); });
    roster = [...guests];
    if(stream && peer && peer.id) roster.push(peer.id);
    MP.conns.forEach(c => send(c, {vc:'roster', ids:roster}));
  } else {
    MP.conns.forEach(c => send(c, {vc:'state', on:!!stream}));
  }
  if(stream && peer && peer.id && !peer.destroyed){
    calls.forEach((c, id) => {
      const st = ice(c);
        if(st === 'disconnected') c.down = c.down || Date.now(); else c.down = 0;
        const morta = st === 'failed' || st === 'closed' || (c.down && Date.now() - c.down > 5000);
        const lenta = st !== 'connected' && st !== 'completed' && Date.now() - c.t > 15000;
        if(lenta || st === 'failed') net = 'A rede bloqueou o áudio; tente o mesmo Wi-Fi';
        if(st === 'connected' || st === 'completed') net = '';
        if(!roster.includes(id) || morta || lenta) drop(id);
    });
    // só um lado de cada par liga (o de ID menor), evitando chamadas duplicadas
    roster.forEach(id => {
      if(id !== peer.id && peer.id < id && !calls.has(id) && !peer.disconnected){
        const call = peer.call(id, stream);
        if(call) wire(id, call);
      }
    });
  }
  draw();
}
setInterval(tick, 1500);
draw();
})();
