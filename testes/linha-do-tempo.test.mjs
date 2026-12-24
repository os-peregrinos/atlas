import {test} from 'node:test';
import assert from 'node:assert/strict';
import {diasDaLinha, porHora, diaDe, maisProximo, vizinho, aproximar, acompanhar, passoDasHoras, faixaDaCampanha, mesesDoCalendario, DIA} from '../atlas/linha-do-tempo.js';
import {escuridao} from '../atlas/tempo.js';
import {horaTexto} from '../atlas/trajetos.js';

// Dois dias de um mundo fictício: o primeiro com três cenas de manhã, o segundo com uma de noite.
const mapa = {
  dia:{ano:1, mes:'Tarsakh'}, inicio:DIA + 400, fim:2 * DIA + 1300,
  trechos:[{inicio:DIA + 400, fim:DIA + 460, personagens:['a']}],
  eventos:[{minuto:DIA + 480, titulo:'Cena um', quem:['a']}, {minuto:DIA + 490, titulo:'Cena dois', quem:['b']},
    {minuto:DIA + 600, titulo:'Cena três', quem:['a', 'b']}, {minuto:2 * DIA + 1250, titulo:'Cena da noite', quem:['b']}]
};

test('a linha do tempo divide a jornada em dias, com o trecho em que algo acontece e as cenas de cada hora', () => {
  const dias = diasDaLinha(mapa);
  assert.equal(dias.length, 2);
  assert.deepEqual(dias.map(d => d.eventos.length), [3, 1]);
  assert.equal(dias[0].de, DIA + 400, 'a janela começa um pouco antes da primeira coisa do dia, sem passar do começo da jornada');
  assert.equal(dias[0].ate, DIA + 620);
  assert.ok(dias[1].ate - dias[1].de >= 60, 'um dia com uma cena só ainda mostra uma hora inteira');
  assert.ok(dias[1].ate <= dias[1].fim);
  const horas = porHora(dias[0]);
  assert.equal(horas[8], 2);
  assert.equal(horas[10], 1);
  assert.equal(porHora(dias[0], e => e.quem.includes('b'))[8], 1, 'o filtro conta só as cenas de quem está à vista');
  assert.equal(diaDe(dias, 2 * DIA + 10), dias[1]);
  assert.equal(diaDe(dias, 0), dias[0], 'antes do começo fica no primeiro dia');
});

test('a régua gruda na cena mais próxima e as setas pulam de cena em cena ou de dia em dia', () => {
  const dias = diasDaLinha(mapa);
  assert.equal(maisProximo(dias[0].eventos, DIA + 487, 5).titulo, 'Cena dois');
  assert.equal(maisProximo(dias[0].eventos, DIA + 540, 5), null);
  assert.equal(vizinho(dias, DIA + 480, 1), DIA + 490);
  assert.equal(vizinho(dias, DIA + 480, -1), null);
  assert.equal(vizinho(dias, DIA + 600, 1), 2 * DIA + 1250, 'a próxima cena pode estar no dia seguinte');
  assert.equal(vizinho(dias, DIA + 480, 1, true), 2 * DIA + 1250);
  assert.equal(vizinho(dias, 2 * DIA + 1250, 1, true), null);
});

test('aproximar e afastar ficam dentro do dia e o detalhe acompanha o tempo que sai da janela', () => {
  const dia = {inicio:0, fim:1439};
  const perto = aproximar({de:0, ate:1440}, dia, 4, 720);
  assert.equal(perto.ate - perto.de, 360);
  assert.equal(perto.de, 540, 'o minuto sob o mouse fica no mesmo lugar da faixa');
  assert.deepEqual(aproximar({de:0, ate:30}, dia, 10, 10), {de:5, ate:20}, 'nunca menos de quinze minutos');
  assert.deepEqual(aproximar({de:0, ate:1439}, dia, .5, 100), {de:0, ate:1439}, 'nunca mais que o dia');
  const janela = {de:100, ate:200};
  assert.equal(acompanhar(janela, dia, 150), janela);
  assert.deepEqual(acompanhar(janela, dia, 500), {de:480, ate:580});
  assert.deepEqual(acompanhar(janela, dia, 1430), {de:1339, ate:1439});
  assert.equal(passoDasHoras(1440), 180);
  assert.equal(passoDasHoras(90), 15);
});

