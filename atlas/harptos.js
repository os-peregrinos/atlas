// Calendário de Harptos: doze meses de 30 dias e os festivais entre eles (Shieldmeet a cada quatro anos).
// Serve para a linha do tempo do mapa atravessar a meia-noite: os minutos contam a partir do primeiro dia,
// e a data mostrada avança junto com eles.
const ANO = [
  ['Hammer', 30], ['Midwinter', 1], ['Alturiak', 30], ['Ches', 30], ['Tarsakh', 30], ['Greengrass', 1],
  ['Mirtul', 30], ['Kythorn', 30], ['Flamerule', 30], ['Midsummer', 1], ['Shieldmeet', 1], ['Eleint', 30],
  ['Highharvestide', 1], ['Marpenoth', 30], ['Uktar', 30], ['Feast of the Moon', 1], ['Nightal', 30]
];
const bissexto = ano => ano % 4 === 0;
const meses = ano => ANO.filter(([nome]) => nome !== 'Shieldmeet' || bissexto(ano));
const diasNoAno = ano => meses(ano).reduce((s, [, n]) => s + n, 0);

// Número do dia contado de um ponto fixo; só a diferença entre dois dias importa.
export function diaCorrido({dia, mes, ano}) {
  let total = 0;
  for (let a = 0; a < ano; a++) total += diasNoAno(a);
  for (const [nome, n] of meses(ano)) {
    if (nome.toLowerCase() === String(mes).toLowerCase()) return total + (Number(dia) || 1) - 1;
    total += n;
  }
  return NaN;
}

export function diaDoCorrido(numero) {
  let ano = 0, resto = numero;
  while (resto >= diasNoAno(ano)) { resto -= diasNoAno(ano); ano++; }
  for (const [mes, n] of meses(ano)) {
    if (resto < n) return n === 1 ? {dia:1, mes, ano, festival:true} : {dia:resto + 1, mes, ano};
    resto -= n;
  }
  return null;
}

// Minutos desde a meia-noite do dia-base até um momento {dia, mes, ano, hora:'HH:MM'}.
export function minutosDesde(base, momento) {
  const [h, m] = String(momento.hora).split(':').map(Number);
  return (diaCorrido(momento) - diaCorrido(base)) * 1440 + h * 60 + (m || 0);
}

// "2 de Tarsakh de 1489 CV" para o minuto dado, a partir do dia-base.
export function dataNoTempo(base, minutos) {
  if (!base) return '';
  const d = diaDoCorrido(diaCorrido(base) + Math.floor(minutos / 1440));
  if (!d) return '';
  return (d.festival ? d.mes : d.dia + ' de ' + d.mes) + ' de ' + d.ano + ' CV';
}
