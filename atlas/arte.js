import { planoLocal as plano } from './nucleo.js';
// Formas e paleta compartilhadas pelas plataformas do Atlas.
export const CORES_ATLAS = ['#ffbf75', '#ff907e', '#9fbaff', '#eca6e9', '#80deaf'];

// Copa em lóbulos, como a árvore desenhada à mão: reentrâncias agudas entre lóbulos redondos.
export function contornoDeCopa(centro, raio, proporcao = 1, lobulos = 7) {
  const [x, y] = centro, fase = ((x * 7.3 + y * 3.1) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), passos = lobulos * 6;
  return Array.from({length: passos}, (_, i) => {
    const a = i * 2 * Math.PI / passos, lobo = Math.sqrt(Math.abs(Math.sin(lobulos * a / 2 + fase)));
    const r = raio * proporcao * (.86 + .14 * lobo) * (1 + .05 * Math.sin(2 * a + fase));
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
}

// Ruído determinístico em [0, 1).
const ruido = (i, j) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };
function dentro([x, y], anel) {
  let d = false;
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, yi] = anel[i], [xj, yj] = anel[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) d = !d;
  }
  return d;
}

// Grama em tufos: pequenos leques de três traços, agrupados em touceiras esparsas com chão limpo entre elas,
// como o chão aberto dos mapas desenhados à mão. Cada tufo é uma linha só (ponta, base, ponta, base, ponta).
export function tufosDeGrama(anel, espaco = 55) {
  const xs = anel.map(p => p[0]), ys = anel.map(p => p[1]), tufos = [];
  for (let gx = Math.min(...xs); gx < Math.max(...xs); gx += espaco)
    for (let gy = Math.min(...ys); gy < Math.max(...ys); gy += espaco) {
      const i = Math.round(gx / espaco), j = Math.round(gy / espaco);
      if (ruido(i + 7, j) < .45) continue;
      const cx = gx + (ruido(i, j) - .5) * espaco * .7, cy = gy + (ruido(j, i) - .5) * espaco * .7, n = 2 + Math.floor(ruido(i, j + 3) * 3);
      for (let k = 0; k < n; k++) {
        const x = cx + (ruido(i + k, j - k) - .5) * 14, y = cy + (ruido(j + k, i + 2 * k) - .5) * 9, h = 3 + ruido(i - k, j + k) * 2.5;
        if (!dentro([x, y], anel)) continue;
        // no plano, y cresce para o sul: a ponta do tufo fica ao norte (para cima na tela)
        tufos.push([[x - .55 * h, y - .7 * h], [x, y], [x + .05 * h, y - h], [x, y], [x + .6 * h, y - .65 * h]]);
      }
    }
  return tufos;
}

// Hachuras da colina: traços curtos da borda para dentro, mais longos onde a encosta mais se afasta da luz.
export function hachurasDeColina(anel) {
  const v = anel.slice(0, -1), area = v.reduce((t, p, i) => t + p[0] * v[(i + 1) % v.length][1] - v[(i + 1) % v.length][0] * p[1], 0) / 2;
  // Traços curtos e finos, de espaço quase fixo: a hachura marca a borda sombreada sem virar um pente.
  const lado = area > 0 ? 1 : -1, tracos = [], R = Math.sqrt(Math.abs(area) / Math.PI), espaco = Math.min(7, Math.max(4, R * .015));
  for (let i = 0; i < v.length; i++) {
    const a = v[i], b = v[(i + 1) % v.length], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    const n = [lado * dy / d, -lado * dx / d], sombra = n[0] * .6 + n[1] * .8;
    // Franja de tiques em volta da encosta, como em Shadowdale: curtos e espaçados na luz, longos e cerrados na sombra.
    const passo = sombra > 0 ? espaco : espaco * 1.8;
    for (let t = 0; t < d; t += passo) {
      const forca = Math.max(0, sombra), p = [a[0] + dx * t / d, a[1] + dy * t / d], comp = (4 + 12 * forca * forca) * (.75 + .5 * ruido(i, t));
      tracos.push([p, [p[0] - n[0] * comp, p[1] - n[1] * comp]]);
    }
  }
  return tracos;
}

