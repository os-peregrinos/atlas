// Arte única do Atlas: o mesmo desenho da aventura solo. As camadas (cores, sombras, zooms) vêm de
// dados/estilo.js, gerado do projeto web por preparar.mjs; aqui ficam só as formas e a paleta.
// A origem de cada trecho está no projeto web (toril-geografia.ts e cartografia.ts); preparar.mjs
// confere as impressões abaixo e avisa quando a origem mudar, para o desenho não divergir.
export const ORIGEM_WEB = {contornoDeCopa:'7efc032baa5a2ce5b385370b3fc1f431f7adbd12', coresAtlas:['#ffbf75', '#ff907e', '#9fbaff', '#eca6e9', '#80deaf']};
export const CORES_ATLAS = ORIGEM_WEB.coresAtlas;

const PES = 0.3048, RAD = Math.PI / 180;

// Plano local em pés (x leste, y sul, como as pranchas) em torno de uma origem.
function plano(origem, raio) {
  const k = Math.cos(origem[1] * RAD);
  return {
    paraPlano: p => [(p[0] - origem[0]) * RAD * raio * k / PES, -(p[1] - origem[1]) * RAD * raio / PES],
    paraMapa: p => [origem[0] + p[0] * PES / (raio * k * RAD), origem[1] - p[1] * PES / (raio * RAD)]
  };
}

