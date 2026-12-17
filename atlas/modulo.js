import { montarAtlas } from './atlas.js';
import { consultar, sincronizar } from './persistencia.js';

function acompanharCalendario(secao) {
  if (!game.modules.get('calendaria')?.active) return;
  const relogio = document.createElement('time');
  relogio.title = 'Data e hora da campanha no Calendaria';
  secao.querySelector('header').append(relogio);
  function atualizar() {
    const api = globalThis.CALENDARIA?.api;
    const data = api?.formatDate(null, 'DD MMMM YYYY');
    relogio.textContent = data ? data + ' · ' + api.formatDate(null, 'time24') : '';
    relogio.hidden = !data;
  }
  atualizar();
  const eventos = ['calendaria.ready', 'calendaria.dateTimeChange',
    'calendaria.calendarSwitched', 'calendaria.calendarUpdated'];
  for (const evento of eventos) Hooks.on(evento, atualizar);
  return () => {
    for (const evento of eventos) Hooks.off(evento, atualizar);
  };
}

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
    const {atlas,revisao} = consultar();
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
        const dados = JSON.parse(await arquivo.files[0].text());
        if (!confirm('Aplicar '+dados.locais.length+' locais de '+dados.campanha+' sobre a revisão '+revisao+'?')) return;
        const salvo = await sincronizar(dados,revisao);
        ui.notifications.info('Atlas sincronizado. Revisão '+salvo.revisao);
      } catch (erro) {
        ui.notifications.error(erro.message);
      } finally { arquivo.value = ''; }
    };
    secao.querySelector('header').append(importar);
    const liberarCalendario = acompanharCalendario(secao);
    this.liberar = () => {
      liberarCalendario?.();
      liberarMapa();
    };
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
  game.modules.get('atlas').api = { abrir, consultar, sincronizar };
  game.keybindings.register('atlas', 'abrir', {
    name: 'Abrir o Atlas',
    restricted: true,
    editable: [{ key: 'KeyT', modifiers: ['Alt'] }],
    onDown: () => { abrir(); return true; }
  });
});

for (const evento of ['createJournalEntry','updateJournalEntry','deleteJournalEntry']) {
  Hooks.on(evento, diario => {
    if (janela?.rendered && diario.getFlag('atlas','cartografia')) janela.render();
  });
}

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
