import test from 'node:test';
import assert from 'node:assert/strict';
import { diaCorrido, diaDoCorrido, minutosDesde, dataNoTempo } from '../atlas/harptos.js';

test('o relógio atravessa a meia-noite e o mês', () => {
  const base = {dia:30, mes:'Ches', ano:1300};
  assert.equal(minutosDesde(base, {dia:1, mes:'Tarsakh', ano:1300, hora:'04:30'}), 1440 + 270);
  assert.equal(dataNoTempo(base, 1440 + 270), '1 de Tarsakh de 1300 CV');
  assert.equal(dataNoTempo(base, 600), '30 de Ches de 1300 CV');
});

test('festivais e Shieldmeet só no ano bissexto', () => {
  assert.deepEqual(diaDoCorrido(diaCorrido({dia:30, mes:'Hammer', ano:1301}) + 1), {dia:1, mes:'Midwinter', ano:1301, festival:true});
  const antes = diaCorrido({dia:30, mes:'Flamerule', ano:1300}), depois = diaCorrido({dia:1, mes:'Eleint', ano:1300});
  assert.equal(depois - antes, 3);
  assert.equal(diaCorrido({dia:1, mes:'Eleint', ano:1301}) - diaCorrido({dia:30, mes:'Flamerule', ano:1301}), 2);
  assert.equal(dataNoTempo({dia:30, mes:'Flamerule', ano:1300}, 1440 * 2), 'Shieldmeet de 1300 CV');
});
