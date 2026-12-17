import { buscar, diferenca, indexar, pontos, validarAtlas } from './nucleo.js';
import { toril } from './mundos.js';
import { ferramentas } from './ferramentas.js';

const cache = new Map();
async function carregar(indice,signal) {
  if (!cache.has(indice)) {
    const resposta = await fetch(indice,{signal});
    if (!resposta.ok) throw Error(resposta.statusText);
    const {lugares} = await resposta.json();
    cache.set(indice,lugares.map(indexar));
  }
  return cache.get(indice);
}

function interfaceMapa(raiz) {
  raiz.classList.add('peregrinos-atlas');
  raiz.innerHTML = `
    <header>
      <strong></strong>
      <form role="search">
        <input type="search" placeholder="Buscar lugar ou apelido…" aria-label="Localidade" autocomplete="off" disabled>
        <div class="sugestoes"></div>
      </form>
      <button class="inicio" title="Voltar à vista inicial">Início</button>
      <button class="mundo">Mundo</button>
      <button class="medir" aria-pressed="false" disabled>Régua</button>
      <button class="camadas" aria-expanded="false">Camadas</button>
      <button class="tela" title="Tela cheia" aria-label="Tela cheia">⛶</button>
    </header>
    <div class="regua" hidden><span class="total"></span><button class="desfazer">Desfazer</button>
      <button class="limpar">Limpar</button><button class="fixar" title="Concluir a medida. Clique no mapa para iniciar outra.">Concluir</button></div>
    <div class="quadro">
      <div class="cartografia"></div>
      <div class="navegacao"><button class="voltar" title="Vista anterior">←</button><button class="avancar" title="Próxima vista">→</button></div>
      <div class="escala"></div>
      <aside hidden>
        <b>Camadas</b><div class="opcoes"></div>
        <b>Ir para coordenadas</b>
        <form class="destino">
          <input type="number" name="longitude" aria-label="Longitude" placeholder="Longitude" step="any" required>
          <input type="number" name="latitude" aria-label="Latitude" placeholder="Latitude" step="any" required>
          <button>Ir</button>
        </form>
        <button class="favoritar">☆ Salvar esta vista</button><div class="favoritos"></div>
      </aside>
    </div>
    <output aria-live="polite">Carregando mapa…</output>
    <div class="locais-campanha"></div>
    <footer><span class="cursor" title="Longitude, latitude"></span>
      <select class="unidade" aria-label="Unidade da régua e da escala"><option>mi</option><option>ft</option></select>
      <span class="estado"></span></footer>`;
}

