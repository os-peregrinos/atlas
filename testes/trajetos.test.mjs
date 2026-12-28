import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ate, caminhoEntre, posicoesEm, comprimento, distanciaTexto, horaTexto} from '../atlas/trajetos.js';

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

test('o rastro entre dois minutos dobra as esquinas do percurso, sem cortar caminho em reta',()=>{
  const esquina = [[0,0],[0.002,0],[0.002,0.002]];
  const trechos = [{personagens:['a'], inicio:0, fim:40, caminho:esquina}, {personagens:['a'], inicio:60, fim:80, caminho:[[0.002,0.002],[0.003,0.002]]}];
  const feito = caminhoEntre(trechos, 10, 30, raio);
  assert.ok(feito.some(p => p[0] === 0.002 && p[1] === 0), 'passa pela esquina');
  assert.ok(Math.abs(comprimento(feito, raio) - comprimento(esquina, raio) / 2) < 1);
  assert.deepEqual(caminhoEntre(trechos, 45, 55, raio), [], 'parado entre trechos, nada a desenhar');
  const atravessa = caminhoEntre(trechos, 35, 70, raio);
  assert.deepEqual(atravessa.at(-1).map(v => +v.toFixed(6)), [0.0025, 0.002]);
});

test('distâncias aparecem em pés ou milhas, nunca em metros',()=>{
  assert.equal(distanciaTexto(800), '800 pés');
  assert.equal(distanciaTexto(5280), '1 milha');
  assert.match(distanciaTexto(19498), /^3,69 milhas$/);
  assert.doesNotMatch(distanciaTexto(100000), /\bkm\b|\bm\b/);
  assert.equal(horaTexto(5*60+5), '05:05');
});

import {revelacoes} from '../atlas/trajetos.js';
test('o cenário só aparece depois que o personagem passa a vista dele',()=>{
  const trecho = {personagens:['a'], inicio:60, fim:120, caminho:[[0,0],[0.01,0]]};
  const pe = 0.3048, graus = 1 / (raio * Math.PI / 180) * pe; // 1 pé em graus
  const perto = {pontos:[[0.005, 300 * graus]]}, longe = {pontos:[[0.005, 5000 * graus]]}, fim = {pontos:[[0.01, 0]]};
  const [a, b, c] = revelacoes([perto, longe, fim], [trecho], 700, raio);
  assert.ok(a > 60 && a < 120, 'visto no meio do trecho');
  assert.equal(b, Infinity);
  assert.ok(c > a && c <= 120);
  assert.equal(revelacoes([{pontos:[[0.005, 5000 * graus]], visao:6000}], [trecho], 700, raio)[0] < Infinity, true);
});
