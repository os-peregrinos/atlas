import { atualizarFeicoes } from './camadas.js';
import { pinosDosPersonagens, morreuAte, centroDoGrupo } from './pinos.js';
import { controleDeTempo, periodoDoDia, escuridao, posicaoNoMostrador } from './tempo.js';
import { linhaDoTempo } from './linha-do-tempo.js';
import { marcosDaJornada, cruzados, capituloEm, agruparAvisos, lugaresNoTempo, pinosDosLugares } from './descobertas.js';
import { montarCodice, normalizar } from './codice.js';
import { capituloVivido, descobertasAte } from './heroi.js';
import { romano } from './dom.js';
// Camadas da campanha sobre o mapa de Toril: edificações, pastos, árvores, rotas por personagem, pinos que se movem
// pela barra do tempo e pontos clicáveis que abrem o registro do local. A HUD é a de um jogo: retratos do grupo à
// esquerda, o acontecimento da hora num estandarte no alto, a barra do tempo presa embaixo com o mostrador do dia, avisos
// de descoberta e a crônica de cada capítulo. A mesa tem modos (Viagem, Investigação, Leitura e, para o mestre, Mesa),
// cada um com só o que serve a ele, e três densidades (Imersivo, Normal, Completo) guardadas por usuário.
import { ate, caminhoEntre, posicoesEm, horaTexto, distanciaTexto, revelacoes } from './trajetos.js';
import { dataNoTempo } from './harptos.js';
import { feicoesDaCampanha, itensDoMapa } from './arte.js';
import { simbolos, desenhoDoSimbolo } from './legenda.js';
import { estiloDeToril, ZOOM_DOS_LUGARES } from './estilo.js';
import { icones } from './icones.js';

const vazio = {type: 'FeatureCollection', features: []};
const colecao = features => ({type: 'FeatureCollection', features});
const criar = (etiqueta, classe, texto) => {
  const no = document.createElement(etiqueta);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
};
const rotuloQualidade = {citada: 'distância conhecida', mapa_oficial: 'distância conhecida', estimativa_de_mesa: 'distância aproximada', ilustrativa: 'ilustrativo'};

