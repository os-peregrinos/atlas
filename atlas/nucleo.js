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
    type:'Feature', id:l.id, geometry:l.geometria, properties:{id:l.id,nome:l.nome}
  }))};
}

export const unidades = {m:1, km:1000, ft:0.3048, mi:1609.344};

export function escala(metros, unidade) {
  const limite = metros / unidades[unidade];
  const ordem = 10 ** Math.floor(Math.log10(limite));
  const valor = [5,2,1].find(n=>n*ordem<=limite)*ordem;
  return {valor, fracao:valor/limite};
}

export function percurso(vertices, raio) {
  return vertices.slice(1).reduce((total,p,i)=>total+distancia(vertices[i],p,raio),0);
}

export function diferenca(antes, depois) {
  const remove = [], add = [], update = [];
  for (const [id,local] of antes) {
    if (local.geometria && !depois.get(id)?.geometria) remove.push(id);
  }
  for (const [id,local] of depois) {
    if (!local.geometria) continue;
    const anterior = antes.get(id);
    if (!anterior?.geometria) add.push(pontos({locais:[local]}).features[0]);
    else if (local.nome !== anterior.nome ||
      local.geometria.coordinates.some((n,i)=>n!==anterior.geometria.coordinates[i])) {
      update.push({id,newGeometry:local.geometria,addOrUpdateProperties:[{key:'nome',value:local.nome}]});
    }
  }
  return {remove,add,update};
}

const normalizar = texto => texto.trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
export function indexar(local) {
  return {local, nome:normalizar(local.nome), alias:normalizar(local.alias || local.nome)};
}

export function buscar(termo, indices) {
  const chave = normalizar(termo);
  const exatos = [], parciais = [];
  if (chave) for (const indice of indices) for (const item of indice) {
    if (item.nome===chave || item.alias===chave) exatos.push(item.local);
    else if (parciais.length<8 && (item.nome.includes(chave) || item.alias.includes(chave))) parciais.push(item.local);
  }
  return exatos.concat(parciais).slice(0,8);
}
