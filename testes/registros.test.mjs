import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {projetarRegistros} from '../registros.mjs';

const revelacao = (episodio, hora) => ({episodio, data:{texto:'1 de Mês de 1 CV'}, horario:{texto:hora ? hora+'h00m' : 'Desconhecido', hora}, local:'Lugar'});
const historico = (episodio, hora, descricao) => ({revelacao:revelacao(episodio, hora), tipo:'Aparição', certeza:'Confirmado', descricao});
const dossie = (id, titulo, historicoLista, extra = {}) => ({id, titulo, visao_geral:'Visão do mestre de '+titulo, estado_atual:{}, rumores:[], historico:historicoLista, ...extra});
const evento = (id, titulo, hora, envolvidos) => dossie(id, titulo, [historico(1, hora, titulo)],
  {dados_categoria:{registro_do_evento:{envolvidos:{texto:envolvidos}}}});

async function montar() {
  const raiz = await mkdtemp(join(tmpdir(), 'atlas-'));
  const pasta = async (nome, lista) => {
    const caminho = join(raiz, 'campanha/cronologia/arquivos-json', nome);
    await mkdir(caminho, {recursive:true});
    for (const d of lista) await writeFile(join(caminho, d.id+'.json'), JSON.stringify(d));
  };
  await pasta('Personagens dos Jogadores', [dossie('pj_a','Ana Alfa',[]), dossie('pj_b','Beto Beta',[])]);
  await pasta('Eventos', [evento('e1','Cena um',8,'Ana Alfa, Velha Vendedora.'), evento('e2','Cena dois',9,'Beto Beta, Rei Secreto.'),
    evento('e3','Cena futura',10,'Ana Alfa')]);
  await pasta('NPCs', [dossie('n1','Velha Vendedora',[historico(1,8,'Vende pães'),historico(2,8,'Futuro')]), dossie('n2','Rei Secreto',[historico(1,9,'Segredo')])]);
  await pasta('Itens', [dossie('i1','Espada',[historico(1,8,'A espada aparece')])]);
  const rotas = join(raiz, 'campanha/cartografia/rotas');
  await mkdir(rotas, {recursive:true});
  const momento = hora => ({dia:1, mes:'Mês', ano:1, hora});
  const trecho = (id, personagens, de, para, h0, h1) => ({id, personagens, de, para, inicio:{momento:momento(h0)}, fim:{momento:momento(h1)},
    caminho:[[0,0],[0.001,0]], distancia:{valor:300, unidade:'pes', qualidade:'estimativa_de_mesa'}, ritmo:'normal', modo:'a_pe', tipo_via:'estrada', terreno:'x', fonte:'x'});
  await writeFile(join(rotas, 'ep01.json'), JSON.stringify({
    pontos:{p1:{nome:'Ponto um', local_id:'n1', ponto:[0,0], qualidade:'estimativa_de_mesa', base:'b'}, p2:{nome:'Ponto secreto', somente_trajeto:true, local_id:'n1', ponto:[1,1], qualidade:'estimativa_de_mesa', base:'b'}},
    trechos:[trecho('t1', ['pj_a'], 'p1', null, '08:00', '08:10'), trecho('t2', ['pj_b'], 'p2', null, '09:00', '09:10')],
    cartografia:{areas:[], arvores:[]}}));
  await writeFile(join(rotas, 'ep01-eventos.json'), JSON.stringify({eventos:[{ordem:1, titulo:'Cena um', dia:1, hora:8, minuto:0, envolvidos:'Ana Alfa', local:'x', resumo:'r'}]}));
  for (const nome of ['Documentos','Locais','Criaturas','Sociedades','Divindades','Missões','Magias','Combates']) await pasta(nome, []);
  return raiz;
}

test('o mestre vê tudo até o episódio e cada personagem só o que presenciou',async()=>{
  const r = await projetarRegistros(await montar(), {ateEpisodio:1});
  const fichas = lista => lista.filter(x=>!x.id.startsWith('ponto:')).map(x=>x.nome).sort();
  assert.deepEqual(fichas(r.mestre), ['Espada','Rei Secreto','Velha Vendedora']);
  const ana = r.personagens.find(p=>p.id==='pj_a'), beto = r.personagens.find(p=>p.id==='pj_b');
  assert.deepEqual(fichas(ana.registros), ['Espada','Velha Vendedora']);
  assert.deepEqual(fichas(beto.registros), ['Rei Secreto']);
});

