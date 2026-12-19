import test from 'node:test';
import assert from 'node:assert/strict';
import { texturas, dentro, encolher, mouroes, barranco, recuar, distanciaDaLinha } from '../atlas/texturas.js';
import { feicoesDaCampanha, AREAS, LINHAS } from '../atlas/arte.js';
import { estiloDeToril } from '../atlas/estilo.js';
import { avaliar } from '../atlas/legenda.js';

const anel = [[0, 0], [220, 10], [240, 160], [100, 200], [-10, 150], [0, 0]];

test('toda textura é determinística e fica dentro do seu terreno', () => {
  for (const [nome, gerar] of Object.entries(texturas)) {
    const a = gerar(anel);
    assert.deepEqual(a, gerar(anel), nome);
    const pontos = Object.values(a.tracos ?? {}).flat(2), fora = pontos.filter(p => !dentro(p, anel) && distanciaDaLinha(p, anel) > 6);
    assert.ok(pontos.length > 20, nome);
    assert.equal(fora.length, 0, nome + ' vaza do terreno');
  }
});

test('a cerca tem um mourão em cada quina e quinas vivas', () => {
  const linha = [[0, 0], [50, 0], [50, 40]], postes = mouroes(linha);
  const centro = a => [0, 1].map(k => a.slice(0, 4).reduce((t, p) => t + p[k], 0) / 4);
  for (const [x, y] of linha) assert.ok(postes.some(a => Math.hypot(centro(a)[0] - x, centro(a)[1] - y) < .01), [x, y].join());
  const estilo = estiloDeToril('').layers;
  assert.equal(estilo.find(c => c.id === 'cercas-vila').layout['line-join'], 'miter');
});

test('o telhado encolhe por igual e a margem interna respeita a distância', () => {
  const interno = encolher([[0, 0], [40, 0], [40, 20], [0, 20], [0, 0]], 3);
  assert.deepEqual(interno[0].map(Math.round), [3, 3]);
  assert.ok(recuar(anel, 10).flat().every(p => distanciaDaLinha(p, anel) > 9));
});

test('o barranco afina nas pontas e desce para a direita de quem segue a linha', () => {
  const {alto, pe} = barranco([[0, 0], [60, 0], [120, 0]]);
  const largura = alto.map((p, i) => Math.hypot(pe[i][0] - p[0], pe[i][1] - p[1])), meio = Math.floor(largura.length / 2);
  assert.ok(largura[0] < largura[meio] / 3);
  assert.ok(pe[meio][1] > alto[meio][1]);
});

test('todo tipo do vocabulário sai desenhado e tem camada no estilo', () => {
  const g = ([x, y]) => [10 + x / 360000, 10 - y / 360000], camadas = estiloDeToril('').layers.filter(c => c.source === 'vila' && c.filter);
  const areas = AREAS.map((tipo, i) => ({id: 'a' + i, nome: tipo, tipo, poligono: anel.map(g), ...(tipo === 'edificacao' ? {parede: 'mista', cobertura: 'palha'} : {})}));
  const linhas = LINHAS.map((tipo, i) => ({id: 'l' + i, nome: tipo, tipo, caminho: [[0, 0], [80, 20], [160, 0]].map(g)}));
  for (const item of [...areas, ...linhas]) {
    const {features} = feicoesDaCampanha({areas: item.poligono ? [item] : [], linhas: item.caminho ? [item] : []}, 6396666);
    assert.ok(features.length, item.tipo);
    // O eixo da estrada fina só guarda o nome: quem a desenha é a faixa.
    for (const f of features.filter(f => f.properties.tipo !== 'caminho')) assert.ok(camadas.some(c => avaliar(c.filter, f.properties, 18)), item.tipo + ' sem camada: ' + f.properties.tipo);
  }
});
