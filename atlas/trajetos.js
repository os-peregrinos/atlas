// Funções puras dos trajetos da campanha: sem DOM nem Foundry. Distâncias em pés e milhas.
import { distancia, planoLocal, PES, PES_POR_MILHA } from './nucleo.js';

export function comprimento(caminho, raio) {
  return caminho.slice(1).reduce((total, p, i) => total + distancia(caminho[i], p, raio), 0);
}

// Ponto e trecho percorrido até a fração (0 a 1) do comprimento do caminho.
export function ate(caminho, fracao, raio) {
  const total = comprimento(caminho, raio);
  const alvo = Math.min(1, Math.max(0, fracao)) * total;
  let feito = 0;
  const andado = [caminho[0]];
  for (let i = 1; i < caminho.length; i++) {
    const passo = distancia(caminho[i - 1], caminho[i], raio);
    if (feito + passo >= alvo || i === caminho.length - 1) {
      const t = passo ? Math.min(1, (alvo - feito) / passo) : 0;
      const ponto = [caminho[i - 1][0] + (caminho[i][0] - caminho[i - 1][0]) * t, caminho[i - 1][1] + (caminho[i][1] - caminho[i - 1][1]) * t];
      return {ponto, andado: [...andado, ponto], restante: [ponto, ...caminho.slice(i)]};
    }
    feito += passo;
    andado.push(caminho[i]);
  }
  return {ponto: caminho[0], andado: [caminho[0]], restante: caminho};
}

// Onde cada personagem está no minuto t. Entre trechos, ele fica onde parou; antes do primeiro, no início.
export function posicoesEm(trechos, t, raio) {
  const porPersonagem = new Map();
  for (const trecho of trechos) for (const id of trecho.personagens) {
    if (!porPersonagem.has(id)) porPersonagem.set(id, []);
    porPersonagem.get(id).push(trecho);
  }
  const posicoes = new Map();
  for (const [id, lista] of porPersonagem) {
    lista.sort((a, b) => a.inicio - b.inicio);
    let atual = {ponto: lista[0].caminho[0], trecho: null, andando: false};
    for (const trecho of lista) {
      if (t < trecho.inicio) break;
      const fim = trecho.caminho[trecho.caminho.length - 1];
      if (t >= trecho.fim) atual = {ponto: fim, trecho, andando: false};
      else atual = {ponto: ate(trecho.caminho, (t - trecho.inicio) / (trecho.fim - trecho.inicio), raio).ponto, trecho, andando: true};
    }
    posicoes.set(id, atual);
  }
  return posicoes;
}

// O caminho que um personagem fez entre os minutos t0 e t1, pelos trechos de fato andados: dobra as mesmas
// esquinas do percurso, em vez de ligar as duas posições por uma reta. Parado, devolve um ponto só.
export function caminhoEntre(trechos, t0, t1, raio) {
  const pontos = [];
  const juntar = p => { const u = pontos.at(-1); if (!u || u[0] !== p[0] || u[1] !== p[1]) pontos.push(p); };
  for (const t of [...trechos].sort((a, b) => a.inicio - b.inicio)) {
    if (t.fim <= t0 || t.inicio >= t1) continue;
    const duracao = Math.max(1, t.fim - t.inicio);
    const a = Math.max(0, (t0 - t.inicio) / duracao), b = Math.min(1, (t1 - t.inicio) / duracao);
    const parte = ate(t.caminho, a, raio).restante;
    ate(parte, a < 1 ? (b - a) / (1 - a) : 0, raio).andado.forEach(juntar);
  }
  return pontos;
}

export function horaTexto(minutos) {
  // Arredonda antes de separar horas e minutos: 3h59,6 vira 04:00, nunca 03:60.
  const m = Math.round(minutos);
  return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
}

export function distanciaTexto(pes) {
  if (pes < 1000) return Math.round(pes).toLocaleString('pt-BR') + ' pés';
  const milhas = pes / PES_POR_MILHA;
  return milhas.toLocaleString('pt-BR', {maximumFractionDigits: milhas < 10 ? 2 : 1}) + (milhas === 1 ? ' milha' : ' milhas');
}

// Quando cada elemento do cenário entra na vista dos personagens: o primeiro minuto em que algum trecho
// passa a menos de `visao` pés de um de seus pontos. Infinity = nunca visto. Distâncias em pés.
export function revelacoes(itens, trechos, visaoPadrao, raio) {
  if (!trechos.length) return itens.map(() => Infinity);
  const plano = planoLocal(trechos[0].caminho[0], raio).paraPlano;
  const amostras = [];
  for (const t of trechos) {
    const total = comprimento(t.caminho, raio) / PES || 1;
    let feito = 0;
    for (let i = 1; i < t.caminho.length; i++) {
      const a = plano(t.caminho[i - 1]), b = plano(t.caminho[i]), len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.max(1, Math.ceil(len / 60));
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        const f = j / n;
        amostras.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, t.inicio + (t.fim - t.inicio) * ((feito + len * f) / total)]);
      }
      feito += len;
    }
  }
  return itens.map(item => {
    const alcance = (item.visao ?? visaoPadrao) ** 2;
    const reps = item.pontos.map(plano);
    let melhor = Infinity;
    for (const [x, y, t] of amostras) {
      if (t >= melhor) continue;
      for (const [rx, ry] of reps) if ((rx - x) ** 2 + (ry - y) ** 2 <= alcance) { melhor = t; break; }
    }
    return melhor;
  });
}
