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

// Foundry de mentira: diários com marcas e páginas, atualizações que se fundem como no servidor ("-=" apaga a chave)
// e a lista do tamanho de cada mensagem enviada.
function mundoFalso({usuarios = [], atores = []} = {}) {
  const diarios = [], enviados = [];
  const aplicar = (alvo, mudanca) => {
    for (const [k, v] of Object.entries(mudanca)) {
      if (k.startsWith('-=')) delete alvo[k.slice(2)];
      else if (v && typeof v === 'object' && !Array.isArray(v)) aplicar(alvo[k] ??= {}, v);
      else alvo[k] = v;
    }
    return alvo;
  };
  let numero = 0;
  const documento = (dados, pai = null) => {
    const d = {id:'d' + (++numero), ownership:{}, ...structuredClone(dados), parent:pai,
      getFlag:(escopo, k) => d.flags?.[escopo]?.[k], testUserPermission:() => true,
      update:async u => { enviados.push(JSON.stringify(u).length); aplicar(d, structuredClone(u)); return d; },
      delete:async () => { diarios.splice(diarios.indexOf(d), 1); }};
    return d;
  };
  globalThis.game = {user:{isGM:true, id:'gm'}, users:usuarios, actors:atores, journal:{contents:diarios}};
  globalThis.foundry = {documents:{JournalEntry:{create:async dados => {
    const d = documento(dados);
    d.pages = {contents:[]};
    d.createEmbeddedDocuments = async (_, lista) => { for (const x of lista) { enviados.push(JSON.stringify(x).length); d.pages.contents.push(documento(x, d)); } };
    d.deleteEmbeddedDocuments = async (_, ids) => { d.pages.contents = d.pages.contents.filter(p => !ids.includes(p.id)); };
    diarios.push(d);
    return d;
  }}}};
  return {diarios, enviados};
}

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
  const {diarios} = mundoFalso({usuarios, atores:fichas});
  const dados = observadores => ({versao:2, ate_episodio:1, mestre:[], personagens:[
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
  // Ana volta à mesa no capítulo 2, quando o nome é dito; Beto não está e segue sem saber.
  await writeFile(join(raiz, 'campanha/cronologia/arquivos-json/Eventos/e4.json'), JSON.stringify(
    dossie('e4', 'Cena do nome', [historico(2, 8, 'O nome é dito')], {dados_categoria:{registro_do_evento:{envolvidos:{texto:'Ana Alfa, Velha Vendedora.'}}}})));
  const antes = await projetarRegistros(raiz, {ateEpisodio:1});
  const ana1 = antes.personagens.find(p => p.id === 'pj_a');
  assert.ok(ana1.registros.some(r => r.nome === 'Mulher do Mercado'));
  assert.ok(!JSON.stringify(ana1).includes('Velha Vendedora'), 'o nome verdadeiro não vaza antes da hora');
  assert.equal(antes.mestre.find(r => r.nome === 'Velha Vendedora').conhecido_como, 'Mulher do Mercado');
  const depois = await projetarRegistros(raiz, {ateEpisodio:2});
  const velha = depois.personagens.find(p => p.id === 'pj_a').registros.find(r => r.nome === 'Velha Vendedora');
  assert.deepEqual(velha.revelado, {capitulo:2, antes:'Mulher do Mercado'});
});

test('quem já conhece o nome verdadeiro o vê; os demais seguem com o nome do grupo', async () => {
  const raiz = await montar();
  const pasta = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(pasta, {recursive:true});
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1, titulo:'Um', pistas:[], missoes:[],
    nomes:{'Velha Vendedora':{nome:'Mulher do Mercado', conhecem:['Beto Beta']}}}));
  await writeFile(join(raiz, 'campanha/cronologia/arquivos-json/Eventos/e1.json'), JSON.stringify(evento('e1', 'Cena um', 8, 'Ana Alfa, Beto Beta, Velha Vendedora.')));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const ana = r.personagens.find(p => p.id === 'pj_a'), beto = r.personagens.find(p => p.id === 'pj_b');
  assert.ok(ana.registros.some(x => x.nome === 'Mulher do Mercado'));
  assert.ok(!JSON.stringify(ana).includes('Velha Vendedora'), 'o nome verdadeiro não vaza para quem não o conhece');
  assert.ok(beto.registros.some(x => x.nome === 'Velha Vendedora' && !x.revelado));
  assert.equal(r.mestre.find(x => x.nome === 'Velha Vendedora').conhecido_como, 'Mulher do Mercado');
});

