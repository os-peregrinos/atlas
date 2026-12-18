import test from 'node:test';
import assert from 'node:assert/strict';
import { fichaViva, fracao, novidades, marcarVistas, feitos, cartaoDoChat, tempoDeViagem, duracao } from '../atlas/jogo.js';
import { montarCodice } from '../atlas/codice.js';
import { PES, PES_POR_MILHA } from '../atlas/nucleo.js';

test('ficha viva lê PV, nível, experiência e condições do ator', () => {
  const ator = {name:'Aria', statuses:new Set(['envenenado']),
    system:{attributes:{hp:{value:7, max:20, temp:3}}, details:{level:3, xp:{value:1200, min:900, max:2700}}}};
  const f = fichaViva(ator, [{id:'envenenado', name:'Envenenado', img:'v.svg'}]);
  assert.deepEqual([f.pv, f.pvMax, f.pvTemp, f.nivel, f.xp, f.xpMax], [7, 20, 3, 3, 1200, 2700]);
  assert.deepEqual(f.condicoes, [{id:'envenenado', nome:'Envenenado', img:'v.svg'}]);
  assert.equal(fracao(1200, 2700, 900), 1/6);
  assert.equal(fracao(5, 0), 0);
  assert.equal(fichaViva(null), null);
});

test('novidades comparam a assinatura de cada ficha', () => {
  const antes = [{id:'a', historico:[1], rumores:[]}, {id:'b', historico:[], rumores:[]}];
  const vistos = marcarVistas(antes);
  const depois = [{id:'a', historico:[1, 2], rumores:[]}, {id:'b', historico:[], rumores:[]}, {id:'c', historico:[1]}];
  assert.deepEqual([...novidades(depois, vistos)].sort(), ['a', 'c']);
});

test('feitos só listam marcos alcançados, com a data de quando foram', () => {
  const h = (horario, lugar) => ({episodio:1, data:'1 de Tarsakh de 1489 CV', horario, local:lugar, descricao:'Algo.'});
  const registros = [
    {id:'l1', categoria:'local', nome:'Vila Fictícia', historico:[h('08h00')]},
    {id:'n1', categoria:'npc', nome:'Fulano', historico:[h('09h00','Vila Fictícia')], rumores:[{tipo:'Rumor', texto:'Dizem que sim.'}]},
    {id:'m1', categoria:'missao', nome:'Achar o poço', situacao:'Cumprida.', historico:[h('10h00')]}
  ];
  const codice = montarCodice(registros);
  const mapa = {dia:{dia:1, mes:'Tarsakh', ano:1489}, trechos:[{fim:600, distancia:{valor:2, unidade:'milhas'}}]};
  const lista = feitos(codice, mapa);
  const ids = lista.map(f => f.id);
  assert.ok(ids.includes('milhas-1') && ids.includes('lugares-1') && ids.includes('rostos-1') && ids.includes('pistas-1') && ids.includes('cumpridas-1'));
  assert.ok(!ids.includes('milhas-10') && !ids.includes('rostos-10'));
  assert.match(lista.find(f => f.id === 'milhas-1').quando, /1 de Tarsakh de 1489 CV, 10h00/);
  assert.ok(lista.every(f => !/falta/i.test(f.texto)));
});

test('cartão do chat escapa o texto', () => {
  const html = cartaoDoChat({icone:'fa-ear-listen', rotulo:'Rumor', titulo:'<b>x</b>', linhas:['a & b', ''], rodape:'Do diário'});
  assert.ok(html.includes('&lt;b&gt;x&lt;/b&gt;') && html.includes('a &amp; b') && !html.includes('<b>x'));
  assert.equal((html.match(/<p[ >]/g) ?? []).length, 1);
  assert.ok(html.includes('<p style="color:#2b2117">'), 'o texto leva tinta escura própria');
});

test('tempo de viagem segue os ritmos de marcha', () => {
  const milha = PES * PES_POR_MILHA;
  assert.equal(tempoDeViagem(3 * milha, 'normal').minutos, 60);
  assert.equal(tempoDeViagem(3 * milha, 'lento').minutos, 90);
  const longa = tempoDeViagem(30 * milha, 'normal');
  assert.deepEqual([longa.minutos, longa.dias, longa.resto, longa.noMundo], [600, 1, 120, 1560]);
  assert.equal(duracao(600), '1 dia de marcha e 2 h');
  assert.equal(duracao(45), '45 min');
});
