// Camadas da campanha sobre o mapa de Toril: edificações, pastos, árvores, rotas por personagem,
// fichas que se movem pela barra de tempo e pontos clicáveis que abrem o registro do local.
import { ate, posicoesEm, horaTexto, distanciaTexto } from './trajetos.js';
import { registrarSilhuetas } from './silhuetas.js';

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
  const fontes = ['areas', 'linhas', 'edificios', 'arvores', 'rotas', 'pontos', 'fichas'];
  let pronto = false;

  function preparar() {
    if (pronto) return;
    pronto = true;
    registrarSilhuetas(mapa);
    for (const nome of fontes) mapa.addSource('campanha-' + nome, {type: 'geojson', data: vazio});
    mapa.addLayer({id: 'campanha-areas-fill', source: 'campanha-areas', type: 'fill', paint: {'fill-color': ['get', 'cor'], 'fill-opacity': ['case', ['==', ['get', 'tipo'], 'pasto'], 0.32, 0.9]}});
    mapa.addLayer({id: 'campanha-areas-linha', source: 'campanha-areas', type: 'line', paint: {'line-color': ['coalesce', ['get', 'telhado'], '#6d8f45'], 'line-width': ['case', ['==', ['get', 'tipo'], 'edificacao'], 3, 1], 'line-opacity': 0.9}});
    mapa.addLayer({id: 'campanha-linhas-base', source: 'campanha-linhas', type: 'line', layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': '#6b5530', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3, 17, 12], 'line-opacity': 0.85}});
    mapa.addLayer({id: 'campanha-linhas', source: 'campanha-linhas', type: 'line', layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': ['match', ['get', 'tipo'], 'trilha', '#b99a68', '#d9bd86'], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 1.6, 17, 8],
        'line-dasharray': ['match', ['get', 'tipo'], 'trilha', ['literal', [2, 1.4]], ['literal', [1, 0]]]}});
    mapa.addLayer({id: 'campanha-arvores', source: 'campanha-arvores', type: 'symbol', minzoom: 11.5, layout: {
      'icon-image': ['concat', 'sil-', ['get', 'tipo']], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-anchor': 'bottom',
      'icon-size': ['interpolate', ['exponential', 2], ['zoom'], 11.5, ['*', ['get', 'r'], 0.16], 19, ['*', ['get', 'r'], 3.2]]}});
    mapa.addLayer({id: 'campanha-rotas-previstas', source: 'campanha-rotas', type: 'line', filter: ['==', ['get', 'parte'], 'restante'],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': ['get', 'cor'], 'line-width': 3, 'line-opacity': 0.28, 'line-offset': ['get', 'deslocamento'], 'line-dasharray': [1, 2]}});
    mapa.addLayer({id: 'campanha-rotas', source: 'campanha-rotas', type: 'line', filter: ['==', ['get', 'parte'], 'andado'],
      layout: {'line-cap': 'round', 'line-join': 'round'},
      paint: {'line-color': ['get', 'cor'], 'line-width': 4, 'line-opacity': 0.95, 'line-offset': ['get', 'deslocamento']}});
    mapa.addLayer({id: 'campanha-silhuetas', source: 'campanha-edificios', type: 'symbol', minzoom: 10, layout: {
      'icon-image': ['concat', 'sil-', ['get', 'silhueta']], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'icon-anchor': 'bottom',
      'icon-size': ['interpolate', ['exponential', 2], ['zoom'], 10, 0.22, 18, 1.2]}});
    mapa.addLayer({id: 'campanha-pontos', source: 'campanha-pontos', type: 'circle', paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 6, 3, 14, 7], 'circle-color': '#fff2cb', 'circle-stroke-color': '#953d24', 'circle-stroke-width': 2.5}});
    mapa.addLayer({id: 'campanha-pontos-nomes', source: 'campanha-pontos', type: 'symbol', minzoom: 12, layout: {
      'text-field': ['get', 'nome'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-max-width': 9},
      paint: {'text-color': '#fff6e1', 'text-halo-color': '#152e36', 'text-halo-width': 1.6}});
    mapa.addLayer({id: 'campanha-fichas', source: 'campanha-fichas', type: 'circle', paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 5, 16, 8], 'circle-color': ['get', 'cor'],
      'circle-stroke-color': '#10282f', 'circle-stroke-width': 2.5}});
    mapa.addLayer({id: 'campanha-fichas-nome', source: 'campanha-fichas', type: 'symbol', layout: {
      'text-field': ['get', 'inicial'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true},
      paint: {'text-color': '#10282f'}});
    for (const camada of ['campanha-pontos', 'campanha-silhuetas', 'campanha-areas-fill', 'campanha-fichas']) {
      mapa.on('mouseenter', camada, () => { mapa.getCanvas().style.cursor = 'pointer'; });
      mapa.on('mouseleave', camada, () => { mapa.getCanvas().style.cursor = ''; });
    }
    mapa.on('click', evento => {
      if (!visao?.mapa) return;
      const [alvo] = mapa.queryRenderedFeatures(evento.point, {layers: ['campanha-fichas', 'campanha-silhuetas', 'campanha-pontos', 'campanha-areas-fill']});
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

  function desenharFixos() {
    const m = visao?.mapa;
    mapa.getSource('campanha-areas')?.setData(m ? colecao(m.areas.map(a => ({type: 'Feature', geometry: {type: 'Polygon', coordinates: [a.poligono]},
      properties: {id: a.id, nome: a.nome, tipo: a.tipo, cor: a.cor ?? '#9fbf6a', telhado: a.telhado ?? null, registro_id: a.registro_id ?? null, qualidade: a.qualidade, base: a.base ?? ''}}))) : vazio);
    mapa.getSource('campanha-linhas')?.setData(m ? colecao((m.linhas ?? []).map(l => ({type: 'Feature', geometry: {type: 'LineString', coordinates: l.caminho},
      properties: {id: l.id, nome: l.nome, tipo: l.tipo, registro_id: l.registro_id ?? null, qualidade: l.qualidade, base: l.base ?? ''}}))) : vazio);
    mapa.getSource('campanha-edificios')?.setData(m ? colecao(m.areas.filter(a => a.tipo === 'edificacao').map(a => {
      const v = a.poligono.slice(0, -1), centro = [v.reduce((t, p) => t + p[0], 0) / v.length, v.reduce((t, p) => t + p[1], 0) / v.length];
      return {type: 'Feature', geometry: {type: 'Point', coordinates: centro}, properties: {id: a.id, nome: a.nome, silhueta: a.silhueta ?? 'casa',
        registro_id: a.registro_id ?? null, qualidade: a.qualidade, base: a.base ?? ''}};
    })) : vazio);
    mapa.getSource('campanha-arvores')?.setData(m ? colecao(m.arvores.map(a => ({type: 'Feature', geometry: {type: 'Point', coordinates: a.ponto},
      properties: {tipo: a.tipo, r: Math.max(0.6, a.raio_pes / 18)}}))) : vazio);
    mapa.getSource('campanha-pontos')?.setData(m ? colecao(m.pontos.map(p => ({type: 'Feature', geometry: {type: 'Point', coordinates: p.ponto},
      properties: {id: p.id, nome: p.nome, registro_id: p.registro_id ?? null, qualidade: p.qualidade, base: p.base ?? ''}}))) : vazio);
  }

  function desenharTempo() {
    const m = visao?.mapa;
    if (!m) return;
    relogio.textContent = horaTexto(tempo) + ' · ' + m.dia.dia + ' de ' + m.dia.mes + ' de ' + m.dia.ano + ' CV';
    const ids = Object.keys(m.personagens);
    const rotas = [];
    for (const trecho of m.trechos) {
      const grupo = trecho.personagens.filter(id => !ocultos.has(id));
      grupo.forEach(id => {
        const pos = ids.indexOf(id) - (ids.length - 1) / 2;
        const props = {cor: m.personagens[id].cor, deslocamento: pos * 3.5, trecho: trecho.id};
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
    'Construções': ['campanha-areas-fill', 'campanha-areas-linha', 'campanha-silhuetas'], 'Árvores': ['campanha-arvores'], 'Estradas autorais': ['campanha-linhas-base', 'campanha-linhas'],
    'Rotas': ['campanha-rotas', 'campanha-rotas-previstas'], 'Pontos': ['campanha-pontos', 'campanha-pontos-nomes']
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
        for (const id of camadas) mapa.setLayoutProperty(id, 'visibility', escondidos.has(nome) ? 'none' : 'visible');
        legendar();
      };
      legenda.append(botao);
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
    liberar() { parar(); barra.remove(); popup.remove(); }
  };
}
