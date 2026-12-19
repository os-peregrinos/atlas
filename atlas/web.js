import { Map as Mapa, NavigationControl, Popup, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import './atlas.css';
import { montarRegistros } from './registros.js';
import { montarMissoes } from './missoes.js';
import { montarMapa } from './mapa.js';

export function montarWeb(raiz, atlas, integracao) {
  setWorkerUrl(worker);
  const base = new URL('/atlas/toril/',location.origin).href;
  return montarMapa(raiz,{...integracao,locais:atlas},{Mapa,NavigationControl,Popup,base});
}

// A página privada entrega uma visão pronta. O painel é o mesmo usado na mesa.
export function montarDiarioWeb(raiz, atlas, visao) {
  let painel, painelMissoes;
  const missoes = document.createElement('button');
  missoes.type = 'button';
  missoes.textContent = 'Missões e Pistas';
  missoes.setAttribute('aria-expanded','false');
  function fecharMissoes() {
    painelMissoes?.liberar();
    painelMissoes = null;
    missoes.setAttribute('aria-expanded','false');
  }
  function abrirMissoes(id) {
    if (!painelMissoes) {
      fechar();
      painelMissoes = montarMissoes(raiz.querySelector('.quadro'),visao,{abrirDiario:alvo=>{ abrir(); painel.abrir(alvo); }});
      painelMissoes.aoFechar = fecharMissoes;
      missoes.setAttribute('aria-expanded','true');
    }
    if (id) painelMissoes.abrir(id);
  }
  const diario = document.createElement('button');
  diario.type = 'button';
  diario.textContent = 'Diário';
  diario.setAttribute('aria-expanded','false');
  function fechar() {
    painel?.liberar();
    painel = null;
    diario.setAttribute('aria-expanded','false');
  }
  function abrir() {
    if (painel) return;
    fecharMissoes();
    painel = montarRegistros(raiz.querySelector('.quadro'),visao,{abrirMissao:abrirMissoes});
    painel.aoFechar = fechar;
    diario.setAttribute('aria-expanded','true');
  }
  const liberar = montarWeb(raiz,atlas,{
    campanha:atlas.campanha, perspectiva:'mestre', mestre:true, visao:()=>visao,
    aoAbrir:(id,nome)=>{ abrir(); painel.abrir(id,nome); }
  });
  diario.onclick = () => painel ? fechar() : abrir();
  missoes.onclick = () => painelMissoes ? fecharMissoes() : abrirMissoes();
  raiz.querySelector('header').append(diario, missoes);
  function atualizar(evento) {
    visao = evento.detail;
    raiz.dispatchEvent(new CustomEvent('atlas:visao',{detail:{voar:false}}));
    if (painel) { fechar(); abrir(); }
    if (painelMissoes) { fecharMissoes(); abrirMissoes(); }
  }
  raiz.addEventListener('atlas:diario', atualizar);
  return () => { raiz.removeEventListener('atlas:diario', atualizar); fechar(); fecharMissoes(); liberar(); };
}
