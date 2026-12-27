
/* =================== MODO 2.5D ISOMÉTRICO (ESTILO DIABLO) ===================
   Câmera de cima em ângulo fixo, herói visível, clique/toque para andar e atacar,
   mira automática no celular, zoom com a roda ou pinça, e telhados/paredes que
   somem quando ficam entre a câmera e o herói. */
(()=>{'use strict';
const canvasEl = renderer.domElement;
const marker = document.createElement('div'); marker.id = 'iso-marker'; document.body.appendChild(marker);

// luz da tocha acompanha o herói (antes ficava presa à câmera em primeira pessoa)
try{ camera.remove(playerTorchLight); scene.add(playerTorchLight); }catch(e){}
try{ fpGroup.visible = false; fpLeftGroup.visible = false; }catch(e){}

/* ---------- sprite 2D do Guerreiro (caminhar, correr, defender, atacar) ---------- */
let spr = null, sprShadow = null, sprTex = {}, sprBlockT = 0, sprPhase = 0, sprAir = false, sprLand = 0, sprAirT = 0;
const _sr = new THREE.Vector3(), _sf = new THREE.Vector3();
let sprMX0 = 0, sprMZ0 = 0, sprSector = -1, sprLoaded = '';   // posição do quadro anterior (direção real de movimento)
const SPR_ROW = [4,3,2,1,0,7,6,5];   // setor (N, NE, L, SE, S, SO, O, NO) -> linha da folha
// Conjuntos de sprites: Vanguarda de Aço, Gladiador do Vale, Cruzado Solar, Sombra Ágil e Lâmina Noturna usam folhas próprias (com agachar e rolar); a Vanguarda de Aço agora também (folha antiga do Guerreiro fica só como reserva)
function sprSetKey(H = P){
  if(!H) return null;
  if(H.cls === 'paladin') return (H.modelId === 'crusader' && window.CRUSADER_SPRITES) ? 'crus' : (H.modelId === 'templar' && window.TEMPLAR_SPRITES) ? 'temp' : null;
  if(H.cls === 'warrior') return (H.modelId === 'gladiator' && window.GLADIATOR_SPRITES) ? 'glad' : (window.VANGUARD_SPRITES ? 'vang' : 'war');
  if(H.cls === 'arcanist'){
	if(H.modelId === 'runeseer' && window.RUNESEER_SPRITES) return 'rune';
	if(H.modelId === 'bloodsage' && window.BLOODSAGE_SPRITES) return 'blood';
	return null;
  }
  if(H.cls === 'mage'){
	if(H.modelId === 'pyromancer' && window.PYROMANCER_SPRITES) return 'pyro';
	if(H.modelId === 'archmage' && H.fem && window.ARCHMAGE_F_SPRITES) return 'archf';
    if(H.modelId === 'archmage' && window.ARCHMAGE_SPRITES) return 'arch';
	return null;
  }
  if(H.cls === 'rogue'){
	if(H.modelId === 'phantom' && window.PHANTOM_SPRITES) return 'phan';
	if(H.modelId === 'nightblade' && window.NIGHTBLADE_SPRITES) return 'nigh';
	return null;
  }
  return null;
}
function sprData(k){ return k === 'archf' ? window.ARCHMAGE_F_SPRITES : k === 'arch' ? window.ARCHMAGE_SPRITES : k === 'temp' ? window.TEMPLAR_SPRITES : k === 'vang' ? window.VANGUARD_SPRITES : k === 'crus' ? window.CRUSADER_SPRITES : k === 'glad' ? window.GLADIATOR_SPRITES : k === 'phan' ? window.PHANTOM_SPRITES : k === 'rune' ? window.RUNESEER_SPRITES : k === 'blood' ? window.BLOODSAGE_SPRITES : k === 'pyro' ? window.PYROMANCER_SPRITES : k === 'nigh' ? window.NIGHTBLADE_SPRITES : window.WARRIOR_SPRITES; }
function sprCellW(WS, k){ const s = WS.sheets[k]; return (s && s.W) || WS.W; }
function sprN(WS, k){ const s = WS.sheets[k]; return (s && s.n) || WS.cols; }          // quadros da folha
function sprCols(WS, k){ const s = WS.sheets[k]; return (s && s.cols) || WS.cols; }   // colunas da folha   // largura da célula de cada folha
function sprTexFor(setKey, WS, k){
  const key = setKey + ':' + k;
  if(!sprTex[key]){
	const s = WS.sheets[k], t = new THREE.TextureLoader().load(typeof s === 'string' ? s : s.src);
	t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
	t.repeat.set(1/sprCols(WS, k), 1/WS.rows);
	sprTex[key] = t;
  }
  return sprTex[key];
}
/* ---------- cavaleiro: tronco do herói sentado sobre o cavalo ---------- */
// O sprite do herói é cortado na cintura e desenhado logo ATRÁS do sprite do cavalo, então o corpo do cavalo cobre o corte.
const RIDER_KEEP = 0.58, RIDER_SINK = 7;   // fração do quadro mantida (de cima) e quanto afunda na sela (px)
let rspr = null; const riderTexC = {};
window.heroHasSprite = function(){   // só conjuntos com folhas completas e mesma proporção do cavalo
  const k = sprSetKey(); if(!k) return false;
  const D = sprData(k), s = D && D.sheets;
  return !!(s && typeof s.move === 'object' && s.attack && s.defend && D.H === 96 && D.FOOT === 92);
};
function riderTex(setKey, WS, k){
  const key = setKey + ':' + k;
  if(!riderTexC[key]){
	const s = WS.sheets[k], t = new THREE.TextureLoader().load(typeof s === 'string' ? s : s.src);
	t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
	t.repeat.set(1/sprCols(WS, k), RIDER_KEEP/WS.rows);
	riderTexC[key] = t;
  }
  return riderTexC[key];
}
function riderTick(setKey, WS, row, dt){
  const m = P.mount, HS = window.HORSE_SPRITES, hu = HS.scale/HS.H;
  if(!rspr){
	rspr = new THREE.Sprite(new THREE.SpriteMaterial({ map: riderTex(setKey, WS, 'move'), alphaTest: 0.35, transparent: true, depthWrite: true, toneMapped: false }));
	rspr.renderOrder = 2; rspr.frustumCulled = false; scene.add(rspr);
  }
  if(rspr.parent !== scene) scene.add(rspr);
  if(!m.sprDepth){ rspr.visible = false; return; }   // espera o cavalo calcular a profundidade (1 quadro)
  P.blockHitT = Math.max(0, (P.blockHitT || 0) - dt);
  let sheet = 'move', frame = 0;
  if(P.swing > 0){
	const n = sprN(WS, 'attack'), dur = G.swingDur || 0.32;
	sheet = 'attack'; frame = Math.min(n-1, Math.floor((1 - Math.max(0, P.swing)/dur)*n));
  } else if(P.blocking){
	const df = WS.defend || { raise: 1, hold: 0, hit: 2 };
	sheet = 'defend'; frame = (P.blockHitT || 0) > 0 ? df.hit : df.hold;
  }
  const t = riderTex(setKey, WS, sheet);
  if(rspr.material.map !== t) rspr.material.map = t;
  t.offset.set(frame/sprCols(WS, sheet), 1 - row/WS.rows - RIDER_KEEP/WS.rows);
  const u = WS.scale/WS.H, cw = sprCellW(WS, sheet);
  rspr.center.set(0.5, 0);
  rspr.scale.set(cw*u, WS.H*RIDER_KEEP*u, 1);
  const gp = m.group.position;
  const hRow = m.row ?? row;
  rspr.position.set(gp.x, gp.y + 0.02 + (HS.seat[hRow] - RIDER_SINK)*hu + (m.bob || 0), gp.z).addScaledVector(_sr, HS.seatDX[hRow]*hu);
  {  // coloca o plano do cavaleiro um pouco atrás do plano do cavalo, mantendo a mesma posição na tela
	_sf.copy(rspr.position).sub(camera.position);
	camera.getWorldDirection(_sr);
	const depth = _sf.dot(_sr), want = m.sprDepth + 0.12;
	if(depth > 0.3 && want > 0.1){ const k = want/depth; rspr.position.copy(camera.position).addScaledVector(_sf, k); rspr.scale.x *= k; rspr.scale.y *= k; }
  }
  const c = sprTint(); rspr.material.color.setRGB(c[0], c[1], c[2]);
  rspr.visible = !(!P.dodgeSafe && P.invuln > 0 && P.invuln < 0.42 && Math.floor(G.time*20)%2 === 0);
}
function heroSprite(dt, spd){
  const setKey = sprSetKey();
  const WS = setKey ? sprData(setKey) : null;
  if(P && P.mounted && G.playing && window.heroMountActive && window.heroMountActive(P.mount)){   // herói com folha montada: o cavalo já traz o cavaleiro
    if(spr){ spr.visible = false; sprShadow.visible = false; } if(rspr) rspr.visible = false; return true;
  }
  const rideOK = !!WS && !!P && P.mounted && riderSpriteMode(P.mount) && G.playing;   // montado com cavalo e herói em sprite
  const use = !!WS && P && (!P.mounted || rideOK) && G.playing;
  if(!use){ if(spr){ spr.visible = false; sprShadow.visible = false; } if(rspr) rspr.visible = false; return false; }
  if(sprLoaded !== setKey){ for(const k in WS.sheets) sprTexFor(setKey, WS, k); sprLoaded = setKey; }   // carrega todas as folhas do conjunto de uma vez
  if(!spr){
	spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: sprTexFor(setKey, WS, 'move'), alphaTest: 0.35, transparent: true, depthWrite: true, toneMapped: false }));
	spr.renderOrder = 2;
	scene.add(spr);
	sprShadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
	sprShadow.rotation.x = -Math.PI/2;
	scene.add(sprShadow);
  }
  if(spr.parent !== scene){ scene.add(spr); scene.add(sprShadow); }
  // direção na tela: compara para onde o herói olha com os eixos da câmera
  let fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw);
  {  // andando ou esquivando, o sprite olha para onde realmente se move; parado, atacando ou defendendo, segue a mira
	const mdx = P.pos.x - sprMX0, mdz = P.pos.z - sprMZ0; sprMX0 = P.pos.x; sprMZ0 = P.pos.z;
	const ml = Math.hypot(mdx, mdz);
	if(ml/Math.max(dt,1e-4) > 0.4 && ml < 3 && !(P.swing > 0) && !P.blocking){ fx = mdx/ml; fz = mdz/ml; }
  }
  if(P.dodge > 0 && P.dodgeDir){ fx = P.dodgeDir.x; fz = P.dodgeDir.z; sprSector = -1; }   // esquiva: sempre na direção do impulso, mesmo contra uma parede
  _sr.setFromMatrixColumn(camera.matrixWorld, 0); _sr.y = 0; _sr.normalize();
  _sf.setFromMatrixColumn(camera.matrixWorld, 2).negate(); _sf.y = 0; _sf.normalize();
  const ang = Math.atan2(fx*_sr.x + fz*_sr.z, fx*_sf.x + fz*_sf.z);
  let sector = ((Math.round(ang/(Math.PI/4)) % 8) + 8) % 8;
  if(sprSector >= 0){ const d = ang - sprSector*Math.PI/4; if(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < Math.PI/8 + 0.09) sector = sprSector; }
  sprSector = sector;
  const row = SPR_ROW[sector];
  if(rideOK){ riderTick(setKey, WS, row, dt); spr.visible = false; sprShadow.visible = false; return true; }
  if(rspr) rspr.visible = false;
  let sheet = 'move', frame = 0;
  if(P.grounded) sprAirT = 0;
  P.blockHitT = Math.max(0, (P.blockHitT || 0) - dt);
  const air = !P.grounded;
  const ext = !!WS.sheets.crouch && !!WS.sheets.dodge;   // conjunto com folhas de agachar e rolar
  const arch = setKey === 'arch', archf = setKey === 'archf';
  spr.material.alphaTest = arch ? 0.06 : archf ? 0.12 : 0.35; spr.material.depthWrite = !(arch || archf);   // preserva o brilho suave da magia
  spr.center.set(0.5, 1 - WS.FOOT/WS.H);   // pés de cada conjunto ficam sobre o chão
  if(ext && P.dodge > 0){
	// rolamento: mergulho, deslize no chão e levantada (6 quadros ao longo do tempo da esquiva)
	sheet = 'dodge'; { const n = sprN(WS,'dodge'); frame = Math.min(n-1, Math.floor((1 - Math.max(0, P.dodge)/0.24)*n)); }
	if(arch){ const k = 1 - Math.max(0, P.dodge)/0.24; frame = k < 0.4 ? 1 : k < 0.8 ? 2 : 3; }   // giro, giro, recomposição
	if(archf && row === 4 && frame >= 4) frame = 0;   // de costas, os 2 últimos quadros ainda estão no ar
	sprBlockT = 0;
  } else if(P.swing > 0){
	const dur = G.swingDur || 0.32, k = 1 - Math.max(0, P.swing)/dur;
	sheet = 'attack'; { const n = sprN(WS,'attack'); frame = Math.min(n-1, Math.floor(k*n)); }
	if(arch || archf) frame = k < 0.18 ? 0 : k < 0.36 ? 1 : k < 0.78 ? 2 : 3;   // concentra, forma o orbe, dispara (mais tempo), solta
	sprBlockT = 0;
  } else if(air){
	// no ar: animação de pulo, do impulso até a queda
	sprAirT += dt; sheet = 'jump'; frame = Math.min(sprN(WS,'jump')-1, Math.floor(sprAirT / 0.13)); sprBlockT = 0;
	if(arch) frame = sprAirT < 0.09 ? 0 : (P.vy||0) > 1.5 ? 1 : 2;
    if(setKey === 'archf') frame = sprAirT < 0.09 ? 0 : (P.vy||0) > 1.5 ? 1 : (P.vy||0) > -2.5 ? 2 : 3;   // impulso, subida, planando/queda
  } else if(P.blocking){
	sprBlockT += dt; sheet = 'defend';
	// levanta o escudo e segura parado; o brilho dourado só aparece quando bloqueia um golpe
	const df = WS.defend || { raise: 1, hold: 3, hit: 2 };
	frame = (P.blockHitT || 0) > 0 ? df.hit : (sprBlockT < 0.1 ? df.raise : df.hold);
	if(arch && !(P.blockHitT > 0) && sprBlockT < 0.14) frame = sprBlockT < 0.06 ? 0 : 1;   // escudo estelar se formando
	if(archf && !(P.blockHitT > 0)) frame = sprBlockT < 0.05 ? 0 : sprBlockT < 0.11 ? 1 : 2;
  } else if(ext && P.crouching){
	// agachado: parado no primeiro quadro, andando agachado percorre os quadros
	sprBlockT = 0; sheet = 'crouch';
	if(spd > 0.4){ sprPhase += dt * 7; frame = Math.floor(sprPhase) % sprN(WS,'crouch'); } else { frame = 0; sprPhase = 0; }
  } else {
	sprBlockT = 0;
	if(spd > 0.4 || P.dodge > 0){
	  const running = spd > 7.4 || P.dodge > 0;
	  sheet = 'move';
	  sprPhase += dt * (running ? 14 : 9);
	  frame = Math.floor(sprPhase) % sprN(WS,'move');
	} else if(arch && (sprLand > 0 || sprAir)){ sheet = 'jump'; frame = 3; sprPhase = 0; }   // pouso com anel arcano
	else if(archf && (sprLand > 0 || sprAir)){ sheet = 'jump'; frame = 4; sprPhase = 0; }   // pouso agachado
	else { sheet = WS.sheets.idle ? 'idle' : 'move'; frame = 0; sprPhase = 0; }
  }
  const t = sprTexFor(setKey, WS, sheet);
  if(spr.material.map !== t) spr.material.map = t;
  t.offset.set(frame/sprCols(WS, sheet), 1 - (row+1)/WS.rows);
  const sk = WS.sheets[sheet].k || 1, s = (WS.scale || 2.5) * sk, cw = sprCellW(WS, sheet);   // k: ajuste de tamanho por folha
  if(air) sprAir = true; else if(sprAir){ sprAir = false; sprLand = arch || archf ? 0.2 : 0.16; }
  sprLand = Math.max(0, sprLand - dt);
  const squash = sprLand > 0 && !arch && !archf ? 1 - 0.14*Math.sin((sprLand/0.16)*Math.PI) : 1;
  const stretch = air && !arch && !archf ? 1 + Math.min(0.08, Math.abs(P.vy||0)*0.012) : 1;
  spr.scale.set(s*cw/WS.H*(2 - squash)*(air && !arch && !archf ? 0.96 : 1), s*(P.crouching && !ext ? 0.8 : 1)*squash*stretch*(archf && sheet === 'idle' ? 1 + 0.008*Math.sin((G.time||0)*2.2) : 1), 1);   // respiração parada
  spr.position.set(P.pos.x, P.pos.y + 0.02, P.pos.z);
  {
	const toCam = _sf.copy(camera.position).sub(spr.position); const dist = toCam.length(); toCam.divideScalar(dist);
	const pull = Math.min(2.2, dist*0.25);
	spr.position.addScaledVector(toCam, pull);
	const k = (dist - pull)/dist; spr.scale.x *= k; spr.scale.y *= k;
  }
  const gy = typeof terrainH === 'function' && !G.inDungeon ? terrainH(P.pos.x, P.pos.z) : (Number.isFinite(G.camBaseY) ? G.camBaseY : P.pos.y);
  const hgt = Math.max(0, P.pos.y - gy);
  sprShadow.position.set(P.pos.x, Math.min(P.pos.y, gy) + 0.04, P.pos.z);
  const shs = Math.max(0.45, 1 - hgt*0.35); sprShadow.scale.set(shs, shs, 1);
  sprShadow.material.opacity = 0.32 * shs;
  // fica mais escuro à noite (sprite não recebe luz da cena)
  const day = G.inDungeon ? 0.55 : THREE.MathUtils.smoothstep(Math.sin((G.dayTime||0)*Math.PI*2), -0.18, 0.25);
  const lum = G.inDungeon ? 0.86 : 0.6 + 0.4*day;
  spr.material.color.setRGB(lum, lum, lum*(G.inDungeon ? 0.92 : 1));
  const vis = !(!P.dodgeSafe && P.invuln > 0 && P.invuln < 0.42 && Math.floor(G.time*20)%2===0);
  spr.visible = vis; sprShadow.visible = true;
  return true;
}

