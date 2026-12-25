// Diário consultável: rostos, lugares, achados, escritos e demais fichas, por personagem.
// O mestre vê tudo; cada jogador só vê o diário do seu personagem (observador, sem editar).
import { tipos, ordemDosTipos, montarCodice, procurar, ondeAparece, normalizar as normal } from './codice.js';
import { feitos, cartaoDoChat } from './jogo.js';
import { criar, icone, botao, romano, origemDaPista } from './dom.js';
import { quadroDe } from './investigacao.js';
import { montarHeroi, montarSessao, desenharHeroi, desenharSessao, ultimaSessao, desenharUltimaSessao } from './heroi.js';
import { paginar, juntar, resumo } from './paginas.js';
import { fiosEmAberto, quemSabe, holofote, montarAlbum, ultimaVez } from './mesa.js';
export { romano };
const chave = 'diario';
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
  if (dados?.versao !== 2 || !heroisOk(dados.herois) || !Number.isSafeInteger(dados.ate_episodio) || !lista(dados.mestre) || !mapaOk(dados.mapa) || !jornadaOk(dados.jornada) || !cenasOk(dados.cenas)
    || !Array.isArray(dados.personagens) || !dados.personagens.every(p => texto(p.id) && texto(p.nome) && lista(p.registros) && mapaOk(p.mapa) && jornadaOk(p.jornada) && heroiOk(p.heroi) && cenasOk(p.cenas)
      && (p.observadores===undefined || Array.isArray(p.observadores) && p.observadores.every(texto)))) {
    throw Error('Contrato de registros inválido.');
  }
  return dados;
}

// Cada visão é um diário do mundo: a cabeça fica no próprio diário e o conteúdo em páginas, uma por capítulo
// (paginas.js). A leitura só usa uma visão com todas as páginas da cabeça; no meio de uma gravação, fica a última
// versão inteira que este cliente montou.
const montadas = new Map();
const flagDe = d => d.getFlag('atlas', chave);
const paginasDe = d => d.pages?.contents ?? [...(d.pages ?? [])];
function visaoDoDiario(d) {
  const f = flagDe(d), cabeca = JSON.parse(f.dados);
  const daPagina = new Map(paginasDe(d).map(p => [p.getFlag('atlas', 'pagina')?.chave, p.getFlag('atlas', 'pagina')]));
  const assinatura = f.hash + Object.values(cabeca.paginas).join('');
  const guardada = montadas.get(d.id);
  if (guardada?.assinatura === assinatura) return structuredClone(guardada.visao);
  const listas = [];
  for (const [nome, hash] of Object.entries(cabeca.paginas)) {
    const pagina = daPagina.get(nome);
    if (pagina?.hash !== hash) return guardada ? structuredClone(guardada.visao) : null;
    listas.push(JSON.parse(pagina.dados));
  }
  const visao = {diario:d.id, ...juntar(cabeca, listas)};
  montadas.set(d.id, {assinatura, visao});
  return structuredClone(visao);
}

