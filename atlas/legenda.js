import { feicoesDaCampanha } from './arte.js';
import { suavizarAberta } from './texturas.js';
import { planoLocal } from './nucleo.js';
// Legenda visual no estilo dos mapas de fazenda e vila: um quadro para cada coisa que o mapa sabe desenhar.
// Cada quadro é um pedacinho de mapa de verdade: a amostra passa pela mesma arte (arte.js) e pelas mesmas camadas
// (estilo.js), então legenda e mapa nunca se desencontram. Puro: devolve texto SVG; quem monta o painel é campanha-mapa.js.

const LADO = 64, RAIO = 6371000, PIXELS_POR_PE_NO_14 = .0859;
const {paraMapa, paraPlano} = planoLocal([0, 0], RAIO);

// Amostras em pés, num quadro de `pes` de lado com a origem no canto de cima à esquerda.
const gota = (k, cx = .5, cy = .5) => [[-.46, -.06], [-.38, -.3], [-.16, -.41], [.1, -.38], [.31, -.43], [.45, -.2], [.4, .05], [.46, .27], [.24, .41], [-.02, .35], [-.27, .43], [-.43, .22]].map(([x, y]) => [(cx + x) * k, (cy + y) * k]);
const curva = pontos => { let v = pontos; for (let n = 0; n < 3; n++) v = v.flatMap((a, i) => { const b = v[(i + 1) % v.length]; return [[a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]]; }); return v; };
const caixa = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const campo = (tipo, pes) => ({pes, areas: [{tipo, poligono: curva(gota(pes * 1.04))}]});
const faixaViva = [[-.1, .78], [.12, .74], [.32, .6], [.5, .44], [.7, .32], [.9, .26], [1.1, .24]];
const ladeira = [[.05, .3], [.2, .16], [.42, .2], [.55, .38], [.72, .52], [.95, .5]];
const via = (tipo, pes, pontos = faixaViva) => ({pes, linhas: [{tipo, caminho: suavizarAberta(pontos, 3).map(([x, y]) => [x * pes, y * pes])}]});
const casa = (parede, cobertura, pes = 62) => ({pes, areas: [{tipo: 'edificacao', parede, cobertura, poligono: caixa(pes * .12, pes * .23, pes * .74, pes * .52)}]});
const divisa = tipo => ({pes: 56, linhas: [{tipo, caminho: [[-4, 42], [17, 42], [17, 15], [60, 15]]}]});

