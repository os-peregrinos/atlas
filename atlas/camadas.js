// Operações cartográficas independentes da origem dos dados.
export function atualizarFeicoes(mapa, id, feicoes) {
  return mapa.getSource(id)?.setData(feicoes);
}

export function definirVisibilidade(mapa, ids, visivel) {
  for (const id of ids) {
    if (mapa.getLayer(id)) mapa.setLayoutProperty(id, 'visibility', visivel ? 'visible' : 'none');
  }
}