export function contornoDeCopa(centro, raio, proporcao = 1) {
  const [x, y] = centro, fase = x + y;
  return Array.from({length: 24}, (_, i) => {
    const a = i * Math.PI / 12, r = raio * proporcao * (1 + .07 * Math.cos(5 * a + fase) + .045 * Math.sin(3 * a - fase));
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
}

export function silhueta(pontos, tipo, extras = {}) {
  const inicio = pontos[0], fim = pontos.at(-1);
  const anel = inicio[0] === fim[0] && inicio[1] === fim[1] ? pontos : [...pontos, inicio];
  return {type: 'Feature', geometry: {type: 'Polygon', coordinates: [anel]}, properties: {tipo, ...extras}};
}
const caminho = (coordinates, properties) => ({type: 'Feature', geometry: {type: 'LineString', coordinates}, properties});

// Faixa da estrada ou do caminho: contorno a meia largura (em pés) de cada lado do eixo.
export function faixa(eixo, meia, raio) {
  const {paraPlano, paraMapa} = plano(eixo[0], raio), p = eixo.map(paraPlano);
  const lado = (sinal) => p.map((q, i) => {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    return paraMapa([q[0] - sinal * dy / d * meia, q[1] + sinal * dx / d * meia]);
  });
  return [...lado(1), ...lado(-1).reverse()];
}

// Cumeeira: eixo maior do retângulo da construção.
function cumeeira(anel) {
  const v = anel.slice(0, -1);
  if (v.length !== 4) return null;
  const d = i => Math.hypot(v[(i + 1) % 4][0] - v[i][0], v[(i + 1) % 4][1] - v[i][1]);
  const k = d(0) >= d(1) ? 1 : 0; // lados curtos: (k, k+1) e (k+2, k+3)
  const meio = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  return [meio(v[k], v[(k + 1) % 4]), meio(v[(k + 2) % 4], v[(k + 3) % 4])];
}

export function suavizarLinha(pontos) {
  if (pontos.length < 3) return pontos;
  return [pontos[0], ...pontos.slice(1).flatMap((b, i) => {
    const a = pontos[i], interpolar = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    return [interpolar(.18), interpolar(.82)];
  }), pontos.at(-1)];
}

const tipoDeArea = {edificacao: 'edificacao', pasto: 'clareira', lavoura: 'lavoura', lagoa: 'lagoa', clareira: 'clareira', colina: 'colina', patio: 'patio'};
const meiaLargura = {estrada: 6, trilha: 2.5};

const centroDe = anel => { const v = anel.slice(0, -1); return [v.reduce((t, p) => t + p[0], 0) / v.length, v.reduce((t, p) => t + p[1], 0) / v.length]; };
// Pontos que representam cada elemento na vista dos personagens: o cenário aparece quando algum deles entra no alcance.
export function itensDoMapa(mapa) {
  const itens = [];
  for (const a of mapa.areas ?? []) itens.push({tipo: 'area', item: a, visao: a.visao_pes, pontos: [centroDe(a.poligono), ...a.poligono.slice(0, -1)]});
  for (const l of mapa.linhas ?? []) itens.push({tipo: 'linha', item: l, visao: l.visao_pes, pontos: l.caminho.filter((_, i) => i % Math.max(1, Math.floor(l.caminho.length / 8)) === 0)});
  for (const a of mapa.arvores ?? []) itens.push({tipo: 'arvore', item: a, visao: a.visao_pes, pontos: [a.ponto]});
  return itens;
}

// Feições da fonte "vila" do estilo: o mesmo vocabulário (edificacao, colina, relevo, cerca, cumeeira, copa, luz-copa,
// clareira, estrada, trilha, faixa-estrada, faixa-caminho) que a aventura solo usa. `quando` dá o minuto em que
// cada item é visto (propriedade q); sem ele, tudo aparece desde o início.
export function feicoesDaCampanha(mapa, raio, quando = () => 0) {
  const feicoes = [], base = mapa.arvores?.length ? plano(mapa.arvores[0].ponto, raio) : null;
  const info = (a, q) => ({nome: a.nome, registro_id: a.registro_id ?? null, qualidade: a.qualidade, base: a.base ?? '', q});
  for (const entrada of itensDoMapa(mapa)) {
    const {item, tipo: natureza} = entrada, q = quando(entrada);
    if (natureza === 'area' && item.tipo === 'floresta') {
      // Massa fechada de árvores: uma silhueta de copa contínua, com manchas de luz, sem copas individuais.
      // O preenchimento usa a tinta de copa do estilo; só o contorno externo é traçado, sem emendas entre as faixas.
      feicoes.push(silhueta(item.poligono, 'massa', {...info(item, q), id: item.id}));
      for (const luz of item.luz ?? []) feicoes.push(silhueta(luz, 'luz-copa', {q}));
      for (const borda of item.borda ?? []) feicoes.push(caminho(borda, {tipo: 'borda-massa', q}));
    } else if (natureza === 'area') {
      const tipo = tipoDeArea[item.tipo] ?? 'clareira';
      const borda = tipo === 'colina' ? suavizarLinha([...item.poligono.slice(0, -1), item.poligono[0]]) : item.poligono;
      feicoes.push(silhueta(borda, tipo, {...info(item, q), id: item.id, ...(tipo === 'edificacao' && item.cobertura ? {cobertura: item.cobertura} : {})}));
      if (tipo === 'edificacao') { const eixo = cumeeira(item.poligono); if (eixo) feicoes.push(caminho(eixo, {tipo: 'cumeeira', q})); }
      for (const curva of item.relevo ?? []) feicoes.push(caminho(suavizarLinha([...curva, curva[0]]), {tipo: 'relevo', q}));
    } else if (natureza === 'linha') {
      if (!item.caminho || item.caminho.length < 2) continue;
      if (['cerca', 'sulco', 'talude'].includes(item.tipo)) { feicoes.push(caminho(item.caminho, {tipo: item.tipo, ...info(item, q), id: item.id})); continue; }
      feicoes.push(caminho(item.caminho, {tipo: item.tipo, ...info(item, q), id: item.id, ref: item.registro_id ?? '', viaRegional: false, temMargens: true}));
      feicoes.push(silhueta(faixa(item.caminho, meiaLargura[item.tipo] ?? 4, raio), item.tipo === 'estrada' ? 'faixa-estrada' : 'faixa-caminho', {q}));
    } else {
      const {paraPlano, paraMapa} = base, c = paraPlano(item.ponto), r = item.raio_pes;
      feicoes.push(silhueta(contornoDeCopa(c, r).map(paraMapa), 'copa', {q}));
      feicoes.push(silhueta(contornoDeCopa([c[0] - r * .13, c[1] - r * .18], r, .68).map(paraMapa), 'luz-copa', {q}));
    }
  }
  return {type: 'FeatureCollection', features: feicoes};
}

// Camadas da campanha que seguem o estilo das rotas e marcos da aventura solo.
export const camadasDaCampanha = {
  rotaPrevista: {'line-color': ['get', 'cor'], 'line-opacity': .7, 'line-width': 3.5, 'line-dasharray': [5, 2], 'line-offset': ['get', 'deslocamento']},
  rotaAndada: {'line-color': ['get', 'cor'], 'line-width': 4, 'line-offset': ['get', 'deslocamento']},
  trilha: {'line-dasharray': [2, 1.2]},
  foraDeVia: {'line-dasharray': [.1, 1.55]},
  marco: {'circle-color': '#86652b', 'circle-stroke-width': 2, 'circle-stroke-color': '#fcf4dc', 'circle-radius': 5.5},
  marcoNome: {'text-color': '#3d2e1a', 'text-halo-color': '#fff1c6', 'text-halo-width': 1.6},
  ficha: {'circle-color': ['get', 'cor'], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 4, 11, 7, 17, 8], 'circle-stroke-color': '#403c3a', 'circle-stroke-width': 2},
  fichaNome: {'text-color': '#3a261b'},
  afastamento: 2.4
};