/* ---------- aliado do multiplayer: mesma textura em sprite do herói ---------- */
function mpRemoveSprite(p){
  if(p.spr){ scene.remove(p.spr); p.spr.material.dispose(); p.spr = null; }
  if(p.sprShadow){ scene.remove(p.sprShadow); p.sprShadow.geometry.dispose(); p.sprShadow.material.dispose(); p.sprShadow = null; }
  for(const k in (p.sprTex || {})) p.sprTex[k].dispose();
  p.sprTex = {};
}
function mpPeerSprite(p, dt, spd, mx, mz){
  const setKey = sprSetKey(p), WS = setKey ? sprData(setKey) : null;
  if(!WS || !G.playing){
    if(p.spr){ p.spr.visible = false; p.sprShadow.visible = false; }
    return false;
  }
  if(p.sprSet !== setKey){ mpRemoveSprite(p); p.sprSet = setKey; }
  // cada aliado tem suas próprias texturas, para o quadro dele não mexer no seu
  const tex = k => {
    if(!p.sprTex[k]){
      const sh = WS.sheets[k], t = new THREE.TextureLoader().load(typeof sh === 'string' ? sh : sh.src);
      t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
      t.repeat.set(1/sprCols(WS, k), 1/WS.rows);
      p.sprTex[k] = t;
    }
    return p.sprTex[k];
  };
  const arch = setKey === 'arch', archf = setKey === 'archf';
  if(!p.spr){
    for(const k in WS.sheets) tex(k);
    p.spr = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('move'), alphaTest: arch ? 0.06 : archf ? 0.12 : 0.35, transparent: true, depthWrite: !(arch || archf), toneMapped: false }));
    p.spr.renderOrder = 2;
    p.sprShadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.32, depthWrite: false }));
    p.sprShadow.rotation.x = -Math.PI/2;
  }
  if(p.spr.parent !== scene){ scene.add(p.spr); scene.add(p.sprShadow); }

  const yaw = p.rig.group.rotation.y - Math.PI;
  let fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const ml = Math.hypot(mx, mz);
  if(spd > 0.4 && ml > 0 && !(p.swing > 0) && !p.blocking){ fx = mx/ml; fz = mz/ml; }
  _sr.setFromMatrixColumn(camera.matrixWorld, 0); _sr.y = 0; _sr.normalize();
  _sf.setFromMatrixColumn(camera.matrixWorld, 2).negate(); _sf.y = 0; _sf.normalize();
  const ang = Math.atan2(fx*_sr.x + fz*_sr.z, fx*_sf.x + fz*_sf.z);
  const row = SPR_ROW[((Math.round(ang/(Math.PI/4)) % 8) + 8) % 8];

  let sheet = 'move', frame = 0;
  if(p.swing > 0){
    const n = sprN(WS, 'attack'), k = 1 - Math.max(0, p.swing)/0.36;
    sheet = 'attack'; frame = Math.min(n-1, Math.floor(k*n));
    if(arch || archf) frame = k < 0.18 ? 0 : k < 0.36 ? 1 : k < 0.78 ? 2 : 3;
  } else if(p.blocking && WS.sheets.defend){
    sheet = 'defend'; frame = (WS.defend || { hold: 3 }).hold;
  } else if(p.crouching && WS.sheets.crouch){
    sheet = 'crouch';
    if(spd > 0.4){ p.walkPhase += dt*7; frame = Math.floor(p.walkPhase) % sprN(WS, 'crouch'); }
  } else if(spd > 0.4){
    p.sprPhase = (p.sprPhase || 0) + dt*(spd > 7.4 ? 14 : 9);
    frame = Math.floor(p.sprPhase) % sprN(WS, 'move');
  } else if((arch || archf) && WS.sheets.idle){ sheet = 'idle'; }

  const t = tex(sheet);
  p.spr.material.map = t;
  t.offset.set(frame/sprCols(WS, sheet), 1 - (row+1)/WS.rows);
  const u = (WS.scale || 2.5) * (WS.sheets[sheet].k || 1), g = p.rig.group.position;
  p.spr.center.set(0.5, 1 - WS.FOOT/WS.H);
  p.spr.scale.set(u*sprCellW(WS, sheet)/WS.H, u*(p.crouching && !WS.sheets.crouch ? 0.8 : 1), 1);
  p.spr.position.set(g.x, g.y + 0.02, g.z);
  const toCam = _sf.copy(camera.position).sub(p.spr.position), dist = toCam.length();
  const pull = Math.min(2.2, dist*0.25), k = (dist - pull)/dist;
  p.spr.position.addScaledVector(toCam.divideScalar(dist), pull);
  p.spr.scale.x *= k; p.spr.scale.y *= k;
  p.sprShadow.position.set(g.x, g.y + 0.04, g.z);
  const c = sprTint(); p.spr.material.color.setRGB(c[0], c[1], c[2]);
  p.spr.visible = p.sprShadow.visible = true;
  return true;
}

