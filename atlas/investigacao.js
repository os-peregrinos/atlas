// Investigação: reúne por missão as pistas, os escritos, o que foi contado do passado e quem está envolvido.
// Puro (sem DOM, sem Foundry): tudo sai do códice de uma visão, então o jogador só junta o que o personagem dele sabe.
import { normalizar } from './codice.js';

export const encerrada = situacao => /cumprid|conclu|fracass|falh|abandon|encerr/i.test(situacao ?? '');
const fracassada = situacao => /fracass|falh|abandon/i.test(situacao ?? '');
const porCapitulo = (a, b) => (a.capitulo ?? 0) - (b.capitulo ?? 0);

export function montarInvestigacao(codice) {
  const daMissao = new Map(), doItem = new Map();
  const somar = (mapa, chave, p) => {
    if (!chave) return;
    if (!mapa.has(chave)) mapa.set(chave, []);
    if (!mapa.get(chave).includes(p)) mapa.get(chave).push(p);
  };
  const ehMissao = id => codice.ficha(id)?.categoria === 'missao';
  const pistas = codice.fichas.flatMap(f => f.pistas.map((p, i) => ({...p, id:f.id + '|' + i, ficha:f.id,
    missoes:[...new Set([f.id, ...(p.missoes ?? [])])].filter(ehMissao), item:codice.ficha(p.item) ? p.item : null
  }))).sort(porCapitulo);
  for (const p of pistas) {
    for (const m of p.missoes) somar(daMissao, m, p);
    somar(doItem, p.item, p);
    if (codice.ficha(p.ficha).categoria === 'documento') somar(doItem, p.ficha, p);
  }
  const ligadas = (f, ...categorias) => f.ligacoes.filter(id => categorias.includes(codice.ficha(id).categoria));
  // Itens de que saíram as pistas primeiro; depois os que só aparecem ligados à missão.
  const origens = (pistas, categoria) => pistas.map(p => p.item).filter(id => id && codice.ficha(id).categoria === categoria);
  const missoes = codice.fichas.filter(f => f.categoria === 'missao').map(f => {
    const minhas = daMissao.get(f.id) ?? [];
    return {
      id:f.id, nome:f.nome, situacao:(f.situacao || 'Aberta').replace(/\.$/, ''), objetivo:f.objetivo || f.resumo,
      estado:fracassada(f.situacao) ? 'perdida' : encerrada(f.situacao) ? 'cumprida' : 'aberta',
      pedido_por:f.pedido_por, assumida_por:f.assumida_por, primeira:f.primeira, pistas:minhas, ecos:f.ecos, passos:f.historico,
      escritos:[...new Set([...origens(minhas, 'documento'), ...ligadas(f, 'documento')])],
      rostos:ligadas(f, 'npc', 'sociedade'), lugares:ligadas(f, 'local'), achados:[...new Set([...origens(minhas, 'item'), ...ligadas(f, 'item')])]
    };
  }).sort((a, b) => Number(a.estado !== 'aberta') - Number(b.estado !== 'aberta') || b.pistas.length - a.pistas.length || a.nome.localeCompare(b.nome, 'pt'));
  const escritos = codice.fichas.filter(f => f.categoria === 'documento').map(f => ({
    id:f.id, nome:f.nome, resumo:f.resumo, primeira:f.primeira, ordem:f.ordem, escrito:f.escrito, pistas:doItem.get(f.id) ?? [], passos:f.historico,
    missoes:missoes.filter(m => m.escritos.includes(f.id)).map(m => m.id),
    ligacoes:f.ligacoes.filter(id => !ehMissao(id) && codice.ficha(id).categoria !== 'documento')
  })).sort((a, b) => (a.ordem < b.ordem ? -1 : a.ordem > b.ordem ? 1 : 0) || a.nome.localeCompare(b.nome, 'pt'));
  // O mesmo relato costuma tocar várias fichas: aparece uma vez só, com todas elas.
  const relatos = new Map();
  for (const f of codice.fichas) for (const e of f.ecos) {
    const chave = e.titulo + '|' + (e.contado_em ?? '');
    if (!relatos.has(chave)) relatos.set(chave, {...e, fichas:[]});
    relatos.get(chave).fichas.push(f.id);
  }
  return {missoes, pistas, escritos, ecos:[...relatos.values()],
    missao:id => missoes.find(m => m.id === id) ?? null, escrito:id => escritos.find(e => e.id === id) ?? null};
}

// Pistas reunidas pela missão a que servem, na ordem das missões. Uma pista que serve a duas aparece nas duas;
// as que ainda não servem a nenhuma ficam juntas no fim (missao: null).
export function pistasPorMissao(caso, pistas = caso.pistas) {
  return [...caso.missoes.map(m => ({missao:m, pistas:pistas.filter(p => p.missoes.includes(m.id))})),
    {missao:null, pistas:pistas.filter(p => !p.missoes.length)}].filter(g => g.pistas.length);
}

// Procura por todas as palavras, em qualquer ordem, sem acento nem maiúscula.
export function contemTermo(termo, ...textos) {
  const alvo = normalizar(textos.filter(Boolean).join(' '));
  return normalizar(termo).split(' ').filter(Boolean).every(p => alvo.includes(p));
}

// Quadro de investigação: as pistas que o jogador fixou, com anotação e ligação entre elas.
// extra: {ler, gravar} dados pelo Foundry; sem eles (no site) não há quadro.
export function quadroDe(extra) {
  if (!extra) return null;
  const dados = {pinos:[], ...structuredClone(extra.ler() ?? {})};
  const salvar = () => extra.gravar(structuredClone(dados));
  const fixada = (ficha, texto) => dados.pinos.some(p => p.ficha === ficha && p.texto === texto);
  return {
    get pinos() { return dados.pinos; }, salvar, fixada,
    fixar(p) {
      if (fixada(p.ficha, p.texto)) return;
      dados.pinos.push({id:globalThis.crypto?.randomUUID?.() ?? String(Date.now()), ficha:p.ficha, texto:p.texto, tipo:p.tipo, nota:'', ligada:null});
      salvar();
    },
    tirar(id) {
      dados.pinos = dados.pinos.filter(p => p.id !== id);
      for (const p of dados.pinos) if (p.ligada === id) p.ligada = null;
      salvar();
    }
  };
}
