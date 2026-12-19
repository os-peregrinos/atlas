// Vocabulário de texturas desenhadas à mão: cada terreno, barranco, parede e telhado tem o próprio traço.
// Tudo puro e determinístico, em pés (x a leste, y ao sul). Anéis são fechados (o último ponto repete o primeiro).

export const ruido = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
export function dentro([x, y], anel) {
  let d = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, yi] = anel[i], [xj, yj] = anel[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}
const entre = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const modulo = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const fechar = v => [...v, v[0]];
export const areaDe = anel => anel.slice(0, -1).reduce((t, p, i) => t + p[0] * anel[i + 1][1] - anel[i + 1][0] * p[1], 0) / 2;
export const comprimento = linha => linha.slice(1).reduce((t, p, i) => t + modulo(linha[i], p), 0);

// Recorta uma reta (de a até b) pelo polígono: devolve os trechos que ficam dentro, amostrados a cada `passo` pés.
export function recortar(a, b, anel, passo = 2) {
  const n = Math.max(1, Math.ceil(modulo(a, b) / passo)), trechos = [];
  let atual = null;
  for (let i = 0; i <= n; i++) {
    const p = entre(a, b, i / n);
    if (dentro(p, anel)) { if (!atual) { atual = [p]; trechos.push(atual); } else atual[1] = p; }
    else atual = null;
  }
  return trechos.filter(t => t.length === 2);
}

export function distanciaDaLinha(p, linha) {
  let menor = Infinity;
  for (let i = 1; i < linha.length; i++) {
    const a = linha[i - 1], b = linha[i], dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q));
    menor = Math.min(menor, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t));
  }
  return menor;
}

// Pontos a cada `passo` pés ao longo da linha, com a normal à direita de quem anda (y ao sul).
export function percorrer(linha, passo) {
  const pontos = [];
  let falta = 0;
  for (let i = 1; i < linha.length; i++) {
    const a = linha[i - 1], b = linha[i], d = modulo(a, b);
    if (!d) continue;
    const n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
    let t = falta;
    for (; t <= d; t += passo) pontos.push({p: entre(a, b, t / d), n});
    falta = t - d;
  }
  return pontos;
}

// Pontos espalhados numa malha tremida: sem fileiras à vista, e sempre os mesmos para o mesmo lugar.
export function semear(anel, espaco, {chance = 1, semente = 0, recuo = 0} = {}) {
  const xs = anel.map(p => p[0]), ys = anel.map(p => p[1]), saida = [];
  for (let i = Math.floor(Math.min(...xs) / espaco); i <= Math.max(...xs) / espaco; i++)
    for (let j = Math.floor(Math.min(...ys) / espaco); j <= Math.max(...ys) / espaco; j++) {
      if (ruido(i + semente, j - semente) > chance) continue;
      const p = [(i + ruido(i + 3 + semente, j) * .9) * espaco, (j + ruido(i, j + 5 + semente) * .9) * espaco];
      if (dentro(p, anel) && (!recuo || distanciaDaLinha(p, anel) >= recuo)) saida.push([...p, ruido(i + 11, j + 17 + semente)]);
    }
  return saida;
}

// Linha paralela à margem, do lado de dentro, sem os nós que apareceriam nas reentrâncias.
export function recuar(anel, d, passo = 5) {
  const lado = areaDe(anel) > 0 ? 1 : -1, partes = [];
  let atual = null;
  for (const {p, n} of percorrer(anel, passo)) {
    const q = [p[0] + n[0] * d * lado, p[1] + n[1] * d * lado];
    if (dentro(q, anel) && distanciaDaLinha(q, anel) > d * .93) { if (!atual) partes.push(atual = []); atual.push(q); } else atual = null;
  }
  if (partes.length === 1 && partes[0].length > 8 && modulo(partes[0][0], partes[0].at(-1)) < passo * 2) partes[0].push(partes[0][0]);
  return partes.filter(l => l.length > 2);
}

