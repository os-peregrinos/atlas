import test from 'node:test';
import assert from 'node:assert/strict';
import { docDe } from '../atlas/registros.js';

const doc = (name, extra = {}) => ({name, img:'x.webp', ...extra});
function mundo(isGM) {
  const espada = doc('Espada Curta'), mapa = doc('Mapa Rasgado'), lampiao = doc('Lampião');
  const meu = doc('Ana Alfa', {isOwner:true, items:{contents:[espada, mapa]}});
  const outro = doc('Beto Beta', {isOwner:false, items:{contents:[lampiao]}});
  const npc = doc('Velha Vendedora', {isOwner:false, items:{contents:[]}});
  const lista = [meu, outro, npc];
  globalThis.game = {user:{isGM}, actors:{contents:lista, find:f => lista.find(f)}, items:{find:f => [doc('Pergaminho Solto')].find(f)}};
  return {espada, lampiao, npc, meu};
}

test('o jogador só abre o que está na ficha do próprio personagem', () => {
  const m = mundo(false);
  assert.equal(docDe({categoria:'npc', nome:'Velha Vendedora'}), null);
  assert.equal(docDe({categoria:'item', nome:'Lampião'}), null);
  assert.equal(docDe({categoria:'item', nome:'Pergaminho Solto'}), null);
  assert.equal(docDe({categoria:'item', nome:'Espada Curta'}), m.espada);
  assert.equal(docDe({categoria:'local', nome:'Espada Curta'}), null);
});

test('o mestre abre qualquer ator ou item com o mesmo nome', () => {
  const m = mundo(true);
  assert.equal(docDe({categoria:'npc', nome:'Velha Vendedora'}), m.npc);
  assert.equal(docDe({categoria:'item', nome:'Lampião'}), m.lampiao);
  assert.equal(docDe({categoria:'item', nome:'Pergaminho Solto'}).name, 'Pergaminho Solto');
  delete globalThis.game;
});
