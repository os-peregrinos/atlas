// Uma câmera contínua; o detalhamento pertence às camadas, não a mapas separados.
export const configuracaoCamera = {
  minZoom: 1.1, maxZoom: 22, renderWorldCopies: false,
  dragRotate: false, pitchWithRotate: false, touchPitch: false,
  pitch: 0, maxPitch: 0, hash: false, fadeDuration: 200
};

export function criarMapa(Mapa, opcoes) {
  return new Mapa({...configuracaoCamera, ...opcoes});
}
