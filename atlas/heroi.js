// Página do Herói e painel da sessão. As funções "montar" são puras (só dados); as "desenhar" pintam o DOM.
// O herói vem do diário gravado (caminho, combates, capítulos) e, quando quem consulta pode ver a ficha de ator,
// também da ficha viva e dos itens que de fato estão nela.
import { normalizar } from './codice.js';
import { PES_POR_MILHA } from './nucleo.js';
import { encerrada } from './investigacao.js';
import { horaTexto } from './trajetos.js';
import { criar, icone, botao, romano } from './dom.js';

const contem = (texto, palavra) => (' ' + normalizar(texto) + ' ').includes(' ' + palavra + ' ');

// ator: {nome, img, viva, itens:[{nome, img, quantidade}]} ou null (quem consulta não vê a ficha).
// proprio: o diário é do próprio herói, então tudo o que está nele foi presenciado por ele.
export function montarHeroi(heroi, codice, {ator = null, proprio = false} = {}) {
  const primeiro = normalizar(heroi.nome.split(' ')[0]);
  const meu = h => proprio || (h.quem ? h.quem.some(q => normalizar(q) === primeiro) : contem(h.descricao, primeiro));
  const achados = codice.fichas.filter(f => f.categoria === 'item' || f.categoria === 'documento');
  const porNome = new Map(achados.map(f => [normalizar(f.nome), f]));
  const mochila = (ator?.itens ?? []).map(i => {
    // "Livro de Orações" na ficha de ator é o "Livro de Orações de Fulano" do diário.
    const f = porNome.get(normalizar(i.nome)) ?? porNome.get(normalizar(i.nome + ' de ' + heroi.nome.split(' ')[0]));
    const origem = f?.historico.find(h => h.local) ?? f?.historico[0];
    return {nome:i.nome, img:i.img ?? null, quantidade:i.quantidade ?? 1, ficha:f?.id ?? null,
      origem:origem ? [origem.local?.split(',')[0], origem.quando].filter(Boolean).join(' · ') : ''};
  }).sort((a, b) => Number(Boolean(b.ficha)) - Number(Boolean(a.ficha)) || a.nome.localeCompare(b.nome, 'pt'));
  const naBolsa = new Set(mochila.map(i => i.ficha).filter(Boolean));
  // Lembranças: achados ligados ao herói (ele aparece no que se viu deles) que não estão mais com ele.
  const lembrancas = achados.filter(f => !naBolsa.has(f.id) && f.historico.some(h => contem(h.descricao, primeiro)))
    .sort((a, b) => (b.ordem ?? 0) - (a.ordem ?? 0)).slice(0, 12)
    .map(f => ({ficha:f.id, nome:f.nome, quando:f.historico.at(-1)?.quando ?? ''}));
  const lacos = codice.fichas.filter(f => f.categoria === 'npc')
    .map(f => ({ficha:f.id, nome:f.nome, vezes:f.historico.filter(meu).length}))
    .filter(l => l.vezes).sort((a, b) => b.vezes - a.vezes || a.nome.localeCompare(b.nome, 'pt')).slice(0, 6);
  const milhas = Math.round((heroi.caminho?.pes ?? 0) / PES_POR_MILHA * 10) / 10;
  return {
    id:heroi.id, nome:heroi.nome, retrato:heroi.retrato ?? '', img:ator?.img ?? null, viva:ator?.viva ?? null,
    capitulos:heroi.capitulos ?? [], acontecimentos:heroi.acontecimentos ?? 0,
    caminho:{milhas, dias:heroi.caminho?.dias ?? 0, lugares:heroi.caminho?.lugares ?? 0},
    combates:(heroi.combates ?? []).map(c => ({...c, ficha:codice.ficha(c.registro_id) ? c.registro_id : null})),
    lacos, mochila, lembrancas,
    // Diário encerrado: onde caiu, quando, as palavras que ficaram e o que levava (a ficha, se quem consulta a vê).
    morte:heroi.morte ? {...heroi.morte, ficha:codice.fichas.find(f => f.categoria === 'local' && normalizar(f.nome) === normalizar(heroi.morte.local))?.id ?? null} : null
  };
}