test('o pino de um lugar mostra o nome que o grupo conhece no capítulo', async () => {
  const raiz = await montar();
  await writeFile(join(raiz, 'campanha/cronologia/arquivos-json/Locais/v.json'), JSON.stringify(dossie('v', 'Estrada Real', [historico(1, 8, 'A estrada aparece')])));
  await writeFile(join(raiz, 'campanha/cartografia/rotas/ep01.json'), JSON.stringify({cartografia:{areas:[], arvores:[]},
    pontos:{via:{nome:'Estrada Real', local_id:'v', ponto:[0,0], qualidade:'citada', base:'b'}},
    trechos:[{id:'t1', personagens:['pj_a'], de:null, para:'via', inicio:{momento:{dia:1, mes:'Mês', ano:1, hora:'07:00'}}, fim:{momento:{dia:1, mes:'Mês', ano:1, hora:'07:30'}},
      caminho:[[0,0],[0.001,0]], distancia:{valor:300, unidade:'pes', qualidade:'citada'}, ritmo:'normal', modo:'a_pe', tipo_via:'estrada', terreno:'x', fonte:'x'}]}));
  await mkdir(join(raiz, 'campanha/cartografia/almanaque'), {recursive:true});
  await writeFile(join(raiz, 'campanha/cartografia/almanaque/cap01.json'), JSON.stringify({capitulo:1, pistas:[], missoes:[], nomes:{'Estrada Real':'Estrada da Caravana'}}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const ana = r.personagens.find(p => p.id === 'pj_a');
  for (const visao of [ana, {registros:r.mestre, mapa:r.mapa}]) assert.equal(visao.mapa.pontos.find(p => p.registro_id === 'v')?.nome, 'Estrada da Caravana');
  assert.ok(!JSON.stringify(ana).includes('Estrada Real'), 'o nome que o grupo ainda não ouviu não chega ao diário');
});

test('uma cena paralela com destinatários vai só a eles', async () => {
  const raiz = await montar();
  const pasta = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(pasta, {recursive:true});
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1, titulo:'Um', pistas:[], missoes:[],
    prologo:[{titulo:'Sonho de Beto', quando:'', local:'Quarto', envolvidos:'Beto Beta', texto:'Beto sonha com a mãe.', para:['Beto Beta']}]}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const ana = r.personagens.find(p => p.id === 'pj_a'), beto = r.personagens.find(p => p.id === 'pj_b');
  assert.deepEqual(r.cenas.map(c => c.titulo), ['Sonho de Beto']);
  assert.equal(ana.cenas.length, 0, 'o sonho de um não chega ao outro');
  assert.deepEqual(beto.cenas.map(c => c.titulo), ['Sonho de Beto']);
  assert.ok(!('para' in beto.cenas[0]));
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

test('uma linha que resume várias cenas vai a quem esteve em todas, e a parte reservada segue a cena da fonte', async () => {
  const raiz = await montar();
  const pasta = join(raiz,'campanha/cronologia/arquivos-json');
  const cena = (id, titulo, hora, envolvidos, extra = {}) => {
    const e = evento(id, titulo, 0, envolvidos);
    Object.assign(e.historico[0].revelacao, {horario:{texto:hora, hora:Number(hora.slice(0,2)), minuto:Number(hora.slice(3,5))}}, extra);
    return e;
  };
  const linha = (hora, descricao, extra = {}) => ({...historico(1, 0, descricao), ...extra,
    revelacao:{...revelacao(1, 0), horario:{texto:hora, hora:Number(hora.slice(0,2))}}});
  for (const e of [cena('e1','Golpe na ponte','21h28m','Ana Alfa, Beto Beta, Rei Secreto.'),
    cena('e2','Rei cai','21h29m','Ana Alfa, Rei Secreto.'), cena('e3','Ana cura Beto','21h29m','Ana Alfa, Beto Beta.')])
    await writeFile(join(pasta,'Eventos',e.id+'.json'),JSON.stringify(e));
  await writeFile(join(pasta,'NPCs/n2.json'),JSON.stringify(dossie('n2','Rei Secreto',[
    linha('21h28m–21h29m','Luta e cai'), linha('21h29m','O rei sussurra',{fonte:'Cronologia, Episódio 1, evento “Rei cai”'})])));
  const almanaque = join(raiz,'campanha/cartografia/almanaque');
  await mkdir(almanaque,{recursive:true});
  await writeFile(join(almanaque,'cap01.json'),JSON.stringify({perspectivas:{
    'Rei cai':{testemunhas:['Ana Alfa'],reservado_a:['Ana Alfa'],resumo_comum:'O rei cai',fichas_reservadas:['Rei Secreto']},
    'Ana cura Beto':{testemunhas:['Ana Alfa','Beto Beta']}}}));
  const dados = await projetarRegistros(raiz);
  const ver = (id, ficha) => dados.personagens.find(p => p.id === id)?.registros.find(r => r.nome === ficha)?.historico.map(h => h.descricao) ?? [];
  assert.deepEqual(ver('pj_a','Rei Secreto'), ['Luta e cai','O rei sussurra']);
  assert.deepEqual(ver('pj_b','Rei Secreto'), [], 'Beto não viu o rei cair');
  assert.ok(!JSON.stringify(dados.personagens.filter(p => p.id !== 'pj_a')).includes('sussurra'), 'o sussurro fica com quem a cena reserva');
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

test('cada acontecimento do mapa diz quem estava nele e, se houver, o pino do lugar mais específico', async () => {
  const raiz = await montar();
  const rota = join(raiz, 'campanha/cartografia/rotas');
  const momento = hora => ({dia:1, mes:'Tarsakh', ano:1, hora});
  const trecho = (id, personagens, h0, h1) => ({id, personagens, de:null, para:'ponte', inicio:{momento:momento(h0)}, fim:{momento:momento(h1)},
    caminho:[[0,0],[0.001,0]], distancia:{valor:300, unidade:'pes', qualidade:'citada'}, ritmo:'normal', modo:'a_pe', tipo_via:'estrada', terreno:'x', fonte:'x'});
  await writeFile(join(rota, 'ep01.json'), JSON.stringify({cartografia:{areas:[], arvores:[]},
    pontos:{ponte:{nome:'Ponte', ponto:[0.001,0], qualidade:'citada', base:'b'}}, trechos:[trecho('t1', ['pj_a', 'pj_b'], '07:00', '07:30')]}));
  const cena = (ordem, titulo, hora, envolvidos, local) => ({ordem, titulo, dia:1, mes:'Tarsakh', ano:1, hora, minuto:0, envolvidos, local, resumo:titulo});
  await writeFile(join(rota, 'ep01-eventos.json'), JSON.stringify({eventos:[cena(1, 'Na ponte', 8, 'Ana Alfa, Beto Beta', 'Ponte, Vale Verde'),
    cena(2, 'Na estrada', 9, 'Beto Beta', 'Estrada do vale')]}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const [ponte, estrada] = r.mapa.eventos;
  assert.equal(ponte.ponto, r.mapa.pontos.find(p => p.nome === 'Ponte').id);
  assert.deepEqual(ponte.quem, ['pj_a', 'pj_b']);
  assert.equal(estrada.ponto, null, 'sem pino do lugar, o pulso vai ao meio de quem estava lá');
  assert.deepEqual(estrada.quem, ['pj_b']);
  const beto = r.personagens.find(p => p.id === 'pj_b');
  assert.deepEqual(beto.mapa.eventos.map(e => e.quem), [['pj_a', 'pj_b'], ['pj_b']]);
  assert.ok(beto.mapa.eventos.every(e => e.quem.every(id => id in beto.mapa.personagens)), 'quem estava fica só entre os personagens daquele diário');
});

test('cada personagem usa a cor fixa da campanha, e quem não tem cor recebe uma da paleta',async()=>{
  const raiz = await montar();
  await writeFile(join(raiz, 'campanha/cartografia/cores.json'), JSON.stringify({personagens:{'Beto Beta':'#123456'}}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  assert.equal(r.mapa.personagens.pj_b.cor, '#123456');
  assert.match(r.mapa.personagens.pj_a.cor, /^#[0-9a-f]{6}$/);
  assert.notEqual(r.mapa.personagens.pj_a.cor, '#123456');
});

test('cada diário é guardado em páginas por capítulo: só as que mudaram são reenviadas e a leitura remonta tudo',async()=>{
  const {sincronizarRegistros, consultarRegistros} = await import('../atlas/registros.js');
  const {diarios, enviados} = mundoFalso();
  const ficha = (id, eps) => ({id, categoria:'npc', nome:'Ficha '+id, historico:eps.map(episodio => ({episodio, data:'1 de Mês', horario:'08h00m', descricao:'Visto no '+episodio}))});
  const mapa = cap => ({unidade:'pes_e_milhas', inicio:0, fim:10, pontos:[{id:'1:p', capitulo:1}, {id:'2:q', capitulo:2, nome:cap}], areas:[], linhas:[],
    arvores:[{ponto:[0,0], capitulo:1}], trechos:[], eventos:[{ordem:1, capitulo:2, titulo:'Cena', minuto:5}]});
  const dados = cap => ({versao:2, ate_episodio:2, mestre:[ficha('a', [1]), ficha('b', [1, 2])], mapa:mapa(cap), herois:[], cenas:[], personagens:[]});
  const primeira = await sincronizarRegistros(dados('Ponte'));
  assert.equal(primeira.paginas.enviadas, 2);
  const [diario] = diarios;
  assert.deepEqual(diario.pages.contents.map(p => p.name), ['Capítulo 1', 'Capítulo 2']);
  const [lida] = consultarRegistros();
  assert.deepEqual(lida.registros, dados('Ponte').mestre);
  assert.deepEqual(lida.mapa, mapa('Ponte'));
  const igual = await sincronizarRegistros(dados('Ponte'));
  assert.deepEqual(igual.paginas, {enviadas:0, mantidas:2});
  const outra = await sincronizarRegistros(dados('Ponte Velha'));
  assert.deepEqual(outra.paginas, {enviadas:1, mantidas:1});
  assert.equal(consultarRegistros()[0].mapa.pontos[1].nome, 'Ponte Velha');
  assert.ok(enviados.every(n => n < 400_000));
});

test('no meio de uma gravação a leitura mantém a última versão inteira, e o diário antigo é convertido',async()=>{
  const {sincronizarRegistros, consultarRegistros} = await import('../atlas/registros.js');
  const {diarios} = mundoFalso();
  const antigo = await globalThis.foundry.documents.JournalEntry.create({name:'Registros · Mestre', ownership:{default:0},
    flags:{atlas:{registros:{id:'mestre', tipo:'mestre', registros:[]}}}});
  const dados = nome => ({versao:2, ate_episodio:1, mestre:[{id:'a', categoria:'npc', nome, historico:[{episodio:1, data:'d', horario:'h', descricao:'x'}]}], personagens:[]});
  await sincronizarRegistros(dados('Primeiro'));
  assert.equal(diarios.length, 1);
  assert.equal(antigo.getFlag('atlas', 'registros'), undefined);
  assert.equal(consultarRegistros()[0].registros[0].nome, 'Primeiro');
  // A página nova chega, mas a cabeça ainda é a da gravação anterior.
  const [pagina] = antigo.pages.contents;
  await pagina.update({flags:{atlas:{pagina:{hash:'outro', dados:'[]'}}}});
  assert.equal(consultarRegistros()[0].registros[0].nome, 'Primeiro');
});

test('paginar e juntar são inversos exatos, e um capítulo grande se divide em mais de uma página',async()=>{
  const {paginar, juntar} = await import('../atlas/paginas.js');
  const historico = Array.from({length:40}, (_, j) => ({episodio:1 + (j % 3), descricao:'Entrada '+j+' '.repeat(50)}));
  const visao = {tipo:'personagem', id:'pj', nome:'Ana', ate_episodio:3, jornada:null, herois:[{id:'pj', nome:'Ana', capitulos:[1, 2, 3], combates:[]}],
    registros:[{id:'x', categoria:'npc', nome:'X', historico}, {id:'y', categoria:'local', nome:'Y', historico:[]}],
    mapa:{unidade:'pes_e_milhas', inicio:0, fim:9, dia:null, personagens:{}, visao_pes:700, pontos:[{id:'3:a', capitulo:3}, {id:'1:b', capitulo:1}],
      areas:[], linhas:[], arvores:[], trechos:[], eventos:[]},
    cenas:[{capitulo:2, tipo:'prologo', titulo:'Longe', texto:'t'}]};
  const {cabeca, paginas} = paginar(visao, 900);
  assert.ok(paginas.length > 3 && paginas.every(p => p.dados.length <= 900 || JSON.parse(p.dados).length === 1));
  assert.ok(paginas.some(p => p.chave === '1.2'));
  assert.deepEqual(juntar(JSON.parse(JSON.stringify(cabeca)), paginas.map(p => JSON.parse(p.dados)).reverse()), visao);
});

test('cada personagem vê o retrato e o nome do último capítulo em que esteve à mesa', async () => {
  const raiz = await montar();
  const json = join(raiz, 'campanha/cronologia/arquivos-json');
  const pasta = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(pasta, {recursive:true});
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1, titulo:'Um', pistas:[], missoes:[],
    sabe:{'Ferreiro Calado':'Bate o ferro sem dizer palavra.'}, nomes:{'Ferreiro Calado':'Homem da Forja'}}));
  await writeFile(join(pasta, 'cap02.json'), JSON.stringify({capitulo:2, titulo:'Dois', pistas:[], missoes:[],
    sabe:{'Ferreiro Calado':'Confessa que forjou a chave roubada.'}, nomes:{'Ferreiro Calado':'Ferreiro Calado'}}));
  // Beto e Ana conhecem o ferreiro no capítulo 1; só Ana volta à mesa no 2, quando ele se apresenta e confessa.
  await writeFile(join(json, 'NPCs/n3.json'), JSON.stringify(dossie('n3', 'Ferreiro Calado', [historico(1, 9, 'Forja'), historico(2, 8, 'Confissão')])));
  await writeFile(join(json, 'Eventos/e2.json'), JSON.stringify(evento('e2', 'Cena dois', 9, 'Beto Beta, Ana Alfa, Rei Secreto, Ferreiro Calado.')));
  await writeFile(join(json, 'Eventos/e4.json'), JSON.stringify(
    dossie('e4', 'Cena da confissão', [historico(2, 8, 'A confissão')], {dados_categoria:{registro_do_evento:{envolvidos:{texto:'Ana Alfa, Ferreiro Calado.'}}}})));
  const r = await projetarRegistros(raiz, {ateEpisodio:2});
  const ficha = id => r.personagens.find(p => p.id === id).registros.find(x => x.id === 'n3');
  assert.equal(ficha('pj_a').resumo, 'Confessa que forjou a chave roubada.');
  assert.equal(ficha('pj_a').nome, 'Ferreiro Calado');
  assert.equal(ficha('pj_b').resumo, 'Bate o ferro sem dizer palavra.');
  assert.equal(ficha('pj_b').nome, 'Homem da Forja');
});

test('a morte encerra o diário: dia, hora, lugar e palavras vêm do acontecimento, e o morto não presencia mais nada', async () => {
  const raiz = await montar();
  const pasta = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(pasta, {recursive:true});
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1, titulo:'Um', pistas:[], missoes:[],
    mortes:[{personagem:'Ana Alfa', evento:'Cena um', palavras:'Até logo.', fonte:'x'}]}));
  await writeFile(join(raiz, 'campanha/cartografia/rotas/ep01-eventos.json'), JSON.stringify({eventos:[{ordem:1, titulo:'Cena um', dia:1, mes:'Mês', ano:1,
    hora:8, minuto:0, envolvidos:'Ana Alfa', local:'Ponte do Rio, Cidade', resumo:'r'}]}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const ana = r.personagens.find(p => p.id === 'pj_a');
  assert.deepEqual(ana.heroi.morte, {capitulo:1, quando:'1 de Mês de 1, 08h00m', local:'Ponte do Rio', evento:'Cena um', palavras:'Até logo.'});
  assert.equal(r.mapa.personagens.pj_a.morte.local, 'Ponte do Rio');
  assert.equal(r.personagens.find(p => p.id === 'pj_b').mapa.personagens.pj_a?.morte, undefined, 'quem não viu a morte não a recebe no mapa');
  // A cena futura do mesmo capítulo (10h00m) vem depois da morte: Ana não a presencia.
  assert.ok(!ana.registros.some(x => x.nome === 'Cena futura'));
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1, titulo:'Um', pistas:[], missoes:[], mortes:[{personagem:'Ana Alfa', evento:'Cena nenhuma'}]}));
  await assert.rejects(projetarRegistros(raiz, {ateEpisodio:1}), /sem o acontecimento/);
});

test('quem volta presencia de novo a partir do retorno: sem memorial, e o mapa marca a volta', async () => {
  const raiz = await montar();
  const pasta = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(pasta, {recursive:true});
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1, titulo:'Um', pistas:[], missoes:[],
    mortes:[{personagem:'Ana Alfa', evento:'Cena um', palavras:'Até logo.'}]}));
  await writeFile(join(pasta, 'cap02.json'), JSON.stringify({capitulo:2, titulo:'Dois', pistas:[], missoes:[],
    retornos:[{personagem:'Ana Alfa', evento:'Cena da volta'}]}));
  await writeFile(join(raiz, 'campanha/cartografia/rotas/ep01-eventos.json'), JSON.stringify({eventos:[{ordem:1, titulo:'Cena um', dia:1, mes:'Mês', ano:1,
    hora:8, minuto:0, envolvidos:'Ana Alfa', local:'Ponte do Rio, Cidade', resumo:'r'}]}));
  const passo = {id:'t9', personagens:['pj_a', 'pj_b'], de:'p9', para:null, inicio:{momento:{dia:2, mes:'Mês', ano:1, hora:'09:00'}},
    fim:{momento:{dia:2, mes:'Mês', ano:1, hora:'09:10'}}, caminho:[[0,0],[0.001,0]], distancia:{valor:300, unidade:'pes', qualidade:'estimativa_de_mesa'},
    ritmo:'normal', modo:'a_pe', tipo_via:'estrada', terreno:'x', fonte:'x'};
  await writeFile(join(raiz, 'campanha/cartografia/rotas/ep02.json'), JSON.stringify({pontos:{p9:{nome:'Ponte do Rio', local_id:'n1', ponto:[0,0],
    qualidade:'estimativa_de_mesa', base:'b'}}, trechos:[passo], cartografia:{areas:[], arvores:[]}}));
  await writeFile(join(raiz, 'campanha/cartografia/rotas/ep02-eventos.json'), JSON.stringify({eventos:[{ordem:1, titulo:'Cena da volta', dia:2, mes:'Mês', ano:1,
    hora:9, minuto:0, envolvidos:'Ana Alfa, Beto Beta', local:'Ponte do Rio, Cidade', resumo:'r'}]}));
  const r = await projetarRegistros(raiz, {ateEpisodio:2});
  const ana = r.personagens.find(p => p.id === 'pj_a');
  assert.equal(ana.heroi.morte, undefined, 'quem voltou não tem memorial');
  const morte = r.mapa.personagens.pj_a.morte;
  assert.ok('volta' in morte, 'o mapa marca a volta (o minuto em si é coberto pelo teste dos pinos)');
  assert.ok(ana.mapa.eventos.some(e => e.titulo === 'Cena da volta'), 'a cena da volta entra no diário de quem voltou');
  await writeFile(join(pasta, 'cap02.json'), JSON.stringify({capitulo:2, titulo:'Dois', pistas:[], missoes:[], retornos:[{personagem:'Beto Beta', evento:'Cena da volta'}]}));
  await assert.rejects(projetarRegistros(raiz, {ateEpisodio:2}), /quem não caiu/);
});