// Quebra a linha em traços de pena de tamanhos desiguais.
export function tracejar(linha, traco, vao, semente = 0, passo = 2) {
  const pontos = percorrer(linha, passo).map(x => x.p), saida = [];
  for (let i = Math.floor(ruido(semente, 1) * vao / passo), k = 0; i < pontos.length; k++) {
    const n = Math.max(1, Math.round(traco * (.45 + 1.1 * ruido(k, semente + 2)) / passo));
    const parte = pontos.slice(i, i + n + 1);
    if (parte.length > 1) saida.push(parte);
    i += n + Math.max(1, Math.round(vao * (.5 + ruido(semente, k + 4)) / passo));
  }
  return saida;
}

// Linha ao lado do eixo, a `d` pés (positivo = à direita de quem anda).
export function aoLado(eixo, d) {
  return eixo.map((q, i) => {
    const a = eixo[Math.max(0, i - 1)], b = eixo[Math.min(eixo.length - 1, i + 1)], m = modulo(a, b) || 1;
    return [q[0] - (b[1] - a[1]) / m * d, q[1] + (b[0] - a[0]) / m * d];
  });
}

export function suavizarAberta(linha, vezes = 2) {
  let v = linha;
  for (let k = 0; k < vezes && v.length > 2; k++) v = [v[0], ...v.slice(1).flatMap((b, i) => [entre(v[i], b, .25), entre(v[i], b, .75)]), v.at(-1)];
  return v;
}

// ---- pequenos desenhos ----
// Tufo: leque de lâminas que sobem da mesma base (a ponta fica ao norte, para cima na tela).
export function tufo(x, y, h, laminas = 3) {
  const l = [];
  for (let k = 0; k < laminas; k++) {
    const a = laminas === 1 ? 0 : (k / (laminas - 1) - .5) * 1.5, c = h * (1 - Math.abs(a) * .28);
    l.push([x + Math.sin(a) * c, y - Math.cos(a) * c], [x, y]);
  }
  return l.slice(0, -1);
}
export function pedra(x, y, r, s) {
  const n = 7;
  return fechar(Array.from({length: n}, (_, i) => {
    const a = (i + s * .8) * 2 * Math.PI / n, d = r * (.74 + .38 * ruido(i + 1, Math.round(s * 997)));
    return [x + Math.cos(a) * d * 1.15, y + Math.sin(a) * d * .88];
  }));
}
const onda = (x, y, w) => [[x - w, y], [x - w * .72, y - w * .2], [x - w * .4, y - w * .2], [x, y], [x + w * .4, y - w * .2], [x + w * .72, y - w * .2], [x + w, y]];
const mancha = (x, y, rx, ry, s) => fechar(Array.from({length: 24}, (_, i) => {
  const a = i * Math.PI / 12, d = 1 + .16 * Math.sin(2 * a + s * 6) + .1 * Math.sin(3 * a + s * 11);
  return [x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d];
}));
const ponto = (x, y) => [[x, y], [x + .05, y]];

// Malha tremida de quadras: as arestas viram rachaduras e as quadras, facetas.
function quadras(anel, lado, semente) {
  const xs = anel.map(p => p[0]), ys = anel.map(p => p[1]), no = (i, j) => [(i + (Math.abs(j) % 2) * .5 + (ruido(i + semente, j) - .5) * .62) * lado, (j + (ruido(j, i + semente) - .5) * .62) * lado];
  const arestas = [], cheias = [];
  for (let i = Math.floor(Math.min(...xs) / lado) - 1; i <= Math.max(...xs) / lado + 1; i++)
    for (let j = Math.floor(Math.min(...ys) / lado) - 1; j <= Math.max(...ys) / lado + 1; j++) {
      const a = no(i, j), b = no(i + 1, j), c = no(i + 1, j + 1), d = no(i, j + 1);
      arestas.push([a, b, ruido(i, j + 40)], [a, d, ruido(i + 40, j)]);
      const q = [a, b, c, d];
      if (modulo(a, b) && q.every(p => dentro(p, anel)) && Math.abs(areaDe(fechar(q))) > lado * lado * .35) cheias.push([fechar(q), ruido(i + 5, j + 9)]);
    }
  return {arestas, cheias};
}

