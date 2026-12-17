import { atualizarFeicoes } from './camadas.js';
// Camadas da campanha sobre o mapa de Toril: edificações, pastos, árvores, rotas por personagem,
// fichas que se movem pela barra de tempo e pontos clicáveis que abrem o registro do local.
import { ate, posicoesEm, horaTexto, distanciaTexto, revelacoes } from './trajetos.js';
import { feicoesDaCampanha, itensDoMapa } from './arte.js';

const vazio = {type: 'FeatureCollection', features: []};
const colecao = features => ({type: 'FeatureCollection', features});
const criar = (etiqueta, classe, texto) => {
  const no = document.createElement(etiqueta);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
};
const rotuloQualidade = {citada: 'distância citada na mesa', mapa_oficial: 'medida no Toril GIS', estimativa_de_mesa: 'estimativa de mesa', ilustrativa: 'ilustrativo'};

export function montarCampanha(raiz, mapa, {raio, aoAbrir, mestre=false}) {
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
  const alvos = ['silhuetas-vila', 'clareiras-vila'];
  let pronto = false, todas = [], contagem = -1, pendente = null, semNevoa = false;

  function preparar() {
    if (pronto) return;
    pronto = true;
    for (const camada of ['marcos', 'grupo-pontos', ...alvos]) {
      mapa.on('mouseenter', camada, () => { mapa.getCanvas().style.cursor = 'pointer'; });
      mapa.on('mouseleave', camada, () => { mapa.getCanvas().style.cursor = ''; });
    }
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
      popup.append(criar('small', '', (rotuloQualidade[p.qualidade] ?? p.qualidade)));
      if (p.base && mestre) popup.append(criar('p', '', p.base));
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
    relogio.textContent = m.dia ? horaTexto(tempo) + ' · ' + m.dia.dia + ' de ' + m.dia.mes + ' de ' + m.dia.ano + ' CV' : 'Data indeterminada';
    const ids = Object.keys(m.personagens);
    const rotas = [];
    for (const trecho of m.trechos) {
      const grupo = trecho.personagens.filter(id => !ocultos.has(id));
      grupo.forEach(id => {
        const pos = ids.indexOf(id) - (ids.length - 1) / 2;
        const props = {cor: m.personagens[id].cor, faixa: pos, id: trecho.id+'/'+id, tipoVia: trecho.tipo_via};
        const progresso = Math.min(1, Math.max(0, (tempo - trecho.inicio) / Math.max(1, trecho.fim - trecho.inicio)));
        if (tempo <= trecho.inicio) rotas.push({type: 'Feature', geometry: {type: 'LineString', coordinates: trecho.caminho}, properties: {...props, classe:'via_de_referencia'}});
        else if (tempo >= trecho.fim) rotas.push({type: 'Feature', geometry: {type: 'LineString', coordinates: trecho.caminho}, properties: {...props, classe:'registrada'}});
        else {
          const {andado, restante} = ate(trecho.caminho, progresso, raio);
          rotas.push({type: 'Feature', geometry: {type: 'LineString', coordinates: andado}, properties: {...props, classe:'registrada'}},
            {type: 'Feature', geometry: {type: 'LineString', coordinates: restante}, properties: {...props, classe:'via_de_referencia'}});
        }
      });
    }
    atualizarFeicoes(mapa, 'rotas', colecao(rotas));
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
    atualizarFeicoes(mapa, 'personagens', colecao([...posicoes].filter(([id]) => !ocultos.has(id)).map(([id, p]) => ({
      type: 'Feature', geometry: {type: 'Point', coordinates: leque(id, p.ponto)},
      properties: {id, nome: m.personagens[id].nome, cor: m.personagens[id].cor,
        estado: p.andando ? 'Em marcha · ' + (p.trecho.modo === 'carroca' ? 'carroça' : p.trecho.modo === 'a_pe' ? 'a pé' : p.trecho.modo) + ', ritmo ' + p.trecho.ritmo + ' · ' + distanciaTexto(p.trecho.distancia.valor)
          : p.trecho ? 'Parado desde ' + horaTexto(p.trecho.fim) : 'Ainda não partiu'}}))));
    const ultimo = [...m.eventos].filter(e => e.minuto <= tempo).pop();
    agora.replaceChildren();
    if (ultimo) agora.append(criar('b', '', horaTexto(ultimo.minuto) + ' · ' + ultimo.titulo));
    else agora.textContent = 'Antes do primeiro acontecimento registrado.';
    agora.title = ultimo?.resumo ?? '';
  }

  function legendar() {
    legenda.replaceChildren();
    const m = visao?.mapa;
    if (!m) return;
    if (mestre) {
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
      const manter = !voar && nova?.diario===visao?.diario;
      if (!manter) { ocultos.clear(); semNevoa=false; }
      visao = nova;
      preparar();
      desenharFixos();
      const m = visao?.mapa;
      barra.hidden = !m;
      popup.hidden = true;
      if (!m) {
        atualizarFeicoes(mapa,'personagens',vazio);
        atualizarFeicoes(mapa,'rotas',vazio);
        legenda.replaceChildren();
        return;
      }
      regua.min = m.inicio; regua.max = m.fim; tempo = manter ? Math.min(m.fim,Math.max(m.inicio,tempo)) : m.inicio; regua.value = tempo;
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
