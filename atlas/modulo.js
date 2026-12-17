import { montarAtlas } from './atlas.js';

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
    this.liberar = montarAtlas(secao);
  }

  _onClose(opcoes) {
    this.liberar?.();
    super._onClose(opcoes);
  }
}

let janela;
function abrir() {
  if (!game.user.isGM) return;
  janela ??= new JanelaAtlas();
  return janela.render({force:true});
}

Hooks.once('init', () => {
  game.modules.get('atlas').api = { abrir };
  game.keybindings.register('atlas', 'abrir', {
    name: 'Abrir o Atlas',
    restricted: true,
    editable: [{ key: 'KeyT', modifiers: ['Alt'] }],
    onDown: () => { abrir(); return true; }
  });
});

Hooks.on('renderSceneDirectory', (_, elemento) => {
  if (!game.user.isGM) return;
  const raiz = elemento instanceof HTMLElement ? elemento : elemento[0];
  if (!raiz || raiz.querySelector('[data-abrir-atlas]')) return;
  const botao = document.createElement('button');
  botao.type = 'button';
  botao.dataset.abrirAtlas = '';
  botao.textContent = 'Atlas';
  botao.addEventListener('click', abrir);
  (raiz.querySelector('.directory-header') ?? raiz).prepend(botao);
});
