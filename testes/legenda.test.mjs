import test from 'node:test';
import assert from 'node:assert/strict';
import { simbolos, desenhoDoSimbolo, avaliar } from '../atlas/legenda.js';
import { AREAS, LINHAS, PAREDES, COBERTURAS } from '../atlas/arte.js';
import { estiloDeToril } from '../atlas/estilo.js';

const camadas = estiloDeToril('').layers;
const chaves = simbolos.flatMap(g => g.itens.map(([chave]) => chave));

test('a legenda conta todas as opções que o mapa sabe desenhar', () => {
  assert.equal(new Set(chaves).size, chaves.length);
  for (const tipo of [...AREAS.filter(t => t !== 'edificacao'), ...LINHAS, 'arvore']) assert.ok(chaves.includes(tipo), tipo);
  for (const p of PAREDES) assert.ok(chaves.includes('parede-' + p), p);
  for (const c of COBERTURAS) assert.ok(chaves.includes('telhado-' + c), c);
});

test('cada quadro tem arte própria, feita das mesmas camadas do mapa', () => {
  const desenhos = new Map(chaves.map(c => [c, desenhoDoSimbolo(c, camadas)]));
  for (const [chave, svg] of desenhos) {
    assert.match(svg, /<path|<circle/, chave);
    assert.doesNotMatch(svg, /NaN|undefined|null/, chave);
  }
  const pares = [['pasto-baixo', 'pasto-alto'], ['rio', 'lago'], ['lago', 'mar'], ['brejo', 'pantano'], ['estrada', 'caminho'], ['floresta', 'bosque'], ['cerca', 'muro'], ['patio', 'chao-batido'], ['lavoura', 'lavoura-vazia']];
  for (const [a, b] of pares) assert.notEqual(desenhos.get(a), desenhos.get(b), a + ' x ' + b);
  const outra = camadas.map(c => c.id === 'copas-vila' ? {...c, paint: {...c.paint, 'fill-color': '#123456'}} : c);
  assert.ok(desenhoDoSimbolo('arvore', outra).includes('#123456'));
});

test('as expressões do estilo são lidas como o mapa as lê', () => {
  assert.equal(avaliar(['interpolate', ['linear'], ['zoom'], 10, 0, 20, 10], {}, 15), 5);
  assert.equal(avaliar(['match', ['get', 't'], ['a', 'b'], 1, 2], {t: 'b'}, 1), 1);
  assert.equal(avaliar(['case', ['has', 'x'], 'sim', 'não'], {}, 1), 'não');
});
