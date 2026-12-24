// Mesa do mestre e álbum de cada visão, puros (sem DOM nem Foundry): tudo sai do códice e do mapa gravados.
// Nada é resumido no lugar do registro: cada linha aponta para a ficha onde a coisa está inteira.
import { normalizar } from './codice.js';
import { encerrada } from './investigacao.js';

const primeiroNome = nome => normalizar(String(nome ?? '').split(' ')[0]);
const porCapitulo = (lista, capituloDe) => {
  const grupos = new Map();
  for (const x of lista) {
    const c = capituloDe(x) ?? 0;
    if (!grupos.has(c)) grupos.set(c, []);
    grupos.get(c).push(x);
  }
  return [...grupos].sort(([a], [b]) => b - a).map(([capitulo, itens]) => ({capitulo, itens}));
};

// Fios em aberto: as missões que não se encerraram, os mistérios e os escritos que ninguém conseguiu ler.
export function fiosEmAberto(codice) {
  const missoes = codice.fichas.filter(f => f.categoria === 'missao' && !encerrada(f.situacao))
    .map(f => ({ficha:f.id, nome:f.nome, situacao:f.situacao || 'Aberta', assumida_por:f.assumida_por ?? [], capitulo:f.historico[0]?.episodio ?? null}));
  const misterios = codice.fichas.flatMap(f => f.pistas.filter(p => p.tipo === 'Mistério')
    .map(p => ({ficha:f.id, nome:f.nome, texto:p.texto, capitulo:p.capitulo, ouvido_por:p.ouvido_por ?? []})));
  const ilegiveis = codice.fichas.filter(f => f.categoria === 'documento' && f.escrito && !f.escrito.texto && !f.escrito.imagem)
    .map(f => ({ficha:f.id, nome:f.nome, aparencia:f.escrito.aparencia ?? '', capitulo:f.escrito.capitulo ?? null}));
  return {missoes, misterios:porCapitulo(misterios, m => m.capitulo), ilegiveis};
}

// Quem sabe o quê: cada pista, escrito e nome revelado, e quais personagens já o têm.
// personagens: [{id, nome, cor}]; outras: as visões de cada personagem (para os nomes revelados).
export function quemSabe(codice, personagens, outras = []) {
  const ids = new Map(personagens.map(p => [primeiroNome(p.nome), p.id]));
  const quem = nomes => [...new Set((nomes ?? []).map(n => ids.get(primeiroNome(n))).filter(Boolean))];
  const itens = [];
  for (const f of codice.fichas) for (const p of f.pistas)
    itens.push({tipo:p.tipo || 'Pista', ficha:f.id, nome:f.nome, texto:p.texto, capitulo:p.capitulo, sabem:quem(p.ouvido_por)});
  for (const f of codice.fichas) if (f.escrito?.texto)
    itens.push({tipo:'Escrito', ficha:f.id, nome:f.nome, texto:'As palavras de ' + f.nome, capitulo:f.escrito.capitulo ?? f.historico[0]?.episodio ?? null, sabem:quem(f.escrito.lido_por)});
  const visaoDe = new Map(outras.map(v => [v.diario, v]));
  for (const f of codice.fichas) if (f.revelado) {
    const sabem = personagens.filter(p => {
      const r = (visaoDe.get(p.diario)?.registros ?? []).find(x => x.id === f.id);
      return r && normalizar(r.nome) === normalizar(f.nome);
    }).map(p => p.id);
    itens.push({tipo:'Nome', ficha:f.id, nome:f.nome, texto:'Antes conhecido como ' + f.revelado.antes, capitulo:f.revelado.capitulo, sabem});
  }
  return porCapitulo(itens.map(x => ({...x, ninguem:!x.sabem.length})), x => x.capitulo);
}

// Holofote: em quantas cenas cada personagem esteve, por capítulo e na campanha toda.
export function holofote(mapa) {
  const personagens = Object.entries(mapa?.personagens ?? {}).map(([id, p]) => ({id, nome:p.nome, cor:p.cor}));
  const capitulos = new Map(), total = Object.fromEntries(personagens.map(p => [p.id, 0]));
  for (const e of mapa?.eventos ?? []) {
    if (!Number.isFinite(e.capitulo)) continue;
    if (!capitulos.has(e.capitulo)) capitulos.set(e.capitulo, {capitulo:e.capitulo, cenas:0, por:Object.fromEntries(personagens.map(p => [p.id, 0]))});
    const c = capitulos.get(e.capitulo);
    c.cenas++;
    for (const id of new Set(e.quem ?? [])) if (id in c.por) { c.por[id]++; total[id]++; }
  }
  return {personagens, capitulos:[...capitulos.values()].sort((a, b) => b.capitulo - a.capitulo), total};
}

// Álbum de momentos: uma página por capítulo com as batalhas, as quedas, os escritos lidos, os nomes revelados e os
// lugares pisados pela primeira vez, tudo do que esta visão tem. Lugar só citado (de que se ouviu falar) não entra:
// pisar é ter cena no pino do lugar.
export function montarAlbum(codice, visao) {
  const comCena = new Set((visao?.mapa?.eventos ?? []).map(e => e.ponto).filter(Boolean));
  const pisados = new Set((visao?.mapa?.pontos ?? []).filter(p => comCena.has(p.id)).flatMap(p => [p.registro_id, p.pertence_a]).filter(Boolean));
  const paginas = new Map();
  const pagina = c => { if (!paginas.has(c)) paginas.set(c, {capitulo:c, momentos:[]}); return paginas.get(c).momentos; };
  for (const f of codice.fichas) {
    const inicio = f.historico[0];
    if (f.categoria === 'combate' && inicio?.episodio) pagina(inicio.episodio).push({tipo:'batalha', ficha:f.id, titulo:f.nome, quando:inicio.quando});
    if (f.categoria === 'local' && pisados.has(f.id) && inicio?.episodio) pagina(inicio.episodio).push({tipo:'lugar', ficha:f.id, titulo:f.nome, quando:inicio.quando});
    if (f.escrito?.texto && f.escrito.capitulo) pagina(f.escrito.capitulo).push({tipo:'escrito', ficha:f.id, titulo:f.nome, quando:''});
    if (f.revelado?.capitulo) pagina(f.revelado.capitulo).push({tipo:'nome', ficha:f.id, titulo:f.nome, texto:'Antes: ' + f.revelado.antes, quando:''});
  }
  for (const h of visao?.herois ?? []) if (h.morte?.capitulo)
    pagina(h.morte.capitulo).push({tipo:'queda', ficha:null, heroi:h.id, titulo:h.nome, texto:h.morte.palavras ? '“' + h.morte.palavras + '”' : '', quando:h.morte.quando});
  const ordem = ['queda', 'batalha', 'nome', 'escrito', 'lugar'];
  return [...paginas.values()].sort((a, b) => b.capitulo - a.capitulo)
    .map(p => ({...p, momentos:p.momentos.sort((a, b) => ordem.indexOf(a.tipo) - ordem.indexOf(b.tipo))}));
}

// Da última vez: a entrada mais recente do que se viu de uma ficha, para o mestre e o jogador retomarem o fio.
export function ultimaVez(ficha) {
  const h = ficha?.historico?.at(-1);
  return h ? {capitulo:h.episodio ?? null, quando:h.quando, local:String(h.local ?? '').split(',')[0]} : null;
}
