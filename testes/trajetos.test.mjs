import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ate, posicoesEm, comprimento, distanciaTexto, horaTexto} from '../atlas/trajetos.js';

const raio = 6371000;
const reta = [[0,0],[0.001,0],[0.002,0]];

test('a fração percorrida devolve o ponto e as duas partes do caminho',()=>{
  const meio = ate(reta, 0.5, raio);
  assert.ok(Math.abs(meio.ponto[0]-0.001)<1e-9);
  assert.equal(meio.andado.at(-1)[0], meio.ponto[0]);
  assert.equal(meio.restante[0][0], meio.ponto[0]);
  assert.ok(Math.abs(comprimento(meio.andado,raio)-comprimento(reta,raio)/2)<1);
  assert.deepEqual(ate(reta, 2, raio).ponto, reta.at(-1));
});

test('entre trechos o personagem fica onde parou e nunca desaparece',()=>{
  const trechos = [
    {personagens:['a'], inicio:60, fim:120, caminho:reta},
    {personagens:['a','b'], inicio:240, fim:300, caminho:[[0.002,0],[0.003,0]]}
  ];
  const em = minuto => posicoesEm(trechos, minuto, raio);
  assert.deepEqual(em(0).get('a').ponto, [0,0]);
  assert.equal(em(90).get('a').andando, true);
  assert.deepEqual(em(180).get('a').ponto, [0.002,0]);
  assert.equal(em(180).get('a').andando, false);
  assert.deepEqual(em(180).get('b').ponto, [0.002,0]);
  assert.deepEqual(em(500).get('b').ponto, [0.003,0]);
});

test('distâncias aparecem em pés ou milhas, nunca em metros',()=>{
  assert.equal(distanciaTexto(800), '800 pés');
  assert.equal(distanciaTexto(5280), '1 milha');
  assert.match(distanciaTexto(19498), /^3,69 milhas$/);
  assert.doesNotMatch(distanciaTexto(100000), /\bkm\b|\bm\b/);
  assert.equal(horaTexto(5*60+5), '05:05');
});
