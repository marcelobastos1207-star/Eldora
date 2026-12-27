
/* =================== HORDAS: QUANTIDADE DE INIMIGOS ×1 a ×40 ===================
   Cada inimigo do capítulo ganha (N-1) cópias espalhadas pelo mapa em pontos fixos
   (iguais para todos no multiplayer). Para o celular aguentar, a cópia só ganha corpo
   quando algum jogador chega perto e é desfeita quando todos se afastam. */
(()=>{'use strict';
const NEAR = 58, FAR = 82, MAX_SPAWN_PER_TICK = 5;
let points = [], built = '';
// Multiplicador de inimigos automático: cresce a cada fase (×1 na primeira, até ×40).
function hordeK(){ return Math.min(40, 1 + Math.floor((G.stageIdx||0) * 1.5)); }
function interestPositions(){
  const out = [];
  if(P && G.playing && !G.inDungeon) out.push(P.pos);
  if(MP.mode === 'host') MP.peers.forEach(p => { if(p.rig && p.targetPos.x < 190) out.push(p.rig.group.position); });
  return out;
}
function buildPoints(){
  const lv = curLevel(), k = hordeK();
  built = `${G.stageIdx}:${k}`;
  points = [];
  if(k <= 1) return;
  const r = rng(77001 + G.stageIdx*313 + k);
  const tmpls = lv.enemies.filter(e => !e.boss);
  const zMin = (lv.gateZ || -124) + 10, zMax = 78;
  for(const t of tmpls){
	for(let i=1;i<k;i++){
	  let x, z, tries = 0;
	  do{ x = -106 + r()*212; z = zMin + r()*(zMax - zMin); tries++; }
	  while(tries < 6 && Math.hypot(x, z - (lv.startZ||110)) < 18);
	  points.push({tmpl:t, uid:`${t.uid}_h${i}`, x, z, live:null, deadUntil:0});
	}
  }
}
function despawn(pt){
  const e = pt.live; if(!e) return;
  if(e.dead) pt.deadUntil = G.time + Math.max(0, e.respawnT || 0);
  scene.remove(e.group);
  const i = G.enemies.indexOf(e); if(i >= 0) G.enemies.splice(i, 1);
  pt.live = null;
}
function spawnPoint(pt){
  spawnEnemy(Object.assign({}, pt.tmpl, {uid: pt.uid, x: pt.x, z: pt.z}), false);
  const e = G.enemies[G.enemies.length-1];
  e.horde = true;
  e.active = (e.period === 'both' || e.period === G.lastPeriod);
  e.rig.group.visible = e.active; if(e.bar) e.bar.g.visible = e.active;
  pt.live = e;
}
function tick(){
  if(!P || !G.playing || !G.enemies.length) return;
  if(built !== `${G.stageIdx}:${hordeK()}`){ hordeRebuild(); }
  if(!points.length) return;
  const pos = interestPositions();
  let spawned = 0;
  for(const pt of points){
	if(pt.live && !G.enemies.includes(pt.live)) pt.live = null;   // mundo foi reconstruído
	let d = Infinity; for(const p of pos){ const dd = Math.hypot(p.x-pt.x, p.z-pt.z); if(dd < d) d = dd; }
	if(pt.live){
	  const e = pt.live;
	  if(d > FAR && !e.aggro) despawn(pt);
	} else if(d < NEAR && G.time >= pt.deadUntil && spawned < MAX_SPAWN_PER_TICK){
	  spawnPoint(pt); spawned++;
	}
  }
}
window.hordeRebuild = function(){
  for(const pt of points) despawn(pt);
  buildPoints();
};
// no multiplayer, só manda ao convidado os inimigos perto de alguém
window.hordeSyncWanted = function(e){
  if(!e.horde) return true;
  for(const p of interestPositions()) if(Math.hypot(p.x-e.group.position.x, p.z-e.group.position.z) < FAR + 10) return true;
  return false;
};
// convidado: cria localmente os pontos que o anfitrião está sincronizando
const _sync = window.mpApplyWorldSync;
window.mpApplyWorldSync = function(msg){
  if(msg && Array.isArray(msg.enemies) && points.length){
	for(const se of msg.enemies){
	  if(!/_h\d+$/.test(se.uid) || G.enemies.some(x => x.uid === se.uid)) continue;
	  const pt = points.find(p => p.uid === se.uid);
	  if(pt && !pt.live) spawnPoint(pt);
	}
  }
  return _sync.apply(this, arguments);
};
setInterval(() => { try{ tick(); }catch(e){ console.warn('[horda]', e); } }, 400);
})();
