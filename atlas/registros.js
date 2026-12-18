// Diário consultável: rostos, lugares, achados, escritos e demais fichas, por personagem.
// O mestre vê tudo; cada jogador só vê o diário do seu personagem (observador, sem editar).
import { tipos, ordemDosTipos, montarCodice, procurar, normalizar as normal } from './codice.js';
import { feitos, cartaoDoChat } from './jogo.js';
import { criar, icone, botao, romano } from './dom.js';
import { montarHeroi, montarSessao, desenharHeroi, desenharSessao } from './heroi.js';
export { romano };
const chave = 'registros';
const rotulos = Object.fromEntries(Object.entries(tipos).map(([k, t]) => [k, t.rotulo]));
const normalizar = texto => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}' ]/gu,'').trim().toLowerCase();

function validar(dados) {
  const texto = valor => typeof valor === 'string' && valor.trim() && valor.length <= 250;
  const mapaOk = mapa => mapa === undefined || mapa === null || (Array.isArray(mapa.pontos) && Array.isArray(mapa.areas) && (mapa.linhas === undefined || Array.isArray(mapa.linhas)) && Array.isArray(mapa.arvores) && Array.isArray(mapa.trechos) && Array.isArray(mapa.eventos) && Number.isFinite(mapa.inicio) && Number.isFinite(mapa.fim));
  const lista = registros => Array.isArray(registros) && registros.every(r =>
    texto(r.id) && texto(r.nome) && r.categoria in rotulos && Array.isArray(r.historico));
  const jornadaOk = j => j === undefined || j === null || (Number.isSafeInteger(j.capitulo) && typeof j.titulo === 'string'
    && ['estado','pontas','gancho'].every(k => typeof (j[k] ?? '') === 'string'));
  const heroiOk = h => h === undefined || h === null || (texto(h.id) && texto(h.nome) && Array.isArray(h.capitulos) && Array.isArray(h.combates));
  // Cenas paralelas aos aventureiros (abertura e encerramento de cada capítulo).
  const cenasOk = c => c === undefined || (Array.isArray(c) && c.every(x => texto(x.titulo) && Number.isSafeInteger(x.capitulo)
    && ['prologo', 'epilogo'].includes(x.tipo) && typeof (x.texto ?? '') === 'string'));
  const heroisOk = lista => lista === undefined || (Array.isArray(lista) && lista.every(heroiOk));
  if (![1, 2].includes(dados?.versao) || !heroisOk(dados.herois) || !Number.isSafeInteger(dados.ate_episodio) || !lista(dados.mestre) || !mapaOk(dados.mapa) || !jornadaOk(dados.jornada) || !cenasOk(dados.cenas)
    || !Array.isArray(dados.personagens) || !dados.personagens.every(p => texto(p.id) && texto(p.nome) && lista(p.registros) && mapaOk(p.mapa) && jornadaOk(p.jornada) && heroiOk(p.heroi) && cenasOk(p.cenas)
      && (p.observadores===undefined || Array.isArray(p.observadores) && p.observadores.every(texto)))) {
    throw Error('Contrato de registros inválido.');
  }
  return dados;
}

export function consultarRegistros() {
  return game.journal.contents
    .filter(d => d.getFlag('atlas', chave) && d.testUserPermission(game.user, 'OBSERVER'))
    .filter(d=>game.user.isGM || d.getFlag('atlas',chave).tipo==='personagem')
    .map(d => ({diario:d.id, ...structuredClone(d.getFlag('atlas', chave))}));
}