export function consultarRegistros() {
  return game.journal.contents
    .filter(d => flagDe(d)?.dados && d.testUserPermission(game.user, 'OBSERVER'))
    .filter(d => game.user.isGM || flagDe(d).tipo === 'personagem')
    .map(visaoDoDiario).filter(Boolean);
}
// Um diário ou uma página de diário do Atlas: serve para os ganchos saberem quando montar de novo.
export const ehDoAtlas = doc => Boolean(doc?.getFlag?.('atlas', chave) || doc?.parent?.getFlag?.('atlas', chave));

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
  // Diários gravados pelo Atlas até a 0.16 guardavam tudo numa marca só ("registros"); são convertidos aqui.
  const idDe = d => flagDe(d)?.id ?? d.getFlag('atlas', 'registros')?.id;
  const atuais = game.journal.contents.filter(idDe);
  if (new Set(alvos.map(a=>a.id)).size!==alvos.length || new Set(atuais.map(idDe)).size!==atuais.length)
    throw Error('Registro de perspectiva duplicado.');
  const resumoGeral = {criados:0, atualizados:0, removidos:0, paginas:{enviadas:0, mantidas:0}, personagens:[]};
  for (const alvo of alvos) {
    const {ownership, donos, nome, ...visao} = alvo;
    const {cabeca, paginas} = paginar({...visao, nome:alvo.personagem ?? 'Mestre'});
    let doc = atuais.find(d => idDe(d) === alvo.id);
    if (doc) resumoGeral.atualizados++;
    else {
      doc = await foundry.documents.JournalEntry.create({name:nome, ownership, flags:{atlas:{[chave]:{id:alvo.id, tipo:alvo.tipo}}}});
      resumoGeral.criados++;
    }
    // Páginas primeiro, uma por mensagem, e só as que mudaram; a cabeça por último, para quem lê nunca juntar versões.
    const existentes = new Map(paginasDe(doc).map(p => [p.getFlag('atlas', 'pagina')?.chave, p]));
    for (const p of paginas) {
      const atual = existentes.get(p.chave);
      if (atual?.getFlag('atlas', 'pagina')?.hash === p.hash) { resumoGeral.paginas.mantidas++; continue; }
      const valor = {name:p.nome, flags:{atlas:{pagina:{chave:p.chave, hash:p.hash, dados:p.dados}}}};
      if (atual) await atual.update(valor);
      else await doc.createEmbeddedDocuments('JournalEntryPage', [{...valor, type:'text', title:{show:false}, text:{content:''}}]);
      resumoGeral.paginas.enviadas++;
    }
    const texto = JSON.stringify(cabeca);
    const antigos = Object.keys(doc.ownership).filter(id => id !== 'default' && !(id in ownership));
    await doc.update({name:nome, ownership:{...ownership, ...Object.fromEntries(antigos.map(id => ['-='+id, null]))},
      flags:{atlas:{[chave]:{id:alvo.id, tipo:alvo.tipo, hash:resumo(texto), dados:texto}, '-=registros':null}}});
    const chaves = new Set(paginas.map(p => p.chave));
    const sobras = paginasDe(doc).filter(p => !chaves.has(p.getFlag('atlas', 'pagina')?.chave)).map(p => p.id);
    if (sobras.length) await doc.deleteEmbeddedDocuments('JournalEntryPage', sobras);
    resumoGeral.personagens.push({nome:alvo.personagem ?? 'Mestre', donos, registros:alvo.registros.length});
  }
  for (const diario of atuais) {
    if (!alvos.some(a => a.id === idDe(diario))) { await diario.delete(); resumoGeral.removidos++; }
  }
  return resumoGeral;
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
// As missões, as pistas soltas e o quadro de investigação têm painel próprio (missoes.js).
const ordemCodice = ordemDosTipos.filter(c => c !== 'missao');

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

// Cartão "Na última jornada": onde o grupo parou, o que falta resolver, os mistérios e os prazos, em peças curtas.
// Passar o mouse (ou o foco) numa peça abre a explicação inteira. Sem painel, mostra o fim do capítulo em texto corrido.
// acoes: {abrirDiario?, fechar, pergunta?} — o cartão se remove sozinho ao fechar. visao: a do diário.
const diasAte = (painel, prazo) => painel.dia && prazo.mes === painel.mes ? prazo.dia - painel.dia : null;
const quandoFalta = n => n === null ? '' : n < 0 ? 'já passou' : n === 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias';

function dicaDaJornada(cartao, codice) {
  const dica = criar('div', 'jornada-dica'); dica.hidden = true; dica.setAttribute('role', 'tooltip');
  dica.id = 'jornada-dica'; cartao.append(dica);
  let fixa = null;
  const mostrar = (alvo, peca) => {
    const ficha = peca.ficha ? codice?.fichas.find(f => f.id === peca.ficha) : null;
    const cab = criar('div', 'dica-cabeca'); cab.append(criar('b', '', peca.titulo));
    if (peca.rotulo) cab.append(criar('small', '', peca.rotulo));
    dica.replaceChildren(cab);
    if (peca.texto) dica.append(criar('p', '', peca.texto));
    if (ficha) {
      const m = criar('p', 'dica-missao'); m.append(icone('fa-scroll'), criar('span', '', ficha.nome + (ficha.situacao ? ' · ' + ficha.situacao : '')));
      dica.append(m);
    }
    dica.hidden = false;
    const c = cartao.getBoundingClientRect(), a = alvo.getBoundingClientRect();
    const largura = Math.min(320, c.width - 24);
    dica.style.width = largura + 'px';
    dica.style.left = Math.max(12, Math.min(a.left - c.left, c.width - largura - 12)) + 'px';
    const abaixo = a.bottom - c.top + cartao.scrollTop + 6;
    dica.style.top = abaixo + 'px';
    if (abaixo + dica.offsetHeight > cartao.scrollTop + cartao.clientHeight)
      dica.style.top = Math.max(cartao.scrollTop + 8, a.top - c.top + cartao.scrollTop - dica.offsetHeight - 6) + 'px';
    alvo.setAttribute('aria-describedby', dica.id);
  };
  const esconder = alvo => { if (fixa) return; dica.hidden = true; alvo?.removeAttribute('aria-describedby'); };
  const ligar = (alvo, peca) => {
    alvo.onpointerenter = () => { if (!fixa) mostrar(alvo, peca); };
    alvo.onpointerleave = () => esconder(alvo);
    alvo.onfocus = () => { if (!fixa) mostrar(alvo, peca); };
    alvo.onblur = () => esconder(alvo);
    alvo.onclick = () => { if (fixa === alvo) { fixa = null; esconder(alvo); } else { fixa = null; mostrar(alvo, peca); fixa = alvo; } };
  };
  const soltar = () => { if (!fixa) return false; const a = fixa; fixa = null; esconder(a); return true; };
  return {ligar, soltar};
}

