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
      mestre.push({
        id:d.id, categoria, nome:d.titulo,
        resumo:d.visao_geral ?? '', situacao:d.estado_atual?.situacao?.texto ?? '',
        localizacao:d.estado_atual?.localizacao_atual?.texto ?? '',
        rumores:(d.rumores ?? []).map(r => ({tipo:r.tipo, texto:r.texto})),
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
  return {versao:1, ate_episodio:ateEpisodio, mestre, personagens};
}
