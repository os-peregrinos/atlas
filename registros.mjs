import { toril } from './atlas/mundos.js';
import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';

// Projeta os dossiês da campanha em registros consultáveis dentro do Foundry.
// Mestre: tudo até o episódio limite. Personagem: só as entradas de histórico dos
// acontecimentos de que ele participou ("Envolvidos" da cronologia), sem a visão geral do mestre.
const base = 'campanha/cronologia/arquivos-json';
const categorias = {
  'NPCs':'npc','Itens':'item','Documentos':'documento','Locais':'local','Criaturas':'criatura',
  'Sociedades':'sociedade','Divindades':'divindade','Missões':'missao','Magias':'magia','Combates':'combate'
};
const norm = texto => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
const chave = r => [r.episodio, r.data?.texto ?? '', r.horario?.texto ?? ''].join('|');
const horaDesconhecida = r => !r.horario?.hora && r.horario?.hora !== 0;

async function lerPasta(raiz, pasta) {
  const caminho = join(raiz, base, pasta);
  const saida = [];
  for (const arquivo of await readdir(caminho)) {
    if (arquivo.endsWith('.json')) saida.push(JSON.parse(await readFile(join(caminho, arquivo), 'utf8')));
  }
  return saida;
}

import { CORES_ATLAS as cores, itensDoMapa } from './atlas/arte.js';
import { revelacoes } from './atlas/trajetos.js';
const minutos = hora => { const [h, m] = String(hora).split(':').map(Number); return h*60+(m||0); };

// Lê as rotas dos episódios até o limite. Cada arquivo epNN.json traz pontos, trechos e cartografia;
// epNN-eventos.json traz os eventos da cronologia com dia e hora.
async function lerRotas(raiz, ate) {
  const rotas = {visao_pes:700, pontos:{}, areas:[], linhas:[], arvores:[], trechos:[], eventos:[]};
  for (let ep = 1; ep <= ate; ep++) {
    const nome = String(ep).padStart(2, '0');
    const pasta = join(raiz, 'campanha/cartografia/rotas');
    let arquivo;
    try { arquivo = JSON.parse(await readFile(join(pasta, 'ep'+nome+'.json'), 'utf8')); } catch (erro) { if (erro.code === 'ENOENT') continue; throw erro; }
    Object.assign(rotas.pontos, Object.fromEntries(Object.entries(arquivo.pontos).map(([id, p]) => [ep+':'+id, {...p, id:ep+':'+id}])));
    rotas.areas.push(...(arquivo.cartografia?.areas ?? []).map(a => ({...a, id:ep+':'+a.id})));
    rotas.linhas.push(...(arquivo.cartografia?.linhas ?? []).map(l => ({...l, id:ep+':'+l.id})));
    rotas.visao_pes = arquivo.cartografia?.visao_pes ?? rotas.visao_pes;
    rotas.arvores.push(...(arquivo.cartografia?.arvores ?? []));
    // "1:casa" aponta para um ponto de um capítulo anterior; sem prefixo, o ponto é deste capítulo.
    const ponto = id => !id ? null : /^\d+:/.test(id) ? id : ep+':'+id;
    rotas.trechos.push(...arquivo.trechos.map(t => ({...t, id:ep+':'+t.id, episodio:ep, de:ponto(t.de), para:ponto(t.para)})));
    try {
      const eventos = JSON.parse(await readFile(join(pasta, 'ep'+nome+'-eventos.json'), 'utf8')).eventos;
      rotas.eventos.push(...eventos.filter(e => e.hora !== null && e.dia).map(e => ({...e, episodio:ep})));
    } catch (erro) { if (erro.code !== 'ENOENT') throw erro; }
  }
  return rotas;
}

