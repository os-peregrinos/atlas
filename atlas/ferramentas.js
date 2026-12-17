import { distancia, escala, percurso, unidades } from './nucleo.js';

const numero = n => n.toLocaleString('pt-BR',{maximumFractionDigits:3});
const coordenadas = ([x,y]) => x.toFixed(5)+'°, '+y.toFixed(5)+'°';

export function ferramentas(raiz, mapa, mundo, preferencias, salvar, sinal) {
  const obter = seletor => raiz.querySelector(seletor);
  const unidade = obter('.unidade');
  const barra = obter('.escala');
  const cursor = obter('.cursor');
  const destino = obter('.destino');
  const favoritos = obter('.favoritos');
  const regua = obter('.regua');
  const medir = obter('.medir');
  const vertices = [];
  let previa;
  const posicao = () => ({center:mapa.getCenter().toArray(),zoom:mapa.getZoom()});
  const historico = [posicao()];
  let indice = 0;
  function navegar(passo) {
    mapa.stop();
    indice += passo;
    mapa.jumpTo(historico[indice],{historico:true});
  }
  obter('.voltar').onclick = ()=>navegar(-1);
  obter('.avancar').onclick = ()=>navegar(1);
  function atualizarBotoes() {
    obter('.voltar').disabled = !indice;
    obter('.avancar').disabled = indice === historico.length-1;
  }
  atualizarBotoes();
  mapa.on('moveend', evento=>{
    const camera = posicao();
    if (!evento.historico && JSON.stringify(camera)!==JSON.stringify(historico[indice])) {
      historico.splice(indice+1,Infinity,camera);
      if (historico.length>40) historico.shift();
      indice = historico.length-1;
    }
    atualizarBotoes();
    preferencias.camera = camera;
    salvar();
  });
  destino.onsubmit = e=>{
    e.preventDefault();
    const centro = ['longitude','latitude'].map(nome=>destino.elements[nome].valueAsNumber);
    mapa.easeTo({center:centro});
  };
  const salvos = preferencias.favoritos ??= [];
  function listar() {
    favoritos.replaceChildren();
    salvos.forEach((camera,i)=>{
      const ir = document.createElement('button');
      ir.type = 'button';
      ir.textContent = coordenadas(camera.center);
      ir.onclick = ()=>mapa.easeTo(camera);
      const remover = document.createElement('button');
      remover.type = 'button';
      remover.textContent = '×';
      remover.title = 'Remover '+ir.textContent;
      remover.onclick = ()=>{ salvos.splice(i,1); salvar(); listar(); };
      favoritos.append(ir,remover);
    });
  }
  listar();
  obter('.favoritar').onclick = ()=>{
    const camera = posicao();
    if (!salvos.some(f=>coordenadas(f.center)===coordenadas(camera.center))) salvos.push(camera);
    salvar();
    listar();
  };
  unidade.value = ['mi','ft'].includes(preferencias.unidade) ? preferencias.unidade : mundo.unidade;
  function graduar() {
    const largura = Math.min(120,mapa.getCanvas().clientWidth/3);
    if (!largura) return;
    const y = mapa.getCanvas().clientHeight-18;
    const metros = distancia(mapa.unproject([8,y]).toArray(),mapa.unproject([8+largura,y]).toArray(),mundo.raio);
    if (!(metros>0)) return;
    const {valor,fracao} = escala(metros,unidade.value);
    barra.style.width = largura*fracao+'px';
    barra.textContent = numero(valor)+' '+unidade.value;
  }
  mapa.on('move',graduar);
  mapa.on('resize',graduar);
  graduar();
  mapa.once('load',()=>{
    mapa.addSource('medicao',{type:'geojson',data:{type:'FeatureCollection',features:[]}});
    mapa.addLayer({id:'linha-medida',source:'medicao',type:'line',paint:{'line-color':'#792914','line-width':3,'line-dasharray':[3,1]}});
    mapa.addLayer({id:'vertices-medida',source:'medicao',type:'circle',filter:['==',['geometry-type'],'Point'],
      paint:{'circle-radius':4,'circle-color':'#fff2c6','circle-stroke-color':'#792914','circle-stroke-width':2}});
    medir.disabled = false;
  });
  function desenhar() {
    const linha = previa && vertices.length ? [...vertices,previa] : vertices;
    const features = vertices.map(coordinates=>({type:'Feature',properties:{},geometry:{type:'Point',coordinates}}));
    if (linha.length>1) features.push({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:linha}});
    mapa.getSource('medicao')?.setData({type:'FeatureCollection',features});
    const medida = pontos=>numero(percurso(pontos,mundo.raio)/unidades[unidade.value])+' '+unidade.value;
    obter('.total').textContent = linha.length<2 ? 'Clique na origem e no destino' :
      'Trecho '+medida(linha.slice(-2))+' · Total '+medida(linha);
    obter('.desfazer').disabled = !vertices.length;
  }
  unidade.onchange = ()=>{ preferencias.unidade = unidade.value; salvar(); graduar(); desenhar(); };
  function limpar() { vertices.length = 0; previa = null; desenhar(); }
  medir.onclick = ()=>{
    regua.hidden = !regua.hidden;
    medir.setAttribute('aria-pressed',String(!regua.hidden));
    mapa.getCanvas().style.cursor = regua.hidden ? '' : 'crosshair';
    if (regua.hidden) mapa.doubleClickZoom.enable();
    else mapa.doubleClickZoom.disable();
    limpar();
  };
  obter('.limpar').onclick = limpar;
  obter('.desfazer').onclick = ()=>{ vertices.pop(); previa = null; desenhar(); };
  obter('.fixar').onclick = ()=>{ previa = null; desenhar(); regua.dataset.fixa = 'sim'; };
  mapa.on('mousemove',e=>{
    const ponto = e.lngLat.toArray();
    cursor.textContent = coordenadas(ponto);
    if (regua.hidden || !vertices.length || regua.dataset.fixa) return;
    previa = ponto;
    desenhar();
  });
  raiz.addEventListener('keydown',e=>{
    if (e.key==='Escape' && !regua.hidden) { e.stopPropagation(); medir.click(); }
  },{signal:sinal});
  return ponto=>{
    if (regua.hidden) return false;
    if (regua.dataset.fixa) limpar();
    delete regua.dataset.fixa;
    vertices.push(ponto);
    previa = null;
    desenhar();
    return true;
  };
}
