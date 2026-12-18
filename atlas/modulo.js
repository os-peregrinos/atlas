import { montarAtlas } from './atlas.js';
import { consultar, sincronizar } from './persistencia.js';

import { acompanharCalendario } from './calendario.js';
import { obterMundo } from './mundos.js';
import { consultarRegistros, sincronizarRegistros, montarRegistros } from './registros.js';
import { juntarVisoes } from './codice.js';
import { icones } from './icones.js';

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
    const gm = game.user.isGM;
    let atlas = null, inicial = 0;
    if (gm) ({atlas,revisao:inicial} = consultar());
    const liberarMapa = montarAtlas(secao,atlas,{
      campanha:game.world.id,perspectiva:game.user.id,mestre:gm,visao:()=>atual,
      aoAbrir:(id,nome)=>{ abrirPainel(); painel.abrir(id,nome); }
    });
    const cabecalho = secao.querySelector('header');
    const liberacoes = [liberarMapa];
    const estado = secao.querySelector('.estado');

    // Visões: o mestre vê a sua e a de cada personagem; o jogador, só as dos seus personagens.
    // Quem joga com mais de um personagem ganha também o diário conjunto deles.
    const ordenar = lista => {
      lista.sort((a,b)=>a.tipo==='mestre' ? -1 : b.tipo==='mestre' ? 1 : a.nome.localeCompare(b.nome,'pt'));
      const meus = lista.filter(v=>v.tipo==='personagem');
      if (!gm && meus.length>1) lista.push(juntarVisoes(meus));
      return lista;
    };
    let visoes = ordenar(consultarRegistros());
    let atual = visoes[0] ?? null;
    // Grupo da visão: a ficha de quem consulta (olho do mestre ou a inicial do personagem), o seletor e o diário.
    const grupoVisao = document.createElement('nav');
    grupoVisao.className = 'grupo-menu visao-atual';
    grupoVisao.setAttribute('aria-label','Quem consulta');
    const emblema = document.createElement('span');
    emblema.className = 'emblema';
    const seletor = document.createElement('select');
    seletor.title = 'Quem está consultando o Atlas';
    seletor.className = 'visao';
    grupoVisao.append(emblema, seletor);
    cabecalho.append(grupoVisao);
    let contar = () => {};
    const pintarEmblema = () => {
      emblema.replaceChildren();
      if (!atual || atual.tipo==='mestre') { emblema.innerHTML = icones.olho; emblema.style.removeProperty('--cor'); emblema.title = 'Olho do Mestre'; return; }
      const pjs = Object.values(atual.mapa?.personagens ?? {});
      const nomes = atual.tipo==='grupo' ? pjs.map(p=>p.nome) : [atual.nome];
      for (const nome of nomes) {
        const pj = pjs.find(p=>p.nome===nome);
        const bola = document.createElement('span');
        bola.className = 'inicial';
        bola.textContent = nome.trim()[0];
        if (pj?.cor) bola.style.setProperty('--cor', pj.cor);
        emblema.append(bola);
      }
      emblema.title = atual.nome;
    };
    const preencher = () => {
      seletor.replaceChildren(...visoes.map(v=>new Option(v.tipo==='mestre' ? 'Olho do Mestre' : v.tipo==='grupo' ? v.nome+' (juntos)' : v.nome, v.diario)));
      if (atual) seletor.value = atual.diario;
      seletor.hidden = visoes.length<2;
      pintarEmblema();
      contar();
    };
    preencher();

    let painel = null;
    const botaoRegistros = document.createElement('button');
    botaoRegistros.type = 'button';
    botaoRegistros.className = 'diario-botao';
    botaoRegistros.innerHTML = icones.diario+'<span>Diário</span><b class="contagem"></b>';
    contar = () => { const b = botaoRegistros.querySelector('.contagem'); b.textContent = atual?.registros?.length ? String(atual.registros.length) : ''; b.hidden = !b.textContent; };
    botaoRegistros.title = 'Rostos, lugares, achados, missões e pistas';
    const abrirPainel = () => {
      if (painel) return;
      painel = montarRegistros(secao.querySelector('.quadro'), atual);
      painel.aoFechar = fecharPainel;
      botaoRegistros.setAttribute('aria-expanded','true');
    };
    function fecharPainel() {
      painel?.liberar();
      painel = null;
      botaoRegistros.setAttribute('aria-expanded','false');
    }
    botaoRegistros.setAttribute('aria-expanded','false');
    botaoRegistros.onclick = () => painel ? fecharPainel() : abrirPainel();
    grupoVisao.append(botaoRegistros);
    contar();
    liberacoes.push(fecharPainel);
    const aplicar = (voar=true) => {
      secao.dispatchEvent(new CustomEvent('atlas:visao',{detail:{voar}}));
      if (painel) { fecharPainel(); abrirPainel(); }
    };
    seletor.onchange = () => { atual = visoes.find(v=>v.diario===seletor.value) ?? atual; pintarEmblema(); contar(); aplicar(); };
    const registrosAlterados = diario => {
      if (!diario.getFlag?.('atlas','registros')) return;
      clearTimeout(this.adiado);
      this.adiado = setTimeout(()=>{
        visoes = ordenar(consultarRegistros());
        atual = visoes.find(v=>v.diario===atual?.diario) ?? visoes[0] ?? null;
        preencher();
        aplicar(false);
      },400);
    };
    const registrosEventos = ['createJournalEntry','updateJournalEntry','deleteJournalEntry'];
    for (const evento of registrosEventos) Hooks.on(evento,registrosAlterados);
    liberacoes.push(()=>{ clearTimeout(this.adiado); for (const evento of registrosEventos) Hooks.off(evento,registrosAlterados); });

    if (gm) {
      const arquivo = document.createElement('input');
      arquivo.type = 'file';
      arquivo.accept = '.json';
      const importar = document.createElement('button');
      importar.type = 'button';
      importar.className = 'so-icone mestre';
      importar.innerHTML = icones.importar;
      importar.title = 'Importar o mapa regional (só o mestre)';
      importar.setAttribute('aria-label', importar.title);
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
      cabecalho.append(importar);
      const liberarCalendario = acompanharCalendario(secao,obterMundo(atlas?.mundo).calendario);
      if (liberarCalendario) liberacoes.push(liberarCalendario);
      let ultima = inicial;
      estado.textContent = inicial ? 'Mapa regional · edição '+inicial : '';
      const atualizar = ()=>{
        try {
          const atual = consultar();
          if (!atual.atlas || atual.revisao<ultima) throw Error('Diário ausente ou revisão anterior.');
          secao.dispatchEvent(new CustomEvent('atlas:atualizar',{detail:atual.atlas}));
          if (estado.textContent.startsWith('Sincronizado')) {
            ultima = atual.revisao;
            estado.textContent += ' · edição '+ultima;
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
      liberacoes.push(()=>{
        for (const evento of eventos) Hooks.off(evento,diarioAlterado);
        game.socket?.off('disconnect',desconectar);
        game.socket?.off('connect',atualizar);
      });
    } else {
      estado.textContent = atual ? 'Diário de '+atual.nome : 'Seu personagem ainda não tem diário';
    }
    this.liberar = () => { for (const liberar of liberacoes.reverse()) liberar?.(); };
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