test('o jogador não recebe a visão geral, o estado nem entradas de episódios posteriores',async()=>{
  const r = await projetarRegistros(await montar(), {ateEpisodio:1});
  const ana = r.personagens.find(p=>p.id==='pj_a');
  assert.ok(!JSON.stringify(ana).includes('Visão do mestre'));
  const velha = ana.registros.find(x=>x.nome==='Velha Vendedora');
  assert.deepEqual(velha.historico.map(h=>h.descricao), ['Vende pães']);
  assert.ok(r.mestre.every(x=>x.historico.every(h=>h.episodio<=1)));
});

test('o mapa de cada personagem só tem os trechos, pontos e eventos dele',async()=>{
  const r = await projetarRegistros(await montar(), {ateEpisodio:1});
  const ana = r.personagens.find(p=>p.id==='pj_a'), beto = r.personagens.find(p=>p.id==='pj_b');
  assert.deepEqual(ana.mapa.trechos.map(t=>t.id), ['1:t1']);
  assert.deepEqual(ana.mapa.pontos.map(p=>p.nome), ['Ponto um']);
  assert.deepEqual(ana.mapa.eventos.map(e=>e.titulo), ['Cena um']);
  assert.deepEqual(beto.mapa.trechos.map(t=>t.id), ['1:t2']);
  assert.equal(beto.mapa.eventos.length, 0);
  assert.equal(r.mapa.trechos.length, 2);
  assert.equal(ana.mapa.unidade, 'pes_e_milhas');
});

test('observadores indicados por nome veem o diário sem virar donos da ficha e nomes inexistentes bloqueiam', async () => {
  const {sincronizarRegistros} = await import('../atlas/registros.js');
  const usuarios = [{id:'u1', name:'Ana Teste', isGM:false}, {id:'u2', name:'Beto Teste', isGM:false}, {id:'gm', name:'Mestre', isGM:true}];
  const fichas = [{type:'character', name:'Fulana Fictícia', testUserPermission:u=>u.id==='u1'}, {type:'character', name:'Sem Dono', testUserPermission:()=>false}];
  const diarios = [];
  globalThis.game = {user:{isGM:true}, users:usuarios, actors:fichas, journal:{contents:diarios}};
  globalThis.foundry = {documents:{JournalEntry:{create:async ({name,ownership,flags})=>{ const d={name,ownership,getFlag:(_,c)=>flags.atlas[c],update:async()=>{},delete:async()=>{}}; diarios.push(d); return d; }}}};
  const dados = observadores => ({versao:1, ate_episodio:1, mestre:[], personagens:[
    {id:'pj_a', nome:'Fulana Fictícia', registros:[]}, {id:'pj_b', nome:'Sem Dono', registros:[], observadores}]});
  const resumo = await sincronizarRegistros(dados(['Beto Teste']));
  const dono = resumo.personagens.find(p=>p.nome==='Fulana Fictícia'), sem = resumo.personagens.find(p=>p.nome==='Sem Dono');
  assert.deepEqual(dono.donos, ['Ana Teste']);
  assert.deepEqual(sem.donos, ['Beto Teste']);
  const diarioSem = diarios.find(d=>d.name==='Registros · Sem Dono');
  assert.deepEqual(diarioSem.ownership, {default:0, u2:2});
  await assert.rejects(sincronizarRegistros(dados(['Quem?'])), /não encontrado/);
});

test('o mestre não recebe o resumo de fichas que seguem em capítulos posteriores nem frases de bastidor',async()=>{
  const r = await projetarRegistros(await montar(), {ateEpisodio:1});
  const velha = r.mestre.find(x=>x.nome==='Velha Vendedora'), espada = r.mestre.find(x=>x.nome==='Espada');
  assert.equal(velha.resumo, '');
  assert.equal(espada.resumo, 'Visão do mestre de Espada');
  const {doMundo} = await import('../registros.mjs');
  assert.equal(doMundo('Ela vende pães. Aparece no Episódio 1 do dossiê. Some à noite.'), 'Ela vende pães. Some à noite.');
});

