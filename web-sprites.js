
/* =================== SPRITES DA INTERNET (Dungeon Crawl Stone Soup) ===================
   Cada chave tem uma lista de caminhos; o primeiro que carregar vale.
   Se nenhum carregar (ou sem internet), o jogo mantém o visual original.
   Para trocar uma imagem, ponha uma URL completa no começo da lista. */
(()=>{
const BASES=[
  'https://raw.githubusercontent.com/tmhedberg/dcss-ehe/master/crawl-ref/source/rltiles/',
  'https://raw.githubusercontent.com/crawl/crawl/master/crawl-ref/source/rltiles/'
];
const L=s=>s.split(' ').map(p=>p+'.png');

const MOBS={
  minotaur:L('mon/minotaur mon/unique/minos'),
  centaur:L('mon/centaur mon/humanoids/centaur mon/centaur_warrior UNUSED/monsters/centaur_paladin'),
  satyr:L('mon/satyr mon/humanoids/satyr mon/faun'),
  harpy:L('mon/harpy mon/animals/harpy'),
  griffin:L('mon/animals/griffon mon/griffon UNUSED/monsters/griffon'),
  gorgon:L('mon/unique/medusa mon/medusa mon/naga mon/guardian_serpent'),
  cerberus:L('mon/animals/hell_hound mon/hell_hound mon/animals/wolf'),
  cyclops:L('mon/cyclops mon/humanoids/giants/cyclops'),
  hydra:L('mon/dragons/hydra5 mon/hydra5 mon/animals/hydra5 mon/dragons/hydra3'),
  boss:L('mon/unique/antaeus mon/unique/boris mon/unique/sigmund mon/unique/khufu')
};
// animais sem sprite equivalente (cervo, coelho, cabra, galinha) continuam em 3D
const ANIMALS={
  wolf:L('mon/animals/wolf mon/wolf'), boar:L('mon/animals/hog mon/hog'),
  pig:L('mon/animals/hog mon/hog'), cow:L('mon/animals/yak mon/yak')
};

const W='item/weapon/', A='item/armour/', U='UNUSED/armour/';
const KIND={
  sword:[W+'long_sword1',W+'long_sword2',W+'falchion1'],
  dagger:[W+'dagger',W+'dagger2',W+'dagger3'],
  hammer:[W+'hammer1',W+'mace1',W+'hammer2'],
  axe:[W+'battle_axe1',W+'battle_axe2',W+'battle_axe3'],
  greatsword:[W+'greatsword1',W+'greatsword2',W+'halberd1'],
  bow:[W+'ranged/longbow1',W+'ranged/longbow',W+'longbow'],
  staff:['item/staff/staff00',W+'staff',W+'quarterstaff'],
  ranged_staff:['item/staff/staff01',W+'staff',W+'quarterstaff']
};
const SLOT={
  helm:[A+'headgear/helmet1',A+'headgear/helmet2',U+'cap1',U+'crested_helmet'],
  armor:[A+'leather_armour1',A+'chain_mail1',A+'plate1'],
  shield:[A+'shields/buckler1',A+'shields/kite_shield1',A+'buckler1',U+'shield2'],
  gloves:[A+'glove1',U+'glove4',U+'gauntlet1'],
  boots:[A+'boots1_brown',A+'boots2_jackboots'],
  ring:['item/ring/gold','item/ring/silver','item/ring/ruby'],
  amulet:['item/amulet/celtic_red','item/amulet/bone_gray','item/amulet/stone1_green'],
  belt:[]
};
const BY_ID={
  w_halberd:W+'halberd1', w_twin_dagger:W+'dagger3', w_shadow:W+'dagger2',
  a_tunic:A+'robe1', a_studded:A+'leather_armour2', a_chain:A+'chain_mail1', a_knight:A+'plate1',
  a_scale:A+'elven_scalemail', a_aegis:A+'crystal_plate', a_seraph:A+'plate3',
  a_dragon_scale:A+'elven_scalemail2', a_titan:A+'plate2',
  g_gauntlet:U+'gauntlet1', g_titan:U+'gauntlet1',
  bt_sandals:A+'boots1_brown', bt_leather:A+'boots3_stripe', bt_iron:U+'boots_iron2',
  bt_wind:A+'boots4_green', bt_void:A+'boots2_jackboots',
  r_copper:'item/ring/copper', r_silver:'item/ring/silver', r_ember:'item/ring/ruby',
  am_jade:'item/amulet/stone1_green', am_blood:'item/amulet/celtic_red', am_bone:'item/amulet/bone_gray',
  c_potion:'item/potion/ruby', c_great_pot:'item/potion/magenta', c_ambrosia:'item/potion/brilliant_blue',
  c_ironbrew:'item/potion/dark', c_water:'item/potion/clear', c_whet:'item/misc/misc_stone',
  c_bread:'item/food/bread_ration', c_ration:'item/food/ration'
};
function itemList(it){
  const id=it.id, first=BY_ID[id];
  let pool;
  if(it.slot==='consumable'){
    pool=/meat|raw|cooked/.test(id) ? ['item/food/meat_ration','item/food/chunk','item/food/sausage']
       : /bread|ration/.test(id) ? ['item/food/bread_ration','item/food/meat_ration']
       : ['item/potion/brown','item/potion/emerald','item/potion/cyan','item/potion/yellow'];
  } else if(it.slot==='weapon'){
    // variação estável por item
    const g=KIND[it.kind]||KIND.sword, n=[...id].reduce((a,c)=>a+c.charCodeAt(0),0)%g.length;
    pool=g.slice(n).concat(g.slice(0,n));
  } else pool=SLOT[it.slot]||[];
  return (first?[first,...pool]:pool).map(p=>p+'.png');
}

const FX={
  fire:L('gui/spells/fire/fireball effect/flame0 effect/flame1 effect/cloud_fire1'),
  impact:L('gui/spells/earth/stone_arrow effect/stone_arrow0 effect/rock0 item/weapon/hammer1'),
  blade:L('item/weapon/dagger'),
  arrow:L('effect/arrow0 item/missile/arrow1 gui/spells/poison/poison_arrow'),
  holy:L('effect/bolt07 effect/sanctuary effect/halo gui/spells/necromancy/regeneration'),
  poison:L('effect/cloud_poison1 effect/cloud_poison0 gui/spells/poison/mephitic_cloud'),
  dark:L('effect/cloud_black_smoke effect/cloud_neg1 effect/cloud_grey_smoke'),
  magic:L('gui/spells/conjuration/magic_dart effect/magic_dart0 effect/bolt01')
};
const FX_OF={eruption:'fire',burn:'fire',phoenix:'fire',frenzy:'fire',
  slam:'impact',charge:'impact',turret:'impact',
  knives:'blade',execute:'blade',bleed:'blade',
  rain:'arrow',snipe:'arrow',mark:'arrow',spear:'arrow',
  smite:'holy',healburst:'holy',aura:'holy',bastion:'holy',wall:'holy',guard:'holy',resist:'holy',ritual:'holy',dodgeheal:'holy',
  poison:'poison',smoke:'poison',veil:'dark',void:'dark',gravity:'dark',comet:'magic',prism:'magic'};

/* ---------- carregamento ---------- */
const loader=new THREE.TextureLoader(), cache={}, missing=new Set();
let total=0, ok=0, pending=0, timer=0;
function report(){
  clearTimeout(timer);
  timer=setTimeout(()=>{
    if(pending) return;
    let el=document.getElementById('spr-report');
    if(!el){ el=document.createElement('div'); el.id='spr-report';
      el.style.cssText='position:fixed;left:8px;bottom:8px;z-index:9999;background:#000b;color:#e9d8a6;font:12px sans-serif;padding:6px 10px;border-radius:6px;pointer-events:none';
      document.body.appendChild(el); }
    el.textContent=`Sprites: ${ok} de ${total} carregados`; el.hidden=false;
    clearTimeout(el._t); el._t=setTimeout(()=>el.hidden=true,6000);
    if(missing.size) console.warn('Sprites não encontrados:',[...missing].join(', '));
  },800);
}
// devolve {url,tex} quando pronto; null enquanto carrega ou se falhou
function get(key,list){
  let c=cache[key];
  if(c) return c.tex?c:null;
  c=cache[key]={tex:null,url:null};
  if(!list.length) return null;
  const urls=[];
  for(const p of list) for(const b of BASES) urls.push(/^(https?:|data:)/.test(p)?p:b+p);
  total++; pending++;
  let i=0;
  (function next(){
    if(i>=urls.length){ pending--; missing.add(key); report(); return; }
    const url=urls[i++];
    loader.load(url,t=>{
      t.magFilter=THREE.NearestFilter; t.minFilter=THREE.NearestFilter; t.generateMipmaps=false;
      c.tex=t; c.url=url; ok++; pending--; onReady(key,url); report();
    },undefined,next);
  })();
  return null;
}
function onReady(key,url){
  if(key.startsWith('item:')){ (window.ITEM_ART=window.ITEM_ART||{})[key.slice(5)]=url; }
}
function makeSprite(tex,w,h,y){
  const s=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,alphaTest:.3,toneMapped:false}));
  s.center.set(.5,0); s.scale.set(w,h,1); s.position.y=y; s.userData.web=true;
  return s;
}