// Anel da colina encolhido para o topo (k < 1), deslocado para a luz (alto à esquerda; no plano, y cresce para o sul).
export function anelDoTopo(anel, k) {
  const v = anel.slice(0, -1), cx = v.reduce((t, p) => t + p[0], 0) / v.length, cy = v.reduce((t, p) => t + p[1], 0) / v.length;
  const R = Math.sqrt(v.reduce((t, p) => t + (p[0] - cx) ** 2 + (p[1] - cy) ** 2, 0) / v.length), d = (1 - k) * R * .16;
  const pts = v.map(([x, y]) => [cx - d + (x - cx) * k, cy - d + (y - cy) * k]);
  return [...pts, pts[0]];
}

// Recorta uma reta (de a até b) pelo polígono: devolve os trechos que ficam dentro, amostrados a cada `passo` pés.
function recortar(a, b, anel, passo = 2) {
  const d = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(d / passo)), trechos = [];
  let atual = null;
  for (let i = 0; i <= n; i++) {
    const p = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n];
    if (dentro(p, anel)) { if (!atual) { atual = [p]; trechos.push(atual); } else atual[1] = p; }
    else atual = null;
  }
  return trechos.filter(t => t.length === 2);
}

// Plantação em faixas, como os campos de Shadowdale: faixas longas ao longo do eixo maior do campo, separadas por
// divisas, cada uma com sulcos finos e cerrados; algumas faixas levam os sulcos atravessados.
export function faixasDeLavoura(anel, largura = 40, entre = 3.5) {
  const v = anel.slice(0, -1), cx = v.reduce((t, p) => t + p[0], 0) / v.length, cy = v.reduce((t, p) => t + p[1], 0) / v.length;
  let sxx = 0, syy = 0, sxy = 0;
  for (const [x, y] of v) { sxx += (x - cx) ** 2; syy += (y - cy) ** 2; sxy += (x - cx) * (y - cy); }
  const th = Math.atan2(2 * sxy, sxx - syy) / 2, u = [Math.cos(th), Math.sin(th)], w = [-u[1], u[0]];
  const S = v.map(p => (p[0] - cx) * u[0] + (p[1] - cy) * u[1]), T = v.map(p => (p[0] - cx) * w[0] + (p[1] - cy) * w[1]);
  const s0 = Math.min(...S) - 2, s1 = Math.max(...S) + 2, t0 = Math.min(...T), t1 = Math.max(...T);
  const n = Math.max(1, Math.round((t1 - t0) / largura)), W = (t1 - t0) / n;
  const pt = (s, t) => [cx + u[0] * s + w[0] * t, cy + u[1] * s + w[1] * t];
  const divisas = [], sulcos = [];
  for (let i = 1; i < n; i++) divisas.push(...recortar(pt(s0, t0 + i * W), pt(s1, t0 + i * W), anel));
  for (let i = 0; i < n; i++) {
    const a = t0 + i * W + 1.5, b = t0 + (i + 1) * W - 1.5;
    // Faixas vizinhas alternam o tom do sulco, como as culturas diferentes lado a lado.
    const marcar = linhas => linhas.map(l => Object.assign(l, {tom: i % 2}));
    if (ruido(i, 3) > .28) for (let t = a; t <= b; t += entre) sulcos.push(...marcar(recortar(pt(s0, t), pt(s1, t), anel)));
    else for (let s = s0 + entre; s < s1; s += entre) sulcos.push(...marcar(recortar(pt(s, a), pt(s, b), anel)));
  }
  return {divisas, sulcos};
}

