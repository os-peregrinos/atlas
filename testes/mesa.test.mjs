import test from 'node:test';
import assert from 'node:assert/strict';
import { montarCodice } from '../atlas/codice.js';
import { fiosEmAberto, quemSabe, holofote, montarAlbum, ultimaVez } from '../atlas/mesa.js';
import { agruparAvisos, lugaresNoTempo, pinosDosLugares } from '../atlas/descobertas.js';
import { feitos } from '../atlas/jogo.js';

// Dados fictícios: nenhuma linha da campanha.
const h = (descricao, episodio = 1, local = 'Feira, Cidade', horario = '08h00m') => ({episodio, data:'1 de Mês de 1 CV', horario, local, tipo:'Aparição', certeza:'Confirmado', descricao});
const registros = [
  {id:'n1', categoria:'npc', nome:'Velha Vendedora', revelado:{capitulo:2, antes:'Mulher do Mercado'}, historico:[h('Ana compra pão'), h('Ana volta', 2, 'Ponte, Cidade', '09h00m')]},
  {id:'l1', categoria:'local', nome:'Feira', historico:[h('Chegam à feira')]},
  {id:'d1', categoria:'documento', nome:'Carta Selada', escrito:{capitulo:1, texto:'Venha só.', lido_por:['Ana']}, historico:[h('Ana lê a carta')]},
  {id:'d2', categoria:'documento', nome:'Pergaminho Velho', escrito:{capitulo:2, texto:'', aparencia:'Runas apagadas.', lido_por:[]}, historico:[h('Acham o pergaminho', 2)]},
  {id:'b1', categoria:'combate', nome:'Briga na Feira', historico:[h('A briga', 2)]},
  {id:'m1', categoria:'missao', nome:'Achar o anel', situacao:'Aberta', assumida_por:['Ana'], historico:[h('Pedem o anel')],
    rumores:[{tipo:'Questão em Aberto', capitulo:2, texto:'Quem levou o anel?', ouvido_por:['Beto']}, {tipo:'Rumor', capitulo:1, texto:'O anel brilha', ouvido_por:['Ana', 'Beto']}]},
  {id:'m2', categoria:'missao', nome:'Vender pão', situacao:'Cumprida', historico:[h('Pão vendido')]}
];
const personagens = [{id:'pj_a', nome:'Ana Alfa', cor:'#123456', diario:'da'}, {id:'pj_b', nome:'Beto Beta', cor:'#654321', diario:'db'}];

test('fios em aberto: missões abertas, mistérios por capítulo e escritos que ninguém leu', () => {
  const fios = fiosEmAberto(montarCodice(registros));
  assert.deepEqual(fios.missoes.map(m => m.nome), ['Achar o anel']);
  assert.deepEqual(fios.misterios.map(g => [g.capitulo, g.itens.map(i => i.texto)]), [[2, ['Quem levou o anel?']]]);
  assert.deepEqual(fios.ilegiveis.map(e => e.nome), ['Pergaminho Velho']);
});

test('quem sabe o quê cruza pistas, escritos e nomes com cada personagem', () => {
  const outras = [{diario:'da', registros:[{id:'n1', nome:'Velha Vendedora'}]}, {diario:'db', registros:[{id:'n1', nome:'Mulher do Mercado'}]}];
  const grupos = quemSabe(montarCodice(registros), personagens, outras);
  const achar = texto => grupos.flatMap(g => g.itens).find(x => x.texto.startsWith(texto));
  assert.deepEqual(grupos.map(g => g.capitulo), [2, 1], 'do capítulo mais recente ao primeiro');
  assert.deepEqual(achar('O anel brilha').sabem, ['pj_a', 'pj_b']);
  assert.deepEqual(achar('As palavras de Carta').sabem, ['pj_a']);
  assert.deepEqual(achar('Antes conhecido').sabem, ['pj_a'], 'só quem já tem o nome verdadeiro');
  assert.equal(achar('Quem levou').ninguem, false);
});

test('o holofote conta as cenas de cada personagem por capítulo e no total', () => {
  const mapa = {personagens:{pj_a:{nome:'Ana Alfa', cor:'#1'}, pj_b:{nome:'Beto Beta', cor:'#2'}},
    eventos:[{minuto:1, capitulo:1, quem:['pj_a', 'pj_b']}, {minuto:2, capitulo:1, quem:['pj_a']}, {minuto:3, capitulo:2, quem:['pj_b', 'pj_b']}]};
  const luz = holofote(mapa);
  assert.deepEqual(luz.capitulos.map(c => [c.capitulo, c.cenas, c.por]), [[2, 1, {pj_a:0, pj_b:1}], [1, 2, {pj_a:2, pj_b:1}]]);
  assert.deepEqual(luz.total, {pj_a:2, pj_b:2});
});

