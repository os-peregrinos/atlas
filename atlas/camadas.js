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

export function atualizarFeicoes(mapa,id,colecao) {
  const fonte = mapa.getSource(id);
  if (!fonte) return;
  const antes = estados.get(fonte) ?? new Map();
  const depois = identificar(colecao);
  const remove = [], add = [], update = [];
  for (const chave of antes.keys()) if (!depois.has(chave)) remove.push(chave);
  for (const [chave,{feicao,assinatura}] of depois) {
    const anterior = antes.get(chave);
    if (!anterior) add.push(feicao);
    else if (anterior.assinatura!==assinatura) update.push({
      id:chave,newGeometry:feicao.geometry,removeAllProperties:true,
      addOrUpdateProperties:Object.entries(feicao.properties ?? {}).map(([key,value])=>({key,value}))
    });
  }
  if (!add.length && !remove.length && !update.length) return;
  const operacao = fonte.updateData({remove,add,update});
  estados.set(fonte,depois);
  return Promise.resolve(operacao).catch(erro=>{
    if (estados.get(fonte)===depois) estados.set(fonte,antes);
    console.error('Não foi possível atualizar a camada '+id,erro);
  });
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
  mapa.addSource('entidades',{type:'geojson',data:{type:'FeatureCollection',features:[]},tolerance:0,maxzoom:22});
  for (const [geometria,type,paint] of [
    ['Polygon','fill',{'fill-color':['match',['get','tipo'],['lago','rio','lagoa','riacho'],'#76a1a6',['bosque','floresta','vegetacao'],'#88a273',['caverna','cripta','masmorra'],'#afa28e',['edificacao','casa','templo','torre'],'#b67f5d','#c9ae80'],'fill-opacity':0.75,'fill-outline-color':'#493f36'}],
    ['LineString','line',{'line-color':['match',['get','tipo'],['rio','riacho'],'#62979c',['estrada','trilha'],'#aa825c','janela','#9ec9cd','porta','#955833','#503d31'],'line-width':['interpolate',['linear'],['zoom'],12,1,21,4]}],
    ['Point','circle',{'circle-color':'#923e25','circle-radius':5,'circle-stroke-color':'#fff3d2','circle-stroke-width':1}]
  ]) mapa.addLayer({id:'entidades-'+type,type,source:'entidades',filter:['==',['geometry-type'],geometria],paint});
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
