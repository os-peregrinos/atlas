import {test} from 'node:test';
import assert from 'node:assert/strict';
import {marcosDaJornada, cruzados, capituloEm} from '../atlas/descobertas.js';
import {posicaoNoMostrador} from '../atlas/tempo.js';

const mapa = {
  pontos:[{id:'1:ponte', nome:'Ponte'}, {id:'2:ponte', nome:'Ponte'}, {id:'2:torre', nome:'Torre'}],
  personagens:{a:{nome:'Ana Alfa'}, b:{nome:'Beto Beta', morte:{minuto:700, local:'Torre', quando:'meio-dia'}}},
  eventos:[
    {capitulo:1, ordem:1, minuto:480, titulo:'Feira', ponto:'1:ponte'},
    {capitulo:1, ordem:2, minuto:500, titulo:'Volta à ponte', ponto:'1:ponte'},
    {capitulo:2, ordem:1, minuto:650, titulo:'Outra vez a ponte', ponto:'2:ponte'},
    {capitulo:2, ordem:2, minuto:690, titulo:'A torre', ponto:'2:torre'},
    {capitulo:2, ordem:3, minuto:720, titulo:'Sem lugar', ponto:null}
  ]
};

test('os marcos da jornada são a primeira vez em cada lugar, as quedas e o fim de cada capítulo', () => {
  const marcos = marcosDaJornada(mapa);
  assert.deepEqual(marcos.map(m => [m.minuto, m.tipo, m.texto ?? m.capitulo]),
    [[480, 'lugar', 'Ponte'], [500, 'capitulo', 1], [690, 'lugar', 'Torre'], [700, 'queda', 'Beto Beta'], [720, 'capitulo', 2]]);
  assert.deepEqual(marcosDaJornada(null), []);
});

test('só andando para a frente o tempo cruza marcos, e o capítulo é o do último acontecimento', () => {
  const marcos = marcosDaJornada(mapa);
  assert.deepEqual(cruzados(marcos, 480, 695).map(m => m.tipo), ['capitulo', 'lugar']);
  assert.deepEqual(cruzados(marcos, 695, 480), []);
  assert.equal(capituloEm(mapa.eventos, 400), 1, 'antes do primeiro, o primeiro');
  assert.equal(capituloEm(mapa.eventos, 600), 1);
  assert.equal(capituloEm(mapa.eventos, 650), 2);
  assert.equal(capituloEm([], 0), null);
});

test('o astro do mostrador fica embaixo à meia-noite, à esquerda na alvorada e no alto ao meio-dia', () => {
  const perto = (p, x, y) => assert.ok(Math.abs(p.x - x) < 1e-9 && Math.abs(p.y - y) < 1e-9, JSON.stringify(p));
  perto(posicaoNoMostrador(0), 0, 1);
  perto(posicaoNoMostrador(360), -1, 0);
  perto(posicaoNoMostrador(720), 0, -1);
  perto(posicaoNoMostrador(1080), 1, 0);
  perto(posicaoNoMostrador(1440 + 360), -1, 0);
});
