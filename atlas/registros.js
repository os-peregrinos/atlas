// Registros consultáveis: NPCs, itens, documentos e demais dossiês, por personagem.
// O mestre vê tudo; cada jogador só vê o diário do seu personagem (observador, sem editar).
const chave = 'registros';
const rotulos = {
  npc:'NPCs', item:'Itens', documento:'Documentos', local:'Locais', criatura:'Criaturas',
  sociedade:'Sociedades', divindade:'Divindades', missao:'Missões', magia:'Magias', combate:'Combates'
};
const normalizar = texto => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}' ]/gu,'').trim().toLowerCase();

function validar(dados) {
  const texto = valor => typeof valor === 'string' && valor.trim() && valor.length <= 250;
  const lista = registros => Array.isArray(registros) && registros.every(r =>
    texto(r.id) && texto(r.nome) && r.categoria in rotulos && Array.isArray(r.historico));
  if (dados?.versao !== 1 || !Number.isSafeInteger(dados.ate_episodio) || !lista(dados.mestre)
    || !Array.isArray(dados.personagens) || !dados.personagens.every(p => texto(p.id) && texto(p.nome) && lista(p.registros))) {
    throw Error('Contrato de registros inválido.');
  }
  return dados;
}

export function consultarRegistros() {
  return game.journal.contents
    .filter(d => d.getFlag('atlas', chave) && d.testUserPermission(game.user, 'OBSERVER'))
    .map(d => ({diario:d.id, ...structuredClone(d.getFlag('atlas', chave))}));
}

export async function sincronizarRegistros(dados) {
  if (!game.user.isGM) throw Error('Só o mestre sincroniza os registros.');
  validar(dados);
  const alvos = [{tipo:'mestre', id:'mestre', nome:'Registros · Mestre', ate_episodio:dados.ate_episodio,
    registros:dados.mestre, ownership:{default:0}, donos:[]}];
  for (const p of dados.personagens) {
    const ator = game.actors.find(a => a.type === 'character' && normalizar(a.name) === normalizar(p.nome));
    const donos = ator ? game.users.filter(u => !u.isGM && ator.testUserPermission(u, 'OWNER')) : [];
    alvos.push({tipo:'personagem', id:p.id, nome:'Registros · '+p.nome, personagem:p.nome, ate_episodio:dados.ate_episodio,
      registros:p.registros, ownership:{default:0, ...Object.fromEntries(donos.map(u => [u.id, 2]))},
      donos:donos.map(u => u.name), ator:ator?.id ?? null});
  }
  const atuais = game.journal.contents.filter(d => d.getFlag('atlas', chave));
  const resumo = {criados:0, atualizados:0, removidos:0, personagens:[]};
  for (const alvo of alvos) {
    const {ownership, donos, nome, ...valor} = alvo;
    const diario = atuais.find(d => d.getFlag('atlas', chave).id === alvo.id);
    const conteudo = {...valor, nome:alvo.personagem ?? 'Mestre'};
    if (diario) {
      const antigos = Object.keys(diario.ownership).filter(id => id !== 'default' && !(id in ownership));
      await diario.update({name:nome, ownership:{...ownership, ...Object.fromEntries(antigos.map(id => ['-='+id, null]))},
        flags:{atlas:{[chave]:conteudo}}});
      resumo.atualizados++;
    } else {
      await foundry.documents.JournalEntry.create({name:nome, ownership, flags:{atlas:{[chave]:conteudo}}});
      resumo.criados++;
    }
    resumo.personagens.push({nome:alvo.personagem ?? 'Mestre', donos, registros:alvo.registros.length});
  }
  for (const diario of atuais) {
    if (!alvos.some(a => a.id === diario.getFlag('atlas', chave).id)) { await diario.delete(); resumo.removidos++; }
  }
  return resumo;
}

const criar = (etiqueta, classe, texto) => {
  const no = document.createElement(etiqueta);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
};