// O que esta visão viveu e descobriu num capítulo, a partir do próprio diário. Nada é resumido no lugar do registro:
// são as entradas do capítulo, em ordem, com a ficha de cada uma, e as contagens do que foi conhecido nele.
export function capituloVivido(codice, visao, capitulo) {
  if (!capitulo) return null;
  // Os acontecimentos do mapa já vêm filtrados por quem os presenciou.
  const vividos = (visao.mapa?.eventos ?? []).filter(e => e.capitulo === capitulo)
    .sort((a, b) => a.minuto - b.minuto || a.ordem - b.ordem)
    .map(e => ({titulo:e.titulo, hora:horaTexto(e.minuto), minuto:e.minuto, resumo:e.resumo ?? ''}));
  const descobertas = codice.fichas.flatMap(f => f.pistas.filter(p => p.capitulo === capitulo).map(p => ({ficha:f.id, nome:f.nome, tipo:p.tipo, texto:p.texto})));
  const conhecidos = codice.fichas.filter(f => ['npc', 'criatura', 'local', 'item', 'documento'].includes(f.categoria) && f.historico[0]?.episodio === capitulo)
    .map(f => ({ficha:f.id, nome:f.nome, categoria:f.categoria}));
  const contar = c => conhecidos.filter(f => f.categoria === c).length;
  const missoes = codice.fichas.filter(f => f.categoria === 'missao');
  return {capitulo, vividos, descobertas, conhecidos,
    contagem:{lugares:contar('local'), rostos:contar('npc'), pistas:descobertas.length, escritos:contar('documento')},
    missoes:{novas:missoes.filter(f => f.historico[0]?.episodio === capitulo).length,
      abertas:missoes.filter(f => (f.historico[0]?.episodio ?? 0) <= capitulo && !encerrada(f.situacao)).length}};
}

// "Na última sessão…": o capítulo vivido mais recente desta visão.
export function ultimaSessao(codice, visao) {
  const capitulos = visao.tipo === 'mestre' ? [visao.ate_episodio] : (visao.herois?.[0]?.capitulos ?? []);
  return capituloVivido(codice, visao, capitulos.at(-1));
}

// Diário de descobertas: o que esta visão já conhecia até um capítulo (lugares, rostos, pistas e escritos).
export function descobertasAte(codice, capitulo) {
  const ate = f => (f.historico[0]?.episodio ?? Infinity) <= capitulo;
  const de = c => codice.fichas.filter(f => f.categoria === c && !f.pertence_a && ate(f)).length;
  return {lugares:de('local'), rostos:de('npc'), escritos:de('documento'),
    pistas:codice.fichas.reduce((n, f) => n + f.pistas.filter(p => (p.capitulo ?? Infinity) <= capitulo).length, 0)};
}

// Painel da sessão (mestre): o que está em jogo ao fim do último capítulo gravado.
export function montarSessao(codice, visao) {
  const ate = visao.ate_episodio;
  return {
    capitulo:ate,
    missoes:codice.fichas.filter(f => f.categoria === 'missao' && !encerrada(f.situacao))
      .map(f => ({ficha:f.id, nome:f.nome, situacao:f.situacao, assumida_por:f.assumida_por})),
    pistas:codice.fichas.flatMap(f => f.pistas.filter(p => p.capitulo === ate).map(p => ({...p, ficha:f.id, nome:f.nome}))),
    herois:(visao.herois ?? []).filter(h => h.capitulos?.includes(ate)).map(h => h.nome),
    gancho:visao.jornada?.gancho ?? '', pontas:visao.jornada?.pontas ?? ''
  };
}

const numero = (valor, rotulo, iconeNome) => {
  const n = criar('div', 'numero');
  n.append(icone(iconeNome), criar('b', '', valor), criar('small', '', rotulo));
  return n;
};
const secao = titulo => criar('h4', '', titulo);
const ligacao = (nome, iconeNome, cor, aoClicar) => {
  const b = botao('ligacao cor-' + cor, icone(iconeNome), criar('span', '', nome));
  if (aoClicar) b.onclick = aoClicar; else b.disabled = true;
  return b;
};