export function montarCampanha(raiz, mapa, {raio, aoAbrir, mestre=false, retratoDe=null, preferencias=null}) {
  const quadro = raiz.querySelector('.quadro');
  const barra = criar('div', 'linha-tempo');
  barra.hidden = true;
  const controle = controleDeTempo({rotulo: 'Hora do dia', suave: true});
  const {faixa: regua} = controle;
  // A régua nativa guarda o valor e serve aos leitores de tela; a pessoa usa a linha do tempo em duas faixas.
  regua.classList.add('regua-oculta');
  regua.tabIndex = -1;
  const icone = classe => { const i = criar('i', 'fa-solid '+classe); i.setAttribute('aria-hidden','true'); return i; };
  const botaoDe = (classe, titulo, ic) => { const b = criar('button', 'salto ' + classe); b.type = 'button'; b.title = titulo; b.setAttribute('aria-label', titulo); b.append(icone(ic)); return b; };
  // Comandos da barra: ícone e nome curto, para se saber o que cada um faz sem passar o mouse.
  const rotular = (b, ic, nome) => { b.classList.add('comando'); b.replaceChildren(icone(ic), criar('span', 'nome-comando', nome)); return b; };
  const comando = (classe, nome, titulo, ic) => rotular(botaoDe(classe, titulo, ic), ic, nome);
  // Mostrador do dia: o sol ou a lua corre o círculo, com o dia em cima e a noite embaixo.
  const mostrador = criar('div', 'mostrador');
  mostrador.setAttribute('aria-hidden', 'true');
  mostrador.innerHTML = '<svg viewBox="0 0 80 80"><circle class="aro" cx="40" cy="40" r="37"/><path class="metade-dia" d="M3 40a37 37 0 0 1 74 0z"/>'
    + '<path class="metade-noite" d="M3 40a37 37 0 0 0 74 0z"/><line class="horizonte" x1="3" y1="40" x2="77" y2="40"/>'
    + '<line class="ponteiro" x1="40" y1="40" x2="40" y2="70"/><circle class="astro" cx="40" cy="70" r="7"/><circle class="eixo" cx="40" cy="40" r="2.5"/></svg>';
  const [ponteiro, astro] = ['.ponteiro', '.astro'].map(seletor => mostrador.querySelector(seletor));
  const quando = criar('div', 'quando');
  const horaGrande = criar('b', 'hora-grande'), diaPequeno = criar('small', 'dia-pequeno'), capituloNo = criar('small', 'capitulo-agora');
  quando.append(horaGrande, diaPequeno, capituloNo);
  const relogio = criar('div', 'relogio-jornada');
  relogio.append(mostrador, quando);
  const anterior = botaoDe('', 'Acontecimento anterior', 'fa-chevron-left');
  const seguinte = botaoDe('', 'Próximo acontecimento', 'fa-chevron-right');
  const ritmos = [1, 4, 10, 30];
  let ritmo = 1;
  const velocidade = comando('velocidade', '×1', 'Velocidade', 'fa-gauge-high');
  const porSegundo = minutos => minutos < 60 ? Math.round(minutos) + ' min' : String(Math.round(minutos / 6) / 10).replace('.', ',') + ' h';
  const mudarRitmo = n => {
    ritmo = n; controle.definirRitmo(ritmos[ritmo]); velocidade.querySelector('.nome-comando').textContent = '×' + ritmos[ritmo];
    velocidade.title = 'Velocidade: cerca de ' + porSegundo(ritmos[ritmo] * 1000 / 110) + ' por segundo';
  };
  velocidade.onclick = () => mudarRitmo((ritmo + 1) % ritmos.length);
  mudarRitmo(1);
  // Reviver o dia escolhido na linha do tempo, da primeira à última coisa que acontece nele.
  const reviver = d => { if (d) controle.tocar({de:d.de, ate:d.ate}); };
  const tocarDia = comando('tocar-dia', 'Reviver dia', 'Reviver este dia do começo ao fim', 'fa-calendar-day');
  tocarDia.onclick = () => reviver(linha.dia());
  // A câmera acompanha o grupo (ou o personagem cujo retrato foi escolhido) enquanto o tempo anda; arrastar o mapa desliga.
  const seguir = comando('alternar seguir', 'Seguir', 'A câmera acompanha o grupo', 'fa-video');
  seguir.setAttribute('aria-pressed', 'false');
  seguir.onclick = () => { alvoSeguido = null; definirSeguir(!seguindo() || alvoSeguido !== null); };
  // A luz da hora escurece o mapa à noite e na penumbra da alvorada e do crepúsculo.
  const luz = comando('alternar luz', 'Noite', 'Escurecer o mapa conforme a hora', 'fa-moon');
  luz.setAttribute('aria-pressed', 'true');
  luz.onclick = () => { luz.setAttribute('aria-pressed', String(luz.getAttribute('aria-pressed') !== 'true')); escurecer(); };
  // A crônica do capítulo em que o tempo está.
  const cronica = comando('abrir-cronica', 'Crônica', 'O que se viveu neste capítulo', 'fa-scroll');
  cronica.onclick = () => abrirCronica(capituloEm(eventos, tempo));
  // Névoa das terras não percorridas: só o mestre pode desligar.
  const nevoa = comando('alternar nevoa', 'Névoa', 'Terras não percorridas: esconde o cenário que os personagens ainda não viram', 'fa-cloud');
  nevoa.hidden = !mestre;
  nevoa.onclick = () => { semNevoa = !semNevoa; nevoa.setAttribute('aria-pressed', String(!semNevoa)); aplicarCenario(true); };
  const linha = linhaDoTempo({aoIr:(t, {suave}) => irPara(t, suave), aoParar:() => controle.parar(), aoReviver:reviver});
  rotular(linha.botao, 'fa-book-open', 'Almanaque');
  rotular(controle.jogar, 'fa-play', 'Tocar');
  const comandos = criar('div', 'comandos');
  comandos.append(controle.jogar, linha.botao, seguir, luz, velocidade, tocarDia, cronica, nevoa);
  controle.raiz.replaceChildren(relogio, linha.raiz, comandos, regua);
  barra.append(controle.raiz);
  // Estandarte: o acontecimento da hora, no alto do mapa, com o anterior e o próximo dos lados.
  const estandarte = criar('div', 'estandarte'), textoAgora = criar('div', 'texto-agora');
  estandarte.hidden = true;
  estandarte.append(anterior, textoAgora, seguinte);
  // Modos da mesa: cada um mostra só o que serve a ele. Viagem é o mapa; Investigação abre o Mural e as pistas; Leitura, o
  // diário; Mesa (só o mestre), o painel da sessão. Quem abre e fecha os painéis é o módulo: aqui só se pede e se acompanha.
  const MODOS = [['viagem', 'Viagem', 'fa-route'], ['investigacao', 'Investigação', 'fa-magnifying-glass'], ['leitura', 'Leitura', 'fa-book-open'],
    ...(mestre ? [['mesa', 'Mesa', 'fa-dice-d20']] : [])];
  const modos = criar('nav', 'modos');
  modos.setAttribute('aria-label', 'Modo da mesa');
  modos.hidden = true;
  const botoesModo = new Map(MODOS.map(([id, nome, ic]) => {
    const b = criar('button', 'modo'); b.type = 'button'; b.title = nome; b.dataset.modo = id;
    b.append(icone(ic), criar('span', 'nome-modo', nome));
    b.onclick = () => raiz.dispatchEvent(new CustomEvent('atlas:pedir-modo', {detail:{modo:id}}));
    modos.append(b);
    return [id, b];
  }));
  const definirModo = modo => {
    quadro.dataset.modo = modo;
    for (const [id, b] of botoesModo) b.setAttribute('aria-pressed', String(id === modo));
  };
  const sinal = new AbortController();
  raiz.addEventListener('atlas:modo', e => definirModo(e.detail?.modo ?? 'viagem'), {signal:sinal.signal});
  // Densidade: Imersivo deixa o mapa quase limpo (o estandarte se recolhe depois de cada cena, os comandos ficam só com
  // o ícone); Normal é o meio; Completo mostra também o resumo da cena e os avisos ficam mais tempo.
  const DENSIDADES = [['imersivo', 'Imersivo', 'fa-eye-low-vision'], ['normal', 'Normal', 'fa-sliders'], ['completo', 'Completo', 'fa-list']];
  const densidadeBotao = criar('button', 'modo densidade'); densidadeBotao.type = 'button';
  const definirDensidade = (id, gravar = true) => {
    const [, nome, ic] = DENSIDADES.find(d => d[0] === id) ?? DENSIDADES[1];
    quadro.dataset.densidade = id;
    densidadeBotao.replaceChildren(icone(ic), criar('span', 'nome-modo', nome));
    densidadeBotao.title = 'Densidade da tela: ' + nome + '. Clique para trocar';
    if (gravar) preferencias?.gravar({...(preferencias.ler() ?? {}), densidade:id});
    if (id !== 'imersivo') estandarte.classList.remove('recolhido');
  };
  densidadeBotao.onclick = () => {
    const i = DENSIDADES.findIndex(d => d[0] === quadro.dataset.densidade);
    definirDensidade(DENSIDADES[(i + 1) % DENSIDADES.length][0]);
  };
  modos.append(densidadeBotao);
  // Retratos do grupo, à esquerda: seguir, mostrar ou ocultar, memorial de quem caiu e o diário de descobertas.
  const retratos = criar('div', 'retratos');
  retratos.hidden = true;
  const listaRetratos = criar('div', 'lista-retratos'), descobertasNo = criar('div', 'descobertas');
  retratos.append(listaRetratos, descobertasNo);
  // Avisos de descoberta e as cartas (crônica do capítulo, memorial) que se abrem sobre o mapa.
  const avisos = criar('div', 'avisos');
  avisos.setAttribute('aria-live', 'polite');
  const carta = criar('div', 'carta-jornada');
  carta.hidden = true;
  const mudarJogar = () => { const sim = controle.tocando(); rotular(controle.jogar, sim ? 'fa-pause' : 'fa-play', sim ? 'Pausar' : 'Tocar'); };
  new MutationObserver(mudarJogar).observe(controle.jogar, {attributes:true, attributeFilter:['title']});
  const saltar = sentido => {
    const alvo = linha.vizinho(sentido, false);
    if (alvo === null) return;
    controle.parar();
    irPara(alvo, true);
  };
  anterior.onclick = () => saltar(-1);
  seguinte.onclick = () => saltar(1);
  // Ir até um minuto: perto, os pinos andam até lá em meio segundo; longe (mais de seis horas), vão direto.
  const semMovimento = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let animacao = 0;
  function irPara(alvo, suave) {
    cancelAnimationFrame(animacao);
    const m = visao?.mapa;
    if (!m) return;
    alvo = Math.min(m.fim, Math.max(m.inicio, alvo));
    const definirTempo = t => { tempo = t; regua.value = t; desenharTempo(); };
    if (!suave || semMovimento() || Math.abs(alvo - tempo) > 360) { definirTempo(alvo); return; }
    const de = tempo, inicio = performance.now();
    const passo = instante => {
      const k = Math.min(1, (instante - inicio) / 520);
      definirTempo(de + (alvo - de) * (1 - (1 - k) ** 3));
      if (k < 1) animacao = requestAnimationFrame(passo);
    };
    animacao = requestAnimationFrame(passo);
  }
  // A noite sobre o mapa: um véu azul-escuro, mais forte de madrugada.
  const noite = criar('div', 'noite-mapa');
  noite.setAttribute('aria-hidden', 'true');
  const escurecer = () => {
    const ligada = luz.getAttribute('aria-pressed') === 'true' && Boolean(visao?.mapa);
    noite.style.opacity = ligada ? String(.5 * escuridao(tempo)) : '0';
  };
  quadro.append(barra, estandarte, retratos, avisos, carta, modos);
  definirModo('viagem');
  definirDensidade(preferencias?.ler()?.densidade ?? 'normal', false);
  // A altura da barra presa embaixo vai para o quadro, para a escala, a legenda e os créditos ficarem acima dela.
  const medirBarra = new ResizeObserver(() => quadro.style.setProperty('--altura-barra', (barra.hidden ? 0 : barra.offsetHeight) + 'px'));
  medirBarra.observe(barra);
  (mapa.getCanvasContainer?.() ?? quadro).append(noite);
  const popup = criar('div', 'ficha-info'); popup.hidden = true; quadro.append(popup);
  const dicaMapa = criar('div', 'dica-mapa'); dicaMapa.hidden = true; dicaMapa.setAttribute('aria-hidden', 'true'); quadro.append(dicaMapa);
  // Legenda visual: um quadro com a arte de cada coisa que o mapa desenha.
  const botaoLegenda = criar('button', 'botao-legenda'); botaoLegenda.type = 'button';
  botaoLegenda.innerHTML = icones.legenda; botaoLegenda.append(criar('span', '', 'Legenda'));
  botaoLegenda.setAttribute('aria-expanded', 'false'); botaoLegenda.hidden = true;
  const quadroLegenda = criar('div', 'legenda-mapa'); quadroLegenda.hidden = true;
  botaoLegenda.onclick = () => { montarLegenda(); quadroLegenda.hidden = !quadroLegenda.hidden; botaoLegenda.setAttribute('aria-expanded', String(!quadroLegenda.hidden)); };
  quadro.append(botaoLegenda, quadroLegenda);
  // A legenda traz todas as opções do mapa, agrupadas; os desenhos só são feitos na primeira vez que ela abre.
  let legendaPronta = false;
  function montarLegenda() {
    if (legendaPronta) return;
    legendaPronta = true;
    const camadas = estiloDeToril('').layers;
    quadroLegenda.replaceChildren(criar('b', 'titulo-legenda', 'Legenda'));
    for (const {grupo, itens} of simbolos) {
      const bloco = criar('section', 'grupo-legenda'), lista = criar('div', 'simbolos');
      for (const [chave, nome] of itens) {
        const item = criar('div', 'simbolo'), arte = criar('span', 'arte');
        arte.innerHTML = desenhoDoSimbolo(chave, camadas);
        item.append(arte, criar('span', '', nome));
        lista.append(item);
      }
      bloco.append(criar('h4', '', grupo), lista);
      quadroLegenda.append(bloco);
    }
  }
  function desenharLegenda() {
    botaoLegenda.hidden = !visao?.mapa;
    if (!visao?.mapa) { quadroLegenda.hidden = true; botaoLegenda.setAttribute('aria-expanded', 'false'); }
  }

  let visao = null, tempo = 0, ocultos = new Set();
  let posicoes = null, aberto = null, fechar = 0, quadroPinos = 0;
  // eventos em ordem de minuto; trechosDe: os trechos de cada personagem, para o rastro curto; antes: o tempo anterior,
  // para saber quais acontecimentos o tempo acabou de cruzar.
  let eventos = [], trechosDe = new Map(), antes = null, pulso = 0, ultimaCamera = 0;
  // codice: o diário de quem consulta, para a crônica e as descobertas; marcos: primeiras vezes, quedas e fins de capítulo;
  // alvoSeguido: o personagem cujo retrato a câmera segue (nenhum: o grupo).
  let codice = null, marcos = [], capituloVisto = null, alvoSeguido = null;
  const alvos = ['silhuetas-vila', 'terrenos-vila', 'clareiras-vila'];
  // O mestre abre com tudo à vista; a névoa das terras não percorridas é uma escolha dele.
  let pronto = false, todas = [], contagem = -1, pendente = null, semNevoa = !!mestre;

  function preparar() {
    if (pronto) return;
    pronto = true;
    for (const camada of ['marcos', 'grupo-pontos', ...alvos]) {
      mapa.on('mouseenter', camada, () => { mapa.getCanvas().style.cursor = 'pointer'; });
      mapa.on('mouseleave', camada, () => { mapa.getCanvas().style.cursor = ''; dicaMapa.hidden = true; });
    }
    // Sob o mouse, o nome do pino (de longe os pinos da campanha não mostram o nome) ou de quem está no grupo.
    for (const camada of ['marcos', 'grupo-pontos']) mapa.on('mousemove', camada, evento => {
      const p = evento.features?.[0]?.properties;
      if (!p?.nome) return;
      dicaMapa.textContent = p.nome;
      dicaMapa.style.left = evento.point.x + 'px'; dicaMapa.style.top = evento.point.y + 'px';
      dicaMapa.hidden = false;
    });
    // Pino do grupo: abre em leque sob o mouse e fecha quando o mouse se afasta; aproximar o mapa abre todos.
    mapa.on('mousemove', 'grupo-pontos', evento => {
      const chave = evento.features?.[0]?.properties?.chave;
      if (chave && chave !== aberto) { aberto = chave; desenharPinos(); }
    });
    mapa.on('mousemove', evento => {
      if (!aberto || mapa.queryRenderedFeatures(evento.point, {layers:['grupo-pontos']}).length) return;
      clearTimeout(fechar); fechar = setTimeout(() => { aberto = null; desenharPinos(); }, 600);
    });
    mapa.on('zoom', () => { if (posicoes && !quadroPinos) quadroPinos = requestAnimationFrame(() => { quadroPinos = 0; desenharPinos(); }); });
    mapa.on('click', evento => {
      if (!visao?.mapa || !raiz.querySelector('.regua').hidden) return;
      const camadas = ['grupo-pontos', 'marcos', ...alvos].filter(id => mapa.getLayer(id));
      // De longe os pinos de lugar da campanha não estão à vista: o clique não os pega.
      const longe = mapa.getZoom() < ZOOM_DOS_LUGARES;
      const [alvo] = mapa.queryRenderedFeatures(evento.point, {layers: camadas}).filter(f => !(longe && f.layer.id === 'marcos' && f.properties.campanha));
      if (!alvo) { popup.hidden = true; return; }
      detalhar(alvo.properties, alvo.layer.id);
    });
  }

  function detalhar(p, camada) {
    popup.replaceChildren();
    if (camada === 'grupo-pontos') {
      popup.append(criar('b', '', p.nome), criar('p', '', p.estado));
    } else {
      popup.append(criar('b', '', p.nome));
      if (mestre && rotuloQualidade[p.qualidade]) popup.append(criar('small', '', rotuloQualidade[p.qualidade]));
      if (p.registro_id) aoAbrir?.(p.registro_id, p.nome);
    }
    popup.hidden = false;
  }

  // O cenário (copas, colinas, cercas, fazendas) só aparece depois que os personagens passam perto dele.
  function aplicarCenario(forcar = false) {
    const visiveis = todas.filter(f => semNevoa || f.properties.q <= tempo);
    if (!forcar && visiveis.length === contagem) return;
    contagem = visiveis.length;
    atualizarFeicoes(mapa, 'vila', colecao(visiveis));
  }
  function agendarCenario() {
    if (pendente) return;
    pendente = setTimeout(() => { pendente = null; aplicarCenario(); }, 120);
  }

  function desenharFixos() {
    const m = visao?.mapa;
    if (m) {
      const itens = itensDoMapa(m), quando = revelacoes(itens, m.trechos, m.visao_pes ?? 700, raio);
      const porItem = new Map(itens.map((entrada, i) => [entrada.item, quando[i]]));
      todas = feicoesDaCampanha(m, raio, entrada => porItem.get(entrada.item)).features;
    } else todas = [];
    aplicarCenario(true);
    chaveLugares = null;
    desenharLugares();
  }
  // Os pinos de lugar acompanham o tempo: aparecem na primeira cena (com névoa) e esmaecem quando ficam para trás.
  let chaveLugares = null;
  function desenharLugares() {
    const m = visao?.mapa;
    if (!m) { atualizarFeicoes(mapa, 'lugares', vazio); return; }
    const estado = lugaresNoTempo(m, tempo, {semNevoa, capitulo:capituloEm(eventos, tempo)});
    const chave = [...estado].map(([id, e]) => id + (e.visto ? 1 : 0) + (e.esmaecido ? 1 : 0)).join();
    if (chave === chaveLugares) return;
    chaveLugares = chave;
    atualizarFeicoes(mapa, 'lugares', colecao(pinosDosLugares(m.pontos, estado).map(p => ({type: 'Feature', geometry: {type: 'Point', coordinates: p.ponto},
      properties: {local:false, campanha:true, id: p.id, nome: p.nome, registro_id: p.registro_id ?? null, qualidade: p.qualidade, base: p.base ?? '',
        esmaecido:p.esmaecido, escondido:p.escondido}}))));
  }

  function desenharTempo() {
    const m = visao?.mapa;
    if (!m) return;
    agendarCenario();
    desenharLugares();
    const data = dataNoTempo(m.dia, tempo);
    const periodo = periodoDoDia(tempo);
    const astroNo = posicaoNoMostrador(tempo), noturno = escuridao(tempo) >= .5;
    ponteiro.setAttribute('x2', String(40 + astroNo.x * 30)); ponteiro.setAttribute('y2', String(40 + astroNo.y * 30));
    astro.setAttribute('cx', String(40 + astroNo.x * 30)); astro.setAttribute('cy', String(40 + astroNo.y * 30));
    mostrador.dataset.periodo = noturno ? 'noite' : 'dia';
    relogio.title = periodo.nome;
    horaGrande.textContent = horaTexto(tempo);
    diaPequeno.textContent = periodo.nome + ' · ' + (data || 'data incerta');
    const capitulo = capituloEm(eventos, tempo);
    capituloNo.textContent = capitulo ? 'Capítulo ' + romano(capitulo) : '';
    if (capitulo !== capituloVisto) { capituloVisto = capitulo; desenharDescobertas(); }
    linha.atualizar(tempo);
    escurecer();
    const ids = Object.keys(m.personagens);
    const rotas = [];
    // Quem anda junto vira uma fita: cada um no seu fio, lado a lado e na ordem fixa dos personagens, sem um cobrir o outro.
    for (const trecho of m.trechos) {
      const grupo = trecho.personagens.filter(id => !ocultos.has(id));
      grupo.forEach(id => {
        const juntos = ids.filter(i => grupo.includes(i));
        const pos = juntos.indexOf(id) - (juntos.length - 1) / 2;
        const props = {cor: m.personagens[id].cor, faixa: pos, ladoALado: juntos.length > 1, id: trecho.id+'/'+id, via: trecho.tipo_via};
        // O percurso da campanha é sempre uma linha contínua: o tipo de via fica só como informação,
        // para as camadas de trilha e fora de via (tracejadas, da aventura solo) não quebrarem a linha.
        const progresso = Math.min(1, Math.max(0, (tempo - trecho.inicio) / Math.max(1, trecho.fim - trecho.inicio)));
        // Só o que já foi andado aparece: o caminho futuro nunca é antecipado.
        if (tempo <= trecho.inicio) return;
        const caminho = tempo >= trecho.fim ? trecho.caminho : ate(trecho.caminho, progresso, raio).andado;
        if (caminho.length > 1) rotas.push({type: 'Feature', geometry: {type: 'LineString', coordinates: caminho}, properties: {...props, classe:'registrada'}});
      });
    }
    atualizarFeicoes(mapa, 'rotas', colecao(rotas));
    const estado = (id, p) => {
      const pj = m.personagens[id];
      if (morreuAte(pj, tempo)) return 'Caiu em ' + pj.morte.local + ', ' + pj.morte.quando;
      if (p.andando) return 'Em marcha · ' + (p.trecho.modo === 'carroca' ? 'carroça' : p.trecho.modo === 'a_pe' ? 'a pé' : p.trecho.modo) + ', ritmo ' + p.trecho.ritmo + ' · ' + distanciaTexto(p.trecho.distancia.valor);
      return p.trecho ? 'Parado desde ' + horaTexto(p.trecho.fim) : 'Ainda não partiu';
    };
    posicoes = new Map([...posicoesEm(m.trechos.filter(t => !t.personagens.every(id => ocultos.has(id))), tempo, raio)]
      .filter(([id]) => !ocultos.has(id)).map(([id, p]) => [id, {ponto:p.ponto, estado:estado(id, p)}]));
    desenharPinos();
    desenharRastro();
    acompanhar();
    // O pino do lugar de um acontecimento que o tempo acabou de cruzar pulsa por um instante; andando para a frente sem
    // grandes saltos, a primeira vez num lugar e a queda de alguém viram avisos, e o fim de um capítulo abre a crônica.
    if (antes !== null && antes !== tempo) {
      const [de, ate] = antes < tempo ? [antes, tempo] : [tempo, antes];
      const cruzados_ = eventos.filter(e => e.minuto > de && e.minuto <= ate);
      if (cruzados_.length && cruzados_.length <= 3) pulsar(antes < tempo ? cruzados_.at(-1) : cruzados_[0]);
      if (tempo > antes && tempo - antes <= SALTO_DOS_AVISOS) anunciar(cruzados(marcos, antes, tempo));
    }
    antes = tempo;
    for (const item of listaRetratos.querySelectorAll('.retrato')) marcarRetrato(item);
    const ultimo = eventos.filter(e => e.minuto <= tempo + .01).pop();
    if (ultimo !== textoAgora.evento || !textoAgora.childNodes.length) {
      textoAgora.evento = ultimo;
      textoAgora.replaceChildren();
      if (ultimo) textoAgora.append(criar('b', '', ultimo.titulo), criar('small', '', horaTexto(ultimo.minuto) + (ultimo.local ? ' · ' + ultimo.local.split(',')[0] : '')),
        ...(ultimo.resumo ? [criar('p', 'resumo-agora', ultimo.resumo)] : []));
      else textoAgora.append(criar('b', '', 'A jornada ainda não começou'));
      textoAgora.title = ultimo?.resumo ?? '';
      mostrarEstandarte();
    }
    anterior.disabled = linha.vizinho(-1, false) === null;
    seguinte.disabled = linha.vizinho(1, false) === null;
  }

  // Rastro curto: os últimos 45 minutos de cada personagem visível, cada vez mais forte até o pino.
  const PEDACOS = 8, RASTRO = 45;
  function desenharRastro() {
    const m = visao?.mapa, feicoes = [];
    for (const [id, lista] of trechosDe) {
      if (ocultos.has(id) || morreuAte(m.personagens[id], tempo)) continue;
      // Cada pedaço da cauda segue o percurso de verdade, com as esquinas, e esmaece do mais antigo ao mais novo.
      const minuto = k => Math.max(m.inicio, tempo - RASTRO + k * RASTRO / PEDACOS);
      for (let k = 0; k < PEDACOS; k++) {
        const caminho = caminhoEntre(lista, minuto(k), minuto(k + 1), raio);
        if (caminho.length > 1)
          feicoes.push({type:'Feature', geometry:{type:'LineString', coordinates:caminho}, properties:{id, classe:'rastro' + k, cor:m.personagens[id].cor, alfa:(k + 1) / PEDACOS * .75}});
      }
    }
    atualizarFeicoes(mapa, 'rastro', colecao(feicoes));
  }

  // Onde aconteceu: o pino do lugar, ou, sem pino, o meio de quem estava lá naquele momento.
  function lugarDo(e) {
    const m = visao?.mapa, pino = e.ponto && m.pontos.find(p => p.id === e.ponto);
    if (pino) return pino.ponto;
    const quem = (e.quem ?? []).map(id => posicoesEm(trechosDe.get(id) ?? [], e.minuto, raio).get(id)?.ponto).filter(Boolean);
    return quem.length ? [0, 1].map(i => quem.reduce((s, p) => s + p[i], 0) / quem.length) : null;
  }
  function pulsar(e) {
    const centro = lugarDo(e);
    cancelAnimationFrame(pulso);
    if (!centro || semMovimento()) return;
    const inicio = performance.now();
    const quadro = agora => {
      const k = Math.min(1, (agora - inicio) / 1200);
      atualizarFeicoes(mapa, 'pulso', k < 1 ? colecao([{type:'Feature', geometry:{type:'Point', coordinates:centro}, properties:{id:'pulso', r:8 + 30 * k, alfa:.9 * (1 - k)}}]) : vazio);
      if (k < 1) pulso = requestAnimationFrame(quadro);
    };
    pulso = requestAnimationFrame(quadro);
  }

  // Câmera que acompanha: os personagens à vista ficam sempre no centro do mapa visível e o zoom é de quem joga. Ao ligar,
  // aproxima até a escala da vila se o mapa estiver longe; depois só recentra (no máximo três vezes por segundo).
  // A roda e o gesto de pinça aproximam em torno do centro, para o grupo não sair do meio da tela.
  const ZOOM_AO_SEGUIR = 15.5;
  const seguindo = () => seguir.getAttribute('aria-pressed') === 'true';
  function definirSeguir(sim) {
    if (!sim) alvoSeguido = null;
    seguir.setAttribute('aria-pressed', String(sim && alvoSeguido === null));
    for (const item of listaRetratos.querySelectorAll('.retrato')) marcarRetrato(item);
    const opcoes = sim ? {around:'center'} : undefined;
    mapa.scrollZoom.disable(); mapa.scrollZoom.enable(opcoes);
    mapa.touchZoomRotate.disable(); mapa.touchZoomRotate.enable(opcoes); mapa.touchZoomRotate.disableRotation();
    if (sim) acompanhar(true, true);
  }
  function acompanhar(agoraMesmo = false, ligando = false) {
    if (!seguindo() || !posicoes?.size) return;
    const instante = performance.now();
    if (!agoraMesmo && instante - ultimaCamera < 350) return;
    ultimaCamera = instante;
    const alvo = alvoSeguido && posicoes.has(alvoSeguido) ? new Map([[alvoSeguido, posicoes.get(alvoSeguido)]]) : posicoes;
    const centro = centroDoGrupo(alvo, visao?.mapa?.personagens, tempo);
    if (!centro) return;
    // O centro é o da parte do mapa que a barra do tempo e os retratos não cobrem.
    mapa.easeTo({center:centro, offset:deslocamentoLivre(), ...(ligando ? {zoom:Math.max(mapa.getZoom(), ZOOM_AO_SEGUIR), duration:700} : {duration:300})});
  }

  // Ir até um personagem: o mapa voa até ele no zoom da vila, com as construções em volta, no centro da parte livre.
  const ZOOM_DE_PERTO = 17;
  function irAte(id) {
    if (ocultos.delete(id)) { filtrarLinha(); desenharTempo(); }
    if (seguindo()) definirSeguir(false);
    const pos = posicoes?.get(id);
    if (!pos) return;
    const centro = centroDoGrupo(new Map([[id, pos]]), visao?.mapa?.personagens, tempo);
    if (!centro) return;
    mapa.flyTo({center:centro, offset:deslocamentoLivre(), zoom:Math.max(mapa.getZoom(), ZOOM_DE_PERTO), duration:1100, essential:true});
  }
  function deslocamentoLivre() {
    const caixa = quadro.getBoundingClientRect();
    const embaixo = Math.max(0, caixa.bottom - barra.getBoundingClientRect().top);
    const esquerda = retratos.hidden ? 0 : Math.max(0, retratos.getBoundingClientRect().right - caixa.left);
    return [esquerda / 2, -embaixo / 2];
  }

  function desenharPinos() {
    const m = visao?.mapa;
    atualizarFeicoes(mapa, 'personagens', m && posicoes
      ? colecao(pinosDosPersonagens(posicoes, m.personagens, {minuto:tempo, zoom:mapa.getZoom(), raio, aberto})) : vazio);
  }

  // Retratos: o rosto da ficha (quando o Foundry o tem) com a moldura na cor do personagem. Clicar segue o personagem;
  // o olho mostra ou oculta; depois da queda, o retrato fica em sépia e abre o memorial. O retrato não abre a ficha.
  function retratar() {
    listaRetratos.replaceChildren();
    const m = visao?.mapa;
    if (!m) return;
    for (const [id, p] of Object.entries(m.personagens)) {
      const item = criar('div', 'retrato');
      item.dataset.pj = id;
      item.style.setProperty('--cor', p.cor);
      const rosto = criar('button', 'rosto'); rosto.type = 'button';
      const img = retratoDe?.(p.nome);
      if (img && !/mystery-man/.test(img)) { const foto = criar('img'); foto.src = img; foto.alt = ''; rosto.append(foto); }
      else rosto.append(criar('span', 'inicial', p.nome.trim()[0]));
      // Um clique segue (ou abre o memorial); dois cliques vão até o personagem, de perto. O clique espera um instante
      // para não seguir e logo desligar quando são dois.
      let espera = 0;
      rosto.onclick = () => {
        clearTimeout(espera);
        espera = setTimeout(() => {
          if (morreuAte(p, tempo)) { abrirMemorial(id); return; }
          const mesmo = seguindo() && alvoSeguido === id;
          alvoSeguido = mesmo ? null : id;
          if (mesmo) definirSeguir(false); else { ocultos.delete(id); definirSeguir(true); }
        }, 260);
      };
      rosto.ondblclick = () => { clearTimeout(espera); irAte(id); };
      const nome = criar('div', 'nome-retrato');
      nome.append(criar('b', '', p.nome.split(' ')[0]), criar('small', 'estado-retrato'));
      const olho = criar('button', 'olho'); olho.type = 'button';
      olho.onclick = () => { ocultos.has(id) ? ocultos.delete(id) : ocultos.add(id); filtrarLinha(); desenharTempo(); };
      item.append(rosto, nome, olho);
      listaRetratos.append(item);
      marcarRetrato(item);
    }
  }
  function marcarRetrato(item) {
    const id = item.dataset.pj, p = visao?.mapa?.personagens?.[id];
    if (!p) return;
    const morto = morreuAte(p, tempo), oculto = ocultos.has(id), seguido = seguindo() && (alvoSeguido === id || (alvoSeguido === null && !oculto && !morto));
    item.classList.toggle('caido', morto); item.classList.toggle('oculto', oculto); item.classList.toggle('seguido', seguido);
    item.querySelector('b').textContent = (morto ? '† ' : '') + p.nome.split(' ')[0];
    item.querySelector('.estado-retrato').textContent = morto ? 'Memorial' : oculto ? 'Oculto' : seguido ? 'Seguindo' : '';
    const rosto = item.querySelector('.rosto');
    rosto.title = (morto ? p.nome + ' caiu em ' + p.morte.local + ', ' + p.morte.quando + '. Abrir o memorial' : 'Seguir ' + p.nome)
      + ' (dois cliques: ir até ' + p.nome.split(' ')[0] + ')';
    rosto.setAttribute('aria-label', rosto.title);
    const olho = item.querySelector('.olho');
    olho.replaceChildren(icone(oculto ? 'fa-eye-slash' : 'fa-eye'));
    olho.title = (oculto ? 'Mostrar ' : 'Ocultar ') + p.nome; olho.setAttribute('aria-label', olho.title);
  }

  // Diário de descobertas: o que quem consulta já conhecia até o capítulo em que o tempo está.
  function desenharDescobertas() {
    descobertasNo.replaceChildren();
    if (!codice || !capituloVisto) return;
    const d = descobertasAte(codice, capituloVisto);
    descobertasNo.append(criar('small', 'titulo-descobertas', 'Descobertas'));
    for (const [n, rotulo, ic] of [[d.lugares, 'lugares', 'fa-location-dot'], [d.rostos, 'rostos', 'fa-user'], [d.pistas, 'pistas', 'fa-magnifying-glass'], [d.escritos, 'escritos', 'fa-feather']]) {
      const item = criar('span', 'contador'); item.title = n + ' ' + rotulo;
      item.append(icone(ic), criar('b', '', String(n)), criar('small', '', rotulo));
      descobertasNo.append(item);
    }
  }

  // Avisos: a primeira vez num lugar e a queda de alguém; o fim de um capítulo abre a crônica (e pausa, se estava tocando).
  const SALTO_DOS_AVISOS = 240;
  // Os marcos que chegam juntos (ou em menos de um segundo) viram um selo só, que se abre em lista ao clicar.
  let fila = [], adiadoAvisos = 0;
  function anunciar(lista) {
    if (!lista.length) return;
    fila.push(...lista);
    clearTimeout(adiadoAvisos);
    adiadoAvisos = setTimeout(soltarAvisos, 700);
  }
  const avisoDe = marco => marco.tipo === 'lugar' ? ['fa-location-dot', 'Novo lugar: ' + marco.texto, null]
    : ['fa-cross', marco.texto + ' tombou', () => abrirMemorial(marco.personagem)];
  function soltarAvisos() {
    const {capitulos, grupo, sozinho} = agruparAvisos(fila);
    fila = [];
    if (sozinho) avisar(...avisoDe(sozinho));
    if (grupo.length) {
      const aviso = avisar('fa-star', grupo.length + ' novidades', () => {}, 'agrupado');
      const lista = criar('ul', 'lista-aviso'); lista.hidden = true;
      for (const marco of grupo) {
        const [ic, texto, aoClicar] = avisoDe(marco), item = criar('li', '');
        item.append(icone(ic), criar('span', '', texto));
        if (aoClicar) { item.classList.add('clicavel'); item.onclick = e => { e.stopPropagation(); aoClicar(); }; }
        lista.append(item);
      }
      aviso.append(lista);
      aviso.onclick = () => { lista.hidden = !lista.hidden; aviso.classList.toggle('aberto', !lista.hidden); };
    }
    for (const marco of capitulos.slice(-1)) {
      if (controle.tocando()) { controle.parar(); abrirCronica(marco.capitulo, true); }
      else avisar('fa-scroll', 'Fim do capítulo ' + romano(marco.capitulo), () => abrirCronica(marco.capitulo));
    }
  }
  function avisar(ic, texto, aoClicar = null, classe = '') {
    const aviso = criar(aoClicar ? 'button' : 'div', 'aviso' + (classe ? ' ' + classe : ''));
    if (aoClicar) { aviso.type = 'button'; aviso.onclick = () => { aviso.remove(); aoClicar(); }; }
    aviso.append(icone(ic), criar('span', '', texto));
    avisos.append(aviso);
    while (avisos.children.length > 4) avisos.firstChild.remove();
    // Um selo aberto não some enquanto o mouse está nele; no Completo os avisos ficam o dobro do tempo.
    const fica = quadro.dataset.densidade === 'completo' ? 8400 : 4200;
    const sair = () => { if (aviso.matches(':hover') || aviso.classList.contains('aberto')) { setTimeout(sair, 1500); return; }
      aviso.classList.add('saindo'); setTimeout(() => aviso.remove(), 600); };
    setTimeout(sair, fica);
    return aviso;
  }
  // No Imersivo o estandarte aparece a cada cena nova e se recolhe depois de alguns segundos; passar o mouse o traz de volta.
  let adiadoEstandarte = 0;
  function mostrarEstandarte() {
    estandarte.classList.remove('recolhido');
    clearTimeout(adiadoEstandarte);
    if (quadro.dataset.densidade === 'imersivo') adiadoEstandarte = setTimeout(() => { if (!estandarte.matches(':hover')) estandarte.classList.add('recolhido'); }, 6000);
  }
  estandarte.addEventListener('mouseenter', () => estandarte.classList.remove('recolhido'));
  estandarte.addEventListener('mouseleave', () => mostrarEstandarte());

  // Cartas sobre o mapa: a crônica de um capítulo e o memorial de quem caiu.
  function abrirCarta(conteudo, aoFechar = null) {
    const fechar = criar('button', 'fechar-carta'); fechar.type = 'button';
    fechar.title = 'Fechar'; fechar.setAttribute('aria-label', 'Fechar'); fechar.append(icone('fa-xmark'));
    const sair = () => { carta.hidden = true; carta.replaceChildren(); aoFechar?.(); };
    fechar.onclick = sair;
    carta.replaceChildren(fechar, ...conteudo);
    carta.querySelector('.continuar')?.addEventListener('click', sair);
    carta.hidden = false;
  }
  function abrirCronica(capitulo, retomar = false) {
    if (!codice || !capitulo) return;
    const c = capituloVivido(codice, visao, capitulo);
    if (!c) return;
    const quem = visao.tipo === 'mestre' ? 'Tudo o que se passou' : 'Como ' + visao.nome.split(' ')[0] + ' viveu';
    const datas = [...new Set(c.vividos.map(v => dataNoTempo(visao.mapa.dia, v.minuto)).filter(Boolean))];
    const cabeca = criar('div', 'cabeca-carta');
    cabeca.append(criar('small', '', 'Capítulo ' + romano(capitulo)), criar('h3', '', quem), criar('small', '', datas.length > 1 ? datas[0] + ' a ' + datas.at(-1) : (datas[0] ?? '')));
    const numeros = criar('div', 'numeros-carta');
    for (const [n, rotulo] of [[c.contagem.lugares, 'lugares'], [c.contagem.rostos, 'rostos'], [c.contagem.pistas, 'pistas'], [c.contagem.escritos, 'escritos']]) {
      const caixa = criar('div', 'numero-carta'); caixa.append(criar('b', '', String(n)), criar('small', '', rotulo)); numeros.append(caixa);
    }
    const momentos = criar('ol', 'momentos');
    for (const v of c.vividos) {
      const item = criar('li'), ir = criar('button', 'momento'); ir.type = 'button';
      ir.title = v.resumo || v.titulo;
      ir.append(criar('small', '', v.hora), criar('span', '', v.titulo));
      ir.onclick = () => { controle.parar(); irPara(v.minuto, true); };
      item.append(ir); momentos.append(item);
    }
    const missoes = criar('p', 'missoes-carta', 'Missões: ' + (c.missoes.novas === 1 ? '1 nova' : c.missoes.novas + ' novas') + ' · ' + (c.missoes.abertas === 1 ? '1 aberta' : c.missoes.abertas + ' abertas'));
    const continuar = criar('button', 'continuar', retomar ? 'Continuar a jornada' : 'Fechar'); continuar.type = 'button';
    abrirCarta([cabeca, numeros, criar('small', 'rotulo-carta', 'Momentos'), momentos, missoes, continuar], retomar ? () => controle.jogar.click() : null);
    carta.dataset.tipo = 'cronica';
  }
  function abrirMemorial(id) {
    const p = visao?.mapa?.personagens?.[id];
    if (!p?.morte) return;
    const heroi = (visao.herois ?? []).find(h => h.id === id || normalizar(h.nome) === normalizar(p.nome));
    const cabeca = criar('div', 'cabeca-carta memorial');
    const rosto = criar('span', 'rosto-memorial'); rosto.style.setProperty('--cor', p.cor);
    const img = retratoDe?.(p.nome);
    if (img && !/mystery-man/.test(img)) { const foto = criar('img'); foto.src = img; foto.alt = ''; rosto.append(foto); } else rosto.append(criar('span', 'inicial', p.nome.trim()[0]));
    cabeca.append(rosto, criar('h3', '', '† ' + p.nome), criar('small', '', 'Caiu em ' + p.morte.local + ' · ' + p.morte.quando));
    const corpo = [cabeca];
    if (heroi?.morte?.palavras) corpo.push(criar('blockquote', 'palavras', '“' + heroi.morte.palavras + '”'));
    if (heroi?.morte?.evento) corpo.push(criar('p', 'momento-memorial', heroi.morte.evento));
    const ver = criar('button', 'momento'); ver.type = 'button';
    ver.append(icone('fa-location-dot'), criar('span', '', 'Ver onde caiu'));
    ver.onclick = () => { controle.parar(); irPara(p.morte.minuto, true); };
    const continuar = criar('button', 'continuar', 'Fechar'); continuar.type = 'button';
    corpo.push(ver, continuar);
    abrirCarta(corpo);
    carta.dataset.tipo = 'memorial';
  }

  // Com alguém oculto, a linha do tempo deixa fortes só os acontecimentos de quem está à vista.
  const filtrarLinha = () => linha.filtrar(ocultos.size ? new Set(Object.keys(visao?.mapa?.personagens ?? {}).filter(id => !ocultos.has(id))) : null);
  regua.addEventListener('input', () => { cancelAnimationFrame(animacao); tempo = Number(regua.value); desenharTempo(); });
  // Arrastar o mapa com a mão desliga a câmera que acompanha.
  mapa.on('dragstart', evento => { if (evento.originalEvent && seguindo()) definirSeguir(false); });
  // Depois de aproximar ou afastar (clique duplo, botões), o grupo volta ao centro.
  mapa.on('zoomend', evento => { if (evento.originalEvent && seguindo()) acompanhar(true); });

  return {
    definir(nova, voar = true) {
      controle.parar();
      const manter = visao && !voar && nova?.diario===visao.diario;
      if (!manter) { ocultos.clear(); semNevoa=!!mestre; }
      visao = nova;
      cancelAnimationFrame(animacao);
      antes = null;
      eventos = [...(nova?.mapa?.eventos ?? [])].sort((a, b) => a.minuto - b.minuto);
      marcos = marcosDaJornada(nova?.mapa);
      codice = nova?.registros ? montarCodice(nova.registros, {ateEpisodio:nova.ate_episodio}) : null;
      capituloVisto = null; carta.hidden = true;
      if (!manter) alvoSeguido = null;
      trechosDe = new Map(Object.keys(nova?.mapa?.personagens ?? {}).map(id => [id, nova.mapa.trechos.filter(t => t.personagens.includes(id))]));
      preparar();
      desenharFixos();
      const m = visao?.mapa;
      barra.hidden = !m;
      popup.hidden = true;
      if (!m) {
        posicoes = null;
        atualizarFeicoes(mapa,'personagens',vazio);
        atualizarFeicoes(mapa,'rotas',vazio);
        atualizarFeicoes(mapa,'rastro',vazio);
        linha.definir(null);
        escurecer();
        listaRetratos.replaceChildren(); descobertasNo.replaceChildren();
        retratos.hidden = estandarte.hidden = modos.hidden = true; carta.hidden = true;
        desenharLegenda();
        return;
      }
      regua.min = m.inicio; regua.max = m.fim; tempo = manter ? Math.min(m.fim,Math.max(m.inicio,tempo)) : m.fim; regua.value = tempo;
      aberto = null;
      linha.definir(m); filtrarLinha();
      retratos.hidden = estandarte.hidden = modos.hidden = false;
      nevoa.setAttribute('aria-pressed', String(!semNevoa));
      retratar(); desenharTempo(); desenharLegenda();
      if (voar && m.pontos.length) {
        const pts = m.pontos.map(p => p.ponto);
        const lons = pts.map(p => p[0]), lats = pts.map(p => p[1]);
        mapa.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], {padding: 80, maxZoom: 15, duration: 600});
      }
    },
    focar(registro, nome) {
      const candidatos = (visao?.mapa?.pontos ?? []).filter(x => x.registro_id === registro || x.pertence_a === registro);
      if (!candidatos.length) return false;
      // Centra no conjunto dos pontos do lugar; o diário ocupa a esquerda, então o alvo vai um pouco à direita.
      const centro = [0, 1].map(i => candidatos.reduce((s, x) => s + x.ponto[i], 0) / candidatos.length);
      mapa.flyTo({center: centro, zoom: Math.max(mapa.getZoom(), 16), duration: 900, offset: [raiz.querySelector('.codice') ? 200 : 0, 0]});
      popup.replaceChildren(criar('b', '', nome ?? candidatos[0].nome));
      popup.hidden = false;
      return true;
    },
    liberar() { controle.liberar(); cancelAnimationFrame(animacao); cancelAnimationFrame(pulso); noite.remove(); clearTimeout(pendente); clearTimeout(fechar); clearTimeout(adiadoAvisos); clearTimeout(adiadoEstandarte); modos.remove(); sinal.abort(); cancelAnimationFrame(quadroPinos); medirBarra.disconnect(); quadro.style.removeProperty('--altura-barra'); barra.remove(); estandarte.remove(); retratos.remove(); avisos.remove(); carta.remove(); popup.remove(); dicaMapa.remove(); botaoLegenda.remove(); quadroLegenda.remove(); }
  };
}
