import { Map as Mapa, NavigationControl, Popup, setWorkerUrl } from './dados/maplibre-gl.js';
import { obterMundo } from './mundos.js';
import * as estilos from './dados/estilo.js';
import { montarMapa } from './mapa.js';

const recurso = nome => new URL('./dados/' + nome, import.meta.url).href;

setWorkerUrl(recurso('maplibre-gl-worker.js'));

export function montarAtlas(raiz, atlas = null) {
  const mundo = obterMundo(atlas?.mundo);
  const estilo = estilos[mundo.estilo]();
  estilo.glyphs = recurso('fontes/') + '{fontstack}/{range}.pbf';
  estilo.sources[mundo.fonte].data = recurso(mundo.superficie);
  return montarMapa(raiz, atlas, {Mapa, NavigationControl, Popup, estilo, mundo, indice:recurso(mundo.indice)});
}
