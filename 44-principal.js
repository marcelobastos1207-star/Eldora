
/* ===== Arquimago de Safira: versão feminina ===== */
(()=>{
let escolha=false;
try{escolha=localStorage.getItem('eldora_arquimaga')==='1';}catch(e){}
window.escolhaFem=()=>escolha;
CLASS_SPRITES.mage.archmage_f=window.ARCHMAGE_F_PORTRAIT;
const antes=renderModelPicker;
window.renderModelPicker=function(){
 antes();
 if(selectedClass!=='mage'||getClassModel('mage').id!=='archmage')return;
 const linha=document.createElement('div');linha.style.cssText='display:flex;gap:8px;grid-column:1/-1';
 for(const [nome,f] of [['Masculino',false],['Feminino',true]]){
  const b=document.createElement('button');b.type='button';b.className='model-btn'+(escolha===f?' sel':'');
  b.style.flex='1';b.textContent=nome;b.setAttribute('aria-pressed',escolha===f);
  b.onclick=()=>{escolha=f;try{localStorage.setItem('eldora_arquimaga',f?'1':'0');}catch(e){}
   renderModelPicker();syncMenuPreviewModel();};
  linha.appendChild(b);
 }
 document.getElementById('model-choices').prepend(linha);
};
})();
