import { Map as Mapa, NavigationControl, Popup, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import './atlas.css';
import { montarMapa } from './mapa.js';

export function montarWeb(raiz, atlas, integracao) {
  setWorkerUrl(worker);
  const base = new URL('/atlas/toril/',location.origin).href;
  return montarMapa(raiz,{...integracao,locais:atlas},{Mapa,NavigationControl,Popup,base});
}
