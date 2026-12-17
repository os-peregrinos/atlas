export const toril = {
  id:'toril', nome:'Toril', raio:6396666, projecao:'mercator',
  centro:[-52.321,42.153], zoom:7.45, limites:[[-179.9,-77],[179.9,82]],
  unidade:'km', calendario:'calendaria', fonte:'toril',
  indice:'indice.json', superficie:'superficie.json', estilo:'estiloDeToril',
  cidades:['cidades-pontos','cidades-nomes'],
  camadas:{
    'Terra e costa':['terra'], 'Hidrografia':['lagos','rios'],
    'Relevo':['relevo-regional','nomes-relevo'], 'Vegetação':['vegetacao'],
    'Estradas':['estradas-base','estradas-aproximacao'],
    'Regiões e referências':['regioes','referencias-nomes','referencia-destaque'],
    'Povoações':['cidades-pontos','cidades-nomes'], 'Locais da campanha':['locais-campanha']
  }
};

export function obterMundo(id = toril.id) {
  if (id === toril.id) return toril;
  throw Error('Mundo de destino incompatível.');
}
