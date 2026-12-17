import {test} from 'node:test';
import assert from 'node:assert/strict';
import {feicoesDaCampanha, contornoDeCopa, faixa, CORES_ATLAS, ORIGEM_WEB} from '../atlas/arte.js';

const raio = 6396666;
const retangulo = [[10,10],[10.001,10],[10.001,10.0004],[10,10.0004],[10,10]];
const mapa = {
  areas:[{id:'a', nome:'Casa', tipo:'edificacao', poligono:retangulo, qualidade:'estimativa_de_mesa'},
    {id:'b', nome:'Pasto', tipo:'pasto', poligono:retangulo, qualidade:'estimativa_de_mesa'}],
  linhas:[{id:'l', nome:'Estrada', tipo:'estrada', caminho:[[10,10],[10.001,10.0005],[10.002,10]]}],
  arvores:[{ponto:[10.0005,10.0002], raio_pes:20, tipo:'carvalho'}]
};

test('usa o vocabulário de feições da aventura solo',()=>{
  const tipos = feicoesDaCampanha(mapa, raio).features.map(f=>f.properties.tipo);
  for (const tipo of ['edificacao','cumeeira','clareira','estrada','faixa-estrada','copa','luz-copa']) assert.ok(tipos.includes(tipo), tipo);
});

test('a copa tem contorno orgânico fechado e a luz fica deslocada',()=>{
  const contorno = contornoDeCopa([0,0], 20);
  assert.equal(contorno.length, 24);
  assert.ok(contorno.every(([x,y])=>Math.hypot(x,y) > 16 && Math.hypot(x,y) < 24));
  const [copa, luz] = feicoesDaCampanha({arvores:mapa.arvores}, raio).features;
  assert.equal(copa.properties.tipo, 'copa'); assert.equal(luz.properties.tipo, 'luz-copa');
  assert.notDeepEqual(copa.geometry.coordinates[0][0], luz.geometry.coordinates[0][0]);
});

test('a faixa da estrada tem a largura pedida em pés',()=>{
  const eixo = [[10,10],[10.001,10]];
  const [a,b,c,d] = faixa(eixo, 6, raio);
  const pes = (p,q)=>Math.hypot((p[0]-q[0])*Math.cos(10*Math.PI/180), p[1]-q[1])*Math.PI/180*raio/0.3048;
  assert.ok(Math.abs(pes(a,d) - 12) < 0.2);
  assert.ok(Math.abs(pes(b,c) - 12) < 0.2);
});

test('a paleta e a origem batem com a aventura solo',()=>{
  assert.equal(CORES_ATLAS.length, 5);
  assert.match(ORIGEM_WEB.contornoDeCopa, /^[0-9a-f]{40}$/);
});

test('colinas ganham relevo, cercas e o minuto em que foram vistas',()=>{
  const colina = {id:'c', nome:'Colina', tipo:'colina', cenario:true, poligono:[[10,10],[10.002,10],[10.002,10.001],[10,10.001],[10,10]], relevo:[[[10.0005,10.0003],[10.0015,10.0003],[10.0015,10.0007]]]};
  const cerca = {id:'f', nome:'Cerca', tipo:'cerca', cenario:true, caminho:[[10,10],[10.001,10]]};
  const {features} = feicoesDaCampanha({areas:[colina], linhas:[cerca], arvores:[]}, raio, entrada => entrada.tipo === 'area' ? 30 : 90);
  const tipos = features.map(f=>f.properties.tipo);
  assert.deepEqual(tipos.sort(), ['colina','cerca','relevo'].sort());
  assert.equal(features.find(f=>f.properties.tipo==='colina').properties.q, 30);
  assert.equal(features.find(f=>f.properties.tipo==='cerca').properties.q, 90);
});

test('a floresta fechada é uma silhueta única de copa, sem copas individuais',()=>{
  const floresta = {id:'f', nome:'Floresta', tipo:'floresta', cenario:true, poligono:[[10,10],[10.004,10],[10.004,10.002],[10,10.002],[10,10]], luz:[[[10.001,10.0005],[10.002,10.0005],[10.002,10.001]]], borda:[[[10,10.002],[10.004,10.002]]]};
  const {features} = feicoesDaCampanha({areas:[floresta], linhas:[], arvores:[]}, raio, () => 12);
  assert.deepEqual(features.map(f=>f.properties.tipo), ['massa','luz-copa','borda-massa']);
  assert.ok(features.every(f=>f.properties.q === 12));
});
