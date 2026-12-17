// Funções puras compartilhadas pelo site e pelo módulo.
const rad = Math.PI / 180;
export function distancia(a, b, raio) {
  const lat = Math.sin((b[1]-a[1])*rad/2);
  const lon = Math.sin((b[0]-a[0])*rad/2);
  return 2*raio*Math.asin(Math.min(1, Math.sqrt(lat**2 + lon**2*Math.cos(a[1]*rad)*Math.cos(b[1]*rad))));
}

export function deslocamento(centro, leste, norte, raio) {
  return [centro[0]+leste/(raio*Math.cos(centro[1]*rad)*rad), centro[1]+norte/(raio*rad)];
}

export function validarAtlas(atlas) {
  const texto = valor => typeof valor === 'string' && valor.trim() && valor.length <= 250;
  if (atlas?.versao !== 1 || ![atlas.campanha,atlas.mundo,atlas.destino].every(texto)
    || !Array.isArray(atlas.locais) || !atlas.locais.length) throw Error('Contrato cartográfico inválido.');
  const ids = new Set();
  for (const local of atlas.locais) {
    const {id, nome, episodio, data, horario, gravacao, situacao, precisao, geometria, fonte} = local;
    if (![id,nome,data,horario,gravacao,situacao,precisao].every(texto) || ids.has(id)
      || !Number.isSafeInteger(episodio) || episodio < 1) throw Error('Local incompleto ou duplicado: '+id);
    ids.add(id);
    if (geometria === null && precisao === 'indeterminada') continue;
    const ponto = geometria?.coordinates;
    if (precisao === 'indeterminada' || !texto(fonte) || geometria?.type !== 'Point'
      || !Array.isArray(ponto) || ponto.length !== 2 || !ponto.every(Number.isFinite)
      || Math.abs(ponto[0])>180 || Math.abs(ponto[1])>90) throw Error('Posição inválida: '+id);
  }
  return atlas;
}

export function pontos(atlas) {
  return {type:'FeatureCollection', features:atlas.locais.filter(l=>l.geometria).map(l=>({
    type:'Feature', geometry:l.geometria, properties:{id:l.id,nome:l.nome}
  }))};
}
