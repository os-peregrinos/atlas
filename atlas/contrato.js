const ponto = p=>Array.isArray(p) && p.length===2 && p.every(Number.isFinite) && Math.abs(p[0])<=180 && Math.abs(p[1])<=90;
const linha = l=>Array.isArray(l) && l.length>=2 && l.every(ponto);
const anel = l=>linha(l) && l.length>=4 && l[0].every((n,i)=>n===l.at(-1)[i]);
const formatos = {Point:ponto,LineString:linha,Polygon:p=>Array.isArray(p) && p.length>0 && p.every(anel)};

// O produtor filtra permissões antes de serializar. O motor rejeita mistura de perspectivas.
export function validarCena(cena, origem) {
  if (cena?.versao!==1 || !cena.campanha || !cena.perspectiva || !cena.mundo ||
    !Number.isSafeInteger(cena.revisao) || cena.revisao<0 ||
    cena.dados?.type!=='FeatureCollection' || !Array.isArray(cena.dados.features)) throw Error('Cena cartográfica incompleta.');
  if (origem && (['campanha','mundo','perspectiva'].some(c=>cena[c]!==origem[c]) || cena.revisao<=origem.revisao))
    throw Error('Origem ou revisão incompatível.');
  const ids = new Set();
  for (const {id,type,geometry,properties:p} of cena.dados.features) {
    if (type!=='Feature' || typeof id!=='string' || !id || ids.has(id) || !p?.tipo || !p.precisao ||
      !['publica',cena.perspectiva].includes(p.visibilidade) || !Number.isInteger(p.pavimento ?? 0) ||
      (geometry===null ? p.precisao!=='desconhecida' : !p.fonte || !Object.hasOwn(formatos,geometry.type) ||
        !formatos[geometry.type](geometry.coordinates))) throw Error('Feição inválida ou sem permissão.');
    ids.add(id);
  }
  return cena;
}


export function validarEntidades(colecao,campanha,mundo) {
  validarCena({versao:1,campanha,mundo,revisao:0,perspectiva:'publica',dados:colecao});
  const campos = new Set(['nome','tipo','precisao','fonte','pavimento','visibilidade','estado','dimensoes','escala','referencia','inicio','fim']);
  for (const f of colecao.features) {
    if (Object.keys(f).some(c=>!['type','id','geometry','properties'].includes(c)) ||
        Object.keys(f.properties).some(c=>!campos.has(c)) ||
        Object.values(f.properties).some(v=>typeof v!=='string' && !Number.isFinite(v)) ||
        (f.geometry && Object.keys(f.geometry).some(c=>!['type','coordinates'].includes(c))))
      throw Error('Campo indevido nas entidades públicas.');
  }
  return {type:colecao.type,features:colecao.features};
}
