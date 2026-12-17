// Camadas da campanha sobre o mapa de Toril: edificações, pastos, árvores, rotas por personagem,
// fichas que se movem pela barra de tempo e pontos clicáveis que abrem o registro do local.
import { ate, posicoesEm, horaTexto, distanciaTexto, revelacoes } from './trajetos.js';
import { feicoesDaCampanha, itensDoMapa, camadasDaCampanha } from './arte.js';

const vazio = {type: 'FeatureCollection', features: []};
const colecao = features => ({type: 'FeatureCollection', features});
const criar = (etiqueta, classe, texto) => {
  const no = document.createElement(etiqueta);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
};
const rotuloQualidade = {citada: 'distância citada na mesa', mapa_oficial: 'medida no Toril GIS', estimativa_de_mesa: 'estimativa de mesa', ilustrativa: 'ilustrativo'};

export function montarCampanha(raiz, mapa, {raio, aoAbrir}) {
  const quadro = raiz.querySelector('.quadro');
  const barra = criar('div', 'linha-tempo');
  barra.hidden = true;
  const jogar = criar('button', 'jogar', '▶'); jogar.type = 'button'; jogar.title = 'Reproduzir os trajetos';
  const regua = criar('input'); regua.type = 'range'; regua.step = '1'; regua.setAttribute('aria-label', 'Hora do episódio');
  const relogio = criar('time', 'relogio');
  const agora = criar('p', 'agora');
  const legenda = criar('div', 'legenda');
  const cima = criar('div', 'linha-tempo-cima'); cima.append(jogar, relogio, regua);
  barra.append(cima, agora, legenda);
  quadro.append(barra);
  const popup = criar('div', 'ficha-info'); popup.hidden = true; quadro.append(popup);

  let visao = null, mapaAtual = null, tempo = 0, ocultos = new Set(), cronometro = null;
  const fontes = ['rotas', 'pontos', 'fichas'];
  const alvos = ['silhuetas-vila', 'clareiras-vila'];
  let pronto = false, todas = [], contagem = -1, pendente = null, semNevoa = false;

  function preparar() {
    if (pronto) return;
    pronto = true;
    for (const nome of fontes) mapa.addSource('campanha-' + nome, {type: 'geojson', data: vazio});
    // As rotas ficam sob as sombras e silhuetas das construções, como na aventura solo.
    const sob = mapa.getLayer('sombra-edificios-vila') ? 'sombra-edificios-vila' : undefined;
    const rota = (id, parte, tipoVia, paint) => mapa.addLayer({id, source: 'campanha-rotas', type: 'line',
      filter: ['all', ['==', ['get', 'parte'], parte], tipoVia], layout: {'line-cap': 'round', 'line-join': 'round'}, paint}, sob);
    const comum = ['!', ['in', ['get', 'tipo_via'], ['literal', ['trilha', 'fora_de_via']]]];
    rota('campanha-rotas-previstas', 'restante', ['has', 'cor'], camadasDaCampanha.rotaPrevista);
    rota('campanha-rotas', 'andado', comum, camadasDaCampanha.rotaAndada);
    rota('campanha-rotas-trilhas', 'andado', ['==', ['get', 'tipo_via'], 'trilha'], {...camadasDaCampanha.rotaAndada, ...camadasDaCampanha.trilha});
    rota('campanha-rotas-fora-de-via', 'andado', ['==', ['get', 'tipo_via'], 'fora_de_via'], {...camadasDaCampanha.rotaAndada, ...camadasDaCampanha.foraDeVia});
    // Massa fechada de floresta: mesma tinta das copas do estilo (copas-vila), com o contorno só nas bordas.
    const copa = mapa.getStyle().layers.find(l => l.id === 'copas-vila');
    if (copa) {
      const antes = mapa.getLayer('luz-copas-vila') ? 'luz-copas-vila' : undefined;
      mapa.addLayer({id: 'campanha-massa', source: 'vila', type: 'fill', minzoom: copa.minzoom - 2, filter: ['==', ['get', 'tipo'], 'massa'],
        paint: {'fill-antialias': false, 'fill-color': copa.paint['fill-color'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], copa.minzoom - 2, 0, copa.minzoom + 1.4, 0.88]}}, antes);
      mapa.addLayer({id: 'campanha-massa-borda', source: 'vila', type: 'line', minzoom: copa.minzoom - 2, filter: ['==', ['get', 'tipo'], 'borda-massa'],
        layout: {'line-join': 'round'}, paint: {'line-color': copa.paint['fill-outline-color'], 'line-width': 1.2, 'line-opacity': 0.8}}, antes);
    }
    mapa.addLayer({id: 'campanha-pontos', source: 'campanha-pontos', type: 'circle', minzoom: 5, paint: camadasDaCampanha.marco});
    mapa.addLayer({id: 'campanha-pontos-nomes', source: 'campanha-pontos', type: 'symbol', minzoom: 12, layout: {
      'text-field': ['get', 'nome'], 'text-font': ['Noto Sans Regular'], 'text-size': 13, 'text-variable-anchor': ['top', 'bottom', 'right', 'left'], 'text-radial-offset': 1, 'text-max-width': 9},
      paint: camadasDaCampanha.marcoNome});
    mapa.addLayer({id: 'campanha-fichas', source: 'campanha-fichas', type: 'circle', paint: camadasDaCampanha.ficha});
    mapa.addLayer({id: 'campanha-fichas-nome', source: 'campanha-fichas', type: 'symbol', layout: {
      'text-field': ['get', 'inicial'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true},
      paint: camadasDaCampanha.fichaNome});
    for (const camada of ['campanha-pontos', 'campanha-fichas', ...alvos]) {
      mapa.on('mouseenter', camada, () => { mapa.getCanvas().style.cursor = 'pointer'; });
      mapa.on('mouseleave', camada, () => { mapa.getCanvas().style.cursor = ''; });
    }
    mapa.on('click', evento => {
      if (!visao?.mapa) return;
      const camadas = ['campanha-fichas', 'campanha-pontos', ...alvos].filter(id => mapa.getLayer(id));
      const [alvo] = mapa.queryRenderedFeatures(evento.point, {layers: camadas});
      if (!alvo) { popup.hidden = true; return; }
      detalhar(alvo.properties, alvo.layer.id);
    });
  }

  function detalhar(p, camada) {
    popup.replaceChildren();
    if (camada === 'campanha-fichas') {
      popup.append(criar('b', '', p.nome), criar('p', '', p.estado));
    } else {
      popup.append(criar('b', '', p.nome));
      popup.append(criar('small', '', (rotuloQualidade[p.qualidade] ?? p.qualidade)));
      if (p.base && globalThis.game?.user?.isGM) popup.append(criar('p', '', p.base));
      if (p.registro_id) aoAbrir?.(p.registro_id, p.nome);
    }
    popup.hidden = false;
  }

  // O cenário (copas, colinas, cercas, fazendas) só aparece depois que os personagens passam perto dele.
  function aplicarCenario(forcar = false) {
    const visiveis = todas.filter(f => semNevoa || f.properties.q <= tempo);
    if (!forcar && visiveis.length === contagem) return;
    contagem = visiveis.length;
    mapa.getSource('vila')?.setData(colecao(visiveis));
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
    mapa.getSource('campanha-pontos')?.setData(m ? colecao(m.pontos.map(p => ({type: 'Feature', geometry: {type: 'Point', coordinates: p.ponto},
      properties: {id: p.id, nome: p.nome, registro_id: p.registro_id ?? null, qualidade: p.qualidade, base: p.base ?? ''}}))) : vazio);
  }

  function desenharTempo() {
    const m = visao?.mapa;
    if (!m) return;
    agendarCenario();
    relogio.textContent = horaTexto(tempo) + ' · ' + m.dia.dia + ' de ' + m.dia.mes + ' de ' + m.dia.ano + ' CV';
    const ids = Object.keys(m.personagens);
    const rotas = [];
    for (const trecho of m.trechos) {
      const grupo = trecho.personagens.filter(id => !ocultos.has(id));
      grupo.forEach(id => {
        const pos = ids.indexOf(id) - (ids.length - 1) / 2;
        const props = {cor: m.personagens[id].cor, deslocamento: pos * camadasDaCampanha.afastamento, trecho: trecho.id, tipo_via: trecho.tipo_via};
        const progresso = Math.min(1, Math.max(0, (tempo - trecho.inicio) / Math.max(1, trecho.fim - trecho.inicio)));
        if (tempo <= trecho.inicio) rotas.push({type: 'Feature', geometry: {type: 'LineString', coordinates: trecho.caminho}, properties: {...props, parte: 'restante'}});
        else if (tempo >= trecho.fim) rotas.push({type: 'Feature', geometry: {type: 'LineString', coordinates: trecho.caminho}, properties: {...props, parte: 'andado'}});
        else {
          const {andado, restante} = ate(trecho.caminho, progresso, raio);
          rotas.push({type: 'Feature', geometry: {type: 'LineString', coordinates: andado}, properties: {...props, parte: 'andado'}},
            {type: 'Feature', geometry: {type: 'LineString', coordinates: restante}, properties: {...props, parte: 'restante'}});
        }
      });
    }
    mapa.getSource('campanha-rotas')?.setData(colecao(rotas));
    const posicoes = posicoesEm(m.trechos.filter(t => !t.personagens.every(id => ocultos.has(id))), tempo, raio);
    // Fichas no mesmo lugar abrem em leque (cerca de 20 pés) para não se esconderem.
    const grupos = new Map();
    for (const [id, p] of posicoes) { const k = p.ponto.map(n => n.toFixed(5)).join(); grupos.set(k, [...(grupos.get(k) ?? []), id]); }
    const leque = (id, ponto) => {
      const lote = grupos.get(ponto.map(n => n.toFixed(5)).join());
      if (lote.length < 2) return ponto;
      const ang = (lote.indexOf(id) / lote.length) * 2 * Math.PI, d = 6;
      return [ponto[0] + Math.cos(ang) * d / (raio * Math.cos(ponto[1] * Math.PI / 180) * Math.PI / 180), ponto[1] + Math.sin(ang) * d / (raio * Math.PI / 180)];
    };
    mapa.getSource('campanha-fichas')?.setData(colecao([...posicoes].filter(([id]) => !ocultos.has(id)).map(([id, p]) => ({
      type: 'Feature', geometry: {type: 'Point', coordinates: leque(id, p.ponto)},
      properties: {nome: m.personagens[id].nome, inicial: m.personagens[id].nome[0], cor: m.personagens[id].cor,
        estado: p.andando ? 'Em marcha · ' + (p.trecho.modo === 'carroca' ? 'carroça' : p.trecho.modo === 'a_pe' ? 'a pé' : p.trecho.modo) + ', ritmo ' + p.trecho.ritmo + ' · ' + distanciaTexto(p.trecho.distancia.valor)
          : p.trecho ? 'Parado desde ' + horaTexto(p.trecho.fim) : 'Ainda não partiu'}}))));
    const ultimo = [...m.eventos].filter(e => e.minuto <= tempo).pop();
    agora.replaceChildren();
    if (ultimo) agora.append(criar('b', '', horaTexto(ultimo.minuto) + ' · ' + ultimo.titulo));
    else agora.textContent = 'Antes do primeiro acontecimento registrado.';
    agora.title = ultimo?.resumo ?? '';
  }

  const grupos = {
    'Construções': ['sombra-edificios-vila', 'silhuetas-vila', 'cumeeiras-vila', 'clareiras-vila', 'cercas-vila'], 'Árvores': ['copas-vila', 'luz-copas-vila', 'campanha-massa', 'campanha-massa-borda'], 'Colinas': ['colinas-vila', 'relevo-vila'],
    'Estradas autorais': ['estradas-vila', 'trilhas-vila', 'margens-viarias-vila'],
    'Rotas': ['campanha-rotas', 'campanha-rotas-previstas', 'campanha-rotas-trilhas', 'campanha-rotas-fora-de-via'], 'Pontos': ['campanha-pontos', 'campanha-pontos-nomes']
  };
  const escondidos = new Set();
  function legendar() {
    legenda.replaceChildren();
    const m = visao?.mapa;
    if (!m) return;
    for (const [nome, camadas] of Object.entries(grupos)) {
      const botao = criar('button', 'camada' + (escondidos.has(nome) ? ' apagado' : ''), nome);
      botao.type = 'button'; botao.title = 'Mostrar ou ocultar ' + nome.toLowerCase();
      botao.onclick = () => {
        escondidos.has(nome) ? escondidos.delete(nome) : escondidos.add(nome);
        for (const id of camadas) mapa.getLayer(id) && mapa.setLayoutProperty(id, 'visibility', escondidos.has(nome) ? 'none' : 'visible');
        legendar();
      };
      legenda.append(botao);
    }
    if (!globalThis.game || game.user?.isGM) {
      const nevoa = criar('button', 'camada' + (semNevoa ? ' apagado' : ''), 'Névoa');
      nevoa.type = 'button'; nevoa.title = 'Esconde o cenário que os personagens ainda não viram (só o mestre pode desligar)';
      nevoa.onclick = () => { semNevoa = !semNevoa; legendar(); aplicarCenario(true); };
      legenda.append(nevoa);
    }
    for (const [id, p] of Object.entries(m.personagens)) {
      const botao = criar('button', ocultos.has(id) ? 'apagado' : '', p.nome.split(' ')[0]);
      botao.type = 'button'; botao.style.setProperty('--cor', p.cor);
      botao.title = 'Mostrar ou ocultar ' + p.nome;
      botao.onclick = () => { ocultos.has(id) ? ocultos.delete(id) : ocultos.add(id); legendar(); desenharTempo(); };
      legenda.append(botao);
    }
  }

  function parar() { clearInterval(cronometro); cronometro = null; jogar.textContent = '▶'; }
  jogar.onclick = () => {
    if (cronometro) return parar();
    if (tempo >= visao.mapa.fim) tempo = visao.mapa.inicio;
    jogar.textContent = '⏸';
    cronometro = setInterval(() => {
      tempo = Math.min(visao.mapa.fim, tempo + 1);
      regua.value = tempo; desenharTempo();
      if (tempo >= visao.mapa.fim) parar();
    }, 110);
  };
  regua.oninput = () => { tempo = Number(regua.value); desenharTempo(); };

  return {
    definir(nova, voar = true) {
      parar();
      visao = nova;
      preparar();
      desenharFixos();
      const m = visao?.mapa;
      barra.hidden = !m;
      popup.hidden = true;
      ocultos = new Set();
      if (!m) { desenharTempo(); return; }
      regua.min = m.inicio; regua.max = m.fim; tempo = m.inicio; regua.value = tempo;
      legendar(); desenharTempo();
      if (voar && m.pontos.length) {
        const pts = m.pontos.map(p => p.ponto);
        const lons = pts.map(p => p[0]), lats = pts.map(p => p[1]);
        mapa.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], {padding: 80, maxZoom: 15, duration: 600});
      }
    },
    liberar() { parar(); clearTimeout(pendente); barra.remove(); popup.remove(); }
  };
}