// Barranco: a linha da borda com uma franja de tiques para o lado de baixo, alternando longos e curtos.
export function tiquesDeBarranco(linha, passo = 5) {
  const tiques = [];
  let resto = 0, k = 0;
  for (let i = 1; i < linha.length; i++) {
    const a = linha[i - 1], b = linha[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
    for (let t = resto; t < d; t += passo, k++) {
      const p = [a[0] + (b[0] - a[0]) * t / d, a[1] + (b[1] - a[1]) * t / d], c = k % 2 ? 3.5 : 7;
      tiques.push([p, [p[0] + n[0] * c, p[1] + n[1] * c]]);
    }
    resto = (resto - d) % passo; if (resto < 0) resto += passo;
  }
  return tiques;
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

// Metade do telhado voltada para a sombra (sul e leste na tela), para dar volume ao telhado de duas águas.
function aguaNaSombra(anel, [m1, m2]) {
  const v = anel.slice(0, -1), lado = p => (m2[0] - m1[0]) * (p[1] - m1[1]) - (m2[1] - m1[1]) * (p[0] - m1[0]);
  const metade = v.filter(p => lado(p) > 0), outra = v.filter(p => lado(p) <= 0);
  const centro = ps => [ps.reduce((t, p) => t + p[0], 0) / ps.length, ps.reduce((t, p) => t + p[1], 0) / ps.length];
  const escura = (c => c[0] - c[1])(centro(metade)) > (c => c[0] - c[1])(centro(outra)) ? metade : outra;
  const ordenar = ps => { const c = centro([...ps, m1, m2]); return [...ps, m1, m2].sort((a, b) => Math.atan2(a[1] - c[1], a[0] - c[0]) - Math.atan2(b[1] - c[1], b[0] - c[0])); };
  return ordenar(escura);
}

export function suavizarLinha(pontos) {
  if (pontos.length < 3) return pontos;
  return [pontos[0], ...pontos.slice(1).flatMap((b, i) => {
    const a = pontos[i], interpolar = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    return [interpolar(.18), interpolar(.82)];
  }), pontos.at(-1)];
}

// Três passadas de Chaikin num anel fechado: tira as quinas do contorno desenhado com poucos pontos.
function suave(anel) {
  let v = anel.slice(0, -1);
  for (let k = 0; k < 3; k++) v = v.flatMap((a, i) => { const b = v[(i + 1) % v.length]; return [[a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]]; });
  return [...v, v[0]];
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
  const feicoes = [], origem = mapa.arvores?.[0]?.ponto ?? mapa.areas?.[0]?.poligono?.[0] ?? mapa.linhas?.[0]?.caminho?.[0];
  const base = origem ? plano(origem, raio) : null;
  const info = (a, q) => ({nome: a.nome, registro_id: a.registro_id ?? null, qualidade: a.qualidade, base: a.base ?? '', q});
  const tracos = (linhas, tipo, q) => { for (const l of linhas) feicoes.push(caminho(l.map(base.paraMapa), {tipo, q, ...(l.tom !== undefined ? {tom: l.tom} : {})})); };
  // Árvore de bosque: tem ao menos três vizinhas próximas; árvore isolada fica solta no chão.
  const arvores = base ? (mapa.arvores ?? []).map(a => [...base.paraPlano(a.ponto), a.raio_pes]) : [];
  const noBosque = ([x, y], r) => arvores.filter(([ax, ay, ar]) => Math.hypot(ax - x, ay - y) < 2.4 * (r + ar)).length > 3;
  for (const entrada of itensDoMapa(mapa)) {
    const {item, tipo: natureza} = entrada, q = quando(entrada);
    if (natureza === 'area') {
      const tipo = tipoDeArea[item.tipo] ?? 'clareira';
      const borda = tipo === 'colina' ? suave([...item.poligono.slice(0, -1), item.poligono[0]]) : item.poligono;
      feicoes.push(silhueta(borda, tipo, {...info(item, q), id: item.id, ...(tipo === 'edificacao' && item.cobertura ? {cobertura: item.cobertura} : {})}));
      if (tipo === 'edificacao') {
        const eixo = cumeeira(item.poligono);
        if (eixo) { feicoes.push(caminho(eixo, {tipo: 'cumeeira', q})); feicoes.push(silhueta(aguaNaSombra(item.poligono, eixo), 'agua-sombra', {q})); }
      }
      if (tipo === 'colina') {
        // Colina como em Shadowdale: borda em traço quebrado, anéis de nível para o topo, topo mais claro e franja de tiques.
        const p = borda.map(base.paraPlano);
        feicoes.push(caminho(borda, {tipo: 'borda-colina', q}));
        for (const [k, nivel] of [[.72, 1], [.46, 2]]) feicoes.push(silhueta(anelDoTopo(p, k).map(base.paraMapa), 'topo-colina', {q, nivel}));
        for (const k of [.82, .62, .42, .24]) feicoes.push(caminho(anelDoTopo(p, k).map(base.paraMapa), {tipo: 'relevo', q}));
        tracos(hachurasDeColina(p), 'hachura-colina', q);
      } else for (const curva of item.relevo ?? []) feicoes.push(caminho(suave([...curva, curva[0]]), {tipo: 'relevo', q}));
      if (tipo === 'clareira') tracos(tufosDeGrama(borda.map(base.paraPlano)), 'grama', q);
      if (tipo === 'lavoura') {
        const {divisas, sulcos} = faixasDeLavoura(item.poligono.map(base.paraPlano));
        tracos(divisas, 'divisa-lavoura', q); tracos(sulcos, 'sulco', q);
      }
    } else if (natureza === 'linha') {
      if (!item.caminho || item.caminho.length < 2) continue;
      // Os sulcos saem das faixas da própria lavoura; os traçados soltos do registro ficam de fora.
      if (item.tipo === 'sulco') continue;
      if (['cerca', 'talude'].includes(item.tipo)) {
        feicoes.push(caminho(item.caminho, {tipo: item.tipo, ...info(item, q), id: item.id}));
        if (item.tipo === 'talude') tracos(tiquesDeBarranco(item.caminho.map(base.paraPlano)), 'hachura-talude', q);
        continue;
      }
      feicoes.push(caminho(item.caminho, {tipo: item.tipo, ...info(item, q), id: item.id, ref: item.registro_id ?? '', viaRegional: false, temMargens: true}));
      feicoes.push(silhueta(faixa(item.caminho, meiaLargura[item.tipo] ?? 4, raio), item.tipo === 'estrada' ? 'faixa-estrada' : 'faixa-caminho', {q}));
    } else {
      const {paraPlano, paraMapa} = base, c = paraPlano(item.ponto), r = item.raio_pes;
      // No bosque, o chão de mata sob as copas funde as árvores numa massa só, de borda recortada em lóbulos.
      const bosque = noBosque(c, r);
      if (bosque) feicoes.push(silhueta(contornoDeCopa(c, r * 1.9, 1, 9).map(paraMapa), 'mata', {q}));
      // Dentro do bosque a copa leva tinta e sombra suaves: o desenho forte fica na borda da massa.
      // No bosque as copas se tocam, como num dossel; a árvore isolada mantém o raio do registro.
      const rc = bosque ? r * 1.3 : r;
      feicoes.push(silhueta(contornoDeCopa(c, rc).map(paraMapa), 'copa', {q, bosque}));
      feicoes.push(silhueta(contornoDeCopa([c[0] - rc * .16, c[1] - rc * .2], rc, .62, 5).map(paraMapa), 'luz-copa', {q, bosque}));
    }
  }
  if (base) for (const [linha, q] of chaoDeGrama(mapa, base, quando)) feicoes.push(caminho(linha.map(base.paraMapa), {tipo: 'grama', q}));
  return {type: 'FeatureCollection', features: feicoes};
}

// Chão aberto: touceiras bem esparsas em volta de cada coisa vista, fora das áreas desenhadas. Cada traço aparece junto com o item
// mais próximo (até ALCANCE pés), para o chão nunca revelar o que o personagem ainda não viu.
const ALCANCE = 320, CELULA = 160;
function chaoDeGrama(mapa, base, quando) {
  const ancoras = new Map(), areas = (mapa.areas ?? []).map(a => a.poligono.map(base.paraPlano));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const entrada of itensDoMapa(mapa)) {
    const q = quando(entrada);
    // Sob o bosque o chão fica coberto pelas copas: só áreas e caminhos ancoram a grama.
    if (entrada.tipo === 'arvore' || !Number.isFinite(q)) continue;
    for (const ponto of entrada.pontos) {
      const p = base.paraPlano(ponto), chave = Math.floor(p[0] / CELULA) + ',' + Math.floor(p[1] / CELULA);
      if (!ancoras.has(chave)) ancoras.set(chave, []);
      ancoras.get(chave).push([p[0], p[1], q]);
      x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]);
    }
  }
  if (!ancoras.size) return [];
  const caixa = [[x0 - ALCANCE, y0 - ALCANCE], [x1 + ALCANCE, y0 - ALCANCE], [x1 + ALCANCE, y1 + ALCANCE], [x0 - ALCANCE, y1 + ALCANCE], [x0 - ALCANCE, y0 - ALCANCE]];
  const saida = [];
  for (const linha of tufosDeGrama(caixa, 95)) {
    const [x, y] = linha[0];
    if (areas.some(a => dentro([x, y], a))) continue;
    let q = Infinity;
    const cx = Math.floor(x / CELULA), cy = Math.floor(y / CELULA);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++)
      for (const [ax, ay, aq] of ancoras.get((cx + i) + ',' + (cy + j)) ?? []) if (aq < q && Math.hypot(ax - x, ay - y) <= ALCANCE) q = aq;
    if (Number.isFinite(q)) saida.push([linha, q]);
  }
  return saida;
}