// o laço do multiplayer fica em outro script: exporta as funções
window.mpPeerSprite = mpPeerSprite;
window.mpRemoveSprite = mpRemoveSprite;

/* ---------- herói visível ---------- */
let hero = null, heroKey = '', lastPos = null, walkPhase = 0;
function heroOpts(){
  const mdl = getClassModel(P.cls, P.modelId), eq = P.equip;
  return Object.assign({}, mdl, {
	armor: eq.armor ? (RARITY[eq.armor.rarity]||RARITY.Common).hex : mdl.armor,
	trim: eq.helm ? (RARITY[eq.helm.rarity]||RARITY.Common).hex : mdl.trim,
	weapon: eq.weapon ? (eq.weapon.kind || eq.weapon.icon) : mdl.weapon,
	offhand: eq.shield ? (eq.shield.id==='s_tower' || eq.shield.id==='s_aegis_sh' ? 'tower_shield' : 'shield') : mdl.offhand
  });
}
function updateHero(dt){
  if(!P) return;
  const o = heroOpts(), key = [P.cls, P.modelId, o.armor, o.trim, o.weapon, o.offhand].join('|');
  if(!hero){ hero = createHumanoid(o); scene.add(hero.group); heroKey = key; }
  else if(key !== heroKey){ rebuildHumanoidRig(hero, o); heroKey = key; }
  if(hero.group.parent !== scene) scene.add(hero.group);
  const g = hero.group;
  g.visible = G.playing;
  g.position.set(P.pos.x, P.pos.y + (P.mounted ? 0.62 : 0), P.pos.z);
  g.rotation.y = P.yaw + Math.PI;
  // rolamento da esquiva e agachamento
  g.rotation.x = P.dodge > 0 ? 0.55 : 0;
  g.scale.y = P.crouching ? 0.78 : 1;
  const spd = lastPos ? Math.hypot(P.pos.x-lastPos.x, P.pos.z-lastPos.z)/Math.max(dt,1e-4) : 0;
  lastPos = {x:P.pos.x, z:P.pos.z};
  if(spd > 0.4 && !P.mounted){
	walkPhase += dt*Math.min(16, 6 + spd*1.1);
	hero.lL.rotation.x = Math.sin(walkPhase)*0.62; hero.rL.rotation.x = -Math.sin(walkPhase)*0.62;
	hero.lArm.rotation.x = -Math.sin(walkPhase)*0.38;
  } else {
	const a = Math.min(1, dt*14);
	hero.lL.rotation.x += ((P.mounted?-1.1:0) - hero.lL.rotation.x)*a; hero.rL.rotation.x += ((P.mounted?-1.1:0) - hero.rL.rotation.x)*a;
	hero.lArm.rotation.x += ((P.blocking?-1.25:0) - hero.lArm.rotation.x)*a;
  }
  if(P.swing > 0){
	const dur = G.swingDur || 0.32, k = 1 - Math.max(0,P.swing)/dur;
	const wind = k < 0.25 ? -(k/0.25)*0.7 : -0.7 + ((k-0.25)/0.75)*2.7;
	hero.rArm.rotation.x = -0.35 - wind; hero.rArm.rotation.z = Math.sin(k*Math.PI)*0.4;
	hero.torsoG.rotation.y = Math.sin(k*Math.PI)*0.32;
  } else {
	const a = Math.min(1, dt*15);
	hero.rArm.rotation.x += (-0.35 - hero.rArm.rotation.x)*a; hero.rArm.rotation.z += (0 - hero.rArm.rotation.z)*a; hero.torsoG.rotation.y += (0 - hero.torsoG.rotation.y)*a;
  }
  // pisca enquanto invulnerável após dano
  g.visible = G.playing && !(!P.dodgeSafe && P.invuln > 0 && P.invuln < 0.42 && Math.floor(G.time*20)%2===0);
  if(heroSprite(dt, spd)) g.visible = false;
  placeMarker();
  animateHumanoidProps(hero, G.time);
  playerTorchLight.position.set(P.pos.x, P.pos.y + 2.6, P.pos.z);
}

