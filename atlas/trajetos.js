// Funções puras dos trajetos da campanha: sem DOM nem Foundry. Distâncias em pés e milhas.
import { distancia } from './nucleo.js';

const PES = 0.3048;
export const pesPorMilha = 5280;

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

export function horaTexto(minutos) {
  return String(Math.floor(minutos / 60) % 24).padStart(2, '0') + ':' + String(Math.round(minutos % 60)).padStart(2, '0');
}

export function distanciaTexto(pes) {
  if (pes < 1000) return Math.round(pes).toLocaleString('pt-BR') + ' pés';
  const milhas = pes / pesPorMilha;
  return milhas.toLocaleString('pt-BR', {maximumFractionDigits: milhas < 10 ? 2 : 1}) + (milhas === 1 ? ' milha' : ' milhas');
}

export const metrosParaPes = metros => metros / PES;