export function montarMapa(raiz, atlas, {Mapa, NavigationControl, Popup, estilo, indice, mundo=toril}) {
  interfaceMapa(raiz);
  const obter = seletor=>raiz.querySelector(seletor);
  obter('strong').textContent = mundo.nome.toUpperCase();
  const campo = obter('input');
  const lista = obter('.sugestoes');
  const aviso = obter('output');
  const estado = obter('.estado');
  const palco = obter('.cartografia');
  const registros = obter('.locais-campanha');
  const controle = new AbortController();
  const {signal} = controle;
  const chave = ['atlas',mundo.id,globalThis.game?.world?.id ?? atlas?.campanha,globalThis.game?.user?.id].join('/');
  let preferencias = {};
  try { preferencias = JSON.parse(localStorage.getItem(chave)) ?? {}; } catch {}
  function salvar() {
    try { localStorage.setItem(chave, JSON.stringify(preferencias)); } catch {}
  }
  const visiveis = preferencias.camadas ??= {};
  let mapa, observador, detalhe, atualizar, selecionado, base, campanha = [], locais = new Map();
  function falha(erro) {
    if (signal.aborted) return;
    estado.textContent = 'Falha na cartografia. Confira os dados e o suporte a WebGL.';
    console.error('Atlas',erro);
  }
  raiz.addEventListener('atlas:atualizar',evento=>{
    try {
      const novo = validarAtlas(evento.detail);
      if (novo.mundo!==mundo.id || atlas && (novo.campanha!==atlas.campanha || novo.destino!==atlas.destino))
        throw Error('Origem divergente.');
      atlas = novo;
      atualizar?.();
      estado.textContent = 'Sincronizado às '+new Date().toLocaleTimeString('pt-BR');
    } catch (erro) { estado.textContent = 'Última cópia mantida · '+erro.message; }
  },{signal});
  obter('.tela').onclick = async ()=>{
    try {
      if (document.fullscreenElement===raiz) await document.exitFullscreen();
      else await raiz.requestFullscreen();
    } catch { estado.textContent = 'Tela cheia indisponível neste navegador.'; }
  };
  obter('.camadas').onclick = e=>{
    const painel = obter('aside');
    painel.hidden = !painel.hidden;
    e.currentTarget.setAttribute('aria-expanded',String(!painel.hidden));
  };
  function configurarCamadas() {
    for (const [nome,ids] of Object.entries(mundo.camadas)) {
      const existentes = ids.filter(id=>mapa.getLayer(id));
      if (!existentes.length) continue;
      const linha = document.createElement('label');
      const caixa = document.createElement('input');
      caixa.type = 'checkbox';
      caixa.checked = visiveis[nome]!==false;
      const aplicar = ()=>existentes.forEach(id=>mapa.setLayoutProperty(id,'visibility',caixa.checked?'visible':'none'));
      if (!caixa.checked) aplicar();
      caixa.onchange = ()=>{ visiveis[nome]=caixa.checked; aplicar(); salvar(); };
      linha.append(caixa,nome);
      obter('.opcoes').append(linha);
    }
  }
  async function iniciar() {
    const indiceBase = await carregar(indice,signal);
    if (signal.aborted) return;
    const porNome = new Map(indiceBase.map(item=>[item.local.nome,item]));
    const {fonte,limites} = mundo;
    // 'vila' leva a arte local da campanha (construções, copas, estradas) com o mesmo estilo da aventura solo.
    estilo.sources = {[fonte]:estilo.sources[fonte], vila:estilo.sources.vila};
    estilo.layers = estilo.layers.filter(c=>!c.source || c.source===fonte || c.source==='vila');
    for (const camada of estilo.layers) {
      if (mundo.cidades.includes(camada.id)) camada.filter = ['==',['get','tipo'],'cidade'];
    }
    estilo.projection = {type:mundo.projecao};
    const inicio = {center:mundo.centro,zoom:mundo.zoom};
    mapa = new Mapa({container:palco,style:estilo,...(preferencias.camera ?? inicio),
      minZoom:1.1,maxZoom:20,renderWorldCopies:false,maxBounds:limites,dragRotate:false,maxPitch:0});
    mapa.on('error',e=>falha(e.error));
    mapa.touchZoomRotate.disableRotation();
    mapa.addControl(new NavigationControl({showCompass:true}));
    observador = new ResizeObserver(()=>mapa.resize());
    observador.observe(palco);
    detalhe = new Popup({focusAfterOpen:false,offset:9});
    const destino = obter('.destino');
    ['longitude','latitude'].forEach((nome,i)=>{
      destino.elements[nome].min = limites[0][i];
      destino.elements[nome].max = limites[1][i];
    });
    const medir = ferramentas(raiz,mapa,mundo,preferencias,salvar,signal);
    function limpar() {
      selecionado = null;
      detalhe.remove();
      aviso.textContent = campo.value = '';
      lista.replaceChildren();
    }
    function selecionar(local,mover=true) {
      if (mover) limpar();
      selecionado = local.id;
      if (mover || !campo.matches(':focus')) campo.value = local.nome;
      const centro = local.geometria?.coordinates ?? local.coordinates;
      aviso.textContent = local.episodio ? [local.nome,'EP '+local.episodio,local.data,local.horario,local.situacao,
        local.geometria ? local.precisao : 'Posição indeterminada'].join(' · ') : '';
      if (!centro) return detalhe.remove();
      if (mover) mapa.easeTo({center:centro,zoom:Math.max(9,mapa.getZoom())});
      if (mover || detalhe.isOpen()) detalhe.setLngLat(centro).setText(local.nome).addTo(mapa);
    }
    let pagina = 0;
    function listar() {
      const itens = atlas?.locais ?? [];
      const tamanho = 8;
      pagina = Math.min(pagina,Math.max(0,Math.ceil(itens.length/tamanho)-1));
      const botoes = itens.slice(pagina*tamanho,(pagina+1)*tamanho).map(local=>{
        const botao = document.createElement('button');
        botao.textContent = local.nome+(local.geometria?'':' · sem posição');
        botao.onclick = ()=>selecionar(locais.get(local.id));
        return botao;
      });
      if (itens.length>tamanho) for (const passo of [-1,1]) {
        const botao = document.createElement('button');
        botao.textContent = passo<0?'‹':'›';
        botao.disabled = passo<0?!pagina:(pagina+1)*tamanho>=itens.length;
        botao.onclick = ()=>{ pagina+=passo; listar(); registros.scrollLeft=0; };
        if (passo<0) botoes.unshift(botao);
        else botoes.push(botao);
      }
      registros.replaceChildren(...botoes);
    }
    const indices = new Map();
    atualizar = ()=>{
      const anteriores = locais;
      locais = new Map();
      const nomes = new Set();
      campanha = [];
      for (const local of atlas?.locais ?? []) {
        locais.set(local.id,local);
        nomes.add(local.nome);
        const anterior = indices.get(local.id);
        if (anterior?.local.nome!==local.nome) indices.set(local.id,indexar({...local,alias:porNome.get(local.nome)?.local.alias}));
        campanha.push(indices.get(local.id));
      }
      for (const id of anteriores.keys()) if (!locais.has(id)) indices.delete(id);
      base = indiceBase.filter(item=>!nomes.has(item.local.nome));
      const origem = mapa.getSource('campanha');
      if (origem) {
        const delta = diferenca(anteriores,locais);
        if (delta.add.length || delta.remove.length || delta.update.length) origem.updateData(delta).catch(falha);
      }
      listar();
      if (selecionado) {
        if (locais.has(selecionado)) selecionar(locais.get(selecionado),false);
        else limpar();
      }
      if (lista.childElementCount) pesquisar();
    };
    atualizar();
    mapa.once('load',()=>{
      if (aviso.textContent.startsWith('Carregando')) aviso.textContent = '';
      mapa.addSource('campanha',{type:'geojson',data:pontos(atlas ?? {locais:[]})});
      mapa.addLayer({id:'locais-campanha',source:'campanha',type:'circle',
        paint:{'circle-radius':['interpolate',['linear'],['zoom'],2,3,9,6],'circle-color':'#953d24','circle-stroke-color':'#fff2cb','circle-stroke-width':2}});
      configurarCamadas();
      raiz.dispatchEvent(new CustomEvent('atlas:mapa',{detail:mapa}));
    });
    obter('.inicio').onclick = ()=>{ limpar(); mapa.easeTo(inicio); };
    obter('.mundo').onclick = ()=>{ limpar(); mapa.fitBounds(limites); };
    campo.disabled = false;
    function pesquisar() {
      lista.replaceChildren();
      if (!campo.value.trim()) return;
      for (const local of buscar(campo.value,[campanha,base])) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.textContent = local.nome;
        botao.onclick = ()=>selecionar(local.id ? locais.get(local.id) : local);
        lista.append(botao);
      }
      if (!lista.childElementCount) lista.textContent = 'Nenhuma localidade encontrada.';
    }
    campo.oninput = campo.onfocus = pesquisar;
    campo.form.onfocusout = e=>{ if (!campo.form.contains(e.relatedTarget)) lista.replaceChildren(); };
    campo.form.onkeydown = e=>{
      if (e.key==='Escape') { lista.replaceChildren(); e.stopPropagation(); }
      if (['ArrowDown','ArrowUp'].includes(e.key)) {
        e.preventDefault();
        (e.target===campo ? lista.firstElementChild : e.key==='ArrowUp' ? e.target.previousElementSibling ?? campo : e.target.nextElementSibling)?.focus();
      }
    };
    campo.form.onsubmit = e=>{ e.preventDefault(); lista.firstElementChild?.click(); };
    mapa.on('click',e=>{
      if (medir(e.lngLat.toArray())) return;
      limpar();
      const layers = ['locais-campanha',...mundo.cidades].filter(id=>mapa.getLayer(id));
      const [cidade] = mapa.queryRenderedFeatures(e.point,{layers});
      if (!cidade) return;
      const local = locais.get(cidade.properties.id);
      if (local) selecionar(local);
      else detalhe.setLngLat(e.lngLat).setText(cidade.properties.nome).addTo(mapa);
    });
  }
  iniciar().catch(falha);
  return ()=>{
    controle.abort();
    observador?.disconnect();
    detalhe?.remove();
    mapa?.remove();
    raiz.replaceChildren();
  };
}
