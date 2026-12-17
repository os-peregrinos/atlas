import { montarAtlas } from './atlas.js';
import { consultar, sincronizar } from './persistencia.js';

import { acompanharCalendario } from './calendario.js';
import { obterMundo } from './mundos.js';
import { consultarRegistros, sincronizarRegistros, montarRegistros } from './registros.js';

class JanelaAtlas extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: 'atlas',
    window: { title: 'Atlas', icon: 'fa-solid fa-map', resizable: true },
    position: { width: Math.min(innerWidth - 40, 1200), height: Math.min(innerHeight - 60, 800) }
  };

  async _renderHTML() {
    return document.createElement('section');
  }

  _replaceHTML(secao, conteudo) {
    this.liberar?.();
    conteudo.replaceChildren(secao);
    if (!game.user.isGM) {
      secao.className = 'peregrinos-atlas jogador';
      const cabecalho = document.createElement('header');
      cabecalho.innerHTML = '<strong>REGISTROS</strong>';
      secao.append(cabecalho);
      const liberarRegistros = montarRegistros(secao, consultarRegistros());
      this.liberar = liberarRegistros;
      return;
    }
    const {atlas,revisao:inicial} = consultar();
    const liberarMapa = montarAtlas(secao, atlas);
    const arquivo = document.createElement('input');
    arquivo.type = 'file';
    arquivo.accept = '.json';
    const importar = document.createElement('button');
    importar.type = 'button';
    importar.textContent = 'Importar';
    importar.title = 'Importar cartografia da campanha';
    importar.onclick = () => arquivo.click();
    arquivo.onchange = async () => {
      try {
        if (!arquivo.files.length) return;
        const {revisao} = consultar();
        const dados = JSON.parse(await arquivo.files[0].text());
        if (!confirm('Aplicar '+dados.locais.length+' locais de '+dados.campanha+' sobre a revisão '+revisao+'?')) return;
        const salvo = await sincronizar(dados,revisao);
        ui.notifications.info('Atlas sincronizado. Revisão '+salvo.revisao);
      } catch (erro) {
        ui.notifications.error(erro.message);
      } finally { arquivo.value = ''; }
    };
    secao.querySelector('header').append(importar);
    const botaoRegistros = document.createElement('button');
    botaoRegistros.type = 'button';
    botaoRegistros.textContent = 'Registros';
    botaoRegistros.title = 'NPCs, itens, documentos e dossiês';
    let liberarRegistros = null;
    botaoRegistros.setAttribute('aria-expanded','false');
    botaoRegistros.onclick = () => {
      if (liberarRegistros) { liberarRegistros(); liberarRegistros = null; }
      else liberarRegistros = montarRegistros(secao.querySelector('.quadro') ?? secao, consultarRegistros());
      botaoRegistros.setAttribute('aria-expanded', String(!!liberarRegistros));
    };
    secao.querySelector('header').append(botaoRegistros);
    const liberarCalendario = acompanharCalendario(secao,obterMundo(atlas?.mundo).calendario);
    const estado = secao.querySelector('.estado');
    let ultima = inicial;
    estado.textContent = inicial ? 'Diário · revisão '+inicial : 'Aguardando cartografia';
    const atualizar = ()=>{
      try {
        const atual = consultar();
        if (!atual.atlas || atual.revisao<ultima) throw Error('Diário ausente ou revisão anterior.');
        secao.dispatchEvent(new CustomEvent('atlas:atualizar',{detail:atual.atlas}));
        if (estado.textContent.startsWith('Sincronizado')) {
          ultima = atual.revisao;
          estado.textContent += ' · revisão '+ultima;
        }
      } catch (erro) { estado.textContent = 'Última cópia mantida · '+erro.message; }
    };
    const diarioAlterado = diario=>{
      if (diario.getFlag('atlas','cartografia')) atualizar();
    };
    const desconectar = ()=>{ estado.textContent = 'Foundry desconectado · cópia local'; };
    const eventos = ['createJournalEntry','updateJournalEntry','deleteJournalEntry'];
    for (const evento of eventos) Hooks.on(evento,diarioAlterado);
    game.socket?.on('disconnect',desconectar);
    game.socket?.on('connect',atualizar);
    this.liberar = () => {
      for (const evento of eventos) Hooks.off(evento,diarioAlterado);
      game.socket?.off('disconnect',desconectar);
      game.socket?.off('connect',atualizar);
      liberarRegistros?.();
      liberarCalendario?.();
      liberarMapa();
    };
  }

  _onClose(opcoes) {
    this.liberar?.();
    this.liberar = null;
    super._onClose(opcoes);
  }
}

let janela;
function abrir() {
  janela ??= new JanelaAtlas();
  return janela.render({force:true});
}

Hooks.once('init', () => {
  for (const [id,nome,seletor] of [['buscar','Buscar no Atlas','input[type=search]'],['medir','Medir distância','.medir'],['camadas','Alternar camadas','.camadas']]) {
    game.keybindings.register('atlas',id,{name:nome,restricted:true,editable:[],onDown:()=>{
      const alvo = document.querySelector('#atlas .peregrinos-atlas '+seletor);
      if (!alvo || alvo.disabled) return false;
      if (id==='buscar') alvo.focus();
      else alvo.click();
      return true;
    }});
  }
  game.modules.get('atlas').api = { abrir, consultar, sincronizar, consultarRegistros, sincronizarRegistros };
  game.keybindings.register('atlas', 'abrir', {
    name: 'Abrir o Atlas',
    restricted: false,
    editable: [{ key: 'KeyT', modifiers: ['Alt'] }],
    onDown: () => { abrir(); return true; }
  });
});

Hooks.on('renderSceneDirectory', (_, elemento) => {
  const raiz = elemento instanceof HTMLElement ? elemento : elemento[0];
  if (!raiz || raiz.querySelector('[data-abrir-atlas]')) return;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.dataset.abrirAtlas = '';
  botao.textContent = game.user.isGM ? 'Atlas' : 'Registros';
  botao.addEventListener('click', abrir);
  (raiz.querySelector('.directory-header') ?? raiz).prepend(botao);
});
