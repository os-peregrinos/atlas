import { validarCena } from './contrato.js';
// Cada fonte pertence a uma instância do mapa. O descarte libera seu histórico.
const estados = new WeakMap();

function identificar(colecao) {
  const itens = new Map(), repeticoes = new Map();
  for (const feicao of colecao.features) {
    const p = feicao.properties ?? {};
    const chave = JSON.stringify([p.tipo,p.id ?? p.ref ?? p.numero ?? p.nome,p.classe,feicao.geometry.type]);
    const ordem = repeticoes.get(chave) ?? 0;
    repeticoes.set(chave,ordem+1);
    const id = feicao.id ?? chave+':'+ordem;
    if (itens.has(id)) throw Error('Identificador de feição duplicado.');
    itens.set(id,{feicao:{...feicao,id},assinatura:JSON.stringify(feicao)});
  }
  return itens;
}

// Uma atualização por vez em cada fonte, sempre calculada contra o que o MapLibre já aplicou.
// Se o tempo anda depressa (arrastar a barra), só o último pedido espera na fila: os intermediários são descartados.
const filas = new WeakMap();

let versao = 0;
// Fontes pequenas (o rastro, as fichas, os lugares) são trocadas por inteiro: é barato e nunca fica desatualizado.
// Só as grandes (cenário com milhares de árvores) usam a atualização por diferença do MapLibre.
const LIMITE_DE_TROCA_INTEIRA = 400;
function aplicar(fonte,id,alvo) {
  const antes = estados.get(fonte) ?? new Map();
  const identificadas = identificar(alvo);
  if (identificadas.size<=LIMITE_DE_TROCA_INTEIRA && typeof fonte.setData==='function') {
    const iguais = identificadas.size===antes.size && [...identificadas].every(([chave,{assinatura}])=>antes.get(chave)?.assinatura===assinatura);
    if (iguais) return null;
    fonte.setData({type:'FeatureCollection',features:[...identificadas.values()].map(x=>x.feicao)});
    estados.set(fonte,new Map([...identificadas].map(([chave,{assinatura}])=>[chave,{id:chave,assinatura}])));
    return null;
  }
  const depois = new Map(), remove = [], add = [];
  for (const [chave,anterior] of antes) if (!identificadas.has(chave)) remove.push(anterior.id);
  // O MapLibre junta as operações pendentes e se confunde quando um mesmo identificador sai e volta (e o `update`
  // perde feições: testado, 38 de 40). Por isso cada versão de uma feição ganha um identificador novo.
  for (const [chave,{feicao,assinatura}] of identificadas) {
    const anterior = antes.get(chave);
    if (anterior?.assinatura===assinatura) { depois.set(chave,anterior); continue; }
    if (anterior) remove.push(anterior.id);
    const novo = anterior ? chave+'#'+(++versao) : chave;
    add.push({...feicao,id:novo});
    depois.set(chave,{id:novo,assinatura});
  }
  if (!add.length && !remove.length) return null;
  return Promise.resolve(fonte.updateData({remove,add,update:[]})).then(()=>{ estados.set(fonte,depois); });
}

export function atualizarFeicoes(mapa,id,colecao) {
  const fonte = mapa.getSource(id);
  if (!fonte) return;
  identificar(colecao); // valida já, para o erro aparecer em quem chamou
  let fila = filas.get(fonte);
  if (!fila) filas.set(fonte,fila = {rodando:null,proxima:null});
  fila.proxima = colecao;
  if (fila.rodando) return fila.rodando;
  fila.rodando = (async()=>{
    try {
      while (fila.proxima) {
        const alvo = fila.proxima;
        fila.proxima = null;
        try { await aplicar(fonte,id,alvo); }
        catch (erro) { console.error('Não foi possível atualizar a camada '+id,erro); }
      }
    } finally { fila.rodando = null; }
  })();
  return fila.rodando;
}

export function definirVisibilidade(mapa, ids, visivel) {
  for (const id of ids) {
    if (mapa.getLayer(id)) mapa.setLayoutProperty(id, 'visibility', visivel ? 'visible' : 'none');
  }
}

export function graduarDetalhes(estilo) {
  for (const camada of estilo.layers) {
    if (!camada.minzoom) continue;
    const tipo = camada.type;
    const chave = tipo==='symbol' ? (camada.layout?.['icon-image']?'icon-opacity':'text-opacity') : tipo+'-opacity';
    const opacidade = camada.paint?.[chave] ?? 1;
    if (typeof opacidade!=='number') continue;
    const z = camada.minzoom;
    camada.paint ??= {};
    camada.paint[chave] = ['interpolate',['linear'],['zoom'],z,0,z+0.45,opacidade];
  }
  return estilo;
}

export function montarPavimentos(raiz,mapa,origem) {
  const seletor = raiz.querySelector('.pavimento');
  let cena;
  function exibir(){
    atualizarFeicoes(mapa,'entidades',{type:'FeatureCollection',features:cena.dados.features.filter(f=>
      f.geometry && (f.properties.pavimento ?? 0)===Number(seletor.value))});
  }
  seletor.onchange = exibir;
  return nova=>{
    validarCena(nova,cena ?? origem);
    const pisos = new Set([0,...nova.dados.features.map(f=>f.properties.pavimento ?? 0)]);
    const atual = Number(seletor.value);
    seletor.replaceChildren(...[...pisos].sort((a,b)=>a-b).map(p=>new Option(p?'Pavimento '+p:'Superfície',String(p))));
    seletor.value = String(pisos.has(atual)?atual:0);
    seletor.hidden = pisos.size===1;
    cena = nova;
    exibir();
  };
}
