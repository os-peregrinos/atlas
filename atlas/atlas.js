import { Map as Mapa, NavigationControl, Popup, setWorkerUrl } from './dados/maplibre-gl.js';
import { montarMapa } from './mapa.js';

const recurso = nome => new URL('./dados/' + nome, import.meta.url).href;

setWorkerUrl(recurso('maplibre-gl-worker.js'));

export function montarAtlas(raiz, atlas = null, integracao = {}) {
  return montarMapa(raiz,{...integracao,locais:atlas},{Mapa,NavigationControl,Popup,base:recurso('')});
}
