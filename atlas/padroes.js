import { contornoDeCopa } from './arte.js';
// Texturas das terras vistas de longe (florestas, pântanos, areais): ladrilhos desenhados uma vez e repetidos pelo mapa.
const LADO = 64;
const tufos = (c, pontos, cor) => {
  c.strokeStyle = cor; c.lineWidth = 1.1; c.lineCap = 'round'; c.beginPath();
  for (const [x, y] of pontos) for (const [dx, dy] of [[-3, -4], [0, -5.5], [3, -4]]) { c.moveTo(x, y); c.lineTo(x + dx, y + dy); }
  c.stroke();
};
const alagado = (c, pontos, cor) => {
  c.strokeStyle = cor; c.lineWidth = 1.1; c.lineCap = 'round'; c.beginPath();
  for (const [x, y] of pontos) { c.moveTo(x - 8, y); c.lineTo(x + 8, y); c.moveTo(x - 4, y + 3.5); c.lineTo(x + 5, y + 3.5); }
  c.stroke();
};
const copas = (c, lista, escura, clara) => {
  for (const [x, y, r] of lista) {
    const forma = (px, py, pr, cor, tinta) => { const p = contornoDeCopa([px, py], pr); c.beginPath(); p.forEach((q, i) => c[i ? 'lineTo' : 'moveTo'](...q)); c.closePath(); c.fillStyle = cor; c.fill(); if (tinta) { c.strokeStyle = tinta; c.lineWidth = .9; c.stroke(); } };
    forma(x + 1.6, y + 2, r, '#2b2a1f40'); forma(x, y, r, escura, '#2b2a1fb0'); forma(x - r * .25, y - r * .3, r * .5, clara);
  }
};
const desenhos = {
  'padrao-floresta': c => copas(c, [[12, 12, 7.5], [34, 9, 6.5], [53, 17, 7.5], [22, 29, 7], [42, 32, 8], [10, 46, 7], [30, 51, 7.5], [53, 50, 7]], '#71895a', '#9db27b'),
  'padrao-pantano': c => { alagado(c, [[16, 18], [48, 34], [18, 52]], '#4f7d80'); tufos(c, [[16, 17], [48, 33], [40, 12], [34, 56]], '#4a5a33'); },
  'padrao-brejo': c => { alagado(c, [[18, 22], [46, 52]], '#6d9a9a'); tufos(c, [[44, 20], [17, 50]], '#6c7f46'); },
  'padrao-areia': c => { c.fillStyle = '#b08a50'; for (let i = 0; i < 26; i++) { c.beginPath(); c.arc((i * 37 + 11) % 64, (i * 23 + i * i * 5) % 62 + 1, .75, 0, 7); c.fill(); } },
  'padrao-campo': c => tufos(c, [[12, 16], [40, 26], [22, 46], [52, 56]], '#858a50'),
  'padrao-plantio': c => { c.strokeStyle = '#7f9648'; c.lineWidth = 2; c.lineCap = 'round'; c.setLineDash([.1, 5.2]); c.beginPath(); for (let y = 6; y < 64; y += 10.6) { c.moveTo(3, y); c.lineTo(61, y); } c.stroke(); }
};
export const PADROES = Object.keys(desenhos);

export function registrarPadroes(mapa) {
  mapa.on('styleimagemissing', ({id}) => {
    if (!desenhos[id] || mapa.hasImage(id)) return;
    const tela = document.createElement('canvas'); tela.width = tela.height = LADO * 2;
    const c = tela.getContext('2d'); c.scale(2, 2); desenhos[id](c);
    mapa.addImage(id, c.getImageData(0, 0, LADO * 2, LADO * 2), {pixelRatio: 2});
  });
}
