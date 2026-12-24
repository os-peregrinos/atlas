import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { montarCodice, juntarVisoes } from '../atlas/codice.js';
import { montarInvestigacao, pistasPorMissao, contemTermo, quadroDe } from '../atlas/investigacao.js';
import { projetarRegistros } from '../registros.mjs';

const h = (episodio, descricao) => ({episodio, data:'1 de Mês de 1 CV', horario:'08h00m', local:'Feira, Vale', tipo:'Aparição', certeza:'Confirmado', descricao});
const eco = {titulo:'O roubo antigo', texto:'Levaram o anel.', contado_por:'Moleira', contado_em:'1 de Mês de 1 CV'};
const registros = [
  {id:'m1', categoria:'missao', nome:'Achar o Anel', situacao:'Aberta.', objetivo:'Achar o anel.', assumida_por:['Ana'], historico:[h(1, 'A busca começa')],
    rumores:[{tipo:'Rumor', capitulo:2, texto:'O anel caiu no rio.'}], ecos:[eco]},
  {id:'m2', categoria:'missao', nome:'Salvar o Moinho', situacao:'Cumprida', historico:[]},
  {id:'m3', categoria:'missao', nome:'Vencer a Corrida', situacao:'Fracassada', historico:[]},
  {id:'d1', categoria:'documento', nome:'Carta Rasgada', historico:[h(1, 'Cai da bolsa')], escrito:{capitulo:1, texto:'Venha ao rio.'}},
  {id:'n1', categoria:'npc', nome:'Moleira', historico:[], ecos:[eco],
    rumores:[{tipo:'Visto', capitulo:1, texto:'A carta fala do rio.', item:'d1', trecho:'Venha ao rio.', missoes:['m1', 'inexistente']}]}
];

test('cada missão junta as próprias pistas, as que servem a ela, os escritos e o estado', () => {
  const caso = montarInvestigacao(montarCodice(registros));
  assert.deepEqual(caso.missoes.map(m => [m.id, m.estado]), [['m1', 'aberta'], ['m2', 'cumprida'], ['m3', 'perdida']]);
  const m = caso.missao('m1');
  assert.deepEqual(m.pistas.map(p => p.texto), ['A carta fala do rio.', 'O anel caiu no rio.']);
  assert.equal(m.escritos[0], 'd1');
  assert.equal(m.pistas[0].trecho, 'Venha ao rio.');
  assert.deepEqual(montarCodice(registros).ficha('d1').tiradas.map(p => [p.ficha, p.texto]), [['n1', 'A carta fala do rio.']]);
  assert.deepEqual(m.pistas[0].missoes, ['m1']);
  assert.deepEqual(caso.escrito('d1').pistas.map(p => p.texto), ['A carta fala do rio.']);
  assert.ok(caso.escrito('d1').missoes.includes('m1'));
  assert.equal(caso.ecos.length, 1);
  assert.deepEqual(caso.ecos[0].fichas, ['m1', 'n1']);
});

test('as pistas se reúnem pela missão a que servem, e as soltas ficam no fim', () => {
  const solta = {id:'n2', categoria:'npc', nome:'Barqueiro', historico:[], rumores:[{tipo:'Rumor', capitulo:1, texto:'O barco sumiu.'},
    {tipo:'Visto', capitulo:1, texto:'A roda parou.', missoes:['m2', 'm1']}]};
  const grupos = pistasPorMissao(montarInvestigacao(montarCodice([...registros, solta])));
  assert.deepEqual(grupos.map(g => [g.missao?.id ?? null, g.pistas.map(p => p.texto)]), [
    ['m1', ['A carta fala do rio.', 'A roda parou.', 'O anel caiu no rio.']], ['m2', ['A roda parou.']], [null, ['O barco sumiu.']]]);
});

test('a busca ignora acentos e a ordem das palavras', () => {
  assert.ok(contemTermo('rio PONTE', 'A ponte sobre o Río'));
  assert.ok(contemTermo('', 'qualquer'));
  assert.ok(!contemTermo('rio torre', 'A ponte sobre o rio'));
});