/* ---------- paredes e telhados entre a câmera e o herói ficam invisíveis ---------- */
const occRay = new THREE.Raycaster(); occRay.camera = camera; let hidden = new Set(), occT = 0;
const _box = new THREE.Box3(), _sph = new THREE.Sphere();
function radiusOf(o){
  if(o.userData._isoR === undefined){ _box.setFromObject(o); _box.getBoundingSphere(_sph); o.userData._isoR = _sph.radius; }
  return o.userData._isoR;
}
// dentro de uma casa: telhado quase some e paredes ficam translúcidas (com transição suave)
function updateHouses(dt){
  const list = G.houseShells || [];
  for(const hs of list){
	let inside = false;
	if(P && G.playing && !G.inDungeon){
	  const dx = P.pos.x - hs.x, dz = P.pos.z - hs.z, c = Math.cos(hs.rot), s = Math.sin(hs.rot);
	  const lx = dx*c - dz*s, lz = dx*s + dz*c;          // coordenadas locais da casa
	  inside = Math.abs(lx) < hs.W/2 + 0.6 && Math.abs(lz) < hs.D/2 + 0.9;
	}
	const target = inside ? 0 : 1;
	if(Math.abs(hs.fade - target) < 0.001) continue;
	hs.fade += (target - hs.fade) * Math.min(1, dt*8);
	if(Math.abs(hs.fade - target) < 0.01) hs.fade = target;
	const f = hs.fade;
	hs.roofMat.opacity = 0.08 + 0.92*f;  hs.roofMat.depthWrite = f > 0.95;
	hs.wallMat.opacity = 0.32 + 0.68*f;  hs.wallMat.depthWrite = f > 0.95;
	hs.timberMat.opacity = 0.32 + 0.68*f; hs.timberMat.depthWrite = f > 0.95;
  }
}
function updateOccluders(dt){
  if((occT -= dt) > 0) return; occT = 0.12;
  const now = new Set();
  if(G.worldGroup && G.playing){
	const skip = new Set(G.mounts.map(m => m.group));
	const targets = [new THREE.Vector3(P.pos.x, P.pos.y+1.3, P.pos.z), new THREE.Vector3(P.pos.x, P.pos.y+0.3, P.pos.z)];
	for(const tgt of targets){
	  const dir = tgt.clone().sub(camera.position), dist = dir.length(); dir.normalize();
	  occRay.set(camera.position, dir); occRay.far = Math.max(0.1, dist - 0.7);
	  for(const h of occRay.intersectObject(G.worldGroup, true)){
		const o = h.object; if(!o.isMesh || o.isInstancedMesh || o.isSprite) continue;
		if(o.userData && o.userData._houseShell) continue;
		let top = o; while(top.parent && top.parent !== G.worldGroup) top = top.parent;
		if(skip.has(top)) continue;
		if(top.userData.houseShell && top.userData.houseShell.fade < 0.9) continue;   // casa onde o herói está: já fica translúcida
		const cand = (top !== o && radiusOf(top) < 14) ? top : o;
		if(radiusOf(cand) > 22) continue;          // terreno, muralha inteira etc.
		if(cand.visible || hidden.has(cand)) now.add(cand);
	  }
	}
  }
  for(const o of hidden) if(!now.has(o)) o.visible = true;
  for(const o of now) o.visible = false;
  hidden = now;
}