function desenharPainel(cartao, jornada, codice, dica) {
  const p = jornada.painel;
  const onde = criar('section', 'parte-estado painel-onde');
  const h = criar('h4'); h.append(icone('fa-campground'), criar('span', '', 'Onde paramos' + (p.local ? ' · ' + p.local : '')));
  onde.append(h);
  const herois = criar('div', 'painel-herois');
  for (const x of p.herois) {
    const b = botao('painel-heroi');
    const ponto = criar('span', 'ponto'); if (x.cor) ponto.style.background = x.cor;
    b.append(ponto, criar('span', '', x.nome.split(' ')[0] + (x.estado ? ' · ' + x.estado : '')));
    dica.ligar(b, {titulo:x.nome, rotulo:x.estado, texto:x.texto});
    herois.append(b);
  }
  onde.append(herois);
  cartao.append(onde);
  const lista = (classe, ic, rotulo, pecas) => {
    const caixa = criar('section', 'painel-caixa ' + classe);
    const t = criar('h4'); t.append(icone(ic), criar('span', '', rotulo)); caixa.append(t);
    const ul = criar('ul');
    for (const x of pecas) {
      const b = botao('painel-peca', criar('span', '', x.titulo));
      dica.ligar(b, x);
      const li = criar('li'); li.append(b); ul.append(li);
    }
    caixa.append(ul);
    return caixa;
  };
  if (p.resolver.length || p.misterios.length) {
    const grade = criar('div', 'parte-pontas painel-grade');
    if (p.resolver.length) grade.append(lista('painel-resolver', 'fa-list-check', 'A resolver', p.resolver));
    if (p.misterios.length) grade.append(lista('painel-misterios', 'fa-circle-question', 'Mistérios', p.misterios));
    cartao.append(grade);
  }
  if (p.prazos.length) {
    const sec = criar('section', 'painel-prazos');
    const t = criar('h4'); t.append(icone('fa-hourglass-half'), criar('span', '', 'Prazos')); sec.append(t);
    const fila = criar('div', 'fila-prazos');
    for (const x of p.prazos) {
      const falta = quandoFalta(diasAte(p, x));
      const quando = x.dia + ' de ' + x.mes;
      const b = botao('painel-prazo', criar('small', '', [falta, quando].filter(Boolean).join(' · ')), criar('b', '', x.titulo));
      dica.ligar(b, {...x, rotulo:quando});
      fila.append(b);
    }
    sec.append(fila);
    cartao.append(sec);
  }
  if (jornada.gancho) {
    const sec = criar('section', 'parte-gancho');
    const t = criar('h4'); t.append(icone('fa-route'), criar('span', '', 'A seguir'));
    sec.append(t, criar('p', '', jornada.gancho));
    cartao.append(sec);
  }
}

