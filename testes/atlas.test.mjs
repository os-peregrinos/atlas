import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validarAtlas, pontos, deslocamento, distancia} from '../atlas/nucleo.js';
import {consultar, sincronizar} from '../atlas/persistencia.js';

const local = {id:'a',nome:'Porto',episodio:1,data:'Dia 1',horario:'09h00m',gravacao:'02:15',
  precisao:'regional',situacao:'menção',fonte:'Mapa',geometria:{type:'Point',coordinates:[1,2]}};
const dados = {campanha:'teste',versao:1,mundo:'toril',destino:'mesa',locais:[local]};

test('um ponto incerto nunca aparece como origem do mapa',()=>{
  const semPonto = {...local,id:'b',geometria:null,precisao:'indeterminada'};
  assert.equal(pontos(validarAtlas({...dados,locais:[local,semPonto]})).features.length,1);
  assert.throws(()=>validarAtlas({...dados,locais:[local,local]}),/duplicado/);
  assert.throws(()=>validarAtlas({...dados,locais:[{...local,geometria:{type:'Point',coordinates:[0,91]}}]}),/inválida/);
});

test('distância e deslocamento respeitam o raio do mundo',()=>{
  for (const raio of [3200000,6400000]) assert.ok(Math.abs(distancia([0,0],deslocamento([0,0],100,0,raio),raio)-100)<0.001);
});

test('a cópia do mundo é privada, idempotente e protegida por revisão',async()=>{
  const diarios = [];
  globalThis.game = {world:{id:'mesa'},user:{isGM:true},journal:{contents:diarios}};
  globalThis.foundry = {documents:{JournalEntry:{create:async ({ownership,flags})=>{
    assert.equal(ownership.default,0);
    diarios.push({getFlag:()=>flags.atlas.cartografia,testUserPermission:()=>true,
      canUserModify:user=>user.isGM,setFlag:async (_,chave,valor)=>{flags.atlas[chave]=valor;}});
  }}}};
  const atlas = process.env.ATLAS_TESTE ? JSON.parse((await import('node:fs')).readFileSync(process.env.ATLAS_TESTE,'utf8')) : dados;
  game.world.id=atlas.destino;
  assert.equal(consultar().revisao,0);
  await assert.rejects(sincronizar({...atlas,destino:'outro'},0),/incompatível/);
  assert.equal((await sincronizar(atlas,0)).revisao,1);
  assert.equal((await sincronizar(atlas,1)).revisao,1);
  assert.equal(diarios.length,1);
  await assert.rejects(sincronizar(atlas,0),/desatualizada/);
  await assert.rejects(sincronizar({...atlas,campanha:'outra'},1),/divergente/);
  game.user.isGM=false;
  await assert.rejects(sincronizar(atlas,1),/permissão/);
  game.user.isGM=true;
  const alterado=structuredClone(atlas);
  alterado.locais[0].nome='Nome revisto';
  assert.equal((await sincronizar(alterado,1)).revisao,2);
  assert.deepEqual(consultar().atlas,alterado);
  diarios[0].testUserPermission=()=>false;
  assert.throws(consultar,/Sem acesso/);
});
