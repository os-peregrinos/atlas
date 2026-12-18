import test from 'node:test';
import assert from 'node:assert/strict';
import { montarCodice } from '../atlas/codice.js';
import { montarHeroi, montarSessao } from '../atlas/heroi.js';
import { feitos } from '../atlas/jogo.js';

const h = (descricao, episodio = 1, local = 'Feira, Cidade') => ({episodio, data:'1 de Mês de 1 CV', horario:'08h00m', local, tipo:'Aparição', certeza:'Confirmado', descricao});
const registros = [
  {id:'n1', categoria:'npc', nome:'Velha Vendedora', revelado:{capitulo:2, antes:'Mulher do Mercado'}, historico:[h('Ana compra pão'), h('Ana volta à feira', 2)]},
  {id:'n2', categoria:'npc', nome:'Guarda', historico:[h('Beto passa')]},
  {id:'i1', categoria:'item', nome:'Espada Curta', historico:[h('Ana recebe a espada')]},
  {id:'i2', categoria:'item', nome:'Anel Perdido', historico:[h('Ana entrega o anel')]},
  {id:'c1', categoria:'criatura', nome:'Lobo Cinzento', perfil:{especie:'Lobo'}, historico:[h('O lobo ataca')]},
  {id:'b1', categoria:'combate', nome:'Briga', combate:[{capitulo:1, titulo:'Briga', quando:'1 de Mês de 1, 08h00m', local:'Feira',
    envolvidos:['Ana Alfa', 'Lobo Cinzento'], desfecho:'Termina.'}], historico:[h('A briga')]},
  {id:'m1', categoria:'missao', nome:'Achar o anel', situacao:'Aberta', rumores:[{tipo:'Rumor', capitulo:2, texto:'O anel brilha'}], historico:[h('Pedem o anel', 2)]},
  {id:'m2', categoria:'missao', nome:'Vender pão', situacao:'Cumprida', historico:[h('Pão vendido')]}
];
const heroi = {id:'pj_a', nome:'Ana Alfa', retrato:'Ana segue firme.', capitulos:[1, 2], acontecimentos:3,
  caminho:{pes:10560, dias:1, lugares:2}, combates:[{registro_id:'b1', capitulo:1, titulo:'Briga', quando:'x', local:'Feira'}]};

test('o herói junta caminho, batalhas, laços, mochila com história e lembranças', () => {
  const codice = montarCodice(registros, {ateEpisodio:2});
  const ator = {nome:'Ana Alfa', img:null, viva:null, itens:[{nome:'Espada Curta', quantidade:1}, {nome:'Corda', quantidade:2}]};
  const dados = montarHeroi(heroi, codice, {ator});
  assert.equal(dados.caminho.milhas, 2);
  assert.equal(dados.combates[0].ficha, 'b1');
  assert.deepEqual(dados.lacos.map(l => l.nome), ['Velha Vendedora'], 'laços só com quem cruzou o caminho dela');
  assert.deepEqual(dados.mochila.map(i => [i.nome, Boolean(i.ficha)]), [['Espada Curta', true], ['Corda', false]]);
  assert.deepEqual(dados.lembrancas.map(l => l.nome), ['Anel Perdido'], 'o que não está mais na mochila vira lembrança');
});

test('sem ficha de ator visível o herói não tem mochila nem vida', () => {
  const dados = montarHeroi(heroi, montarCodice(registros), {ator:null});
  assert.deepEqual(dados.mochila, []);
  assert.equal(dados.viva, null);
});

test('a sessão do mestre mostra missões abertas, pistas do capítulo e quem estava na estrada', () => {
  const codice = montarCodice(registros, {ateEpisodio:2});
  const s = montarSessao(codice, {ate_episodio:2, herois:[heroi, {...heroi, id:'pj_b', nome:'Beto', capitulos:[1]}], jornada:{gancho:'Seguem para o norte.'}});
  assert.deepEqual(s.missoes.map(m => m.nome), ['Achar o anel']);
  assert.deepEqual(s.pistas.map(p => p.texto), ['O anel brilha']);
  assert.deepEqual(s.herois, ['Ana Alfa']);
  assert.equal(s.gancho, 'Seguem para o norte.');
});

test('o bestiário liga a criatura às batalhas e os feitos contam caçadas e nomes revelados', () => {
  const codice = montarCodice(registros, {ateEpisodio:2});
  assert.deepEqual(codice.ficha('c1').batalhas.map(b => b.ficha), ['b1']);
  const ids = feitos(codice).map(f => f.id);
  assert.ok(ids.includes('cacadas-1'));
  assert.ok(ids.includes('nomes-1'));
});
