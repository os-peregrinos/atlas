import { planoLocal as plano } from './nucleo.js';
import { ruido, dentro, recortar, texturas, copasDaMata, barranco, mouroes, juntasDoMuro, encolher, maiorLado, parede, cobertura, desfiar,
  aoLado, tracejar, percorrer, distanciaDaLinha, suavizarAberta, semear, pedra, tufo } from './texturas.js';
// Formas e paleta compartilhadas pelas plataformas do Atlas.
export const CORES_ATLAS = ['#c09a5b', '#b07062', '#7a92b8', '#a7849e', '#6f9a86'];

// Copa em lóbulos, como a árvore desenhada à mão: reentrâncias agudas entre lóbulos redondos.
export function contornoDeCopa(centro, raio, proporcao = 1, lobulos = 7) {
  const [x, y] = centro, fase = ((x * 7.3 + y * 3.1) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), passos = lobulos * 6;
  return Array.from({length: passos}, (_, i) => {
    const a = i * 2 * Math.PI / passos, lobo = Math.sqrt(Math.abs(Math.sin(lobulos * a / 2 + fase)));
    const r = raio * proporcao * (.86 + .14 * lobo) * (1 + .05 * Math.sin(2 * a + fase));
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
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
  const escura = (c => c[0] + c[1])(centro(metade)) > (c => c[0] + c[1])(centro(outra)) ? metade : outra;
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

// Vocabulário do registro. Os nomes antigos continuam valendo e caem no desenho equivalente.
const antigos = {pasto: 'pasto-baixo', clareira: 'pasto-baixo', lagoa: 'lago', 'colina-gramada': 'colina', talude: 'barranco-terra'};
export const tipoAtual = tipo => antigos[tipo] ?? tipo;
export const TERRENOS = ['pasto-baixo', 'pasto-alto', 'chao-batido', 'rio', 'lago', 'mar', 'brejo', 'pantano', 'charneca', 'rocha', 'areia', 'terra-seca'];
export const AREAS = [...TERRENOS, 'patio', 'lavoura', 'lavoura-vazia', 'colina', 'colina-rochosa', 'floresta', 'bosque', 'edificacao'];
export const LINHAS = ['estrada', 'caminho', 'trilha', 'rio', 'cerca', 'muro', 'barranco-terra', 'barranco-rocha', 'barranco-grama'];
export const PAREDES = ['madeira', 'pedra', 'mista'], COBERTURAS = ['palha', 'telha', 'pedra', 'madeira'];
// Largura padrão em pés: estrada larga, estrada fina, trilha e rio. `largura_pes` no registro vence o padrão.
const larguras = {estrada: 12, caminho: 8, trilha: 4, rio: 30};
const meiaDe = item => (item.largura_pes ?? larguras[item.tipo] ?? 8) / 2;

const centroDe = anel => { const v = anel.slice(0, -1); return [v.reduce((t, p) => t + p[0], 0) / v.length, v.reduce((t, p) => t + p[1], 0) / v.length]; };
// Pontos que representam cada elemento na vista dos personagens: o cenário aparece quando algum deles entra no alcance.
export function itensDoMapa(mapa) {
  const itens = [];
  for (const a of mapa.areas ?? []) itens.push({tipo: 'area', item: a, visao: a.visao_pes, pontos: [centroDe(a.poligono), ...a.poligono.slice(0, -1)]});
  for (const l of mapa.linhas ?? []) itens.push({tipo: 'linha', item: l, visao: l.visao_pes, pontos: l.caminho.filter((_, i) => i % Math.max(1, Math.floor(l.caminho.length / 8)) === 0)});
  for (const a of mapa.arvores ?? []) itens.push({tipo: 'arvore', item: a, visao: a.visao_pes, pontos: [a.ponto]});
  return itens;
}

// Feições da fonte "vila" do estilo, o mesmo vocabulário que a aventura solo usa, mais os materiais de cada coisa
// (terreno, traco e mancha levam a `tinta`; parede, telhado e fiada vestem a construção). `quando` dá o minuto em que
// cada item é visto (propriedade q); sem ele, tudo aparece desde o início.
export function feicoesDaCampanha(mapa, raio, quando = () => 0) {
  const feicoes = [], origem = mapa.arvores?.[0]?.ponto ?? mapa.areas?.[0]?.poligono?.[0] ?? mapa.linhas?.[0]?.caminho?.[0];
  const base = origem ? plano(origem, raio) : null;
  const info = (a, q) => ({nome: a.nome, registro_id: a.registro_id ?? null, qualidade: a.qualidade, base: a.base ?? '', q});
  // Sete casas decimais dão um centímetro: o desenho não muda e os dados pesam a metade.
  const noMapa = l => l.map(p => base.paraMapa(p).map(n => Math.round(n * 1e7) / 1e7));
  // Os traços do mesmo tipo de um item viajam numa feição só: o mapa fica leve mesmo com muito desenho.
  const tracos = (linhas, tipo, q, extras = {}) => {
    const lotes = new Map();
    for (const l of linhas) if (l.length > 1) lotes.set(l.tom, [...(lotes.get(l.tom) ?? []), noMapa(l)]);
    for (const [tom, coordinates] of lotes) feicoes.push({type: 'Feature', geometry: {type: 'MultiLineString', coordinates}, properties: {tipo, q, ...extras, ...(tom !== undefined ? {tom} : {})}});
  };
  const manchas = (aneis, tipo, q, extras = {}) => {
    if (aneis.length) feicoes.push({type: 'Feature', geometry: {type: 'MultiPolygon', coordinates: aneis.map(a => [noMapa(a)])}, properties: {tipo, q, ...extras}});
  };
  const vestir = ({tracos: t = {}, manchas: m = {}}, q, nivel = 'chao') => {
    for (const [tinta, aneis] of Object.entries(m)) manchas(aneis, 'mancha', q, {tinta, nivel});
    for (const [tinta, linhas] of Object.entries(t)) tracos(linhas, 'traco', q, {tinta, nivel});
  };
  const copa = ([x, y, r], q, bosque, mata = bosque) => {
    // No bosque, o chão de mata sob as copas funde as árvores numa massa só, de borda recortada em lóbulos;
    // a copa leva tinta e sombra suaves, e o desenho forte fica na borda da massa.
    if (mata) feicoes.push(silhueta(noMapa(contornoDeCopa([x, y], r * 1.9, 1, 9)), 'mata', {q}));
    const rc = bosque ? r * 1.3 : r;
    feicoes.push(silhueta(noMapa(contornoDeCopa([x, y], rc)), 'copa', {q, bosque}));
    feicoes.push(silhueta(noMapa(contornoDeCopa([x - rc * .16, y - rc * .2], rc, .62, 5)), 'luz-copa', {q, bosque}));
  };
  // Árvore de bosque: tem ao menos três vizinhas próximas; árvore isolada fica solta no chão.
  const arvores = base ? (mapa.arvores ?? []).map(a => [...base.paraPlano(a.ponto), a.raio_pes]) : [];
  const noBosque = ([x, y], r) => arvores.filter(([ax, ay, ar]) => Math.hypot(ax - x, ay - y) < 2.4 * (r + ar)).length > 3;
  const eixos = base ? (mapa.linhas ?? []).filter(l => ['estrada', 'caminho', 'trilha'].includes(l.tipo) && l.caminho?.length > 1).map(l => ({item: l, eixo: l.caminho.map(base.paraPlano), meia: meiaDe(l)})) : [];
  // Pedrisco da margem só onde a margem existe: some na boca dos cruzamentos.
  const naMargem = (p, item) => eixos.every(e => e.item === item || Math.hypot(p[0] - e.eixo[0][0], p[1] - e.eixo[0][1]) > 4000 || distanciaDaLinha(p, e.eixo) > e.meia);

  const desenharArea = (item, q) => {
    const tipo = tipoAtual(item.tipo), p = item.poligono.map(base.paraPlano), dados = {...info(item, q), id: item.id};
    if (tipo === 'edificacao') return construir(item, p, q, dados);
    if (tipo === 'colina' || tipo === 'colina-rochosa') {
      // Colina como em Shadowdale: borda em traço quebrado, anéis de nível para o topo, topo mais claro e franja de tiques.
      const borda = suave(p), material = tipo === 'colina' ? 'grama' : 'rocha';
      feicoes.push(silhueta(noMapa(borda), 'colina', {...dados, material}), caminho(noMapa(borda), {tipo: 'borda-colina', q, material}));
      for (const [k, nivel] of [[.72, 1], [.46, 2]]) feicoes.push(silhueta(noMapa(anelDoTopo(borda, k)), 'topo-colina', {q, nivel, material}));
      for (const k of [.82, .62, .42, .24]) feicoes.push(caminho(noMapa(anelDoTopo(borda, k)), {tipo: 'relevo', q, material}));
      tracos(hachurasDeColina(borda), 'hachura-colina', q, {material});
      if (material === 'rocha') {
        // Colina rochosa: afloramentos facetados perto do topo e pedras soltas na encosta.
        const topo = semear(anelDoTopo(borda, .5), 17, {chance: .85, semente: 2}).map(([x, y, s]) => pedra(x, y, 5 + s * 4.5, s)), soltas = semear(borda, 30, {chance: .5, semente: 4, recuo: 8}).map(([x, y, s]) => pedra(x, y, 2.4 + s * 3, s));
        const luz = topo.map(a => a.slice(0, -1).map(([x, y]) => [a[0][0] * .45 + x * .55 - 1, a[0][1] * .45 + y * .55 - 1])).map(v => [...v, v[0]]);
        vestir({manchas: {'faceta-escura': topo, 'faceta-clara': luz, pedra: soltas}, tracos: {'pedra-tinta': [...topo, ...soltas], fenda: luz}}, q);
      } else vestir({tracos: {grama: semear(borda, 40, {chance: .4, recuo: 14}).flatMap(([x, y, s]) => [tufo(x, y, 3 + s * 1.8)])}}, q);
      return;
    }
    if (tipo === 'floresta' || tipo === 'bosque') {
      const fechada = tipo === 'floresta';
      feicoes.push(silhueta(item.poligono, 'chao-mata', {...dados, material: tipo}));
      for (const c of copasDaMata(p, fechada)) copa(c, q, fechada);
      return;
    }
    if (tipo === 'lavoura' || tipo === 'lavoura-vazia') {
      const plantada = tipo === 'lavoura', {divisas, sulcos} = faixasDeLavoura(p, 40, plantada ? 7 : 4.2);
      feicoes.push(silhueta(item.poligono, 'lavoura', {...dados, material: plantada ? 'plantada' : 'vazia'}));
      tracos(divisas, 'divisa-lavoura', q); tracos(sulcos, 'sulco', q, {material: plantada ? 'plantada' : 'vazia'});
      // Com plantação, uma fileira de plantas corre sobre cada leira.
      if (plantada) tracos(sulcos, 'planta', q);
      return;
    }
    if (tipo === 'patio') { feicoes.push(silhueta(item.poligono, 'patio', dados)); vestir(texturas.patio(p), q, 'patio'); return; }
    const material = texturas[tipo] ? tipo : tipo === 'rio' ? 'rio' : 'pasto-baixo', desenho = texturas[material]?.(p) ?? {};
    feicoes.push(silhueta(item.poligono, 'terreno', {...dados, material}));
    vestir(desenho, q);
    for (const c of desenho.copas ?? []) copa(c, q, false);
    for (const curva of item.relevo ?? []) feicoes.push(caminho(suave([...curva, curva[0]]), {tipo: 'relevo', q}));
  };

  const construir = (item, p, q, dados) => {
    // A parede aparece em volta do telhado, como nas plantas de fazenda; sem parede no registro, o telhado cobre tudo.
    const lado = Math.min(...p.slice(1).map((b, i) => Math.hypot(b[0] - p[i][0], b[1] - p[i][1]))), material = item.cobertura === 'ardosia' ? 'pedra' : item.cobertura;
    const interno = item.parede ? encolher(p, Math.min(3, lado * .13)) : p, u = (e => e ? maiorLado(e) : maiorLado(p))(cumeeira(p));
    const pintura = {...(item.pintura_parede ? {pintura_parede: item.pintura_parede} : {}), ...(item.pintura_telhado ? {pintura_telhado: item.pintura_telhado} : {})};
    feicoes.push(silhueta(item.poligono, 'edificacao', {...dados, ...pintura, ...(item.cobertura ? {cobertura: item.cobertura} : {}), ...(item.parede ? {parede: item.parede} : {})}));
    if (item.parede) {
      const {juntas, blocos, toras} = parede(p, interno, item.parede);
      tracos(juntas, 'junta-parede', q, {parede: item.parede});
      manchas(blocos, 'canto-parede', q, {parede: 'pedra'}); manchas(toras, 'canto-parede', q, {parede: 'madeira'});
      feicoes.push(silhueta(noMapa(material === 'palha' ? desfiar(interno) : interno), 'telhado', {q, ...pintura, ...(material ? {cobertura: material} : {})}));
    }
    const eixo = cumeeira(interno);
    if (eixo) feicoes.push(silhueta(noMapa(aguaNaSombra(interno, eixo)), 'agua-sombra', {q}));
    if (material) tracos(cobertura(interno, material, u), 'fiada', q, {cobertura: material});
    if (eixo) feicoes.push(caminho(noMapa(eixo), {tipo: 'cumeeira', q}));
  };

  const desenharLinha = (item, q) => {
    if (!item.caminho || item.caminho.length < 2 || item.tipo === 'sulco') return; // os sulcos saem das faixas da própria lavoura
    const tipo = tipoAtual(item.tipo), p = item.caminho.map(base.paraPlano), dados = {...info(item, q), id: item.id};
    if (tipo === 'cerca') {
      feicoes.push(caminho(item.caminho, {tipo, ...dados, comMouroes: true}));
      manchas(mouroes(p), 'mourao', q);
      return;
    }
    if (tipo === 'muro') { feicoes.push(caminho(item.caminho, {tipo, ...dados})); tracos(juntasDoMuro(p), 'junta-muro', q); return; }
    if (tipo.startsWith('barranco-')) {
      const material = tipo.slice(9), b = barranco(p, material, item.largura_pes);
      feicoes.push(silhueta(noMapa(b.fita), 'barranco', {...dados, material}));
      manchas(b.claras, 'faceta-barranco', q, {material, tom: 1}); manchas(b.escuras, 'faceta-barranco', q, {material, tom: 0});
      tracos(b.degraus, 'hachura-barranco', q, {material});
      tracos([b.alto], 'borda-barranco', q, {material, tom: 1}); tracos([b.pe], 'borda-barranco', q, {material, tom: 0});
      vestir({manchas: {pedra: b.pedras}, tracos: {'pedra-tinta': b.pedras}}, q, 'barranco');
      return;
    }
    const meia = meiaDe(item);
    if (tipo === 'rio') {
      const eixo = suavizarAberta(p), margem = [...aoLado(eixo, meia), ...aoLado(eixo, -meia).reverse()];
      feicoes.push(silhueta(noMapa(margem), 'terreno', {...dados, material: 'rio'}));
      const corrente = [-.62, -.3, .05, .38, .66].flatMap((k, i) => tracejar(aoLado(eixo, meia * k), 30, 26, i + 3));
      vestir({tracos: {'onda-margem': [aoLado(eixo, meia * .86), aoLado(eixo, -meia * .86)], 'onda-clara': corrente}}, q);
      return;
    }
    feicoes.push(caminho(item.caminho, {tipo, ...dados, ...(item.registro_id ? {ref: item.registro_id} : {}), viaRegional: false, temMargens: true}));
    feicoes.push(silhueta(faixa(item.caminho, meia, raio), tipo === 'estrada' ? 'faixa-estrada' : tipo === 'trilha' ? 'faixa-trilha' : 'faixa-caminho', {q}));
    if (tipo === 'trilha') { vestir({tracos: {passo: tracejar(p, 5, 4, 3, 1)}}, q, 'via'); return; }
    const fase = Math.round(p[0][0] + p[0][1]), pedrisco = [];
    for (const l of [1, -1]) percorrer(aoLado(p, l * (meia + 1.6)), 5).forEach(({p: s}, i) => { if (ruido(i + fase, l + 3) > .62 && naMargem(s, item)) pedrisco.push([s, [s[0] + .05 + 2.2 * ruido(i, fase), s[1]]]); });
    const rodas = tipo === 'estrada' ? [.42, -.42].flatMap((k, i) => tracejar(aoLado(p, meia * k), 22, 12, i + fase)) : [];
    vestir({tracos: {rodado: rodas, seixo: pedrisco}}, q, 'via');
  };

  for (const entrada of itensDoMapa(mapa)) {
    const {item, tipo: natureza} = entrada, q = quando(entrada);
    if (natureza === 'area') desenharArea(item, q);
    else if (natureza === 'linha') desenharLinha(item, q);
    else { const c = base.paraPlano(item.ponto), r = item.raio_pes; copa([...c, r], q, noBosque(c, r)); }
  }
  if (base) {
    const porMinuto = new Map();
    for (const [linha, q] of chaoDeGrama(mapa, base, quando)) porMinuto.set(q, [...(porMinuto.get(q) ?? []), linha]);
    for (const [q, linhas] of porMinuto) tracos(linhas, 'grama', q);
  }
  return {type: 'FeatureCollection', features: feicoes};
}

// Chão aberto: touceiras bem esparsas em volta de cada coisa vista, fora das áreas desenhadas. Cada traço aparece junto com o item
// mais próximo (até ALCANCE pés), para o chão nunca revelar o que o personagem ainda não viu.
const ALCANCE = 320, CELULA = 160;
function chaoDeGrama(mapa, base, quando) {
  const ancoras = new Map(), areas = (mapa.areas ?? []).map(a => { const p = a.poligono.map(base.paraPlano), xs = p.map(q => q[0]), ys = p.map(q => q[1]); return {p, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys)}; });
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
    let q = Infinity;
    const cx = Math.floor(x / CELULA), cy = Math.floor(y / CELULA);
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++)
      for (const [ax, ay, aq] of ancoras.get((cx + i) + ',' + (cy + j)) ?? []) if (aq < q && Math.hypot(ax - x, ay - y) <= ALCANCE) q = aq;
    if (Number.isFinite(q) && !areas.some(a => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1 && dentro([x, y], a.p))) saida.push([linha, q]);
  }
  return saida;
}
