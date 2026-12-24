// Pinos dos personagens no mapa. Quem está no mesmo lugar vira um pino só do grupo, com os nomes juntos; ao aproximar o
// mapa ou passar o mouse sobre ele, o grupo se abre em leque a uma distância fixa na tela. Depois de morrer, o personagem
// fica onde caiu, marcado como sepultura. Puro (sem DOM nem mapa).
import { deslocamento, RAD } from './nucleo.js';

// A partir deste zoom os grupos ficam sempre abertos; abaixo, só o grupo sob o mouse.
export const ZOOM_DO_LEQUE = 16;
// Raio do leque na tela, em pixels.
export const RAIO_DO_LEQUE = 22;
const COR_DO_GRUPO = '#f4e7c5';

// Metros por pixel num zoom (mosaico de 512 pixels, como no MapLibre).
export const metrosPorPixel = (zoom, latitude, raio) => 2 * Math.PI * raio * Math.cos(latitude * RAD) / (512 * 2 ** zoom);

const chaveDe = ponto => ponto.map(n => n.toFixed(5)).join();
// Morto no minuto: depois da queda e antes da volta, quando a crônica registra um retorno.
export const morreuAte = (personagem, minuto) => Number.isFinite(personagem?.morte?.minuto) && minuto >= personagem.morte.minuto
  && !(Number.isFinite(personagem.morte.volta) && minuto >= personagem.morte.volta);
// No mapa, a adaga (†): a fonte do mapa só traz a faixa de pontuação dela, não a da cruz ✝.
const nomeNoPino = (personagem, minuto) => (morreuAte(personagem, minuto) ? '† ' : '') + personagem.nome;

// O meio dos personagens que a câmera acompanha: os vivos à vista; se todos caíram, os que restam no mapa.
export function centroDoGrupo(posicoes, personagens, minuto) {
  const todos = [...posicoes].map(([id, p]) => ({vivo:!morreuAte(personagens?.[id], minuto), ponto:p.ponto}));
  const alvo = todos.some(p => p.vivo) ? todos.filter(p => p.vivo) : todos;
  if (!alvo.length) return null;
  return [0, 1].map(i => alvo.reduce((s, p) => s + p.ponto[i], 0) / alvo.length);
}

// posicoes: Map id -> {ponto, estado}. Devolve as feições do mapa.
export function pinosDosPersonagens(posicoes, personagens, {minuto, zoom, raio, aberto = null}) {
  const grupos = new Map();
  for (const [id, p] of posicoes) { const k = chaveDe(p.ponto); grupos.set(k, [...(grupos.get(k) ?? []), id]); }
  const feicoes = [];
  for (const [chave, ids] of grupos) {
    const centro = posicoes.get(ids[0]).ponto;
    const sozinho = id => ({type:'Feature', geometry:{type:'Point', coordinates:centro},
      properties:{id, nome:nomeNoPino(personagens[id], minuto), cor:personagens[id].cor, estado:posicoes.get(id).estado,
        morto:morreuAte(personagens[id], minuto)}});
    if (ids.length === 1) { feicoes.push(sozinho(ids[0])); continue; }
    if (zoom >= ZOOM_DO_LEQUE || aberto === chave) {
      const d = RAIO_DO_LEQUE * metrosPorPixel(zoom, centro[1], raio);
      ids.forEach((id, i) => {
        const ang = Math.PI / 2 - (i / ids.length) * 2 * Math.PI;
        const f = sozinho(id);
        f.geometry.coordinates = deslocamento(centro, Math.cos(ang) * d, Math.sin(ang) * d, raio);
        feicoes.push(f);
      });
      continue;
    }
    const vivos = ids.filter(id => !morreuAte(personagens[id], minuto));
    feicoes.push({type:'Feature', geometry:{type:'Point', coordinates:centro},
      properties:{id:'grupo:' + chave, grupo:ids.length, chave, cor:COR_DO_GRUPO, morto:!vivos.length,
        nome:ids.map(id => nomeNoPino(personagens[id], minuto).split(' ').slice(0, morreuAte(personagens[id], minuto) ? 2 : 1).join(' ')).join(' · '),
        estado:ids.map(id => nomeNoPino(personagens[id], minuto) + ': ' + posicoes.get(id).estado).join('\n')}});
  }
  return feicoes;
}
