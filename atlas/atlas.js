import { Map as Mapa, NavigationControl, Popup, setWorkerUrl } from './dados/maplibre-gl.js';
import { estiloDeToril } from './dados/estilo.js';
import { montarMapa } from './mapa.js';

const recurso = nome => new URL('./dados/' + nome, import.meta.url).href;

setWorkerUrl(recurso('maplibre-gl-worker.js'));

export function montarAtlas(raiz, atlas = null) {
  const estilo = estiloDeToril();
  estilo.glyphs = recurso('fontes/') + '{fontstack}/{range}.pbf';
  estilo.sources.toril.data = recurso('superficie.json');
  return montarMapa(raiz, atlas, {Mapa, NavigationControl, Popup, estilo, indice:recurso('indice.json')});
}