test('o quadro fixa uma vez só, e tirar um pino desfaz a ligação', () => {
  let gravado = null;
  const q = quadroDe({ler:() => gravado, gravar:d => { gravado = d; }});
  q.fixar({ficha:'m1', texto:'a', tipo:'Visto'});
  q.fixar({ficha:'m1', texto:'a', tipo:'Visto'});
  q.fixar({ficha:'m1', texto:'b', tipo:'Visto'});
  assert.equal(gravado.pinos.length, 2);
  q.pinos[1].ligada = q.pinos[0].id;
  q.tirar(q.pinos[0].id);
  assert.deepEqual(gravado.pinos.map(p => [p.texto, p.ligada]), [['b', null]]);
  assert.equal(quadroDe(undefined), null);
});

test('o diário conjunto guarda o escrito lido por um dos dois', () => {
  const visao = (nome, r) => ({tipo:'personagem', diario:nome, nome, ate_episodio:1, registros:[r], mapa:null});
  const {escrito, ...semLer} = registros[3];
  const j = juntarVisoes([visao('Ana', semLer), visao('Beto', registros[3])]);
  assert.deepEqual(j.registros[0].escrito, escrito);
});

// Campanha fictícia mínima: um documento do primeiro capítulo e outro que só aparece no segundo.
async function campanha(...capitulos) {
  const raiz = await mkdtemp(join(tmpdir(), 'atlas-'));
  const historico = ep => ({revelacao:{episodio:ep, data:{texto:'1 de Mês de 1 CV'}, horario:{texto:'08h00m', hora:8}, local:'Feira'}, tipo:'Aparição', certeza:'Confirmado', descricao:'Surge'});
  const ficha = (id, titulo, ...eps) => ({id, titulo, visao_geral:'', estado_atual:{}, rumores:[], historico:eps.map(historico)});
  const pastas = {'Personagens dos Jogadores':[ficha('pj_a', 'Ana Alfa'), ficha('pj_b', 'Beto Beta')], Eventos:[],
    Documentos:[ficha('d1', 'Carta Rasgada', 1), ficha('d2', 'Mapa Futuro', 2)], 'Missões':[ficha('m1', 'Achar o Anel', 1)], NPCs:[ficha('n1', 'Moleira', 1)],
    Itens:[ficha('i1', 'Espada Partida', 1), ficha('i2', 'Espada Futura', 2)], Locais:[], Criaturas:[], Sociedades:[], Divindades:[], Magias:[], Combates:[]};
  for (const [nome, lista] of Object.entries(pastas)) {
    const pasta = join(raiz, 'campanha/cronologia/arquivos-json', nome);
    await mkdir(pasta, {recursive:true});
    for (const d of lista) await writeFile(join(pasta, d.id + '.json'), JSON.stringify(d));
  }
  const rotas = join(raiz, 'campanha/cartografia/rotas'), almanaque = join(raiz, 'campanha/cartografia/almanaque');
  await mkdir(rotas, {recursive:true});
  await mkdir(almanaque, {recursive:true});
  const momento = hora => ({dia:1, mes:'Mês', ano:1, hora});
  for (let i = 0; i < capitulos.length; i++) {
    const n = String(i + 1).padStart(2, '0');
    await writeFile(join(almanaque, 'cap' + n + '.json'), JSON.stringify({capitulo:i + 1, pistas:[], missoes:[], ...capitulos[i]}));
    await writeFile(join(rotas, 'ep' + n + '.json'), JSON.stringify({pontos:{['p' + n]:{nome:'Ponto', local_id:'x', ponto:[0, 0], qualidade:'estimativa_de_mesa', base:'b'}},
      trechos:[{id:'t' + n, personagens:['pj_a'], de:'p' + n, para:null, inicio:{momento:momento('08:00')}, fim:{momento:momento('08:10')}, caminho:[[0, 0], [0.001, 0]],
        distancia:{valor:300, unidade:'pes', qualidade:'estimativa_de_mesa'}, ritmo:'normal', modo:'a_pe', tipo_via:'estrada', terreno:'x', fonte:'x'}],
      cartografia:{areas:[], arvores:[]}}));
    await writeFile(join(rotas, 'ep' + n + '-eventos.json'), JSON.stringify({eventos:[]}));
  }
  return raiz;
}
const carta = {ficha:'Carta Rasgada', texto:'Venha ao rio.\n\nTraga o anel.', idioma:'Comum', leitores:['Ana Alfa'], fonte:{transcricao:'0:01:00'}};
const pista = {id:'cap01-a', ficha:'Moleira', tipo:'Visto', texto:'A carta marca um encontro.', ouvintes:['Ana Alfa', 'Beto Beta'], item:'Carta Rasgada', trecho:'Traga o anel.', missoes:['Achar o Anel']};
const missao = {ficha:'Achar o Anel', situacao:'Aberta', texto:'Achar o anel.', conhecida_por:['Ana Alfa']};