test('o painel da última jornada chega em peças a quem as conhece, com a missão ligada à ficha do diário',async()=>{
  const raiz = await montar();
  await writeFile(join(raiz, 'campanha/cronologia/arquivos-json/Missões/m1.json'), JSON.stringify(dossie('m1', 'Achar o Pão', [historico(1, 8, 'A busca começa')])));
  const pasta = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(pasta, {recursive:true});
  await writeFile(join(pasta, 'cap01.json'), JSON.stringify({capitulo:1, titulo:'Primeiro', pistas:[],
    missoes:[{ficha:'Achar o Pão', situacao:'Aberta', texto:'Achar o pão sumido.', conhecida_por:['Ana Alfa','Beto Beta']}],
    jornada:{estado_final:'O grupo acampa.', pontas_soltas:'', gancho:'A estrada segue.'},
    painel:{momento:'1 de Mês de 1 CV, 20h00m', dia:1, mes:'Mês', local:'Acampamento',
      herois:[{nome:'Ana Alfa', estado:'Descansada', texto:'Dormiu oito horas.'}],
      resolver:[{titulo:'O pão sumido', missao:'Achar o Pão', texto:'Alguém leva o pão à noite.'},
        {titulo:'Segredo de Ana', para:['Ana Alfa'], texto:'Só Ana sabe disto.'}],
      misterios:[{titulo:'Quem é o rei', texto:'Ninguém sabe quem é o rei.'}],
      prazos:[{titulo:'Feira', dia:3, mes:'Mês', texto:'A feira abre no dia 3.'}, {titulo:'Sem dia', texto:'Fica de fora.'}]}}));
  const r = await projetarRegistros(raiz, {ateEpisodio:1});
  const p = r.jornada.painel;
  assert.equal(p.local, 'Acampamento');
  assert.equal(p.resolver.length, 2, 'o mestre vê todas as peças');
  assert.equal(p.resolver[0].ficha, 'm1');
  assert.ok(!('missao' in p.resolver[0]) && !('para' in p.resolver[1]));
  assert.deepEqual(p.prazos.map(x => x.titulo), ['Feira']);
  const ana = r.personagens.find(x=>x.id==='pj_a');
  assert.deepEqual(ana.jornada.painel.resolver.map(x => x.titulo), ['O pão sumido', 'Segredo de Ana']);
  const beto = r.personagens.find(x=>x.id==='pj_b');
  if (beto.jornada) assert.deepEqual(beto.jornada.painel.resolver.map(x => x.titulo), ['O pão sumido']);
  const fora = r.personagens.map(x => x.jornada?.painel).filter(Boolean);
  assert.ok(fora.every(pl => pl.resolver.every(x => !x.missao || x.ficha)));
});