/* ---------- mira e seleção na tela ---------- */
const _ndc = new THREE.Vector2(), _pick = new THREE.Raycaster(), _v = new THREE.Vector3();
let mouse = null;                // {x,y} em pixels
function groundAt(cx, cy){
  _ndc.set((cx/innerWidth)*2-1, -(cy/innerHeight)*2+1);
  _pick.setFromCamera(_ndc, camera);
  const o = _pick.ray.origin, d = _pick.ray.direction;
  if(Math.abs(d.y) < 1e-4) return null;
  let y = P.pos.y, pt = null;
  for(let i=0;i<3;i++){
	const t = (y - o.y)/d.y; if(t < 0) return null;
	pt = o.clone().addScaledVector(d, t);
	if(G.inDungeon) break;
	y = terrainH(pt.x, pt.z);
  }
  return pt;
}
function screenOf(pos, up){ _v.set(pos.x, pos.y + up, pos.z).project(camera); return {x:(_v.x+1)*0.5*innerWidth, y:(1-_v.y)*0.5*innerHeight, z:_v.z}; }
// o que está sob o cursor/dedo: inimigo, animal ou algo para interagir
function pickAt(cx, cy){
  let best = null, bd = 58;
  const test = (kind, pos, up, ref, extra) => { const s = screenOf(pos, up); if(s.z > 1) return; const d = Math.hypot(s.x-cx, s.y-cy); if(d < bd + (extra||0)){ bd = d; best = {kind, ref, pos}; } };
  for(const e of G.enemies){ if(e.dead || !e.active || !!e.inDungeon !== !!G.inDungeon) continue; test('enemy', e.group.position, 1.0*(e.scale||1), e, 10*(e.scale||1)); }
  if(!G.inDungeon){
	for(const a of G.wildlife){ if(!a.harvested && a.group.visible) test('wildlife', a.group.position, 0.5, a); }
	for(const m of G.merchants) test('merchant', m.group.position, 1.0, m);
	for(const a of G.allies) test('ally', a.group.position, 1.0, a);
	for(const m of G.mounts) if(!m.riding) test('mount', m.group.position, 1.0, m);
  }
  for(const c of G.chests) test('chest', c.group.position, 0.5, c);
  return best;
}
function face(x, z){ P.yaw = Math.atan2(-(x-P.pos.x), -(z-P.pos.z)); P.faceLock = 0.4; }
// Campo de visão: raio em que o herói "enxerga" e trava a mira no inimigo mais próximo
const VISION = { melee: 22, ranged: 34 };
const lockRing = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.95, 32), new THREE.MeshBasicMaterial({color:0xff4a3a, transparent:true, opacity:0.8, depthWrite:false, blending:THREE.AdditiveBlending, side:THREE.DoubleSide}));
lockRing.rotation.x = -Math.PI/2; lockRing.visible = false; scene.add(lockRing);
function nearestEnemyInVision(){
  const range = isRangedWeapon() ? VISION.ranged : VISION.melee;
  let best = null, bd = range;
  for(const e of G.enemies){
	if(e.dead || !e.active || !!e.inDungeon !== !!G.inDungeon) continue;
	const d = Math.hypot(e.group.position.x-P.pos.x, e.group.position.z-P.pos.z);
	if(d < bd && !wallBetween(P.pos.x, P.pos.z, e.group.position.x, e.group.position.z)){ bd = d; best = e; }
  }
  return best;
}
// a cada quadro: mantém o herói mirando o inimigo mais próximo dentro do campo de visão
function updateLock(dt){
  const e = (G.playing && P && P.hp > 0 && !P.mounted) ? nearestEnemyInVision() : null;
  G.lockTarget = e;
  if(!e){ lockRing.visible = false; return; }
  const tx = e.group.position.x, tz = e.group.position.z;
  const want = Math.atan2(-(tx-P.pos.x), -(tz-P.pos.z));
  let da = want - P.yaw; da = Math.atan2(Math.sin(da), Math.cos(da));
  P.yaw += da * Math.min(1, dt*14);
  P.faceLock = Math.max(P.faceLock||0, 0.12);   // o movimento não vira o herói enquanto houver alvo
  lockRing.visible = true;
  lockRing.position.set(tx, e.group.position.y + 0.06, tz);
  const sc = (e.scale||1) * (1 + Math.sin(G.time*6)*0.06);
  lockRing.scale.set(sc, sc, sc);
}
function nearestFoe(range){
  let best = null, bd = range;
  for(const e of G.enemies){
	if(e.dead || !e.active || !!e.inDungeon !== !!G.inDungeon) continue;
	const d = Math.hypot(e.group.position.x-P.pos.x, e.group.position.z-P.pos.z);
	if(d < bd && !wallBetween(P.pos.x, P.pos.z, e.group.position.x, e.group.position.z)){ bd = d; best = e.group.position; }
  }
  if(!best && !G.inDungeon) for(const a of G.wildlife){
	if(a.harvested || !a.group.visible) continue;
	const d = Math.hypot(a.group.position.x-P.pos.x, a.group.position.z-P.pos.z);
	if(d < Math.min(bd, 6)){ bd = d; best = a.group.position; }
  }
  return best;
}
// antes de cada ataque, vira o herói para o alvo certo
function autoAim(){
  const ranged = isRangedWeapon();
  // sempre o inimigo mais próximo dentro do campo de visão, mesmo andando no sentido contrário
  const lock = nearestEnemyInVision();
  if(lock){ face(lock.group.position.x, lock.group.position.z); return; }
  if(!G.touchMode && mouse){
	const pk = pickAt(mouse.x, mouse.y);
	if(pk && (pk.kind === 'enemy' || pk.kind === 'wildlife')){ face(pk.pos.x, pk.pos.z); return; }
	const gp = groundAt(mouse.x, mouse.y);
	if(gp && Math.hypot(gp.x-P.pos.x, gp.z-P.pos.z) > 0.4){ face(gp.x, gp.z); return; }
  }
  const foe = nearestFoe(ranged ? 22 : 7);
  if(foe) face(foe.x, foe.z);
}
const _tryAttack = window.tryAttack;
window.tryAttack = function(){
  if(P && !G.isoAimed) autoAim();
  G.isoAimed = false;
  return _tryAttack.apply(this, arguments);
};