export function cartaoJornada(raiz, jornada, acoes = {}, cenas = [], alheio = false, visao = null) {
  const doCapitulo = tipo => cenas.filter(c => c.capitulo === jornada.capitulo && c.tipo === tipo);
  raiz.querySelector(':scope > .jornada-cartao')?.remove();
  const fundo = criar('div', 'jornada-cartao');
  const cartao = criar('article', 'jornada');
  cartao.setAttribute('role', 'dialog');
  cartao.setAttribute('aria-label', 'Na última jornada');
  const topo = criar('div', 'jornada-topo');
  const selo = criar('span', 'selo-jornada'); selo.append(icone('fa-scroll'));
  const titulos = criar('div', 'jornada-titulos');
  titulos.append(criar('small', '', 'Na última jornada · Capítulo ' + romano(jornada.capitulo)), criar('h3', '', jornada.titulo || ''));
  if (jornada.painel?.momento) titulos.append(criar('span', 'jornada-momento', jornada.painel.momento));
  topo.append(selo, titulos);
  cartao.append(topo);
  const codice = visao ? montarCodice(visao.registros, {ateEpisodio:visao.ate_episodio}) : null;
  const dica = dicaDaJornada(cartao, codice);
  const pergunta = acoes.pergunta?.texto ? acoes.pergunta : null;
  if (pergunta) {
    const bloco = criar('section', 'pergunta-mestre');
    const h = criar('h4'); h.append(icone('fa-circle-question'), criar('span', '', 'O mestre pergunta'));
    bloco.append(h, criar('p', '', pergunta.texto));
    cartao.append(bloco);
  }
  if (jornada.painel) desenharPainel(cartao, jornada, codice, dica);
  else for (const [chave, rotulo, ic] of [['estado', 'Onde paramos', 'fa-campground'], ['pontas', 'O que segue sem resposta', 'fa-circle-question'],
    ['gancho', 'A seguir', 'fa-route']]) {
    if (!jornada[chave]) continue;
    const parte = criar('section', 'parte-' + chave);
    const h = criar('h4'); h.append(icone(ic), criar('span', '', rotulo));
    parte.append(h, criar('p', '', jornada[chave]));
    cartao.append(parte);
  }
  // O resto do capítulo fica guardado num "Rever o capítulo", fechado: a cena de abertura, a última sessão e o epílogo.
  const abertura = doCapitulo('prologo'), encerramento = doCapitulo('epilogo');
  const u = codice ? ultimaSessao(codice, visao) : null;
  if (abertura.length || u || encerramento.length) {
    const mais = criar('details', 'jornada-mais');
    const resumo = criar('summary'); resumo.append(icone('fa-book-open'), criar('span', '', 'Rever o capítulo'));
    mais.append(resumo);
    if (abertura.length) mais.append(enquantoIsso(abertura, 'Enquanto isso, longe dali…', alheio));
    if (u) desenharUltimaSessao(mais, u);
    if (encerramento.length) mais.append(enquantoIsso(encerramento, 'E, enquanto isso…', alheio));
    cartao.append(mais);
  }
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
  fundo.onkeydown = e => { if (e.key === 'Escape' && !dica.soltar()) sair(); };
  raiz.append(fundo);
  seguir.focus();
  return fundo;
}

