import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as esperar} from 'node:timers/promises';
import {acompanhar} from '../acompanhar.mjs';

test('novos locais e informações chegam sem reiniciar e uma gravação incompleta não apaga dados',async t=>{
  const raiz = await mkdtemp(join(tmpdir(),'teste-atlas-'));
  const gravar = (nome, dados) => writeFile(join(raiz,nome),typeof dados==='string'?dados:JSON.stringify(dados));
  const pasta = 'campanha/cronologia/arquivos-json/Locais';
  const arquivo = 'campanha/cartografia/atlas.json';
  await mkdir(join(raiz,pasta),{recursive:true});
  await mkdir(join(raiz,'campanha/cartografia'));
  await gravar('campaign.json',{campaign_id:'teste'});
  const data = '1 de Tarsakh de 1489 CV';
  await gravar('campanha/cronologia/LinhaDoTempo.md','**'+data+' —** Texto (EP1-3.)');
  const dossie = (id,titulo) => gravar(pasta+'/'+id+'.json',{id,titulo,historico:[
    {revelacao:{episodio:1,data:{texto:data},horario:{texto:'10h'}}}
  ]});
  const local = id => ({id,episodio:1,gravacao:'12:50',precisao:'indeterminada',situacao:'visita',geometria:null});
  const atlas = {versao:1,mundo:'teste',destino:'mesa',locais:[local('a')]};
  await dossie('a','Praça');
  await gravar(arquivo,atlas);
  const recebidos = [];
  let sinal = Promise.withResolvers();
  const parar = acompanhar(raiz, dados=>{recebidos.push(dados); sinal.resolve('ok');},()=>sinal.resolve('erro'));
  t.after(async()=>{parar(); await rm(raiz,{recursive:true,force:true});});
  async function conferir(esperado) {
    assert.equal(await Promise.race([sinal.promise,esperar(4000,'tempo',{ref:false})]),esperado);
    sinal = Promise.withResolvers();
  }
  await conferir('ok');
  await gravar(arquivo,'{');
  await conferir('erro');
  assert.equal(recebidos.length,1);
  await dossie('b','Moinho');
  atlas.locais.push(local('b'));
  await gravar(arquivo,atlas);
  await conferir('ok');
  assert.equal(recebidos.at(-1).locais.length,2);
  await dossie('b','Moinho do Vale');
  await conferir('ok');
  assert.equal(recebidos.at(-1).locais[1].nome,'Moinho do Vale');
  parar();
  await dossie('a','Praça Central');
  await esperar(500);
  assert.equal(recebidos.length,3);
});
