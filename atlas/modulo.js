import { montarAtlas } from './atlas.js';
import { consultar, sincronizar } from './persistencia.js';

import { acompanharCalendario } from './calendario.js';
import { obterMundo } from './mundos.js';
import { consultarRegistros, sincronizarRegistros, montarRegistros, cartaoJornada, ehDoAtlas } from './registros.js';
import { montarMissoes } from './missoes.js';
import { juntarVisoes, normalizar } from './codice.js';
import { fichaViva, fracao, novidades, marcarVistas, tempoDeViagem, duracao, ritmos } from './jogo.js';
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
      aoAbrir:(id,nome)=>{ abrirPainel(); painel.abrir(id,nome); },
      // Preferências da HUD (densidade), guardadas na ficha do usuário.
      hud:{ler:()=>game.user.getFlag('atlas','hud') ?? {}, gravar:valor=>game.user.setFlag('atlas','hud',valor)},
      // Só a imagem do retrato, para a HUD do mapa: o retrato nunca abre a ficha.
      retratoDe:nome=>{
        const alvo = normalizar(nome);
        const ator = game.actors.find(a=>a.type==='character' && normalizar(a.name)===alvo) ?? game.actors.find(a=>a.type==='character' && normalizar(a.name).split(' ')[0]===alvo.split(' ')[0]);
        return ator?.img ?? null;
      }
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
    // Ficha viva: PV, nível, experiência e condições do personagem, lidos ao vivo da ficha de ator.
    const viva = document.createElement('span');
    viva.className = 'ficha-viva';
    grupoVisao.append(emblema, viva, seletor);
    cabecalho.append(grupoVisao);
    const mesmoNome = (a, nome) => { const x = normalizar(a.name), y = normalizar(nome); return x === y || x.split(' ')[0] === y.split(' ')[0]; };
    const atoresDaVisao = () => {
      if (!atual || atual.tipo === 'mestre') return [];
      const nomes = atual.tipo === 'grupo' ? Object.values(atual.mapa?.personagens ?? {}).map(p => p.nome) : [atual.nome];
      return nomes.map(nome => game.actors.find(a => a.type === 'character' && mesmoNome(a, nome) && (gm || a.isOwner))).filter(Boolean);
    };
    const pintarViva = () => {
      viva.replaceChildren();
      const efeitos = CONFIG.statusEffects ?? [];
      for (const ator of atoresDaVisao()) {
        const f = fichaViva(ator, efeitos);
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ficha-pj';
        const pv = f.pvMax ? fracao(f.pv, f.pvMax) : 0;
        b.style.setProperty('--pv', String(pv));
        b.style.setProperty('--xp', String(fracao(f.xp, f.xpMax, f.xpMin)));
        b.classList.toggle('ferido', pv > 0 && pv <= .5);
        b.classList.toggle('caido', f.pvMax > 0 && f.pv <= 0);
        b.innerHTML = '<span class="nivel" title="Nível"></span><span class="barras"><span class="pv"><i></i><b></b></span><span class="xp"><i></i></span></span><span class="condicoes"></span>';
        b.querySelector('.nivel').textContent = f.nivel ?? '–';
        b.querySelector('.pv b').textContent = f.pvMax ? f.pv + (f.pvTemp ? '+' + f.pvTemp : '') + '/' + f.pvMax : '';
        for (const c of f.condicoes.slice(0, 4)) {
          const el = document.createElement(c.img ? 'img' : 'span');
          if (c.img) el.src = c.img; else el.textContent = c.nome[0];
          el.title = game.i18n?.localize(c.nome) ?? c.nome;
          b.querySelector('.condicoes').append(el);
        }
        b.title = f.nome + (f.pvMax ? ' · PV ' + f.pv + '/' + f.pvMax : '') + (f.nivel ? ' · nível ' + f.nivel : '') + (f.xpMax ? ' · XP ' + f.xp + '/' + f.xpMax : '') + '\nAbrir a ficha';
        b.onclick = () => ator.sheet?.render(true);
        viva.append(b);
      }
      viva.hidden = !viva.children.length;
    };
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
      pintarViva();
      seletor.replaceChildren(...visoes.map(v=>new Option(v.tipo==='mestre' ? 'Olho do Mestre' : v.tipo==='grupo' ? v.nome+' (juntos)' : v.nome, v.diario)));
      if (atual) seletor.value = atual.diario;
      seletor.hidden = visoes.length<2;
      pintarEmblema();
      contar();
    };
    preencher();

    let painel = null;
    // Modo da mesa: segue o painel aberto (Mural, diário, sessão do mestre) e o mapa recolhe o que não serve a ele.
    let modoMesa = false;
    const avisarModo = () => {
      if (!painel) modoMesa = false;
      const modo = painelMissoes ? 'investigacao' : painel ? (modoMesa ? 'mesa' : 'leitura') : 'viagem';
      secao.dispatchEvent(new CustomEvent('atlas:modo',{detail:{modo}}));
    };
    const pedirModo = e => {
      const modo = e.detail?.modo;
      if (modo === 'viagem') { fecharPainel(); fecharMissoes(); }
      else if (modo === 'investigacao') abrirMissoes();
      else if (modo === 'leitura' || modo === 'mesa') {
        if (painel && modoMesa !== (modo === 'mesa')) fecharPainel();
        modoMesa = modo === 'mesa' && gm;
        abrirPainel();
        if (modoMesa) painel.mostrar('sessao');
      }
      avisarModo();
    };
    secao.addEventListener('atlas:pedir-modo', pedirModo);
    const botaoRegistros = document.createElement('button');
    botaoRegistros.type = 'button';
    botaoRegistros.className = 'diario-botao';
    botaoRegistros.innerHTML = icones.diario+'<span>Diário</span><b class="contagem"></b>';
    botaoRegistros.title = 'Rostos, lugares, achados, escritos e batalhas';
    // Missões e Pistas: painel irmão do Diário. Só um dos dois fica aberto por vez.
    let painelMissoes = null;
    const botaoMissoes = document.createElement('button');
    botaoMissoes.type = 'button';
    botaoMissoes.className = 'diario-botao missoes-botao';
    botaoMissoes.innerHTML = icones.missoes+'<span>Missões e Pistas</span><b class="contagem"></b>';
    botaoMissoes.title = 'O que está em jogo, as pistas, os escritos e o quadro de investigação';
    botaoMissoes.setAttribute('aria-expanded','false');
    const ehMissao = r => r.categoria === 'missao', ehDoDiario = r => !ehMissao(r);
    const paineis = [[botaoRegistros, ehDoDiario], [botaoMissoes, ehMissao]];
    contar = () => {
      for (const [alvo, quais] of paineis) {
        const b = alvo.querySelector('.contagem'), n = (atual?.registros ?? []).filter(r => quais(r) && !r.pertence_a).length;
        b.textContent = n ? String(n) : '';
        b.hidden = !n;
      }
    };
    const abrirMissoes = id => {
      if (!painelMissoes) {
        fecharPainel();
        painelMissoes = montarMissoes(secao.querySelector('.quadro'), atual, {...extrasDoDiario(), abrirDiario:alvo => { abrirPainel(); painel.abrir(alvo); }});
        painelMissoes.aoFechar = fecharMissoes;
        marcarLidas(ehMissao);
        botaoMissoes.setAttribute('aria-expanded','true');
        avisarModo();
      }
      if (id) painelMissoes.abrir(id);
    };
    function fecharMissoes() {
      painelMissoes?.liberar();
      painelMissoes = null;
      botaoMissoes.setAttribute('aria-expanded','false');
      avisarModo();
    }
    const abrirPainel = () => {
      if (painel) return;
      fecharMissoes();
      painel = montarRegistros(secao.querySelector('.quadro'), atual, {...extrasDoDiario(), abrirMissao:abrirMissoes});
      painel.aoFechar = fecharPainel;
      marcarLidas(ehDoDiario);
      botaoRegistros.setAttribute('aria-expanded','true');
      avisarModo();
    };
    function fecharPainel() {
      painel?.liberar();
      painel = null;
      botaoRegistros.setAttribute('aria-expanded','false');
      avisarModo();
    }
    botaoRegistros.setAttribute('aria-expanded','false');
    // Novidades: o que mudou no diário desde a última vez que o jogador o abriu (guardado na ficha do usuário).
    let novas = new Set();
    const lidas = () => game.user.getFlag('atlas','vistos')?.[atual?.diario];
    const pulsar = () => {
      for (const [alvo, quais] of paineis) alvo.classList.toggle('novidades', (atual?.registros ?? []).some(r => quais(r) && novas.has(r.id)));
    };
    const conferirNovidades = (avisar) => {
      if (!atual?.registros?.length) { novas = new Set(); pulsar(); return; }
      const antes = lidas();
      if (!antes) { game.user.setFlag('atlas','vistos',{[atual.diario]:marcarVistas(atual.registros)}); novas = new Set(); }
      else novas = novidades(atual.registros, antes);
      pulsar();
      if (avisar && novas.size) {
        const por = {};
        for (const r of atual.registros) if (novas.has(r.id)) por[r.categoria] = (por[r.categoria] ?? 0) + 1;
        const nomes = {npc:['rosto','rostos'], local:['lugar','lugares'], item:['achado','achados'], documento:['escrito','escritos'], missao:['missão','missões'], criatura:['criatura','criaturas'], organizacao:['grupo','grupos'], combate:['batalha','batalhas']};
        const partes = Object.entries(por).map(([c,n]) => n + ' ' + (nomes[c]?.[n === 1 ? 0 : 1] ?? 'registros'));
        ui.notifications.info('Seu diário tem novidades: ' + partes.join(', ') + '.');
      }
    };
    // Cada painel dá por lidas só as fichas que ele mostra.
    const marcarLidas = quais => {
      const agora = (atual?.registros ?? []).filter(r => novas.has(r.id) && quais(r));
      if (!agora.length) return;
      game.user.setFlag('atlas','vistos',{[atual.diario]:{...lidas(), ...marcarVistas(agora)}});
      const ids = new Set(agora.map(r => r.id));
      novas = new Set([...novas].filter(id => !ids.has(id)));
      pulsar();
    };
    // Itens que estão de fato na ficha do personagem: só eles ganham o selo "Na bolsa".
    const bolsa = () => new Set(atoresDaVisao().flatMap(a => a.items.map(i => normalizar(i.name))));
    // Herói: ficha viva e itens do ator, só quando quem consulta pode ver a ficha (mestre ou dono).
    const heroiDoAtor = nome => {
      const ator = game.actors.find(a => a.type === 'character' && mesmoNome(a, nome) && (gm || a.isOwner));
      if (!ator) return null;
      const fisicos = new Set(['weapon','equipment','consumable','tool','loot','container','backpack']);
      return {nome:ator.name, img:ator.img, viva:fichaViva(ator, CONFIG.statusEffects ?? []),
        itens:ator.items.filter(i => fisicos.has(i.type)).map(i => ({nome:i.name, img:i.img, quantidade:i.system?.quantity ?? 1})),
        abrir:() => ator.sheet?.render(true)};
    };
    // Cena do Foundry com o mesmo nome do lugar: só o mestre viaja para ela.
    const cenaDoLugar = nome => {
      if (!gm) return null;
      const cena = game.scenes.find(c => normalizar(c.name) === normalizar(nome));
      return cena ? () => cena.view() : null;
    };
    const extrasDoDiario = () => ({
      // Pergunta do mestre para a próxima sessão: só ele escreve; cada jogador a vê na abertura e na página do herói.
      pergunta:{ler:() => game.settings.get('atlas','pergunta'), gravar:gm ? valor => game.settings.set('atlas','pergunta',valor) : null},
      // O mestre cruza o que cada personagem sabe; o jogador nunca recebe as outras visões.
      outras:gm ? visoes.filter(v => v.tipo === 'personagem') : [],
      heroi:heroiDoAtor,
      cena:cenaDoLugar,
      bolsa:bolsa(),
      novas,
      compartilhar:async html => {
        const ator = atoresDaVisao()[0];
        await ChatMessage.create({content:html, speaker:ator ? ChatMessage.getSpeaker({actor:ator}) : ChatMessage.getSpeaker()});
      },
      quadro:{
        ler:() => game.user.getFlag('atlas','quadros')?.[atual.diario] ?? null,
        gravar:dados => game.user.setFlag('atlas','quadros',{[atual.diario]:dados}),
        outros:() => gm ? game.users.filter(u => u.id !== game.user.id).flatMap(u => Object.entries(u.getFlag('atlas','quadros') ?? {})
          .map(([diario, q]) => ({usuario:u.name + ' · ' + (visoes.find(v => v.diario === diario)?.nome ?? 'diário'), pinos:q?.pinos ?? []}))) : []
      }
    });
    botaoRegistros.onclick = () => painel ? fecharPainel() : abrirPainel();
    botaoMissoes.onclick = () => painelMissoes ? fecharMissoes() : abrirMissoes();
    grupoVisao.append(botaoRegistros, botaoMissoes);
    contar();
    liberacoes.push(fecharPainel, fecharMissoes, () => secao.removeEventListener('atlas:pedir-modo', pedirModo));
    const aplicar = (voar=true) => {
      secao.dispatchEvent(new CustomEvent('atlas:visao',{detail:{voar}}));
      if (painel) { fecharPainel(); abrirPainel(); }
      if (painelMissoes) { fecharMissoes(); abrirMissoes(); }
    };
    // "Na última jornada": abre sozinho uma vez por capítulo novo, para cada diário (guardado na ficha do usuário).
    const conferirJornada = () => {
      const j = atual?.jornada;
      if (!j || (game.user.getFlag('atlas','jornadas')?.[atual.diario] ?? 0) >= j.capitulo) return;
      const diario = atual.diario;
      cartaoJornada(secao.querySelector('.quadro'), j, {
        abrirDiario:abrirPainel,
        pergunta:game.settings.get('atlas','pergunta'),
        fechar:() => game.user.setFlag('atlas','jornadas',{[diario]:j.capitulo})
      }, atual.cenas ?? [], atual.tipo !== 'mestre', atual);
    };
    seletor.onchange = () => { atual = visoes.find(v=>v.diario===seletor.value) ?? atual; pintarEmblema(); pintarViva(); contar(); conferirNovidades(false); aplicar(); conferirJornada(); };
    conferirNovidades(!gm);
    conferirJornada();
    // A ficha viva e a bolsa acompanham as mudanças na ficha de ator.
    let adiadoViva;
    const fichaAlterada = doc => {
      const ator = doc?.documentName === 'Actor' ? doc : doc?.parent?.documentName === 'Actor' ? doc.parent : null;
      if (!ator || !atoresDaVisao().includes(ator)) return;
      clearTimeout(adiadoViva);
      adiadoViva = setTimeout(pintarViva, 150);
    };
    const eventosFicha = ['updateActor','createActiveEffect','updateActiveEffect','deleteActiveEffect','createItem','deleteItem','updateItem'];
    for (const evento of eventosFicha) Hooks.on(evento, fichaAlterada);
    liberacoes.push(()=>{ clearTimeout(adiadoViva); for (const evento of eventosFicha) Hooks.off(evento, fichaAlterada); });
    // Gravação nova: o Atlas se monta de novo sozinho. As páginas chegam antes da cabeça do diário; até a cabeça
    // chegar, a leitura mantém a última versão inteira, então montar de novo no meio do caminho não mostra pedaços.
    const registrosAlterados = doc => {
      if (!ehDoAtlas(doc)) return;
      clearTimeout(this.adiado);
      this.adiado = setTimeout(()=>{
        visoes = ordenar(consultarRegistros());
        atual = visoes.find(v=>v.diario===atual?.diario) ?? visoes[0] ?? null;
        preencher();
        conferirNovidades(!gm);
        aplicar(false);
        conferirJornada();
      },400);
    };
    const registrosEventos = ['createJournalEntry','updateJournalEntry','deleteJournalEntry','createJournalEntryPage','updateJournalEntryPage','deleteJournalEntryPage'];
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
      // Viagem ao vivo: o mestre mede um trecho, escolhe o ritmo e o relógio do mundo avança o tempo da marcha.
      const viajar = secao.querySelector('.viajar');
      if (viajar) viajar.hidden = false;
      const aoViajar = async e => {
        const {metros, ritmo, pontos} = e.detail;
        const t = tempoDeViagem(metros, ritmo);
        if (!t.minutos) return;
        const texto = t.milhas.toLocaleString('pt-BR',{maximumFractionDigits:1})+' mi em ritmo '+ritmos[ritmo].nome.toLowerCase()+': '+duracao(t.minutos);
        if (!confirm('Viajar '+texto+'?\nO relógio do mundo avança '+(t.dias ? t.dias+' dia(s) e ' : '')+duracao(t.resto)+'.')) return;
        await game.time.advance(t.noMundo*60);
        const viagens = [...(game.settings.get('atlas','viagens') ?? []), {pontos, milhas:Number(t.milhas.toFixed(2)), minutos:t.minutos, ritmo, mundo:game.time.worldTime}];
        await game.settings.set('atlas','viagens',viagens);
        secao.querySelector('.fixar')?.click();
        ui.notifications.info('O grupo viajou '+texto+'.');
      };
      secao.addEventListener('atlas:viajar', aoViajar);
      liberacoes.push(()=>secao.removeEventListener('atlas:viajar', aoViajar));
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
  // Diário de viagem do mestre: os trechos viajados ao vivo, para conferir e levar à campanha depois.
  game.settings.register('atlas','viagens',{scope:'world',config:false,type:Array,default:[]});
  // Pergunta que o mestre deixa para a próxima sessão ({capitulo, texto}).
  game.settings.register('atlas','pergunta',{scope:'world',config:false,type:Object,default:{}});
  game.modules.get('atlas').api = { abrir, consultar, sincronizar, consultarRegistros, sincronizarRegistros, viagens:() => game.settings.get('atlas','viagens') };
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