test('o escrito chega só a quem leu, e a pista só liga ao que o personagem conhece', async () => {
  const r = await projetarRegistros(await campanha({escritos:[carta], pistas:[pista], missoes:[missao]}), {ateEpisodio:1});
  const de = id => r.personagens.find(p => p.id === id).registros;
  assert.equal(r.mestre.find(x => x.id === 'd1').escrito.texto, carta.texto);
  assert.equal(de('pj_a').find(x => x.id === 'd1').escrito.texto, carta.texto);
  assert.deepEqual(de('pj_a').find(x => x.id === 'd1').escrito.lido_por, ['Ana']);
  const daAna = de('pj_a').find(x => x.id === 'n1').rumores[0], doBeto = de('pj_b').find(x => x.id === 'n1').rumores[0];
  assert.deepEqual([daAna.item, daAna.trecho, daAna.missoes], ['d1', 'Traga o anel.', ['m1']]);
  assert.equal(doBeto.texto, pista.texto);
  // Beto ouviu a pista e sabe de que carta veio, mas não a leu: fica sem o trecho, sem o texto e sem a missão alheia.
  assert.equal(doBeto.item, 'd1');
  assert.ok(!('trecho' in doBeto) && !('missoes' in doBeto));
  assert.ok(!de('pj_b').some(x => x.id === 'm1'));
  assert.ok(!/Venha ao rio|Traga o anel/.test(JSON.stringify(de('pj_b'))));
  assert.ok(!/transcri|0:01:00|"fonte"/.test(JSON.stringify(r)));
});

test('a pista de um objeto sem texto guarda só o objeto; a de um documento exige o trecho exato', async () => {
  const {trecho, ...semTrecho} = pista;
  const projetar = async (...p) => projetarRegistros(await campanha({escritos:[carta], pistas:p, missoes:[missao]}), {ateEpisodio:1});
  const r = await projetar({...semTrecho, item:'Espada Partida'});
  for (const registros of [r.mestre, ...r.personagens.map(p => p.registros)]) {
    const p = registros.find(x => x.id === 'n1').rumores[0];
    assert.equal(p.item, 'i1');
    assert.ok(!('trecho' in p) && registros.some(x => x.id === 'i1'));
  }
  await assert.rejects(projetar(semTrecho), /sem o trecho/);
  const com = escritos => campanha({escritos, pistas:[semTrecho], missoes:[missao]}).then(c => projetarRegistros(c, {ateEpisodio:1}));
  await assert.rejects(com([]), /sem o trecho/);
  await com([{ficha:carta.ficha, aparencia:'Folha ilegível.', leitores:carta.leitores}]);
  // Sem leitores, a aparência chega a quem recebeu a pista, e ninguém consta como leitor.
  const visto = await com([{ficha:carta.ficha, aparencia:'Folha ilegível.', leitores:[]}]);
  for (const p of visto.personagens) assert.deepEqual(p.registros.find(x => x.id === 'd1').escrito,
    {capitulo:1, texto:'', aparencia:'Folha ilegível.', idioma:null, imagem:null, lido_por:[]});
  await assert.rejects(projetar({...pista, trecho:'Nunca foi escrito.'}), /não está no escrito/);
  await assert.rejects(projetar({...pista, item:'Espada Partida'}), /não está no escrito/);
  await assert.rejects(projetar({...pista, item:undefined}), /sem o item/);
  await assert.rejects(projetar({...semTrecho, item:'Moleira'}), /ainda não apareceu/);
  await assert.rejects(projetarRegistros(await campanha({pistas:[{...semTrecho, item:'Espada Futura'}], missoes:[missao]}, {}), {ateEpisodio:2}), /ainda não apareceu/);
});

