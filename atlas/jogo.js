// Regras de jogo do Atlas, puras (sem Foundry nem DOM): ficha viva, feitos, novidades, cartões do chat e viagem.
import { PES_POR_MILHA, PES } from './nucleo.js';
import { dataNoTempo } from './harptos.js';
import { romano } from './dom.js';

// Ficha viva: o que o HUD mostra de um ator de personagem (sistema dnd5e), lido ao vivo.
export function fichaViva(ator, efeitos = []) {
  if (!ator) return null;
  const s = ator.system ?? {};
  const pv = s.attributes?.hp ?? {};
  const xp = s.details?.xp ?? {};
  const numero = v => Number.isFinite(Number(v)) ? Number(v) : null;
  const condicoes = [...(ator.statuses ?? [])].map(id => {
    const e = efeitos.find(x => x.id === id);
    return {id, nome:e?.name ?? e?.label ?? id, img:e?.img ?? e?.icon ?? null};
  });
  return {
    nome:ator.name,
    pv:numero(pv.value), pvMax:numero(pv.max), pvTemp:numero(pv.temp) || 0,
    nivel:numero(s.details?.level),
    xp:numero(xp.value), xpMin:numero(xp.min) ?? 0, xpMax:numero(xp.max),
    condicoes
  };
}
export const fracao = (valor, max, min = 0) => (Number.isFinite(valor) && Number.isFinite(max) && max > min)
  ? Math.max(0, Math.min(1, (valor - min) / (max - min))) : 0;

// Novidades: a assinatura de uma ficha muda quando ela ganha acontecimentos, pistas ou outro estado.
export const assinatura = f => [(f.historico ?? []).length, (f.pistas ?? f.rumores ?? []).length, f.situacao ?? ''].join('|');
export function novidades(fichas, vistos) {
  if (!vistos) return new Set(fichas.map(f => f.id));
  return new Set(fichas.filter(f => vistos[f.id] !== assinatura(f)).map(f => f.id));
}
export const marcarVistas = fichas => Object.fromEntries(fichas.map(f => [f.id, assinatura(f)]));

// Feitos: conquistas calculadas dos dados. Só aparecem os já alcançados; nunca se mostra quanto falta.
const marcos = {
  milhas:   {limites:[1, 10, 50, 100, 250, 500, 1000], icone:'fa-shoe-prints', titulo:n => n === 1 ? 'Primeira milha' : n + ' milhas de estrada', texto:n => 'Percorreu ' + n + (n === 1 ? ' milha' : ' milhas') + ' a pé, a cavalo ou de carroça.'},
  lugares:  {limites:[1, 5, 10, 25, 50, 100], icone:'fa-location-dot', titulo:n => n === 1 ? 'Primeiro passo' : n + ' lugares conhecidos', texto:n => 'Conhece ' + n + (n === 1 ? ' lugar.' : ' lugares.')},
  rostos:   {limites:[1, 10, 25, 50, 100, 200], icone:'fa-user', titulo:n => n === 1 ? 'Primeiro encontro' : n + ' rostos', texto:n => 'Cruzou com ' + n + (n === 1 ? ' pessoa.' : ' pessoas.')},
  pistas:   {limites:[1, 10, 25, 50, 100], icone:'fa-ear-listen', titulo:n => n === 1 ? 'Ouvido atento' : n + ' pistas', texto:n => 'Juntou ' + n + (n === 1 ? ' pista.' : ' pistas.')},
  cumpridas:{limites:[1, 5, 10, 25], icone:'fa-flag-checkered', titulo:n => n === 1 ? 'Palavra cumprida' : n + ' missões cumpridas', texto:n => 'Cumpriu ' + n + (n === 1 ? ' missão.' : ' missões.')},
  combates: {limites:[1, 5, 10, 25, 50], icone:'fa-khanda', titulo:n => n === 1 ? 'Batismo de aço' : n + ' batalhas', texto:n => 'Sobreviveu a ' + n + (n === 1 ? ' batalha.' : ' batalhas.')},
  criaturas:{limites:[1, 5, 10, 25], icone:'fa-paw', titulo:n => n === 1 ? 'Primeira fera' : n + ' criaturas no bestiário', texto:n => 'Registrou ' + n + (n === 1 ? ' criatura.' : ' criaturas.')},
  cacadas:  {limites:[1, 5, 10, 25], icone:'fa-skull', titulo:n => n === 1 ? 'Primeiro de sua espécie' : 'Caçador de ' + n + ' feras', texto:n => 'Enfrentou ' + n + (n === 1 ? ' espécie de fera em batalha.' : ' espécies de fera em batalha.')},
  nomes:    {limites:[1, 5, 10], icone:'fa-mask', titulo:n => n === 1 ? 'O nome por trás do rosto' : n + ' nomes revelados', texto:n => 'Descobriu o verdadeiro nome de ' + n + (n === 1 ? ' figura.' : ' figuras.')}
};
const cumprida = f => /conclu|cumprid/i.test(f.situacao ?? '');
const hora = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + 'h' + String(Math.round(m % 60)).padStart(2, '0');

