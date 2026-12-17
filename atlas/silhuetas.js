// Silhuetas desenhadas em canvas: toda construção e toda árvore aparece no mapa com sua forma.
const desenhos = {
  casa(c, l, a) {
    c.fillStyle = '#5f8f45'; c.fillRect(l*.2, a*.45, l*.6, a*.42);
    c.fillStyle = '#e8c53a'; c.beginPath(); c.moveTo(l*.1, a*.48); c.lineTo(l*.5, a*.12); c.lineTo(l*.9, a*.48); c.closePath(); c.fill();
    c.fillStyle = '#3b2f1a'; c.fillRect(l*.44, a*.62, l*.12, a*.25);
    c.fillRect(l*.26, a*.56, l*.1, l*.1); c.fillRect(l*.64, a*.56, l*.1, l*.1);
  },
  celeiro(c, l, a) {
    c.fillStyle = '#5f8f45'; c.fillRect(l*.14, a*.45, l*.72, a*.42);
    c.fillStyle = '#e8c53a'; c.beginPath(); c.moveTo(l*.06, a*.5); c.lineTo(l*.22, a*.2); c.lineTo(l*.78, a*.2); c.lineTo(l*.94, a*.5); c.closePath(); c.fill();
    c.fillStyle = '#3b2f1a'; c.fillRect(l*.36, a*.58, l*.28, a*.29);
    c.strokeStyle = '#e8c53a'; c.lineWidth = 2; c.beginPath(); c.moveTo(l*.36, a*.58); c.lineTo(l*.64, a*.87); c.moveTo(l*.64, a*.58); c.lineTo(l*.36, a*.87); c.stroke();
  },
  carvalho(c, l, a) {
    c.fillStyle = '#4b3820'; c.fillRect(l*.45, a*.62, l*.1, a*.3);
    c.fillStyle = '#3e6b3f';
    for (const [x, y, r] of [[.5, .3, .26], [.32, .46, .22], [.68, .46, .22], [.5, .55, .24]]) { c.beginPath(); c.arc(l*x, a*y, l*r, 0, 7); c.fill(); }
    c.strokeStyle = '#243d25'; c.lineWidth = 1.5; c.beginPath(); c.arc(l*.5, a*.42, l*.3, 3.5, 6); c.stroke();
  },
  salgueiro(c, l, a) {
    c.fillStyle = '#4b3820'; c.fillRect(l*.46, a*.4, l*.08, a*.52);
    c.fillStyle = '#6f9c5a'; c.beginPath(); c.arc(l*.5, a*.3, l*.3, 3.14, 0); c.fill();
    c.strokeStyle = '#6f9c5a'; c.lineWidth = 2.2;
    for (let x = .24; x <= .76; x += .08) { c.beginPath(); c.moveTo(l*x, a*.3); c.quadraticCurveTo(l*(x + (x < .5 ? -.05 : .05)), a*.55, l*(x + (x < .5 ? -.03 : .03)), a*.78); c.stroke(); }
  }
};

export function registrarSilhuetas(mapa) {
  for (const [nome, desenhar] of Object.entries(desenhos)) {
    const id = 'sil-' + nome;
    if (mapa.hasImage(id)) continue;
    const lado = 64, canvas = document.createElement('canvas');
    canvas.width = canvas.height = lado * 2;
    const c = canvas.getContext('2d');
    c.scale(2, 2);
    c.lineJoin = 'round'; c.shadowColor = '#10282f99'; c.shadowBlur = 2;
    desenhar(c, lado, lado);
    mapa.addImage(id, c.getImageData(0, 0, lado * 2, lado * 2), {pixelRatio: 2});
  }
}
export const silhuetas = Object.keys(desenhos);
