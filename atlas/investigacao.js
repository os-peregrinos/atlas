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

// Mural das missões. A teia liga cada missão ao que as pistas dela apontam: a ficha de que a pista é e o item de que
// ela saiu. Dela saem dois desenhos, puros e determinísticos (a mesma visão desenha sempre o mesmo mural):
// - foco: uma ficha no meio de três colunas (ela, os vizinhos, os vizinhos dos vizinhos), para puxar um fio por vez;
// - visão geral: as missões de um lado e o que serve a mais de uma do outro, ordenados para os fios se cruzarem pouco.
// Nada sai da teia: as missões encerradas só ficam esmaecidas, ou de fora quando se pede só as abertas.
const ordemDosTipos = ['documento', 'npc', 'sociedade', 'local', 'item', 'criatura', 'divindade', 'magia', 'combate'];
// O primeiro anel do foco é uma coluna de cartões (o nome dentro); os fios saem das bordas deles e não cruzam nomes.
export const MURAL = {largura:720, linha:26, margem:34, cartao:230};

export function teiaDasMissoes(caso, codice) {
  const usos = new Map();
  const missoes = caso.missoes.map(m => {
    const fichas = [...new Set(m.pistas.flatMap(p => [p.item, p.ficha]))].filter(id => id && id !== m.id && !caso.missao(id) && codice.ficha(id));
    for (const id of fichas) usos.set(id, [...(usos.get(id) ?? []), m.id]);
    return {id:m.id, nome:m.nome, estado:m.estado, tipo:'missao', fichas, ultimo:Math.max(0, ...m.pistas.map(p => p.capitulo ?? 0))};
  });
  const fichas = [...usos].map(([id, ms]) => {
    const f = codice.ficha(id);
    return {id, nome:f.nome, tipo:f.categoria, missoes:ms};
  });
  const porId = new Map([...missoes, ...fichas].map(n => [n.id, n]));
  return {missoes, fichas, no:id => porId.get(id) ?? null,
    // Para abrir o mural: a missão aberta com a pista mais recente.
    inicial:() => [...missoes].filter(m => m.fichas.length).sort((a, b) => Number(b.estado === 'aberta') - Number(a.estado === 'aberta') || b.ultimo - a.ultimo)[0]?.id ?? null};
}

const porNome = (a, b) => a.nome.localeCompare(b.nome, 'pt');
const porTipo = (a, b) => ordemDosTipos.indexOf(a.tipo) - ordemDosTipos.indexOf(b.tipo);
const vizinhos = (teia, n) => (n.tipo === 'missao' ? n.fichas : n.missoes).map(teia.no);
// Baricentro: cada nó vai para a média das posições dos vizinhos na outra coluna (a heurística clássica para duas camadas).
function baricentro(coluna, fixa, ligados) {
  const pos = new Map(fixa.map((n, i) => [n.id, i]));
  const media = n => { const v = ligados(n).map(id => pos.get(id)).filter(i => i !== undefined); return v.length ? v.reduce((s, i) => s + i, 0) / v.length : Infinity; };
  return coluna.map((n, i) => [media(n), i, n]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]);
}
function empilhar(coluna, x, topo, passo) { coluna.forEach((n, i) => Object.assign(n, {x, y:topo + i * passo})); }
const quantosCruzam = (fios, y) => {
  let n = 0;
  for (let i = 0; i < fios.length; i++) for (let j = i + 1; j < fios.length; j++) {
    const [a, b] = [fios[i], fios[j]];
    if ((y.get(a.de) - y.get(b.de)) * (y.get(a.para) - y.get(b.para)) < 0) n++;
  }
  return n;
};