/* ---------- clicar/tocar para andar, atacar e interagir ---------- */
let markerWorld = null;
function placeMarker(){
  if(!markerWorld) return;
  _v.copy(markerWorld).project(camera);
  marker.style.left = ((_v.x+1)/2*innerWidth)+'px'; marker.style.top = ((1-_v.y)/2*innerHeight)+'px';
}
function showMarker(cx, cy){
  const w = groundAt(cx, cy); markerWorld = w ? w.clone() : null;
  marker.style.left = cx+'px'; marker.style.top = cy+'px';
  marker.classList.remove('on'); void marker.offsetWidth; marker.classList.add('on');
  clearTimeout(showMarker.t); showMarker.t = setTimeout(()=>{ marker.classList.remove('on'); setTimeout(()=>{ if(!marker.classList.contains('on')) markerWorld = null; }, 400); }, 700);
}
function commandAt(cx, cy, hold){
  if(!P || !G.playing || G.paused || G.invOpen || G.shopOpen || G.over) return;
  const pk = pickAt(cx, cy);
  if(pk && (pk.kind === 'enemy' || pk.kind === 'wildlife')) G.moveTarget = {kind:'attack', ref:pk.ref, wild:pk.kind==='wildlife'};
  else if(pk) G.moveTarget = {kind:'interact', tkind:pk.kind, ref:pk.ref, pos:pk.pos};
  else {
	const gp = groundAt(cx, cy); if(!gp) return;
	G.moveTarget = {kind:'point', x:gp.x, z:gp.z};
	showMarker(cx, cy);
  }
  G.isoHold = !!hold;
}
window.isoMouseDown = function(e){
  mouse = {x:e.clientX, y:e.clientY};
  if(e.shiftKey){ G.moveTarget = null; tryAttack(false); return; }   // Shift+clique: ataca parado
  commandAt(e.clientX, e.clientY, true);
};
addEventListener('mouseup', e => { if(e.button === 0) G.isoHold = false; });
canvasEl.addEventListener('mousemove', e => { mouse = {x:e.clientX, y:e.clientY}; });
canvasEl.addEventListener('mouseleave', () => { mouse = null; G.isoHold = false; });
canvasEl.addEventListener('wheel', e => {
  e.preventDefault();
  ISO.dist = THREE.MathUtils.clamp(ISO.dist + Math.sign(e.deltaY)*1.2, ISO.min, ISO.max);
  try{ localStorage.setItem('eldoria_iso_zoom', String(ISO.dist)); }catch(err){}
}, {passive:false});

