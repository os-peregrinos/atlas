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
    rotas.trechos.push(...arquivo.trechos.map(t => ({...t, id:ep+':'+t.id, episodio:ep,
      de:t.de ? ep+':'+t.de : null, para:t.para ? ep+':'+t.para : null})));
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

const bastidor = /epis[oó]dio|dossi[eê]|cronologia|transcri|minutagem|v[ií]deo|youtube|\bjson\b|estimativa de mesa|toril gis/i;
export const doMundo = texto => String(texto ?? '').split(/(?<=[.!?])\s+/).filter(f => f && !bastidor.test(f)).join(' ').trim();

export async function projetarRegistros(raiz, {ateEpisodio = 1} = {}) {
  const jogadores = await lerPasta(raiz, 'Personagens dos Jogadores');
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
      mestre.push({
        id:d.id, categoria, nome:d.titulo,
        resumo:completa ? doMundo(d.visao_geral) : '', situacao:completa ? doMundo(d.estado_atual?.situacao?.texto) : '',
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
        if (visiveis.length) destino.registros.push({id:d.id, categoria, nome:d.titulo, historico:visiveis.map(resumo)});
      }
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
  return {versao:1, ate_episodio:ateEpisodio, mestre, mapa:mapaMestre, personagens};
}
