
/* =================== CO-OP EXTRA: TROCA DE ITENS, BAÚS COMPARTILHADOS E PERFIL ONLINE =================== */
(()=>{'use strict';
const modal = document.createElement('div'); modal.id = 'coop-modal'; modal.hidden = true; document.body.appendChild(modal);
const esc = t => String(t).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function openModal(html, bind){
  modal.innerHTML = `<div class="cm-box">${html}</div>`; modal.hidden = false;
  modal.querySelectorAll('[data-close]').forEach(b => b.onclick = closeModal);
  if(bind) bind(modal);
}
function closeModal(){ modal.hidden = true; modal.innerHTML = ''; }
modal.addEventListener('pointerdown', e => { if(e.target === modal) closeModal(); });
const note = (name, sub, r='Rare') => toast({name, rarity:r, icon:'aura'}, sub);

/* ---------- troca de itens e ouro ---------- */
function choosePeer(title, onPick){
  const peers = Array.from(MP.peers.entries());
  if(!peers.length){ note('Sem aliados', 'Ninguém mais está na sala.', 'Common'); return; }
  if(peers.length === 1){ onPick(peers[0][0], peers[0][1]); return; }
  openModal(`<h3>${esc(title)}</h3><p>Escolha o aliado:</p>${peers.map(([id,p]) => `<div class="cm-row"><button type="button" data-peer="${esc(id)}">${esc(p.name)} · Nv.${p.lvl||1}</button></div>`).join('')}<div class="cm-row"><button type="button" class="ghost" data-close>Cancelar</button></div>`,
	m => m.querySelectorAll('[data-peer]').forEach(b => b.onclick = () => { closeModal(); const id = b.dataset.peer; onPick(id, MP.peers.get(id)); }));
}
window.tradeGiveItem = function(it){
  if(!it || !P) return;
  choosePeer(`Enviar ${it.name}`, (id, peer) => {
	const inBag = P.bag.find(x => x.uid === it.uid); if(!inBag) return;
	let count = 1;
	if(inBag.slot === 'consumable' && (inBag.count||1) > 1){ inBag.count--; }
	else { P.bag = P.bag.filter(x => x.uid !== it.uid); count = inBag.count || 1; }
	mpBroadcast({type:'trade_item', to:id, item:{id:inBag.id, count}, fromName:MP.myName});
	note('Item enviado', `${inBag.name} → ${peer ? peer.name : 'aliado'}`);
	try{ invSel = null; }catch(e){}
	if(G.invOpen) renderInv(); refreshHUD(true); saveGame(true);
  });
};
window.tradeGiveGold = function(){
  if(!P) return;
  choosePeer('Enviar ouro', (id, peer) => {
	const amounts = [10, 50, 100, 500].filter(v => v <= P.gold);
	if(!amounts.length){ note('Ouro insuficiente', 'Você não tem ouro para enviar.', 'Common'); return; }
	openModal(`<h3>Enviar ouro para ${esc(peer ? peer.name : 'aliado')}</h3><p>Você tem ${P.gold} de ouro.</p><div class="cm-row">${amounts.map(v => `<button type="button" data-g="${v}">${v}</button>`).join('')}</div><div class="cm-row"><button type="button" class="ghost" data-close>Cancelar</button></div>`,
	  m => m.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
		const v = Number(b.dataset.g); if(P.gold < v) return;
		P.gold -= v; closeModal();
		mpBroadcast({type:'trade_gold', to:id, amount:v, fromName:MP.myName});
		note('Ouro enviado', `${v} de ouro → ${peer ? peer.name : 'aliado'}`);
		if(G.invOpen) renderInv(); refreshHUD(true); saveGame(true);
	  }));
  });
};