export const simbolos = [
  {grupo: 'Caminhos', itens: [['estrada', 'Estrada larga', via('estrada', 62)], ['caminho', 'Estrada fina', via('caminho', 62)], ['trilha', 'Trilha', via('trilha', 62)]]},
  {grupo: 'Pastos', itens: [['pasto-baixo', 'Pasto de grama baixa', campo('pasto-baixo', 105)], ['pasto-alto', 'Pasto de grama alta', campo('pasto-alto', 78)]]},
  {grupo: 'Chão', itens: [['patio', 'Pátio', campo('patio', 70)], ['chao-batido', 'Chão batido', campo('chao-batido', 78)]]},
  {grupo: 'Lavouras', itens: [['lavoura-vazia', 'Lavoura vazia', {pes: 74, areas: [{tipo: 'lavoura-vazia', poligono: caixa(6, 9, 62, 56)}]}], ['lavoura', 'Lavoura com plantação', {pes: 74, areas: [{tipo: 'lavoura', poligono: caixa(6, 9, 62, 56)}]}]]},
  {grupo: 'Águas', itens: [['rio', 'Rio', via('rio', 92)], ['lago', 'Lago', campo('lago', 96)],
    ['mar', 'Mar', {pes: 120, areas: [{tipo: 'mar', poligono: curva([[-60, 45], [10, 40], [34, 54], [66, 46], [92, 62], [180, 52], [200, 200], [-80, 200]])}]}]]},
  {grupo: 'Alagados e charnecas', itens: [['brejo', 'Brejo', campo('brejo', 100)], ['pantano', 'Pântano', campo('pantano', 100)], ['charneca', 'Charneca', campo('charneca', 96)]]},
  {grupo: 'Terrenos', itens: [['rocha', 'Rocha', campo('rocha', 90)], ['areia', 'Areia', campo('areia', 84)], ['terra-seca', 'Terra seca', campo('terra-seca', 72)]]},
  {grupo: 'Colinas', itens: [['colina', 'Colina com grama', {pes: 210, areas: [{tipo: 'colina', poligono: gota(196, .535, .535)}]}], ['colina-rochosa', 'Colina rochosa', {pes: 210, areas: [{tipo: 'colina-rochosa', poligono: gota(196, .535, .535)}]}]]},
  {grupo: 'Barrancos', itens: [['barranco-rocha', 'Barranco rochoso', via('barranco-rocha', 88, ladeira)], ['barranco-terra', 'Barranco de terra', via('barranco-terra', 88, ladeira)], ['barranco-grama', 'Barranco com grama', via('barranco-grama', 88, ladeira)]]},
  {grupo: 'Matas', itens: [['floresta', 'Floresta', {pes: 150, areas: [{tipo: 'floresta', poligono: curva(gota(178, .42, .42))}]}], ['bosque', 'Bosque', {pes: 150, areas: [{tipo: 'bosque', poligono: curva(gota(160, .47, .47))}]}], ['arvore', 'Árvore', {pes: 62, arvores: [{ponto: [31, 32], raio_pes: 17}]}]]},
  {grupo: 'Divisas', itens: [['cerca', 'Cerca de madeira', divisa('cerca')], ['muro', 'Muro de pedra', divisa('muro')]]},
  {grupo: 'Construções', itens: [['parede-madeira', 'De madeira', casa('madeira', 'madeira')], ['parede-pedra', 'De pedra', casa('pedra', 'pedra')], ['parede-mista', 'De pedra e madeira', casa('mista', 'telha')]]},
  {grupo: 'Telhados', itens: [['telhado-palha', 'De palha', casa('madeira', 'palha', 48)], ['telhado-telha', 'De telha', casa('pedra', 'telha', 48)], ['telhado-pedra', 'De pedra', casa('pedra', 'pedra', 48)], ['telhado-madeira', 'De tábuas', casa('madeira', 'madeira', 48)]]},
  {grupo: 'Sinais', itens: [['lugar', 'Lugar conhecido', null], ['povoado', 'Povoado', null], ['rastro', 'Rastro dos personagens', null]]}
];
const amostras = new Map(simbolos.flatMap(g => g.itens.map(([chave, , amostra]) => [chave, amostra])));

// ---- leitura das expressões do estilo: só o que as camadas do cenário usam ----
const mistura = (a, b, t) => Array.isArray(a) ? a.map((x, i) => mistura(x, b[i], t)) : typeof a === 'number' ? a + (b - a) * t : t < 1 ? a : b;
export function avaliar(e, p, z) {
  if (!Array.isArray(e) || typeof e[0] !== 'string') return e;
  const [op, ...r] = e, v = x => avaliar(x, p, z);
  switch (op) {
    case 'literal': return r[0];
    case 'get': return p[r[0]] ?? null;
    case 'has': return p[r[0]] !== undefined;
    case 'zoom': return z;
    case '!': return !v(r[0]);
    case '==': return v(r[0]) === v(r[1]);
    case '!=': return v(r[0]) !== v(r[1]);
    case 'in': return v(r[1]).includes(v(r[0]));
    case 'all': return r.every(v);
    case 'any': return r.some(v);
    case '*': return r.reduce((t, x) => t * v(x), 1);
    case 'coalesce': return r.map(v).find(x => x !== null && x !== undefined) ?? null;
    case 'case': for (let i = 0; i + 1 < r.length; i += 2) if (v(r[i])) return v(r[i + 1]); return v(r.at(-1));
    case 'match': { const x = v(r[0]); for (let i = 1; i + 1 < r.length; i += 2) if (Array.isArray(r[i]) ? r[i].includes(x) : r[i] === x) return v(r[i + 1]); return v(r.at(-1)); }
    case 'interpolate': {
      const base = r[0][0] === 'exponential' ? r[0][1] : 1, x = v(r[1]), q = r.slice(2);
      if (x <= q[0]) return v(q[1]);
      for (let i = 2; i < q.length; i += 2) if (x <= q[i]) { const d = q[i] - q[i - 2], t = base === 1 ? (x - q[i - 2]) / d : (base ** (x - q[i - 2]) - 1) / (base ** d - 1); return mistura(v(q[i - 1]), v(q[i + 1]), t); }
      return v(q.at(-1));
    }
    default: return e;
  }
}

