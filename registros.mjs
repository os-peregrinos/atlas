import { toril } from './atlas/mundos.js';
import {access, readFile, readdir} from 'node:fs/promises';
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
// Faixa de minutos de um horário: "21h28m" é um minuto; "21h28m–21h29m", "00h38m a 01h07m" e "21h27m em diante" são
// faixas. Devolve null quando não há hora.
const faixa = texto => {
  const horas = [...String(texto ?? '').matchAll(/(\d{1,2})h(\d{2})m/g)].map(m => Number(m[1]) * 60 + Number(m[2]));
  if (!horas.length) return null;
  return [horas[0], /em diante/i.test(texto) ? 24 * 60 : horas.at(-1)];
};
// Cena nomeada na fonte de uma linha de ficha: "evento “Título”".
const cenaDaFonte = fonte => /evento [“"](.+?)[”"]/.exec(String(fonte ?? ''))?.[1] ?? null;
const dia = r => [r.episodio, r.data?.texto ?? ''].join('|');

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
import { diaCorrido, minutosDesde } from './atlas/harptos.js';
// O relógio do mapa conta minutos desde a meia-noite do primeiro dia percorrido, para atravessar a meia-noite.
const primeiroDia = trechos => trechos.map(t => t.inicio.momento).reduce((a, b) => !a || diaCorrido(b) < diaCorrido(a) ? b : a, null);

