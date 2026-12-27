
/* =================== EVOLUÇÃO DOS INIMIGOS (ESTILO DIABLO) ===================
   • Cada inimigo é rolado ao nascer e a cada volta: Normal, Campeão (azul) ou Raro (dourado).
   • Elites recebem afixos: Extra Rápido, Extra Forte, Pele de Pedra, Vampírico, Encantado
     pelo Fogo, Encantado por Raios, Gélido, Teleportador, Regenerador, Espinhos e Frenético.
   • Corrupção da região: a cada 20 abates no capítulo, os inimigos evoluem um nível
     (mais vida, mais dano, elites mais frequentes e com mais afixos) — até o nível VI.
   • Os inimigos também acompanham parcialmente o nível do herói, como o nível do mundo do Diablo.
   • No multiplayer, o anfitrião rola tudo e envia a cada convidado. */
(()=>{'use strict';
const AFFIX = {
  fast:      {name:'Extra Rápido',          short:'Rápido'},
  strong:    {name:'Extra Forte',           short:'Forte'},
  stone:     {name:'Pele de Pedra',         short:'Pedra'},
  vampiric:  {name:'Vampírico',             short:'Vampiro'},
  fire:      {name:'Encantado pelo Fogo',   short:'Fogo',  glow:0xff6a1a},
  lightning: {name:'Encantado por Raios',   short:'Raios', glow:0xa78bfa},
  cold:      {name:'Gélido',                short:'Gelo',  glow:0x7cc8ff},
  teleport:  {name:'Teleportador',          short:'Teleporte'},
  regen:     {name:'Regenerador',           short:'Regen'},
  thorns:    {name:'Espinhos',              short:'Espinhos'},
  frenzy:    {name:'Frenético',             short:'Frenesi'}
};
const AFFIX_KEYS = Object.keys(AFFIX);
const RANK = {
  champion: {label:'Campeão', color:'#6fa8ff', glow:0x4f86ff, hp:1.8, atk:1.2, xp:2.5, gold:2},
  rare:     {label:'Raro',    color:'#f2c94c', glow:0xf2b52c, hp:2.6, atk:1.35, xp:5, gold:3},
  boss:     {label:'',        color:'#ff9d5c', glow:0xff7a2a, hp:1, atk:1, xp:1, gold:1}
};
const PRE = ['Garra','Sangue','Osso','Cinza','Fel','Ruína','Lamento','Sombra','Brasa','Geada','Podridão','Víbora','Corvo','Fúria','Agonia','Espinho'];
const SUF = ['o Profanador','o Esfolador','o Devorador','o Insaciável','o Carniceiro','o Faminto','o Rasga-Almas','o Amaldiçoado','o Implacável','o Sem Rosto','a Peste','dos Ossos','do Vazio','da Cinza Negra'];
const pick = a => a[Math.floor(Math.random()*a.length)];
const hdist = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);
const isDgBoss = e => /_dgboss$/.test(e.uid || '');
const authority = () => MP.mode !== 'client' || !mpIsFollower();

/* ---------- corrupção (nível de evolução da região) ---------- */
function story(){ if(!G.story || typeof G.story !== 'object') G.story = {}; if(!G.story.evo) G.story.evo = {}; return G.story; }
function evoTier(){ return Math.min(5, Math.floor((story().evo[G.stageIdx] || 0) / 20)); }
function addCorruption(n){
  const st = story(), before = evoTier();
  st.evo[G.stageIdx] = (st.evo[G.stageIdx] || 0) + n;
  const after = evoTier();
  if(after > before){
	toast({name:`Corrupção Nível ${romanNum(after+1)}`, rarity:'Legendary', icon:'skull'}, 'Os inimigos da região evoluíram: mais vida, mais dano e elites mais frequentes.');
	try{ sound.levelS(); }catch(e){}
  }
}
window.evoTier = evoTier;

/* ---------- rolagem e atributos ---------- */
function rollAffixes(n, exclude=[]){
  const pool = AFFIX_KEYS.filter(k => !exclude.includes(k)), out = [];
  while(out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0]);
  return out;
}
window.evolveEnemy = function(e){
  if(!e || !P) return;
  if(!e.base) e.base = {maxHp:e.maxHp, atk:e.atk, speed:e.speed, xp:e.xp||0, gold:e.gold, name:e.name, lvl:e.lvl||1, tag:e.tag};
  const b = e.base, tier = evoTier(), stage = Math.min(G.stageIdx, 12);
  const gap = Math.max(0, (P.lvl||1) - b.lvl - 1);          // herói acima do nível da área
  let hpM = (1 + 0.10*tier) * (1 + 0.06*gap);
  let atkM = (1 + 0.07*tier) * (1 + 0.04*gap);
  let xpM = (1 + 0.08*tier) * (1 + 0.06*gap), goldM = 1, spdM = 1;
  let rank = 'normal', aff = [], rareName = '';

  if(e.boss || isDgBoss(e)){
	const n = (stage >= 3 ? 1 : 0) + (tier >= 3 ? 1 : 0) + (stage >= 10 ? 1 : 0);
	if(n){ rank = 'boss'; aff = rollAffixes(n, ['teleport']); }
  } else {
	const champ = 0.08 + 0.03*tier + 0.01*stage;
	const rare = 0.03 + 0.02*tier + 0.005*stage;
	const r = Math.random();
	if(r < rare){
	  rank = 'rare';
	  aff = rollAffixes(Math.min(4, 2 + (tier >= 2 ? 1 : 0) + (stage >= 6 ? 1 : 0)));
	  const s = pick(SUF); rareName = `${pick(PRE)}${/^[oa] /.test(s) ? ',' : ''} ${s}`;
	} else if(r < rare + champ){
	  rank = 'champion';
	  aff = rollAffixes(1 + (tier >= 3 ? 1 : 0));
	}
  }
  const R = RANK[rank];
  if(R){ hpM *= R.hp; atkM *= R.atk; xpM *= R.xp; goldM *= R.gold; }
  if(aff.includes('strong')) atkM *= 1.45;
  if(aff.includes('fast')) spdM *= 1.4;
  if(aff.includes('stone')) hpM *= 1.1;

  e.maxHp = Math.max(15, Math.round(b.maxHp * hpM));
  if(!e.dead) e.hp = e.maxHp;
  e.atk = Math.max(4, Math.round(b.atk * atkM));
  e.speed = Number((b.speed * spdM).toFixed(2));
  e.xp = Math.round(b.xp * xpM);
  if(b.gold) e.gold = Math.round(b.gold * goldM);
  e._frenzy = false;
  applyEliteKey(e, rank === 'normal' ? '' : `${rank}|${aff.join(',')}|${rareName}`);
};