export function visaoGeralDoMural(teia, {encerradas = true} = {}) {
  const {largura, linha, margem} = MURAL;
  const valem = m => encerradas || m.estado === 'aberta';
  const fichas = teia.fichas.map(f => ({...f, missoes:f.missoes.filter(id => valem(teia.no(id)))})).filter(f => f.missoes.length > 1);
  const usadas = new Set(fichas.flatMap(f => f.missoes));
  let esquerda = teia.missoes.filter(m => usadas.has(m.id)).map(m => ({...m}));
  let direita = fichas.sort((a, b) => b.missoes.length - a.missoes.length || porNome(a, b));
  const daFicha = new Map(fichas.map(f => [f.id, f.missoes]));
  const daMissao = id => fichas.filter(f => f.missoes.includes(id)).map(f => f.id);
  for (let volta = 0; volta < 8; volta++) {
    direita = baricentro(direita, esquerda, f => daFicha.get(f.id));
    esquerda = baricentro(esquerda, direita, m => daMissao(m.id));
  }
  const altura = margem * 2 + Math.max(esquerda.length, direita.length, 1) * linha;
  const centrar = col => margem + (altura - margem * 2 - col.length * linha) / 2 + linha / 2;
  empilhar(esquerda, largura * .36, centrar(esquerda), linha);
  empilhar(direita, largura * .62, centrar(direita), linha);
  esquerda.forEach(n => { n.lado = 'esquerda'; }); direita.forEach(n => { n.lado = 'direita'; n.grau = n.missoes.length; });
  const fios = fichas.flatMap(f => f.missoes.map(m => ({de:m, para:f.id, estado:teia.no(m).estado})));
  const y = new Map([...esquerda, ...direita].map(n => [n.id, n.y]));
  return {modo:'geral', nos:[...esquerda, ...direita], fios, altura, cruzamentos:quantosCruzam(fios, y)};
}

export function focoDoMural(teia, id, {encerradas = true} = {}) {
  const {largura, linha, margem} = MURAL;
  const centro = teia.no(id);
  if (!centro) return null;
  const valem = n => n.tipo !== 'missao' || encerradas || n.estado === 'aberta';
  // Primeiro anel: os vizinhos do centro; os de uma missão vêm agrupados por tipo de ficha.
  let anel = vizinhos(teia, centro).filter(valem).map(n => ({...n}));
  anel.sort(centro.tipo === 'missao' ? (a, b) => porTipo(a, b) || b.missoes.length - a.missoes.length || porNome(a, b) : (a, b) => Number(a.estado !== 'aberta') - Number(b.estado !== 'aberta') || porNome(a, b));
  const noAnel = new Set(anel.map(n => n.id));
  // Segundo anel: o que os vizinhos ligam além do centro; de uma ficha, só o que serve a duas ou mais missões do anel.
  const contagem = new Map();
  for (const n of anel) for (const v of vizinhos(teia, n)) if (v.id !== centro.id && !noAnel.has(v.id) && valem(v)) contagem.set(v.id, (contagem.get(v.id) ?? 0) + 1);
  let fora = [...contagem].filter(([, c]) => centro.tipo === 'missao' || c > 1).map(([v]) => ({...teia.no(v)}));
  const ligadosAoAnel = n => vizinhos(teia, n).map(v => v.id).filter(v => noAnel.has(v));
  fora = baricentro(fora.sort(porNome), anel, ligadosAoAnel);
  // Cabeçalhos de grupo ocupam uma linha cada no primeiro anel.
  const grupos = [];
  let linhaAtual = 0;
  const anelComGrupos = [];
  for (const n of anel) {
    const chave = centro.tipo === 'missao' ? n.tipo : n.estado;
    if (grupos.at(-1)?.chave !== chave) { grupos.push({chave, linha:linhaAtual++}); }
    anelComGrupos.push([n, linhaAtual++]);
  }
  const linhas = Math.max(linhaAtual, fora.length, 1);
  const altura = margem * 2 + linhas * linha;
  const topo = col => margem + (linhas - col) * linha / 2 + linha / 2;
  const x = [largura * .07, largura * .29, largura * .68];
  const meio = {...centro, x:x[0], y:altura / 2, anel:0};
  const t1 = topo(linhaAtual);
  for (const [n, l] of anelComGrupos) Object.assign(n, {x:x[1], y:t1 + l * linha, anel:1});
  for (const g of grupos) g.y = t1 + g.linha * linha;
  empilhar(fora, x[2], topo(fora.length), linha);
  fora.forEach(n => { n.anel = 2; });
  const estadoDe = (a, b) => [a, b].map(teia.no).find(n => n.tipo === 'missao')?.estado ?? 'aberta';
  const fios = [...anel.map(n => ({de:meio.id, para:n.id, estado:estadoDe(meio.id, n.id)})),
    ...fora.flatMap(n => ligadosAoAnel(n).map(v => ({de:v, para:n.id, estado:estadoDe(v, n.id)})))];
  return {modo:'foco', centro:meio.id, nos:[meio, ...anel, ...fora], fios, grupos:grupos.map(({chave, y}) => ({chave, y})), altura};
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