test('a noite escurece o mapa com rampas na alvorada e no crepúsculo, e a hora nunca mostra 60 minutos', () => {
  assert.equal(escuridao(120), 1);
  assert.equal(escuridao(360), .5);
  assert.equal(escuridao(720), 0);
  assert.equal(escuridao(1140), .5);
  assert.equal(escuridao(DIA + 720), 0, 'vale para qualquer dia');
  assert.equal(horaTexto(239.6), '04:00');
  assert.equal(horaTexto(1439.7), '00:00');
  assert.equal(horaTexto(605), '10:05');
});

// Uma jornada fictícia de n dias, com algo acontecendo só nos dias marcados.
const jornada = (n, ativos) => ({dia:{dia:1, mes:'Tarsakh', ano:1}, inicio:0, fim:n * DIA - 1, trechos:[],
  eventos:ativos.map(d => ({minuto:d * DIA + 600, titulo:'Cena do dia ' + (d + 1)}))});

test('a faixa da campanha cabe com 4, 30 ou 200 dias: dias ativos do mesmo tamanho e dias vazios recolhidos', () => {
  for (const n of [4, 30, 200]) {
    const ativos = Array.from({length:n}, (_, d) => d).filter(d => d % 7 !== 3);
    const {partes, xDe, minutoEm} = faixaDaCampanha(diasDaLinha(jornada(n, ativos)));
    const diasAtivos = partes.filter(p => p.tipo === 'dia');
    assert.equal(diasAtivos.length, ativos.length, n + ' dias');
    assert.ok(Math.abs(partes.at(-1).x1 - 1) < 1e-9);
    const largura = diasAtivos[0].x1 - diasAtivos[0].x0;
    assert.ok(diasAtivos.every(p => Math.abs(p.x1 - p.x0 - largura) < 1e-9), 'todo dia ativo tem a mesma largura');
    for (const d of ativos.slice(0, 5)) assert.ok(Math.abs(minutoEm(xDe(d * DIA + 600)) - (d * DIA + 600)) < 1e-6, 'ida e volta entre minuto e posição');
  }
  // Uma pausa longa ocupa pouco: doze dias vazios no meio de três ativos.
  const {partes} = faixaDaCampanha(diasDaLinha(jornada(15, [0, 1, 14])));
  assert.deepEqual(partes.map(p => p.tipo), ['dia', 'dia', 'pausa', 'dia']);
  assert.equal(partes[2].dias.length, 12);
  assert.ok(partes[2].x1 - partes[2].x0 < partes[0].x1 - partes[0].x0, 'a pausa é mais estreita que um dia');
  // Shift com as setas pula a pausa e vai ao próximo dia em que algo acontece.
  assert.equal(vizinho(diasDaLinha(jornada(15, [0, 1, 14])), DIA + 600, 1, true), 14 * DIA + 600);
});

test('o calendário mostra cada mês de Harptos que a jornada toca, em três dezenas, com o festival depois do mês', () => {
  // De 25 de Tarsakh a 5 de Mirtul: passa pelo Greengrass, o festival entre os dois meses.
  const base = {dia:25, mes:'Tarsakh', ano:1489};
  const m = {dia:base, inicio:0, fim:12 * DIA - 1, trechos:[], eventos:[{minuto:600, titulo:'Partida'}, {minuto:6 * DIA + 600, titulo:'Festa'}]};
  const dias = diasDaLinha(m);
  const meses = mesesDoCalendario(base, dias);
  assert.deepEqual(meses.map(x => x.mes), ['Tarsakh', 'Mirtul']);
  const [tarsakh, mirtul] = meses;
  assert.equal(tarsakh.casas.length, 30);
  assert.deepEqual(tarsakh.festivais.map(f => f.nome), ['Greengrass']);
  assert.equal(tarsakh.festivais[0].dia.eventos[0].titulo, 'Festa', 'o dia do festival é um dia da jornada como outro');
  assert.equal(tarsakh.casas[24].dia.eventos[0].titulo, 'Partida', '25 de Tarsakh é o primeiro dia');
  assert.equal(tarsakh.casas[23].dia, null, 'antes da jornada a casa fica vazia');
  assert.equal(mirtul.casas[4].dia.indice, 11, '5 de Mirtul é o último dia');
  assert.equal(mirtul.casas[5].dia, null);
  assert.deepEqual(mirtul.festivais, []);
  assert.deepEqual(mesesDoCalendario(null, dias), [], 'sem data, sem calendário');
});