/* ---------- aparência (também usada pelo convidado ao sincronizar) ---------- */
function clearFx(e){ (e.eliteFx || []).forEach(o => { if(o.parent) o.parent.remove(o); }); e.eliteFx = []; }
function eliteLabel(title, sub, color){
  const c = document.createElement('canvas'); c.width = 320; c.height = 84;
  const x = c.getContext('2d'); x.textAlign = 'center'; x.lineWidth = 6; x.strokeStyle = '#000';
  x.font = 'bold 30px Georgia, serif'; x.fillStyle = color;
  x.strokeText(title, 160, 34); x.fillText(title, 160, 34);
  if(sub){ x.font = 'bold 21px sans-serif'; x.fillStyle = '#e7dcc4'; x.strokeText(sub, 160, 70); x.fillText(sub, 160, 70); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({map:new THREE.CanvasTexture(c), transparent:true, depthWrite:false}));
  s.scale.set(2.3, .6, 1);
  return s;
}
window.applyEliteKey = function(e, key){
  if(!e.base) e.base = {name:e.name, tag:e.tag, lvl:e.lvl||1};
  clearFx(e);
  e.ek = key || '';
  const [rank, affStr, rareName] = (key || '').split('|');
  e.rank = rank || '';
  e.elite = rank === 'champion' || rank === 'rare';
  e.affix = {};
  (affStr ? affStr.split(',') : []).forEach(k => { if(AFFIX[k]) e.affix[k] = true; });
  const affNames = Object.keys(e.affix).map(k => AFFIX[k].short);
  const R = RANK[rank];

  e.name = rank === 'rare' && rareName ? `${rareName} Nv.${e.base.lvl}` : rank === 'champion' ? `Campeão ${e.base.name}` : e.base.name;
  if(e.boss || isDgBoss(e)) e.tag = affNames.length ? `${e.base.tag || ''} · ${Object.keys(e.affix).map(k=>AFFIX[k].name).join(' · ')}` : e.base.tag;
  if(!R) return;

  // brilho no chão com a cor da elite
  if(e.rig && e.rig.group){
	const aura = glowSprite(R.glow, rank === 'rare' ? 3.4 : 2.6); aura.position.set(0, 0.25, 0);
	e.rig.group.add(aura); e.eliteFx.push(aura);
	const ak = Object.keys(e.affix).find(k => AFFIX[k].glow);
	if(ak){ const g2 = glowSprite(AFFIX[ak].glow, 1.8); g2.position.set(0, 1.4, 0); e.rig.group.add(g2); e.eliteFx.push(g2); }
  }
  // nome e afixos acima da barra de vida
  if(e.bar && e.elite){
	const title = rank === 'rare' ? rareName : `Campeão ${R.label === 'Campeão' ? '' : R.label}`.trim();
	const lbl = eliteLabel(title || R.label, affNames.join(' · '), R.color);
	lbl.position.y = 0.78; e.bar.g.add(lbl); e.eliteFx.push(lbl);
  }
};