// ---- terrenos ----
// Cada gerador devolve {tracos: {tinta: [linhas]}, manchas: {tinta: [anéis]}, copas: [[x, y, r]]}.
const juncos = (x, y, s, h = 6) => [[[x - 5 - s * 5, y], [x + 5 + s * 5, y]], tufo(x - 1.5, y - .6, h, 3), ...(s > .5 ? [[[x - 2, y + 2.4], [x + 6, y + 2.4]]] : [])];
export const texturas = {
  // Grama baixa: chão claro, traços de pena acompanhando a margem e só uns poucos tufos.
  'pasto-baixo'(anel) {
    const fio = [];
    [7, 20, 42, 78, 130].forEach((d, k) => recuar(anel, d).forEach((l, i) => fio.push(...tracejar(l, 13 - k, 12 + k * 16, k * 7 + i))));
    const tufos = semear(anel, 46, {chance: .4, recuo: 6}).map(([x, y, s]) => tufo(x, y, 3 + s * 1.6));
    return {tracos: {'grama-fio': fio, grama: tufos}};
  },
  // Grama alta: touceiras cerradas e escuras, de lâminas compridas, até a margem.
  'pasto-alto'(anel) {
    const sombras = semear(anel, 34, {chance: .75, semente: 3, recuo: 19}).map(([x, y, s]) => mancha(x, y, 12 + s * 9, 6 + s * 4, s));
    const altos = semear(anel, 12, {chance: .85, recuo: 6}).map(([x, y, s]) => tufo(x, y, 6.5 + s * 4, s > .55 ? 5 : 3));
    return {manchas: {touceira: sombras}, tracos: {'grama-alta': altos}};
  },
  patio(anel) {
    const borda = recuar(anel, 3.2).flatMap((l, i) => tracejar(l, 7, 9, i + 5));
    return {tracos: {gasto: borda, seixo: semear(anel, 17, {chance: .5, recuo: 3}).flatMap(([x, y, s]) => s > .6 ? [ponto(x, y), ponto(x + 2.2, y + 1)] : [ponto(x, y)])}};
  },
  // Chão batido: terra pisada, sem margem riscada; marcas de passos e rodas em arcos curtos.
  'chao-batido'(anel) {
    const pisado = semear(anel, 15, {chance: .55, recuo: 4}).map(([x, y, s]) => { const a = s * 1.2 - .6, w = 3 + s * 4; return [[x - w, y - a * w * .5], [x, y - 1], [x + w, y + a * w * .5]]; });
    return {tracos: {pisado, gasto: recuar(anel, 1.5).flatMap((l, i) => tracejar(l, 5, 13, i + 2)), seixo: semear(anel, 24, {chance: .5, semente: 9}).map(([x, y]) => ponto(x, y))},
      manchas: {pisada: semear(anel, 44, {chance: .7, semente: 4, recuo: 19}).map(([x, y, s]) => mancha(x, y, 13 + s * 8, 6 + s * 5, s))}};
  },
  // Lago: anéis calmos que acompanham a margem.
  lago(anel) {
    const t = {'onda-margem': recuar(anel, 3), 'onda-clara': recuar(anel, 8).flatMap((l, i) => tracejar(l, 46, 9, i)), 'onda-leve': []};
    for (const d of [15, 25]) t['onda-leve'].push(...recuar(anel, d).flatMap((l, i) => tracejar(l, 26, 20, i + d)));
    return {tracos: t, manchas: {fundo: recuar(anel, 13).filter(l => l.length > 6).slice(0, 1).map(l => fechar(l))}};
  },
  // Mar: fundo mais escuro, linhas longas paralelas à costa e cristas de onda ao largo.
  mar(anel) {
    const t = {'onda-margem': recuar(anel, 3), 'onda-clara': [], crista: []};
    [7, 13, 21, 31].forEach((d, k) => recuar(anel, d).forEach((l, i) => t['onda-clara'].push(...tracejar(l, 60 - k * 12, 5 + k * 9, i + d))));
    t.crista = semear(anel, 21, {chance: .6, recuo: 34}).map(([x, y, s]) => onda(x, y, 5 + s * 4));
    return {tracos: t};
  },
  brejo(anel) {
    return {manchas: {'agua-rasa': semear(anel, 32, {chance: .7, recuo: 19}).map(([x, y, s]) => mancha(x, y, 12 + s * 8, 3.5 + s * 2.5, s))},
      tracos: {alagado: semear(anel, 17, {chance: .62, semente: 2, recuo: 6}).flatMap(([x, y, s]) => recortar([x - 4 - s * 6, y], [x + 4 + s * 6, y], anel)),
        junco: semear(anel, 24, {chance: .7, recuo: 5}).map(([x, y, s]) => tufo(x, y, 4.5 + s * 2.5, 3))}};
  },
  pantano(anel) {
    const pocas = semear(anel, 30, {chance: .85, recuo: 23}).map(([x, y, s]) => mancha(x, y, 13 + s * 10, 7 + s * 5, s));
    const j = semear(anel, 19, {chance: .6, semente: 6, recuo: 11}).flatMap(([x, y, s]) => juncos(x, y, s, 7)).flatMap(l => l.length === 2 ? recortar(...l, anel) : [l]);
    return {manchas: {poca: pocas}, tracos: {'poca-margem': pocas, junco: j}, copas: semear(anel, 46, {chance: .5, semente: 8, recuo: 9}).map(([x, y, s]) => [x, y, 5.5 + s * 3])};
  },
  charneca(anel) {
    return {manchas: {urze: semear(anel, 24, {chance: .65, recuo: 12}).map(([x, y, s]) => mancha(x, y, 6 + s * 5, 3 + s * 2, s))},
      tracos: {'grama-fio': semear(anel, 20, {chance: .6, semente: 5, recuo: 5}).map(([x, y, s]) => [[x - 5 - s * 5, y + 1], [x, y], [x + 5 + s * 5, y + .6]]),
        'urze-flor': semear(anel, 11, {chance: .5, semente: 7, recuo: 4}).map(([x, y]) => ponto(x, y))}};
  },
  rocha(anel) {
    const {arestas, cheias} = quadras(anel, 15, 1);
    const soltas = semear(anel, 27, {chance: .45, recuo: 5}).map(([x, y, s]) => pedra(x, y, 2.2 + s * 2.4, s));
    return {manchas: {'faceta-clara': cheias.filter(([, s]) => s > .68).map(([q]) => q), 'faceta-escura': cheias.filter(([, s]) => s < .3).map(([q]) => q), pedra: soltas},
      tracos: {fenda: arestas.filter(([, , s]) => s > .16).flatMap(([a, b]) => recortar(a, b, anel)), 'pedra-tinta': soltas}};
  },
  areia(anel) {
    const dunas = semear(anel, 27, {chance: .62, recuo: 13}).flatMap(([x, y, s]) => [0, 1].map(k => [[x - 11 - s * 5, y + 2 + k * 4], [x - 4, y - 1 + k * 4], [x + 4, y - .6 + k * 4], [x + 10 + s * 5, y + 3 + k * 4]].slice(k ? 1 : 0)));
    return {tracos: {duna: dunas.map(l => suavizarAberta(l)), 'areia-grao': semear(anel, 5.6, {chance: .55}).map(([x, y]) => ponto(x, y))}};
  },
  'terra-seca'(anel) {
    const {arestas, cheias} = quadras(anel, 9.5, 2);
    return {manchas: {'terra-clara': cheias.filter(([, s]) => s > .72).map(([q]) => q)}, tracos: {rachadura: arestas.filter(([, , s]) => s > .3).flatMap(([a, b]) => recortar(a, b, anel))}};
  }
};

