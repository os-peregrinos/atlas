import { pontos } from './nucleo.js';
const normalizar = texto => texto.trim().normalize('NFD').replace(/\p{M}/gu,'').toLowerCase();

function estiloBase(estilo) {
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

export function montarMapa(raiz, atlas, {Mapa, NavigationControl, Popup, estilo, indice}) {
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
  let atualizarLocais;
  raiz.addEventListener('atlas:atualizar', evento => {
    atlas = evento.detail;
    atualizarLocais?.();
  }, {signal:controle.signal});
  function falha(erro) {
    if (controle.signal.aborted) return;
    aviso.textContent = 'Falha ao carregar o atlas. Confira os arquivos do módulo e o suporte a WebGL.';
    console.error('Atlas de Toril', erro);
  }

  async function iniciar() {
    const resposta = await fetch(indice, {signal:controle.signal});
    if (!resposta.ok) throw Error(resposta.statusText);
    const { lugares } = await resposta.json();
    if (controle.signal.aborted) return;
    const centro = lugares.find(l => l.nome === 'Hillsfar').coordinates;
    mapa = new Mapa({
      container:palco, style:estiloBase(estilo), center:centro, zoom:7.45,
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
    if (atlas) {
      const registros = document.createElement('div');
      registros.className = 'locais-campanha';
      palco.after(registros);
      const base = [...lugares];
      atualizarLocais = () => {
        registros.replaceChildren();
        lista.replaceChildren();
        detalhe.remove();
        aviso.textContent = '';
        lugares.splice(0,lugares.length,...base);
        for (const local of atlas.locais) {
          const botao = document.createElement('button');
          botao.type = 'button';
          botao.textContent = local.nome + (local.geometria ? '' : ' · sem posição');
          botao.onclick = () => selecionar(local);
          registros.append(botao);
          const indice = lugares.findIndex(l => l.nome === local.nome);
          const item = {...local,alias:lugares[indice]?.alias ?? local.nome};
          if (indice < 0) lugares.push(item);
          else lugares[indice] = item;
        }
        mapa.getSource('campanha')?.setData(pontos(atlas));
      };
      atualizarLocais();
      mapa.once('load', () => {
        mapa.addSource('campanha',{type:'geojson',data:pontos(atlas)});
        mapa.addLayer({id:'locais-campanha',source:'campanha',type:'circle',
          paint:{'circle-radius':6,'circle-color':'#953d24','circle-stroke-color':'#fff2cb','circle-stroke-width':2}});
      });
    }
    function selecionar(local) {
      lista.replaceChildren();
      campo.value = local.nome;
      detalhe.remove();
      const centroLocal = local.geometria?.coordinates ?? local.coordinates;
      aviso.textContent = local.episodio ? [local.nome,'EP '+local.episodio,local.data,local.horario,local.situacao,
        local.geometria ? local.precisao : 'Posição indeterminada'].join(' · ') : '';
      if (!centroLocal) return;
      mapa.easeTo({center:centroLocal,zoom:9});
      detalhe.setLngLat(centroLocal).setText(local.nome).addTo(mapa);
    }
    inicio.onclick = () => {
      aviso.textContent = '';
      detalhe.remove();
      campo.value = '';
      mapa.easeTo({center:centro,zoom:7.45});
    };
    mundo.onclick = () => {
      aviso.textContent = '';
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
      const camadas = ['locais-campanha','cidades-pontos','cidades-nomes'].filter(id => mapa.getLayer(id));
      const [cidade] = mapa.queryRenderedFeatures(evento.point,{layers:camadas});
      const local = atlas?.locais.find(l=>l.id===cidade?.properties.id || l.nome===cidade?.properties.nome);
      if (local) return selecionar(local);
      aviso.textContent = '';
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