function montarMapa(rotas, jogadores, ids = null, nomeJogador = null) {
  const meus = id => !ids || ids.has(id);
  const trechos = rotas.trechos.filter(t => !nomeJogador || t.personagens.includes(nomeJogador));
  const usados = new Set(trechos.flatMap(t => [t.de, t.para]).filter(Boolean));
  const pontos = Object.values(rotas.pontos).filter(p => usados.has(p.id) || (!nomeJogador ? true : meus(p.local_id)));
  // Cenário (copas, colinas, cercas, fazendas ao longe) é público, mas o personagem só recebe o que chegou a ver.
  const doCenario = x => x.cenario || !x.local_id;
  const candidatas = {
    areas:rotas.areas.filter(a => doCenario(a) || meus(a.local_id)),
    linhas:rotas.linhas.filter(l => doCenario(l) || meus(l.local_id)),
    arvores:rotas.arvores
  };
  let {areas, linhas, arvores} = candidatas;
  if (nomeJogador) {
    const vistos = trechos.map(t => ({...t, inicio:minutos(t.inicio.momento.hora), fim:minutos(t.fim.momento.hora)}));
    const manter = (lista, chave) => {
      const itens = itensDoMapa({areas:[], linhas:[], arvores:[], [chave]:lista});
      const quando = revelacoes(itens, vistos, rotas.visao_pes, toril.raio);
      return lista.filter((x, i) => !doCenario(x) && chave !== 'arvores' || quando[i] < Infinity);
    };
    areas = manter(areas, 'areas'); linhas = manter(linhas, 'linhas'); arvores = manter(arvores, 'arvores');
  }
  const eventos = rotas.eventos.filter(e => !nomeJogador || norm(e.envolvidos).includes(norm(jogadores.find(p => p.id === nomeJogador)?.titulo)));
  if (!trechos.length && !pontos.length) return null;
  const horas = trechos.flatMap(t => [minutos(t.inicio.momento.hora), minutos(t.fim.momento.hora)]);
  return {
    unidade:'pes_e_milhas',
    inicio:Math.min(...horas), fim:Math.max(...horas),
    dia:trechos[0] ? {dia:trechos[0].inicio.momento.dia, mes:trechos[0].inicio.momento.mes, ano:trechos[0].inicio.momento.ano} : null,
    personagens:Object.fromEntries(jogadores.filter(p => trechos.some(t => t.personagens.includes(p.id)))
      .map((p, i) => [p.id, {nome:p.titulo, cor:cores[i % cores.length]}])),
    pontos:pontos.map(({id, nome, local_id, ponto, qualidade}) => ({id, nome, registro_id:local_id, ponto, qualidade})),
    visao_pes:rotas.visao_pes,
    areas:areas.map(({id, nome, tipo, silhueta, local_id, poligono, relevo, cobertura, cenario, visao_pes, qualidade}) => ({id, nome, tipo, silhueta, registro_id:local_id, poligono, relevo, cobertura, cenario, visao_pes, qualidade})),
    linhas:linhas.map(({id, nome, tipo, local_id, caminho, cenario, visao_pes, qualidade}) => ({id, nome, tipo, registro_id:local_id, caminho, cenario, visao_pes, qualidade})),
    arvores:arvores.map(({ponto,raio_pes,tipo,visao_pes})=>({ponto,raio_pes,tipo,visao_pes})),
    trechos:trechos.map(({id, personagens, inicio, fim, de, para, caminho, distancia, ritmo, modo, tipo_via, terreno}) => ({
      id, personagens, de, para, caminho, ritmo, modo, tipo_via, terreno,
      distancia:{valor:distancia?.valor, unidade:distancia?.unidade, qualidade:distancia?.qualidade},
      inicio:minutos(inicio.momento.hora), fim:minutos(fim.momento.hora)})),
    eventos:eventos.map(e => ({ordem:e.ordem, titulo:e.titulo, minuto:e.hora*60+(e.minuto||0), local:e.local, resumo:e.resumo}))
  };
}

