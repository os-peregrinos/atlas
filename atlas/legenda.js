// Legenda visual no estilo dos mapas de fazenda e vila: um quadro com a arte de cada símbolo e o nome ao lado.
// As cores saem das camadas do próprio estilo (estilo.js), então a legenda acompanha o mapa.
// Puro: devolve texto SVG; quem monta o painel é campanha-mapa.js.

const padrao = {
  terra:'#e6ddbc', tinta:'#2b2a1f', via:'#faefd4', tintaVia:'#7d6142', cerca:'#685746', telhado:'#87583e', cumeeira:'#633c2c',
  sombra:'#3d3022', pasto:'#cec39f', grama:'#6f6c44', lavoura:'#cdb381', sulco:'#86663f', sulcoEscuro:'#6e5a2e', colina:'#b1ad79',
  topo:'#e6dfb8', relevo:'#8a7a52', talude:'#4a3b25', agua:'#92b5ae', margemAgua:'#627f75', copa:'#5e7047', mata:'#526240',
  luzCopa:'#9eae72', lugar:'#784c32', rastro:'#e5c487'
};
const deCamada = {
  terra:['terra','fill-color'], via:['margens-viarias-vila','fill-color'], tintaVia:['tinta-vias-vila','line-color'],
  cerca:['cercas-vila','line-color'], telhado:['silhuetas-vila','fill-color'], cumeeira:['cumeeiras-vila','line-color'],
  sombra:['sombra-edificios-vila','fill-color'], pasto:['clareiras-vila','fill-color'], grama:['grama-vila','line-color'],
  lavoura:['lavouras-vila','fill-color'], sulco:['sulcos-vila','line-color'], colina:['colinas-vila','fill-color'],
  topo:['topo-colinas-vila','fill-color'], relevo:['relevo-vila','line-color'], talude:['taludes-vila','line-color'],
  agua:['lagoas-vila','fill-color'], margemAgua:['lagoas-vila','fill-outline-color'], copa:['copas-vila','fill-color'],
  mata:['mata-vila','fill-color'], luzCopa:['luz-copas-vila','fill-color'], tinta:['tinta-copas-vila','line-color']
};
// A cor de uma expressão do estilo: a própria cor, ou a última cor citada (o valor padrão de um "match").
const corDe = valor => typeof valor === 'string' ? valor : Array.isArray(valor) ? [...valor].reverse().map(corDe).find(Boolean) : null;

