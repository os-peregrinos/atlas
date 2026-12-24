import { desenharCroqui } from '../atlas/croqui.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { atualizarFeicoes, graduarDetalhes } from '../atlas/camadas.js';
import { validarCena } from '../atlas/contrato.js';
import { estiloDeToril } from '../atlas/estilo.js';
import { buscar,indexar } from '../atlas/nucleo.js';
import { configuracaoCamera } from '../atlas/camera.js';
import { consultarRegistros } from '../atlas/registros.js';

const ponto = (id,x=0)=>({type:'Feature',id,geometry:{type:'Point',coordinates:[x,2]},
  properties:{tipo:'porta',pavimento:-1,visibilidade:'publica',fonte:'Prancha fictícia',precisao:'autoral'}});
const cena = {versao:1,mundo:'toril',campanha:'teste',perspectiva:'ana',revisao:1,
  dados:{type:'FeatureCollection',features:[ponto('a'),ponto('b')]}};

test('uma única construção do mapa e um único catálogo de camadas',()=>{
  const fontes = readdirSync('atlas').filter(p=>p.endsWith('.js')).map(p=>readFileSync('atlas/'+p,'utf8')).join('\n');
  assert.equal(fontes.match(/new Mapa\(/g)?.length,1);
  const estilo = graduarDetalhes(estiloDeToril('https://exemplo.invalid/'));
  assert.equal(new Set(estilo.layers.map(c=>c.id)).size,estilo.layers.length);
  assert.ok(estilo.layers.every(c=>!c.source || estilo.sources[c.source]));
  assert.ok(configuracaoCamera.maxZoom>=20);
  const curvas = estilo.layers.flatMap(c=>Object.entries(c.paint ?? {}).filter(([k,v])=>k.endsWith('opacity') && v[0]==='interpolate'));
  assert.ok(curvas.length>12);
  assert.ok(curvas.every(([,v])=>v[5]>v[3]));
});

test('arquivos públicos disponíveis e geografia consistente',()=>{
  const pasta = 'geografia/toril/';
  const json = nome=>JSON.parse(readFileSync(pasta+nome,'utf8'));
  assert.ok(json('indice.json').lugares.length>1000);
  assert.equal(json('superficie.geojson').type,'FeatureCollection');
  for (const nome of ['0-255.pbf','256-511.pbf','8192-8447.pbf','OFL.txt'])
    assert.ok(readFileSync(pasta+'fontes/Noto Sans Regular/'+nome).length);
});

test('rejeita revisões antigas, outras perspectivas e pontos inválidos antes da troca',()=>{
  assert.equal(validarCena(cena),cena);
  for(const alteracao of [{revisao:0},{campanha:'outra'},{perspectiva:'outra'},{mundo:'outro'}])
    assert.throws(()=>validarCena({...cena,revisao:2,...alteracao},cena));
  for (const features of [[ponto('a'),ponto('a')],[ponto('c',200)],[{...ponto('a'),properties:{...ponto('a').properties,visibilidade:'mestre'}}]])
    assert.throws(()=>validarCena({...cena,dados:{...cena.dados,features}}));
});

test('diferenças preservam a câmera, não repetem operações e isolam campanhas',async()=>{
  const operacoes=[];
  const instancia=()=>{
    const fonte={updateData:async d=>operacoes.push(d)};
    return {getSource:()=>fonte};
  };
  const a=instancia(), b=instancia();
  await atualizarFeicoes(a,'lugares',cena.dados);
  await atualizarFeicoes(a,'lugares',structuredClone(cena.dados));
  await atualizarFeicoes(b,'lugares',cena.dados);
  await atualizarFeicoes(a,'lugares',{...cena.dados,features:[ponto('a',4),ponto('c')]});
  assert.equal(operacoes.length,3);
  assert.equal(operacoes[1].add.length,2);
  assert.deepEqual(operacoes[2].remove,['b','a']);
  assert.equal(operacoes[2].add.length,2);
  assert.ok(!operacoes[2].remove.includes(operacoes[2].add[0].id),'um identificador não sai e volta na mesma operação');
  assert.deepEqual(operacoes[2].update,[]);
});

test('pedidos em sequência rápida (arrastar o tempo) não se perdem nem usam update',async()=>{
  const aplicadas=[];
  let liberar;
  const fonte={updateData:d=>new Promise(fim=>{aplicadas.push(d);liberar=fim;})};
  const mapa={getSource:()=>fonte};
  const f=(id,x)=>({type:'Feature',geometry:{type:'LineString',coordinates:[[0,0],[x,1]]},properties:{id}});
  const colecao=(n,x)=>({type:'FeatureCollection',features:Array.from({length:n},(_,i)=>f('r'+i,x))});
  const pronta=atualizarFeicoes(mapa,'rotas',colecao(2,1));
  atualizarFeicoes(mapa,'rotas',colecao(3,2));
  atualizarFeicoes(mapa,'rotas',colecao(5,3)); // só este espera na fila; o do meio é descartado
  assert.equal(aplicadas.length,1,'uma operação por vez');
  liberar(); await new Promise(r=>setImmediate(r));
  assert.equal(aplicadas.length,2);
  liberar(); await pronta;
  const [primeira,segunda]=aplicadas;
  assert.equal(primeira.add.length,2);
  assert.equal(segunda.remove.length,2); // r0 e r1 mudaram: saem e entram de novo
  assert.ok(segunda.add.some(x=>x.properties.id==='r4'));
  assert.equal(segunda.add.length,5);
  assert.ok(aplicadas.every(o=>o.update.length===0));
});

test('um diário de mestre nunca integra a projeção do jogador',()=>{
  const cabeca=tipo=>JSON.stringify({tipo,ate_episodio:1,registros:[],mapa:null,cenas:[],paginas:{}});
  globalThis.game={user:{isGM:false},journal:{contents:['mestre','personagem'].map((tipo,i)=>({id:'d'+i,pages:{contents:[]},
    testUserPermission:()=>true,getFlag:()=>({tipo,hash:'h'+i,dados:cabeca(tipo)})}))}};
  assert.deepEqual(consultarRegistros().map(x=>x.tipo),['personagem']);
});

test('a busca aceita múltiplos nomes sem confundir acentos',()=>{
  const item=indexar({nome:'Estação',aliases:['Porto','Praça']});
  assert.equal(buscar('praca',[[item]])[0].nome,'Estação');
});

test('o croqui só projeta a simbologia autorizada e nunca interpola texto da campanha',()=>{
  const desenho=desenharCroqui([{tipo:'encosta',rotulo:'<script>'}]);
  assert.equal(desenho.includes('<script>'),false);
  assert.equal(desenho.includes('fogueira'),false);
  assert.throws(()=>desenharCroqui([{tipo:'constructor'}]));
});
