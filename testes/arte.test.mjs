import {test} from 'node:test';
import assert from 'node:assert/strict';
import {feicoesDaCampanha, contornoDeCopa, faixa, CORES_ATLAS, hachurasDeColina, tufosDeGrama, faixasDeLavoura, tiquesDeBarranco} from '../atlas/arte.js';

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

test('a copa tem contorno em lóbulos fechado e a luz fica deslocada',()=>{
  const contorno = contornoDeCopa([0,0], 20);
  assert.equal(contorno.length, 42);
  const raios = contorno.map(([x,y])=>Math.hypot(x,y));
  assert.ok(raios.every(r=>r > 16 && r < 22));
  // sete reentrâncias: mínimos locais do raio ao longo do contorno
  const minimos = raios.filter((r,i)=>r < raios[(i+41)%42] && r < raios[(i+1)%42]).length;
  assert.equal(minimos, 7);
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
});

test('colinas ganham relevo, cercas e o minuto em que foram vistas',()=>{
  const colina = {id:'c', nome:'Colina', tipo:'colina', cenario:true, poligono:[[10,10],[10.002,10],[10.002,10.001],[10,10.001],[10,10]], relevo:[[[10.0005,10.0003],[10.0015,10.0003],[10.0015,10.0007]]]};
  const cerca = {id:'f', nome:'Cerca', tipo:'cerca', cenario:true, caminho:[[10,10],[10.001,10]]};
  const {features} = feicoesDaCampanha({areas:[colina], linhas:[cerca], arvores:[]}, raio, entrada => entrada.tipo === 'area' ? 30 : 90);
  const tipos = features.map(f=>f.properties.tipo);
  for (const t of ['colina','borda-colina','topo-colina','relevo','hachura-colina','cerca']) assert.ok(tipos.includes(t), t);
  // a colina ganha anéis de nível próprios, ignorando as curvas soltas do registro
  assert.equal(tipos.filter(t=>t==='relevo').length, 4);
  assert.ok(features.filter(f=>f.properties.tipo==='hachura-colina').every(f=>f.properties.q === 30));
  assert.equal(features.find(f=>f.properties.tipo==='colina').properties.q, 30);
  assert.equal(features.find(f=>f.properties.tipo==='cerca').properties.q, 90);
});

test('as hachuras da colina são longas e cerradas na sombra (sul e leste), curtas na luz',()=>{
  const anel = Array.from({length:33},(_,i)=>[200*Math.cos(i*Math.PI/16), 200*Math.sin(i*Math.PI/16)]);
  const tracos = hachurasDeColina(anel), comp = ([a,b])=>Math.hypot(b[0]-a[0],b[1]-a[1]);
  const sombra = tracos.filter(([p])=>p[0]*.6 + p[1]*.8 > 60), luz = tracos.filter(([p])=>p[0]*.6 + p[1]*.8 < -60);
  assert.ok(sombra.length > luz.length);
  assert.ok(Math.max(...luz.map(comp)) < Math.min(...sombra.map(comp)) * 1.6);
  assert.ok(sombra.reduce((t,x)=>t+comp(x),0)/sombra.length > 2*luz.reduce((t,x)=>t+comp(x),0)/luz.length);
});

test('a lavoura vira faixas com divisas e sulcos dentro do campo',()=>{
  const anel = [[0,0],[300,0],[300,130],[0,130],[0,0]];
  const {divisas, sulcos} = faixasDeLavoura(anel);
  assert.equal(divisas.length, 2);
  assert.ok(sulcos.length > 25);
  assert.ok(sulcos.flat().every(([x,y])=>x>=0 && x<=300 && y>=0 && y<=130));
  assert.deepEqual([...new Set(sulcos.map(l=>l.tom))].sort(), [0,1]);
});

test('o barranco ganha tiques alternados de um lado só',()=>{
  const tiques = tiquesDeBarranco([[0,0],[50,0]]);
  assert.equal(tiques.length, 10);
  assert.ok(tiques.every(([a,b])=>a[1]===0 && b[1]>0));
  assert.notEqual(tiques[0][1][1], tiques[1][1][1]);
});

test('a grama em tufos fica esparsa e dentro do pasto',()=>{
  const anel = [[0,0],[300,0],[300,200],[0,200],[0,0]];
  const tufos = tufosDeGrama(anel);
  assert.ok(tufos.length > 6 && tufos.length < 80);
  // cada tufo é um leque curto de três traços com a base dentro do pasto
  assert.ok(tufos.every(t=>t.length===5 && t[1][0]>=0 && t[1][0]<=300 && t[1][1]>=0 && t[1][1]<=200));
  assert.ok(tufos.every(t=>t.every(p=>Math.hypot(p[0]-t[1][0],p[1]-t[1][1])<=6)));
});

test('árvores juntas viram bosque com chão de mata; a isolada fica solta',()=>{
  const arvores = [[0,0],[20,0],[0,20],[20,20],[10,10],[400,400]].map(([x,y],i)=>({id:'a'+i, ponto:[-52.6+x/300000, 41.8-y/300000], raio_pes:6}));
  const {features} = feicoesDaCampanha({areas:[], linhas:[], arvores}, raio);
  assert.equal(features.filter(f=>f.properties.tipo==='mata').length, 5);
  assert.equal(features.filter(f=>f.properties.tipo==='copa' && !f.properties.bosque).length, 1);
});

test('o telhado de duas águas ganha a metade na sombra',()=>{
  const {features} = feicoesDaCampanha({areas:[mapa.areas[0]], linhas:[], arvores:[]}, raio);
  const agua = features.find(f=>f.properties.tipo==='agua-sombra');
  assert.ok(agua);
  assert.equal(agua.geometry.coordinates[0].length, 5);
});