// chamado pelo updatePlayer quando não há teclado/joystick: anda até o alvo do clique
window.isoMoveStep = function(moveV){
  const t = G.moveTarget; if(!t || !P) return;
  // segurando o botão no chão: o destino segue o cursor
  if(t.kind === 'point' && G.isoHold && mouse){ const gp = groundAt(mouse.x, mouse.y); if(gp){ t.x = gp.x; t.z = gp.z; } }
  let tx, tz;
  if(t.kind === 'attack'){
	const r = t.ref, gone = t.wild ? (r.harvested || !r.group.visible) : (r.dead || !r.active);
	if(gone){ G.moveTarget = null; return; }
	tx = r.group.position.x; tz = r.group.position.z;
	const d = Math.hypot(tx-P.pos.x, tz-P.pos.z);
	const reach = isRangedWeapon() ? 18 : 2.0 + (r.scale||1)*0.6;
	if(d <= reach && !wallBetween(P.pos.x, P.pos.z, tx, tz)){
	  face(tx, tz);
	  if(P.atkCd <= 0){ G.isoAimed = true; tryAttack(false); if(!G.isoHold) G.moveTarget = null; }
	  return;
	}
  } else if(t.kind === 'interact'){
	tx = t.pos.x; tz = t.pos.z;
	if(Math.hypot(tx-P.pos.x, tz-P.pos.z) < 2.7){
	  G.moveTarget = null; face(tx, tz);
	  G.target = {kind:t.tkind, ref:t.ref};
	  interact();
	  return;
	}
  } else { tx = t.x; tz = t.z; if(Math.hypot(tx-P.pos.x, tz-P.pos.z) < 0.35){ G.moveTarget = null; return; } }
  moveV.set(tx-P.pos.x, 0, tz-P.pos.z);
};