/* ---------- mobs, animais e drops ---------- */
function mobs(){
  for(const e of G.enemies){
    const rg=e.rig&&e.rig.group; if(!rg||!MOBS[e.type]) continue;
    const a=get('mob:'+e.type,MOBS[e.type]); if(!a) continue;
    let s=e._web;
    if(!s){ s=e._web=makeSprite(a.tex,2.5,2.5,0); rg.add(s); }
    // esconde o modelo 3D, mantendo auras de Campeão/Raro
    for(const ch of rg.children) if(!ch.userData.web && !ch.isSprite && !(e.eliteFx||[]).includes(ch)) ch.visible=false;
    const hit=e.hitFlash>0, wind=e.wind>0?1.12:1, bob=Math.sin(G.time*3+(e.phase||0))*.04;
    s.material.color.setHex(hit?0xff5555:e.wind>0?0xffd0a0:0xffffff);
    s.scale.set(2.5*wind,2.5*wind+bob,1);
  }
  for(const w of G.wildlife||[]){
    if(!ANIMALS[w.species]) continue;
    const a=get('ani:'+w.species,ANIMALS[w.species]); if(!a) continue;
    if(!w._web){
      const size=w.species==='cow'?1.8:w.species==='pig'?1.1:1.4;
      for(const ch of w.group.children) ch.visible=false;
      w._web=makeSprite(a.tex,size,size,0); w.group.add(w._web);
    }
    w._web.material.color.setHex(w.hitFlash>0?0xff5555:0xffffff);
  }
}
function drops(){
  for(const d of G.drops){
    if(d._web) continue;
    const a=get('item:'+d.item.id,itemList(d.item)); if(!a) continue;
    d._web=makeSprite(a.tex,.85,.85,-.35); d.group.add(d._web); d.orb.visible=false;
  }
}