export function feitos(codice, mapa = null) {
  const saida = [];
  const contar = (chave, itens) => {
    for (const n of marcos[chave].limites) {
      if (itens.length < n) break;
      const m = marcos[chave];
      saida.push({id:chave + '-' + n, grupo:chave, icone:m.icone, titulo:m.titulo(n), texto:m.texto(n), quando:itens[n - 1].quando ?? ''});
    }
  };
  // As fichas vêm em ordem do primeiro encontro, para que o feito leve a data de quando foi alcançado.
  const porTipo = c => codice.fichas.filter(f => f.categoria === c && !f.pertence_a)
    .sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0)).map(f => ({quando:f.primeira}));
  if (mapa?.trechos?.length) {
    let pes = 0;
    const milhas = [];
    for (const t of [...mapa.trechos].sort((a, b) => a.fim - b.fim)) {
      const v = Number(t.distancia?.valor) || 0;
      pes += t.distancia?.unidade === 'milhas' ? v * PES_POR_MILHA : v;
      while (milhas.length < Math.floor(pes / PES_POR_MILHA)) milhas.push({quando:[dataNoTempo(mapa.dia, t.fim), hora(t.fim)].filter(Boolean).join(', ')});
    }
    contar('milhas', milhas);
  }
  contar('lugares', porTipo('local'));
  contar('rostos', porTipo('npc'));
  contar('pistas', codice.fichas.flatMap(f => f.pistas.map(() => ({quando:f.primeira}))));
  contar('cumpridas', codice.fichas.filter(f => f.categoria === 'missao' && cumprida(f)).map(f => ({quando:f.primeira})));
  contar('combates', porTipo('combate'));
  contar('criaturas', porTipo('criatura'));
  const primeiraBatalha = f => [...(f.batalhas ?? [])].sort((a, b) => (a.capitulo ?? 0) - (b.capitulo ?? 0))[0];
  contar('cacadas', codice.fichas.filter(f => f.categoria === 'criatura' && f.batalhas?.length)
    .map(f => primeiraBatalha(f)).sort((a, b) => (a.capitulo ?? 0) - (b.capitulo ?? 0)).map(b => ({quando:b.quando})));
  contar('nomes', codice.fichas.filter(f => f.revelado).sort((a, b) => a.revelado.capitulo - b.revelado.capitulo)
    .map(f => ({quando:'Capítulo ' + romano(f.revelado.capitulo)})));
  // Marcos da história: cada um nomeia o que aconteceu (a batalha vencida, o escrito lido, o nome descoberto, a missão
  // cumprida), em ordem de capítulo. Vêm depois dos de contagem e só do que esta visão tem.
  const narrativo = (id, icone, titulo, texto, quando, capitulo) => ({id:'historia-' + id, grupo:'narrativo', icone, titulo, texto, quando, capitulo:capitulo ?? 0});
  const historia = [
    ...codice.fichas.filter(f => f.categoria === 'combate').map(f => narrativo(f.id, 'fa-shield-halved', 'Sobreviveu: ' + f.nome, 'Saiu de pé desta batalha.', f.primeira, f.historico[0]?.episodio)),
    ...codice.fichas.filter(f => f.escrito?.texto).map(f => narrativo(f.id, 'fa-feather', 'Leu: ' + f.nome, 'Conhece as palavras deste escrito.', f.escrito.capitulo ? 'Capítulo ' + romano(f.escrito.capitulo) : '', f.escrito.capitulo)),
    ...codice.fichas.filter(f => f.revelado).map(f => narrativo(f.id, 'fa-mask', 'Descobriu: ' + f.nome, 'Antes, ' + f.revelado.antes + '.', 'Capítulo ' + romano(f.revelado.capitulo), f.revelado.capitulo)),
    ...codice.fichas.filter(f => f.categoria === 'missao' && cumprida(f)).map(f => narrativo(f.id, 'fa-flag-checkered', 'Cumpriu: ' + f.nome, f.situacao, f.primeira, f.historico[0]?.episodio))
  ].sort((a, b) => a.capitulo - b.capitulo);
  return [...saida, ...historia];
}

// Cartão do chat: HTML com o texto escapado. Só leva o que quem compartilha está vendo.
const escapar = t => String(t ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[c]);
export function cartaoDoChat({icone, rotulo, titulo, linhas = [], rodape = ''}) {
  // A tinta vai também no próprio elemento: o tema escuro do chat clareia o texto, e o pergaminho é claro.
  return '<div class="atlas-cartao" style="color:#2b2117">'
    + '<header style="color:#5a4526"><i class="fa-solid ' + escapar(icone) + '" style="color:#7a2e22"></i><span style="color:#5a4526">' + escapar(rotulo) + '</span></header>'
    + '<h3 style="color:#2a1d13">' + escapar(titulo) + '</h3>'
    + linhas.filter(Boolean).map(l => '<p style="color:#2b2117">' + escapar(l) + '</p>').join('')
    + (rodape ? '<footer style="color:#5a4526">' + escapar(rodape) + '</footer>' : '')
    + '</div>';
}

// Viagem (regras de 5e): lento 2 mi/h, normal 3 mi/h, rápido 4 mi/h; um dia de marcha tem 8 horas.
export const ritmos = {lento:{nome:'Lento', mph:2}, normal:{nome:'Normal', mph:3}, rapido:{nome:'Rápido', mph:4}};
export function tempoDeViagem(metros, ritmo = 'normal') {
  const milhas = metros / PES / PES_POR_MILHA;
  const minutos = Math.round(milhas / ritmos[ritmo].mph * 60);
  // No mundo, cada dia de marcha completo leva 24 horas (marcha, acampamento e descanso).
  const dias = Math.floor(minutos / 480), resto = minutos % 480;
  return {milhas, minutos, dias, resto, noMundo:dias * 1440 + resto};
}
export function duracao(minutos) {
  const d = Math.floor(minutos / 480), r = minutos % 480, h = Math.floor(r / 60), m = r % 60;
  return [d && d + (d === 1 ? ' dia de marcha' : ' dias de marcha'), h && h + ' h', (m || (!d && !h)) && m + ' min'].filter(Boolean).join(' e ');
}