// Almanaque de cada capítulo (campanha/cartografia/almanaque/capNN.json): pistas com quem disse, onde, quando e
// quem ouviu, e o estado das missões no fim do capítulo. O campo "fonte" é de bastidor e nunca segue para a mesa.
// "sabe" é o retrato de cada ficha no capítulo (vale o do capítulo mais recente até o gravado); "jornada" é o
// fim do último capítulo gravado: estado do grupo, pontas soltas e o gancho para a próxima.
async function lerAlmanaque(raiz, ate) {
  const almanaque = {pistas:[], missoes:new Map(), sabe:new Map(), jornada:null};
  for (let cap = 1; cap <= ate; cap++) {
    let arquivo;
    try { arquivo = JSON.parse(await readFile(join(raiz, 'campanha/cartografia/almanaque/cap'+String(cap).padStart(2, '0')+'.json'), 'utf8')); }
    catch (erro) { if (erro.code === 'ENOENT') continue; throw erro; }
    almanaque.pistas.push(...(arquivo.pistas ?? []));
    for (const m of arquivo.missoes ?? []) almanaque.missoes.set(norm(m.ficha), m);
    for (const [titulo, texto] of Object.entries(arquivo.sabe ?? {})) almanaque.sabe.set(norm(titulo), texto);
    if (cap === ate && arquivo.jornada) {
      const j = arquivo.jornada;
      const jornada = {capitulo:cap, titulo:arquivo.titulo ?? '', estado:doMundo(j.estado_final),
        pontas:doMundo(j.pontas_soltas), gancho:doMundo(j.gancho)};
      if (jornada.estado || jornada.pontas || jornada.gancho) almanaque.jornada = jornada;
    }
  }
  return almanaque;
}
const primeiroNome = nome => String(nome).split(' ')[0];

const bastidor = /epis[oó]dio|dossi[eê]|cronologia|transcri|minutagem|v[ií]deo|youtube|\bjson\b|estimativa de mesa|toril gis/i;
export const doMundo = texto => String(texto ?? '').split(/(?<=[.!?])\s+/).filter(f => f && !bastidor.test(f)).join(' ').trim();

