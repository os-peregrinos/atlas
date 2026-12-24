import { montarCampanha } from './campanha-mapa.js';
import { montarPavimentos, atualizarFeicoes, graduarDetalhes, definirVisibilidade } from './camadas.js';
import { prepararViagens } from './viagens.js';
import { criarMapa } from './camera.js';
import { registrarPadroes } from './padroes.js';
import { buscar, indexar, pontos, validarAtlas } from './nucleo.js';
import { estiloDeToril } from './estilo.js';
import { obterMundo } from './mundos.js';
import { ferramentas } from './ferramentas.js';
import { icones } from './icones.js';

const cache = new Map();
async function carregar(indice,signal) {
  if (!cache.has(indice)) {
    const resposta = await fetch(indice,{signal});
    if (!resposta.ok) throw Error(resposta.statusText);
    const dados = await resposta.json();
    cache.set(indice,{dados,indiceBase:dados.lugares.map(indexar)});
  }
  return cache.get(indice);
}

function interfaceMapa(raiz) {
  raiz.classList.add('peregrinos-atlas');
  raiz.innerHTML = `
    <header>
      <strong></strong>
      <form role="search">
        <span class="lupa">${icones.procurar}</span>
        <input type="search" placeholder="Procurar lugar ou apelido…" aria-label="Localidade" autocomplete="off" disabled>
        <div class="sugestoes"></div>
      </form>
      <select class="pavimento" aria-label="Pavimento" hidden></select>
      <nav class="grupo-menu viajar" aria-label="Viajar">
        <button class="inicio" title="Voltar à vista inicial">${icones.inicio}<span>Início</span></button>
        <button class="mundo" title="Ver o mundo inteiro">${icones.mundo}<span>Mundo</span></button>
      </nav>
      <nav class="grupo-menu ferramentas" aria-label="Ferramentas">
        <button class="abrir-ferramentas" aria-expanded="false" aria-haspopup="menu" title="Corda de medir, lentes e tela cheia">${icones.ferramentas}<span>Ferramentas</span></button>
        <div class="menu-ferramentas" role="menu" hidden>
          <button class="medir" role="menuitemcheckbox" aria-pressed="false" title="Medir distâncias e tempo de viagem" disabled>${icones.corda}<span>Corda de medir</span></button>
          <button class="camadas" role="menuitem" aria-expanded="false" title="Escolher o que aparece no mapa">${icones.lentes}<span>Lentes</span></button>
          <button class="tela" role="menuitem" title="Tela cheia">${icones.tela}<span>Tela cheia</span></button>
        </div>
      </nav>
    </header>
    <div class="regua" hidden><span class="total"></span><button class="desfazer">Desfazer</button>
      <button class="limpar">Limpar</button><button class="fixar" title="Concluir a medida. Clique no mapa para iniciar outra.">Concluir</button>
      <select class="ritmo" title="Ritmo da marcha"><option value="lento">Lento</option><option value="normal" selected>Normal</option><option value="rapido">Rápido</option></select>
      <span class="tempo-viagem"></span><button class="viajar" hidden disabled title="Avançar o relógio do mundo pelo tempo desta marcha (só o mestre)">Viajar este trecho</button></div>
    <div class="quadro">
      <div class="cartografia"></div>
      <div class="navegacao"><button class="voltar" title="Vista anterior">←</button><button class="avancar" title="Próxima vista">→</button></div>
      <div class="escala"></div>
      <aside hidden>
        <b>Camadas</b><div class="opcoes"></div>
        <details class="chave-mapa"><summary>Legenda</summary>
          <p>● Povoação · ◉ Local da campanha</p>
          <p>Traço contínuo para vias percorridas, tracejado para trilhas ou vias de referência e pontilhado para trechos fora da via.</p>
          <p>O símbolo ? marca um trecho de caminho incerto. As distâncias são aproximadas.</p>
        </details>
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

export function montarMapa(raiz, entrada, {Mapa, NavigationControl, Popup, base:recursos}) {
  const {locais:inicial,...integracao} = entrada;
  let atlas = inicial ? validarAtlas(inicial) : null;
  const mundo = obterMundo(entrada.mundo ?? atlas?.mundo);
  const estilo = estiloDeToril(recursos);
  const indice = recursos+mundo.indice;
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
  const chave = ['atlas',mundo.id,integracao.campanha ?? atlas?.campanha,integracao.perspectiva].join('/');
  let preferencias = {};
  try { preferencias = JSON.parse(localStorage.getItem(chave)) ?? {}; } catch {}
  function salvar() {
    try { localStorage.setItem(chave, JSON.stringify(preferencias)); } catch {}
  }
  const visiveis = preferencias.camadas ??= {};
  let projetarEntidades, sequencia, viagensAtivas, mapa, observador, detalhe, atualizar, selecionado, base, campanha = [], locais = new Map();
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
      projetarEntidades?.(novo.entidades);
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
  // Menu de ferramentas: abre e fecha no botão, fecha ao escolher, com Esc ou ao clicar fora.
  const abrirFerramentas = obter('.abrir-ferramentas'), menuFerramentas = obter('.menu-ferramentas');
  const mostrarFerramentas = aberto => { menuFerramentas.hidden = !aberto; abrirFerramentas.setAttribute('aria-expanded', String(aberto)); };
  abrirFerramentas.onclick = () => mostrarFerramentas(menuFerramentas.hidden);
  menuFerramentas.addEventListener('click', () => mostrarFerramentas(false), {signal});
  raiz.addEventListener('pointerdown', e => { if (!e.target.closest('.ferramentas')) mostrarFerramentas(false); }, {signal});
  raiz.addEventListener('keydown', e => { if (e.key === 'Escape' && !menuFerramentas.hidden) { e.stopPropagation(); mostrarFerramentas(false); abrirFerramentas.focus(); } }, {signal});
  // Modo foco: cinco segundos sem mexer o mouse, o HUD se recolhe e fica só o mapa, a hora e o acontecimento.
  // Não se recolhe com um painel, menu ou campo em uso, nem com o mouse parado sobre o próprio HUD.
  let quieto = 0;
  const emUso = () => raiz.querySelector('.codice, aside:not([hidden]), .menu-ferramentas:not([hidden]), .regua:not([hidden]), .legenda-mapa:not([hidden]), .ficha-info:not([hidden]), .carta-jornada:not([hidden]), .detalhes-mesa:not([hidden]), header:hover, .linha-tempo:hover, .retratos:hover')
    || document.activeElement?.matches?.('input:not([type=range]), select, textarea') && raiz.contains(document.activeElement);
  const adormecer = () => { if (emUso()) acordar(); else raiz.classList.add('hud-quieto'); };
  const acordar = () => { raiz.classList.remove('hud-quieto'); clearTimeout(quieto); quieto = setTimeout(adormecer, 5000); };
  for (const evento of ['pointermove', 'pointerdown', 'keydown', 'wheel', 'focusin']) raiz.addEventListener(evento, acordar, {signal, passive:true});
  signal.addEventListener('abort', () => clearTimeout(quieto));
  acordar();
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
      const aplicar = ()=>definirVisibilidade(mapa, existentes, caixa.checked);
      if (!caixa.checked) aplicar();
      caixa.onchange = ()=>{ visiveis[nome]=caixa.checked; aplicar(); salvar(); };
      linha.append(caixa,nome);
      obter('.opcoes').append(linha);
    }
  }
  async function iniciar() {
    const {dados,indiceBase} = await carregar(indice,signal);
    if (signal.aborted) return;
    const porNome = new Map(indiceBase.map(item=>[item.local.nome,item]));
    const {limites} = mundo;
    const viagens = viagensAtivas = integracao.viagens ? prepararViagens(raiz,integracao.viagens,dados,integracao) : null;
    if (!viagens) for (const camada of estilo.layers) {
      if (mundo.cidades.includes(camada.id)) camada.filter = ['==',['get','tipo'],'cidade'];
    }
    graduarDetalhes(estilo);
    estilo.projection = {type:mundo.projecao};
    const inicio = viagens?.inicio ?? {center:mundo.centro,zoom:mundo.zoom};
    mapa = criarMapa(Mapa,{container:palco,style:estilo,...(preferencias.camera ?? inicio),maxBounds:limites});
    mapa.on('error',e=>falha(e.error));
    registrarPadroes(mapa);
    mapa.touchZoomRotate.disableRotation();
    mapa.addControl(new NavigationControl({showCompass:true}));
    observador = new ResizeObserver(()=>mapa.resize());
    observador.observe(palco);
    detalhe = new Popup({focusAfterOpen:false,offset:9});
    const historico = viagens?.conectar(mapa,detalhe,preferencias.camera);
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
    const possuiTrajeto = id => integracao.visao?.()?.mapa?.pontos.some(p => p.registro_id === id || p.pertence_a === id);
    function selecionar(local,mover=true) {
      if (mover) limpar();
      selecionado = local.id;
      if (mover || !campo.matches(':focus')) campo.value = local.nome;
      const centro = local.geometria?.coordinates ?? local.coordinates;
      aviso.textContent = local.episodio ? [local.nome,local.data,local.horario,local.situacao,
        local.geometria ? local.precisao : possuiTrajeto(local.id) ? 'No caminho percorrido' : 'Posição indeterminada'].join(' · ') : '';
      if (mover && local.episodio && integracao.visao?.()?.registros?.some(f => f.id === local.id)) {
        integracao.aoAbrir?.(local.id,local.nome);
        if (!centro) sequencia?.focar(local.id,local.nome);
      }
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
        botao.dataset.local=local.id;
        botao.textContent = local.nome+(local.geometria || possuiTrajeto(local.id)?'':' · sem posição');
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
      atualizarFeicoes(mapa,'campanha',pontos(atlas ?? {locais:[]}));
      const exibidos = registros.querySelectorAll('[data-local]');
      if (anteriores.size!==locais.size || (atlas?.locais ?? []).slice(pagina*8,pagina*8+8).some((l,i)=>{
        const antigo=anteriores.get(l.id);
        return antigo?.nome!==l.nome || Boolean(antigo?.geometria)!==Boolean(l.geometria) ||
          exibidos[i]?.dataset.local!==l.id;
      })) listar();
      if (selecionado) {
        if (locais.has(selecionado)) selecionar(locais.get(selecionado),false);
        else limpar();
      }
      if (lista.childElementCount) pesquisar();
    };
    atualizar();
    mapa.once('load',()=>{
      if (aviso.textContent.startsWith('Carregando')) aviso.textContent = '';
      atualizarFeicoes(mapa,'campanha',pontos(atlas ?? {locais:[]}));
      const origem = {campanha:integracao.campanha ?? atlas?.campanha ?? mundo.id,perspectiva:integracao.perspectiva ?? 'publica',mundo:mundo.id,revisao:-1};
      const aplicar = montarPavimentos(raiz,mapa,origem);
      let revisao = 0, anterior;
      projetarEntidades = dados=>{
        if (anterior===dados) return;
        aplicar({...origem,versao:1,revisao:++revisao,dados:dados ?? {type:'FeatureCollection',features:[]}});
        anterior = dados;
      };
      projetarEntidades(atlas?.entidades ?? integracao.entidades);
      raiz.addEventListener('atlas:cena',evento=>{
        try { aplicar(evento.detail); }
        catch(erro) { estado.textContent = 'Última cópia mantida · '+erro.message; }
      },{signal});
      historico?.carregar();
      configurarCamadas();
      raiz.dispatchEvent(new Event('atlas:carregado'));
      if (integracao.visao) {
        sequencia = montarCampanha(raiz,mapa,{raio:mundo.raio,mestre:integracao.mestre,aoAbrir:integracao.aoAbrir,retratoDe:integracao.retratoDe,preferencias:integracao.hud});
        sequencia.definir(integracao.visao(),!preferencias.camera);
        raiz.addEventListener('atlas:visao',e=>{ sequencia.definir(integracao.visao(),e.detail.voar); listar(); },{signal});
        raiz.addEventListener('atlas:focar',e=>sequencia.focar(e.detail.registro_id,e.detail.nome),{signal});
      }
      raiz.addEventListener('atlas:viagens',e=>{
        try {
          if (!historico || e.detail.campanha!==integracao.campanha || e.detail.perspectiva!==integracao.perspectiva) throw Error('Recorte incompatível.');
          historico.substituir(e.detail.viagens);
          estado.textContent = 'Sincronizado às '+new Date().toLocaleTimeString('pt-BR');
        } catch (erro) { estado.textContent = 'Última cópia mantida · '+erro.message; }
      },{signal});
    });
    obter('.inicio').onclick = ()=>{ limpar(); mapa.easeTo(inicio); };
    obter('.mundo').onclick = ()=>{ limpar(); mapa.fitBounds(limites); };
    campo.disabled = false;
    let opcoes;
    function pesquisar() {
      lista.replaceChildren();
      if (!campo.value.trim()) { opcoes = null; return; }
      const indices = historico ? [opcoes ??= historico.opcoesDeBusca().map(indexar)] : [campanha,base];
      for (const local of buscar(campo.value,indices)) {
        const botao = document.createElement('button');
        botao.type = 'button';
        botao.textContent = local.nome;
        botao.onclick = ()=>{
          if (!local.abrir) return selecionar(local.id ? locais.get(local.id) : local);
          limpar();
          local.abrir();
        };
        lista.append(botao);
      }
      if (!lista.childElementCount) lista.textContent = 'Nenhuma localidade encontrada.';
    }
    campo.oninput = e=>{ if (!e.isTrusted) opcoes=null; pesquisar(); };
    campo.onfocus = pesquisar;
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
      const [entidade] = mapa.queryRenderedFeatures(e.point,{layers:['entidades-circle','entidades-line','entidades-fill'].filter(id=>mapa.getLayer(id))});
      if (entidade) {
        const p = entidade.properties;
        detalhe.setLngLat(e.lngLat).setText([p.nome ?? p.tipo,p.precisao].filter(Boolean).join(' · ')).addTo(mapa);
        return;
      }
      if (historico) return historico.clicar(e);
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
    sequencia?.liberar();
    viagensAtivas?.liberar();
    observador?.disconnect();
    detalhe?.remove();
    mapa?.remove();
    raiz.replaceChildren();
  };
}