/* ---------- efeitos dos afixos em jogo ---------- */
function hurtDirect(dmg, label){
  if(!P || G.over || P.hp <= 0) return;
  dmg = Math.max(1, Math.round(dmg * (1 - (typeof dmgReduction === 'function' ? dmgReduction() : 0))));
  P.hp = Math.max(0, P.hp - dmg);
  floater(P.pos.clone().add(new THREE.Vector3(0,1.8,0)), `${label} -${dmg}`, 'player');
  if(P.hp <= 0) playerDeath();
}
function sameZone(e){ return !!e.inDungeon === !!G.inDungeon; }
function eliteTick(dt){
  if(!P || !G.playing) return;
  P.slowT = Math.max(0, (P.slowT || 0) - dt);
  const auth = authority();
  for(const e of G.enemies){
	if(!e.affix || e.dead || !e.active) continue;
	const a = e.affix;
	const near = sameZone(e) && P.hp > 0 && !G.over;
	const d = near ? hdist(P.pos, e.group.position) : 999;
	// Encantado pelo Fogo: queima quem fica colado
	if(a.fire){
	  if(Math.random() < dt*3) sparks(e.group.position.clone().add(new THREE.Vector3((Math.random()-.5)*1.4, .4, (Math.random()-.5)*1.4)), 0xff6a1a, 2);
	  if(d < 2.4){ e._burnT = (e._burnT || 0) + dt; if(e._burnT > 0.5){ e._burnT = 0; hurtDirect(P.maxHp*0.02, 'Queimando'); } }
	}
	if(a.cold && Math.random() < dt*2) sparks(e.group.position.clone().add(new THREE.Vector3(0,1.2,0)), 0x9fd8ff, 1);
	if(!auth) continue;
	// Extra Rápido: recarrega o ataque mais depressa
	if(a.fast && e.atkCd > 0) e.atkCd = Math.max(0, e.atkCd - dt*0.5);
	// Regenerador: cura quando não apanha há 3s
	if(a.regen && e.hp < e.maxHp && G.time - (e.lastHitT ?? -99) > 3) e.hp = Math.min(e.maxHp, e.hp + e.maxHp*0.025*dt);
	// Frenético: abaixo de 35% de vida fica mais forte e mais rápido
	if(a.frenzy){
	  const fr = e.hp < e.maxHp*0.35;
	  if(fr !== e._frenzy){
		e._frenzy = fr;
		const m = fr ? 1.3 : 1/1.3;
		e.atk = Math.round(e.atk*m); e.speed = Number((e.speed*m).toFixed(2));
		if(fr) floater(e.group.position.clone().add(new THREE.Vector3(0,2.6*e.scale,0)), 'Frenesi!', 'crit');
	  }
	}
	// Teleportador: some e reaparece ao lado do alvo
	if(a.teleport && e.aggro){
	  e._tpT = (e._tpT ?? 4) - dt;
	  if(e._tpT <= 0){
		e._tpT = 5 + Math.random()*3;
		const ts = enemyTargets().filter(t => t.dungeon === !!e.inDungeon);
		const t = ts.find(x => x.id === e.curTarget) || ts[0];
		if(t && !(!e.inDungeon && t.pos.z > 86)){
		  const td = hdist(t.pos, e.group.position);
		  if(td > 6 && td < 32){
			const ang = Math.random()*Math.PI*2;
			const nx = t.pos.x + Math.cos(ang)*2.4, nz = t.pos.z + Math.sin(ang)*2.4;
			if(!wallBetween(t.pos.x, t.pos.z, nx, nz)){
			  sparks(e.group.position.clone().add(new THREE.Vector3(0,1,0)), 0xa78bfa, 14);
			  e.group.position.set(nx, e.inDungeon ? e.group.position.y : terrainH(nx, nz), nz);
			  sparks(e.group.position.clone().add(new THREE.Vector3(0,1,0)), 0xa78bfa, 14);
			}
		  }
		}
	  }
	}
  }
}
for(const fn of ['updateEnemies','updateFollowerEnemies']){
  const orig = window[fn];
  if(typeof orig === 'function') window[fn] = function(dt){ const r = orig.apply(this, arguments); try{ eliteTick(dt); }catch(err){ console.warn('[elite]', err); } return r; };
}

