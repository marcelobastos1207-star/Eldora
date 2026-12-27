
/* ===== Menu do jogo dentro do menu do personagem (sem tela de pausa) ===== */
(()=>{
const inv=document.getElementById('inv'),abas=inv.querySelector('.iv-tabs'),corpo=document.getElementById('inv-body');
if(!abas||!corpo)return;
const aba=document.createElement('button');
aba.type='button';aba.className='tab';aba.textContent='Menu';abas.appendChild(aba);
const menu=document.createElement('div');menu.id='inv-menu';corpo.after(menu);
const clicar=id=>document.getElementById(id)?.click();
/* Opções e Menu Principal usam a janela antiga só como moldura */
const janela=id=>{G.paused=true;toggleInv(false);$('overlay').hidden=false;clicar(id);};
let capitulos;
for(const [nome,acao] of [
 ['Continuar',()=>toggleInv(false)],
 ['Salvar Jogo',()=>clicar('save-btn')],
 ['Perfil Online',()=>clicar('pause-profile')],
 ['Capítulos',()=>clicar('chap-btn')],
 ['Opções',()=>janela('cfg-btn')],
 ['Semana',()=>clicar('wk-btn')],
 ['Menu Principal',()=>janela('menu-btn')]]){
 const b=document.createElement('button');b.type='button';b.className='btn ghost';b.textContent=nome;
 b.onclick=acao;menu.appendChild(b);
 if(nome==='Capítulos')capitulos=b;
}
function mostrar(){
 capitulos.hidden=mpIsFollower();
 inv.classList.add('menu-on');
 abas.querySelectorAll('.tab').forEach(t=>t.classList.toggle('on',t===aba));
}
abas.addEventListener('click',e=>{
 const t=e.target.closest('.tab');if(!t)return;
 if(t===aba)mostrar();else inv.classList.remove('menu-on');
});
document.getElementById('hero-inventory-btn').addEventListener('click',()=>{
 inv.classList.remove('menu-on');setInvTab('items');
});
/* tudo que abria a tela de pausa agora abre o personagem na aba Menu */
window.openPauseOverlay=function(){
 G.paused=false;G.inSettings=false;
 $('overlay').hidden=true;$('settings-box').hidden=true;
 $('cfg-btn').textContent='Opções';
 toggleInv(true);mostrar();
};
/* ao trocar de capítulo, fecha o menu */
const iniciar=startGame;
window.startGame=function(){
 if(G.invOpen)toggleInv(false);
 inv.classList.remove('menu-on');
 return iniciar.apply(this,arguments);
};
})();
