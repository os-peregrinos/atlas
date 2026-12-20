import { atualizarFeicoes } from './camadas.js';
import { deslocamento, PES } from './nucleo.js';
import { controleDeTempo, periodoDoDia } from './tempo.js';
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
  const controle = controleDeTempo({rotulo: 'Hora do dia'});
  const {faixa: regua, saida: relogio} = controle;
  // Ampulheta: período do dia e hora em destaque, trilha com os acontecimentos marcados e fichas dos personagens.
  const icone = classe => { const i = criar('i', 'fa-solid '+classe); i.setAttribute('aria-hidden','true'); return i; };
  const ceu = criar('span', 'ceu');
  const quando = criar('div', 'quando');
  const horaGrande = criar('b', 'hora-grande'), diaPequeno = criar('small', 'dia-pequeno');
  quando.append(horaGrande, diaPequeno);
  const anterior = criar('button', 'salto'); anterior.type = 'button'; anterior.title = 'Acontecimento anterior'; anterior.append(icone('fa-backward-step'));
  const seguinte = criar('button', 'salto'); seguinte.type = 'button'; seguinte.title = 'Próximo acontecimento'; seguinte.append(icone('fa-forward-step'));
  controle.jogar.replaceChildren(icone('fa-play'));
  relogio.hidden = true;
  const topo = criar('div', 'ampulheta-topo');
  topo.append(controle.jogar, ceu, quando, anterior, seguinte);
  const trilha = criar('div', 'trilha');
  const marcos = criar('div', 'marcos');
  trilha.append(marcos, regua);
  controle.raiz.replaceChildren(topo, trilha);
  const agora = criar('p', 'agora');
  const legenda = criar('div', 'legenda');
  barra.append(controle.raiz, agora, legenda);
  const mudarJogar = () => controle.jogar.replaceChildren(icone(controle.tocando() ? 'fa-pause' : 'fa-play'));
  new MutationObserver(mudarJogar).observe(controle.jogar, {attributes:true, attributeFilter:['title']});
  const saltar = sentido => {
    const m = visao?.mapa; if (!m) return;
    const minutos = [...new Set(m.eventos.map(e => e.minuto))].sort((a, b) => a - b);
    const alvo = sentido > 0 ? minutos.find(x => x > tempo) : minutos.filter(x => x < tempo).pop();
    if (alvo === undefined) return;
    controle.parar();
    regua.value = alvo; tempo = alvo; desenharTempo();
  };
  anterior.onclick = () => saltar(-1);
  seguinte.onclick = () => saltar(1);
  function marcar() {
    const m = visao?.mapa;
    marcos.replaceChildren();
    if (!m) return;
    const total = Math.max(1, m.fim - m.inicio);
    // O céu da trilha acompanha as horas: noite, alvorada, dia, crepúsculo.
    const cor = minuto => { const p = periodoDoDia(minuto).nome; return p === 'Noite' ? '#1b2747' : p === 'Alvorada' ? '#c98a5a' : p === 'Crepúsculo' ? '#a5607a' : '#7fa7b8'; };
    const paradas = Array.from({length:13}, (_, i) => { const x = m.inicio + total*i/12; return cor(x)+' '+Math.round(i/12*100)+'%'; });
    trilha.style.setProperty('--ceu', 'linear-gradient(90deg,'+paradas.join(',')+')');
    for (const e of m.eventos) {
      // Um span e não um botão: o estilo de botão do Foundry esticava o losango.
      const marco = criar('span', 'marco'); marco.setAttribute('role', 'button'); marco.tabIndex = 0;
      marco.onkeydown = ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); marco.click(); } };
      marco.style.left = ((e.minuto - m.inicio) / total * 100) + '%';
      marco.title = horaTexto(e.minuto) + ' · ' + e.titulo;
      marco.onclick = () => { controle.parar(); regua.value = e.minuto; tempo = e.minuto; desenharTempo(); };
      marcos.append(marco);
    }
  }
  quadro.append(barra);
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
    relogio.textContent = data ? horaTexto(tempo) + ' · ' + data : 'Data incerta';
    const periodo = periodoDoDia(tempo);
    ceu.replaceChildren(icone(periodo.icone)); ceu.title = periodo.nome;
    ceu.dataset.periodo = periodo.nome;
    horaGrande.textContent = horaTexto(tempo);
    diaPequeno.textContent = periodo.nome + ' · ' + (data || 'data incerta');
    for (const marco of marcos.children) marco.classList.toggle('passado', parseFloat(marco.style.left) <= (tempo - m.inicio) / Math.max(1, m.fim - m.inicio) * 100 + 0.01);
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
    const posicoes = posicoesEm(m.trechos.filter(t => !t.personagens.every(id => ocultos.has(id))), tempo, raio);
    // Fichas no mesmo lugar abrem em leque (cerca de 20 pés) para não se esconderem.
    const grupos = new Map();
    for (const [id, p] of posicoes) { const k = p.ponto.map(n => n.toFixed(5)).join(); grupos.set(k, [...(grupos.get(k) ?? []), id]); }
    const leque = (id, ponto) => {
      const lote = grupos.get(ponto.map(n => n.toFixed(5)).join());
      if (lote.length < 2) return ponto;
      const ang = (lote.indexOf(id) / lote.length) * 2 * Math.PI, d = 20 * PES;
      return deslocamento(ponto, Math.cos(ang) * d, Math.sin(ang) * d, raio);
    };
    atualizarFeicoes(mapa, 'personagens', colecao([...posicoes].filter(([id]) => !ocultos.has(id)).map(([id, p]) => ({
      type: 'Feature', geometry: {type: 'Point', coordinates: leque(id, p.ponto)},
      properties: {id, nome: m.personagens[id].nome, cor: m.personagens[id].cor,
        estado: p.andando ? 'Em marcha · ' + (p.trecho.modo === 'carroca' ? 'carroça' : p.trecho.modo === 'a_pe' ? 'a pé' : p.trecho.modo) + ', ritmo ' + p.trecho.ritmo + ' · ' + distanciaTexto(p.trecho.distancia.valor)
          : p.trecho ? 'Parado desde ' + horaTexto(p.trecho.fim) : 'Ainda não partiu'}}))));
    const ultimo = [...m.eventos].filter(e => e.minuto <= tempo).pop();
    agora.replaceChildren();
    if (ultimo) agora.append(icone('fa-bookmark'), criar('small', '', horaTexto(ultimo.minuto)), criar('b', '', ultimo.titulo));
    else agora.append(icone('fa-hourglass-start'), criar('span', '', 'A jornada ainda não começou.'));
    agora.title = ultimo?.resumo ?? '';
  }

  function legendar() {
    legenda.replaceChildren();
    const m = visao?.mapa;
    if (!m) return;
    if (mestre) {
      const nevoa = criar('button', 'camada' + (semNevoa ? ' apagado' : ''));
      nevoa.append(icone(semNevoa ? 'fa-eye' : 'fa-eye-slash'), criar('span', '', semNevoa ? 'Tudo à vista' : 'Terras não percorridas'));
      nevoa.type = 'button'; nevoa.title = 'Esconde o cenário que os personagens ainda não viram (só o mestre pode desligar)';
      nevoa.onclick = () => { semNevoa = !semNevoa; legendar(); aplicarCenario(true); };
      legenda.append(nevoa);
    }
    for (const [id, p] of Object.entries(m.personagens)) {
      const botao = criar('button', 'ficha-pj' + (ocultos.has(id) ? ' apagado' : ''));
      botao.append(criar('span', 'inicial', p.nome.trim()[0]), criar('span', '', p.nome.split(' ')[0]));
      botao.type = 'button'; botao.style.setProperty('--cor', p.cor);
      botao.title = 'Mostrar ou ocultar ' + p.nome;
      botao.onclick = () => { ocultos.has(id) ? ocultos.delete(id) : ocultos.add(id); legendar(); desenharTempo(); };
      legenda.append(botao);
    }
  }

  regua.addEventListener('input', () => { tempo = Number(regua.value); desenharTempo(); });

  return {
    definir(nova, voar = true) {
      controle.parar();
      const manter = visao && !voar && nova?.diario===visao.diario;
      if (!manter) { ocultos.clear(); semNevoa=!!mestre; }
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
        desenharLegenda();
        return;
      }
      regua.min = m.inicio; regua.max = m.fim; tempo = manter ? Math.min(m.fim,Math.max(m.inicio,tempo)) : m.fim; regua.value = tempo;
      legendar(); marcar(); desenharTempo(); desenharLegenda();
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
    liberar() { controle.liberar(); clearTimeout(pendente); barra.remove(); popup.remove(); botaoLegenda.remove(); quadroLegenda.remove(); }
  };
}