// Monta o painel. `visoes` é a lista de diários que o usuário pode ver.
export function montarRegistros(raiz, visoes) {
  const painel = criar('section', 'registros');
  if (!visoes.length) {
    painel.append(criar('p', 'vazio', game.user.isGM
      ? 'Nenhum registro sincronizado ainda. Peça ao assistente para sincronizar os registros.'
      : 'Seu personagem ainda não tem registros neste Atlas.'));
    raiz.append(painel);
    return () => painel.remove();
  }
  const barra = criar('div', 'registros-barra');
  const seletor = criar('select');
  seletor.title = 'Quem está consultando';
  visoes.sort((a, b) => (a.tipo === 'mestre' ? -1 : b.tipo === 'mestre' ? 1 : a.nome.localeCompare(b.nome, 'pt')))
    .forEach((v, i) => seletor.append(new Option(v.tipo === 'mestre' ? 'Mestre (tudo)' : v.nome, String(i))));
  seletor.hidden = visoes.length === 1;
  const busca = criar('input'); busca.type = 'search'; busca.placeholder = 'Buscar registro';
  barra.append(seletor, busca);
  const filtros = criar('div', 'registros-filtros');
  const lista = criar('ul', 'registros-lista');
  const detalhe = criar('article', 'registros-detalhe');
  painel.append(barra, filtros, lista, detalhe);
  raiz.append(painel);
  let categoria = null;
  const pintar = () => {
    const visao = visoes[Number(seletor.value)];
    const termo = normalizar(busca.value);
    const todos = visao.registros;
    filtros.replaceChildren(...[null, ...Object.keys(rotulos).filter(c => todos.some(r => r.categoria === c))].map(c => {
      const botao = criar('button', '', c ? rotulos[c]+' '+todos.filter(r => r.categoria === c).length : 'Tudo '+todos.length);
      botao.type = 'button'; botao.setAttribute('aria-pressed', String(categoria === c));
      botao.onclick = () => { categoria = c; pintar(); };
      return botao;
    }));
    const vistos = todos.filter(r => (!categoria || r.categoria === categoria) && (!termo || normalizar(r.nome).includes(termo)));
    lista.replaceChildren(...vistos.map(r => {
      const item = criar('li'); const botao = criar('button', 'cat-'+r.categoria);
      botao.type = 'button';
      botao.append(criar('span', 'tag', rotulos[r.categoria].replace(/s$/, '')), criar('span', '', r.nome));
      botao.onclick = () => mostrar(r, visao);
      item.append(botao); return item;
    }));
    if (!vistos.length) lista.append(criar('li', 'vazio', 'Nada encontrado.'));
  };
  const mostrar = (registro, visao) => {
    detalhe.replaceChildren(criar('h3', '', registro.nome), criar('p', 'subtitulo', rotulos[registro.categoria]+' · até o episódio '+visao.ate_episodio));
    if (registro.resumo) detalhe.append(criar('p', 'resumo', registro.resumo));
    if (registro.situacao) detalhe.append(criar('p', '', 'Situação: '+registro.situacao));
    if (registro.localizacao) detalhe.append(criar('p', '', 'Localização: '+registro.localizacao));
    for (const h of registro.historico) {
      const bloco = criar('div', 'evento');
      bloco.append(criar('b', '', 'Ep. '+h.episodio+' · '+h.data+(h.horario && h.horario !== 'Desconhecido' ? ' · '+h.horario : '')),
        criar('p', '', h.descricao));
      if (h.local) bloco.append(criar('small', '', h.local));
      detalhe.append(bloco);
    }
    if (registro.rumores?.length) {
      detalhe.append(criar('h4', '', 'Rumores e questões em aberto'));
      for (const r of registro.rumores) detalhe.append(criar('p', '', r.tipo+': '+r.texto));
    }
  };
  seletor.onchange = () => { detalhe.replaceChildren(); pintar(); };
  busca.oninput = pintar;
  pintar();
  return () => painel.remove();
}