test('o álbum tem uma página por capítulo, com a queda primeiro', () => {
  const visao = {herois:[{id:'pj_a', nome:'Ana Alfa', morte:{capitulo:2, quando:'1 de Mês', palavras:'Sigam.'}}],
    mapa:{pontos:[{id:'p1', registro_id:'l1'}], eventos:[{ponto:'p1', minuto:1, capitulo:1}]}};
  const album = montarAlbum(montarCodice(registros), visao);
  assert.deepEqual(album.map(p => p.capitulo), [2, 1]);
  assert.deepEqual(album[0].momentos.map(m => m.tipo), ['queda', 'batalha', 'nome']);
  assert.deepEqual(album[1].momentos.map(m => m.tipo), ['escrito', 'lugar']);
  assert.deepEqual(montarAlbum(montarCodice(registros), {})[1].momentos.map(m => m.tipo), ['escrito'], 'lugar só citado não é primeira vez');
});

test('da última vez aponta a entrada mais recente da ficha', () => {
  const f = montarCodice(registros).ficha('n1');
  assert.deepEqual(ultimaVez(f), {capitulo:2, quando:'1 de Mês de 1 CV, 09h00', local:'Ponte'});
});

test('os feitos ganham marcos da história, nomeados e em ordem de capítulo', () => {
  const narrativos = feitos(montarCodice(registros)).filter(f => f.grupo === 'narrativo').map(f => f.titulo);
  assert.deepEqual(narrativos, ['Leu: Carta Selada', 'Cumpriu: Vender pão', 'Sobreviveu: Briga na Feira', 'Descobriu: Velha Vendedora']);
});

test('avisos que chegam juntos viram um selo só; o fim de capítulo segue à parte', () => {
  const lugar = {tipo:'lugar', texto:'Feira'}, queda = {tipo:'queda', texto:'Ana'}, fim = {tipo:'capitulo', capitulo:1};
  assert.deepEqual(agruparAvisos([lugar]), {capitulos:[], grupo:[], sozinho:lugar});
  assert.deepEqual(agruparAvisos([lugar, queda, fim]), {capitulos:[fim], grupo:[lugar, queda], sozinho:null});
});

test('os pinos de lugar aparecem na primeira cena e esmaecem quando ficam para trás', () => {
  const mapa = {pontos:[{id:'p1'}, {id:'p2'}, {id:'p3'}], eventos:[{ponto:'p1', minuto:10, capitulo:1}, {ponto:'p2', minuto:50, capitulo:2}]};
  const antes = lugaresNoTempo(mapa, 20, {capitulo:1});
  assert.deepEqual([...antes].map(([id, e]) => [id, e.visto, e.esmaecido]), [['p1', true, false], ['p2', false, false], ['p3', true, false]]);
  assert.equal(antes.get('p3').ouvido, true, 'pino sem cena é lugar de que se ouviu falar');
  const depois = lugaresNoTempo(mapa, 60, {capitulo:2});
  assert.deepEqual([depois.get('p1').esmaecido, depois.get('p2').visto], [true, true]);
  assert.equal(lugaresNoTempo(mapa, 0, {semNevoa:true}).get('p2').visto, true, 'sem névoa o mestre vê todos');
});

test('um lugar de vários capítulos vira um pino só, e ponto de passagem não vira pino', () => {
  const pontos = [{id:'1:feira', registro_id:'loc_feira', nome:'Praça', ponto:[10, 20], capitulo:1},
    {id:'2:feira', registro_id:'loc_feira', nome:'Feira da Vila', ponto:[10.0001, 20], capitulo:2},
    {id:'2:ponte', registro_id:'loc_vila', nome:'Vila', ponto:[11, 20], capitulo:2},
    {id:'3:ponte', registro_id:'loc_vila', nome:'Vila', ponto:[12, 20], capitulo:3},
    {id:'2:estrada', registro_id:'loc_estrada', nome:'Estrada Velha', ponto:[13, 20], capitulo:2, passagem:true}];
  const estado = new Map([['1:feira', {visto:true, esmaecido:true}], ['2:feira', {visto:true, esmaecido:false}],
    ['2:ponte', {visto:false, esmaecido:false}], ['3:ponte', {visto:true, esmaecido:true}]]);
  const pinos = pinosDosLugares(pontos, estado);
  assert.deepEqual(pinos.map(p => [p.id, p.nome, p.ids.length, p.escondido, p.esmaecido]),
    [['1:feira', 'Feira da Vila', 2, false, false], ['2:ponte', 'Vila', 1, true, false], ['3:ponte', 'Vila', 1, false, true]]);
  assert.deepEqual(pinos[0].ponto, [10, 20], 'o pino fica onde o lugar apareceu primeiro');
});