/* ---------- baús compartilhados ---------- */
function applyChest(uid, items, opened){
  if(!uid || uid === 'stash' || !Array.isArray(items)) return;
  G.chestData[uid] = items.map(x => ({id:x.id, count:x.count||1}));
  const c = G.chests.find(x => x.uid === uid);
  if(!c) return;
  G._applyingChest = true;
  try{
	c.contents = items.filter(x => ITEMS[x.id]).map(x => Object.assign(makeItem(x.id), {count:x.count||1}));
	if(opened && !c.opened && !c.isStash){
	  c.opened = true; G.openedChests[uid] = true;
	  if(c.gl) c.gl.visible = false; if(c.treasure) c.treasure.visible = true;
	}
	if(typeof _chestCur !== 'undefined' && _chestCur === c && !$('chestui').hidden) renderChestUI();
  } finally { G._applyingChest = false; }
}
// anfitrião manda o estado de todos os baús para quem acabou de entrar
window.mpSendChestState = function(to){
  if(MP.mode !== 'host') return;
  const list = G.chests.filter(c => c.uid !== 'stash').map(c => ({uid:c.uid, items:G.chestData[c.uid] || c.contents.map(i=>({id:i.id,count:i.count||1})), opened:!!c.opened}));
  mpBroadcast({type:'chest_full', to, stageIdx:G.stageIdx, chests:list});
};

/* ---------- mensagens novas ---------- */
window.mpExtraMessage = function(msg){
  if(msg.type === 'trade_item'){
	if(msg.to === MP.myId && P && msg.item && ITEMS[msg.item.id]){
	  const it = Object.assign(makeItem(msg.item.id), {count: Math.max(1, Number(msg.item.count)||1)});
	  receiveOrDrop(it);
	  note('Presente recebido!', `${msg.fromName || 'Aliado'} enviou ${it.name}`, 'Epic');
	  saveGame(true);
	}
	return true;
  }
  if(msg.type === 'trade_gold'){
	if(msg.to === MP.myId && P){
	  const v = Math.max(0, Math.min(100000, Number(msg.amount)||0));
	  P.gold += v; try{ sound.coinS(); }catch(e){}
	  note(`+${v} Ouro`, `Enviado por ${msg.fromName || 'aliado'}`, 'Epic');
	  syncGoldQuests(); refreshHUD(true); saveGame(true);
	}
	return true;
  }
  if(msg.type === 'chest_sync'){ applyChest(msg.uid, msg.items, msg.opened); return true; }
  if(msg.type === 'chest_full'){
	if(msg.to === MP.myId && Array.isArray(msg.chests)){
	  const run = () => msg.chests.forEach(c => applyChest(c.uid, c.items, c.opened));
	  // se o capítulo ainda vai ser trocado pela sincronização do mundo, aplica logo depois
	  if(msg.stageIdx !== G.stageIdx) setTimeout(run, 1500); else run();
	}
	return true;
  }
  return false;
};