test('o mapa gravado não leva a justificativa de bastidor',async()=>{
  const r = await projetarRegistros(await montar(), {ateEpisodio:1});
  for (const m of [r.mapa, ...r.personagens.map(p=>p.mapa)].filter(Boolean)) {
    assert.ok(m.pontos.every(p=>!('base' in p) || p.base===undefined));
    assert.ok(m.trechos.every(t=>!('fonte' in t) || t.fonte===undefined));
  }
});

test('o almanaque entrega a cada personagem só as pistas que ouviu e o estado das missões, sem a fonte', async () => {
  const raiz = await montar();
  await writeFile(join(raiz, 'campanha/cronologia/arquivos-json/Missões/m1.json'), JSON.stringify(dossie('m1', 'Achar o Pão', [historico(1, 8, 'A busca começa'), historico(2, 8, 'Futuro')])));
  const pasta = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(pasta, {recursive:true});
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1,
    pistas:[
      {id:'a', ficha:'Velha Vendedora', tipo:'Rumor', texto:'O pão some à noite.', de:'Velha Vendedora', local:'Feira', data:'1 de Mês de 1 CV', horario:'08h00m', ouvintes:['Ana Alfa'], fonte:{transcricao:'0:01:00'}},
      {id:'b', ficha:'Rei Secreto', tipo:'Questão em Aberto', texto:'Quem é o rei?', de:null, local:'Salão', data:null, horario:null, ouvintes:['Beto Beta'], fonte:{transcricao:'0:02:00'}}],
    missoes:[{ficha:'Achar o Pão', situacao:'Aberta', texto:'Achar o pão sumido.', pedido_por:'Velha Vendedora', assumida_por:['Ana Alfa'], conhecida_por:['Ana Alfa','Beto Beta'], fonte:{evento:'x'}}]}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const ana = r.personagens.find(p=>p.id==='pj_a'), beto = r.personagens.find(p=>p.id==='pj_b');
  const pistas = p => p.registros.flatMap(x => (x.rumores ?? []).map(y => y.texto));
  assert.deepEqual(pistas(ana), ['O pão some à noite.']);
  assert.deepEqual(pistas(beto), ['Quem é o rei?']);
  assert.equal(ana.registros.find(x=>x.nome==='Velha Vendedora').rumores[0].quando, '1 de Mês de 1 CV, 08h00m');
  const missao = beto.registros.find(x=>x.nome==='Achar o Pão');
  assert.equal(missao.situacao, 'Aberta');
  assert.equal(missao.pedido_por, 'Velha Vendedora');
  assert.deepEqual(missao.assumida_por, ['Ana']);
  assert.equal(r.mestre.find(x=>x.nome==='Rei Secreto').rumores.length, 1);
  assert.ok(!/transcri|0:01:00|fonte/.test(JSON.stringify(r)));
});

test('o retrato do capítulo vira resumo e o fim da jornada vai a quem esteve nele, sem antecipar o seguinte',async()=>{
  const raiz = await montar();
  const pasta = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(pasta, {recursive:true});
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1, titulo:'Primeiro', pistas:[], missoes:[],
    sabe:{'Velha Vendedora':'Vende pães na estrada.'}, jornada:{estado_final:'O grupo acampa.', pontas_soltas:'Quem é o rei?', gancho:'A estrada segue.'}}));
  await writeFile(join(pasta, 'cap02.json'), JSON.stringify({capitulo:2, titulo:'Segundo', pistas:[], missoes:[],
    sabe:{'Velha Vendedora':'Revelada como rainha.'}, jornada:{estado_final:'Futuro.'}}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const velha = r.mestre.find(x=>x.nome==='Velha Vendedora');
  assert.equal(velha.resumo, 'Vende pães na estrada.');
  const ana = r.personagens.find(p=>p.id==='pj_a');
  assert.equal(ana.registros.find(x=>x.nome==='Velha Vendedora').resumo, 'Vende pães na estrada.');
  assert.ok(!JSON.stringify(r).includes('rainha') && !JSON.stringify(r).includes('Futuro'));
  assert.deepEqual(r.jornada, {capitulo:1, titulo:'Primeiro', estado:'O grupo acampa.', pontas:'Quem é o rei?', gancho:'A estrada segue.'});
  assert.deepEqual(ana.jornada, r.jornada);
});