const n1 = n => Math.round(n * 10) / 10;
function desenhar(amostra, camadas) {
  const {pes} = amostra, k = LADO / pes, z = 14 + Math.log2(k / PIXELS_POR_PE_NO_14);
  const anel = pts => [...pts, pts[0]].map(paraMapa);
  const {features} = feicoesDaCampanha({
    areas: (amostra.areas ?? []).map(a => ({...a, poligono: anel(a.poligono)})), linhas: (amostra.linhas ?? []).map(l => ({...l, caminho: l.caminho.map(paraMapa)})),
    arvores: (amostra.arvores ?? []).map(a => ({...a, ponto: paraMapa(a.ponto)}))}, RAIO);
  const traco = (pts, fechado) => pts.map(paraPlano).map(([x, y], i) => (i ? 'L' : 'M') + n1(x * k) + ' ' + n1(y * k)).join('') + (fechado ? 'Z' : '');
  // Os tufos soltos do chão em volta não fazem parte da amostra.
  const formas = features.filter(f => f.properties.tipo !== 'grama').map(({geometry: {type, coordinates: c}, properties}) => {
    const poligonos = type === 'Polygon' ? [c] : type === 'MultiPolygon' ? c : null;
    const d = poligonos ? poligonos.flatMap(p => p.map(a => traco(a, true))).join('') : (type === 'LineString' ? [c] : c).map(l => traco(l)).join('');
    return {d, properties, area: !!poligonos};
  });
  let svg = '';
  for (const c of camadas) {
    if (c.source !== 'vila' || (c.minzoom ?? 0) > z || (c.maxzoom ?? 30) < z || !['fill', 'line'].includes(c.type)) continue;
    for (const {d, properties: p, area} of formas) {
      if (!d || (c.filter && !avaliar(c.filter, p, z)) || (c.type === 'fill' && !area)) continue;
      const v = (nome, padrao) => avaliar(c.paint?.[nome] ?? padrao, p, z), opacidade = n1(v(c.type + '-opacity', 1) * 10) / 10;
      if (!opacidade) continue;
      if (c.type === 'fill') {
        const [tx, ty] = v('fill-translate', ['literal', [0, 0]]), borda = v('fill-outline-color', null);
        svg += `<path d="${d}" fill="${v('fill-color')}" opacity="${opacidade}"${borda ? ` stroke="${borda}" stroke-width=".5"` : ''}${tx || ty ? ` transform="translate(${n1(tx)} ${n1(ty)})"` : ''}/>`;
      } else {
        const w = v('line-width', 1), tracejado = c.paint['line-dasharray'];
        svg += `<path d="${d}" fill="none" stroke="${v('line-color')}" stroke-width="${Math.max(.3, Math.round(w * 100) / 100)}" opacity="${opacidade}" stroke-linecap="${c.layout?.['line-cap'] ?? 'butt'}" stroke-linejoin="${c.layout?.['line-join'] ?? 'miter'}"${tracejado ? ` stroke-dasharray="${tracejado.map(t => Math.round(t * w * 100) / 100).join(' ')}"` : ''}/>`;
      }
    }
  }
  return svg;
}

const sinais = {
  lugar: '<circle cx="32" cy="32" r="8" fill="#86652b" stroke="#fcf4dc" stroke-width="3"/><circle cx="32" cy="32" r="9.6" fill="none" stroke="#2b2a1f" stroke-width=".6"/>',
  povoado: '<circle cx="32" cy="32" r="5" fill="#53432e"/>',
  rastro: '<path d="M6 52C18 46 24 30 36 30S50 18 56 12" stroke="#2b2a1f" stroke-width="6" fill="none" stroke-linecap="round" opacity=".35"/><path d="M6 52C18 46 24 30 36 30S50 18 56 12" stroke="#c09a5b" stroke-width="4.4" fill="none" stroke-linecap="round"/><circle cx="55" cy="13" r="5.4" fill="#c09a5b" stroke="#403c3a" stroke-width="1.6"/>'
};

export function desenhoDoSimbolo(chave, camadas = []) {
  const chao = camadas.find(c => c.id === 'terra')?.paint?.['fill-color'] ?? '#e6ddbc', amostra = amostras.get(chave);
  return `<svg viewBox="0 0 ${LADO} ${LADO}" width="${LADO}" height="${LADO}" aria-hidden="true"><rect width="${LADO}" height="${LADO}" fill="${chao}"/>${amostra ? desenhar(amostra, camadas) : sinais[chave] ?? ''}</svg>`;
}
