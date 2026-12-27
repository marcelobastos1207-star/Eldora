
/* ===== Gráficos, clima e respawn na praça ===== */
(()=>{
const TIPOS={
 limpo:{n:'☀ Limpo',fog:1,luz:1,tom:null},
 neblina:{n:'🌫 Neblina',fog:2.1,luz:.9,tom:0x8a969a},
 chuva:{n:'🌧 Chuva',fog:1.35,luz:.78,tom:0x45525e},
 tempestade:{n:'⛈ Tempestade',fog:1.6,luz:.62,tom:0x2a323e},
 neve:{n:'❄ Neve',fog:1.45,luz:1,tom:0x9fb0c0},
 cinzas:{n:'🔥 Cinzas',fog:1.5,luz:.82,tom:0x5a4038}};
/* cada capítulo sorteia de uma lista própria */
const CICLOS=[['limpo','neblina','chuva'],['limpo','chuva','tempestade'],['neblina','cinzas','limpo'],['limpo','neve','neblina'],['neblina','chuva','tempestade']];
const HALF=24,TOP=18,MAX=2200;
const rnd=(a,b)=>a+Math.random()*(b-a);
const seed=new Float32Array(MAX*4);
for(let i=0;i<MAX;i++)seed.set([rnd(-HALF,HALF),rnd(0,TOP),rnd(-HALF,HALF),rnd(.7,1.3)],i*4);
const buf=n=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3).setUsage(THREE.DynamicDrawUsage));return g;};
const chuva=new THREE.LineSegments(buf(MAX*2),new THREE.LineBasicMaterial({color:0xaecbe8,transparent:true,opacity:.45,depthWrite:false}));
const cv=document.createElement('canvas');cv.width=cv.height=32;
const c=cv.getContext('2d'),gr=c.createRadialGradient(16,16,0,16,16,16);
gr.addColorStop(0,'#fff');gr.addColorStop(1,'rgba(255,255,255,0)');c.fillStyle=gr;c.fillRect(0,0,32,32);
const flocos=new THREE.Points(buf(MAX),new THREE.PointsMaterial({map:new THREE.CanvasTexture(cv),size:.22,transparent:true,depthWrite:false}));
for(const o of [chuva,flocos]){o.frustumCulled=false;o.visible=false;scene.add(o);}
const pill=document.createElement('span');pill.className='time-pill';
document.getElementById('time-pill')?.after(pill);
let atual='limpo',resta=0,cap=-1,t=0,raio=8,flash=0,mundo=null;
const tom=new THREE.Color(),sol=moon.position.clone();
scene.add(moon.target);
Object.assign(moon.shadow.camera,{left:-38,right:38,top:38,bottom:-38});
moon.shadow.camera.updateProjectionMatrix();
moon.shadow.normalBias=.03;
rimLight.intensity=.6;
const wrap=v=>((v+HALF)%(2*HALF)+2*HALF)%(2*HALF)-HALF;
function nitidez(){
 const a=Math.min(8,renderer.capabilities.getMaxAnisotropy());
 G.worldGroup.traverse(o=>{for(const m of [].concat(o.material||[])){const x=m.map;
  if(x&&x.image&&x.image.complete!==false&&x.anisotropy<a){x.anisotropy=a;x.needsUpdate=true;}}});
}
function atualiza(dt){
 if(!P)return;
 if(G.worldGroup&&G.worldGroup!==mundo){mundo=G.worldGroup;nitidez();}
 /* sombra concentrada em volta do herói = muito mais definida */
 const sx=Math.round(P.pos.x*2)/2,sz=Math.round(P.pos.z*2)/2;
 moon.target.position.set(sx,0,sz);moon.position.set(sx+sol.x,sol.y,sz+sol.z);
 const i=G.stageIdx||0;
 resta-=dt;
 if(i!==cap||resta<=0){
  const l=CICLOS[i%CICLOS.length],op=i!==cap?[l[0]]:l.filter(k=>k!==atual);
  atual=op[Math.floor(Math.random()*op.length)];cap=i;resta=rnd(90,180);
  pill.textContent=TIPOS[atual].n;
 }
 pill.hidden=!!G.inDungeon;
 chuva.visible=flocos.visible=false;
 if(G.inDungeon)return;
 const w=TIPOS[atual];t+=dt;
 scene.fog.density*=w.fog;hemiLight.intensity*=w.luz;moon.intensity*=w.luz;
 if(w.tom!==null){tom.setHex(w.tom);if(G.isNight)tom.multiplyScalar(.35);scene.fog.color.lerp(tom,.5);scene.background.copy(scene.fog.color);}
 if(atual==='tempestade'){
  raio-=dt;if(raio<=0){raio=rnd(5,14);flash=.35;}
  if(flash>0){flash-=dt;if(!matchMedia('(prefers-reduced-motion:reduce)').matches)hemiLight.intensity+=Math.max(0,flash)*6*(Math.sin(flash*60)>0?1:.3);}
 }
 const n=[600,1300,MAX][CFG.gfx]??1300,px=P.pos.x,py=P.pos.y,pz=P.pos.z;
 if(atual==='chuva'||atual==='tempestade'){
  const a=chuva.geometry.attributes.position.array,forte=atual==='tempestade',vento=forte?5:1.5;
  for(let k=0;k<n;k++){const j=k*4,s=seed[j+3];
   const y=TOP-((seed[j+1]+t*22*s)%TOP);
   const x=px+wrap(seed[j]+t*vento-px),z=pz+wrap(seed[j+2]-pz);
   a.set([x,py+y,z,x-vento*.04,py+y+.75,z],k*6);}
  chuva.geometry.setDrawRange(0,(forte?n:n>>1)*2);
  chuva.geometry.attributes.position.needsUpdate=true;chuva.visible=true;
 }else if(atual==='neve'||atual==='cinzas'){
  const neve=atual==='neve',a=flocos.geometry.attributes.position.array,m=n>>1;
  for(let k=0;k<m;k++){const j=k*4,s=seed[j+3];
   let y=(seed[j+1]+t*(neve?2.2:.8)*s)%TOP;if(neve)y=TOP-y;
   a.set([px+wrap(seed[j]+Math.sin(t*s+k)*1.2-px),py+y,pz+wrap(seed[j+2]+t*.8-pz)],k*3);}
  flocos.material.color.setHex(neve?0xffffff:0xff9a52);
  flocos.material.size=neve?.24:.16;
  flocos.geometry.setDrawRange(0,m);
  flocos.geometry.attributes.position.needsUpdate=true;flocos.visible=true;
 }
}
const antes=updateDayNightCycle;
window.updateDayNightCycle=function(dt,f){antes(dt,f);atualiza(dt);};

/* pilar de luz ao renascer */
const morte=playerDeath;
window.playerDeath=function(){
 const ja=G.dying;morte.apply(this,arguments);
 if(ja||!P)return;
 const m=new THREE.Mesh(new THREE.CylinderGeometry(.9,.9,9,24,1,true),new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:.7,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,depthWrite:false}));
 m.position.copy(P.pos);m.position.y+=4.5;scene.add(m);
 const ini=performance.now();
 (function some(agora){const k=Math.min(1,((agora||ini)-ini)/2800);
  m.material.opacity=.7*(1-k);m.scale.x=m.scale.z=1+k;
  if(k<1)requestAnimationFrame(some);else{scene.remove(m);m.geometry.dispose();m.material.dispose();}})();
};
})();
