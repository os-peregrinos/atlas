// Painel "Missões e Pistas": o que está em jogo, o que se descobriu e onde está escrito.
// Irmão do Diário: usa o mesmo códice, e cada rosto, lugar ou achado abre a ficha dele no Diário.
import { montarCodice, tipos } from './codice.js';
import { cartaoDoChat } from './jogo.js';
import { criar, icone, botao, romano, origemDaPista } from './dom.js';
import { montarInvestigacao, pistasPorMissao, contemTermo, quadroDe, teiaDasMissoes, focoDoMural, visaoGeralDoMural, MURAL } from './investigacao.js';
import { docDe } from './registros.js';

const marcas = {Sussurro:['sussurro', 'fa-ear-listen'], 'Mistério':['misterio', 'fa-circle-question'], Visto:['visto', 'fa-eye']};
const estados = {aberta:['Em aberto', 'fa-flag'], cumprida:['Cumpridas', 'fa-flag-checkered'], perdida:['Perdidas', 'fa-xmark']};
const contar = (n, um, varios) => n + ' ' + (n === 1 ? um : varios);
// Quebra um nome em linhas de até n letras, sem partir palavras.
const quebrar = (texto, n) => texto.split(' ').reduce((linhas, p) => { const ultima = linhas.at(-1); if (ultima && (ultima + ' ' + p).length <= n) linhas[linhas.length - 1] = ultima + ' ' + p; else linhas.push(p); return linhas; }, []);
const secao = (titulo, ic) => { const h = criar('h4'); if (ic) h.append(icone(ic)); h.append(criar('span', '', titulo)); return h; };