// extras (todos opcionais, dados pelo Foundry): bolsa (nomes de itens na ficha do personagem), novas (ids com novidade),
// compartilhar(html) para o chat, quadro {ler, gravar} para fixar pistas e abrirMissao(id) para o painel de missões.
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
  const pontos = new Set((visao.mapa?.pontos ?? []).flatMap(p => [p.registro_id, p.pertence_a]).filter(Boolean));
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
  const quadro = quadroDe(extras.quadro);

  painel.append(criar('h2', '', visao.tipo === 'mestre' ? 'Diário do Mestre' : 'Diário de ' + visao.nome));
  if (visao.jornada) {
    const faixa = botao('jornada-faixa', icone('fa-scroll'), criar('span', '', 'Na última jornada'),
      criar('small', '', 'Capítulo ' + romano(visao.jornada.capitulo)));
    faixa.title = 'Onde o grupo ficou e o que vem a seguir';
    faixa.onclick = () => cartaoJornada(raiz, visao.jornada, {}, visao.cenas ?? [], visao.tipo !== 'mestre', visao);
    painel.append(faixa);
  }
  const caido = visao.tipo !== 'mestre' && visao.herois?.length === 1 ? visao.herois[0].morte : null;
  if (caido) {
    const faixa = criar('p', 'diario-encerrado');
    faixa.append(icone('fa-cross'), criar('span', '', 'Diário encerrado · caiu em ' + caido.local + ', ' + caido.quando));
    painel.append(faixa);
  }
  const paralelas = visao.cenas ?? [];
  const busca = criar('input'); busca.type = 'search'; busca.placeholder = 'Procurar no diário';
  const filtros = criar('div', 'registros-filtros');
  const grade = criar('div', 'cartas');
  const ficha = criar('article', 'registros-detalhe'); ficha.hidden = true;
  painel.append(busca, filtros, grade, ficha);

  // Heróis da visão: o próprio (jogador), os dois do diário conjunto ou todos (mestre).
  const herois = visao.herois ?? (visao.heroi ? [visao.heroi] : []);
  const sessao = visao.tipo === 'mestre' ? montarSessao(codice, visao) : null;
  const album = montarAlbum(codice, visao);
  const quadroPessoal = quadroDe(extras.quadro);
  let categoria = null, trilha = [], heroiAberto = null, abaMesa = 'proxima', mesaSoNinguem = false, mesaCapitulo = null;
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
      if (proprio && herois.length === 1) {
        const pergunta = perguntaDoMestre();
        if (pergunta) corpo.prepend(pergunta);
        desenharUltimaSessao(corpo, ultimaSessao(codice, visao), {abrir:id => abrir(id, true)});
      }
      pagina.append(corpo);
    }
    grade.replaceChildren(pagina);
  }
  const pintar = () => {
    const presentes = ordemCodice.filter(c => codice.fichas.some(f => f.categoria === c));
    const especiais = {heroi:{rotulo:visao.tipo === 'mestre' ? 'Heróis' : 'Herói', icone:'fa-user-shield', qtd:herois.length},
      sessao:{rotulo:'Mesa', icone:'fa-dice-d20', qtd:sessao?.missoes.length ?? 0},
      album:{rotulo:'Álbum', icone:'fa-images', qtd:album.length},
      paralelas:{rotulo:'Enquanto isso', icone:'fa-eye', qtd:paralelas.length},
      feitos:{rotulo:'Feitos', icone:'fa-medal', qtd:conquistas.length}};
    const opcoes = [...(herois.length ? ['heroi'] : []), ...(sessao ? ['sessao'] : []), null, ...presentes, ...(paralelas.length ? ['paralelas'] : []), ...(album.length ? ['album'] : []), ...(conquistas.length ? ['feitos'] : [])];
    filtros.replaceChildren(...opcoes.map(c => {
      const e = especiais[c];
      const qtd = e ? e.qtd : codice.fichas.filter(f => !f.pertence_a && (c ? f.categoria === c : f.categoria !== 'missao')).length;
      const rotulo = e ? e.rotulo : c ? tipos[c].rotulo : 'Tudo';
      // Filtros compactos: ícone e contagem; o selecionado mostra também o nome.
      const b = botao('filtro', icone(e ? e.icone : c ? tipos[c].icone : 'fa-book-open'),
        criar('span', 'nome', rotulo), criar('b', '', String(qtd)));
      b.title = rotulo;
      b.setAttribute('aria-pressed', String(categoria === c));
      b.onclick = () => { categoria = c; pintar(); };
      return b;
    }));
    if (categoria === 'album') { desenharAlbum(); return; }
    if (categoria === 'feitos') {
      let grupoFeito = null;
      grade.replaceChildren(...conquistas.flatMap(x => {
        const cabeca = x.grupo === 'narrativo' && grupoFeito !== 'narrativo' ? [criar('h5', 'grupo-cartas', 'Marcos da história')] : [];
        grupoFeito = x.grupo;
        const carta = criar('div', 'carta feito');
        const s = criar('span', 'selo medalha'); s.append(icone(x.icone));
        const texto = criar('span', 'texto'); texto.append(criar('b', '', x.titulo), criar('small', '', [x.texto, x.quando].filter(Boolean).join(' · ')));
        carta.append(s, texto);
        return [...cabeca, carta];
      }));
      return;
    }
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
    if (categoria === 'sessao') { desenharMesa(); return; }
    const vistas = procurar(codice, busca.value, categoria).filter(f => f.categoria !== 'missao' && (!f.pertence_a || busca.value.trim()))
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
    // Onde o termo aparece, capítulo a capítulo, dentro do que este diário tem.
    const capitulos = ondeAparece(codice, busca.value);
    if (capitulos.length) {
      const bloco = criar('section', 'onde-aparece');
      const cab = criar('h5', 'grupo-cartas'); cab.append(icone('fa-magnifying-glass'), criar('span', '', 'Onde aparece'));
      bloco.append(cab);
      for (const c of capitulos) {
        bloco.append(criar('h6', '', c.capitulo ? 'Capítulo ' + romano(c.capitulo) : 'Sem capítulo'));
        for (const a of c.achados) {
          const linha = botao('achado-busca', criar('small', '', a.onde + (a.quando ? ' · ' + a.quando : '')), criar('b', '', a.nome), criar('span', '', a.trecho));
          linha.onclick = () => abrir(a.ficha, true);
          bloco.append(linha);
        }
      }
      grade.append(bloco);
    }
  };

  // Pergunta que o mestre deixou para a próxima sessão: o jogador a lê; o mestre a escreve na Mesa.
  function perguntaDoMestre() {
    const p = extras.pergunta?.ler?.();
    if (!p?.texto) return null;
    const bloco = criar('section', 'pergunta-mestre');
    const h = criar('h4'); h.append(icone('fa-circle-question'), criar('span', '', 'O mestre pergunta' + (p.capitulo ? ' · Capítulo ' + romano(p.capitulo) : '')));
    bloco.append(h, criar('p', '', p.texto));
    return bloco;
  }
  // Mesa do mestre, em abas para não jogar tudo de uma vez: a próxima sessão, os fios em aberto, quem sabe o quê e o holofote.
  function desenharMesa() {
    const pagina = criar('div', 'pagina mesa');
    const abas = criar('div', 'abas-mesa');
    for (const [id, nome, ic] of [['proxima', 'Próxima sessão', 'fa-dice-d20'], ['fios', 'Fios em aberto', 'fa-circle-question'],
      ['saber', 'Quem sabe o quê', 'fa-user-secret'], ['holofote', 'Holofote', 'fa-lightbulb']]) {
      const b = botao('aba-mesa', icone(ic), criar('span', '', nome));
      b.setAttribute('aria-pressed', String(abaMesa === id));
      b.onclick = () => { abaMesa = id; desenharMesa(); };
      abas.append(b);
    }
    const corpo = criar('div', 'corpo-mesa');
    pagina.append(abas, corpo);
    grade.replaceChildren(pagina);
    const ir = id => abrir(id, true);
    if (abaMesa === 'proxima') {
      desenharSessao(corpo, sessao, {abrir:ir});
      if (extras.pergunta?.gravar) {
        const atual = extras.pergunta.ler() ?? {};
        const editor = criar('section', 'pergunta-mestre editor');
        const h = criar('h4'); h.append(icone('fa-circle-question'), criar('span', '', 'Pergunta para a próxima sessão'));
        const campo = criar('textarea'); campo.rows = 2; campo.value = atual.texto ?? '';
        campo.placeholder = 'Por exemplo: o que Tyrel faz com a carta?';
        const gravar = botao('ver-mapa', icone('fa-feather'), criar('span', '', 'Deixar para os jogadores'));
        const aviso = criar('small', 'quem', atual.texto ? 'Os jogadores veem esta pergunta ao abrir o capítulo e na página do herói.' : '');
        gravar.onclick = async () => {
          gravar.disabled = true;
          try { await extras.pergunta.gravar(campo.value.trim() ? {capitulo:visao.ate_episodio, texto:campo.value.trim()} : {}); aviso.textContent = campo.value.trim() ? 'Pergunta deixada para os jogadores.' : 'Pergunta retirada.'; }
          finally { gravar.disabled = false; }
        };
        editor.append(h, campo, gravar, aviso);
        corpo.append(editor);
      }
      desenharUltimaSessao(corpo, ultimaSessao(codice, visao), {abrir:ir});
      return;
    }
    if (abaMesa === 'fios') {
      const fios = fiosEmAberto(codice);
      corpo.append(secao('Missões em aberto · ' + fios.missoes.length));
      for (const m of fios.missoes) {
        const linha = criar('div', 'evento');
        linha.append(criar('b', '', m.situacao), chip(m.ficha));
        if (m.assumida_por.length) linha.append(criar('small', 'quem', 'Assumida por ' + m.assumida_por.join(', ')));
        corpo.append(linha);
      }
      const total = fios.misterios.reduce((n, g) => n + g.itens.length, 0);
      corpo.append(secao('Mistérios · ' + total));
      fios.misterios.forEach((g, i) => {
        const grupo = criar('details', 'grupo-mesa'); grupo.open = i === 0;
        grupo.append(criar('summary', '', 'Capítulo ' + romano(g.capitulo) + ' · ' + g.itens.length));
        for (const m of g.itens) {
          const linha = criar('div', 'evento');
          linha.append(criar('p', '', m.texto), chip(m.ficha));
          if (m.ouvido_por.length) linha.append(criar('small', 'quem', 'Ouviram: ' + m.ouvido_por.join(', ')));
          grupo.append(linha);
        }
        corpo.append(grupo);
      });
      if (fios.ilegiveis.length) {
        corpo.append(secao('Escritos que ninguém leu · ' + fios.ilegiveis.length));
        for (const e of fios.ilegiveis) { const linha = criar('div', 'evento'); linha.append(criar('p', '', e.aparencia || 'Ainda sem leitura.'), chip(e.ficha)); corpo.append(linha); }
      }
      return;
    }
    const personagens = Object.entries(visao.mapa?.personagens ?? {}).map(([id, p]) => ({id, nome:p.nome, cor:p.cor,
      diario:(extras.outras ?? []).find(v => normal(v.nome.split(' ')[0]) === normal(p.nome.split(' ')[0]))?.diario ?? null}));
    const rosto = p => { const b = criar('span', 'inicial-mesa', p.nome.trim().slice(0, 2)); b.style.setProperty('--cor', p.cor); b.title = p.nome; return b; };
    if (abaMesa === 'saber') {
      const soNinguem = criar('label', 'so-abertas'), caixa = criar('input'); caixa.type = 'checkbox';
      caixa.checked = mesaSoNinguem;
      caixa.onchange = () => { mesaSoNinguem = caixa.checked; desenharMesa(); };
      soNinguem.append(caixa, criar('span', '', 'Só o que nenhum personagem sabe'));
      corpo.append(soNinguem);
      quemSabe(codice, personagens, extras.outras ?? []).forEach((g, i) => {
        const itens = g.itens.filter(x => !caixa.checked || x.ninguem);
        if (!itens.length) return;
        const grupo = criar('details', 'grupo-mesa'); grupo.open = i === 0;
        grupo.append(criar('summary', '', 'Capítulo ' + romano(g.capitulo) + ' · ' + itens.length));
        const tabela = criar('table', 'quem-sabe');
        const cab = criar('tr'); cab.append(criar('th', '', 'O que'), ...personagens.map(p => { const th = criar('th'); th.append(rosto(p)); return th; }));
        tabela.append(cab);
        for (const x of itens) {
          const tr = criar('tr', x.ninguem ? 'ninguem' : '');
          const td = criar('td', 'o-que');
          td.append(criar('span', 'marca ' + (x.tipo === 'Sussurro' ? 'sussurro' : x.tipo === 'Mistério' ? 'misterio' : 'visto'), x.tipo), criar('span', 'texto-sabe', ' ' + x.texto + ' '), chip(x.ficha));
          tr.append(td, ...personagens.map(p => { const c = criar('td', 'marca-sabe', x.sabem.includes(p.id) ? '●' : '·'); c.title = p.nome + (x.sabem.includes(p.id) ? ' sabe' : ' não sabe'); return c; }));
          tabela.append(tr);
        }
        grupo.append(tabela);
        corpo.append(grupo);
      });
      return;
    }
    const luz = holofote(visao.mapa);
    if (!luz.capitulos.length) { corpo.append(criar('p', 'vazio', 'Ainda não há cenas no mapa.')); return; }
    const escolha = criar('select', 'capitulo-holofote');
    escolha.append(new Option('A campanha toda', ''), ...luz.capitulos.map(c => new Option('Capítulo ' + romano(c.capitulo), String(c.capitulo))));
    escolha.value = mesaCapitulo ?? String(luz.capitulos[0].capitulo);
    escolha.onchange = () => { mesaCapitulo = escolha.value; desenharMesa(); };
    const c = escolha.value ? luz.capitulos.find(x => String(x.capitulo) === escolha.value) : null;
    const por = c ? c.por : luz.total, cenas = c ? c.cenas : luz.capitulos.reduce((n, x) => n + x.cenas, 0);
    corpo.append(escolha, criar('small', 'quem', cenas + ' cenas no mapa'));
    const maior = Math.max(1, ...Object.values(por));
    for (const p of luz.personagens) {
      const linha = criar('div', 'holofote');
      const barra = criar('span', 'barra-holofote'), cheio = criar('i'); cheio.style.width = (por[p.id] / maior * 100) + '%'; cheio.style.background = p.cor;
      barra.append(cheio);
      linha.append(rosto(p), criar('b', '', p.nome.split(' ')[0]), barra, criar('small', '', String(por[p.id])));
      corpo.append(linha);
    }
  }
  // Álbum de momentos: uma página por capítulo, do mais recente ao primeiro.
  function desenharAlbum() {
    const pagina = criar('div', 'pagina album');
    const icones = {queda:'fa-cross', batalha:'fa-khanda', nome:'fa-signature', escrito:'fa-feather', lugar:'fa-location-dot'};
    const nomes = {queda:'Queda', batalha:'Batalha', nome:'Nome revelado', escrito:'Escrito lido', lugar:'Primeira vez'};
    album.forEach((p, i) => {
      const grupo = criar('details', 'grupo-mesa'); grupo.open = i === 0;
      grupo.append(criar('summary', '', 'Capítulo ' + romano(p.capitulo) + ' · ' + p.momentos.length + (p.momentos.length === 1 ? ' momento' : ' momentos')));
      const cartas = criar('div', 'cartas-album');
      for (const m of p.momentos) {
        const carta = botao('carta-album tipo-' + m.tipo, icone(icones[m.tipo]));
        const texto = criar('span', 'texto');
        texto.append(criar('small', '', nomes[m.tipo]), criar('b', '', m.titulo));
        if (m.texto) texto.append(criar('span', 'linha-album', m.texto));
        if (m.quando) texto.append(criar('small', 'quando', m.quando));
        carta.append(texto);
        if (m.ficha) carta.onclick = () => abrir(m.ficha, true);
        else if (m.heroi) carta.onclick = () => { heroiAberto = m.heroi; categoria = 'heroi'; pintar(); };
        cartas.append(carta);
      }
      grupo.append(cartas);
      pagina.append(grupo);
    });
    grade.replaceChildren(pagina);
  }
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
    if (f.pertence_a) { const onde = criar('div', 'grupo-ligacoes'); onde.append(criar('small', '', 'Fica em'), chip(f.pertence_a)); ficha.append(onde); }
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
    const fim = ['npc', 'local', 'criatura', 'item', 'documento', 'sociedade'].includes(f.categoria) && f.historico.length > 1 ? ultimaVez(f) : null;
    if (fim) fato('Da última vez', [fim.capitulo ? 'Capítulo ' + romano(fim.capitulo) : '', fim.quando, fim.local].filter(Boolean).join(' · '));
    if (fatos.children.length) ficha.append(fatos);
    if (quadroPessoal && f.categoria !== 'missao') {
      const ja = quadroPessoal.fixada(f.id, f.nome), rotulo = criar('span', '', ja ? 'No quadro' : 'Fixar no quadro');
      const pino = botao('ver-mapa', icone('fa-thumbtack'), rotulo);
      pino.disabled = ja;
      pino.title = 'Leva esta ficha ao seu quadro de investigação, em Missões e Pistas';
      pino.onclick = () => { quadroPessoal.fixar({ficha:f.id, texto:f.nome, tipo:f.tipo.um}); pino.disabled = true; rotulo.textContent = 'No quadro'; };
      ficha.append(pino);
    }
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
    if (f.dentro.length) {
      ficha.append(secao('Lugares daqui'));
      const grupo = criar('div', 'grupo-ligacoes');
      grupo.append(...f.dentro.map(chip));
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
    if (f.tiradas.length) {
      ficha.append(secao('Pistas tiradas daqui'));
      for (const p of f.tiradas) {
        const linha = criar('div', 'evento');
        linha.append(criar('p', '', p.texto));
        if (p.trecho) linha.append(criar('blockquote', 'trecho', '“' + p.trecho + '”'));
        linha.append(...[...new Set([p.ficha, ...p.missoes])].filter(id => id !== f.id && codice.ficha(id)).map(chip));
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
        if (codice.ficha(p.item)) ficha.append(origemDaPista(p.trecho, chip(p.item)));
        if (p.ouvido_por.length > 1) ficha.append(criar('small', 'quem', 'Ouvido por ' + p.ouvido_por.join(', ')));
        const acoes = criar('div', 'acoes-pista');
        const contar = compartilhar(() => ({icone:'fa-ear-listen', rotulo:p.tipo, titulo:f.nome, linhas:[p.texto, [p.de && 'Dito por ' + p.de, p.local, p.quando].filter(Boolean).join(' · ')],
          rodape:visao.tipo === 'mestre' ? '' : 'Do diário de ' + visao.nome}), 'Contar ao grupo');
        if (contar) acoes.append(contar);
        if (quadro) {
          const pino = botao('ver-mapa', icone('fa-thumbtack'), criar('span', '', quadro.fixada(f.id, p.texto) ? 'No quadro' : 'Fixar no quadro'));
          pino.disabled = quadro.fixada(f.id, p.texto);
          pino.onclick = () => { quadro.fixar({...p, ficha:f.id}); desenhar(); };
          acoes.append(pino);
        }
        if (acoes.children.length) ficha.append(acoes);
      }
    }
    ficha.scrollTop = 0;
  }
  function abrir(id, recomecar) {
    if (!codice.ficha(id)) return;
    if (codice.ficha(id).categoria === 'missao' && extras.abrirMissao) return extras.abrirMissao(id);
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
  busca.oninput = () => { if (['heroi','sessao','feitos','album'].includes(categoria)) categoria = null; pintar(); };
  // Abrir direto numa aba (a Mesa do mestre, pelo modo da mesa).
  entregar.mostrar = qual => { if (qual === 'sessao' && !sessao) return; categoria = qual; fecharFicha(); pintar(); };
  if (herois.length && visao.tipo !== 'mestre') categoria = 'heroi';
  pintar();
  return entregar;
}
