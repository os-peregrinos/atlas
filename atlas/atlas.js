import { Map as Mapa, NavigationControl, Popup, setWorkerUrl } from './dados/maplibre-gl.js';
import { estiloDeToril } from './dados/estilo.js';

const recurso = nome => new URL('./dados/' + nome, import.meta.url).href;
const normalizar = texto => texto.trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();
setWorkerUrl(recurso('maplibre-gl-worker.js'));

function estiloBase() {
  const estilo = estiloDeToril();
  estilo.glyphs = recurso('fontes/') + '{fontstack}/{range}.pbf';
  estilo.sources.toril.data = recurso('superficie.json');
  estilo.sources = {toril: estilo.sources.toril};
  estilo.layers = estilo.layers.filter(c => !c.source || c.source === 'toril');
  // No site, algumas cidades são substituídas por marcadores da aventura solo.
  for (const camada of estilo.layers) {
    if (['cidades-pontos','cidades-nomes'].includes(camada.id)) {
      camada.filter = ['==',['get','tipo'],'cidade'];
    }
  }
  return estilo;
}

export function montarAtlas(raiz) {
  raiz.className = 'peregrinos-atlas';
  raiz.innerHTML = `
    <header>
      <strong>TORIL</strong>
      <form role="search">
        <input type="search" placeholder="Buscar localidade…" aria-label="Localidade" autocomplete="off" disabled>
        <div class="sugestoes"></div>
      </form>
      <button type="button">Hillsfar</button>
      <button type="button">Mundo</button>
    </header>
    <div class="cartografia"></div>
    <output>Carregando Toril…</output>`;
  const campo = raiz.querySelector('input');
  const lista = raiz.querySelector('.sugestoes');
  const aviso = raiz.querySelector('output');
  const palco = raiz.querySelector('.cartografia');
  const [inicio, mundo] = raiz.querySelectorAll('header button');
  const controle = new AbortController();
  let mapa, observador;
  function falha(erro) {
    if (controle.signal.aborted) return;
    aviso.textContent = 'Falha ao carregar o atlas. Confira os arquivos do módulo e o suporte a WebGL.';
    console.error('Atlas de Toril', erro);
  }

  async function iniciar() {
    const resposta = await fetch(recurso('indice.json'), {signal:controle.signal});
    if (!resposta.ok) throw Error(resposta.statusText);
    const { lugares } = await resposta.json();
    if (controle.signal.aborted) return;
    const centro = lugares.find(l => l.nome === 'Hillsfar').coordinates;
    mapa = new Mapa({
      container:palco, style:estiloBase(), center:centro, zoom:7.45,
      minZoom:1.1, maxZoom:20, renderWorldCopies:false,
      maxBounds:[[-179.9,-77],[179.9,82]], dragRotate:false, maxPitch:0
    });
    mapa.on('error', evento => falha(evento.error));
    mapa.once('load', () => { if (aviso.textContent.startsWith('Carregando')) aviso.textContent = ''; });
    mapa.touchZoomRotate.disableRotation();
    mapa.addControl(new NavigationControl({showCompass:false}));
    observador = new ResizeObserver(() => mapa.resize());
    observador.observe(palco);
    const detalhe = new Popup({focusAfterOpen:false,offset:9});
    function selecionar(local) {
      lista.replaceChildren();
      campo.value = local.nome;
      mapa.easeTo({center:local.coordinates,zoom:9});
      detalhe.setLngLat(local.coordinates).setText(local.nome).addTo(mapa);
    }
    inicio.onclick = () => {
      detalhe.remove();
      campo.value = '';
      mapa.easeTo({center:centro,zoom:7.45});
    };
    mundo.onclick = () => {
      detalhe.remove();
      campo.value = '';
      mapa.fitBounds([[-179,-76],[179,81]]);
    };
    campo.disabled = false;
    function pesquisar() {
      lista.replaceChildren();
      const termo = normalizar(campo.value);
      if (!termo) return;
      const resultados = lugares.filter(l => [l.nome,l.alias].some(n => normalizar(n).includes(termo)));
      resultados.sort((a,b) => Number(normalizar(b.nome)===termo)-Number(normalizar(a.nome)===termo));
      for (const local of resultados.slice(0,8)) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.textContent = local.nome;
        botao.onclick = () => selecionar(local);
        lista.append(botao);
      }
      if (!resultados.length) lista.textContent = 'Nenhuma localidade encontrada.';
    }
    campo.oninput = campo.onfocus = pesquisar;
    campo.form.onfocusout = e => {
      if (!campo.form.contains(e.relatedTarget)) lista.replaceChildren();
    };
    campo.form.onsubmit = evento => {
      evento.preventDefault();
      lista.firstElementChild?.click();
    };
    mapa.on('click', evento => {
      lista.replaceChildren();
      const [cidade] = mapa.queryRenderedFeatures(evento.point,{layers:['cidades-pontos','cidades-nomes']});
      if (cidade) detalhe.setLngLat(evento.lngLat).setText(cidade.properties.nome).addTo(mapa);
    });
  }
  iniciar().catch(falha);
  return () => {
    controle.abort();
    observador?.disconnect();
    mapa?.remove();
  };
}