// toque: tocar no chão anda até lá, tocar num inimigo ataca; pinça faz zoom
let tStart = null, pinch = null;
canvasEl.addEventListener('touchstart', e => {
  if(e.touches.length === 2){
	const [a,b] = e.touches; pinch = {d: Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY), z: ISO.dist}; tStart = null; return;
  }
  const t = e.changedTouches[0];
  if(t.identifier === G.joy.id) return;
  tStart = {id:t.identifier, x:t.clientX, y:t.clientY, at:performance.now()};
}, {passive:true});
canvasEl.addEventListener('touchmove', e => {
  if(pinch && e.touches.length === 2){
	const [a,b] = e.touches, d = Math.hypot(a.clientX-b.clientX, a.clientY-b.clientY);
	ISO.dist = THREE.MathUtils.clamp(pinch.z * pinch.d / Math.max(20, d), ISO.min, ISO.max);
  }
}, {passive:true});
canvasEl.addEventListener('touchend', e => {
  if(e.touches.length < 2 && pinch){ pinch = null; try{ localStorage.setItem('eldoria_iso_zoom', String(ISO.dist)); }catch(err){} return; }
  if(!tStart) return;
  for(const t of e.changedTouches){
	if(t.identifier === tStart.id && performance.now()-tStart.at < 320 && Math.hypot(t.clientX-tStart.x, t.clientY-tStart.y) < 14){
	  commandAt(t.clientX, t.clientY, false);
	}
  }
  tStart = null;
}, {passive:true});

/* ---------- liga no loop do jogo ---------- */
const _up = window.updatePlayer;
window.updatePlayer = function(dt){
  const r = _up.apply(this, arguments);
  try{
	if(fpGroup.visible) fpGroup.visible = false;
	if(fpLeftGroup.visible) fpLeftGroup.visible = false;
	document.body.classList.toggle('iso-play', !!G.playing && !G.touchMode);
	updateLock(dt);
	updateHero(dt);
	updateHouses(dt);
	updateOccluders(dt);
  }catch(err){ console.warn('[2.5D]', err); }
  return r;
};
// fora do jogo (menus), esconde o herói
setInterval(() => { if(hero) hero.group.visible = !!(G.playing && P); }, 500);
})();