// Copas de uma área de mata: floresta fechada (dossel contínuo) ou bosque (moitas com clareiras).
export function copasDaMata(anel, fechada, r = fechada ? 13 : 12) {
  const passo = r * (fechada ? 1.5 : 1.65), xs = anel.map(p => p[0]), ys = anel.map(p => p[1]), copas = [];
  for (let j = Math.floor(Math.min(...ys) / (passo * .87)); j <= Math.max(...ys) / (passo * .87); j++)
    for (let i = Math.floor(Math.min(...xs) / passo); i <= Math.max(...xs) / passo; i++) {
      if (!fechada && ruido(Math.floor(i / 2) + 2, Math.floor(j / 2)) < .42) continue;
      const p = [(i + (Math.abs(j) % 2) * .5 + (ruido(i, j) - .5) * .45) * passo, (j + (ruido(j, i) - .5) * .45) * passo * .87];
      if (dentro(p, anel) && distanciaDaLinha(p, anel) > r * .75) copas.push([...p, r * (.82 + .4 * ruido(i + 9, j))]);
    }
  return copas;
}

// ---- barrancos: fita que afina nas pontas, do alto (a linha do registro) para o pé ----
export function barranco(linha, material = 'terra', largura = 15) {
  const eixo = suavizarAberta(linha, 4), total = comprimento(eixo), passo = material === 'rocha' ? 5.5 : material === 'grama' ? 4 : 4.2;
  const crus = percorrer(eixo, passo), s = i => i * passo;
  // A normal é a média das vizinhas: o pé do barranco não embola na curva.
  const pts = crus.map(({p}, i) => { const viz = crus.slice(Math.max(0, i - 3), i + 4), x = viz.reduce((t, v) => t + v.n[0], 0), y = viz.reduce((t, v) => t + v.n[1], 0), d = Math.hypot(x, y) || 1; return {p, n: [x / d, y / d]}; });
  const abrir = i => largura * Math.min(1, Math.max(.04, Math.min(s(i), total - s(i)) / Math.min(30, total * .25))) ** .7 * (.86 + .26 * ruido(i, 4));
  const alto = pts.map(x => x.p), pe = pts.map(({p, n}, i) => [p[0] + n[0] * abrir(i), p[1] + n[1] * abrir(i)]);
  const fita = fechar([...alto, ...[...pe].reverse()]);
  const degraus = [], claras = [], escuras = [], pedras = [];
  for (let i = 0; i < pts.length; i++) {
    if (material === 'grama') { const t = i % 3 === 0 ? .9 : i % 3 === 1 ? .45 : .65; degraus.push([alto[i], entre(alto[i], pe[i], t)]); continue; }
    const torto = entre(alto[i], pe[i], .5), d = (ruido(i, 8) - .5) * 2.4;
    degraus.push([alto[i], [torto[0] + d, torto[1] + d * .4], pe[i]]);
    if (i + 1 < pts.length) {
      const q = fechar([alto[i], alto[i + 1], pe[i + 1], pe[i]]), r = ruido(i, 21);
      if (r < .36) escuras.push(q); else if (r > (material === 'rocha' ? .6 : .72)) claras.push(q);
      if (material === 'rocha' && r > .3) degraus.push([entre(alto[i], pe[i], .35 + r * .3), entre(alto[i + 1], pe[i + 1], .3 + ruido(i, 33) * .4)]);
      if (material === 'rocha' && r > .5 && abrir(i) > largura * .6) { const c = entre(alto[i], pe[i], 1.18 + r * .12); pedras.push(pedra(...c, 1.3 + r * 1.5, r)); }
    }
  }
  return {fita, alto, pe, degraus, claras, escuras, pedras};
}