test('o nome conhecido no capítulo substitui o verdadeiro para o jogador e a revelação fica registrada', async () => {
  const raiz = await montar();
  const pasta = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(pasta, {recursive:true});
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1, titulo:'Um', pistas:[], missoes:[], nomes:{'Velha Vendedora':'Mulher do Mercado'}}));
  await writeFile(join(pasta, 'cap02.json'), JSON.stringify({capitulo:2, titulo:'Dois', pistas:[], missoes:[], nomes:{'Velha Vendedora':'Velha Vendedora'}}));
  const antes = await projetarRegistros(raiz, {ateEpisodio:1});
  const ana1 = antes.personagens.find(p => p.id === 'pj_a');
  assert.ok(ana1.registros.some(r => r.nome === 'Mulher do Mercado'));
  assert.ok(!JSON.stringify(ana1).includes('Velha Vendedora'), 'o nome verdadeiro não vaza antes da hora');
  assert.equal(antes.mestre.find(r => r.nome === 'Velha Vendedora').conhecido_como, 'Mulher do Mercado');
  const depois = await projetarRegistros(raiz, {ateEpisodio:2});
  const velha = depois.personagens.find(p => p.id === 'pj_a').registros.find(r => r.nome === 'Velha Vendedora');
  assert.deepEqual(velha.revelado, {capitulo:2, antes:'Mulher do Mercado'});
});

test('o combate leva quem lutou e o herói soma caminho, capítulos e batalhas', async () => {
  const raiz = await montar();
  const segmento = {episodio:1, titulo:'Briga na feira', situacao:{texto:'Concluído'}, inicio:{texto:'1 de Mês de 1 CV, 08h00m'},
    local:{texto:'Feira, Cidade'}, envolvidos:{texto:'Ana Alfa; Velha Vendedora'}, desfecho:'A briga termina. O episódio acaba.'};
  await writeFile(join(raiz, 'campanha/cronologia/arquivos-json/Combates/c1.json'), JSON.stringify(
    dossie('c1', 'Briga na feira', [historico(1, 8, 'A briga')], {dados_categoria:{registro_do_combate:{segmentos:[segmento]}}})));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const briga = r.mestre.find(x => x.nome === 'Briga na feira');
  assert.deepEqual(briga.combate[0].envolvidos, ['Ana Alfa', 'Velha Vendedora']);
  assert.equal(briga.combate[0].desfecho, 'A briga termina.', 'frases de bastidor saem do desfecho');
  const ana = r.herois.find(h => h.id === 'pj_a');
  assert.deepEqual(ana.capitulos, [1]);
  assert.equal(ana.caminho.pes, 300);
  assert.equal(ana.combates[0].titulo, 'Briga na feira');
  assert.equal(r.personagens.find(p => p.id === 'pj_a').heroi.id, 'pj_a');
  assert.ok(!r.personagens.find(p => p.id === 'pj_b').registros.some(x => x.combate), 'quem não lutou não recebe a batalha');
});