test('nenhum capítulo recebe documento, texto ou pista de um capítulo seguinte', async () => {
  const futuro = {...carta, ficha:'Mapa Futuro'};
  // O documento só surge no segundo capítulo: copiá-lo no primeiro é recusado, mesmo com os dois gravados.
  await assert.rejects(projetarRegistros(await campanha({escritos:[futuro]}), {ateEpisodio:1}), /antes de o documento aparecer/);
  await assert.rejects(projetarRegistros(await campanha({escritos:[futuro]}, {}), {ateEpisodio:2}), /antes de o documento aparecer/);
  // Pista do primeiro capítulo tirada de um escrito que só foi lido no segundo.
  await assert.rejects(projetarRegistros(await campanha({pistas:[pista], missoes:[missao]}, {escritos:[carta]}), {ateEpisodio:2}), /não está no escrito/);
  // Registrado no capítulo certo, o primeiro continua sem saber dele.
  const raiz = await campanha({}, {escritos:[futuro]});
  assert.ok(!/Mapa Futuro|Venha ao rio/.test(JSON.stringify(await projetarRegistros(raiz, {ateEpisodio:1}))));
  assert.match(JSON.stringify(await projetarRegistros(raiz, {ateEpisodio:2})), /Venha ao rio/);
});

test('o mural liga as missões ao que elas têm em comum, sempre no mesmo lugar', async () => {
  const {montarCodice} = await import('../atlas/codice.js');
  const {montarInvestigacao, muralDasMissoes} = await import('../atlas/investigacao.js');
  const e = (episodio, descricao) => ({episodio, data:'1 de Mês de 1 CV', horario:'08h00m', descricao});
  const registros = [
    {id:'m1', categoria:'missao', nome:'Achar o Ladrão', situacao:'Ativa', historico:[e(1, 'Pedem achar o ladrão; a Carta Sem Selo aparece')],
      rumores:[{tipo:'Rumor', capitulo:1, texto:'Viram a carta', item:'d1'}]},
    {id:'m2', categoria:'missao', nome:'Salvar a Ponte', situacao:'Ativa', historico:[e(1, 'A ponte ameaça cair; a Carta Sem Selo fala dela')],
      rumores:[{tipo:'Rumor', capitulo:1, texto:'A carta cita a ponte', item:'d1'}]},
    {id:'d1', categoria:'documento', nome:'Carta Sem Selo', historico:[e(1, 'Achar o Ladrão e Salvar a Ponte')]},
    {id:'n1', categoria:'npc', nome:'Guarda', historico:[{episodio:1, data:'2 de Mês de 1 CV', horario:'20h00m', descricao:'Ronda sozinho'}]}
  ];
  const codice = montarCodice(registros, {ateEpisodio:1});
  const mural = muralDasMissoes(montarInvestigacao(codice), codice);
  assert.deepEqual(mural.nos.map(n => n.id).sort(), ['d1', 'm1', 'm2']);
  assert.deepEqual(mural.fios.map(f => f.de + '>' + f.para).sort(), ['m1>d1', 'm2>d1']);
  assert.deepEqual(muralDasMissoes(montarInvestigacao(codice), codice), mural);
  assert.ok(mural.nos.every(n => n.x >= 0 && n.x <= 1 && n.y >= 0 && n.y <= 1));
});