/* ---------- ícones: equipamentos, consumíveis, avisos e loja ---------- */
const img=url=>`<img class="iv-art web-ico" src="${url}" alt="" draggable="false">`;
function hudIcons(){
  if(typeof P==='undefined'||!P||!P.equip) return;
  for(const it of [...Object.values(P.equip),...(P.bag||[])]) if(it) get('item:'+it.id,itemList(it));
  for(const slot of ['weapon','shield','armor']){
    const el=document.getElementById('ico-'+slot), it=P.equip[slot];
    const url=it&&window.ITEM_ART&&window.ITEM_ART[it.id];
    if(el&&url&&!el.querySelector(`img[src="${url}"]`)) el.innerHTML=img(url);
  }
}
const _toast=window.toast;
window.toast=function(item,sub){
  const r=_toast.apply(this,arguments);
  const url=item&&item.id&&window.ITEM_ART&&window.ITEM_ART[item.id];
  const box=document.getElementById('toasts');
  if(url&&box&&box.lastElementChild){ const ti=box.lastElementChild.querySelector('.ti'); if(ti) ti.innerHTML=img(url); }
  return r;
};
function shopIcons(){
  document.querySelectorAll('#shop-sell-list .shop-row, [data-buy]').forEach(n=>{
    const row=n.closest('.shop-row'); if(!row||row.querySelector('.web-ico')) return;
    let id=n.dataset.buy;
    if(!id){ const nm=row.querySelector('.nm'); const it=nm&&(P.bag||[]).find(x=>nm.textContent.startsWith(x.name)); id=it&&it.id; }
    const url=id&&window.ITEM_ART&&window.ITEM_ART[id], ico=row.querySelector('.ico');
    if(url&&ico) ico.innerHTML=img(url);
  });
}
const css=document.createElement('style');
css.textContent='.web-ico,.iv-art{image-rendering:pixelated}.web-ico{width:100%;height:100%;object-fit:contain}';
document.head.appendChild(css);

