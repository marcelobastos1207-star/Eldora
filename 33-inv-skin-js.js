
(()=>{
  const h=document.getElementById('iv-help'), i=document.getElementById('iv-info');
  if(h) h.addEventListener('click',()=>toast({name:'Inventário',rarity:'Rare',icon:'bag'},'Toque num item para ver detalhes. Equipar troca a peça; Desmontar dá fragmentos e ouro; Vender dá metade do preço.'));
  if(i) i.addEventListener('click',()=>toast({name:'Fragmentos',rarity:'Rare',icon:'aura'},'Fragmentos vêm de equipamentos desmontados. Raridades maiores rendem mais.'));
})();