// ---- cercas e muros ----
// Mourões: um em cada quina e os demais a distâncias iguais entre as quinas. Cada um é um quadradinho alinhado à cerca.
export function mouroes(linha, passo = 10, lado = 1.9) {
  const quadrado = (p, u, l) => { const a = u[0] * l / 2, b = u[1] * l / 2; return fechar([[p[0] - a + b, p[1] - b - a], [p[0] + a + b, p[1] + b - a], [p[0] + a - b, p[1] + b + a], [p[0] - a - b, p[1] - b + a]]); };
  const rumo = (a, b) => { const d = modulo(a, b) || 1; return [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; };
  const fechada = modulo(linha[0], linha.at(-1)) < .5, saida = [], quina = i => {
    const a = linha[i === 0 ? linha.length - 2 : i - 1], b = linha[i === linha.length - 1 ? 1 : i + 1], u = rumo(a, linha[i]), w = rumo(linha[i], b);
    return u[0] * w[0] + u[1] * w[1] < .9;
  };
  let trecho = [linha[0]];
  for (let i = 1; i < linha.length; i++) {
    trecho.push(linha[i]);
    const fim = i === linha.length - 1;
    if (!fim && !quina(i)) continue;
    const n = Math.max(1, Math.round(comprimento(trecho) / passo));
    const meio = percorrer(trecho, comprimento(trecho) / n).slice(1, n);
    for (const {p, n: normal} of meio) saida.push(quadrado(p, [normal[1], -normal[0]], lado));
    if (!(fim && fechada && !quina(i))) saida.push(quadrado(linha[i], rumo(linha[i - 1], linha[i]), lado * 1.55));
    trecho = [linha[i]];
  }
  if (!fechada) saida.push(quadrado(linha[0], rumo(linha[0], linha[1]), lado * 1.55));
  return saida;
}
// Juntas das pedras do muro: traços atravessados em espaços desiguais e a junta do meio, quebrada.
export function juntasDoMuro(linha, largura = 3.6) {
  const m = largura / 2, saida = [];
  percorrer(linha, 2.6).forEach(({p, n}, i) => { const k = ruido(i, 3) > .5 ? 1 : -1; saida.push([p, [p[0] + n[0] * m * k, p[1] + n[1] * m * k]]); if (ruido(i, 7) > .45) saida.push([p, [p[0] - n[0] * m * k, p[1] - n[1] * m * k]]); });
  return [...saida, ...tracejar(linha, 6, 2.5, 4, 1)];
}

// ---- construções ----
// Encolhe o contorno reto em `d` pés, com as quinas no lugar.
export function encolher(anel, d) {
  const v = anel.slice(0, -1), lado = areaDe(anel) > 0 ? 1 : -1;
  const retas = v.map((a, i) => { const b = v[(i + 1) % v.length], m = modulo(a, b) || 1, n = [-(b[1] - a[1]) / m * lado * d, (b[0] - a[0]) / m * lado * d]; return [[a[0] + n[0], a[1] + n[1]], [b[0] - a[0], b[1] - a[1]]]; });
  return fechar(v.map((_, i) => {
    const [p, u] = retas[(i + v.length - 1) % v.length], [q, w] = retas[i], det = u[0] * w[1] - u[1] * w[0];
    if (Math.abs(det) < 1e-6) return q;
    const t = ((q[0] - p[0]) * w[1] - (q[1] - p[1]) * w[0]) / det;
    return [p[0] + u[0] * t, p[1] + u[1] * t];
  }));
}
export function maiorLado(anel) {
  let melhor = [1, 0], d = 0;
  for (let i = 1; i < anel.length; i++) { const m = modulo(anel[i - 1], anel[i]); if (m > d) { d = m; melhor = [(anel[i][0] - anel[i - 1][0]) / m, (anel[i][1] - anel[i - 1][1]) / m]; } }
  return melhor;
}
// Parede vista em volta do telhado. Madeira: toras que passam das quinas; pedra: juntas; mista: quinas de pedra e tábuas entre elas.
export function parede(anel, interno, material) {
  const juntas = [], blocos = [], toras = [], n = anel.length - 1, u0 = maiorLado(anel);
  const canto = (p, l) => { const a = [u0[0] * l, u0[1] * l], b = [-u0[1] * l, u0[0] * l]; return fechar([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [p[0] + a[0] * i + b[0] * j, p[1] + a[1] * i + b[1] * j])); };
  for (let i = 0; i < n; i++) {
    const a = anel[i], b = anel[i + 1], c = interno[i], d = interno[i + 1], m = modulo(a, b), k = Math.max(2, Math.round(m / (material === 'madeira' ? 9 : 4.2)));
    if (material !== 'madeira') for (let t = 1; t < k; t++) if (material === 'pedra' || t < 2 || t > k - 2) juntas.push([entre(a, b, t / k), entre(c, d, t / k)]);
    if (material !== 'pedra') juntas.push([entre(a, c, .5), entre(b, d, .5)]);
    const meio = entre(a, c, .5), w = modulo(a, c) * .5;
    if (material === 'madeira') toras.push(canto(meio, w * .95)); else if (material === 'mista') blocos.push(canto(meio, w * 1.15));
  }
  return {juntas, blocos, toras};
}
// Telhado visto de cima. A água corre da cumeeira (direção u) para os beirais.
export function cobertura(anel, material, u = maiorLado(anel)) {
  const w = [-u[1], u[0]], v = anel.slice(0, -1), c = [v.reduce((t, p) => t + p[0], 0) / v.length, v.reduce((t, p) => t + p[1], 0) / v.length];
  const S = v.map(p => (p[0] - c[0]) * u[0] + (p[1] - c[1]) * u[1]), T = v.map(p => (p[0] - c[0]) * w[0] + (p[1] - c[1]) * w[1]);
  const s0 = Math.min(...S), s1 = Math.max(...S), t0 = Math.min(...T), t1 = Math.max(...T), pt = (s, t) => [c[0] + u[0] * s + w[0] * t, c[1] + u[1] * s + w[1] * t];
  const linhas = [], corte = (a, b) => recortar(a, b, anel, .5);
  if (material === 'palha') {
    // Feixes: traços curtos e desencontrados no sentido da água.
    for (let s = s0 + .8, i = 0; s < s1; s += 1.5, i++) for (let t = t0 + ruido(i, 2) * 3, j = 0; t < t1; t += 6.5, j++) if (ruido(i, j + 3) > .22) linhas.push(...corte(pt(s, t), pt(s + (ruido(j, i) - .5), t + 3.4 + ruido(i + 2, j) * 2)));
  } else if (material === 'madeira') {
    for (let s = s0 + 2.4; s < s1 - .6; s += 2.4) linhas.push(...corte(pt(s, t0), pt(s, t1)));
  } else {
    const fiada = material === 'telha' ? 2.5 : 3.6, peca = material === 'telha' ? 3.2 : 4.8;
    let i = 0;
    for (let t = t0 + fiada; t < t1 + fiada; t += fiada, i++) {
      if (t < t1 - .4) linhas.push(...corte(pt(s0, t), pt(s1, t)));
      for (let s = s0 + (i % 2 ? peca / 2 : peca), j = 0; s < s1; s += peca, j++) if (material !== 'telha' || ruido(i, j) > .45) linhas.push(...corte(pt(s, t - fiada), pt(s, Math.min(t, t1))));
    }
  }
  return linhas;
}
// Beiral de palha: a borda do telhado fica desfiada.
export const desfiar = anel => fechar(percorrer(anel, 1.7).slice(0, -1).map(({p, n}, i) => { const d = (ruido(i, 13) - .5) * 1.5; return [p[0] + n[0] * d, p[1] + n[1] * d]; }));
