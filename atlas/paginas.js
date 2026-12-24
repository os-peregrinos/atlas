// Diário guardado em páginas, uma por capítulo. Cada gravação reenvia só as páginas que mudaram, e nenhuma mensagem
// ao servidor passa do limite: um capítulo grande se divide em mais de uma página. Puro (sem DOM nem Foundry):
// juntar(paginar(visao)) devolve a mesma visão, na mesma ordem, sem perder nada.

// Caracteres por página. Uma mensagem perto de 2 MB derrubava a conexão com o servidor do Foundry.
export const LIMITE = 400_000;

// Resumo curto de um texto (FNV-1a de 32 bits), para saber se uma página mudou sem compará-la inteira.
export function resumo(texto) {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0') + texto.length.toString(36);
}

const capituloDoId = id => Number(/^(\d+):/.exec(id ?? '')?.[1]) || 0;
const capituloDe = x => Number.isSafeInteger(x?.capitulo) ? x.capitulo : capituloDoId(x?.id);

// Cada peça da visão vira um item com a sua posição original:
//   ['r', i, ficha sem o histórico]  ['h', i, j, entrada do histórico]  ['m', camada, j, peça do mapa]  ['c', j, cena]
// A ficha fica no capítulo da sua última entrada; cada entrada, no seu capítulo; cada peça do mapa e cada cena, no dela.
function itensPorCapitulo(visao) {
  const capitulos = new Map();
  const por = (cap, item) => { if (!capitulos.has(cap)) capitulos.set(cap, []); capitulos.get(cap).push(item); };
  const ultimo = visao.ate_episodio ?? 0;
  (visao.registros ?? []).forEach((r, i) => {
    const {historico = [], ...ficha} = r;
    const caps = historico.map(h => h.episodio).filter(Number.isSafeInteger);
    por(caps.length ? Math.max(...caps) : ultimo, ['r', i, ficha]);
    historico.forEach((h, j) => por(Number.isSafeInteger(h.episodio) ? h.episodio : ultimo, ['h', i, j, h]));
  });
  for (const [camada, lista] of Object.entries(visao.mapa ?? {}))
    if (Array.isArray(lista)) lista.forEach((x, j) => por(capituloDe(x), ['m', camada, j, x]));
  (visao.cenas ?? []).forEach((c, j) => por(capituloDe(c), ['c', j, c]));
  return [...capitulos].sort(([a], [b]) => a - b);
}

// {cabeca, paginas:[{chave, nome, dados, hash}]}. A cabeça guarda o que não é de capítulo nenhum (quem é, até onde vai,
// a jornada, os heróis, a escala do mapa) e o resumo de cada página, para a leitura saber se tem todas.
export function paginar(visao, limite = LIMITE) {
  const {registros, mapa, cenas, ...resto} = visao;
  const paginas = [];
  for (const [cap, itens] of itensPorCapitulo(visao)) {
    let lote = [], tamanho = 2;
    const fechar = () => {
      const dados = JSON.stringify(lote), parte = paginas.filter(p => p.capitulo === cap).length + 1;
      paginas.push({capitulo:cap, chave:cap + (parte > 1 ? '.' + parte : ''), nome:'Capítulo ' + cap + (parte > 1 ? ' · ' + parte : ''),
        dados, hash:resumo(dados)});
      lote = []; tamanho = 2;
    };
    for (const item of itens) {
      const peso = JSON.stringify(item).length + 1;
      if (lote.length && tamanho + peso > limite) fechar();
      lote.push(item); tamanho += peso;
    }
    if (lote.length) fechar();
  }
  const escala = mapa ? Object.fromEntries(Object.entries(mapa).map(([k, v]) => [k, Array.isArray(v) ? [] : v])) : null;
  const cabeca = {...resto, mapa:escala, cenas:Array.isArray(cenas) ? [] : cenas, registros:[],
    paginas:Object.fromEntries(paginas.map(p => [p.chave, p.hash]))};
  return {cabeca, paginas:paginas.map(({capitulo, ...p}) => p)};
}

// Remonta a visão a partir da cabeça e dos itens de todas as páginas (em qualquer ordem).
export function juntar(cabeca, listas) {
  const {paginas, ...visao} = structuredClone(cabeca);
  const fichas = [], historicos = new Map();
  const mapa = visao.mapa, cenas = [];
  for (const itens of listas) for (const item of itens) {
    if (item[0] === 'r') fichas.push([item[1], item[2]]);
    else if (item[0] === 'h') { if (!historicos.has(item[1])) historicos.set(item[1], []); historicos.get(item[1]).push([item[2], item[3]]); }
    else if (item[0] === 'm') { if (mapa) (mapa[item[1]] ??= []).push([item[2], item[3]]); }
    else if (item[0] === 'c') cenas.push([item[1], item[2]]);
  }
  const emOrdem = lista => lista.sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  visao.registros = fichas.sort((a, b) => a[0] - b[0]).map(([i, ficha]) => ({...ficha, historico:emOrdem(historicos.get(i) ?? [])}));
  if (mapa) for (const camada of Object.keys(mapa)) if (Array.isArray(mapa[camada])) mapa[camada] = emOrdem(mapa[camada]);
  if (Array.isArray(visao.cenas)) visao.cenas = emOrdem(cenas);
  return visao;
}
