import {test} from 'node:test';
import assert from 'node:assert/strict';
import {montarCodice, ondeAparece} from '../atlas/codice.js';
import {montarHeroi, ultimaSessao, capituloVivido, descobertasAte} from '../atlas/heroi.js';

const entrada = (episodio, descricao) => ({episodio, data:'1 de Mês de 1 CV', horario:'08h00m', descricao, local:'Ponte, Cidade', tipo:'Aparição', certeza:'Confirmado'});
const registros = [
  {id:'n1', categoria:'npc', nome:'Velha Vendedora', resumo:'Vende pães.', historico:[entrada(1, 'Vende pães na ponte'), entrada(2, 'Fala de um cogumelo de fogo')],
    rumores:[{tipo:'Rumor', capitulo:2, texto:'O cogumelo cresce no porão.'}]},
  {id:'l1', categoria:'local', nome:'Ponte', resumo:'Ponte de pedra.', historico:[entrada(2, 'A ponte velha')]}
];
const visao = {tipo:'personagem', nome:'Ana Alfa', ate_episodio:2, registros, herois:[{id:'pj', nome:'Ana Alfa', capitulos:[1, 2], combates:[],
  morte:{capitulo:2, quando:'1 de Mês de 1, 09h00m', local:'Ponte', evento:'Ana Cai da Ponte', palavras:'Segurem a corda.'}}],
  mapa:{eventos:[{ordem:2, capitulo:2, titulo:'Ana Cai da Ponte', minuto:540, resumo:'A corda arrebenta.'}, {ordem:1, capitulo:1, titulo:'Feira', minuto:480}]}};

test('a busca mostra onde o termo aparece, por capítulo, só dentro do diário', () => {
  const codice = montarCodice(registros, {ateEpisodio:2});
  const onde = ondeAparece(codice, 'cogumelo');
  assert.deepEqual(onde.map(c => c.capitulo), [2]);
  assert.deepEqual(onde[0].achados.map(a => a.onde).sort(), ['Pista', 'Visto']);
  assert.deepEqual(ondeAparece(codice, 'co'), [], 'termos curtos demais não procuram');
  assert.deepEqual(ondeAparece(codice, 'dragão'), []);
});

test('"Na última sessão…" traz o que a visão viveu e descobriu no último capítulo, sem resumir nada no lugar', () => {
  const u = ultimaSessao(montarCodice(registros, {ateEpisodio:2}), visao);
  assert.equal(u.capitulo, 2);
  assert.deepEqual(u.vividos, [{titulo:'Ana Cai da Ponte', hora:'09:00', minuto:540, resumo:'A corda arrebenta.'}]);
  assert.deepEqual(u.descobertas.map(d => d.texto), ['O cogumelo cresce no porão.']);
  assert.deepEqual(u.conhecidos.map(c => c.nome), ['Ponte']);
});

test('o herói que caiu tem o diário encerrado com o lugar, a hora e as palavras que ficaram', () => {
  const h = montarHeroi(visao.herois[0], montarCodice(registros, {ateEpisodio:2}), {proprio:true});
  assert.equal(h.morte.local, 'Ponte');
  assert.equal(h.morte.palavras, 'Segurem a corda.');
  assert.equal(h.morte.ficha, 'l1');
});

test('a crônica de um capítulo conta o que foi conhecido nele e as descobertas somam até o capítulo', () => {
  const codice = montarCodice(registros, {ateEpisodio:2});
  const um = capituloVivido(codice, visao, 1), dois = capituloVivido(codice, visao, 2);
  assert.deepEqual(um.vividos.map(v => v.titulo), ['Feira']);
  assert.deepEqual(um.contagem, {lugares:0, rostos:1, pistas:0, escritos:0});
  assert.deepEqual(dois.contagem, {lugares:1, rostos:0, pistas:1, escritos:0});
  assert.equal(capituloVivido(codice, visao, null), null);
  assert.deepEqual(descobertasAte(codice, 1), {lugares:0, rostos:1, escritos:0, pistas:0});
  assert.deepEqual(descobertasAte(codice, 2), {lugares:1, rostos:1, escritos:0, pistas:1});
});
