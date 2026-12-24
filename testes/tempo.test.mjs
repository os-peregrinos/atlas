import test from 'node:test';
import assert from 'node:assert/strict';

class Elemento extends EventTarget {
  constructor(etiqueta) { super(); this.etiqueta = etiqueta; this.filhos = []; this.atributos = {}; this.dataset = {}; this.value = '0'; this.min = '0'; this.max = '0'; this.removido = false; }
  append(...nos) { this.filhos.push(...nos); }
  setAttribute(nome, valor) { this.atributos[nome] = valor; }
  remove() { this.removido = true; }
}
globalThis.document = {createElement: etiqueta => new Elemento(etiqueta)};
const {controleDeTempo} = await import('../atlas/tempo.js');

function preparar(opcoes = {}) {
  const controle = controleDeTempo({rotulo: 'Hora', ...opcoes});
  controle.faixa.min = '10';
  controle.faixa.max = '13';
  controle.faixa.value = '10';
  const passos = [];
  controle.faixa.addEventListener('input', () => passos.push(Number(controle.faixa.value)));
  return {controle, passos};
}

test('reproduz passo a passo, avisa cada valor e para no fim', t => {
  t.mock.timers.enable({apis: ['setInterval']});
  const {controle, passos} = preparar({intervalo: 100});
  controle.jogar.onclick();
  assert.equal(controle.jogar.textContent, '⏸');
  assert.ok(controle.tocando());
  t.mock.timers.tick(300);
  assert.deepEqual(passos, [11, 12, 13]);
  assert.equal(controle.tocando(), false);
  assert.equal(controle.jogar.textContent, '▶');
});

test('ao tocar no fim, volta ao início; tocar de novo pausa', t => {
  t.mock.timers.enable({apis: ['setInterval']});
  const {controle, passos} = preparar();
  controle.faixa.value = '13';
  controle.jogar.onclick();
  t.mock.timers.tick(110);
  assert.deepEqual(passos, [11]);
  controle.jogar.onclick();
  assert.equal(controle.tocando(), false);
  t.mock.timers.tick(1000);
  assert.deepEqual(passos, [11]);
});

test('arrastar a régua interrompe e o descarte libera o cronômetro', t => {
  t.mock.timers.enable({apis: ['setInterval']});
  const {controle} = preparar();
  controle.jogar.onclick();
  const evento = new Event('input');
  Object.defineProperty(evento, 'isTrusted', {value: true});
  controle.faixa.dispatchEvent(evento);
  assert.equal(controle.tocando(), false);
  controle.jogar.onclick();
  controle.liberar();
  assert.equal(controle.tocando(), false);
  assert.ok(controle.raiz.removido);
});

test('o replay de um dia começa na hora pedida, segue no ritmo escolhido e para no fim do dia', () => {
  const relogios = [], originais = [globalThis.setInterval, globalThis.clearInterval];
  globalThis.setInterval = f => { relogios.push(f); return relogios.length; };
  globalThis.clearInterval = () => {};
  try {
    const c = controleDeTempo({rotulo:'x'}), vistos = [];
    c.faixa.min = '0'; c.faixa.max = '5000';
    c.faixa.addEventListener('input', () => vistos.push(Number(c.faixa.value)));
    c.definirRitmo(30);
    c.tocar({de:1440, ate:1500});
    const passo = relogios.at(-1);
    passo(); passo(); passo();
    assert.deepEqual(vistos, [1440, 1470, 1500]);
    assert.equal(c.tocando(), false, 'parou no fim do dia');
  } finally { [globalThis.setInterval, globalThis.clearInterval] = originais; }
});
