import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pinosDosPersonagens, metrosPorPixel, centroDoGrupo, ZOOM_DO_LEQUE, morreuAte} from '../atlas/pinos.js';

const raio = 6371000;
const personagens = {a:{nome:'Ana Alfa', cor:'#111111'}, b:{nome:'Beto Beta', cor:'#222222', morte:{minuto:100, local:'Ponte', quando:'1 de Mês, 01h40m'}},
  c:{nome:'Caio Gama', cor:'#333333'}};
const posicoes = new Map([['a', {ponto:[10, 40], estado:'Parado'}], ['b', {ponto:[10, 40], estado:'Caiu'}], ['c', {ponto:[11, 40], estado:'Em marcha'}]]);

test('quem está no mesmo lugar vira um pino só do grupo, longe do mapa', () => {
  const pinos = pinosDosPersonagens(posicoes, personagens, {minuto:50, zoom:12, raio});
  assert.equal(pinos.length, 2);
  const grupo = pinos.find(p => p.properties.grupo);
  assert.equal(grupo.properties.grupo, 2);
  assert.equal(grupo.properties.nome, 'Ana · Beto');
  assert.deepEqual(grupo.geometry.coordinates, [10, 40]);
});

test('o grupo abre em leque ao aproximar o mapa ou sob o mouse, sempre à mesma distância na tela', () => {
  for (const opcoes of [{zoom:ZOOM_DO_LEQUE}, {zoom:12, aberto:'10.00000,40.00000'}]) {
    const pinos = pinosDosPersonagens(posicoes, personagens, {minuto:50, raio, ...opcoes});
    assert.equal(pinos.length, 3);
    assert.ok(!pinos.some(p => p.properties.grupo));
    const [a, b] = ['a', 'b'].map(id => pinos.find(p => p.properties.id === id).geometry.coordinates);
    const metros = Math.hypot((a[0] - b[0]) * Math.PI / 180 * raio * Math.cos(40 * Math.PI / 180), (a[1] - b[1]) * Math.PI / 180 * raio);
    assert.ok(Math.abs(metros / metrosPorPixel(opcoes.zoom, 40, raio) - 44) < 1, 'dois pinos opostos ficam a dois raios de leque');
  }
});

test('depois da morte o personagem fica onde caiu, esmaecido e com a cruz no nome', () => {
  const antes = pinosDosPersonagens(posicoes, personagens, {minuto:99, zoom:17, raio}).find(p => p.properties.id === 'b');
  const depois = pinosDosPersonagens(posicoes, personagens, {minuto:100, zoom:17, raio}).find(p => p.properties.id === 'b');
  assert.equal(antes.properties.morto, false);
  assert.equal(depois.properties.morto, true);
  assert.equal(depois.properties.nome, '† Beto Beta');
  const grupo = pinosDosPersonagens(posicoes, personagens, {minuto:100, zoom:12, raio}).find(p => p.properties.grupo);
  assert.equal(grupo.properties.nome, 'Ana · † Beto');
});

test('a câmera centra no meio dos vivos à vista e, se todos caíram, no meio de quem resta', () => {
  const posicoes = new Map([['a', {ponto:[0, 0]}], ['b', {ponto:[2, 4]}], ['c', {ponto:[10, 10]}]]);
  const personagens = {a:{nome:'Ana'}, b:{nome:'Beto'}, c:{nome:'Caio', morte:{minuto:50}}};
  assert.deepEqual(centroDoGrupo(posicoes, personagens, 10), [4, 14 / 3], 'antes da morte, os três');
  assert.deepEqual(centroDoGrupo(posicoes, personagens, 60), [1, 2], 'quem caiu não puxa a câmera');
  assert.deepEqual(centroDoGrupo(new Map([['c', {ponto:[10, 10]}]]), personagens, 60), [10, 10]);
  assert.equal(centroDoGrupo(new Map(), personagens, 0), null);
});

test('morto só entre a queda e a volta', () => {
  const p = {nome:'Ana Alfa', morte:{minuto:100, volta:300}};
  assert.equal(morreuAte(p, 50), false);
  assert.equal(morreuAte(p, 150), true);
  assert.equal(morreuAte(p, 300), false);
  assert.equal(morreuAte({nome:'Beto', morte:{minuto:100}}, 900), true);
});