/* ---------- perfil online (nuvem + código de backup) ---------- */
const CLOUD = 'https://jsonblob.com/api/jsonBlob';
const cloudKey = n => `eldoria_cloud_id_slot${n}`;
const getCloudId = n => { try{ return localStorage.getItem(cloudKey(n)) || ''; }catch(e){ return ''; } };
const setCloudId = (n, id) => { try{ localStorage.setItem(cloudKey(n), id); }catch(e){} };
const toCode = d => btoa(unescape(encodeURIComponent(JSON.stringify(d))));
const fromCode = c => JSON.parse(decodeURIComponent(escape(atob(String(c).replace(/\s+/g,'')))));
function heroSlot(){ return (G.playing && G.slot) ? G.slot : curSlot; }
async function cloudSave(slot, silent){
  const d = loadSaveData(slot);
  if(!d) throw new Error('Nenhum herói neste espaço');
  const body = JSON.stringify({game:'eldoria', v:d.v, savedAt:d.savedAt, data:d});
  let id = getCloudId(slot);
  if(id){
	const r = await fetch(`${CLOUD}/${id}`, {method:'PUT', headers:{'Content-Type':'application/json','Accept':'application/json'}, body});
	if(r.ok) return id;
	if(r.status !== 404) throw new Error('HTTP ' + r.status);
  }
  const r = await fetch(CLOUD, {method:'POST', headers:{'Content-Type':'application/json','Accept':'application/json'}, body});
  if(!r.ok) throw new Error('HTTP ' + r.status);
  const loc = r.headers.get('X-jsonblob') || r.headers.get('Location') || '';
  id = loc.split('/').filter(Boolean).pop() || '';
  if(!id) throw new Error('O servidor não devolveu o código do perfil');
  setCloudId(slot, id);
  return id;
}
async function cloudLoad(id){
  const r = await fetch(`${CLOUD}/${encodeURIComponent(id.trim())}`, {headers:{'Accept':'application/json'}});
  if(!r.ok) throw new Error(r.status === 404 ? 'Perfil não encontrado' : 'HTTP ' + r.status);
  const j = await r.json();
  if(!j || !j.data || !j.data.player) throw new Error('Esse código não é de um herói de Eldoria');
  return j.data;
}
function writeSlot(d, prefer){
  // grava no espaço escolhido se estiver vazio; senão no primeiro vazio; senão pergunta
  let slot = (prefer && !loadSaveData(prefer)) ? prefer : slotList().find(n => !loadSaveData(n));
  if(!slot){
	const t = prefer || curSlot;
	if(G.playing && G.slot === t){ alert('Esse espaço é o herói em jogo agora. Escolha outro espaço na lista.'); return 0; }
	if(!confirm(`Todos os espaços estão ocupados. Substituir o herói do espaço ${t}?`)) return 0;
	slot = t;
  }
  d.savedAt = Date.now();
  localStorage.setItem(slotKey(slot), JSON.stringify(d));
  return slot;
}
let profSel = null;
// Perfil Online: lista os personagens (como a tela de carregar) e as ações de nuvem/backup do escolhido
window.openProfileOnline = function(){
  if(profSel === null || !slotList().includes(profSel)) profSel = (G.playing && G.slot) ? G.slot : curSlot;
  const rows = slotList().map(n => {
	const d = loadSaveData(n), cid = getCloudId(n), cur = n === profSel;
	if(!d) return `<div class="slot-row" style="grid-template-columns:1fr"><button type="button" class="chap-item${cur?' cur':''}" data-ps="${n}"><span><b>Espaço ${n}</b><small>Vazio — pode receber um herói da nuvem ou de um backup</small></span></button></div>`;
	const h = slotInfo(d), playing = G.playing && G.slot === n;
	return `<div class="slot-row" style="grid-template-columns:1fr"><button type="button" class="chap-item${cur?' cur':''}" data-ps="${n}">
	  <span><b>${n}. ${esc(h.who)} · Nv.${h.lvl}</b><small>${esc(h.where)}</small><small>${esc(h.when)}${playing?' · em jogo':''}</small></span>
	  <em>${cid ? '☁ Na nuvem' : 'Só neste aparelho'}</em></button></div>`;
  }).join('');
  const sd = loadSaveData(profSel), scid = getCloudId(profSel);
  const selName = sd ? `${slotInfo(sd).who} · Nv.${slotInfo(sd).lvl}` : `Espaço ${profSel} (vazio)`;
  openModal(`<h3>Perfil Online</h3>
	<p>Toque em um personagem para escolher. Salve na nuvem para continuar em outro celular com o código.</p>
	<div style="display:grid;gap:8px;max-height:42vh;overflow:auto;margin-bottom:10px">${rows}</div>
	<div class="cm-note">Selecionado: <b style="color:#e7cf9d">${esc(selName)}</b></div>
	${scid ? `<div class="cm-code">${esc(scid)}</div>` : ''}
	${sd ? `<div class="cm-row"><button type="button" id="cp-up">${scid ? 'Atualizar na nuvem' : 'Salvar na nuvem'}</button><button type="button" class="ghost" id="cp-exp">Copiar backup</button></div>
	${!G.playing ? `<div class="cm-row"><button type="button" id="cp-play">Jogar com este herói</button></div>` : ''}` : ''}
	<div class="cm-row"><button type="button" class="ghost" id="cp-down">Carregar da nuvem</button><button type="button" class="ghost" id="cp-imp">Colar backup</button></div>
	<div id="cp-area"></div>
	<p class="cm-note">Heróis com código na nuvem são atualizados sozinhos a cada 2 minutos enquanto você joga. Quem tiver o código consegue carregar o herói, então guarde-o só para você. O backup funciona sem internet: é o herói inteiro em texto.</p>
	<div class="cm-row"><button type="button" class="ghost" data-close>Fechar</button></div>`, m => {
	  const area = m.querySelector('#cp-area');
	  m.querySelectorAll('[data-ps]').forEach(b => b.onclick = () => { profSel = Number(b.dataset.ps); openProfileOnline(); });
	  const after = (n, name) => { setSlot(n); profSel = n; note('Herói pronto', `${name || 'Herói'} está no espaço ${n}.`, 'Legendary'); openProfileOnline(); if(typeof splashSync==='function' && !G.playing) splashSync(true); };
	  const up = m.querySelector('#cp-up');
	  if(up) up.onclick = async () => {
		area.innerHTML = '<p>Enviando…</p>';
		try{ if(G.playing && G.slot === profSel) saveGame(true); const id = await cloudSave(profSel); note('Perfil salvo na nuvem', `Código ${id}`, 'Legendary'); openProfileOnline(); }
		catch(e){ area.innerHTML = `<p>Não foi possível salvar na nuvem (${esc(e.message)}). Use "Copiar backup".</p>`; }
	  };
	  const play = m.querySelector('#cp-play');
	  if(play) play.onclick = () => { const d = loadSaveData(profSel); if(!d) return; setSlot(profSel); closeModal(); if($('slots')) $('slots').hidden = true; $('splash').hidden = true; startGame(d); };
	  const exp = m.querySelector('#cp-exp');
	  if(exp) exp.onclick = async () => {
		if(G.playing && G.slot === profSel) saveGame(true);
		const dd = loadSaveData(profSel); if(!dd) return;
		const code = toCode(dd);
		area.innerHTML = `<textarea readonly>${esc(code)}</textarea><div class="cm-note">Guarde esse texto (no WhatsApp, num arquivo…). Ele restaura o herói em qualquer aparelho.</div>`;
		try{ await navigator.clipboard.writeText(code); note('Backup copiado', 'Herói copiado para a área de transferência.'); }catch(e){ area.querySelector('textarea').select(); }
	  };
	  m.querySelector('#cp-down').onclick = () => {
		area.innerHTML = `<input id="cp-id" placeholder="Código do perfil na nuvem"><div class="cm-row"><button type="button" id="cp-go">Carregar herói</button></div>`;
		area.querySelector('#cp-go').onclick = async () => {
		  const id = area.querySelector('#cp-id').value.trim(); if(!id) return;
		  area.querySelector('#cp-go').textContent = 'Carregando…';
		  try{ const data = await cloudLoad(id); const n = writeSlot(data, profSel); if(n){ setCloudId(n, id); after(n, data.player.name); } else area.querySelector('#cp-go').textContent = 'Carregar herói'; }
		  catch(e){ area.querySelector('#cp-go').textContent = 'Carregar herói'; note('Falha ao carregar', e.message, 'Common'); }
		};
	  };
	  m.querySelector('#cp-imp').onclick = () => {
		area.innerHTML = `<textarea id="cp-code" placeholder="Cole aqui o backup do herói"></textarea><div class="cm-row"><button type="button" id="cp-load">Restaurar herói</button></div>`;
		area.querySelector('#cp-load').onclick = () => {
		  try{ const data = fromCode(area.querySelector('#cp-code').value); if(!data || !data.player) throw new Error('código inválido'); const n = writeSlot(data, profSel); if(n) after(n, data.player.name); }
		  catch(e){ note('Backup inválido', 'Confira se copiou o texto inteiro.', 'Common'); }
		};
	  };
	});
};
// atualiza a nuvem sozinho enquanto joga (se o herói já tem código)
setInterval(() => { if(G.playing && G.slot && getCloudId(G.slot) && !document.hidden){ try{ saveGame(true); }catch(e){} cloudSave(G.slot, true).catch(()=>{}); } }, 120000);

// botões: tela inicial, painel online e menu de pausa
function addBtn(parent, id, cls, label, before){
  if(!parent || document.getElementById(id)) return;
  const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = cls; b.textContent = label;
  b.addEventListener('click', e => { e.stopPropagation(); openProfileOnline(); });
  if(before) parent.insertBefore(b, before); else parent.appendChild(b);
}
const spOpt = document.getElementById('sp-opt');
if(spOpt) addBtn(spOpt.parentNode, 'sp-profile', 'sp-btn', 'Perfil Online', spOpt);
const mpHead = document.querySelector('#mp-panel .mp-public-head');
const pub = document.getElementById('mp-public-box');
if(pub){ const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;margin-top:8px'; pub.parentNode.insertBefore(row, pub.nextSibling); addBtn(row, 'mp-profile-btn', 'btn ghost sm', 'Perfil Online (salvar / carregar)'); }
const saveBtn = document.getElementById('save-btn');
if(saveBtn) addBtn(saveBtn.parentNode, 'pause-profile', saveBtn.className, 'Perfil Online', saveBtn.nextSibling);
void mpHead;
})();