test('prólogo, epílogo e citações não contam como presença; as cenas vão a quem esteve no capítulo e os ecos a quem ouviu', async () => {
  const raiz = await montar();
  const categoria = (id, titulo, hora, envolvidos, cat) => dossie(id, titulo, [historico(1, hora, titulo)],
    {dados_categoria:{registro_do_evento:{envolvidos:{texto:envolvidos}, categoria:{texto:cat + '.'}}}});
  await writeFile(join(raiz, 'campanha/cronologia/arquivos-json/Eventos/p1.json'),
    JSON.stringify(categoria('p1', 'Sombra no salão', 7, 'Beto Beta, Rei Secreto.', 'Prólogo')));
  await writeFile(join(raiz, 'campanha/cronologia/arquivos-json/Eventos/c1.json'),
    JSON.stringify(categoria('c1', 'Coroação antiga', 8, 'Rei Secreto.', 'Citação ao Passado')));
  const pasta = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(pasta, {recursive:true});
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1, titulo:'Primeiro', pistas:[], missoes:[],
    prologo:[{titulo:'Sombra no salão', quando:'', local:'Salão distante', envolvidos:'Rei Secreto', texto:'Uma sombra cruza o salão.'}],
    epilogo:[{titulo:'Fim distante', quando:'', local:'Torre', envolvidos:'Rei Secreto', texto:'Alguém observa a estrada.'}],
    citacoes:[{titulo:'Coroação antiga', quando:'1 CV', local:'Salão', envolvidos:'Rei Secreto', texto:'O rei foi coroado em segredo.',
      contado_por:'Velha Vendedora', contado_em:'1 de Mês de 1 CV, 08h00m'}]}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const ana = r.personagens.find(p=>p.id==='pj_a'), beto = r.personagens.find(p=>p.id==='pj_b');
  // A presença no prólogo não faz o Beto conhecer o rei por ali, nem cria registro do evento de citação.
  assert.ok(!beto.registros.some(x=>x.nome==='Sombra no salão'));
  assert.ok(!r.mestre.some(x=>x.nome==='Coroação antiga'));
  assert.deepEqual(r.cenas.map(c=>[c.tipo, c.titulo]), [['prologo','Sombra no salão'], ['epilogo','Fim distante']]);
  assert.equal(ana.cenas.length, 2);
  // A citação foi contada às 8h, onde só a Ana estava: o eco vai ao rei no mestre; a Ana não conhece o rei, então não recebe.
  const rei = r.mestre.find(x=>x.nome==='Rei Secreto');
  assert.equal(rei.ecos[0].contado_por, 'Velha Vendedora');
  assert.ok(!(beto.registros.find(x=>x.nome==='Rei Secreto')?.ecos ?? []).length);
});

test('duas cenas na mesma hora não compartilham fichas nem relatos reservados', async () => {
  const raiz = await montar();
  const outra = evento('e2','Cena dois',8,'Beto Beta, Rei Secreto.');
  outra.historico[0].revelacao.local = 'Praça do Mercado, Centro';
  const segredo = historico(1,8,'Segredo');
  segredo.revelacao.local = 'Mercado, Centro';
  const pasta = join(raiz,'campanha/cronologia/arquivos-json');
  await writeFile(join(pasta,'Eventos/e2.json'),JSON.stringify(outra));
  await writeFile(join(pasta,'NPCs/n2.json'),JSON.stringify(dossie('n2','Rei Secreto',[segredo])));
  const almanaque = join(raiz,'campanha/cartografia/almanaque');
  await mkdir(almanaque,{recursive:true});
  await writeFile(join(almanaque,'cap01.json'),JSON.stringify({particular:true,
    citacoes:[{titulo:'A confissão',envolvidos:'Velha Vendedora',texto:'Confidência',ouvintes:['Beto Beta']}],
    perspectivas:{'Cena um':{reservado_a:['Beto Beta'],resumo_comum:'Uma despedida',titulo_comum:'Na praça'}}}));
  const dados = await projetarRegistros(raiz);
  const [ana,beto] = ['pj_a','pj_b'].map(id => dados.personagens.find(p => p.id === id));
  assert.deepEqual(beto.registros.map(r => r.id).filter(id => !id.startsWith('ponto:')),['n2']);
  assert.ok(!JSON.stringify(ana).includes('Segredo'));
  assert.ok(!JSON.stringify(ana).includes('Confidência'));
  assert.ok(!JSON.stringify(dados.mestre).includes('Visão do mestre de'), 'o estado global pode conter acontecimentos posteriores');
  assert.equal(ana.mapa.eventos[0].resumo,'Uma despedida');
  assert.equal(ana.mapa.eventos[0].titulo,'Na praça');
  assert.equal(dados.mapa.eventos[0].titulo,'Cena um');
  assert.equal(dados.mapa.eventos[0].resumo,'r');
});