// extras: {novas, compartilhar, quadro, abrirDiario(id)}; todos opcionais.
export function montarMissoes(raiz, visao, extras = {}) {
  const painel = criar('section', 'registros codice investigacao');
  painel.setAttribute('aria-label', 'Missões e pistas');
  const entregar = {liberar:() => painel.remove(), abrir:() => {}, aoFechar:null};
  const fechar = botao('fechar', '×');
  fechar.title = 'Fechar as missões e pistas';
  fechar.onclick = () => entregar.aoFechar?.();
  painel.append(fechar, criar('h2', '', 'Missões e Pistas'));
  raiz.append(painel);
  if (!visao) { painel.append(criar('p', 'vazio', 'Ainda não há missões nem pistas anotadas.')); return entregar; }

  const codice = montarCodice(visao.registros, {ateEpisodio:visao.ate_episodio});
  const caso = montarInvestigacao(codice);
  const quadro = quadroDe(extras.quadro);
  const rodape = visao.tipo === 'mestre' ? '' : 'Do diário de ' + visao.nome;
  let aba = 'missoes', aberta = null, tipoDePista = null;
  const abertos = new Set([caso.missoes.find(m => m.pistas.length)?.id ?? '']);
  const teia = teiaDasMissoes(caso, codice);
  // Estado do mural enquanto o painel estiver aberto: modo, ficha em foco, trilha de focos e filtro.
  const mural = {modo:'foco', foco:teia.inicial(), trilha:[], soAbertas:false};

  const abas = criar('nav', 'registros-filtros abas');
  const busca = criar('input');
  busca.type = 'search';
  busca.placeholder = 'Procurar nas missões, pistas e escritos';
  busca.setAttribute('aria-label', busca.placeholder);
  const corpo = criar('div', 'investigacao-corpo');
  const lista = criar('div', 'investigacao-lista'), folha = criar('article', 'registros-detalhe investigacao-folha');
  corpo.append(lista, folha);
  painel.append(abas, busca, corpo);

  const chip = id => {
    const f = codice.ficha(id);
    const b = botao('ligacao cor-'+f.tipo.cor, icone(f.tipo.icone), criar('span', '', f.nome));
    if (caso.missao(id) || caso.escrito(id)) b.onclick = () => abrir(id);
    else if (extras.abrirDiario) { b.onclick = () => extras.abrirDiario(id); b.title = 'Abrir no diário'; }
    else b.disabled = true;
    return b;
  };
  const chips = (ids, titulo, ic) => {
    if (!ids.length) return [];
    const grupo = criar('div', 'grupo-ligacoes');
    grupo.append(...ids.map(chip));
    return [secao(titulo, ic), grupo];
  };
  const mostrar = (cartao, rotulo = 'Mostrar ao grupo') => {
    if (!extras.compartilhar) return null;
    const b = botao('ver-mapa compartilhar', icone('fa-comment-dots'), criar('span', '', rotulo));
    b.onclick = async () => { b.disabled = true; try { await extras.compartilhar(cartaoDoChat({rodape, ...cartao})); } finally { b.disabled = false; } };
    return b;
  };

  // "daqui": a ficha já aberta, que não precisa de atalho para si mesma.
  function pintarPista(p, daqui) {
    const [classe, ic] = marcas[p.tipo] ?? marcas.Visto;
    const no = criar('div', 'indicio ' + classe);
    const cab = criar('div', 'indicio-cabeca');
    cab.append(icone(ic), criar('b', '', p.tipo));
    if (p.capitulo) cab.append(criar('small', '', 'Capítulo ' + romano(p.capitulo)));
    no.append(cab, criar('p', '', p.texto));
    const origem = [p.de ? (p.tipo === 'Visto' ? 'Notado por ' : 'Dito por ') + p.de : '', p.local?.split(',')[0], p.quando].filter(Boolean).join(' · ');
    if (origem) no.append(criar('small', 'origem-pista', origem));
    if (p.item && (p.item !== daqui || p.trecho)) no.append(origemDaPista(p.trecho, chip(p.item)));
    if (p.ouvido_por.length > 1) no.append(criar('small', 'quem', 'Sabem disto: ' + p.ouvido_por.join(', ')));
    const acoes = criar('div', 'acoes-pista');
    for (const id of new Set([p.ficha, ...p.missoes])) if (id !== daqui && id !== p.item) acoes.append(chip(id));
    const contarAoGrupo = mostrar({icone:ic, rotulo:p.tipo, titulo:codice.ficha(p.ficha).nome, linhas:[p.texto, p.trecho && '“' + p.trecho + '”', p.item && 'De: ' + codice.ficha(p.item).nome, origem]}, 'Contar ao grupo');
    if (contarAoGrupo) acoes.append(contarAoGrupo);
    if (quadro) {
      const ja = quadro.fixada(p.ficha, p.texto), rotulo = criar('span', '', ja ? 'No quadro' : 'Fixar no quadro');
      const pino = botao('ver-mapa', icone('fa-thumbtack'), rotulo);
      pino.disabled = ja;
      pino.onclick = () => { quadro.fixar(p); pino.disabled = true; rotulo.textContent = 'No quadro'; pintarAbas(); };
      acoes.append(pino);
    }
    if (acoes.children.length) no.append(acoes);
    return no;
  }
  function pintarEco(e) {
    const no = criar('blockquote', 'lembranca');
    no.append(criar('b', '', e.titulo), criar('p', '', e.texto));
    const quem = e.contado_por && (/^lembran/i.test(e.contado_por) ? e.contado_por[0].toUpperCase() + e.contado_por.slice(1) : 'Contado por ' + e.contado_por);
    for (const linha of [e.quando && 'Aconteceu: ' + e.quando, [quem, e.contado_em].filter(Boolean).join(' · ')])
      if (linha) no.append(criar('small', 'origem-pista', linha));
    if (e.fichas?.length) { const g = criar('div', 'grupo-ligacoes'); g.append(...e.fichas.map(chip)); no.append(g); }
    return no;
  }
  const pintarPassos = passos => passos.map(h => {
    const no = criar('div', 'evento');
    no.append(criar('b', '', h.quando), criar('p', '', h.descricao));
    if (h.local) no.append(criar('small', 'onde', h.local.split(',')[0]));
    return no;
  });
  // As palavras do escrito, em pergaminho, com as quebras de linha do original.
  // Os trechos que viraram pista aparecem marcados.
  function comMarcas(paragrafo, trechos) {
    const no = criar('p');
    let resto = paragrafo;
    for (;;) {
      const achado = trechos.map(t => [resto.indexOf(t), t]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0] || b[1].length - a[1].length)[0];
      if (!achado) break;
      no.append(resto.slice(0, achado[0]), criar('mark', '', achado[1]));
      resto = resto.slice(achado[0] + achado[1].length);
    }
    no.append(resto);
    return no;
  }
  function pergaminho(e, trechos) {
    const no = criar('div', 'pergaminho');
    if (e.aparencia) no.append(criar('p', 'aparencia', e.aparencia));
    if (e.imagem) { const i = criar('img'); i.src = e.imagem; i.alt = ''; no.append(i); }
    for (const p of String(e.texto ?? '').split(/\n{2,}/).filter(Boolean)) no.append(comMarcas(p, trechos));
    const pe = [e.idioma && 'Escrito em ' + e.idioma, e.lido_por?.length && 'Lido por ' + e.lido_por.join(', ')].filter(Boolean).join(' · ');
    if (pe) no.append(criar('small', '', pe));
    return no;
  }
  const cabeca = (nome, subtitulo, cor, ic) => {
    const topo = criar('div', 'topo'), s = criar('span', 'selo grande cor-'+cor), nomes = criar('div');
    s.append(icone(ic));
    nomes.append(criar('h3', '', nome), criar('p', 'subtitulo cor-'+cor, subtitulo));
    topo.append(s, nomes);
    return topo;
  };

  function folhaDaMissao(m) {
    const [, ic] = estados[m.estado];
    folha.append(cabeca(m.nome, m.situacao, 'missao', ic));
    if (m.objetivo) folha.append(criar('p', 'resumo', m.objetivo));
    const fatos = criar('dl', 'fatos');
    for (const [rotulo, valor] of [['Pedida por', m.pedido_por], ['Assumida por', m.assumida_por.join(', ')], ['Começou em', m.primeira]])
      if (valor) fatos.append(criar('dt', '', rotulo), criar('dd', '', valor));
    if (fatos.children.length) folha.append(fatos);
    const b = mostrar({icone:ic, rotulo:'Missão · ' + m.situacao, titulo:m.nome, linhas:[m.objetivo]});
    if (b) folha.append(b);
    if (m.pistas.length) folha.append(secao('Pistas · ' + m.pistas.length, 'fa-magnifying-glass'), ...m.pistas.map(p => pintarPista(p, m.id)));
    if (m.escritos.length) folha.append(secao('Escritos', 'fa-scroll'), ...m.escritos.map(id => cartaDoEscrito(caso.escrito(id))));
    if (m.ecos.length) folha.append(secao('O que contaram do passado', 'fa-clock-rotate-left'), ...m.ecos.map(pintarEco));
    folha.append(...chips(m.rostos, 'Quem está envolvido', 'fa-user'), ...chips(m.lugares, 'Lugares', 'fa-location-dot'), ...chips(m.achados, 'Achados', 'fa-gem'));
    if (m.passos.length) folha.append(secao('Os passos até aqui', 'fa-shoe-prints'), ...pintarPassos(m.passos));
  }
  function folhaDoEscrito(e) {
    folha.append(cabeca(e.nome, e.primeira, 'escrito', 'fa-scroll'));
    if (e.resumo) folha.append(criar('p', 'resumo', e.resumo));
    folha.append(e.escrito ? pergaminho(e.escrito, [...new Set(e.pistas.map(p => p.trecho).filter(Boolean))]) : criar('p', 'vazio', 'As palavras deste escrito ainda não foram copiadas.'));
    const doc = docDe(codice.ficha(e.id));
    if (doc) {
      const original = botao('ver-mapa', icone('fa-id-card'), criar('span', '', 'Abrir o original'));
      original.onclick = () => doc.sheet?.render(true);
      folha.append(original);
    }
    const b = mostrar({icone:'fa-scroll', rotulo:'Escrito', titulo:e.nome, linhas:[e.resumo, ...(e.escrito?.texto ?? '').split(/\n+/)]});
    if (b) folha.append(b);
    folha.append(...chips(e.missoes, 'Missões', 'fa-flag'));
    if (e.pistas.length) folha.append(secao('Pistas tiradas dele', 'fa-magnifying-glass'), ...e.pistas.map(p => pintarPista(p, e.id)));
    folha.append(...chips(e.ligacoes, 'Ligações', 'fa-link'));
    if (e.passos.length) folha.append(secao('Por onde passou', 'fa-shoe-prints'), ...pintarPassos(e.passos));
  }

  const carta = (id, cor, ic, titulo, detalhe) => {
    const s = criar('span', 'selo cor-'+cor), texto = criar('span', 'texto'), nome = criar('b', '', titulo);
    s.append(icone(ic));
    if (extras.novas?.has(id)) nome.append(criar('em', 'descoberta', 'Novo'));
    texto.append(nome, criar('small', '', detalhe));
    const b = botao('carta cor-'+cor, s, texto);
    b.setAttribute('aria-current', String(aberta === id));
    b.onclick = () => abrir(id);
    return b;
  };
  const cartaDaMissao = m => carta(m.id, 'missao', estados[m.estado][1], m.nome,
    [contar(m.pistas.length, 'pista', 'pistas'), m.escritos.length && contar(m.escritos.length, 'escrito', 'escritos')].filter(Boolean).join(' · '));
  const cartaDoEscrito = e => carta(e.id, 'escrito', 'fa-scroll', e.nome, [e.escrito?.texto ? 'Pode ser lido' : '', e.primeira].filter(Boolean).join(' · '));

  const opcoes = {
    missoes:{rotulo:'Missões', icone:'fa-flag', qtd:() => caso.missoes.length},
    pistas:{rotulo:'Pistas', icone:'fa-magnifying-glass', qtd:() => caso.pistas.length},
    escritos:{rotulo:'Escritos', icone:'fa-scroll', qtd:() => caso.escritos.length},
    passado:{rotulo:'Do passado', icone:'fa-clock-rotate-left', qtd:() => caso.ecos.length},
    mural:{rotulo:'Mural', icone:'fa-diagram-project', qtd:() => teia.fichas.filter(f => f.missoes.length > 1).length},
    ...(quadro ? {quadro:{rotulo:'Quadro', icone:'fa-thumbtack', qtd:() => quadro.pinos.length}} : {})
  };
  function pintarAbas() {
    abas.replaceChildren(...Object.entries(opcoes).map(([id, o]) => {
      const b = botao('filtro', icone(o.icone), criar('span', 'nome', o.rotulo), criar('b', '', String(o.qtd())));
      b.setAttribute('aria-pressed', String(aba === id));
      b.onclick = () => { aba = id; aberta = null; pintar(); };
      return b;
    }));
  }
  const listas = {
    missoes(t) {
      const vistas = caso.missoes.filter(m => contemTermo(t, m.nome, m.objetivo, m.pedido_por, ...m.pistas.map(p => p.texto)));
      return Object.entries(estados).flatMap(([estado, [rotulo]]) => {
        const grupo = vistas.filter(m => m.estado === estado);
        return grupo.length ? [criar('h5', 'grupo-cartas', rotulo + ' · ' + grupo.length), ...grupo.map(cartaDaMissao)] : [];
      });
    },
    escritos: t => caso.escritos.filter(e => contemTermo(t, e.nome, e.resumo, e.escrito?.texto, ...e.passos.map(h => h.descricao))).map(cartaDoEscrito),
    pistas(t) {
      const tipos = [...new Set(caso.pistas.map(p => p.tipo))], nos = [];
      if (tipos.length > 1) {
        const linha = criar('div', 'registros-filtros tipos');
        linha.append(...[null, ...tipos].map(tipo => {
          const b = botao('', criar('span', '', tipo ?? 'Todas'));
          b.setAttribute('aria-pressed', String(tipoDePista === tipo));
          b.onclick = () => { tipoDePista = tipo; pintarLista(); };
          return b;
        }));
        nos.push(linha);
      }
      const vistas = caso.pistas.filter(p => (!tipoDePista || p.tipo === tipoDePista)
        && contemTermo(t, p.texto, p.trecho, p.de, p.local, ...[p.ficha, p.item, ...p.missoes].filter(Boolean).map(id => codice.ficha(id).nome)));
      nos.push(...pistasPorMissao(caso, vistas).map(g => pintarGrupo(g, Boolean(t || tipoDePista))));
      if (!vistas.length) nos.push(criar('p', 'vazio', 'Nenhuma pista com essas palavras.'));
      return nos;
    },
    passado: t => caso.ecos.filter(e => contemTermo(t, e.titulo, e.texto, e.contado_por)).map(pintarEco),
    mural: t => [pintarMural(t)],
    quadro(t) {
      const meu = criar('div', 'quadro-investigacao');
      if (!quadro.pinos.length) meu.append(criar('p', 'vazio', 'Fixe pistas aqui pelo botão "Fixar no quadro" de cada pista.'));
      for (const pino of quadro.pinos.filter(p => contemTermo(t, p.texto, p.nota))) meu.append(pintarPino(pino));
      // O mestre vê também os quadros dos jogadores, só para leitura.
      const alheios = (extras.quadro.outros?.() ?? []).filter(o => o.pinos?.length).map(outro => {
        const bloco = criar('div', 'quadro-investigacao alheio');
        bloco.append(criar('h5', 'grupo-cartas', 'Quadro de ' + outro.usuario), ...outro.pinos.map(p => {
          const no = criar('div', 'pino');
          no.append(criar('small', 'cabeca', p.tipo ?? ''), criar('p', '', p.texto));
          if (p.nota) no.append(criar('small', 'nota', '“' + p.nota + '”'));
          return no;
        }));
        return bloco;
      });
      return [meu, ...alheios];
    }
  };
  // Uma missão e as pistas dela; o jogador abre e fecha, e a escolha vale enquanto o painel estiver aberto.
  function pintarGrupo({missao, pistas}, filtrando) {
    const id = missao?.id ?? '', no = criar('details', 'grupo-missao'), titulo = criar('summary');
    const s = criar('span', 'selo cor-missao');
    s.append(icone(missao ? estados[missao.estado][1] : 'fa-circle-question'));
    const texto = criar('span', 'texto');
    texto.append(criar('b', '', missao?.nome ?? 'Ainda sem missão'),
      criar('small', '', [missao?.situacao, contar(pistas.length, 'pista', 'pistas')].filter(Boolean).join(' · ')));
    titulo.append(s, texto);
    no.open = filtrando || abertos.has(id);
    no.ontoggle = () => { if (!filtrando) { if (no.open) abertos.add(id); else abertos.delete(id); } };
    const dentro = criar('div', 'grupo-pistas');
    if (missao) {
      const ver = botao('ver-mapa', icone('fa-flag'), criar('span', '', 'Abrir a missão'));
      ver.onclick = () => abrir(missao.id);
      dentro.append(ver);
    }
    dentro.append(...pistas.map(p => pintarPista(p, missao?.id)));
    no.append(titulo, dentro);
    return no;
  }
  function pintarPino(pino) {
    const f = codice.ficha(pino.ficha), no = criar('div', 'pino');
    no.append(criar('small', 'cabeca', [pino.tipo, f?.nome].filter(Boolean).join(' · ')), criar('p', '', pino.texto));
    const nota = criar('textarea');
    nota.placeholder = 'Sua anotação…'; nota.value = pino.nota ?? ''; nota.rows = 2;
    nota.onchange = () => { pino.nota = nota.value; quadro.salvar(); };
    const ligar = criar('select', 'ligar');
    ligar.setAttribute('aria-label', 'Ligar a outra pista');
    ligar.append(new Option('Liga-se a…', ''), ...quadro.pinos.filter(x => x !== pino).map(x => new Option(x.texto.slice(0, 60), x.id)));
    ligar.value = pino.ligada ?? '';
    ligar.onchange = () => { pino.ligada = ligar.value || null; quadro.salvar(); pintarLista(); };
    no.append(nota, ligar);
    const par = quadro.pinos.find(x => x.id === pino.ligada);
    if (par) no.append(criar('small', 'fio-pino', '↔ ' + par.texto.slice(0, 80)));
    const acoes = criar('div', 'acoes-pista');
    if (f) acoes.append(chip(f.id));
    const tirar = botao('voltar', icone('fa-xmark'), criar('span', '', 'Tirar'));
    tirar.onclick = () => { quadro.tirar(pino.id); pintar(); };
    acoes.append(tirar);
    no.append(acoes);
    return no;
  }
  // O mural em SVG. Foco: a ficha escolhida à esquerda, os vizinhos no meio e os vizinhos dos vizinhos à direita; um
  // clique traz outra ficha para o foco e a trilha guarda o caminho. Visão geral: missões e o que elas têm em comum.
  // Passar o mouse acende os fios e os vizinhos de uma ficha; a busca acende o que tem as palavras.
  function pintarMural(termo) {
    const caixa = criar('div', 'mural');
    if (!teia.fichas.length) { caixa.append(criar('p', 'vazio', 'As pistas ainda não apontam para nenhum escrito, rosto ou lugar.')); return caixa; }
    const opcoes = {encerradas:!mural.soAbertas};
    if (mural.modo === 'foco' && !teia.no(mural.foco)) mural.foco = teia.inicial();
    const desenho = mural.modo === 'foco' && mural.foco ? focoDoMural(teia, mural.foco, opcoes) : visaoGeralDoMural(teia, opcoes);
    caixa.append(barraDoMural(desenho));
    if (mural.modo === 'foco' && mural.trilha.length) caixa.append(trilhaDoMural());
    if (!desenho.nos.length) { caixa.append(criar('p', 'vazio', 'Nenhuma ficha liga duas missões com esse filtro.')); return caixa; }
    caixa.append(folhaDoMural(desenho, termo));
    if (desenho.modo === 'foco') caixa.append(rodapeDoFoco(desenho));
    caixa.append(legendaDoMural(desenho));
    return caixa;
  }
  const focar = id => {
    if (id === mural.foco && mural.modo === 'foco') return;
    if (mural.modo === 'foco' && mural.foco) mural.trilha = [...mural.trilha, mural.foco].slice(-8);
    mural.modo = 'foco'; mural.foco = id; pintarLista();
  };
  function barraDoMural(desenho) {
    const barra = criar('div', 'mural-barra');
    const modos = criar('div', 'registros-filtros mural-modos');
    for (const [modo, rotulo, ic] of [['foco', 'Foco', 'fa-crosshairs'], ['geral', 'Visão geral', 'fa-table-columns']]) {
      const b = botao('filtro', icone(ic), criar('span', 'nome', rotulo));
      b.setAttribute('aria-pressed', String(mural.modo === modo));
      b.onclick = () => { mural.modo = modo; pintarLista(); };
      modos.append(b);
    }
    barra.append(modos);
    if (mural.modo === 'foco') {
      const escolha = criar('select', 'mural-escolha');
      escolha.setAttribute('aria-label', 'Missão em foco');
      for (const [estado, [rotulo]] of Object.entries(estados)) {
        const grupo = teia.missoes.filter(m => m.estado === estado && m.fichas.length);
        if (!grupo.length) continue;
        const og = criar('optgroup'); og.label = rotulo;
        og.append(...grupo.map(m => new Option(m.nome, m.id)));
        escolha.append(og);
      }
      if (!teia.no(mural.foco) || teia.no(mural.foco).tipo !== 'missao') escolha.prepend(new Option(teia.no(mural.foco)?.nome ?? 'Escolha uma missão', mural.foco ?? ''));
      escolha.value = mural.foco ?? '';
      escolha.onchange = () => focar(escolha.value);
      const voltar = botao('filtro mural-voltar', icone('fa-arrow-left'), criar('span', 'nome', 'Voltar'));
      voltar.disabled = !mural.trilha.length;
      voltar.onclick = () => { mural.foco = mural.trilha.at(-1); mural.trilha = mural.trilha.slice(0, -1); pintarLista(); };
      barra.append(voltar, escolha);
    }
    const abertas = botao('filtro mural-abertas', icone('fa-flag'), criar('span', 'nome', 'Só as abertas'));
    abertas.setAttribute('aria-pressed', String(mural.soAbertas));
    abertas.title = 'Esconder as missões cumpridas e perdidas; com o botão solto, elas aparecem esmaecidas';
    abertas.onclick = () => { mural.soAbertas = !mural.soAbertas; pintarLista(); };
    barra.append(abertas);
    if (desenho.modo === 'geral') barra.append(criar('small', 'mural-resumo', contar(desenho.nos.filter(n => n.tipo === 'missao').length, 'missão', 'missões') + ' · ' + contar(desenho.nos.filter(n => n.tipo !== 'missao').length, 'ponto em comum', 'pontos em comum')));
    return barra;
  }
  function trilhaDoMural() {
    const trilha = criar('nav', 'mural-trilha');
    trilha.setAttribute('aria-label', 'Caminho do foco');
    mural.trilha.forEach((id, i) => {
      const b = botao('passo', criar('span', '', teia.no(id)?.nome ?? ''));
      b.onclick = () => { mural.foco = id; mural.trilha = mural.trilha.slice(0, i); pintarLista(); };
      trilha.append(b, criar('span', 'seta', '›'));
    });
    trilha.append(criar('b', '', teia.no(mural.foco)?.nome ?? ''));
    return trilha;
  }
  function folhaDoMural(desenho, termo) {
    const ns = 'http://www.w3.org/2000/svg', {largura, cartao} = MURAL;
    const el = (nome, atributos = {}, texto) => { const e = document.createElementNS(ns, nome); for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v); if (texto) e.textContent = texto; return e; };
    const svg = el('svg', {viewBox:`0 0 ${largura} ${desenho.altura}`, role:'img', 'aria-label':desenho.modo === 'foco' ? 'Mural em foco: ' + teia.no(desenho.centro).nome : 'Visão geral do mural'});
    svg.style.setProperty('--altura', desenho.altura + 'px');
    const porId = new Map(desenho.nos.map(n => [n.id, n]));
    const raio = n => n.anel === 0 ? 15 : n.tipo === 'missao' ? 9 : desenho.modo === 'geral' ? Math.min(14, 6 + n.grau * 1.4) : 7;
    // Onde o fio entra (à esquerda) e sai (à direita) de cada ficha: a borda do círculo ou a do cartão.
    const emCartao = n => desenho.modo === 'foco' && n.anel === 1;
    const entrada = n => emCartao(n) ? n.x - 10 : n.x - raio(n);
    const saida = n => emCartao(n) ? n.x - 10 + cartao : n.x + raio(n);
    const buscando = termo.trim();
    if (buscando) svg.classList.add('buscando');
    for (const g of desenho.grupos ?? []) {
      const rotulo = desenho.nos.find(n => n.id === desenho.centro).tipo === 'missao' ? tipos[g.chave]?.rotulo ?? g.chave : estados[g.chave]?.[0] ?? g.chave;
      svg.append(el('text', {x:desenho.nos.find(n => n.anel === 1).x - 8, y:g.y + 4, class:'grupo-mural'}, rotulo));
    }
    const fios = el('g', {class:'fios'});
    for (const f of desenho.fios) {
      const a = porId.get(f.de), b = porId.get(f.para);
      const [p, q] = a.x < b.x ? [a, b] : [b, a];
      const [x1, x2] = [saida(p), entrada(q)], dobra = (x1 + x2) / 2;
      fios.append(el('path', {d:`M${x1} ${p.y} C${dobra} ${p.y} ${dobra} ${q.y} ${x2} ${q.y}`, class:'fio ' + f.estado, 'data-de':f.de, 'data-para':f.para}));
    }
    svg.append(fios);
    const realcar = id => {
      svg.classList.toggle('realce', Boolean(id));
      const ligados = new Set([id]);
      for (const p of fios.children) {
        const ativo = Boolean(id) && (p.dataset.de === id || p.dataset.para === id);
        p.classList.toggle('ativo', ativo);
        if (ativo) { ligados.add(p.dataset.de); ligados.add(p.dataset.para); }
      }
      for (const g of svg.querySelectorAll('.no')) g.classList.toggle('ativo', Boolean(id) && ligados.has(g.dataset.id));
    };
    for (const n of desenho.nos) {
      const f = codice.ficha(n.id);
      const classes = ['no', n.tipo, n.estado, n.anel === 0 && 'centro', buscando && contemTermo(termo, n.nome) && 'aceso'].filter(Boolean).join(' ');
      const g = el('g', {class:classes, tabindex:'0', role:'button', 'data-id':n.id, style:'--cor:var(--' + f.tipo.cor + ')'});
      if (emCartao(n)) g.append(el('rect', {x:n.x - 10, y:n.y - 10, width:cartao, height:20, rx:10, class:'cartao'}));
      g.append(el('circle', {cx:n.x, cy:n.y, r:raio(n)}));
      if (desenho.modo === 'geral' && n.grau) g.append(el('text', {x:n.x, y:n.y + 3.5, class:'grau'}, String(n.grau)));
      const esquerda = desenho.modo === 'geral' && n.lado === 'esquerda';
      const limite = emCartao(n) ? 31 : desenho.modo === 'geral' ? 36 : 30;
      const nome = n.nome.length > limite && n.anel !== 0 ? n.nome.slice(0, limite - 1) + '…' : n.nome;
      if (n.anel === 0) {
        // O centro escreve o nome inteiro, em linhas, debaixo dele.
        const linhas = quebrar(n.nome, 16);
        const t = el('text', {x:n.x, y:n.y + raio(n) + 16, class:'rotulo centro-rotulo'});
        linhas.forEach((l, i) => t.append(el('tspan', {x:Math.max(n.x, 68), dy:i ? 13 : 0}, l)));
        g.append(t);
      } else g.append(el('text', {x:esquerda ? n.x - raio(n) - 7 : n.x + raio(n) + 7, y:n.y + 4, class:'rotulo' + (esquerda ? ' fim' : '')}, nome));
      const vizinhos = n.tipo === 'missao' ? teia.no(n.id).fichas.length : teia.no(n.id).missoes.length;
      g.append(el('title', {}, n.nome + ' · ' + (n.tipo === 'missao' ? contar(vizinhos, 'ponto ligado', 'pontos ligados') : 'serve a ' + contar(vizinhos, 'missão', 'missões'))
        + (n.anel === 0 ? ' · clique para abrir' : ' · clique para pôr em foco')));
      const agir = () => n.anel === 0 ? chip(n.id).click() : focar(n.id);
      g.addEventListener('click', agir);
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); agir(); } });
      g.addEventListener('pointerenter', () => realcar(n.id));
      g.addEventListener('pointerleave', () => realcar(null));
      g.addEventListener('focus', () => realcar(n.id));
      g.addEventListener('blur', () => realcar(null));
      svg.append(g);
    }
    const folha = criar('div', 'mural-folha');
    folha.append(svg);
    return folha;
  }
  function rodapeDoFoco(desenho) {
    const centro = teia.no(desenho.centro), rodape = criar('div', 'mural-rodape');
    const anel = desenho.nos.filter(n => n.anel === 1), fora = desenho.nos.filter(n => n.anel === 2);
    const texto = centro.tipo === 'missao'
      ? [contar(anel.length, 'ponto ligado às pistas', 'pontos ligados às pistas'), fora.length && contar(fora.length, 'outra missão cruza', 'outras missões cruzam') + ' com ela']
      : ['Serve a ' + contar(anel.length, 'missão', 'missões'), fora.length && contar(fora.length, 'outro ponto em comum', 'outros pontos em comum') + ' entre elas'];
    rodape.append(criar('span', '', texto.filter(Boolean).join(' · ')));
    const abrir = botao('ver-mapa', icone(caso.missao(centro.id) ? 'fa-flag' : codice.ficha(centro.id).tipo.icone), criar('span', '', 'Abrir ' + centro.nome));
    abrir.onclick = () => chip(centro.id).click();
    rodape.append(abrir);
    return rodape;
  }
  function legendaDoMural(desenho) {
    const legenda = criar('div', 'legenda-mural');
    const presentes = [...new Set(desenho.nos.map(n => n.tipo))].sort((a, b) => Object.keys(tipos).indexOf(a) - Object.keys(tipos).indexOf(b));
    for (const t of presentes) {
      const item = criar('span', 'cor-' + tipos[t].cor);
      item.append(criar('i', 'ponto'), criar('span', '', tipos[t].rotulo));
      legenda.append(item);
    }
    legenda.append(criar('span', 'dica', desenho.modo === 'foco' ? 'Clique numa ficha para pô-la em foco.' : 'O número é quantas missões a ficha liga.'));
    return legenda;
  }
  function pintarLista() {
    const nos = listas[aba](busca.value);
    lista.replaceChildren(...(nos.length ? nos : [criar('p', 'vazio', busca.value ? 'Nada anotado com essas palavras.' : 'Ainda não há nada anotado aqui.')]));
  }
  function pintarFolha() {
    const m = caso.missao(aberta), e = caso.escrito(aberta), duas = ['missoes', 'escritos'].includes(aba);
    corpo.className = 'investigacao-corpo' + (duas ? ' duas' : '') + (m || e ? ' lendo' : '');
    folha.hidden = !duas;
    folha.replaceChildren();
    if (!m && !e) {
      folha.append(criar('p', 'vazio', aba === 'missoes' ? 'Escolha uma missão para ver o que já se sabe dela.' : 'Escolha um escrito para ler.'));
      return;
    }
    const voltar = botao('voltar', icone('fa-arrow-left'), criar('span', '', 'Voltar à lista'));
    voltar.onclick = () => { aberta = null; pintar(); };
    folha.append(voltar);
    if (m) folhaDaMissao(m); else folhaDoEscrito(e);
    folha.scrollTop = 0;
  }
  function pintar() { pintarAbas(); pintarLista(); pintarFolha(); }
  function abrir(id) {
    if (caso.missao(id)) aba = 'missoes'; else if (caso.escrito(id)) aba = 'escritos'; else return false;
    aberta = id;
    // Escolher na lista filtrada mantém a busca; um atalho para uma ficha fora dela a limpa.
    const rolagem = lista.scrollTop;
    pintar();
    lista.scrollTop = rolagem;
    if (!lista.querySelector('[aria-current=true]')) { busca.value = ''; pintarLista(); }
    lista.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'});
    return true;
  }
  busca.oninput = pintarLista;
  entregar.abrir = abrir;
  pintar();
  return entregar;
}