export async function sincronizarRegistros(dados) {
  if (!game.user.isGM) throw Error('Só o mestre sincroniza os registros.');
  validar(dados);
  const alvos = [{tipo:'mestre', id:'mestre', nome:'Registros · Mestre', ate_episodio:dados.ate_episodio,
    registros:dados.mestre, mapa:dados.mapa ?? null, jornada:dados.jornada ?? null, herois:dados.herois ?? [], cenas:dados.cenas ?? [], ownership:{default:0}, donos:[]}];
  for (const p of dados.personagens) {
    const atores = game.actors.filter(a => a.type === 'character' && normalizar(a.name) === normalizar(p.nome));
    if (atores.length>1) throw Error('Há mais de uma ficha com o nome '+p.nome+'.');
    const [ator] = atores;
    const nomes = (p.observadores ?? []).map(normalizar);
    const indicados = nomes.map(nome => game.users.find(u => !u.isGM && normalizar(u.name) === nome));
    if (indicados.includes(undefined)) throw Error('Usuário observador não encontrado para '+p.nome+'.');
    // Donos da ficha e usuários indicados veem o diário (nível de observador, sem editar), sem tocar na ficha.
    const donos = [...new Set([...(ator ? game.users.filter(u => !u.isGM && ator.testUserPermission(u, 'OWNER')) : []), ...indicados])];
    alvos.push({tipo:'personagem', id:p.id, nome:'Registros · '+p.nome, personagem:p.nome, ate_episodio:dados.ate_episodio,
      registros:p.registros, mapa:p.mapa ?? null, jornada:p.jornada ?? null, herois:p.heroi ? [p.heroi] : [], cenas:p.cenas ?? [], ownership:{default:0, ...Object.fromEntries(donos.map(u => [u.id, 2]))},
      donos:donos.map(u => u.name), ator:ator?.id ?? null});
  }
  const atuais = game.journal.contents.filter(d => d.getFlag('atlas', chave));
  if (new Set(alvos.map(a=>a.id)).size!==alvos.length || new Set(atuais.map(d=>d.getFlag('atlas',chave).id)).size!==atuais.length)
    throw Error('Registro de perspectiva duplicado.');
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

// Ficha do Foundry ligada a uma carta. O mestre abre a de qualquer ator ou item com o mesmo nome; o jogador,
// só o que pertence ao personagem dele: o próprio ator ou um item que está na ficha desse ator.
export const docDe = ficha => {
  const jogo = globalThis.game;
  if (!jogo?.actors) return null;
  const mesmo = d => normal(d.name) === normal(ficha.nome);
  const ehItem = ['item','documento'].includes(ficha.categoria);
  const ehAtor = ['npc','criatura','divindade'].includes(ficha.categoria);
  if (!ehItem && !ehAtor) return null;
  if (jogo.user?.isGM) {
    if (ehAtor) return jogo.actors.find(mesmo) ?? null;
    return jogo.items?.find?.(mesmo) ?? jogo.actors.contents?.flatMap(a => a.items?.contents ?? []).find(mesmo) ?? null;
  }
  const meus = (jogo.actors.contents ?? []).filter(a => a.isOwner);
  if (ehAtor) return meus.find(mesmo) ?? null;
  return meus.flatMap(a => a.items?.contents ?? []).find(mesmo) ?? null;
};
const selo = (ficha, grande = false) => {
  const tipo = ficha.tipo, s = criar('span', 'selo cor-'+tipo.cor+(grande ? ' grande' : ''));
  const img = docDe(ficha)?.img;
  if (img && !/mystery-man/.test(img)) { const i = criar('img'); i.src = img; i.alt = ''; s.append(i); s.classList.add('retrato'); }
  else s.append(icone(tipo.icone));
  return s;
};
// Ordem do códice: o que está em jogo (missões) primeiro.
const ordemCodice = ['missao', ...ordemDosTipos.filter(c => c !== 'missao')];

// Teia de ligações: a ficha no centro e as ligadas em volta; cada nó abre a ficha dele.
function teia(f, codice, abrir) {
  const NS = 'http://www.w3.org/2000/svg', el = (n, a = {}) => { const e = document.createElementNS(NS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
  const ids = f.ligacoes.slice(0, 14), W = 420, H = 300, cx = W / 2, cy = H / 2;
  const svg = el('svg', {viewBox:`0 0 ${W} ${H}`, class:'teia', role:'img', 'aria-label':'Teia de ligações de '+f.nome});
  const pos = ids.map((id, i) => { const a = -Math.PI / 2 + i / ids.length * Math.PI * 2; return [cx + Math.cos(a) * 160, cy + Math.sin(a) * 112]; });
  pos.forEach(([x, y]) => svg.append(el('line', {x1:cx, y1:cy, x2:x, y2:y, class:'fio'})));
  const no = (id, x, y, centro) => {
    const o = codice.ficha(id), g = el('g', {class:'no cor-'+o.tipo.cor+(centro ? ' centro' : ''), tabindex:centro ? -1 : 0, role:centro ? 'presentation' : 'button'});
    g.append(el('circle', {cx:x, cy:y, r:centro ? 15 : 9}));
    const t = el('text', {x, y:y + (centro ? 30 : 22), 'text-anchor':'middle'});
    t.textContent = o.nome.length > 22 ? o.nome.slice(0, 21) + '…' : o.nome;
    g.append(t);
    if (!centro) { g.onclick = () => abrir(id); g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') abrir(id); }; }
    const titulo = el('title'); titulo.textContent = o.tipo.um + ': ' + o.nome; g.append(titulo);
    svg.append(g);
  };
  ids.forEach((id, i) => no(id, ...pos[i], false));
  no(f.id, cx, cy, true);
  return svg;
}

// Monta o diário de uma visão (a do mestre ou a de um personagem). Devolve {liberar, abrir}.
// Número do capítulo em algarismos romanos, como nos livros.

// "Enquanto isso…": cenas que acontecem em paralelo aos aventureiros. O jogador viu à mesa, o personagem não sabe.
export function enquantoIsso(cenas, titulo, alheio) {
  const bloco = criar('section', 'enquanto-isso');
  const h = criar('h4'); h.append(icone('fa-eye'), criar('span', '', titulo));
  bloco.append(h);
  for (const c of cenas) {
    const cena = criar('div', 'cena-paralela ' + c.tipo);
    const cab = criar('b', '', c.titulo);
    const onde = [c.local, c.quando].filter(Boolean).join(' · ');
    cena.append(cab);
    if (onde) cena.append(criar('small', 'onde', onde));
    if (c.texto) cena.append(criar('p', '', c.texto));
    if (alheio) { const m = criar('small', 'alheio'); m.append(icone('fa-eye-slash'), criar('span', '', 'Seu personagem não presenciou')); cena.append(m); }
    bloco.append(cena);
  }
  return bloco;
}

// Cartão "Na última jornada": onde o grupo ficou, o que segue sem resposta e o que vem a seguir.
// acoes: {abrirDiario?, fechar} — o cartão se remove sozinho ao fechar.
export function cartaoJornada(raiz, jornada, acoes = {}, cenas = [], alheio = false) {
  const doCapitulo = tipo => cenas.filter(c => c.capitulo === jornada.capitulo && c.tipo === tipo);
  raiz.querySelector(':scope > .jornada-cartao')?.remove();
  const fundo = criar('div', 'jornada-cartao');
  const cartao = criar('article', 'jornada');
  cartao.setAttribute('role', 'dialog');
  cartao.setAttribute('aria-label', 'Na última jornada');
  const topo = criar('div', 'jornada-topo');
  const selo = criar('span', 'selo-jornada'); selo.append(icone('fa-scroll'));
  const titulos = criar('div');
  titulos.append(criar('small', '', 'Na última jornada'),
    criar('h3', '', 'Capítulo ' + romano(jornada.capitulo) + (jornada.titulo ? ' · ' + jornada.titulo : '')));
  topo.append(selo, titulos);
  cartao.append(topo);
  const abertura = doCapitulo('prologo');
  if (abertura.length) cartao.append(enquantoIsso(abertura, 'Enquanto isso, longe dali…', alheio));
  for (const [chave, rotulo, ic] of [['estado', 'Onde ficamos', 'fa-campground'], ['pontas', 'O que segue sem resposta', 'fa-circle-question'],
    ['gancho', 'O que vem a seguir', 'fa-route']]) {
    if (!jornada[chave]) continue;
    const parte = criar('section');
    const h = criar('h4'); h.append(icone(ic), criar('span', '', rotulo));
    parte.append(h, criar('p', '', jornada[chave]));
    cartao.append(parte);
  }
  const encerramento = doCapitulo('epilogo');
  if (encerramento.length) cartao.append(enquantoIsso(encerramento, 'E, enquanto isso…', alheio));
  const rodape = criar('div', 'jornada-rodape');
  const sair = () => { fundo.remove(); acoes.fechar?.(); };
  if (acoes.abrirDiario) {
    const b = botao('jornada-diario', icone('fa-book-open'), criar('span', '', 'Abrir o diário'));
    b.onclick = () => { sair(); acoes.abrirDiario(); };
    rodape.append(b);
  }
  const seguir = botao('jornada-seguir', icone('fa-person-hiking'), criar('span', '', 'Seguir viagem'));
  seguir.onclick = sair;
  rodape.append(seguir);
  cartao.append(rodape);
  fundo.append(cartao);
  fundo.onclick = e => { if (e.target === fundo) sair(); };
  fundo.onkeydown = e => { if (e.key === 'Escape') sair(); };
  raiz.append(fundo);
  seguir.focus();
  return fundo;
}

// extras (todos opcionais, dados pelo Foundry): bolsa (nomes de itens na ficha do personagem), novas (ids com novidade),
// compartilhar(html) para o chat e quadro {ler, gravar, outros} para o quadro de investigação.
export function montarRegistros(raiz, visao, extras = {}) {
  const painel = criar('section', 'registros codice');
  const fechar = criar('button', 'fechar', '×'); fechar.type = 'button'; fechar.title = 'Fechar o diário';
  const entregar = {liberar: () => painel.remove(), abrir: () => {}, aoFechar: null};
  fechar.onclick = () => entregar.aoFechar?.();
  painel.append(fechar);
  raiz.append(painel);
  if (!visao) {
    painel.append(criar('p', 'vazio', game.user.isGM
      ? 'O diário ainda está em branco. Peça ao assistente para escrever os registros.'
      : 'Seu personagem ainda não escreveu nada neste diário.'));
    return entregar;
  }
  const codice = montarCodice(visao.registros, {ateEpisodio: visao.ate_episodio});
  const pontos = new Set((visao.mapa?.pontos ?? []).map(p => p.registro_id).filter(Boolean));
  const todasNovas = codice.placar.novidades === codice.fichas.length;
  const ehNova = f => extras.novas ? extras.novas.has(f.id) : (f.nova && !todasNovas);
  const naBolsa = f => ['item','documento'].includes(f.categoria) && Boolean(extras.bolsa?.has(normal(f.nome)));
  const conquistas = feitos(codice, visao.mapa);
  const compartilhar = (cartao, botaoTexto = 'Mostrar ao grupo') => {
    if (!extras.compartilhar) return null;
    const b = botao('ver-mapa compartilhar', icone('fa-comment-dots'), criar('span', '', botaoTexto));
    b.onclick = async () => { b.disabled = true; try { await extras.compartilhar(cartaoDoChat(cartao())); } finally { b.disabled = false; } };
    return b;
  };
  // Quadro de investigação: pistas fixadas pelo jogador, com anotação e ligação entre elas.
  const quadro = extras.quadro ? {pinos:[], ...(extras.quadro.ler() ?? {})} : null;
  const salvarQuadro = () => extras.quadro?.gravar(structuredClone(quadro));
  const fixada = (fichaId, texto) => quadro?.pinos.some(p => p.ficha === fichaId && p.texto === texto);

  painel.append(criar('h2', '', visao.tipo === 'mestre' ? 'Diário do Mestre' : 'Diário de ' + visao.nome));
  if (visao.jornada) {
    const faixa = botao('jornada-faixa', icone('fa-scroll'), criar('span', '', 'Na última jornada'),
      criar('small', '', 'Capítulo ' + romano(visao.jornada.capitulo)));
    faixa.title = 'Onde o grupo ficou e o que vem a seguir';
    faixa.onclick = () => cartaoJornada(raiz, visao.jornada, {}, visao.cenas ?? [], visao.tipo !== 'mestre');
    painel.append(faixa);
  }
  const pistas = codice.fichas.flatMap(f => f.pistas.map(p => ({...p, ficha:f.id})));
  const paralelas = visao.cenas ?? [];
  const busca = criar('input'); busca.type = 'search'; busca.placeholder = 'Procurar no diário';
  const filtros = criar('div', 'registros-filtros');
  const grade = criar('div', 'cartas');
  const ficha = criar('article', 'registros-detalhe'); ficha.hidden = true;
  painel.append(busca, filtros, grade, ficha);

  // Heróis da visão: o próprio (jogador), os dois do diário conjunto ou todos (mestre).
  const herois = visao.herois ?? (visao.heroi ? [visao.heroi] : []);
  const sessao = visao.tipo === 'mestre' ? montarSessao(codice, visao) : null;
  let categoria = null, trilha = [], heroiAberto = null;
  function desenharHerois() {
    const pagina = criar('div', 'pagina');
    const proprio = visao.tipo !== 'mestre';
    const lista = herois.length > 1 && !heroiAberto ? herois : [herois.find(h => h.id === heroiAberto) ?? herois[0]];
    if (lista.length > 1) {
      pagina.append(...lista.map(h => {
        const texto = criar('span', 'texto');
        texto.append(criar('b', '', h.nome), criar('small', '', 'Capítulos ' + h.capitulos.map(romano).join(' · ')));
        const s = criar('span', 'selo cor-rosto'); s.append(criar('b', '', h.nome[0]));
        const carta = botao('carta cor-rosto', s, texto);
        carta.onclick = () => { heroiAberto = h.id; pintar(); };
        return carta;
      }));
    } else {
      const h = lista[0];
      const ator = extras.heroi?.(h.nome) ?? null;
      if (herois.length > 1) {
        const voltar = botao('voltar', icone('fa-arrow-left'), criar('span', '', 'Todos os heróis'));
        voltar.onclick = () => { heroiAberto = null; pintar(); };
        pagina.append(voltar);
      }
      const corpo = criar('div', '');
      desenharHeroi(corpo, montarHeroi(h, codice, {ator, proprio:proprio && herois.length === 1}),
        {abrir:id => abrir(id, true), abrirAtor:ator?.abrir});
      pagina.append(corpo);
    }
    grade.replaceChildren(pagina);
  }
  const pintar = () => {
    const presentes = ordemCodice.filter(c => codice.fichas.some(f => f.categoria === c));
    const especiais = {heroi:{rotulo:visao.tipo === 'mestre' ? 'Heróis' : 'Herói', icone:'fa-user-shield', qtd:herois.length},
      sessao:{rotulo:'Sessão', icone:'fa-dice-d20', qtd:sessao?.missoes.length ?? 0},
      pistas:{rotulo:'Pistas', icone:'fa-ear-listen', qtd:pistas.length},
      paralelas:{rotulo:'Enquanto isso', icone:'fa-eye', qtd:paralelas.length},
      feitos:{rotulo:'Feitos', icone:'fa-medal', qtd:conquistas.length},
      quadro:{rotulo:'Quadro', icone:'fa-thumbtack', qtd:quadro?.pinos.length ?? 0}};
    const opcoes = [...(herois.length ? ['heroi'] : []), ...(sessao ? ['sessao'] : []), null, ...presentes, ...(pistas.length ? ['pistas'] : []), ...(paralelas.length ? ['paralelas'] : []), ...(conquistas.length ? ['feitos'] : []), ...(quadro ? ['quadro'] : [])];
    filtros.replaceChildren(...opcoes.map(c => {
      const e = especiais[c];
      const qtd = e ? e.qtd : c ? codice.fichas.filter(f => f.categoria === c).length : codice.fichas.length;
      const rotulo = e ? e.rotulo : c ? tipos[c].rotulo : 'Tudo';
      // Filtros compactos: ícone e contagem; o selecionado mostra também o nome.
      const b = botao('filtro', icone(e ? e.icone : c ? tipos[c].icone : 'fa-book-open'),
        criar('span', 'nome', rotulo), criar('b', '', String(qtd)));
      b.title = rotulo;
      b.setAttribute('aria-pressed', String(categoria === c));
      b.onclick = () => { categoria = c; pintar(); };
      return b;
    }));
    if (categoria === 'feitos') {
      grade.replaceChildren(...conquistas.map(x => {
        const carta = criar('div', 'carta feito');
        const s = criar('span', 'selo medalha'); s.append(icone(x.icone));
        const texto = criar('span', 'texto'); texto.append(criar('b', '', x.titulo), criar('small', '', [x.texto, x.quando].filter(Boolean).join(' · ')));
        carta.append(s, texto);
        return carta;
      }));
      return;
    }
    if (categoria === 'quadro') { desenharQuadro(); return; }
    if (categoria === 'paralelas') {
      const pagina = criar('div', 'pagina');
      const capitulos = [...new Set(paralelas.map(c => c.capitulo))].sort((a, b) => b - a);
      for (const cap of capitulos) {
        pagina.append(criar('h3', 'capitulo-paralelo', 'Capítulo ' + romano(cap)));
        for (const tipo of ['prologo', 'epilogo']) {
          const lista = paralelas.filter(c => c.capitulo === cap && c.tipo === tipo);
          if (lista.length) pagina.append(enquantoIsso(lista, tipo === 'prologo' ? 'Na abertura' : 'No encerramento', visao.tipo !== 'mestre'));
        }
      }
      grade.replaceChildren(pagina);
      return;
    }
    if (categoria === 'heroi') { desenharHerois(); return; }
    if (categoria === 'sessao') { const alvo = criar('div', 'pagina'); desenharSessao(alvo, sessao, {abrir:id => abrir(id, true)}); grade.replaceChildren(alvo); return; }
    if (categoria === 'pistas') {
      const termo = normal(busca.value);
      const lista = pistas.filter(p => !termo || normal(p.texto + ' ' + codice.ficha(p.ficha).nome).includes(termo));
      grade.replaceChildren(...lista.map(p => {
        const f = codice.ficha(p.ficha);
        const texto = criar('span', 'texto');
        texto.append(criar('b', '', p.texto), criar('small', '', [p.tipo, p.de ? 'por ' + p.de : '', f.nome].filter(Boolean).join(' · ')));
        const s = criar('span', 'selo cor-'+(p.tipo === 'Sussurro' ? 'magia' : p.tipo === 'Visto' ? 'lugar' : 'rosto'));
        s.append(icone(p.tipo === 'Sussurro' ? 'fa-ear-listen' : p.tipo === 'Visto' ? 'fa-eye' : 'fa-circle-question'));
        const carta = botao('carta pista-carta', s, texto);
        carta.onclick = () => abrir(p.ficha, true);
        return carta;
      }));
      if (!lista.length) grade.append(criar('p', 'vazio', 'Nenhuma pista com essas palavras.'));
      return;
    }
    const vistas = procurar(codice, busca.value, categoria)
      .sort((a, b) => ordemCodice.indexOf(a.categoria)-ordemCodice.indexOf(b.categoria) || a.nome.localeCompare(b.nome, 'pt'));
    let grupoAtual = null;
    grade.replaceChildren(...vistas.flatMap(f => {
      const titulo = !categoria && f.categoria !== grupoAtual ? [criar('h5', 'grupo-cartas', tipos[f.categoria].rotulo)] : [];
      grupoAtual = f.categoria;
      const texto = criar('span', 'texto');
      const nome = criar('b', '', f.nome);
      if (ehNova(f)) nome.append(criar('em', 'descoberta', extras.novas ? 'Novo' : 'Descoberta'));
      if (naBolsa(f)) nome.append(criar('em', 'bolsa', 'Na bolsa'));
      if (f.revelado?.capitulo === visao.ate_episodio) nome.append(criar('em', 'revelado', 'Revelado'));
      texto.append(nome, criar('small', '', f.tipo.um + (f.primeira ? ' · ' + f.primeira.replace(/ de \d+ CV/, '') : '')));
      const carta = botao('carta cor-'+f.tipo.cor, selo(f), texto);
      carta.onclick = () => abrir(f.id, true);
      return [...titulo, carta];
    }));
    if (!vistas.length) grade.append(criar('p', 'vazio', 'Nada anotado com esse nome.'));
  };

  const chip = id => {
    const f = codice.ficha(id);
    const b = botao('ligacao cor-'+f.tipo.cor, icone(f.tipo.icone), criar('span', '', f.nome));
    b.onclick = () => abrir(id, false);
    return b;
  };
  const secao = titulo => criar('h4', '', titulo);

  function desenhar() {
    const f = codice.ficha(trilha.at(-1));
    ficha.replaceChildren();
    const voltar = botao('voltar', icone('fa-arrow-left'),
      criar('span', '', trilha.length > 1 ? codice.ficha(trilha.at(-2)).nome : 'Todas as fichas'));
    voltar.onclick = () => { trilha.pop(); trilha.length ? desenhar() : fecharFicha(); };
    ficha.append(voltar);
    const topo = criar('div', 'topo');
    const nomes = criar('div', '');
    nomes.append(criar('h3', '', f.nome), criar('p', 'subtitulo cor-'+f.tipo.cor, f.tipo.um + (f.situacao ? ' · ' + f.situacao.replace(/\.$/, '') : '')));
    topo.append(selo(f, true), nomes);
    ficha.append(topo);
    const ator = docDe(f);
    if (ator) {
      const abrirAtor = botao('ver-mapa', icone('fa-id-card'), criar('span', '', 'Abrir ficha'));
      abrirAtor.onclick = () => ator.sheet?.render(true);
      ficha.append(abrirAtor);
    }
    if (f.resumo) ficha.append(criar('p', 'resumo', f.resumo));
    else if (f.objetivo) ficha.append(criar('p', 'resumo', f.objetivo));
    const fatos = criar('dl', 'fatos');
    const fato = (rotulo, valor) => { if (valor) fatos.append(criar('dt', '', rotulo), criar('dd', '', valor)); };
    fato(f.categoria === 'local' ? 'Primeira visita' : f.categoria === 'missao' ? 'Aceita em' : 'Primeiro encontro', f.primeira);
    fato('Paradeiro', f.localizacao);
    if (['item','documento'].includes(f.categoria)) {
      const achado = f.historico.find(h => h.local);
      if (achado) fato('Encontrado em', achado.local.split(',')[0] + ' · ' + achado.quando);
      if (naBolsa(f)) fato('Está', 'Na bolsa de ' + visao.nome.split(' ')[0]);
    }
    if (f.categoria === 'criatura') {
      const lugaresVistos = new Set(f.historico.map(h => h.lugar ?? h.local).filter(Boolean));
      fato('Encontros', String(f.historico.length));
      if (lugaresVistos.size) fato('Avistada em', lugaresVistos.size + (lugaresVistos.size === 1 ? ' lugar' : ' lugares'));
      const lutas = f.batalhas.length || f.ligacoes.filter(id => codice.ficha(id).categoria === 'combate').length;
      if (lutas) fato('Batalhas', String(lutas));
    }
    if (f.conhecido_como) fato('O grupo conhece como', f.conhecido_como);
    if (f.revelado) fato('Revelado', 'Capítulo ' + romano(f.revelado.capitulo) + ' · antes, ' + f.revelado.antes);
    if (f.perfil) { fato('Espécie', f.perfil.especie); fato('Natureza', f.perfil.natureza); fato('Capacidades', f.perfil.capacidades); fato('Fraquezas', f.perfil.fraquezas); }
    fato('Pedida por', f.pedido_por);
    fato('Assumida por', f.assumida_por.join(', '));
    if (fatos.children.length) ficha.append(fatos);
    const mostrar = compartilhar(() => ({icone:f.tipo.icone, rotulo:f.tipo.um + (f.situacao ? ' · ' + f.situacao.replace(/\.$/, '') : ''), titulo:f.nome,
      linhas:[f.resumo || f.objetivo || f.historico.at(-1)?.descricao], rodape:visao.tipo === 'mestre' ? '' : 'Do diário de ' + visao.nome}));
    if (mostrar) ficha.append(mostrar);
    if (f.categoria === 'local' && pontos.has(f.id)) {
      const ver = botao('ver-mapa', icone('fa-map-location-dot'), criar('span', '', 'Ver no mapa'));
      ver.onclick = () => painel.dispatchEvent(new CustomEvent('atlas:focar', {bubbles:true, detail:{registro_id:f.id, nome:f.nome}}));
      ficha.append(ver);
    }
    const cena = f.categoria === 'local' ? extras.cena?.(f.nome) : null;
    if (cena) {
      const ir = botao('ver-mapa', icone('fa-door-open'), criar('span', '', 'Ir para a cena'));
      ir.onclick = cena;
      ficha.append(ir);
    }
    if (f.combate.length) {
      ficha.append(secao('A batalha'));
      for (const c of f.combate) {
        const linha = criar('div', 'evento batalha');
        linha.append(criar('b', '', 'Capítulo ' + romano(c.capitulo) + ' · ' + c.quando + (c.local ? ' · ' + c.local : '')));
        if (c.desfecho) linha.append(criar('p', '', c.desfecho));
        const lado = criar('div', 'grupo-ligacoes');
        lado.append(...(c.ligados ?? []).map(chip));
        // Quem lutou sem ficha no diário (os heróis, um grupo anônimo) aparece só pelo nome.
        const comFicha = (c.ligados ?? []).map(id => normal(codice.ficha(id).nome));
        for (const nome of c.envolvidos ?? []) if (!comFicha.some(n => normal(nome).includes(n))) lado.append(criar('span', 'ligacao muda', nome));
        linha.append(lado);
        ficha.append(linha);
      }
    }
    if (f.batalhas.length) {
      ficha.append(secao('Batalhas'));
      const grupo = criar('div', 'grupo-ligacoes');
      grupo.append(...f.batalhas.map(b => chip(b.ficha)));
      ficha.append(grupo);
    }
    if (f.passagens.length) {
      ficha.append(secao('O que se passou aqui'));
      for (const p of f.passagens) {
        const linha = criar('div', 'evento');
        linha.append(criar('b', '', p.quando), criar('p', '', p.descricao), chip(p.registro));
        ficha.append(linha);
      }
    }
    if (f.ligacoes.length > 1) ficha.append(secao('Teia'), teia(f, codice, id => abrir(id)));
    if (f.ligacoes.length) {
      ficha.append(secao('Ligações'));
      for (const c of ordemDosTipos) {
        const ids = f.ligacoes.filter(id => codice.ficha(id).categoria === c);
        if (!ids.length) continue;
        const grupo = criar('div', 'grupo-ligacoes');
        grupo.append(criar('small', '', tipos[c].rotulo), ...ids.map(chip));
        ficha.append(grupo);
      }
    }
    if (f.historico.length) {
      ficha.append(secao(f.categoria === 'local' ? 'Visitas' : 'O que se viu'));
      for (const h of f.historico) {
        const linha = criar('div', 'evento');
        const cab = criar('b', '', h.quando);
        const marcas = [h.momento, h.certeza !== 'Visto' ? h.certeza : ''].filter(Boolean).join(' · ');
        if (marcas) cab.append(criar('small', '', ' · ' + marcas));
        linha.append(cab, criar('p', '', h.descricao));
        if (h.quem?.length) linha.append(criar('small', 'quem', 'Visto por ' + h.quem.join(' e ')));
        if (h.lugar && h.lugar !== f.id) linha.append(chip(h.lugar));
        else if (h.local && !h.lugar) linha.append(criar('small', 'onde', h.local));
        ficha.append(linha);
      }
    }
    if (f.ecos.length) {
      ficha.append(secao('Ecos do passado'));
      for (const e of f.ecos) {
        const linha = criar('div', 'evento eco');
        const cab = criar('b', '', e.titulo);
        if (e.quando) cab.append(criar('small', '', ' · ' + e.quando));
        linha.append(cab, criar('p', '', e.texto));
        const quem = e.contado_por && (/^lembran/i.test(e.contado_por) ? e.contado_por[0].toUpperCase() + e.contado_por.slice(1) : 'Contado por ' + e.contado_por);
        const origem = [quem, e.contado_em].filter(Boolean).join(' · ');
        if (origem) linha.append(criar('small', 'origem-pista', origem));
        ficha.append(linha);
      }
    }
    if (f.pistas.length) {
      ficha.append(secao('Pistas e mistérios'));
      for (const p of f.pistas) {
        const linha = criar('p', 'pista');
        linha.append(criar('span', 'marca '+(p.tipo === 'Sussurro' ? 'sussurro' : p.tipo === 'Mistério' ? 'misterio' : 'visto'), p.tipo), document.createTextNode(' ' + p.texto));
        ficha.append(linha);
        const origem = [p.de ? (p.tipo === 'Visto' ? 'Notado por ' : 'Dito por ') + p.de : '', p.local, p.quando].filter(Boolean).join(' · ');
        if (origem) ficha.append(criar('small', 'origem-pista', origem));
        if (p.ouvido_por.length > 1) ficha.append(criar('small', 'quem', 'Ouvido por ' + p.ouvido_por.join(', ')));
        const acoes = criar('div', 'acoes-pista');
        const contar = compartilhar(() => ({icone:'fa-ear-listen', rotulo:p.tipo, titulo:f.nome, linhas:[p.texto, [p.de && 'Dito por ' + p.de, p.local, p.quando].filter(Boolean).join(' · ')],
          rodape:visao.tipo === 'mestre' ? '' : 'Do diário de ' + visao.nome}), 'Contar ao grupo');
        if (contar) acoes.append(contar);
        if (quadro) {
          const pino = botao('ver-mapa', icone('fa-thumbtack'), criar('span', '', fixada(f.id, p.texto) ? 'No quadro' : 'Fixar no quadro'));
          pino.disabled = fixada(f.id, p.texto);
          pino.onclick = () => { quadro.pinos.push({id:crypto.randomUUID?.() ?? String(Date.now()), ficha:f.id, texto:p.texto, tipo:p.tipo, nota:'', ligada:null}); salvarQuadro(); desenhar(); };
          acoes.append(pino);
        }
        if (acoes.children.length) ficha.append(acoes);
      }
    }
    ficha.scrollTop = 0;
  }
  function desenharQuadro() {
    const blocos = [];
    const meu = criar('div', 'quadro-investigacao');
    if (!quadro.pinos.length) meu.append(criar('p', 'vazio', 'Fixe pistas aqui pelo botão "Fixar no quadro" de cada pista.'));
    for (const pino of quadro.pinos) {
      const f = codice.ficha(pino.ficha);
      const cartao = criar('div', 'pino');
      cartao.append(criar('small', 'cabeca', pino.tipo + ' · ' + (f?.nome ?? '')), criar('p', '', pino.texto));
      const nota = criar('textarea'); nota.placeholder = 'Sua anotação…'; nota.value = pino.nota ?? ''; nota.rows = 2;
      nota.onchange = () => { pino.nota = nota.value; salvarQuadro(); };
      const ligar = criar('select', 'ligar');
      ligar.append(new Option('Liga-se a…', ''), ...quadro.pinos.filter(x => x !== pino).map(x => new Option(x.texto.slice(0, 60), x.id)));
      ligar.value = pino.ligada ?? '';
      ligar.onchange = () => { pino.ligada = ligar.value || null; salvarQuadro(); desenharQuadro(); };
      const ligada = quadro.pinos.find(x => x.id === pino.ligada);
      const tirar = botao('voltar', icone('fa-xmark'), criar('span', '', 'Tirar'));
      tirar.onclick = () => { quadro.pinos = quadro.pinos.filter(x => x !== pino); for (const x of quadro.pinos) if (x.ligada === pino.id) x.ligada = null; salvarQuadro(); desenharQuadro(); };
      const abrirFicha = botao('voltar', icone('fa-book-open'), criar('span', '', 'Ficha'));
      abrirFicha.onclick = () => abrir(pino.ficha, true);
      cartao.append(nota, ligar);
      if (ligada) cartao.append(criar('small', 'fio-pino', '↔ ' + ligada.texto.slice(0, 80)));
      const rodape = criar('div', 'acoes-pista'); rodape.append(abrirFicha, tirar); cartao.append(rodape);
      meu.append(cartao);
    }
    blocos.push(meu);
    // O mestre vê também os quadros dos jogadores, só para leitura.
    for (const outro of extras.quadro.outros?.() ?? []) {
      if (!outro.pinos?.length) continue;
      const bloco = criar('div', 'quadro-investigacao alheio');
      bloco.append(criar('h5', 'grupo-cartas', 'Quadro de ' + outro.usuario));
      for (const pino of outro.pinos) {
        const c = criar('div', 'pino'); c.append(criar('small', 'cabeca', pino.tipo ?? ''), criar('p', '', pino.texto));
        if (pino.nota) c.append(criar('small', 'nota', '“' + pino.nota + '”'));
        bloco.append(c);
      }
      blocos.push(bloco);
    }
    grade.replaceChildren(...blocos);
  }
  function abrir(id, recomecar) {
    if (!codice.ficha(id)) return;
    trilha = recomecar ? [id] : [...trilha, id];
    grade.hidden = filtros.hidden = busca.hidden = true;
    ficha.hidden = false;
    desenhar();
  }
  function fecharFicha() {
    trilha = [];
    ficha.hidden = true;
    grade.hidden = filtros.hidden = busca.hidden = false;
  }
  entregar.abrir = (id, nome) => {
    if (codice.ficha(id)) return abrir(id, true);
    grade.hidden = filtros.hidden = busca.hidden = true;
    ficha.hidden = false;
    const voltar = botao('voltar', icone('fa-arrow-left'), criar('span', '', 'Todas as fichas'));
    voltar.onclick = fecharFicha;
    ficha.replaceChildren(voltar, criar('h3', '', nome ?? 'Lugar'),
      criar('p', 'vazio', visao.tipo === 'mestre' ? 'Ainda não há nada anotado sobre este lugar.' : 'Seu personagem ainda não sabe nada sobre este lugar.'));
  };
  busca.oninput = () => { if (['heroi','sessao','feitos','quadro'].includes(categoria)) categoria = null; pintar(); };
  if (herois.length && visao.tipo !== 'mestre') categoria = 'heroi';
  pintar();
  return entregar;
}
