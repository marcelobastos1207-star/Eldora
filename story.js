
/* =================== HISTÓRIA: CARTAS DE CAPÍTULO, MEMÓRIAS E FINAIS =================== */
(()=>{'use strict';
const card=document.createElement('div'); card.id='story-card'; document.body.appendChild(card);
const queue=[]; let showing=false, hideT=0;
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function next(){
  if(showing || !queue.length) return;
  const c=queue.shift(); showing=true;
  card.innerHTML=`<div class="sc-eye">${esc(c.eye||'')}</div><div class="sc-title">${esc(c.title||'')}</div><div class="sc-rule"></div>`+
	c.lines.map((l,i)=>`<p class="${/^["“]/.test(l)?'nharz':''}" style="animation-delay:${.35+i*1.5}s">${esc(l)}</p>`).join('')+'<small>toque para continuar</small>';
  void card.offsetWidth; card.classList.add('on');
  clearTimeout(hideT); hideT=setTimeout(close, c.ms || (3200 + c.lines.length*2600));
}
function close(){
  if(!showing) return;
  card.classList.remove('on'); clearTimeout(hideT);
  setTimeout(()=>{ showing=false; next(); }, 750);
}
card.addEventListener('pointerdown', e => { e.stopPropagation(); close(); });
window.storyCard=function(eye,title,lines,ms){ queue.push({eye,title,lines,ms}); next(); };

const st=()=>{ if(!G.story || typeof G.story!=='object') G.story={}; if(!G.story.seen) G.story.seen={}; if(!Array.isArray(G.story.mem)) G.story.mem=[]; return G.story; };
const once=key=>{ const s=st(); if(s.seen[key]) return false; s.seen[key]=1; return true; };
const persist=()=>{ try{ saveGame(true); }catch(e){} };

function chapterIntro(idx){
  if(!P || !G.playing) return;
  if(!once('c'+idx)) return;
  const lv=ensureLevel(idx);
  const intro=CAMPAIGN_INTRO[idx], camp=campaignChapter(idx);
  const lines = intro ? intro.lines : camp ? camp.lines : ['O ciclo foi decidido, mas os ecos das eras continuam vagando.','Novos territórios surgem das cinzas — e com eles, novos guardiões.'];
  storyCard(`${lv.chapter} · ${lv.name}`, lv.storyTitle || lv.name, lines);
  persist();
}
function dungeonIntro(){
  const idx=G.stageIdx, lv=curLevel();
  if(!lv.dungeon || !once('d'+idx)) return;
  const lines = idx===0
	? ['A cicatriz em seu braço queima ao tocar estas pedras.','Alguém acendeu as tochas daqui de baixo — e faz pouco tempo.','No fundo do labirinto, o antigo protetor do cristal ainda monta guarda.']
	: ['As paredes do labirinto pulsam com a corrupção do cristal.',`No fundo, ${lv.dungeon.boss.name} guarda uma Memória Primordial.`];
  storyCard('Masmorra', lv.dungeon.name, lines);
  persist();
}
const BOSS_OUT={
  0:['Vorgrim cai segurando um fragmento do cristal roubado.','"Eu só abri a porta… quem encomendou o roubo ainda dorme no castelo."','O rastro dos Saqueadores da Cinza segue para Kharzun.'],
  1:['Varkhan solta o martelo. Nas ordens dele, um selo real de Eldoria.','"Kaeroth nunca falou comigo. Eu só precisava de um deus para culpar."','Um mapa entre as ordens aponta para a catedral de Solméria.'],
  2:['Valtherion arde no próprio altar.','"A Igreja sabe que sua versão sobre Nharz é incompleta. Sempre soube."','"Você não me derrotou para salvar o mundo, Vaelorian. Derrotou para poder decidir por ele."']
};
window.storyOnKill=function(e){
  if(!P || !G.playing || !e) return;
  const idx=G.stageIdx, lv=curLevel();
  if(e.uid && /_dgboss$/.test(e.uid) && once('m'+idx)){
	const s=st();
	if(idx===0) storyCard('Uma voz que não é sua','Nharz',['O Guardião Corrompido desaba. A escuridão do labirinto se inclina para você.','"Teus antepassados morreram para me manter aqui. Tu morrerás pelo mesmo motivo?"']);
	if(s.mem.length < PRIMORDIAL_MEMORIES.length){
	  const m=PRIMORDIAL_MEMORIES[s.mem.length]; s.mem.push(s.mem.length);
	  storyCard(`Memória Primordial ${s.mem.length}/${PRIMORDIAL_MEMORIES.length}`, m.name, [m.text]);
	  toast({name:m.name, rarity:'Legendary', icon:'aura'}, 'Memória registrada na Crônica (menu Capítulos).');
	} else {
	  storyCard('Documento das Famílias Guardiãs', lv.dungeon.name, ['Entre os restos do guardião, nomes das sete famílias — e de quem cada uma traiu.']);
	}
	persist();
	return;
  }
  if(e.boss && once('b'+idx)){
	const camp=campaignChapter(idx);
	if(camp && camp.final){ setTimeout(endingChoice, 1800); persist(); return; }
	const lines = BOSS_OUT[idx] || (camp && camp.out ? [camp.out] : null);
	if(lines) storyCard(`${lv.chapter} concluído`, e.name.replace(/ Nv\.\d+$/,''), lines);
	persist();
  }
};

const ENDINGS={
  dawn:{t:'O Último Amanhecer', l:['Você reconstrói a prisão de outra maneira — sem sacrifícios escondidos sob o reino.','Nharz volta ao Silêncio. O mundo continua.','Mas toda noite, nos seus sonhos, a mesma pergunta ainda espera resposta.']},
  ash:{t:'O Reino das Cinzas', l:['Você estilhaça os Sete Cristais.','Os deuses perdem a voz. A realidade muda de forma e não volta mais.','Eldoria acorda num mundo que ninguém sabe nomear.']},
  guard:{t:'O Guardião Eterno', l:['Você se senta onde Nharz esteve preso e assume as correntes.','A prisão se mantém — agora sustentada por um Vaelorian.','O ciclo não acabou. Apenas ganhou um novo elo.']},
  free:{t:'A Libertação', l:['As correntes caem. Nharz respira pela primeira vez desde antes do tempo.','"Obrigado. Agora tudo poderá terminar — e, por isso, tudo poderá recomeçar."','A humanidade enfrenta um mundo sem a antiga ordem.']},
  broken:{t:'O Ciclo Quebrado', l:['Com as sete memórias, você entende o que nem os deuses entenderam.','A prisão se desfaz sem que ninguém precise ser sacrificado.','Nharz não é libertado nem preso: é lembrado. E o ciclo, enfim, termina.']}
};
function endingChoice(){
  const s=st(), mem=s.mem.length, need=PRIMORDIAL_MEMORIES.length;
  const pick=id=>{ hideDialog(); s.ending=id; const E=ENDINGS[id];
	storyCard(id==='broken'?'Final secreto':'Final', E.t, E.l, 16000);
	toast({name:`Final: ${E.t}`, rarity:'Legendary', icon:'aura'}, 'A jornada continua Além do Ciclo.');
	persist(); };
  const choices=[
	{label:'Reconstruir a prisão', isTask:true, action:()=>pick('dawn')},
	{label:'Destruir os Sete Cristais', isTask:true, action:()=>pick('ash')},
	{label:'Assumir o lugar de Nharz', isTask:true, action:()=>pick('guard')},
	{label:'Libertar Nharz', isTask:true, action:()=>pick('free')}
  ];
  if(mem>=need) choices.push({label:'Desfazer o ciclo sem sacrifício', isTask:true, action:()=>pick('broken')});
  const hint = mem>=need ? 'As sete memórias ardem juntas na sua marca. Existe outro caminho.' : `Algo ainda falta para enxergar outro caminho… (Memórias Primordiais: ${mem}/${need})`;
  showDialog('Nharz, o Primeiro Vazio', `"Teus antepassados decidiram por medo. E tu, Vaelorian?" ${hint}`, choices);
}
window.storyEndingChoice=endingChoice;

/* ganchos nas funções do jogo */
const _sg=window.startGame;
window.startGame=function(d){
  const r=_sg.apply(this,arguments);
  st();
  setTimeout(()=>chapterIntro(G.stageIdx), d ? 900 : 11800); // novo jogo: depois da introdução
  return r;
};
const _adv=window.advanceToNextStage;
window.advanceToNextStage=function(){ const r=_adv.apply(this,arguments); setTimeout(()=>chapterIntro(G.stageIdx),600); return r; };
const _sync=window.mpApplyWorldSync;
window.mpApplyWorldSync=function(msg){ const before=G.stageIdx; const r=_sync.apply(this,arguments); if(G.stageIdx!==before) setTimeout(()=>chapterIntro(G.stageIdx),600); return r; };
const _ent=window.enterDungeon;
window.enterDungeon=function(){ const was=G.inDungeon; const r=_ent.apply(this,arguments); if(!was && G.inDungeon) setTimeout(dungeonIntro,700); return r; };
const _oc=window.openChapters;
window.openChapters=function(){
  const r=_oc.apply(this,arguments);
  try{
	let mem=[], end=null;
	if(G.playing && G.story){ mem=G.story.mem||[]; end=G.story.ending; }
	else { const d=loadSaveData(); if(d && d.story){ mem=d.story.mem||[]; end=d.story.ending; } }
	const box=document.createElement('div'); box.className='chap-chronicle';
	box.innerHTML='<b>Crônica · Memórias Primordiais '+mem.length+'/'+PRIMORDIAL_MEMORIES.length+'</b>'+
	  PRIMORDIAL_MEMORIES.map((m,i)=>i<mem.length?`<div><em>${esc(m.name)}.</em> ${esc(m.text)}</div>`:`<div class="locked">— Memória não encontrada (derrote guardiões de masmorra)</div>`).join('')+
	  (end&&ENDINGS[end]?`<div><em>Final alcançado:</em> ${esc(ENDINGS[end].t)}</div>`:'');
	$('chap-list').appendChild(box);
  }catch(e){}
  return r;
};
})();