/* ---------- ataques especiais ---------- */
const live=[];
function addFx(tex,from,to,life,size){
  if(live.length>=40) return;
  const s=makeSprite(tex,size,size,0); s.center.set(.5,.5); s.material.depthWrite=false;
  s.position.copy(from); scene.add(s); live.push({s,from:from.clone(),to:to.clone(),t:0,life,size});
}
const _vfx=window.spawnAbilityVFX;
window.spawnAbilityVFX=function(type,pos,targets=[]){
  _vfx.apply(this,arguments);
  const fam=FX_OF[type]||'magic', a=get('fx:'+fam,FX[fam]); if(!a) return;
  const at=(v,y)=>v.clone().add(new THREE.Vector3(0,y,0));
  const ts=targets.filter(e=>e&&e.group).slice(0,5);
  if(['blade','arrow','magic','impact','fire'].includes(fam) && ts.length){
    ts.forEach(e=>{
      const from=fam==='arrow'||type==='comet' ? at(e.group.position,5) : at(pos,1.1);
      addFx(a.tex,from,at(e.group.position,1.1),.45,1.2);
    });
  } else {
    for(let i=0;i<6;i++){
      const ang=i/6*Math.PI*2, p=at(pos,.6).add(new THREE.Vector3(Math.cos(ang)*1.4,0,Math.sin(ang)*1.4));
      addFx(a.tex,p,at(p,1.5),.8,.9);
    }
  }
};
function effects(dt){
  for(let i=live.length-1;i>=0;i--){
    const f=live[i]; f.t+=dt;
    const k=f.t/f.life;
    if(k>=1){ scene.remove(f.s); f.s.material.dispose(); live.splice(i,1); continue; }
    f.s.position.lerpVectors(f.from,f.to,k);
    f.s.scale.setScalar(f.size*(1+k*.4)); f.s.material.opacity=1-k*k;
  }
}

/* ---------- pré-carrega tudo e atualiza a cada quadro ---------- */
for(const k in MOBS) get('mob:'+k,MOBS[k]);
for(const k in ANIMALS) get('ani:'+k,ANIMALS[k]);
for(const k in FX) get('fx:'+k,FX[k]);
for(const id in ITEMS) get('item:'+id,itemList({id,...ITEMS[id]}));
let last=performance.now();
(function frame(now){
  requestAnimationFrame(frame);
  const dt=Math.min(.05,Math.max(0,(now-last)/1000||0)); last=now||last;
  try{ mobs(); drops(); hudIcons(); shopIcons(); if(!G.paused) effects(dt); }
  catch(err){ if(!frame.warned){ frame.warned=true; console.warn('[sprites]',err); } }
})(last);
})();