// Lê as rotas dos episódios até o limite. Cada arquivo epNN.json traz pontos, trechos e cartografia;
// epNN-eventos.json traz os eventos da cronologia com dia e hora.
async function lerRotas(raiz, ate) {
  const rotas = {visao_pes:700, pontos:{}, areas:[], linhas:[], arvores:[], trechos:[], eventos:[], cores:{}};
  // Cor fixa de cada personagem, pelo nome da ficha; quem não tiver cor recebe uma da paleta.
  try { rotas.cores = JSON.parse(await readFile(join(raiz, 'campanha/cartografia/cores.json'), 'utf8')).personagens ?? {}; }
  catch (erro) { if (erro.code !== 'ENOENT') throw erro; }
  for (let ep = 1; ep <= ate; ep++) {
    const nome = String(ep).padStart(2, '0');
    const pasta = join(raiz, 'campanha/cartografia/rotas');
    let arquivo;
    try { arquivo = JSON.parse(await readFile(join(pasta, 'ep'+nome+'.json'), 'utf8')); } catch (erro) { if (erro.code === 'ENOENT') continue; throw erro; }
    Object.assign(rotas.pontos, Object.fromEntries(Object.entries(arquivo.pontos).map(([id, p]) => [ep+':'+id, {...p, id:ep+':'+id, capitulo:ep}])));
    rotas.areas.push(...(arquivo.cartografia?.areas ?? []).map(a => ({...a, id:ep+':'+a.id, capitulo:ep})));
    rotas.linhas.push(...(arquivo.cartografia?.linhas ?? []).map(l => ({...l, id:ep+':'+l.id, capitulo:ep})));
    rotas.visao_pes = arquivo.cartografia?.visao_pes ?? rotas.visao_pes;
    rotas.arvores.push(...(arquivo.cartografia?.arvores ?? []).map(a => ({...a, capitulo:ep})));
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

// mortes: personagem -> {capitulo, evento, minuto...}; a sepultura só aparece para o mestre, para o próprio
// personagem e para quem presenciou a morte.
function montarMapa(rotas, jogadores, ids = null, nomeJogador = null, mortes = new Map()) {
  const meus = id => !ids || ids.has(id);
  const trechos = rotas.trechos.filter(t => !nomeJogador || t.personagens.includes(nomeJogador));
  const usados = new Set(trechos.flatMap(t => [t.de, t.para]).filter(Boolean));
  // Um ponto do caminho de outro personagem nunca aparece para quem não passou por ele.
  const alheios = new Set(rotas.trechos.flatMap(t => [t.de, t.para]).filter(id => id && !usados.has(id)));
  const pontos = Object.values(rotas.pontos).filter(p => usados.has(p.id) || (!nomeJogador || (!p.somente_trajeto && !alheios.has(p.id) && meus(p.local_id))));
  // Cenário (copas, colinas, cercas, fazendas ao longe) é público, mas o personagem só recebe o que chegou a ver.
  const doCenario = x => x.cenario || !x.local_id;
  const candidatas = {
    areas:rotas.areas.filter(a => doCenario(a) || meus(a.local_id)),
    linhas:rotas.linhas.filter(l => doCenario(l) || meus(l.local_id)),
    arvores:rotas.arvores
  };
  let {areas, linhas, arvores} = candidatas;
  const base = primeiroDia(rotas.trechos);
  const minutos = momento => minutosDesde(base, momento);
  if (nomeJogador) {
    const vistos = trechos.map(t => ({...t, inicio:minutos(t.inicio.momento), fim:minutos(t.fim.momento)}));
    const manter = (lista, chave) => {
      const itens = itensDoMapa({areas:[], linhas:[], arvores:[], [chave]:lista});
      const quando = revelacoes(itens, vistos, rotas.visao_pes, toril.raio);
      return lista.filter((x, i) => !doCenario(x) && chave !== 'arvores' || quando[i] < Infinity);
    };
    areas = manter(areas, 'areas'); linhas = manter(linhas, 'linhas'); arvores = manter(arvores, 'arvores');
  }
  const jogador = jogadores.find(p => p.id === nomeJogador);
  const eventos = rotas.eventos.filter(e => !nomeJogador || (e.regra?.testemunhas
    ? e.regra.testemunhas.includes(jogador.titulo) : norm(e.envolvidos).includes(norm(jogador.titulo)))
    && !depoisDaMorte(mortes.get(nomeJogador), e.episodio, e.ordem));
  if (!trechos.length && !pontos.length) return null;
  const momentoDo = e => ({dia:e.dia, mes:e.mes, ano:e.ano, hora:e.hora+':'+(e.minuto||0)});
  // A régua cobre os percursos e os acontecimentos, para nenhum marco ficar fora dela.
  const horas = [...trechos.flatMap(t => [minutos(t.inicio.momento), minutos(t.fim.momento)]), ...eventos.map(e => minutos(momentoDo(e)))];
  const viuMorrer = (id, morte) => !nomeJogador || id === nomeJogador || eventos.some(e => e.episodio === morte.capitulo && norm(e.titulo) === norm(morte.evento));
  const comRastro = jogadores.filter(p => trechos.some(t => t.personagens.includes(p.id)));
  // Pino do acontecimento: o do lugar mais específico do campo local que tem pino, do mesmo capítulo se houver.
  const pinoDo = e => {
    for (const parte of (e.local ?? '').split(',').map(x => norm(x).trim()).filter(Boolean)) {
      const achados = pontos.filter(p => norm(p.nome) === parte && (p.capitulo ?? 0) <= e.episodio);
      const pino = achados.find(p => p.capitulo === e.episodio) ?? achados.sort((a, b) => (b.capitulo ?? 0) - (a.capitulo ?? 0))[0];
      if (pino) return pino.id;
    }
    return null;
  };
  return {
    unidade:'pes_e_milhas',
    inicio:Math.min(...horas), fim:Math.max(...horas),
    dia:base ? {dia:base.dia, mes:base.mes, ano:base.ano} : null,
    personagens:Object.fromEntries(comRastro
      .map((p, i) => {
        const morte = mortes.get(p.id);
        return [p.id, {nome:p.titulo, cor:rotas.cores?.[p.titulo] ?? cores[i % cores.length],
          ...(morte && viuMorrer(p.id, morte) ? {morte:{capitulo:morte.capitulo, minuto:minutos(morte.momento), quando:morte.quando, local:morte.local,
            ...(morte.retorno ? {volta:minutos(morte.retorno.momento)} : {})}} : {})}];
      })),
    pontos:pontos.map(({id, nome, local_id, ponto, qualidade, capitulo, passagem}) => ({id, nome, registro_id:local_id, ponto, qualidade, capitulo, ...(passagem ? {passagem} : {})})),
    visao_pes:rotas.visao_pes,
    areas:areas.map(({id, nome, tipo, silhueta, local_id, poligono, relevo, cobertura, parede, pintura_parede, pintura_telhado, cenario, visao_pes, qualidade, capitulo}) => ({id, nome, tipo, silhueta, registro_id:local_id, poligono, relevo, cobertura, parede, pintura_parede, pintura_telhado, cenario, visao_pes, qualidade, capitulo})),
    linhas:linhas.map(({id, nome, tipo, local_id, caminho, largura_pes, cenario, visao_pes, qualidade, capitulo}) => ({id, nome, tipo, registro_id:local_id, caminho, largura_pes, cenario, visao_pes, qualidade, capitulo})),
    arvores:arvores.map(({ponto, raio_pes, tipo, visao_pes, capitulo}) => ({ponto, raio_pes, tipo, visao_pes, capitulo})),
    trechos:trechos.map(({id, episodio, personagens, inicio, fim, de, para, caminho, distancia, ritmo, modo, tipo_via, terreno}) => ({
      id, capitulo:episodio, personagens, de, para, caminho, ritmo, modo, tipo_via, terreno,
      distancia:{valor:distancia?.valor, unidade:distancia?.unidade, qualidade:distancia?.qualidade},
      inicio:minutos(inicio.momento), fim:minutos(fim.momento)})),
    eventos:eventos.map(e => {
      const comum = jogador && e.regra?.reservado_a && !e.regra.reservado_a.includes(jogador.titulo);
      return {ordem:e.ordem, capitulo:e.episodio, titulo:comum && e.regra.titulo_comum || e.titulo, minuto:minutos(momentoDo(e)), local:e.local, resumo:comum ? e.regra.resumo_comum : e.resumo,
        ponto:pinoDo(e), quem:comRastro.filter(p => norm(e.envolvidos).includes(norm(p.titulo))).map(p => p.id)};
    })
  };
}

// Almanaque de cada capítulo (campanha/cartografia/almanaque/capNN.json): pistas com quem disse, onde, quando e
// quem ouviu, e o estado das missões no fim do capítulo. O campo "fonte" é de bastidor e nunca segue para a mesa.
// "sabe" é o retrato de cada ficha no capítulo (vale o do capítulo mais recente até o gravado); "jornada" é o
// fim do último capítulo gravado: estado do grupo, pontas soltas e o gancho para a próxima.
async function lerAlmanaque(raiz, ate) {
  // saberes e nomes guardam o retrato e o nome de cada ficha em cada capítulo, para cada visão parar no seu.
  const almanaque = {lugares:new Map(), pistas:[], escritos:[], missoes:new Map(), saberes:new Map(), nomes:new Map(), jornada:null,
    cenas:[], citacoes:[], perspectivas:new Map(), particulares:new Set(), mortes:[], retornos:[]};
  const anotar = (mapa, titulo, valor) => mapa.set(norm(titulo), [...(mapa.get(norm(titulo)) ?? []), {capitulo:cap, ...valor}]);
  let cap;
  for (cap = 1; cap <= ate; cap++) {
    let arquivo;
    try { arquivo = JSON.parse(await readFile(join(raiz, 'campanha/cartografia/almanaque/cap'+String(cap).padStart(2, '0')+'.json'), 'utf8')); }
    catch (erro) { if (erro.code === 'ENOENT') continue; throw erro; }
    if (arquivo.particular) almanaque.particulares.add(cap);
    for (const [id, lugar] of Object.entries(arquivo.lugares ?? {})) almanaque.lugares.set(cap+':'+id, lugar);
    for (const [titulo, regra] of Object.entries(arquivo.perspectivas ?? {}))
      almanaque.perspectivas.set(cap+'|'+norm(titulo), regra);
    almanaque.pistas.push(...(arquivo.pistas ?? []));
    almanaque.escritos.push(...(arquivo.escritos ?? []).map(e => ({...e, capitulo:cap})));
    for (const m of arquivo.missoes ?? []) almanaque.missoes.set(norm(m.ficha), m);
    for (const [titulo, texto] of Object.entries(arquivo.sabe ?? {})) anotar(almanaque.saberes, titulo, {texto});
    // Um nome pode valer para todos (texto) ou ter quem já conhece o verdadeiro ({nome, conhecem}).
    for (const [titulo, nome] of Object.entries(arquivo.nomes ?? {}))
      anotar(almanaque.nomes, titulo, typeof nome === 'string' ? {nome} : {nome:nome.nome, conhecem:nome.conhecem ?? []});
    // Mortes de personagens: o acontecimento em que caíram e, quando a crônica registra, as palavras que ficaram.
    for (const m of arquivo.mortes ?? []) almanaque.mortes.push({...m, capitulo:cap});
    // Retornos: quem caiu e voltou; o acontecimento em que reaparece encerra o intervalo da morte.
    for (const r of arquivo.retornos ?? []) almanaque.retornos.push({...r, capitulo:cap});
    // Prólogo e epílogo: cenas paralelas aos aventureiros. Citações: o que foi contado ou lembrado em cena.
    for (const tipo of ['prologo', 'epilogo']) for (const c of arquivo[tipo] ?? [])
      almanaque.cenas.push({capitulo:cap, tipo, titulo:c.titulo, quando:c.quando || null, local:doMundo(c.local) || null, texto:doMundo(c.texto),
        ...(c.para?.length ? {para:c.para} : {})});
    for (const c of arquivo.citacoes ?? []) almanaque.citacoes.push({...c, capitulo:cap});
    if (cap === ate && arquivo.jornada) {
      const j = arquivo.jornada;
      const jornada = {capitulo:cap, titulo:arquivo.titulo ?? '', estado:doMundo(j.estado_final),
        pontas:doMundo(j.pontas_soltas), gancho:doMundo(j.gancho)};
      if (arquivo.painel) jornada.painel = painelDoMundo(arquivo.painel);
      if (jornada.estado || jornada.pontas || jornada.gancho || jornada.painel) almanaque.jornada = jornada;
    }
  }
  return almanaque;
}
// Painel da última jornada: o fim do capítulo em peças (momento, lugar, heróis, tarefas, mistérios e prazos), cada uma
// com a explicação inteira para quando o jogador passa o mouse.
const pecaDoMundo = x => ({titulo:doMundo(x.titulo) || String(x.titulo ?? ''), texto:doMundo(x.texto),
  ...(x.missao ? {missao:x.missao} : {}), ...(x.para?.length ? {para:x.para} : {}),
  ...(Number.isInteger(x.dia) ? {dia:x.dia, mes:x.mes ?? ''} : {})});
function painelDoMundo(p) {
  return {momento:doMundo(p.momento) || String(p.momento ?? ''), local:doMundo(p.local) || String(p.local ?? ''),
    ...(Number.isInteger(p.dia) ? {dia:p.dia, mes:p.mes ?? ''} : {}),
    herois:(p.herois ?? []).map(h => ({nome:h.nome, estado:doMundo(h.estado) || String(h.estado ?? ''), texto:doMundo(h.texto)})),
    resolver:(p.resolver ?? []).map(pecaDoMundo), misterios:(p.misterios ?? []).map(pecaDoMundo),
    prazos:(p.prazos ?? []).filter(x => Number.isInteger(x.dia)).map(pecaDoMundo)};
}
// Cada visão recebe só as peças que conhece: as de "para" e, nas ligadas a uma missão, só se a missão está no seu diário.
function jornadaPara(jornada, nome, registros, cores = {}) {
  if (!jornada?.painel) return jornada;
  const missaoDe = x => x.missao ? registros.find(r => r.categoria === 'missao' && norm(r.nome) === norm(x.missao)) : null;
  const sabe = x => !nome || ((!x.para || x.para.some(n => norm(n) === norm(nome))) && (!x.missao || missaoDe(x)));
  const peca = x => {
    const ficha = missaoDe(x);
    const {missao, para, ...resto} = x;
    return ficha ? {...resto, ficha:ficha.id} : resto;
  };
  const p = jornada.painel;
  return {...jornada, painel:{...p, herois:p.herois.map(h => ({...h, ...(cores[h.nome] ? {cor:cores[h.nome]} : {})})),
    resolver:p.resolver.filter(sabe).map(peca), misterios:p.misterios.filter(sabe).map(peca), prazos:p.prazos.filter(sabe).map(peca)}};
}
const corrido = texto => String(texto ?? '').replace(/\s+/g, ' ').trim();
const primeiroNome = nome => String(nome).split(' ')[0];
const ateO = (lista, cap) => (lista ?? []).filter(x => x.capitulo <= cap);

// Retrato da ficha no capítulo: o do capítulo mais recente até ele, sem antecipar os seguintes.
const retratoAte = (almanaque, titulo, cap) => doMundo(ateO(almanaque.saberes.get(norm(titulo)), cap).at(-1)?.texto);

// Nome com que o grupo conhece a ficha até o capítulo: o último título do catálogo que a citou. Quando ele
// voltou a ser o verdadeiro, a revelação guarda o capítulo e o nome de antes. Quem está em "conhecem" vê o verdadeiro.
function nomeNoCapitulo(almanaque, titulo, cap, quem = null) {
  const conhece = x => quem && x.conhecem?.some(n => norm(n) === norm(quem));
  const lista = ateO(almanaque.nomes.get(norm(titulo)), cap).map(x => conhece(x) ? {...x, nome:titulo} : x);
  const conhecido = lista.at(-1)?.nome ?? titulo;
  let revelado = null;
  if (norm(conhecido) === norm(titulo)) for (let i = lista.length - 1; i > 0 && !revelado; i--)
    if (norm(lista[i - 1].nome) !== norm(lista[i].nome)) revelado = {capitulo:lista[i].capitulo, antes:lista[i - 1].nome};
  return {conhecido, revelado};
}

const campo = c => c?.estado === 'nao_confirmado' || /^nenhum/i.test(c?.texto ?? '') ? '' : doMundo(c?.texto).replace(/\.$/, '');
function perfilDaCriatura(d, completa) {
  const p = d.dados_categoria?.perfil ?? {};
  const perfil = {especie:campo(p.especie), natureza:campo(p.tipo_e_natureza)};
  if (completa) Object.assign(perfil, {capacidades:campo(p.capacidades_observadas), fraquezas:campo(p.vulnerabilidades_observadas)});
  return Object.fromEntries(Object.entries(perfil).filter(([, v]) => v));
}

// Segmentos de um combate até o capítulo: quando, onde, quem lutou e como terminou.
function segmentos(d, ate, almanaque) {
  const lista = d.dados_categoria?.registro_do_combate?.segmentos ?? [];
  const texto = c => typeof c === 'string' ? c : c?.texto ?? '';
  return lista.filter(s => s.episodio <= ate).map(s => ({
    capitulo:s.episodio, titulo:s.titulo, situacao:texto(s.situacao), quando:texto(s.inicio).replace(/\s*CV/, ''),
    local:texto(s.local).split(',')[0].trim(),
    envolvidos:texto(s.envolvidos).split(/\s*[;,]\s*|\s+e\s+(?=[A-ZÀ-Ý])/).map(x => x.trim().replace(/\.$/, '')).filter(Boolean)
      .map(nome => nomeNoCapitulo(almanaque, nome, ate).conhecido),
    desfecho:doMundo(s.desfecho)
  }));
}

// As cenas que um personagem viveu parado em cada ponto: da chegada até a partida seguinte. Cena no meio do caminho não
// pertence a ponto nenhum; na mesma hora de uma chegada, vale o ponto a que se chegou.
function cenasDosPontos(rotas, jogador, morte) {
  const base = primeiroDia(rotas.trechos), minutos = m => minutosDesde(base, m), cenas = new Map();
  const meus = rotas.trechos.filter(t => t.personagens.includes(jogador.id))
    .map(t => ({...t, saida:minutos(t.inicio.momento), chegada:minutos(t.fim.momento)})).sort((a, b) => a.saida - b.saida || a.chegada - b.chegada);
  const paradas = meus.map((t, i) => ({ponto:t.para ?? t.de, de:t.chegada, ate:meus[i + 1]?.saida ?? Infinity}));
  if (meus[0]?.de) paradas.unshift({ponto:meus[0].de, de:-Infinity, ate:meus[0].saida});
  for (const e of rotas.eventos) {
    const estava = e.regra?.testemunhas ? e.regra.testemunhas.includes(jogador.titulo) : norm(e.envolvidos).includes(norm(jogador.titulo));
    if (!estava || depoisDaMorte(morte, e.episodio, e.ordem)) continue;
    const quando = minutos({dia:e.dia, mes:e.mes, ano:e.ano, hora:e.hora+':'+(e.minuto || 0)});
    const parada = paradas.filter(p => p.ponto && p.de <= quando && quando <= p.ate).at(-1);
    if (!parada) continue;
    const comum = e.regra?.reservado_a && !e.regra.reservado_a.includes(jogador.titulo);
    cenas.set(parada.ponto, [...(cenas.get(parada.ponto) ?? []), {episodio:e.episodio, ordem:e.ordem, data:e.data_texto ?? `${e.dia} de ${e.mes} de ${e.ano}`,
      horario:e.horario_texto ?? `${e.hora}h${String(e.minuto || 0).padStart(2, '0')}m`, local:e.local ?? null, tipo:'Aparição', certeza:'Confirmado',
      descricao:doMundo(comum ? e.regra.resumo_comum : e.resumo)}]);
  }
  return cenas;
}

// Todo ponto do mapa tem o seu lugar no diário. Se o ponto é o próprio lugar de uma ficha (lugares: {id: true}, ou o mesmo
// nome), abre essa ficha; {id: {resumo, interno}} também a abre, com a descrição e, se interno, dentro do lugar a que ela pertence. Sem ficha
// própria, ganha um lugar só dele, dentro do lugar maior (pertence_a). Quem passou por um ponto conhece o lugar maior,
// mesmo que a ficha dele tenha só horários aproximados.
function darLugarAosPontos(destino, almanaque, fichas, cenas) {
  const registros = new Map(destino.registros.map(r => [r.id, r])), preenchidas = new Set();
  const garantir = ficha => {
    if (!ficha || registros.has(ficha.id)) return;
    const novo = {id:ficha.id, categoria:'local', nome:ficha.nome, ...(ficha.retrato ? {resumo:ficha.retrato} : {}), historico:[]};
    registros.set(novo.id, novo); destino.registros.push(novo);
  };
  const porTitulo = new Map([...fichas.values()].map(f => [norm(f.titulo), f]));
  for (const p of destino.mapa?.pontos ?? []) {
    const maior = fichas.get(p.registro_id), lugar = almanaque.lugares.get(p.id);
    // O pino do próprio lugar leva o nome que a visão conhece no capítulo, não o título da ficha.
    if (maior && norm(p.nome) === norm(maior.titulo)) p.nome = maior.nome;
    garantir(maior);
    const vividas = (cenas.get(p.id) ?? []).map(({ordem, ...c}) => c);
    if (maior && (lugar === true || typeof lugar === 'object' || norm(p.nome) === norm(maior.nome))) {
      const ficha = registros.get(maior.id), dono = lugar?.interno && porTitulo.get(norm(maior.pertence_a));
      // Pontos que dividem a mesma ficha somam as cenas de todos, sem repetir.
      if (!ficha.historico.length || preenchidas.has(ficha.id)) {
        preenchidas.add(ficha.id);
        const ja = new Set(ficha.historico.map(h => JSON.stringify(h)));
        ficha.historico = [...ficha.historico, ...vividas.filter(h => !ja.has(JSON.stringify(h)))];
      }
      const descricao = doMundo(lugar?.resumo);
      if (!ficha.resumo && descricao) ficha.resumo = descricao;
      if (dono && dono.id !== maior.id) { garantir(dono); ficha.pertence_a = p.pertence_a = dono.id; }
      continue;
    }
    const id = 'ponto:'+p.id;
    destino.registros.push({id, categoria:'local', nome:p.nome, ...(maior ? {pertence_a:maior.id} : {}),
      ...(typeof lugar === 'string' && doMundo(lugar) ? {resumo:doMundo(lugar)} : {}), historico:vividas});
    p.registro_id = id;
    if (maior) p.pertence_a = maior.id;
  }
}

// Depois de morrer, um personagem não presencia mais nada, nem o próprio sepultamento.
// Quem volta (retorno registrado no almanaque) presencia de novo a partir do acontecimento em que reaparece.
const depois = (marco, episodio, ordem, inclusive) => episodio > marco.capitulo || episodio === marco.capitulo && (inclusive ? ordem >= marco.ordem : ordem > marco.ordem);
const depoisDaMorte = (morte, episodio, ordem) => Boolean(morte) && depois(morte, episodio, ordem, false)
  && !(morte.retorno && depois(morte.retorno, episodio, ordem, true));

// Mortes dos heróis até o capítulo: o acontecimento do mapa em que caíram dá o dia, a hora e o lugar.
function mortesDosHerois(almanaque, jogadores, rotas) {
  const mortes = new Map();
  for (const m of almanaque.mortes) {
    const pj = jogadores.find(p => norm(p.titulo) === norm(m.personagem));
    if (!pj) throw Error('Morte de quem não é personagem: ' + m.personagem);
    const e = rotas.eventos.find(x => x.episodio === m.capitulo && norm(x.titulo) === norm(m.evento));
    if (!e) throw Error('Morte sem o acontecimento no mapa: ' + m.evento);
    const palavras = String(m.palavras ?? '').trim();
    if (bastidor.test(palavras)) throw Error('Palavras de bastidor na morte de ' + m.personagem);
    mortes.set(pj.id, {capitulo:m.capitulo, evento:e.titulo, ordem:e.ordem, momento:{dia:e.dia, mes:e.mes, ano:e.ano, hora:e.hora + ':' + (e.minuto || 0)},
      quando:(e.data_texto ?? `${e.dia} de ${e.mes} de ${e.ano} CV`).replace(/\s*CV$/, '') + ', ' + (e.horario_texto ?? `${String(e.hora).padStart(2, '0')}h${String(e.minuto || 0).padStart(2, '0')}m`),
      local:String(e.local ?? '').split(',')[0].trim(), palavras:palavras || null});
  }
  for (const r of almanaque.retornos) {
    const pj = jogadores.find(p => norm(p.titulo) === norm(r.personagem));
    const morte = pj && mortes.get(pj.id);
    if (!morte) throw Error('Retorno de quem não caiu: ' + r.personagem);
    const e = rotas.eventos.find(x => x.episodio === r.capitulo && norm(x.titulo) === norm(r.evento));
    if (!e) throw Error('Retorno sem o acontecimento no mapa: ' + r.evento);
    if (!depois(morte, e.episodio, e.ordem, false)) throw Error('Retorno antes da morte: ' + r.personagem);
    morte.retorno = {capitulo:r.capitulo, ordem:e.ordem, momento:{dia:e.dia, mes:e.mes, ano:e.ano, hora:e.hora + ':' + (e.minuto || 0)}};
  }
  return mortes;
}

// Números da jornada de um herói até o capítulo: caminho a pé, dias de estrada, lugares, combates e capítulos.
function heroi(pj, rotas, eventos, almanaque, mestre, morte, viveu) {
  const meus = rotas.trechos.filter(t => t.personagens.includes(pj.id));
  const pes = meus.reduce((soma, t) => soma + (t.distancia?.unidade === 'pes' ? t.distancia.valor ?? 0 : 0), 0);
  const dias = new Set(meus.map(t => [t.inicio.momento.dia, t.inicio.momento.mes, t.inicio.momento.ano].join(' ')));
  const lugares = new Set(meus.flatMap(t => [t.de, t.para]).filter(Boolean).map(id => rotas.pontos[id]?.local_id ?? id));
  const nome = norm(pj.titulo), curto = norm(primeiroNome(pj.titulo));
  const presente = e => { const t = norm(e.dados_categoria?.registro_do_evento?.envolvidos?.texto); return (t.includes(nome) || t.includes(curto + ',')) && viveu(pj.id, e); };
  const capitulos = [...new Set(eventos.filter(presente).map(e => e.historico[0].revelacao.episodio))].sort((a, b) => a - b);
  const combates = mestre.filter(r => r.categoria === 'combate').flatMap(r => (r.combate ?? []).map(c => ({...c, registro_id:r.id})))
    .filter(c => c.envolvidos.some(e => norm(e) === nome))
    .sort((a, b) => a.capitulo - b.capitulo || String(a.quando).localeCompare(String(b.quando), 'pt', {numeric:true}));
  return {id:pj.id, nome:pj.titulo, retrato:retratoAte(almanaque, pj.titulo, capitulos.at(-1) ?? 0), capitulos,
    // Quem voltou não tem memorial nem diário encerrado: a queda fica nos marcos do mapa.
    ...(morte && !morte.retorno ? {morte:{capitulo:morte.capitulo, quando:morte.quando, local:morte.local, evento:morte.evento, palavras:morte.palavras}} : {}),
    caminho:{pes:Math.round(pes), dias:dias.size, lugares:lugares.size},
    combates:combates.map(({registro_id, capitulo, titulo, quando, local, situacao}) => ({registro_id, capitulo, titulo, quando, local, situacao})),
    acontecimentos:eventos.filter(presente).length};
}

const bastidor = /epis[oó]dio|dossi[eê]|cronologia|transcri|minutagem|v[ií]deo|youtube|\bjson\b|estimativa de mesa|toril gis/i;
export const doMundo = texto => String(texto ?? '').split(/(?<=[.!?])\s+/).filter(f => f && !bastidor.test(f)).join(' ').trim();

export async function projetarRegistros(raiz, {ateEpisodio = 1} = {}) {
  const jogadores = await lerPasta(raiz, 'Personagens dos Jogadores');
  const almanaque = await lerAlmanaque(raiz, ateEpisodio);
  // Só o que os personagens viveram conta para saber quem viu o quê; prólogo, epílogo e citações ficam de fora.
  const vivido = e => !/pr[oó]logo|ep[ií]logo|cita[cç][aã]o/i.test(e.dados_categoria?.registro_do_evento?.categoria?.texto ?? '');
  const eventos = (await lerPasta(raiz, 'Eventos')).filter(e => e.historico?.[0]?.revelacao?.episodio <= ateEpisodio && vivido(e));
  const perspectiva = (cap, titulo) => almanaque.perspectivas.get(cap+'|'+norm(titulo));
  const rotas = await lerRotas(raiz, ateEpisodio);
  for (const e of rotas.eventos) e.regra = perspectiva(e.episodio, e.titulo);
  const mortes = mortesDosHerois(almanaque, jogadores, rotas);
  const ordemDe = new Map(rotas.eventos.map(e => [e.episodio+'|'+norm(e.titulo), e.ordem]));
  const viveu = (id, e) => !depoisDaMorte(mortes.get(id), e.historico[0].revelacao.episodio, ordemDe.get(e.historico[0].revelacao.episodio+'|'+norm(e.titulo)));
  // presença: chave do instante -> conjunto de personagens; nome de entidade -> conjunto, por evento
  const presentes = new Map();
  const noEvento = [];
  const lugar = local => norm(local).split(',')[0].trim().replace(/\.$/, '');
  for (const e of eventos) {
    const texto = norm(e.dados_categoria?.registro_do_evento?.envolvidos?.texto);
    const regra = perspectiva(e.historico[0].revelacao.episodio, e.titulo);
    const quem = jogadores.filter(p => regra?.testemunhas ? regra.testemunhas.includes(p.titulo) : texto.includes(norm(p.titulo)) || texto.includes(norm(p.titulo.split(' ')[0]) + ',') ).filter(p => viveu(p.id, e)).map(p => p.id);
    if (!quem.length) continue;
    const r = e.historico[0].revelacao;
    noEvento.push({texto, quem, regra, titulo:norm(e.titulo), episodio:r.episodio,
      local:lugar(r.local), chave:chave(r), dia:dia(r), minuto:faixa(r.horario?.texto)?.[0] ?? null, conhecido:!horaDesconhecida(r)});
    if (!horaDesconhecida(r)) {
      const atual = presentes.get(chave(r)) ?? new Set();
      quem.forEach(id => atual.add(id));
      presentes.set(chave(r), atual);
    }
  }
  // Último capítulo em que cada personagem esteve à mesa, fora os capítulos particulares de outros: até ali ele sabe
  // o que o grupo soube. Um personagem morto para no capítulo da morte.
  const ultimaMesa = id => Math.max(0, ...noEvento.filter(ev => ev.quem.includes(id) && !almanaque.particulares.has(ev.episodio)).map(ev => ev.episodio));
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
      const completa = !almanaque.particulares.has(ateEpisodio) && entradas.length === (d.historico ?? []).length;
      // Retrato do capítulo: o que a crônica diz da ficha naquele ponto, sem antecipar os seguintes.
      const retrato = retratoAte(almanaque, d.titulo, ateEpisodio);
      const {conhecido, revelado} = nomeNoCapitulo(almanaque, d.titulo, ateEpisodio);
      const combate = categoria === 'combate' ? segmentos(d, ateEpisodio, almanaque) : null;
      // Bestiário: espécie e natureza são o que se vê ao primeiro olhar; capacidades e fraquezas só seguem
      // quando nada da ficha passa do capítulo gravado.
      const perfil = categoria === 'criatura' ? perfilDaCriatura(d, completa) : null;
      mestre.push({
        id:d.id, categoria, nome:d.titulo, ...(conhecido !== d.titulo ? {conhecido_como:conhecido} : {}),
        ...(revelado ? {revelado} : {}), ...(combate ? {combate} : {}), ...(perfil ? {perfil} : {}),
        resumo:completa ? doMundo(d.visao_geral) || retrato : retrato, situacao:completa ? doMundo(d.estado_atual?.situacao?.texto) : '',
        localizacao:completa ? doMundo(d.estado_atual?.localizacao_atual?.texto) : '',
        rumores:completa ? (d.rumores ?? []).map(r => ({tipo:r.tipo, texto:doMundo(r.texto)})).filter(r => r.texto) : [],
        historico:entradas.map(resumo)
      });
      for (const [id, destino] of porPersonagem) {
        const afastado = ev => ev.regra?.fichas_reservadas?.includes(d.titulo) && !ev.regra.reservado_a.includes(destino.nome);
        const viu = ev => !afastado(ev) && ev.quem.includes(id) && (ev.conhecido || ev.texto.includes(nome));
        const visiveis = entradas.filter(h => {
          const r = h.revelacao, nomeada = cenaDaFonte(h.fonte);
          // A fonte que nomeia a cena liga a linha direto a ela.
          if (nomeada) {
            const cena = noEvento.find(ev => ev.episodio === r.episodio && ev.titulo === norm(nomeada));
            if (cena) return viu(cena);
          }
          // Lugares recebem as cenas vividas pelos pinos do mapa, e missões chegam pelo almanaque a quem as conhece:
          // para eles a faixa não se aplica.
          const f = faixa(r.horario?.texto), intervalo = !['local', 'missao'].includes(categoria) && f && f[1] > f[0];
          const cenas = noEvento.filter(ev => intervalo
            ? ev.dia === dia(r) && ev.minuto !== null && ev.minuto >= f[0] && ev.minuto <= f[1]
            : ev.chave === chave(r));
          const onde = lugar(r.local);
          const compativeis = cenas.filter(ev => ev.local && onde && (ev.local === onde
            || ev.local.endsWith(' '+onde) || onde.endsWith(' '+ev.local)));
          const possiveis = cenas.length === 1 ? cenas : compativeis;
          if (!intervalo && possiveis.length === 1) return viu(possiveis[0]);
          // Várias cenas no mesmo horário e lugar, como os turnos de um combate: valem as que citam a ficha (numa
          // faixa, todas, se nenhuma a cita). É preciso ter estado em todas, e ao menos uma não pode ser reservada a
          // outro: uma cena reservada só conta como prova para quem ela reserva.
          const citam = possiveis.filter(ev => ev.texto.includes(nome));
          const alvo = citam.length || !intervalo ? citam : possiveis;
          const provas = alvo.filter(ev => !ev.regra?.reservado_a || ev.regra.reservado_a.includes(destino.nome));
          return provas.length > 0 && alvo.every(ev => ev.quem.includes(id)) && provas.every(viu);
        });
        if (!visiveis.length) continue;
        const pj = jogadores.find(p => p.id === id);
        const meus = combate?.filter(c => c.envolvidos.some(e => norm(e) === norm(pj.titulo)));
        // Cada personagem vê a ficha como ela era no último capítulo em que esteve à mesa: o retrato e o nome que o
        // grupo conhecia então. Quem morreu para no capítulo da morte. Uma revelação feita num capítulo particular de
        // que ele não participou não chega a ele.
        const contato = Math.max(...visiveis.map(h => h.revelacao.episodio)), sabeAte = Math.max(contato, ultimaMesa(id));
        let {conhecido:nomeVisto, revelado:rev} = nomeNoCapitulo(almanaque, d.titulo, sabeAte, destino.nome);
        if (rev && almanaque.particulares.has(rev.capitulo) && contato < rev.capitulo) { nomeVisto = rev.antes; rev = null; }
        const visto = retratoAte(almanaque, d.titulo, sabeAte);
        destino.registros.push({id:d.id, categoria, nome:nomeVisto, ...(rev ? {revelado:rev} : {}),
          ...(visto && !almanaque.particulares.has(ateEpisodio) ? {resumo:visto} : {}), ...(meus?.length ? {combate:meus} : {}),
          ...(perfil ? {perfil:{especie:perfil.especie, natureza:perfil.natureza}} : {}), historico:visiveis.map(resumo)});
      }
    }
  }
  // Pistas e missões do almanaque: o mestre recebe todas; cada personagem, só o que ouviu ou assumiu.
  const porTitulo = new Map(mestre.map(r => [norm(r.nome), r]));
  const comoConhecido = (texto, cap = ateEpisodio, quem = null) => texto && nomeNoCapitulo(almanaque, texto, cap, quem).conhecido || texto;
  const idDoPj = new Map(jogadores.map(p => [norm(p.titulo), p.id]));
  const comoPista = x => ({tipo:x.tipo, capitulo:Number(/^cap(\d+)/.exec(x.id ?? '')?.[1]) || null, texto:doMundo(x.texto), de:x.de ?? null, local:x.local ?? null,
    quando:[x.data, x.horario].filter(Boolean).join(', ') || null, ouvido_por:(x.ouvintes ?? []).map(primeiroNome)});
  const daMissao = m => ({situacao:m.situacao, objetivo:doMundo(m.texto), pedido_por:m.pedido_por ?? null,
    assumida_por:(m.assumida_por ?? []).map(primeiroNome)});
  const fichaDo = (destino, base) => {
    let r = destino.registros.find(x => x.id === base.id);
    if (!r) { r = {id:base.id, categoria:base.categoria, nome:comoConhecido(base.nome, ultimaMesa(destino.id), destino.nome), historico:[]}; destino.registros.push(r); }
    return r;
  };
  // Escritos: as palavras de um documento, copiadas no capítulo em que o grupo o teve em mãos. O mestre recebe todos;
  // cada personagem, só os que leu. Um documento que ainda não apareceu até aquele capítulo é recusado.
  const copiados = new Map();
  for (const x of almanaque.escritos) {
    const base = porTitulo.get(norm(x.ficha));
    if (!base?.historico.some(h => h.episodio <= x.capitulo)) throw Error('Escrito antes de o documento aparecer: ' + x.ficha);
    if (base.categoria !== 'documento' || !(String(x.texto ?? '').trim() || x.imagem || x.aparencia)) throw Error('Escrito inválido no almanaque: ' + x.ficha);
    const escrito = {capitulo:x.capitulo, texto:String(x.texto ?? '').trim(), aparencia:doMundo(x.aparencia) || null, idioma:x.idioma ?? null,
      imagem:x.imagem ?? null, lido_por:(x.leitores ?? []).map(primeiroNome)};
    copiados.set(base.id, [...(copiados.get(base.id) ?? []), escrito]);
    base.escrito = escrito;
    for (const nome of x.leitores ?? []) {
      const destino = porPersonagem.get(idDoPj.get(norm(nome)));
      if (!destino) throw Error('Leitor do almanaque sem personagem: ' + nome);
      fichaDo(destino, base).escrito = escrito;
    }
  }
  for (const x of almanaque.pistas) {
    const base = porTitulo.get(norm(x.ficha));
    if (!base) throw Error('Pista do almanaque sem ficha: ' + x.ficha);
    const pista = comoPista(x);
    if (!pista.texto) continue;
    // Pista tirada de um item: guarda o item (documento, mapa, arma, qualquer objeto) e, quando ele tem texto, o trecho
    // exato. Uma pista também pode servir a mais de uma missão.
    let item = null, vista = null;
    if (x.trecho && !x.item) throw Error('Trecho sem o item de origem: ' + x.id);
    if (x.item) {
      item = porTitulo.get(norm(x.item));
      if (!['item', 'documento'].includes(item?.categoria) || !item.historico.some(h => h.episodio <= pista.capitulo))
        throw Error('Pista de um item que ainda não apareceu: ' + x.item);
      const copia = (copiados.get(item.id) ?? []).filter(e => e.capitulo <= pista.capitulo).at(-1), texto = copia?.texto;
      // Documento que ninguém conseguiu ler entra em escritos só com a aparência; aí a pista dispensa o trecho.
      if (!x.trecho && (texto || item.categoria === 'documento' && !copia)) throw Error('Pista de um escrito sem o trecho: ' + x.item);
      if (x.trecho && !corrido(texto).includes(corrido(x.trecho))) throw Error('Trecho que não está no escrito conhecido até o capítulo: ' + x.item);
      pista.item = item.id;
      // Escrito sem palavras nem desenho guarda só o que se viu: quem recebe a pista recebe também essa aparência.
      if (copia && !texto && !copia.imagem) vista = copia;
      if (x.trecho) pista.trecho = String(x.trecho).trim();
    }
    if (x.missoes?.length) pista.missoes = x.missoes.map(titulo => {
      const missao = porTitulo.get(norm(titulo));
      if (missao?.categoria !== 'missao') throw Error('Pista do almanaque sem missão: ' + titulo);
      return missao.id;
    });
    base.rumores = [...(base.rumores ?? []), pista];
    for (const nome of x.ouvintes ?? []) {
      const destino = porPersonagem.get(idDoPj.get(norm(nome)));
      if (!destino) throw Error('Ouvinte do almanaque sem personagem: ' + nome);
      const r = fichaDo(destino, base);
      r.rumores = [...(r.rumores ?? []), pista];
      // Quem sabe da pista sabe de onde ela saiu; as palavras do item continuam só com quem leu.
      if (item) {
        const r = fichaDo(destino, item);
        if (vista) r.escrito ??= vista;
      }
    }
  }
  for (const [titulo, m] of almanaque.missoes) {
    const base = porTitulo.get(titulo);
    if (!base) throw Error('Missão do almanaque sem ficha: ' + m.ficha);
    Object.assign(base, daMissao(m));
    for (const nome of m.conhecida_por ?? []) {
      const destino = porPersonagem.get(idDoPj.get(norm(nome)));
      if (destino) Object.assign(fichaDo(destino, base), daMissao(m),
        almanaque.particulares.has(ateEpisodio) ? {objetivo:''} : {});
    }
  }
  // Cada personagem só segue as ligações de uma pista até as fichas que ele mesmo tem.
  for (const destino of porPersonagem.values()) {
    const tem = new Set(destino.registros.map(r => r.id)), leu = new Set(destino.registros.filter(r => r.escrito).map(r => r.id));
    for (const r of destino.registros) if (r.rumores) r.rumores = r.rumores.map(({trecho, missoes, ...p}) => {
      const conhecidas = (missoes ?? []).filter(id => tem.has(id));
      return {...p, ...(trecho && leu.has(p.item) ? {trecho} : {}), ...(conhecidas.length ? {missoes:conhecidas} : {})};
    });
  }
  // Ecos do passado: cada citação vai às fichas que ela cita (envolvidos e lugar); o personagem só a recebe
  // se estava na cena em que foi contada.
  const palavras = t => norm(t).replace(/[^\p{L}\p{N}']+/gu, ' ').trim();
  const citaveis = mestre.map(r => [palavras(r.nome), r]).filter(([n]) => n.length >= 4);
  for (const c of almanaque.citacoes) {
    const eco = {titulo:c.titulo, quando:c.quando || null, contado_por:comoConhecido(c.contado_por) || null,
      contado_em:c.contado_em || null, texto:doMundo(c.texto)};
    if (!eco.texto) continue;
    // Só quem participou e o lugar exato do fato (não a região inteira em volta).
    const alvo = palavras([...(c.fichas ?? []), c.envolvidos, String(c.local ?? '').split(',')[0]].join(' '));
    const fichas = citaveis.filter(([n]) => (' ' + alvo + ' ').includes(' ' + n + ' ')).map(([, r]) => r);
    const [data, hora] = String(c.contado_em ?? '').split(/,\s*/);
    // Uma lembrança é só de quem lembra; um relato chega a quem estava na cena em que foi contado.
    const lembranca = /^lembran/i.test(c.contado_por ?? '');
    const ouvintes = c.ouvintes ? new Set(c.ouvintes.map(nome => idDoPj.get(norm(nome)))) : lembranca
      ? new Set(jogadores.filter(p => norm(c.contado_por).includes(norm(p.titulo))).map(p => p.id))
      : presentes.get([c.capitulo, data ?? '', hora ?? ''].join('|')) ?? new Set();
    if (ouvintes.has(undefined)) throw Error("Relato com ouvinte desconhecido");
    for (const base of fichas) {
      base.ecos = [...(base.ecos ?? []), eco];
      for (const id of ouvintes) {
        const r = porPersonagem.get(id).registros.find(x => x.id === base.id);
        if (r) r.ecos = [...(r.ecos ?? []), eco];
      }
    }
  }
  const ordem = (a, b) => a.categoria.localeCompare(b.categoria) || a.nome.localeCompare(b.nome, 'pt');
  mestre.sort(ordem);
  const personagens = [...porPersonagem.values()].filter(p => p.registros.length);
  personagens.forEach(p => p.registros.sort(ordem));
  const mapaMestre = montarMapa(rotas, jogadores, null, null, mortes);
  const pais = new Map((await lerPasta(raiz, 'Locais')).map(d => [d.id, String(d.dados_categoria?.atlas?.pertence_a?.texto ?? '').trim().replace(/\.$/, '')]));
  // Fichas de lugar como cada visão as conhece: o mestre no capítulo gravado, o personagem no último em que esteve à mesa.
  const lugaresAte = cap => new Map(mestre.filter(r => r.categoria === 'local').map(r => [r.id, {id:r.id, titulo:r.nome, pertence_a:pais.get(r.id) ?? '',
    nome:nomeNoCapitulo(almanaque, r.nome, cap).conhecido, retrato:almanaque.particulares.has(ateEpisodio) ? '' : retratoAte(almanaque, r.nome, cap)}]));
  const todas = new Map();
  personagens.forEach(p => {
    const andou = rotas.trechos.filter(t => t.personagens.includes(p.id)).flatMap(t => [t.de, t.para]).map(id => rotas.pontos[id]?.local_id);
    const ids = new Set([...p.registros.map(r => r.id), ...andou]);
    p.mapa = montarMapa(rotas, jogadores, ids, p.id, mortes);
    const cenas = cenasDosPontos(rotas, jogadores.find(j => j.id === p.id), mortes.get(p.id));
    for (const [ponto, lista] of cenas) {
      const juntas = todas.get(ponto) ?? new Map();
      lista.forEach(c => juntas.set(c.episodio+'|'+c.ordem, c));
      todas.set(ponto, juntas);
    }
    darLugarAosPontos(p, almanaque, lugaresAte(ultimaMesa(p.id)), cenas);
    p.registros.sort(ordem);
  });
  const doMestre = {registros:mestre, mapa:mapaMestre};
  darLugarAosPontos(doMestre, almanaque, lugaresAte(ateEpisodio), new Map([...todas].map(([ponto, lista]) =>
    [ponto, [...lista.values()].sort((a, b) => a.episodio - b.episodio || a.ordem - b.ordem)])));
  mestre.sort(ordem);
  // O fim da jornada vai ao mestre e a quem esteve no último capítulo gravado.
  const noUltimo = new Set(noEvento.filter(ev => eventos.some(e => chave(e.historico[0].revelacao) === ev.chave
    && e.historico[0].revelacao.episodio === ateEpisodio)).flatMap(ev => ev.quem));
  if (almanaque.jornada && !almanaque.particulares.has(ateEpisodio)) personagens.forEach(p => { if (noUltimo.has(p.id)) p.jornada = jornadaPara(almanaque.jornada, p.nome, p.registros, rotas.cores); });
  const herois = jogadores.map(p => heroi(p, rotas, eventos, almanaque, mestre, mortes.get(p.id), viveu)).filter(h => h.capitulos.length);
  // Cenas paralelas: o mestre recebe todas; cada personagem, as dos capítulos em que esteve à mesa. Uma cena com
  // "para" (o sonho de um só, por exemplo) vai só a quem a viveu.
  const cenas = almanaque.cenas.filter(c => c.texto);
  const cenaDe = p => c => !c.para || c.para.some(n => norm(n) === norm(p.nome));
  personagens.forEach(p => { const caps = herois.find(h => h.id === p.id)?.capitulos ?? [];
    p.cenas = cenas.filter(c => caps.includes(c.capitulo) && !almanaque.particulares.has(c.capitulo)).filter(cenaDe(p)).map(({para, ...c}) => c); });
  personagens.forEach(p => { p.heroi = herois.find(h => h.id === p.id) ?? null; });
  // Nomes que aparecem dentro de pistas e missões seguem o nome conhecido no capítulo de cada visão.
  for (const [lista, cap, quem] of [[mestre, ateEpisodio, null], ...personagens.map(p => [p.registros, ultimaMesa(p.id), p.nome])]) for (const r of lista) {
    if (r.pedido_por) r.pedido_por = comoConhecido(r.pedido_por, cap, quem);
    r.rumores?.forEach(x => { if (x.de) x.de = comoConhecido(x.de, cap, quem); });
  }
  return {versao:2, ate_episodio:ateEpisodio, mestre, mapa:mapaMestre, personagens, herois, cenas,
    ...(almanaque.jornada ? {jornada:jornadaPara(almanaque.jornada, null, mestre, rotas.cores)} : {})};
}


// Somente no servidor local do mestre. O limite vem da campanha, nunca do motor.
export async function diarioDoMestre(raiz) {
  const arquivos = await readdir(join(raiz, 'campanha/cartografia/almanaque'));
  const numeros = arquivos.map(nome => /^cap(\d+)\.json$/.exec(nome)).filter(Boolean).map(m => Number(m[1]));
  const ateEpisodio = Math.max(0, ...numeros);
  for (let cap = 1; cap <= ateEpisodio; cap++) {
    if (!numeros.includes(cap)) throw Error('Almanaque incompleto');
    const prefixo = join(raiz, 'campanha/cartografia/rotas/ep'+String(cap).padStart(2, '0'));
    await Promise.all(['.json','-eventos.json'].map(sufixo => access(prefixo+sufixo)));
  }
  const {mestre, mapa, herois, cenas, jornada} = await projetarRegistros(raiz, {ateEpisodio});
  return {tipo:'mestre', nome:'Mestre', ate_episodio:ateEpisodio, registros:mestre, mapa, herois, cenas, jornada};
}
