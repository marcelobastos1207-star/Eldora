
/* ===== Rede por servidor de retransmissão (v6.2) =====
   Os dois celulares se conectam para fora, a um servidor público MQTT (WebSocket seguro),
   e ele repassa as mensagens. Não depende de estar na mesma rede, nem de P2P, nem de configurar nada.
   O anfitrião continua sendo quem simula o mundo; só o transporte mudou. */
(function(){
  const BROKERS = [
	'wss://broker.emqx.io:8084/mqtt',
	'wss://broker.hivemq.com:8884/mqtt',
	'wss://test.mosquitto.org:8081/mqtt'
  ];
  const NS = 'eldoria6';
  const enc = new TextEncoder(), dec = new TextDecoder();
  const rnd = (n=8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
  const topics = code => ({ h: `${NS}/r/${code}/h`, c: id => `${NS}/r/${code}/c/${id}`, lobby: `${NS}/lobby/${code}` });

  // ---- cliente MQTT 3.1.1 mínimo sobre WebSocket (QoS 0, retained, last will) ----
  const u16 = n => new Uint8Array([(n >> 8) & 255, n & 255]);
  const str = s => { const b = enc.encode(s); const o = new Uint8Array(2 + b.length); o.set(u16(b.length)); o.set(b, 2); return o; };
  const remLen = n => { const out = []; do{ let d = n % 128; n = Math.floor(n / 128); if(n > 0) d |= 128; out.push(d); }while(n > 0); return out; };
  const packet = (first, parts) => {
	const len = parts.reduce((a, p) => a + p.length, 0), rl = remLen(len);
	const o = new Uint8Array(1 + rl.length + len); o[0] = first; o.set(rl, 1);
	let off = 1 + rl.length; for(const p of parts){ o.set(p, off); off += p.length; }
	return o;
  };
  class Mqtt {
	constructor(url, opts){ this.url = url; this.id = opts.id; this.will = opts.will || null; this.onmsg = null; this.onclose = null; this.ws = null; this.pid = 1; this.buf = new Uint8Array(0); this.ok = false; this.subs = []; }
	connect(timeout = 8000){
	  return new Promise((resolve, reject) => {
		let done = false;
		const fin = err => { if(done) return; done = true; clearTimeout(t); err ? reject(err) : resolve(this); };
		const t = setTimeout(() => { fin(new Error('timeout')); try{ this.ws && this.ws.close(); }catch(e){} }, timeout);
		let ws;
		try{ ws = this.ws = new WebSocket(this.url, 'mqtt'); }catch(e){ return fin(e); }
		ws.binaryType = 'arraybuffer';
		ws.onopen = () => {
		  const w = this.will;
		  const flags = 0x02 | (w ? 0x04 | (w.retain ? 0x20 : 0) : 0);
		  const parts = [new Uint8Array([0, 4, 77, 81, 84, 84, 4, flags, 0, 30]), str(this.id)];
		  if(w){ const p = enc.encode(w.payload || ''); parts.push(str(w.topic), u16(p.length), p); }
		  ws.send(packet(0x10, parts));
		};
		ws.onmessage = ev => this._feed(new Uint8Array(ev.data));
		ws.onerror = () => fin(new Error('ws error'));
		ws.onclose = () => {
		  const was = this.ok; this.ok = false; clearInterval(this.ping);
		  if(!done) fin(new Error('closed'));
		  else if(was && this.onclose) this.onclose();
		};
		this._connack = rc => {
		  if(rc === 0){ this.ok = true; this.ping = setInterval(() => this._send(new Uint8Array([0xC0, 0])), 15000); fin(); }
		  else { fin(new Error('connack ' + rc)); try{ ws.close(); }catch(e){} }
		};
	  });
	}
	_send(b){ try{ if(this.ws && this.ws.readyState === 1){ this.ws.send(b); return true; } }catch(e){} return false; }
	_feed(chunk){
	  let buf = this.buf.length ? (() => { const m = new Uint8Array(this.buf.length + chunk.length); m.set(this.buf); m.set(chunk, this.buf.length); return m; })() : chunk;
	  while(buf.length >= 2){
		let mult = 1, len = 0, i = 1, d;
		do{ if(i >= buf.length){ this.buf = buf; return; } d = buf[i++]; len += (d & 127) * mult; mult *= 128; }while(d & 128);
		if(buf.length < i + len) break;
		this._handle(buf[0] >> 4, buf[0] & 15, buf.subarray(i, i + len));
		buf = buf.subarray(i + len);
	  }
	  this.buf = buf.length ? buf.slice() : new Uint8Array(0);
	}
	_handle(type, flags, b){
	  if(type === 2){ this._connack(b[1]); return; }
	  if(type !== 3) return;   // SUBACK / PINGRESP etc.: nada a fazer
	  const tl = (b[0] << 8) | b[1];
	  const topic = dec.decode(b.subarray(2, 2 + tl));
	  let off = 2 + tl;
	  const qos = (flags >> 1) & 3;
	  if(qos > 0){ const pid = (b[off] << 8) | b[off + 1]; off += 2; if(qos === 1) this._send(new Uint8Array([0x40, 2, pid >> 8, pid & 255])); }
	  if(this.onmsg){ try{ this.onmsg(topic, dec.decode(b.subarray(off)), !!(flags & 1)); }catch(e){ console.warn('[relay msg]', e); } }
	}
	subscribe(filter){
	  if(!this.subs.includes(filter)) this.subs.push(filter);
	  const pid = (this.pid = (this.pid % 65535) + 1);
	  this._send(packet(0x82, [u16(pid), str(filter), new Uint8Array([0])]));
	}
	publish(topic, text, retain = false){ return this._send(packet(0x30 | (retain ? 1 : 0), [str(topic), enc.encode(text)])); }
	close(){ this.onclose = null; this._send(new Uint8Array([0xE0, 0])); try{ this.ws && this.ws.close(); }catch(e){} clearInterval(this.ping); this.ok = false; }
  }
  async function connectAny(opts, start = 0){
	for(let k = 0; k < BROKERS.length; k++){
	  const bi = (start + k) % BROKERS.length;
	  const c = new Mqtt(BROKERS[bi], Object.assign({}, opts, { id: opts.id }));
	  try{ await c.connect(); c.bi = bi; return c; }catch(e){ console.warn('[relay] servidor', BROKERS[bi], 'falhou:', e.message); }
	}
	throw new Error('nenhum servidor de salas respondeu');
  }
  window.RelayNet = { BROKERS, Mqtt, connectAny, topics };

  // ---- conexão virtual com a mesma "cara" da conexão do PeerJS ----
  class VConn {
	constructor(peerKey, sendFn, closeFn){ this.peer = peerKey; this.open = false; this.h = {}; this._sendFn = sendFn; this._closeFn = closeFn; this.peerConnection = null; this.lastRx = performance.now(); this._closed = false; }
	on(ev, cb){ (this.h[ev] = this.h[ev] || []).push(cb); return this; }
	emit(ev, a){ (this.h[ev] || []).slice().forEach(cb => { try{ cb(a); }catch(e){ console.warn('[relay conn]', e); } }); }
	_open(){ if(this.open || this._closed) return; this.open = true; this.lastRx = performance.now(); this.emit('open'); }
	_data(d){ this.lastRx = performance.now(); if(this.open) this.emit('data', d); }
	send(obj){ if(this.open) this._sendFn(obj); }
	close(){ if(this._closed) return; this._closed = true; this.open = false; try{ this._closeFn && this._closeFn(); }catch(e){} this.emit('close'); }
  }
  // conexão parada há muito tempo = caiu (o jogo manda sinais a cada 4s)
  setInterval(() => {
	const now = performance.now();
	MP.conns.forEach(c => { if(c instanceof VConn && c.open && now - c.lastRx > 25000 && !document.hidden) c.close(); });
  }, 3000);

  const roomInfo = () => ({
	code: MP.roomCode, host: MP.myName, players: 1 + MP.peers.size,
	chapter: (typeof curLevel === 'function' && LEVELS.length) ? curLevel().chapter : 'Capítulo I',
	v: GAME_PROTOCOL, ts: Date.now()
  });

  // ---------------- ANFITRIÃO ----------------
  window.mpStartHost = function(){
	mpLeaveRoom();
	MP.netType = 'online';
	const code = genRoomCode();
	MP.mode = 'host'; MP.roomCode = code; MP.peerReady = false; MP.lobbyWarned = false;
	MP.ownListing = $('mp-public-chk').checked ? 'pending' : 'private';
	MP.bcWelcomed.clear();
	mpRenderPublicList(); mpUpdateUI();
	MP.helloTimer = setInterval(() => mpSendState(true), 4000);
	const T = topics(code), vconns = new Map();
	const alive = () => MP.mode === 'host' && MP.roomCode === code;
	const R = { destroyed:false, disconnected:true, c:null, bi:0,
	  destroy(){ R.destroyed = true; if(R.c) R.c.close(); },
	  reconnect(){ if(!R.destroyed && R.disconnected) start(); } };
	MP.peer = R;
	let announced = false, starting = false;
	const pub = (id, o) => R.c && R.c.publish(T.c(id), JSON.stringify(o));
	const getV = id => {
	  let v = vconns.get(id);
	  if(!v || v._closed){
		v = new VConn('RL-' + id, d => pub(id, {t:'d', d}), () => { pub(id, {t:'x'}); if(vconns.get(id) === v) vconns.delete(id); });
		vconns.set(id, v);
		mpSetupConnection(v);
	  }
	  return v;
	};
	const onmsg = (topic, text) => {
	  if(topic !== T.h || !alive()) return;
	  let m; try{ m = JSON.parse(text); }catch(e){ return; }
	  if(!m || typeof m.f !== 'string') return;
	  if(m.t === 'x'){ const v = vconns.get(m.f); if(v) v.close(); vconns.delete(m.f); return; }
	  const v = getV(m.f);
	  if(m.t === 'hi' || !v.open){ pub(m.f, {t:'ok'}); v._open(); }
	  if(m.t === 'd') v._data(m.d); else v.lastRx = performance.now();
	};
	const start = async () => {
	  if(!alive() || starting || R.destroyed) return;
	  starting = true;
	  let c;
	  try{ c = await connectAny({ id: 'eh_' + rnd(10), will: { topic: T.lobby, payload: '', retain: true } }, R.bi); }
	  catch(e){
		starting = false;
		if(!alive() || R.destroyed) return;
		if(!announced){ mpNetToast('Servidor de salas indisponível', 'Não foi possível alcançar nenhum servidor. Verifique a internet e tente de novo.'); mpLeaveRoom(); }
		else setTimeout(start, 4000);
		return;
	  }
	  starting = false;
	  if(!alive() || R.destroyed){ c.close(); return; }
	  R.c = c; R.bi = c.bi; R.disconnected = false;
	  c.onmsg = onmsg;
	  c.onclose = () => { if(R.c !== c) return; R.disconnected = true; MP.peerReady = false; mpUpdateUI(); setTimeout(start, 1500); };
	  c.subscribe(T.h);
	  MP.peerReady = true; mpUpdateUI();
	  mpAnnouncePublicRoom();
	  if(!MP.announceTimer) MP.announceTimer = setInterval(mpAnnouncePublicRoom, 20000);
	  if(!announced){
		announced = true;
		toast({name:'Sala Online Criada!', rarity:'Legendary', icon:'aura'}, `Compartilhe o código ${code}. Funciona em qualquer rede (Wi-Fi ou 4G/5G).`);
	  }
	};
	MP.restartHostPeer = () => { if(alive() && R.disconnected) start(); };
	start();
	mpSendState(true);
  };

  // ---------------- CONVIDADO ----------------
  window.mpJoinRoom = function(rawCode){
	const code = mpNormalizeCode(rawCode);
	if(!code){ toast({name:'Código Inválido', rarity:'Common', icon:'aura'}, 'Digite o código da sala (Ex: FORT-AB23)'); return; }
	if(MP.mode === 'client' && MP.roomCode === code && !MP.linked) return;
	mpLeaveRoom();
	MP.netType = 'online';
	MP.mode = 'client'; MP.joinTries = 0; MP.reconnectTries = 0; MP.roomCode = code; MP.peerReady = false;
	mpUpdateUI();
	const T = topics(code), myId = rnd(10), hostKey = 'CF-HOST-' + code;
	const alive = () => MP.mode === 'client' && MP.roomCode === code;
	const giveUp = (name, sub) => { if(!alive()) return; mpNetToast(name, sub); mpLeaveRoom(); };
	MP.joinTimer = setTimeout(() => {
	  if(alive() && !MP.linked) giveUp('Sala Não Encontrada', `A sala ${code} não respondeu. Confirme o código e peça ao anfitrião para deixar o jogo aberto na tela.`);
	}, MP_JOIN_TIMEOUT);
	MP.helloTimer = setInterval(() => mpSendState(true), 4000);
	const R = { destroyed:false, disconnected:true, c:null, bi:0,
	  destroy(){ R.destroyed = true; clearInterval(hiTimer); if(R.c) R.c.close(); },
	  reconnect(){ if(!R.destroyed && R.disconnected) start(R.bi); } };
	MP.peer = R;
	let v = null, hiTimer = null, hiSince = 0, starting = false, tried = 0;
	const toHost = o => R.c && R.c.publish(T.h, JSON.stringify(Object.assign({f: myId}, o)));
	const makeV = () => {
	  v = new VConn(hostKey, d => toHost({t:'d', d}), () => toHost({t:'x'}));
	  mpSetupConnection(v);
	};
	const sayHi = () => {
	  clearInterval(hiTimer); hiSince = performance.now();
	  const tick = () => {
		if(!alive() || R.destroyed){ clearInterval(hiTimer); return; }
		if(v && v.open){ clearInterval(hiTimer); return; }
		toHost({t:'hi'});
		// sem resposta neste servidor: o anfitrião pode estar em outro (servidor reserva)
		if(!MP.linked && performance.now() - hiSince > 7000 && tried < BROKERS.length - 1){
		  tried++; clearInterval(hiTimer);
		  const old = R.c; R.c = null; R.disconnected = true; if(old) old.close();
		  start((R.bi + 1) % BROKERS.length);
		}
	  };
	  tick(); hiTimer = setInterval(tick, 1500);
	};
	MP.connectToHost = () => { if(!alive()) return; if(!v || v._closed) makeV(); if(!v.open) sayHi(); };
	const onmsg = (topic, text) => {
	  if(topic !== T.c(myId) || !alive()) return;
	  let m; try{ m = JSON.parse(text); }catch(e){ return; }
	  if(!m) return;
	  if(m.t === 'x'){ if(v) v.close(); return; }
	  if(!v || v._closed) makeV();
	  if(m.t === 'ok' || m.t === 'd') v._open();
	  if(m.t === 'd') v._data(m.d);
	};
	const start = async (bi = 0) => {
	  if(!alive() || starting || R.destroyed) return;
	  starting = true;
	  let c;
	  try{ c = await connectAny({ id: 'ec_' + myId, will: { topic: T.h, payload: JSON.stringify({t:'x', f: myId}) } }, bi); }
	  catch(e){ starting = false; if(!alive()) return; if(!MP.linked) giveUp('Servidor de salas indisponível', 'Não foi possível alcançar nenhum servidor. Verifique a internet e tente de novo.'); else setTimeout(() => start(R.bi), 4000); return; }
	  starting = false;
	  if(!alive() || R.destroyed){ c.close(); return; }
	  R.c = c; R.bi = c.bi; R.disconnected = false;
	  c.onmsg = onmsg;
	  c.onclose = () => { if(R.c !== c) return; R.disconnected = true; setTimeout(() => start(R.bi), 1500); };
	  c.subscribe(T.c(myId));
	  if(!v || v._closed) makeV();
	  if(!v.open) sayHi(); else toHost({t:'hi'});
	  if(!MP.linked) toast({name:'Conectando à Sala...', rarity:'Rare', icon:'aura'}, `Buscando anfitrião ${code}...`);
	};
	start(0);
  };

  // ---------------- LOBBY PÚBLICO (mensagens retidas no servidor) ----------------
  window.mpAnnouncePublicRoom = function(){
	if(MP.mode !== 'host') return;
	const R = MP.peer, T = topics(MP.roomCode);
	if(!$('mp-public-chk').checked){ if(R && R.c) R.c.publish(T.lobby, '', true); MP.ownListing = 'private'; mpRenderPublicList(); return; }
	if(!R || !R.c || R.disconnected){ MP.ownListing = 'pending'; mpRenderPublicList(); return; }
	MP.ownListing = R.c.publish(T.lobby, JSON.stringify(roomInfo()), true) ? 'listed' : 'error';
	mpRenderPublicList();
  };
  window.mpAnnounceRoomClosed = function(code){
	if(!code) return;
	const R = MP.peer;
	if(R && R.c) R.c.publish(topics(code).lobby, '', true);
	if(lob && lob.ok) lob.publish(topics(code).lobby, '', true);
  };
  let lob = null, lobBusy = null, lobRender = 0;
  const lobbyRooms = new Map();
  const renderSoon = () => { clearTimeout(lobRender); lobRender = setTimeout(() => { syncRooms(); mpRenderPublicList(); }, 250); };
  const syncRooms = () => {
	MP.publicRooms.clear();
	const now = Date.now();
	lobbyRooms.forEach((info, code) => { if(!info.ts || Math.abs(now - info.ts) < 15*60*1000) MP.publicRooms.set(code, Object.assign({}, info, {_t: info.ts || 0})); });
  };
  async function ensureLobby(){
	if(lob && lob.ok) return lob;
	if(lobBusy) return lobBusy;
	lobBusy = (async () => {
	  const c = await connectAny({ id: 'el_' + rnd(10) }, 0);
	  c.onmsg = (topic, text) => {
		const code = topic.split('/').pop();
		if(!text){ lobbyRooms.delete(code); renderSoon(); return; }
		try{ const info = JSON.parse(text); if(info && info.code === code && !info.closed) lobbyRooms.set(code, info); else lobbyRooms.delete(code); }catch(e){}
		renderSoon();
	  };
	  c.onclose = () => { if(lob === c) lob = null; };
	  c.subscribe(`${NS}/lobby/+`);
	  lob = c; return c;
	})();
	try{ return await lobBusy; } finally { lobBusy = null; }
  }
  window.mpFetchPublicRooms = async function(silent = false){
	if(!silent && MP.mode !== 'host') $('mp-public-list').innerHTML = '<div style="font-size:11.5px;color:var(--muted)">Buscando salas online abertas...</div>';
	try{
	  const fresh = !(lob && lob.ok);
	  await ensureLobby();
	  if(fresh) await new Promise(r => setTimeout(r, 900));   // salas retidas chegam logo após assinar
	  syncRooms(); mpRenderPublicList();
	}catch(e){
	  mpRenderPublicList('Não foi possível alcançar o servidor de salas. Verifique a internet e toque em atualizar.');
	}
  };

  // ---------------- interface: um modo só, funciona em qualquer rede ----------------
  MP.netType = 'online';
  window.setMpNetType = function(){ MP.netType = 'online'; };
  const lanBtn = $('mp-net-lan'); if(lanBtn) lanBtn.hidden = true;
  const tabs = document.querySelector('.mp-net-tabs'); if(tabs) tabs.style.gridTemplateColumns = '1fr';
  const onBtn = $('mp-net-online');
  if(onBtn){ onBtn.classList.add('on'); const sp = onBtn.querySelector('span'); if(sp) sp.textContent = 'Funciona em qualquer rede (Wi-Fi ou 4G/5G), sem configurar nada'; }
  const hd = $('mp-panel-heading'); if(hd) hd.textContent = 'Sala Cooperativa Online';
  if($('mp-public-toggle-row')) $('mp-public-toggle-row').hidden = false;
  if($('mp-public-box')) $('mp-public-box').hidden = false;
})();