test('todo pino abre um lugar para quem passou por ele, só com o que a pessoa viveu ali', async () => {
  const raiz = await montar();
  const emIntervalo = historico(1, 8, 'Segredo do vale');
  emIntervalo.revelacao.horario = {texto:'08h00m a 09h30m', hora:8};
  const escrever = (nome, dados) => writeFile(join(raiz, 'campanha', nome), JSON.stringify(dados));
  await escrever('cronologia/arquivos-json/Locais/v.json', dossie('v', 'Vale Verde', [emIntervalo]));
  await escrever('cronologia/arquivos-json/Locais/m.json', dossie('m', 'Moinho', [emIntervalo]));
  await escrever('cronologia/arquivos-json/Locais/c.json', {...dossie('c', 'Cais', [emIntervalo]), dados_categoria:{atlas:{pertence_a:{texto:'Vale Verde.'}}}});
  const rota = join(raiz, 'campanha/cartografia/rotas');
  const momento = hora => ({dia:1, mes:'Tarsakh', ano:1, hora});
  const trecho = (id, personagens, de, para, h0, h1) => ({id, personagens, de, para, inicio:{momento:momento(h0)}, fim:{momento:momento(h1)},
    caminho:[[0,0],[0.001,0]], distancia:{valor:300, unidade:'pes', qualidade:'citada'}, ritmo:'normal', modo:'a_pe', tipo_via:'estrada', terreno:'x', fonte:'x'});
  const ponto = (nome, local_id) => ({nome, local_id, ponto:[0,0], qualidade:'citada', base:'b'});
  await writeFile(join(rota, 'ep01.json'), JSON.stringify({cartografia:{areas:[], arvores:[]},
    pontos:{ponte:ponto('Ponte', 'v'), moenda:ponto('Moenda', 'm'), gruta:ponto('Gruta', 'v'), cais:ponto('Beira do rio', 'c'), cais2:ponto('Outra beira', 'c')},
    trechos:[trecho('t1', ['pj_a', 'pj_b'], null, 'ponte', '07:00', '07:30'), trecho('t2', ['pj_a', 'pj_b'], 'ponte', 'moenda', '08:30', '08:40'),
      trecho('t3', ['pj_b'], 'moenda', 'gruta', '09:00', '09:10'),
      trecho('t4', ['pj_a'], 'moenda', 'cais', '10:00', '10:10'), trecho('t5', ['pj_a'], 'cais', 'cais2', '11:00', '11:10')]}));
  const cena = (ordem, titulo, hora, minuto, envolvidos) => ({ordem, titulo, dia:1, mes:'Tarsakh', ano:1, hora, minuto, envolvidos, local:'x', resumo:titulo});
  await writeFile(join(rota, 'ep01-eventos.json'), JSON.stringify({eventos:[cena(1, 'Na ponte', 8, 0, 'Ana Alfa, Beto Beta'), cena(2, 'Só Beto na ponte', 8, 10, 'Beto Beta'),
    cena(3, 'No caminho', 8, 35, 'Ana Alfa, Beto Beta'), cena(4, 'Na moenda', 8, 40, 'Ana Alfa'), cena(5, 'Na gruta', 9, 20, 'Beto Beta'),
    cena(6, 'No cais', 10, 30, 'Ana Alfa'), cena(7, 'Na outra beira', 11, 30, 'Ana Alfa')]}));
  await mkdir(join(raiz, 'campanha/cartografia/almanaque'), {recursive:true});
  await writeFile(join(raiz, 'campanha/cartografia/almanaque/cap01.json'), JSON.stringify({capitulo:1, lugares:{ponte:'Ponte de tábuas.', moenda:true, cais:{interno:true, resumo:'Cais de pedra.'}, cais2:{interno:true}}}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const [ana, beto] = ['pj_a', 'pj_b'].map(id => r.personagens.find(p => p.id === id));
  for (const visao of [ana, beto, {registros:r.mestre, mapa:r.mapa}]) {
    const ids = new Set(visao.registros.map(x => x.id));
    assert.ok(visao.mapa.pontos.length && visao.mapa.pontos.every(p => ids.has(p.registro_id)), 'nenhum pino abre vazio');
    assert.equal(ids.size, visao.registros.length, 'nenhuma ficha repetida');
  }
  const aberto = (visao, nome) => visao.registros.find(x => x.id === visao.mapa.pontos.find(p => p.nome === nome)?.registro_id);
  const cenas = ficha => ficha.historico.map(h => h.descricao);
  assert.equal(aberto(ana, 'Ponte').nome, 'Ponte');
  assert.equal(aberto(ana, 'Ponte').pertence_a, 'v');
  assert.equal(aberto(ana, 'Ponte').resumo, 'Ponte de tábuas.');
  assert.deepEqual(cenas(aberto(ana, 'Ponte')), ['Na ponte']);
  assert.deepEqual(cenas(aberto(beto, 'Ponte')), ['Na ponte', 'Só Beto na ponte']);
  assert.equal(aberto(ana, 'Moenda').id, 'm', 'o pino que já é o lugar de uma ficha abre a própria ficha');
  assert.deepEqual(cenas(aberto(ana, 'Moenda')), ['Na moenda']);
  assert.deepEqual(cenas(aberto(beto, 'Gruta')), ['Na gruta']);
  assert.equal(aberto(ana, 'Moenda').pertence_a, undefined, 'lugar principal não fica dentro de outro');
  assert.equal(aberto(ana, 'Beira do rio').id, 'c');
  assert.equal(aberto(ana, 'Beira do rio').pertence_a, 'v', 'o lugar interno fica dentro do lugar a que a ficha pertence');
  assert.equal(aberto(ana, 'Beira do rio').resumo, 'Cais de pedra.');
  assert.equal(aberto(ana, 'Outra beira').id, 'c');
  assert.deepEqual(cenas(aberto(ana, 'Outra beira')), ['No cais', 'Na outra beira'], 'pontos que dividem a ficha somam as cenas');
  assert.equal(aberto(beto, 'Beira do rio'), undefined);
  assert.equal(aberto(ana, 'Gruta'), undefined, 'o ponto só do caminho de outro não aparece');
  assert.ok(!JSON.stringify(r.personagens).includes('Segredo do vale'), 'a anotação com hora aproximada não vaza pelo pino');
});

test('cada personagem usa a cor fixa da campanha, e quem não tem cor recebe uma da paleta',async()=>{
  const raiz = await montar();
  await writeFile(join(raiz, 'campanha/cartografia/cores.json'), JSON.stringify({personagens:{'Beto Beta':'#123456'}}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  assert.equal(r.mapa.personagens.pj_b.cor, '#123456');
  assert.match(r.mapa.personagens.pj_a.cor, /^#[0-9a-f]{6}$/);
  assert.notEqual(r.mapa.personagens.pj_a.cor, '#123456');
});

test('o mapa de cada diário é gravado em partes, uma camada por vez, e chega inteiro',async()=>{
  const {sincronizarRegistros, partesDoMapa} = await import('../atlas/registros.js');
  const mapa = {unidade:'pes_e_milhas', inicio:0, fim:10, pontos:[{id:'p'}], areas:[{id:'a'}], linhas:[], arvores:[{ponto:[0,0]}], trechos:[], eventos:[]};
  const partes = partesDoMapa(mapa);
  assert.ok(partes.every(p => Object.values(p).filter(v => Array.isArray(v) && v.length).length <= 1));
  const juntar = (alvo, fonte) => { for (const [k, v] of Object.entries(fonte)) alvo[k] = v && typeof v === 'object' && !Array.isArray(v) && alvo[k] && typeof alvo[k] === 'object' ? juntar(alvo[k], v) : v; return alvo; };
  const enviados = [];
  const guardado = {};
  const diario = {ownership:{default:0}, getFlag:()=>guardado.registros ?? {id:'mestre'},
    update:async u=>{ enviados.push(JSON.stringify(u).length); juntar(guardado, u.flags.atlas); }};
  globalThis.game = {user:{isGM:true}, users:[], actors:[], journal:{contents:[diario]}};
  await sincronizarRegistros({versao:1, ate_episodio:1, mestre:[], mapa, personagens:[]});
  assert.deepEqual(guardado.registros.mapa, mapa);
  assert.equal(enviados.length, 1 + partes.length);
});