// golpes recebidos: Vampírico cura o inimigo, Gélido deixa o herói lento
const _hurt = window.hurtPlayer;
window.hurtPlayer = function(raw, fromPos){
  const before = P ? P.hp : 0;
  const r = _hurt.apply(this, arguments);
  if(P && fromPos && P.hp < before){
	let src = null, best = 1.0;
	for(const e of G.enemies){ if(!e.affix || e.dead) continue; const dd = hdist(e.group.position, fromPos); if(dd < best){ best = dd; src = e; } }
	if(src){
	  if(src.affix.vampiric && authority()){ src.hp = Math.min(src.maxHp, src.hp + (before - P.hp)*0.6); sparks(src.group.position.clone().add(new THREE.Vector3(0,1.4,0)), 0xb3122e, 8); }
	  if(src.affix.cold){ if(!(P.slowT > 0)) floater(P.pos.clone().add(new THREE.Vector3(0,2.1,0)), 'Congelado', 'info'); P.slowT = 2.2; }
	}
  }
  return r;
};

// golpes dados: Espinhos devolve dano, Raios solta descargas
const _dmg = window.applyDamageToEnemy;
window.applyDamageToEnemy = function(e, dmg, crit, hitPos, fromRemote){
  const r = _dmg.apply(this, arguments);
  if(!fromRemote && e && e.affix && P && sameZone(e)){
	const d = hdist(P.pos, e.group.position);
	if(e.affix.thorns && d < 4.6) hurtDirect(dmg*0.15, 'Espinhos');
	if(e.affix.lightning && Math.random() < 0.35){
	  sparks(e.group.position.clone().add(new THREE.Vector3(0,1.3,0)), 0xa78bfa, 16);
	  if(d < 6) hurtDirect(e.atk*0.35, 'Choque');
	}
  }
  return r;
};

// morte: Encantado pelo Fogo explode; cada abate aumenta a corrupção da região
const _kill = window.killEnemy;
window.killEnemy = function(e, fromRemote){
  const was = e && e.dead;
  const r = _kill.apply(this, arguments);
  if(e && !was && e.dead){
	if(e.affix && e.affix.fire){
	  sparks(e.group.position.clone().add(new THREE.Vector3(0,1,0)), 0xff6a1a, 34);
	  if(P && sameZone(e) && hdist(P.pos, e.group.position) < 4.2) hurtDirect(e.atk*0.9, 'Explosão');
	}
	if(MP.mode !== 'client' && !e.boss && !isDgBoss(e)) addCorruption(1);
  }
  return r;
};

// saque das elites
const _reward = window.grantKillRewards;
window.grantKillRewards = function(e){
  const had = e && e.rewarded;
  const r = _reward.apply(this, arguments);
  if(e && !had && e.rewarded && e.elite){
	const pos = e.group.position.clone().add(new THREE.Vector3(-1, 0, 1));
	if(e.rank === 'rare'){
	  spawnDrop(pos, makeItem(rollLoot((e.lvl||1)+5, true)));
	  toast({name:e.name.replace(/ Nv\.\d+$/,''), rarity:'Legendary', icon:'skull'}, 'Elite Rara derrotada! Saque raro garantido.');
	} else if(Math.random() < 0.6){
	  spawnDrop(pos, makeItem(rollLoot((e.lvl||1)+3, false)));
	}
  }
  return r;
};
})();
