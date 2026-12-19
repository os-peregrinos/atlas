export const toril = {
  id:'toril', nome:'Toril', raio:6396666, projecao:'mercator',
  centro:[-52.321,42.153], zoom:7.45, limites:[[-179.9,-77],[179.9,82]],
  unidade:'mi', calendario:'calendaria', fonte:'toril',
  indice:'indice.json',
  cidades:['cidades-pontos','cidades-nomes'],
  camadas:{
    'Terra e costa':['terra','onda-costa-1','onda-costa-2','onda-costa-3','onda-costa-4','onda-costa-5','onda-costa-6'], 'Hidrografia':['lagos','ondas-lagos-1','ondas-lagos-2','ondas-lagos-3','ondas-lagos-4','margens-lagos','margens-rios','rios'],
    'Relevo':['relevo-regional','nomes-relevo','relevo-avistado'], 'Vegetação':['vegetacao','padroes-vegetacao'],
    'Estradas':['estradas-base','estradas-aproximacao'],
    'Regiões e referências':['regioes','referencias-nomes','referencia-destaque'],
    'Povoações':['cidades-pontos','cidades-nomes'], 'Locais da campanha':['locais-campanha','marcos','marcos-nomes','pontos-vila','nomes-vila','cavernas','monolitos','area-observada'],
    'Rotas':['rotas-referencia','rotas-jogadas','rotas-trilhas','rotas-fora-de-via','rotas-reconstruidas','passos-pontos','passos-nomes','lacunas-pontos','lacunas-sinais'],
    'Personagens':['grupo-pontos','grupo-nomes'],
    'Terrenos':['terrenos-vila','margens-terrenos-vila','manchas-vila','tracos-vila'],
    'Construções':['juntas-paredes-vila','telhados-vila','fiadas-vila','tinta-telhados-vila','cantos-paredes-vila','mouroes-fincados-vila','tinta-muros-vila','muros-vila','juntas-muros-vila','sombra-edificios-vila','silhuetas-vila','aguas-sombra-vila','tinta-edificios-vila','cumeeiras-vila','patios-vila','clareiras-vila','tinta-areas-vila','cercas-vila','mouroes-vila'],
    'Colinas':['colinas-vila','topo-colinas-vila','relevo-vila','bordas-colinas-vila','hachuras-colinas-vila','sombra-barrancos-vila','barrancos-vila','facetas-barrancos-vila','hachuras-barrancos-vila','bordas-barrancos-vila','manchas-barrancos-vila','tracos-barrancos-vila','taludes-vila','hachuras-taludes-vila'],
    'Caminhos locais':['margens-trilhas-vila','tracos-vias-vila','tracos-patios-vila','estradas-vila','trilhas-vila','tinta-patios-vila','tinta-vias-vila','margens-viarias-vila','ligacoes-viarias-vila'],
    'Vegetação local':['chao-mata-vila','leiras-vila','sombra-plantas-vila','plantas-vila','tinta-mata-vila','mata-vila','sombra-copas-vila','tinta-copas-vila','copas-vila','luz-copas-vila','grama-vila','lavouras-vila','sulcos-vila','divisas-lavouras-vila']
  }
};

export function obterMundo(id = toril.id) {
  if (id === toril.id) return toril;
  throw Error('Mundo de destino incompatível.');
}