// Pinta a página de um herói. acoes: {abrir(fichaId), abrirAtor?()}
export function desenharHeroi(alvo, h, acoes = {}) {
  alvo.replaceChildren();
  const topo = criar('div', 'heroi-topo');
  const selo = criar('span', 'selo grande heroi-selo');
  if (h.img && !/mystery-man/.test(h.img)) { const i = criar('img'); i.src = h.img; i.alt = ''; selo.append(i); selo.classList.add('retrato'); }
  else selo.append(criar('b', '', h.nome[0]));
  const nomes = criar('div', '');
  nomes.append(criar('h3', '', h.nome));
  if (h.capitulos.length) {
    const fita = criar('div', 'capitulos');
    fita.title = 'Capítulos vividos';
    fita.append(...h.capitulos.map(c => criar('span', '', romano(c))));
    nomes.append(fita);
  }
  topo.append(selo, nomes);
  alvo.append(topo);
  if (h.morte) {
    const m = h.morte, memorial = criar('section', 'memorial');
    const cab = criar('h4'); cab.append(icone('fa-cross'), criar('span', '', 'Diário encerrado'));
    memorial.append(cab, criar('p', 'onde', 'Caiu em ' + m.local + ' · ' + m.quando), criar('small', '', 'Capítulo ' + romano(m.capitulo)));
    if (m.palavras) {
      const fala = criar('blockquote', 'palavras');
      fala.append(criar('small', '', 'Palavras que ficaram'), criar('p', '', '“' + m.palavras + '”'));
      memorial.append(fala);
    }
    memorial.append(criar('p', 'momento', m.evento));
    if (m.ficha) memorial.append(ligacao(m.local, 'fa-location-dot', 'lugar', () => acoes.abrir(m.ficha)));
    alvo.append(memorial);
  }
  if (h.viva) {
    const v = h.viva, barra = criar('div', 'heroi-vida');
    if (Number.isFinite(v.pv) && Number.isFinite(v.pvMax)) {
      const pv = criar('div', 'barra pv'); const cheio = criar('span');
      cheio.style.width = Math.max(0, Math.min(100, v.pv / v.pvMax * 100)) + '%';
      pv.append(cheio, criar('small', '', 'Vida ' + v.pv + ' / ' + v.pvMax + (v.pvTemp ? ' +' + v.pvTemp : '')));
      barra.append(pv);
    }
    if (v.nivel) barra.append(criar('span', 'nivel', 'Nível ' + v.nivel));
    for (const c of v.condicoes ?? []) barra.append(criar('span', 'condicao', c.nome));
    alvo.append(barra);
  }
  if (acoes.abrirAtor) {
    const b = botao('ver-mapa', icone('fa-id-card'), criar('span', '', 'Abrir ficha'));
    b.onclick = acoes.abrirAtor;
    alvo.append(b);
  }
  if (h.retrato) alvo.append(criar('p', 'resumo', h.retrato));
  const numeros = criar('div', 'numeros');
  if (h.caminho.milhas) numeros.append(numero(String(h.caminho.milhas).replace('.', ','), h.caminho.milhas === 1 ? 'milha' : 'milhas', 'fa-shoe-prints'));
  if (h.caminho.lugares) numeros.append(numero(String(h.caminho.lugares), 'lugares pisados', 'fa-location-dot'));
  numeros.append(numero(String(h.combates.length), h.combates.length === 1 ? 'batalha' : 'batalhas', 'fa-khanda'));
  numeros.append(numero(String(h.acontecimentos), 'acontecimentos', 'fa-feather'));
  alvo.append(numeros);
  if (h.combates.length) {
    alvo.append(secao('Batalhas'));
    for (const c of h.combates) {
      const linha = criar('div', 'evento');
      linha.append(criar('b', '', 'Capítulo ' + romano(c.capitulo) + ' · ' + c.quando), criar('p', '', c.titulo),
        ligacao(c.local || c.titulo, 'fa-khanda', 'combate', c.ficha ? () => acoes.abrir(c.ficha) : null));
      alvo.append(linha);
    }
  }
  if (h.lacos.length) {
    alvo.append(secao('Laços'));
    const grupo = criar('div', 'grupo-ligacoes');
    grupo.append(...h.lacos.map(l => ligacao(l.nome + ' · ' + l.vezes, 'fa-user', 'rosto', () => acoes.abrir(l.ficha))));
    alvo.append(grupo);
  }
  if (h.mochila.length) {
    alvo.append(secao(h.morte ? 'O que levava' : 'Mochila'));
    const lista = criar('div', 'mochila');
    for (const i of h.mochila) {
      const item = botao('item-mochila' + (i.ficha ? ' com-historia' : ''));
      const s = criar('span', 'selo cor-achado');
      if (i.img && !/mystery-man|item-bag/.test(i.img)) { const im = criar('img'); im.src = i.img; im.alt = ''; s.append(im); s.classList.add('retrato'); }
      else s.append(icone('fa-gem'));
      const texto = criar('span', 'texto');
      texto.append(criar('b', '', i.nome + (i.quantidade > 1 ? ' ×' + i.quantidade : '')));
      if (i.origem) texto.append(criar('small', '', i.origem));
      item.append(s, texto);
      if (i.ficha) item.onclick = () => acoes.abrir(i.ficha); else item.disabled = true;
      lista.append(item);
    }
    alvo.append(lista);
  }
  if (h.lembrancas.length) {
    alvo.append(secao('Lembranças'));
    const grupo = criar('div', 'grupo-ligacoes');
    grupo.append(...h.lembrancas.map(l => ligacao(l.nome, 'fa-feather-pointed', 'achado', () => acoes.abrir(l.ficha))));
    alvo.append(grupo);
  }
}

