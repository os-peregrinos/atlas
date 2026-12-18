import test from 'node:test';
import assert from 'node:assert/strict';
import { simbolosPresentes, desenhoDoSimbolo, coresDoEstilo, simbolos } from '../atlas/legenda.js';

test('a legenda só mostra o que existe no mapa desta visão', () => {
  const mapa = {areas:[{tipo:'pasto'}, {tipo:'edificacao'}], linhas:[{tipo:'estrada'}, {tipo:'cerca'}], arvores:[{ponto:[0, 0]}], pontos:[{}], trechos:[{}]};
  assert.deepEqual(simbolosPresentes(mapa).map(([c]) => c), ['estrada', 'edificacao', 'cerca', 'pasto', 'arvore', 'lugar', 'rastro']);
  assert.deepEqual(simbolosPresentes(null), []);
  assert.ok(simbolosPresentes({arvores:Array(25).fill({})}).some(([c]) => c === 'bosque'));
});

test('cada símbolo tem arte própria e as cores vêm do estilo', () => {
  for (const [chave] of simbolos) assert.match(desenhoDoSimbolo(chave), /<path|<circle|<ellipse|<rect x/, chave);
  const cores = coresDoEstilo([{id:'copas-vila', paint:{'fill-color':'#123456'}}, {id:'silhuetas-vila', paint:{'fill-color':['match', ['get', 'c'], 'a', '#111111', '#abcdef']}}]);
  assert.equal(cores.copa, '#123456');
  assert.equal(cores.telhado, '#abcdef');
  assert.ok(desenhoDoSimbolo('arvore', cores).includes('#123456'));
});