export async function projetarRegistros(raiz, {ateEpisodio = 1} = {}) {
  const jogadores = await lerPasta(raiz, 'Personagens dos Jogadores');
  const almanaque = await lerAlmanaque(raiz, ateEpisodio);
  const eventos = (await lerPasta(raiz, 'Eventos')).filter(e => e.historico?.[0]?.revelacao?.episodio <= ateEpisodio);
  // presença: chave do instante -> conjunto de personagens; nome de entidade -> conjunto, por evento
  const presentes = new Map();
  const noEvento = [];
  for (const e of eventos) {
    const texto = norm(e.dados_categoria?.registro_do_evento?.envolvidos?.texto);
    const quem = jogadores.filter(p => texto.includes(norm(p.titulo)) || texto.includes(norm(p.titulo.split(' ')[0]) + ',') ).map(p => p.id);
    if (!quem.length) continue;
    const r = e.historico[0].revelacao;
    noEvento.push({texto, quem, chave:chave(r), conhecido:!horaDesconhecida(r)});
    if (!horaDesconhecida(r)) {
      const atual = presentes.get(chave(r)) ?? new Set();
      quem.forEach(id => atual.add(id));
      presentes.set(chave(r), atual);
    }
  }
  const mestre = [];
  const porPersonagem = new Map(jogadores.map(p => [p.id, {id:p.id, nome:p.titulo, registros:[]}]));
  for (const [pasta, categoria] of Object.entries(categorias)) {
    for (const d of await lerPasta(raiz, pasta)) {
      const entradas = (d.historico ?? []).filter(h => h.revelacao.episodio <= ateEpisodio);
      if (!entradas.length) continue;
      const nome = norm(d.titulo);
      const resumo = h => ({
        episodio:h.revelacao.episodio, data:h.revelacao.data.texto, horario:h.revelacao.horario.texto,
        local:h.revelacao.local ?? null, tipo:h.tipo, certeza:h.certeza, descricao:h.descricao
      });
      // Visão geral, estado e rumores descrevem a ficha inteira, de todos os capítulos: só seguem quando nada
      // dela passa do capítulo gravado. Frases de bastidor ("episódio", "dossiê"...) nunca seguem.
      const completa = entradas.length === (d.historico ?? []).length;
      // Retrato do capítulo: o que a crônica diz da ficha naquele ponto, sem antecipar os seguintes.
      const retrato = doMundo(almanaque.sabe.get(nome));
      mestre.push({
        id:d.id, categoria, nome:d.titulo,
        resumo:completa ? doMundo(d.visao_geral) || retrato : retrato, situacao:completa ? doMundo(d.estado_atual?.situacao?.texto) : '',
        localizacao:completa ? doMundo(d.estado_atual?.localizacao_atual?.texto) : '',
        rumores:completa ? (d.rumores ?? []).map(r => ({tipo:r.tipo, texto:doMundo(r.texto)})).filter(r => r.texto) : [],
        historico:entradas.map(resumo)
      });
      for (const [id, destino] of porPersonagem) {
        const visiveis = entradas.filter(h => {
          const k = chave(h.revelacao);
          if (presentes.get(k)?.has(id)) return true;
          return noEvento.some(ev => ev.quem.includes(id) && ev.conhecido && ev.chave === k && ev.texto.includes(nome))
            || noEvento.some(ev => ev.quem.includes(id) && ev.texto.includes(nome) && ev.chave === k);
        });
        if (visiveis.length) destino.registros.push({id:d.id, categoria, nome:d.titulo, ...(retrato ? {resumo:retrato} : {}),
          historico:visiveis.map(resumo)});
      }
    }
  }
  // Pistas e missões do almanaque: o mestre recebe todas; cada personagem, só o que ouviu ou assumiu.
  const porTitulo = new Map(mestre.map(r => [norm(r.nome), r]));
  const idDoPj = new Map(jogadores.map(p => [norm(p.titulo), p.id]));
  const comoPista = x => ({tipo:x.tipo, texto:doMundo(x.texto), de:x.de ?? null, local:x.local ?? null,
    quando:[x.data, x.horario].filter(Boolean).join(', ') || null, ouvido_por:(x.ouvintes ?? []).map(primeiroNome)});
  const daMissao = m => ({situacao:m.situacao, objetivo:doMundo(m.texto), pedido_por:m.pedido_por ?? null,
    assumida_por:(m.assumida_por ?? []).map(primeiroNome)});
  const fichaDo = (destino, base) => {
    let r = destino.registros.find(x => x.id === base.id);
    if (!r) { r = {id:base.id, categoria:base.categoria, nome:base.nome, historico:[]}; destino.registros.push(r); }
    return r;
  };
  for (const x of almanaque.pistas) {
    const base = porTitulo.get(norm(x.ficha));
    if (!base) throw Error('Pista do almanaque sem ficha: ' + x.ficha);
    const pista = comoPista(x);
    if (!pista.texto) continue;
    base.rumores = [...(base.rumores ?? []), pista];
    for (const nome of x.ouvintes ?? []) {
      const destino = porPersonagem.get(idDoPj.get(norm(nome)));
      if (!destino) throw Error('Ouvinte do almanaque sem personagem: ' + nome);
      const r = fichaDo(destino, base);
      r.rumores = [...(r.rumores ?? []), pista];
    }
  }
  for (const [titulo, m] of almanaque.missoes) {
    const base = porTitulo.get(titulo);
    if (!base) throw Error('Missão do almanaque sem ficha: ' + m.ficha);
    Object.assign(base, daMissao(m));
    for (const nome of m.conhecida_por ?? []) {
      const destino = porPersonagem.get(idDoPj.get(norm(nome)));
      if (destino) Object.assign(fichaDo(destino, base), daMissao(m));
    }
  }
  const ordem = (a, b) => a.categoria.localeCompare(b.categoria) || a.nome.localeCompare(b.nome, 'pt');
  mestre.sort(ordem);
  const personagens = [...porPersonagem.values()].filter(p => p.registros.length);
  personagens.forEach(p => p.registros.sort(ordem));
  const rotas = await lerRotas(raiz, ateEpisodio);
  const mapaMestre = montarMapa(rotas, jogadores);
  personagens.forEach(p => {
    const ids = new Set(p.registros.map(r => r.id));
    p.mapa = montarMapa(rotas, jogadores, ids, p.id);
  });
  // O fim da jornada vai ao mestre e a quem esteve no último capítulo gravado.
  const noUltimo = new Set(noEvento.filter(ev => eventos.some(e => chave(e.historico[0].revelacao) === ev.chave
    && e.historico[0].revelacao.episodio === ateEpisodio)).flatMap(ev => ev.quem));
  if (almanaque.jornada) personagens.forEach(p => { if (noUltimo.has(p.id)) p.jornada = almanaque.jornada; });
  return {versao:1, ate_episodio:ateEpisodio, mestre, mapa:mapaMestre, personagens, ...(almanaque.jornada ? {jornada:almanaque.jornada} : {})};
}