// Pinta "Na última sessão…". acoes: {abrir(fichaId)}
export function desenharUltimaSessao(alvo, u, acoes = {}) {
  if (!u) return;
  const bloco = criar('section', 'ultima-sessao');
  const cab = criar('h4'); cab.append(icone('fa-clock-rotate-left'), criar('span', '', 'Na última sessão… · Capítulo ' + romano(u.capitulo)));
  bloco.append(cab);
  if (u.vividos.length) {
    bloco.append(criar('h5', '', 'O que você viveu'));
    const lista = criar('ol', 'vividos');
    for (const v of u.vividos) {
      const item = criar('li');
      item.append(criar('small', '', v.hora), criar('b', '', v.titulo));
      if (v.resumo) item.append(criar('p', '', v.resumo));
      lista.append(item);
    }
    bloco.append(lista);
  }
  if (u.descobertas.length) {
    bloco.append(criar('h5', '', 'O que descobriu'));
    for (const d of u.descobertas) {
      const linha = criar('p', 'pista');
      linha.append(criar('span', 'marca ' + (d.tipo === 'Sussurro' ? 'sussurro' : d.tipo === 'Mistério' ? 'misterio' : 'visto'), d.tipo), document.createTextNode(' ' + d.texto));
      bloco.append(linha, ligacao(d.nome, 'fa-book-open', 'escrito', () => acoes.abrir(d.ficha)));
    }
  }
  if (u.conhecidos.length) {
    bloco.append(criar('h5', '', 'Quem e o que conheceu'));
    const grupo = criar('div', 'grupo-ligacoes');
    grupo.append(...u.conhecidos.map(c => ligacao(c.nome, c.categoria === 'local' ? 'fa-location-dot' : c.categoria === 'npc' ? 'fa-user' : 'fa-gem', c.categoria === 'local' ? 'lugar' : c.categoria === 'npc' ? 'rosto' : 'achado', () => acoes.abrir(c.ficha))));
    bloco.append(grupo);
  }
  alvo.append(bloco);
}

// Pinta o painel da sessão do mestre. acoes: {abrir(fichaId)}
export function desenharSessao(alvo, s, acoes = {}) {
  alvo.replaceChildren();
  const topo = criar('div', 'heroi-topo');
  const selo = criar('span', 'selo grande cor-missao'); selo.append(icone('fa-dice-d20'));
  const nomes = criar('div', '');
  nomes.append(criar('h3', '', 'Mesa da próxima sessão'), criar('p', 'subtitulo', 'Ao fim do Capítulo ' + romano(s.capitulo)));
  topo.append(selo, nomes);
  alvo.append(topo);
  if (s.herois.length) alvo.append(criar('p', 'quem', 'Na estrada: ' + s.herois.join(', ')));
  if (s.gancho) { alvo.append(secao('O que vem a seguir'), criar('p', 'resumo', s.gancho)); }
  if (s.pontas) { alvo.append(secao('O que segue sem resposta'), criar('p', 'resumo', s.pontas)); }
  alvo.append(secao('Missões em aberto · ' + s.missoes.length));
  for (const m of s.missoes) {
    const linha = criar('div', 'evento');
    linha.append(criar('b', '', m.situacao || 'Aberta'), ligacao(m.nome, 'fa-flag', 'missao', () => acoes.abrir(m.ficha)));
    if (m.assumida_por?.length) linha.append(criar('small', 'quem', 'Assumida por ' + m.assumida_por.join(', ')));
    alvo.append(linha);
  }
  if (s.pistas.length) {
    alvo.append(secao('Pistas deste capítulo · ' + s.pistas.length));
    for (const p of s.pistas) {
      const linha = criar('p', 'pista');
      linha.append(criar('span', 'marca ' + (p.tipo === 'Sussurro' ? 'sussurro' : p.tipo === 'Mistério' ? 'misterio' : 'visto'), p.tipo),
        document.createTextNode(' ' + p.texto));
      alvo.append(linha, ligacao(p.nome, 'fa-book-open', 'escrito', () => acoes.abrir(p.ficha)));
    }
  }
}
