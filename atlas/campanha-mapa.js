import { atualizarFeicoes } from './camadas.js';
import { pinosDosPersonagens, morreuAte, centroDoGrupo } from './pinos.js';
import { controleDeTempo, periodoDoDia, escuridao } from './tempo.js';
import { linhaDoTempo } from './linha-do-tempo.js';
// Camadas da campanha sobre o mapa de Toril: edificações, pastos, árvores, rotas por personagem,
// fichas que se movem pela barra de tempo e pontos clicáveis que abrem o registro do local.
import { ate, posicoesEm, horaTexto, distanciaTexto, revelacoes } from './trajetos.js';
import { dataNoTempo } from './harptos.js';
import { feicoesDaCampanha, itensDoMapa } from './arte.js';
import { simbolos, desenhoDoSimbolo } from './legenda.js';
import { estiloDeToril } from './estilo.js';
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

export function montarCampanha(raiz, mapa, {raio, aoAbrir, mestre=false}) {
  const quadro = raiz.querySelector('.quadro');
  const barra = criar('div', 'linha-tempo');
  barra.hidden = true;
  const controle = controleDeTempo({rotulo: 'Hora do dia', suave: true});
  const {faixa: regua} = controle;
  // A régua nativa guarda o valor e serve aos leitores de tela; a pessoa usa a linha do tempo em duas faixas.
  regua.classList.add('regua-oculta');
  regua.tabIndex = -1;
  // Ampulheta: período do dia e hora em destaque, controles juntos, linha do tempo e fichas dos personagens.
  const icone = classe => { const i = criar('i', 'fa-solid '+classe); i.setAttribute('aria-hidden','true'); return i; };
  const botaoDe = (classe, titulo, ic) => { const b = criar('button', 'salto ' + classe); b.type = 'button'; b.title = titulo; b.setAttribute('aria-label', titulo); b.append(icone(ic)); return b; };
  const ceu = criar('span', 'ceu');
  const quando = criar('div', 'quando');
  const horaGrande = criar('b', 'hora-grande'), diaPequeno = criar('small', 'dia-pequeno');
  quando.append(horaGrande, diaPequeno);
  const anterior = botaoDe('', 'Acontecimento anterior', 'fa-backward-step');
  const seguinte = botaoDe('', 'Próximo acontecimento', 'fa-forward-step');
  controle.jogar.replaceChildren(icone('fa-play'));
  const ritmos = [1, 4, 10, 30];
  let ritmo = 1;
  const velocidade = criar('button', 'salto velocidade'); velocidade.type = 'button';
  const porSegundo = minutos => minutos < 60 ? Math.round(minutos) + ' min' : String(Math.round(minutos / 6) / 10).replace('.', ',') + ' h';
  const mudarRitmo = n => {
    ritmo = n; controle.definirRitmo(ritmos[ritmo]); velocidade.textContent = '×' + ritmos[ritmo];
    velocidade.title = 'Velocidade: cerca de ' + porSegundo(ritmos[ritmo] * 1000 / 110) + ' por segundo';
  };
  velocidade.onclick = () => mudarRitmo((ritmo + 1) % ritmos.length);
  mudarRitmo(1);
  // Reproduzir o dia escolhido na linha do tempo, da primeira à última coisa que acontece nele.
  const tocarDia = botaoDe('tocar-dia', 'Reproduzir este dia do começo ao fim', 'fa-calendar-day');
  tocarDia.onclick = () => { const d = linha.dia(); if (d) controle.tocar({de:d.de, ate:d.ate}); };
  // A câmera acompanha os personagens visíveis enquanto o tempo anda; arrastar o mapa desliga.
  const seguir = botaoDe('alternar seguir', 'A câmera acompanha os personagens', 'fa-video');
  seguir.setAttribute('aria-pressed', 'false');
  seguir.onclick = () => definirSeguir(seguir.getAttribute('aria-pressed') !== 'true');
  // A luz da hora escurece o mapa à noite e na penumbra da alvorada e do crepúsculo.
  const luz = botaoDe('alternar luz', 'Escurecer o mapa conforme a hora', 'fa-circle-half-stroke');
  luz.setAttribute('aria-pressed', 'true');
  luz.onclick = () => { luz.setAttribute('aria-pressed', String(luz.getAttribute('aria-pressed') !== 'true')); escurecer(); };
  const topo = criar('div', 'ampulheta-topo');
  const linha = linhaDoTempo({aoIr:(t, {suave}) => irPara(t, suave), aoParar:() => controle.parar()});
  topo.append(controle.jogar, ceu, quando, velocidade, linha.botao, tocarDia, seguir, luz);
  controle.raiz.replaceChildren(topo, linha.raiz, regua);
  // O acontecimento da hora, num cartão com o anterior e o próximo dos lados.
  const agora = criar('div', 'agora'), textoAgora = criar('p', 'texto-agora');
  agora.append(anterior, textoAgora, seguinte);
  const legenda = criar('div', 'legenda');
  barra.append(agora, controle.raiz, legenda);
  const mudarJogar = () => controle.jogar.replaceChildren(icone(controle.tocando() ? 'fa-pause' : 'fa-play'));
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
  quadro.append(barra);
  (mapa.getCanvasContainer?.() ?? quadro).append(noite);
  const popup = criar('div', 'ficha-info'); popup.hidden = true; quadro.append(popup);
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
  const alvos = ['silhuetas-vila', 'terrenos-vila', 'clareiras-vila'];
  // O mestre abre com tudo à vista; a névoa das terras não percorridas é uma escolha dele.
  let pronto = false, todas = [], contagem = -1, pendente = null, semNevoa = !!mestre;

  function preparar() {
    if (pronto) return;
    pronto = true;
    for (const camada of ['marcos', 'grupo-pontos', ...alvos]) {
      mapa.on('mouseenter', camada, () => { mapa.getCanvas().style.cursor = 'pointer'; });
      mapa.on('mouseleave', camada, () => { mapa.getCanvas().style.cursor = ''; });
    }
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
      const [alvo] = mapa.queryRenderedFeatures(evento.point, {layers: camadas});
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
    atualizarFeicoes(mapa, 'lugares', m ? colecao(m.pontos.map(p => ({type: 'Feature', geometry: {type: 'Point', coordinates: p.ponto},
      properties: {local:false, id: p.id, nome: p.nome, registro_id: p.registro_id ?? null, qualidade: p.qualidade, base: p.base ?? ''}}))) : vazio);
  }

  function desenharTempo() {
    const m = visao?.mapa;
    if (!m) return;
    agendarCenario();
    const data = dataNoTempo(m.dia, tempo);
    const periodo = periodoDoDia(tempo);
    ceu.replaceChildren(icone(periodo.icone)); ceu.title = periodo.nome;
    ceu.dataset.periodo = periodo.nome;
    horaGrande.textContent = horaTexto(tempo);
    diaPequeno.textContent = periodo.nome + ' · ' + (data || 'data incerta');
    linha.atualizar(tempo);
    escurecer();
    const ids = Object.keys(m.personagens);
    const rotas = [];
    for (const trecho of m.trechos) {
      const grupo = trecho.personagens.filter(id => !ocultos.has(id));
      grupo.forEach(id => {
        const pos = ids.indexOf(id) - (ids.length - 1) / 2;
        const props = {cor: m.personagens[id].cor, faixa: pos, id: trecho.id+'/'+id, via: trecho.tipo_via};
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
    // O pino do lugar de um acontecimento que o tempo acabou de cruzar pulsa por um instante.
    if (antes !== null && antes !== tempo) {
      const [de, ate] = antes < tempo ? [antes, tempo] : [tempo, antes];
      const cruzados = eventos.filter(e => e.minuto > de && e.minuto <= ate);
      if (cruzados.length && cruzados.length <= 3) pulsar(antes < tempo ? cruzados.at(-1) : cruzados[0]);
    }
    antes = tempo;
    // A ficha de quem já caiu leva a cruz enquanto a barra de tempo estiver depois da morte.
    for (const botao of legenda.querySelectorAll('.ficha-pj')) {
      const pj = m.personagens[botao.dataset.pj], morto = morreuAte(pj, tempo);
      botao.classList.toggle('caido', morto);
      botao.querySelector('.inicial').textContent = morto ? '✝' : pj.nome.trim()[0];
      botao.title = (morto ? pj.nome + ' caiu em ' + pj.morte.local + ', ' + pj.morte.quando + '. ' : '') + 'Mostrar ou ocultar ' + pj.nome;
    }
    const ultimo = eventos.filter(e => e.minuto <= tempo + .01).pop();
    if (ultimo !== textoAgora.evento || !textoAgora.childNodes.length) {
      textoAgora.evento = ultimo;
      textoAgora.replaceChildren();
      if (ultimo) textoAgora.append(icone('fa-bookmark'), criar('small', '', horaTexto(ultimo.minuto)), criar('b', '', ultimo.titulo));
      else textoAgora.append(icone('fa-hourglass-start'), criar('span', '', 'A jornada ainda não começou.'));
      textoAgora.title = ultimo?.resumo ?? '';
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
      const pontos = Array.from({length:PEDACOS + 1}, (_, k) => posicoesEm(lista, Math.max(m.inicio, tempo - RASTRO + k * RASTRO / PEDACOS), raio).get(id)?.ponto);
      for (let k = 0; k < PEDACOS; k++) {
        const [a, b] = [pontos[k], pontos[k + 1]];
        if (a && b && (a[0] !== b[0] || a[1] !== b[1]))
          feicoes.push({type:'Feature', geometry:{type:'LineString', coordinates:[a, b]}, properties:{id, classe:'rastro' + k, cor:m.personagens[id].cor, alfa:(k + 1) / PEDACOS * .75}});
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
    seguir.setAttribute('aria-pressed', String(sim));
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
    const centro = centroDoGrupo(posicoes, visao?.mapa?.personagens, tempo);
    if (!centro) return;
    // O centro é o da parte do mapa que a barra do tempo não cobre.
    const coberto = Math.max(0, quadro.getBoundingClientRect().bottom - barra.getBoundingClientRect().top);
    mapa.easeTo({center:centro, offset:[0, -coberto / 2], ...(ligando ? {zoom:Math.max(mapa.getZoom(), ZOOM_AO_SEGUIR), duration:700} : {duration:300})});
  }

  function desenharPinos() {
    const m = visao?.mapa;
    atualizarFeicoes(mapa, 'personagens', m && posicoes
      ? colecao(pinosDosPersonagens(posicoes, m.personagens, {minuto:tempo, zoom:mapa.getZoom(), raio, aberto})) : vazio);
  }

  function legendar() {
    legenda.replaceChildren();
    const m = visao?.mapa;
    if (!m) return;
    if (mestre) {
      const nevoa = criar('button', 'camada' + (semNevoa ? ' apagado' : ''));
      nevoa.append(icone(semNevoa ? 'fa-eye' : 'fa-eye-slash'));
      nevoa.type = 'button';
      nevoa.title = (semNevoa ? 'Tudo à vista' : 'Terras não percorridas') + ': esconde o cenário que os personagens ainda não viram (só o mestre pode desligar)';
      nevoa.setAttribute('aria-label', nevoa.title);
      nevoa.onclick = () => { semNevoa = !semNevoa; legendar(); aplicarCenario(true); };
      legenda.append(nevoa);
    }
    for (const [id, p] of Object.entries(m.personagens)) {
      const botao = criar('button', 'ficha-pj' + (ocultos.has(id) ? ' apagado' : ''));
      botao.append(criar('span', 'inicial', p.nome.trim()[0]), criar('span', '', p.nome.split(' ')[0]));
      botao.dataset.pj = id;
      botao.type = 'button'; botao.style.setProperty('--cor', p.cor);
      botao.title = 'Mostrar ou ocultar ' + p.nome;
      botao.onclick = () => { ocultos.has(id) ? ocultos.delete(id) : ocultos.add(id); legendar(); filtrarLinha(); desenharTempo(); };
      legenda.append(botao);
    }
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
        legenda.replaceChildren();
        desenharLegenda();
        return;
      }
      regua.min = m.inicio; regua.max = m.fim; tempo = manter ? Math.min(m.fim,Math.max(m.inicio,tempo)) : m.fim; regua.value = tempo;
      aberto = null;
      linha.definir(m); filtrarLinha();
      legendar(); desenharTempo(); desenharLegenda();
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
    liberar() { controle.liberar(); cancelAnimationFrame(animacao); cancelAnimationFrame(pulso); noite.remove(); clearTimeout(pendente); clearTimeout(fechar); cancelAnimationFrame(quadroPinos); barra.remove(); popup.remove(); botaoLegenda.remove(); quadroLegenda.remove(); }
  };
}