export function coresDoEstilo(camadas = []) {
  const cores = {...padrao};
  for (const [chave, [id, prop]] of Object.entries(deCamada)) {
    const cor = corDe(camadas.find(c => c.id === id)?.paint?.[prop]);
    if (cor && /^#|^rgb/.test(cor)) cores[chave] = cor;
  }
  return cores;
}

export const simbolos = [
  ['estrada', 'Estrada'], ['caminho', 'Trilha'], ['patio', 'Pátio e chão batido'], ['edificacao', 'Construção'],
  ['cerca', 'Cerca'], ['pasto', 'Pasto'], ['lavoura', 'Lavoura'], ['colina', 'Colina'], ['talude', 'Barranco'],
  ['agua', 'Água'], ['arvore', 'Árvore'], ['bosque', 'Bosque'], ['lugar', 'Lugar conhecido'], ['rastro', 'Rastro dos personagens']
];

// Só entra na legenda o que existe no mapa desta visão.
export function simbolosPresentes(mapa) {
  if (!mapa) return [];
  const areas = new Set((mapa.areas ?? []).map(a => a.tipo === 'clareira' ? 'pasto' : a.tipo === 'lagoa' ? 'agua' : a.tipo));
  const linhas = new Set((mapa.linhas ?? []).map(l => ['trilha', 'caminho'].includes(l.tipo) ? 'caminho' : l.tipo === 'rio' ? 'agua' : l.tipo));
  const arvores = (mapa.arvores ?? []).length;
  const tem = chave => ({
    estrada:linhas.has('estrada'), caminho:linhas.has('caminho'), patio:areas.has('patio'), edificacao:areas.has('edificacao'),
    cerca:linhas.has('cerca'), pasto:areas.has('pasto'), lavoura:areas.has('lavoura'), colina:areas.has('colina'),
    talude:linhas.has('talude'), agua:areas.has('agua') || linhas.has('agua'), arvore:arvores > 0, bosque:arvores >= 20,
    lugar:(mapa.pontos ?? []).length > 0, rastro:(mapa.trechos ?? []).length > 0
  })[chave];
  return simbolos.filter(([chave]) => tem(chave));
}

const f = n => Math.round(n * 10) / 10;
// Copa recortada em lóbulos, como as árvores do mapa.
function copa(cx, cy, r, lobulos = 7, giro = 0) {
  let d = '';
  for (let i = 0; i <= lobulos; i++) {
    const a = giro + i / lobulos * Math.PI * 2, b = giro + (i - .5) / lobulos * Math.PI * 2;
    const p = [cx + Math.cos(a) * r, cy + Math.sin(a) * r], c = [cx + Math.cos(b) * r * 1.32, cy + Math.sin(b) * r * 1.32];
    d += i ? ` Q${f(c[0])} ${f(c[1])} ${f(p[0])} ${f(p[1])}` : `M${f(p[0])} ${f(p[1])}`;
  }
  return d + 'Z';
}
const arvoreSvg = (c, x, y, r) =>
  `<path d="${copa(x + r * .3, y + r * .35, r)}" fill="${c.sombra}" opacity=".35"/>` +
  `<path d="${copa(x, y, r)}" fill="${c.copa}" stroke="${c.tinta}" stroke-width=".9"/>` +
  `<path d="${copa(x - r * .28, y - r * .28, r * .38, 5)}" fill="${c.luzCopa}" opacity=".8"/>`;
const tufo = (c, x, y) => `<path d="M${x - 2} ${y}l1-3M${x} ${y}v-3.5M${x + 2} ${y}l-1-3" stroke="${c.grama}" stroke-width=".8" fill="none" stroke-linecap="round"/>`;
const mancha = 'M9 12C14 6 30 6 36 11S40 30 34 35 12 39 8 33 4 18 9 12Z';

const desenhos = {
  estrada:c => `<path d="M-4 34C10 30 18 14 48 10" stroke="${c.tintaVia}" stroke-width="13" fill="none"/><path d="M-4 34C10 30 18 14 48 10" stroke="${c.via}" stroke-width="10" fill="none"/>`,
  caminho:c => `<path d="M-4 30C12 30 24 16 48 16" stroke="${c.tintaVia}" stroke-width="6.5" fill="none"/><path d="M-4 30C12 30 24 16 48 16" stroke="${c.via}" stroke-width="4" fill="none"/>`,
  patio:c => `<path d="${mancha}" fill="${c.via}" stroke="${c.tintaVia}" stroke-width="1.2"/>`,
  edificacao:c => `<rect x="12" y="14" width="22" height="15" fill="${c.sombra}" opacity=".45" transform="translate(3 3)"/>` +
    `<rect x="12" y="14" width="22" height="15" fill="${c.telhado}" stroke="${c.tinta}" stroke-width="1.1"/>` +
    `<path d="M12 21.5h22" stroke="${c.cumeeira}" stroke-width="1.2"/><path d="M12 21.5h22v7.5H12z" fill="${c.sombra}" opacity=".18"/>`,
  cerca:c => `<path d="M3 30C14 26 26 18 41 14" stroke="${c.cerca}" stroke-width="1.6" fill="none"/>` +
    [[6, 29], [13, 26.6], [20, 23.4], [27, 19.8], [34, 16.4], [40, 14.3]].map(([x, y]) => `<path d="M${x} ${y - 2.6}v5.2" stroke="${c.cerca}" stroke-width="1.6"/>`).join(''),
  pasto:c => `<path d="${mancha}" fill="${c.pasto}" opacity=".75"/>` + [[14, 18], [26, 15], [20, 27], [31, 26], [12, 31]].map(([x, y]) => tufo(c, x, y)).join(''),
  lavoura:c => `<path d="M6 9h32v26H6z" fill="${c.lavoura}" stroke="${c.sulcoEscuro}" stroke-width=".8"/><path d="M6 22h32" stroke="${c.sulcoEscuro}" stroke-width="1"/>` +
    [11, 15, 19].map(y => `<path d="M8 ${y}h28" stroke="${c.sulco}" stroke-width=".8"/>`).join('') +
    [10, 14, 18, 22, 26, 30, 34].map(x => `<path d="M${x} 24v9" stroke="${c.sulcoEscuro}" stroke-width=".7"/>`).join(''),
  colina:c => `<ellipse cx="22" cy="25" rx="17" ry="11" fill="${c.colina}" opacity=".55"/>` +
    `<ellipse cx="20" cy="23" rx="9" ry="5.5" fill="${c.topo}" opacity=".8"/>` +
    [[17, 11, 1], [12.5, 8, .8], [8, 5, .7]].map(([rx, ry, o]) => `<ellipse cx="21" cy="24" rx="${rx}" ry="${ry}" fill="none" stroke="${c.relevo}" stroke-width=".8" stroke-dasharray="2.4 1.6" opacity="${o}"/>`).join('') +
    [0, 1, 2, 3, 4, 5, 6].map(i => { const a = .1 + i * .32, x = 22 + Math.cos(a) * 17, y = 25 + Math.sin(a) * 11; return `<path d="M${f(x)} ${f(y)}l${f(Math.cos(a) * 3.2)} ${f(Math.sin(a) * 3.2)}" stroke="${c.talude}" stroke-width=".8"/>`; }).join(''),
  talude:c => `<path d="M4 18C14 15 28 15 40 19" stroke="${c.talude}" stroke-width="1.6" fill="none"/>` +
    [6, 10, 14, 18, 22, 26, 30, 34, 38].map((x, i) => { const y = 17.4 + Math.abs(x - 22) * .06; return `<path d="M${x} ${f(y)}v${i % 2 ? 4 : 8}" stroke="${c.talude}" stroke-width=".9"/>`; }).join(''),
  agua:c => `<path d="${mancha}" fill="${c.agua}" stroke="${c.margemAgua}" stroke-width="1.2"/>` +
    [[14, 19], [21, 26], [12, 29]].map(([x, y]) => `<path d="M${x} ${y}q2-2 4 0t4 0" stroke="#ffffff" stroke-width=".9" fill="none" opacity=".7"/>`).join(''),
  arvore:c => arvoreSvg(c, 22, 21, 10),
  bosque:c => `<path d="${copa(22, 22, 17, 11)}" fill="${c.mata}" stroke="${c.tinta}" stroke-width=".9"/>` +
    [[14, 16, 6.5], [27, 14, 7], [20, 27, 7], [31, 26, 6]].map(([x, y, r]) => `<path d="${copa(x, y, r)}" fill="${c.copa}"/><path d="${copa(x - r * .3, y - r * .3, r * .35, 5)}" fill="${c.luzCopa}" opacity=".7"/>`).join(''),
  lugar:c => `<circle cx="22" cy="22" r="5" fill="${c.lugar}" stroke="#fff6e1" stroke-width="1.5"/>`,
  rastro:c => `<path d="M4 34C12 30 16 20 24 20S34 12 40 8" stroke="${c.rastro}" stroke-width="3" fill="none" stroke-linecap="round"/><circle cx="40" cy="8" r="3.6" fill="${c.rastro}" stroke="${c.tinta}" stroke-width="1"/>`
};

export function desenhoDoSimbolo(chave, cores = padrao) {
  const c = {...padrao, ...cores};
  return `<svg viewBox="0 0 44 44" width="44" height="44" aria-hidden="true"><rect width="44" height="44" fill="${c.terra}"/>${desenhos[chave]?.(c) ?? ''}</svg>`;
}
