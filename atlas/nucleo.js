import { validarEntidades } from './contrato.js';
// Funções puras compartilhadas pelo site e pelo módulo.
export const RAD = Math.PI / 180;
const rad = RAD;
export const PES = 0.3048, PES_POR_MILHA = 5280;
export function distancia(a, b, raio) {
  const lat = Math.sin((b[1]-a[1])*rad/2);
  const lon = Math.sin((b[0]-a[0])*rad/2);
  return 2*raio*Math.asin(Math.min(1, Math.sqrt(lat**2 + lon**2*Math.cos(a[1]*rad)*Math.cos(b[1]*rad))));
}

export function deslocamento(centro, leste, norte, raio) {
  return [centro[0]+leste/(raio*Math.cos(centro[1]*rad)*rad), centro[1]+norte/(raio*rad)];
}

// Plano local em pés (x a leste, y ao sul, como as pranchas) em torno de uma origem.
export function planoLocal(origem, raio) {
  const k = Math.cos(origem[1]*RAD);
  return {
    paraPlano: p=>[(p[0]-origem[0])*RAD*raio*k/PES, -(p[1]-origem[1])*RAD*raio/PES],
    paraMapa: p=>[origem[0]+p[0]*PES/(raio*k*RAD), origem[1]-p[1]*PES/(raio*RAD)]
  };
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
  if (atlas.entidades!==undefined) validarEntidades(atlas.entidades,atlas.campanha,atlas.mundo);
  return atlas;
}

export function pontos(atlas) {
  return {type:'FeatureCollection', features:atlas.locais.filter(l=>l.geometria).map(l=>({
    type:'Feature', id:l.id, geometry:l.geometria, properties:{id:l.id,nome:l.nome}
  }))};
}

export const unidades = {m:1, km:1000, ft:PES, mi:PES*PES_POR_MILHA};

export function escala(metros, unidade) {
  const limite = metros / unidades[unidade];
  const ordem = 10 ** Math.floor(Math.log10(limite));
  const valor = [5,2,1].find(n=>n*ordem<=limite)*ordem;
  return {valor, fracao:valor/limite};
}

export function percurso(vertices, raio) {
  return vertices.slice(1).reduce((total,p,i)=>total+distancia(vertices[i],p,raio),0);
}

const normalizar = texto => texto.trim().normalize('NFD').replace(/\p{M}/gu,'').replace(/[’‘]/g,"'").toLowerCase();
export function indexar(local) {
  return {local, nome:normalizar(local.nome), aliases:(local.aliases ?? [local.alias || local.nome]).map(normalizar)};
}

export function buscar(termo, indices) {
  const chave = normalizar(termo);
  const exatos = [], parciais = [];
  if (chave) for (const indice of indices) for (const item of indice) {
    if (item.nome===chave || item.aliases.includes(chave)) exatos.push(item.local);
    else if (parciais.length<8 && (item.nome.includes(chave) || item.aliases.some(a=>a.includes(chave)))) parciais.push(item.local);
  }
  return exatos.concat(parciais).slice(0,8);
}
