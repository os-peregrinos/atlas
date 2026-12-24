
const fonte = 'Noto Sans Regular';
const filtro = (tipo) => ['==',['get','tipo'],tipo];
const texto = { 'text-field':['get','nome'], 'text-font':[fonte], 'text-size':13 };
// Zoom a partir do qual os nomes dos pinos da campanha e do grupo aparecem sem passar o mouse.
export const ZOOM_DOS_NOMES = 16;

const sombra=(a,b)=>['interpolate',['exponential',2],['zoom'],14,['literal',[a/6,b/6]],18,['literal',[a*2.7,b*2.7]]];
const tinta='#2b2a1f';

const afastamentoDeRota=['*',['number',['get','faixa'],0],2.4];

// Larguras em pés: a pena engrossa junto com o desenho, e o traço nunca vira borrão de longe.
const pes = largura => ['interpolate',['exponential',2],['zoom'],14,['*',largura,.0859],20,['*',largura,5.5]];
const surgir = (z0,z1,opacidade=1) => ['interpolate',['linear'],['zoom'],z0,0,z1,opacidade];
const tabela = (campo,cores,padrao) => ['match',['get',campo],...Object.entries(cores).flat(),padrao];
const coluna = (tintas,i) => Object.fromEntries(Object.entries(tintas).map(([k,v])=>[k,v[i]]));

// Cada terreno com o seu chão: [preenchimento, margem].
const terrenos = {
  'pasto-baixo':['#d3d6a2','#a3a66f'], 'pasto-alto':['#b3bd78','#737f43'], 'chao-batido':['#e9d6ab','#cdb27f'],
  rio:['#7fb2bf','#35606c'], lago:['#8fbcc2','#3c6670'], mar:['#4d8296','#23424f'],
  brejo:['#bcc99c','#7c8c63'], pantano:['#93a27c','#56643f'], charneca:['#cfcaa3','#9a9268'],
  rocha:['#c9c4b4','#6f6a5e'], areia:['#f0dfaf','#c9ad72'], 'terra-seca':['#d9b78a','#9b7447']
};
// Tintas dos traços de pena: [cor, largura em pés, opacidade].
const tintas = {
  grama:['#6f7340',.7,.75], 'grama-fio':['#858a50',.75,.7], 'grama-alta':['#56632c',.95,.85], junco:['#4a5a33',.85,.9], alagado:['#4f7d80',1,.75],
  gasto:['#b08f62',.8,.6], seixo:['#8a6c48',1.3,.8], pisado:['#b7965f',.9,.6], rodado:['#cdb283',1.1,.8], passo:['#7d6142',1.2,.8],
  'onda-margem':['#2f5a66',.9,.55], 'onda-clara':['#e4f1ee',.9,.7], 'onda-leve':['#e4f1ee',.7,.45], crista:['#dcebea',1,.7], 'poca-margem':['#38534c',.8,.7],
  'urze-flor':['#8c5d7f',1.9,.85], fenda:['#59544a',.8,.8], 'pedra-tinta':['#3f3b33',.75,.85], duna:['#b8935a',.85,.75], 'areia-grao':['#a98450',.85,.6], rachadura:['#7c5631',.9,.85]
};
const manchas = {
  touceira:['#8d9c52',.45], pisada:['#d8bf8c',.6], fundo:['#6a9fab',.5], 'agua-rasa':['#8db7b4',.75], poca:['#5b8580',.9], urze:['#a98a9c',.5],
  'faceta-clara':['#e2decf',.9], 'faceta-escura':['#a39d8d',.9], pedra:['#b9b4a6',1], 'terra-clara':['#e6caa0',.8]
};
const telhados = {palha:'#d3b163',telha:'#b0603f',pedra:'#7d8a94',ardosia:'#72766d',madeira:'#8b6b45'};
const paredes = {madeira:'#7a5532',pedra:'#b3afa3',mista:'#94703f'};
const pinturas = {verde:'#6f8f55',amarelo:'#d6ae45',vermelho:'#a3452f',azul:'#577a96',branco:'#e8e1cd'};
const fiadas = {palha:['#8d6c2a',.55,.75],telha:['#6d2f1b',.45,.6],pedra:['#3f4a53',.5,.7],madeira:['#4c3520',.55,.75]};
const corDoTelhado = ['match',['get','pintura_telhado'],...Object.entries(pinturas).flat(),tabela('cobertura',telhados,'#87583e')];
const barrancos = {terra:['#ab8456','#cda878','#80592f','#4a3018'], rocha:['#a6a195','#cbc6b8','#7c776c','#37332c'], grama:['#9fac69','#b5bf7c','#7c8a4b','#3f4a22']};
const manchasDe = (id,nivel,z) => ({id,type:'fill',source:'vila',minzoom:z,filter:['all',filtro('mancha'),['==',['get','nivel'],nivel]],
  paint:{'fill-color':tabela('tinta',coluna(manchas,0),'#999999'),'fill-opacity':surgir(z,z+1,tabela('tinta',coluna(manchas,1),.6))}});
const tracosDe = (id,nivel,z) => ({id,type:'line',source:'vila',minzoom:z,filter:['all',filtro('traco'),['==',['get','nivel'],nivel]],
  layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':tabela('tinta',coluna(tintas,0),'#6f6c44'),
    'line-width':pes(tabela('tinta',coluna(tintas,1),.8)),'line-opacity':surgir(z,z+1,tabela('tinta',coluna(tintas,2),.7))}});

// Corpos de água fechados que o mundo chama de mar.
const marFechado = ['in','sea',['downcase',['coalesce',['get','nome'],'']]];

export function estiloDeToril(base) {
  const glyphs = base+'fontes/{fontstack}/{range}.pbf';
  return {
    version:8,
    glyphs,
    sources:{
      toril:{type:'geojson',data:base+'superficie.geojson',tolerance:0,maxzoom:13,attribution:'<a href="https://www.geospatial-grimoire.com/worlds/toril/gis/" target="_blank" rel="noopener noreferrer">Toril GIS · Geospatial Grimoire</a> · Fan content não oficial · © Wizards of the Coast LLC'},
      vila:{type:'geojson',maxzoom:20,tolerance:0,data:{type:'FeatureCollection',features:[]}},
      'areas-observadas':{type:'geojson',data:{type:'FeatureCollection',features:[]}},
      lugares:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
      rotas:{type:'geojson',tolerance:0,maxzoom:13,data:{type:'FeatureCollection',features:[]}},
      passos:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
      lacunas:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
      personagens:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
      rastro:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
      pulso:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
      campanha:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
      entidades:{type:'geojson',tolerance:0,maxzoom:22,data:{type:'FeatureCollection',features:[]}},
      medicao:{type:'geojson',data:{type:'FeatureCollection',features:[]}},
    },
    layers:[
      {id:'mar',type:'background',paint:{'background-color':'#345969'}},
      // Ondas da costa: faixas cada vez mais estreitas por baixo da terra, então só a metade do mar aparece.
      ...[[26,'#3d6476'],[22,'#345969'],[16,'#48717f'],[13,'#345969'],[8,'#6b929a'],[5.5,'#3f6675']].map(([largura,cor],i)=>({
        id:'onda-costa-'+(i+1),type:'line',source:'toril',filter:filtro('terra'),minzoom:3.5,layout:{'line-join':'round'},
        paint:{'line-color':cor,'line-width':['interpolate',['linear'],['zoom'],3.5,largura*.2,7,largura*.75,11,largura*1.6],'line-opacity':surgir(3.5,5)}})),
      {id:'terra',type:'fill',source:'toril',filter:filtro('terra'),paint:{'fill-color':'#e6ddbc','fill-outline-color':'#80938a'}},
      {id:'vegetacao',type:'fill',source:'toril',filter:filtro('vegetacao'),minzoom:3,paint:{
        'fill-color':['match',['get','classe'],'Ice Sheet','#f2f0ea','Glacier','#ecf0e8','Sand','#e5c991','Ricefield','#b0a66c','Grassland','#b8be90','Swamp','#a3ac88','Blackened Earth','#827d73','#9bb181'],
        'fill-opacity':.79}},
      {id:'padroes-vegetacao',type:'fill',source:'toril',filter:['all',filtro('vegetacao'),['!',['in',['get','classe'],['literal',['Ice Sheet','Glacier','Blackened Earth']]]]],minzoom:5.5,
        paint:{'fill-pattern':['match',['get','classe'],'Swamp','padrao-pantano',['Marsh','Wetland'],'padrao-brejo','Sand','padrao-areia','Grassland','padrao-campo','Ricefield','padrao-plantio','padrao-floresta'],
          'fill-opacity':['interpolate',['linear'],['zoom'],5.5,0,7,.5,12,.6,14.5,.35]}},
      {id:'relevo-regional',type:'fill',source:'toril',filter:filtro('relevo-regional'),minzoom:5.5,
        paint:{'fill-color':'#9f9159','fill-opacity':['interpolate',['linear'],['zoom'],5.5,0,7,.27,10,.31,12.8,.14,15,0]}},
      {id:'lagos',type:'fill',source:'toril',filter:filtro('lago'),minzoom:3,paint:{'fill-color':['case',marFechado,'#4d8296','#8fbcc2']}},
      // Ondas dentro do lago, paralelas à margem. Os mares fechados ficam mais fundos e com mais linhas.
      ...[[4,.75,false],[9,.5,false],[15,.5,true],[22,.35,true]].map(([recuo,opacidade,soMar],i)=>({id:'ondas-lagos-'+(i+1),type:'line',source:'toril',
        filter:soMar?['all',filtro('lago'),marFechado]:filtro('lago'),minzoom:6,layout:{'line-join':'round'},
        paint:{'line-color':['case',marFechado,'#8fb4bb','#cfe3e0'],'line-width':['interpolate',['linear'],['zoom'],6,.5,12,1.2],
          'line-offset':['interpolate',['linear'],['zoom'],6,recuo*.5,9,recuo,14,recuo*1.8],'line-opacity':surgir(6,7.5,opacidade)}})),
      {id:'margens-lagos',type:'line',source:'toril',filter:filtro('lago'),minzoom:5,layout:{'line-join':'round'},
        paint:{'line-color':'#3c6670','line-width':['interpolate',['linear'],['zoom'],5,.4,9,1.2,14,2.4],'line-opacity':.85}},
      {id:'margens-rios',type:'line',source:'toril',filter:filtro('rio'),minzoom:7,layout:{'line-join':'round','line-cap':'round'},
        paint:{'line-color':'#35606c','line-width':['interpolate',['linear'],['zoom'],7,1.3,9,2.3,14,4.6],'line-opacity':surgir(7,8.5,.8)}},
      {id:'rios',type:'line',source:'toril',filter:filtro('rio'),minzoom:4,paint:{'line-color':'#62979c','line-width':['interpolate',['linear'],['zoom'],4,.55,9,1.4,14,2.7]}},
      {id:'estradas-base',type:'line',source:'toril',filter:filtro('estrada'),minzoom:5,layout:{'line-join':'round','line-cap':'round'},
        paint:{'line-color':'#9c7b59','line-width':['interpolate',['linear'],['zoom'],5,.4,8,1.15,14,2.4],'line-opacity':.8}},
      {id:'estradas-aproximacao',type:'line',source:'toril',filter:filtro('aproximacao'),minzoom:5,maxzoom:15.1,
        paint:{'line-color':'#9c7b59','line-width':['interpolate',['linear'],['zoom'],5,.4,8,1.15,14,2.4],'line-opacity':['interpolate',['linear'],['zoom'],12,.8,14.2,.55,15.1,0]}},
      {id:'clareiras-vila',type:'fill',source:'vila',filter:filtro('clareira'),minzoom:14,
        paint:{'fill-color':'#cec39f','fill-opacity':['interpolate',['linear'],['zoom'],14,0,16,.55]}},
      {id:'terrenos-vila',type:'fill',source:'vila',filter:filtro('terreno'),minzoom:13.5,
        paint:{'fill-color':tabela('material',coluna(terrenos,0),'#d3d6a2'),'fill-opacity':surgir(13.5,15,.92)}},
      {id:'margens-terrenos-vila',type:'line',source:'vila',filter:filtro('terreno'),minzoom:14.2,layout:{'line-join':'round'},
        paint:{'line-color':tabela('material',coluna(terrenos,1),'#a3a66f'),
          'line-width':pes(['match',['get','material'],['rio','lago','mar'],1.8,['rocha','pantano'],1.3,.9]),
          'line-opacity':surgir(14.2,15.4,['match',['get','material'],['rio','lago','mar','rocha'],.95,'chao-batido',.25,.6])}},
      {id:'chao-mata-vila',type:'fill',source:'vila',filter:filtro('chao-mata'),minzoom:13.5,
        paint:{'fill-color':['match',['get','material'],'floresta','#6d7d52','#b9c08a'],'fill-opacity':surgir(13.5,15,['match',['get','material'],'floresta',.9,.6])}},
      {id:'colinas-vila',type:'fill',source:'vila',filter:filtro('colina'),minzoom:14,
        paint:{'fill-color':['match',['get','material'],'grama','#a7b26a','rocha','#c3ab72','#b1ad79'],
          'fill-opacity':['interpolate',['linear'],['zoom'],14,0,16,['match',['get','material'],'grama',.5,'rocha',.75,.32]]}},
      {id:'topo-colinas-vila',type:'fill',source:'vila',filter:filtro('topo-colina'),minzoom:14,
        paint:{'fill-color':['match',['get','material'],'grama','#dfe0ae','rocha','#e3d2a2','#e6dfb8'],'fill-opacity':['interpolate',['linear'],['zoom'],14,0,16,['match',['get','nivel'],2,.5,.38]]}},
      {id:'relevo-vila',type:'line',source:'vila',filter:filtro('relevo'),minzoom:14,
        layout:{'line-cap':'butt','line-join':'round'},
        paint:{'line-color':['match',['get','material'],'grama','#66703a','rocha','#5a4526','#5d4b30'],'line-width':['interpolate',['linear'],['zoom'],14,.4,17,.9,18.5,1.3],
          'line-opacity':['interpolate',['linear'],['zoom'],14,0,15.5,.62],'line-dasharray':[5,1.6,1.2,1.6,2.6,1.6]}},
      {id:'bordas-colinas-vila',type:'line',source:'vila',filter:filtro('borda-colina'),minzoom:14,
        layout:{'line-cap':'butt','line-join':'round'},
        paint:{'line-color':['match',['get','material'],'grama','#4c5528','rocha','#3a2d1b','#4a3b25'],'line-width':['interpolate',['linear'],['zoom'],14,.5,17,1.2,18.5,1.7],
          'line-opacity':['interpolate',['linear'],['zoom'],14,0,15.5,.8],'line-dasharray':[7,1.4,1.6,1.4]}},
      {id:'hachuras-colinas-vila',type:'line',source:'vila',filter:filtro('hachura-colina'),minzoom:15.2,
        layout:{'line-cap':'round'},paint:{'line-color':['match',['get','material'],'grama','#4c5528','rocha','#2e2416','#4a3b25'],
          'line-width':['interpolate',['linear'],['zoom'],15.2,.4,18,['match',['get','material'],'rocha',1.7,1.2]],
          'line-opacity':['interpolate',['linear'],['zoom'],15.2,0,16.2,.85]}},
      manchasDe('manchas-vila','chao',14.8),
      tracosDe('tracos-vila','chao',15),
      {id:'grama-vila',type:'line',source:'vila',filter:filtro('grama'),minzoom:15.8,
        layout:{'line-cap':'round','line-join':'miter'},paint:{'line-color':'#6f6c44','line-width':['interpolate',['linear'],['zoom'],15.8,.4,18,.9],
          'line-opacity':['interpolate',['linear'],['zoom'],15.8,0,16.8,.7]}},
      {id:'taludes-vila',type:'line',source:'vila',filter:filtro('talude'),minzoom:15.1,
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#4a3b25','line-width':['interpolate',['linear'],['zoom'],15.1,.7,18,1.6],'line-opacity':.85}},
      {id:'lavouras-vila',type:'fill',source:'vila',filter:filtro('lavoura'),minzoom:14.1,
        paint:{'fill-color':['match',['get','material'],'vazia','#c09a6b','plantada','#d2bd86','#cdb381'],
          'fill-opacity':['interpolate',['linear'],['zoom'],14.1,0,15.8,['match',['get','material'],['vazia','plantada'],.92,.77]]}},
      {id:'sulcos-vila',type:'line',source:'vila',filter:['all',filtro('sulco'),['!',['has','material']]],minzoom:15.1,
        layout:{'line-cap':'butt'},paint:{'line-color':['match',['get','tom'],1,'#6e5a2e','#86663f'],'line-width':['interpolate',['linear'],['zoom'],15.1,.25,18,['match',['get','tom'],1,1.1,.75]],
          'line-opacity':['interpolate',['linear'],['zoom'],15.1,0,16.4,['match',['get','tom'],1,.75,.5]]}},
      {id:'leiras-vila',type:'line',source:'vila',filter:['all',filtro('sulco'),['has','material']],minzoom:15,
        paint:{'line-color':['match',['get','material'],'vazia',['match',['get','tom'],1,'#7a5430','#8f6a41'],'#9c7c47'],
          'line-width':pes(['match',['get','material'],'vazia',1.3,1]),'line-opacity':surgir(15,16.2,['match',['get','material'],'vazia',.85,.6])}},
      // As plantas são pontos redondos sobre a leira: de perto, pés separados; de longe, uma fileira verde.
      {id:'sombra-plantas-vila',type:'line',source:'vila',filter:filtro('planta'),minzoom:15,layout:{'line-cap':'round'},
        paint:{'line-color':'#4d5a28','line-width':pes(3.4),'line-dasharray':[.01,1.6],'line-opacity':surgir(15,16,.75)}},
      {id:'plantas-vila',type:'line',source:'vila',filter:filtro('planta'),minzoom:15,layout:{'line-cap':'round'},
        paint:{'line-color':['match',['get','tom'],1,'#7f9648','#93a552'],'line-width':pes(2.4),'line-dasharray':[.01,2.267],'line-opacity':surgir(15,16,1)}},
      {id:'divisas-lavouras-vila',type:'line',source:'vila',filter:filtro('divisa-lavoura'),minzoom:14.8,
        layout:{'line-cap':'round'},paint:{'line-color':'#5b4630','line-width':['interpolate',['linear'],['zoom'],14.8,.4,18,1.4],
          'line-opacity':['interpolate',['linear'],['zoom'],14.8,0,16,.8]}},
      {id:'tinta-mata-vila',type:'line',source:'vila',filter:filtro('mata'),minzoom:14.4,
        layout:{'line-join':'round'},paint:{'line-color':tinta,'line-width':['interpolate',['linear'],['zoom'],14.4,.4,18,2.8],
          'line-opacity':['interpolate',['linear'],['zoom'],14.4,0,15.8,.95]}},
      {id:'mata-vila',type:'fill',source:'vila',filter:filtro('mata'),minzoom:14.4,
        paint:{'fill-color':'#526240','fill-opacity':['interpolate',['linear'],['zoom'],14.4,0,15.8,1]}},
      {id:'sombra-copas-vila',type:'fill',source:'vila',filter:filtro('copa'),minzoom:14.4,
        paint:{'fill-color':'#35361f','fill-translate':sombra(3,4.5),'fill-opacity':['interpolate',['linear'],['zoom'],14.4,0,15.8,['case',['get','bosque'],.16,.4]]}},
      {id:'tinta-copas-vila',type:'line',source:'vila',filter:filtro('copa'),minzoom:14.4,
        layout:{'line-join':'round'},paint:{'line-color':tinta,'line-width':['interpolate',['linear'],['zoom'],14.4,.3,18,2.6],
          'line-opacity':['interpolate',['linear'],['zoom'],14.4,0,15.8,['case',['get','bosque'],.3,.9]]}},
      {id:'copas-vila',type:'fill',source:'vila',filter:filtro('copa'),minzoom:14.4,
        paint:{'fill-color':'#5e7047','fill-opacity':['interpolate',['linear'],['zoom'],14.4,0,15.8,1]}},
      {id:'luz-copas-vila',type:'fill',source:'vila',filter:filtro('luz-copa'),minzoom:15.4,
        paint:{'fill-color':'#9eae72','fill-opacity':['interpolate',['linear'],['zoom'],15.4,0,17,['case',['get','bosque'],.38,.67]]}},
      {id:'sombra-barrancos-vila',type:'line',source:'vila',filter:['all',filtro('borda-barranco'),['==',['get','tom'],0]],minzoom:14.6,
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#2f2a1a','line-width':pes(6),'line-opacity':surgir(14.6,15.6,.18)}},
      {id:'barrancos-vila',type:'fill',source:'vila',filter:filtro('barranco'),minzoom:14.2,
        paint:{'fill-color':tabela('material',coluna(barrancos,0),'#ab8456'),'fill-opacity':surgir(14.2,15.2,['match',['get','material'],'grama',.75,1])}},
      {id:'facetas-barrancos-vila',type:'fill',source:'vila',filter:filtro('faceta-barranco'),minzoom:14.8,
        paint:{'fill-color':['case',['==',['get','tom'],1],tabela('material',coluna(barrancos,1),'#cda878'),tabela('material',coluna(barrancos,2),'#80592f')],'fill-opacity':surgir(14.8,15.8,.85)}},
      {id:'hachuras-barrancos-vila',type:'line',source:'vila',filter:filtro('hachura-barranco'),minzoom:14.8,
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':tabela('material',coluna(barrancos,3),'#4a3018'),'line-width':pes(.8),'line-opacity':surgir(14.8,15.8,.85)}},
      {id:'bordas-barrancos-vila',type:'line',source:'vila',filter:filtro('borda-barranco'),minzoom:14.2,
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':tabela('material',coluna(barrancos,3),'#4a3018'),
          'line-width':pes(['case',['==',['get','tom'],1],['match',['get','material'],'grama',1,1.8],['match',['get','material'],'grama',.01,1]]),
          'line-opacity':surgir(14.2,15.2,['case',['all',['==',['get','material'],'grama'],['==',['get','tom'],0]],0,.95])}},
      manchasDe('manchas-barrancos-vila','barranco',15),
      tracosDe('tracos-barrancos-vila','barranco',15),
      {id:'hachuras-taludes-vila',type:'line',source:'vila',filter:filtro('hachura-talude'),minzoom:15.6,
        layout:{'line-cap':'round'},paint:{'line-color':'#5d4b30','line-opacity':.75,'line-width':['interpolate',['linear'],['zoom'],15.6,.5,18,1.1]}},
      {id:'lagoas-vila',type:'fill',source:'vila',filter:filtro('lagoa'),minzoom:14.4,
        paint:{'fill-color':'#92b5ae','fill-outline-color':'#627f75','fill-opacity':['interpolate',['linear'],['zoom'],14.4,0,16,.94]}},
      {id:'ligacoes-viarias-vila',type:'line',source:'vila',filter:filtro('ligacao-vila'),minzoom:5,
        layout:{'line-cap':'round','line-join':'round'},
        paint:{'line-color':'#9c7b59','line-width':['interpolate',['linear'],['zoom'],5,.4,8,1.15,14,2.4],'line-opacity':.8}},
      {id:'estradas-vila',type:'line',source:'vila',filter:filtro('estrada'),minzoom:5,
        layout:{'line-cap':'round','line-join':'round'},
        paint:{'line-color':'#9c7b59','line-width':['interpolate',['linear'],['zoom'],5,.4,8,1.15,14,2.4],
          'line-opacity':['interpolate',['linear'],['zoom'],14.75,.8,15.8,['case',['==',['get','temMargens'],true],0,.8]]}},
      {id:'trilhas-vila',type:'line',source:'vila',filter:filtro('trilha'),minzoom:5,
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#9c7b59',
          'line-width':['interpolate',['linear'],['zoom'],5,.4,8,1.15,14,2.4],
          'line-opacity':['interpolate',['linear'],['zoom'],14.75,['case',['==',['get','viaRegional'],true],.8,0],15.8,['case',['==',['get','temMargens'],true],0,.8]]}},
      // Pátio = chão gasto, da mesma cor e tinta da estrada, como nos mapas de Mike Schley (Saltmarsh, Scardale, Conch):
      // a tinta do pátio vem antes da faixa (a estrada a cobre onde entra) e o preenchimento vem depois da tinta das vias
      // (apaga as bordas da estrada por dentro), então estrada e pátio viram um chão só.
      {id:'tinta-patios-vila',type:'line',source:'vila',filter:filtro('patio'),minzoom:15.2,
        layout:{'line-join':'round'},paint:{'line-color':'#7d6142','line-width':['interpolate',['linear'],['zoom'],15.2,.6,18,2.4],
          'line-opacity':['interpolate',['linear'],['zoom'],15.2,0,16.3,.8]}},
      // Tinta das vias por baixo e com o dobro da largura: o preenchimento creme cobre a metade de dentro, e onde duas
      // faixas se encontram (estradinha na estrada, um pedaço no seguinte) o creme apaga a tinta e as vias se fundem.
      {id:'tinta-vias-vila',type:'line',source:'vila',minzoom:15.2,
        filter:['in',['get','tipo'],['literal',['faixa-estrada','faixa-caminho']]],
        layout:{'line-join':'round'},paint:{'line-color':'#7d6142','line-width':['interpolate',['linear'],['zoom'],15.2,.6,18,2.4],
          'line-opacity':['interpolate',['linear'],['zoom'],15.2,0,16.3,.8]}},
      {id:'margens-viarias-vila',type:'fill',source:'vila',minzoom:14.75,
        filter:['in',['get','tipo'],['literal',['faixa-estrada','faixa-caminho']]],
        paint:{'fill-color':'#faefd4','fill-opacity':['interpolate',['linear'],['zoom'],14.75,0,15.8,1]}},
      {id:'margens-trilhas-vila',type:'fill',source:'vila',minzoom:14.75,filter:filtro('faixa-trilha'),
        paint:{'fill-color':'#efdfb8','fill-opacity':surgir(14.75,15.8,.8)}},
      tracosDe('tracos-vias-vila','via',15.2),
      {id:'vila-referencia-destaque',type:'line',source:'vila',filter:['==',['get','ref'],''],
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#745222','line-width':4.5,'line-opacity':.85}},
      {id:'patios-vila',type:'fill',source:'vila',filter:filtro('patio'),minzoom:14.75,
        paint:{'fill-color':'#faefd4','fill-opacity':['interpolate',['linear'],['zoom'],14.75,0,15.8,1]}},
      tracosDe('tracos-patios-vila','patio',15.4),
      {id:'tinta-areas-vila',type:'line',source:'vila',minzoom:14.6,
        filter:['in',['get','tipo'],['literal',['lavoura','lagoa']]],
        layout:{'line-join':'round'},paint:{'line-color':'#5b4a33','line-width':['interpolate',['linear'],['zoom'],14.6,.25,18,1],
          'line-opacity':['interpolate',['linear'],['zoom'],14.6,0,16,.55]}},
      {id:'cercas-vila',type:'line',source:'vila',filter:filtro('cerca'),minzoom:15.8,
        layout:{'line-join':'miter','line-cap':'butt'},paint:{'line-color':'#685746',
          'line-width':['interpolate',['linear'],['zoom'],15.8,.65,18,1.8,20,4.5]}},
      {id:'mouroes-fincados-vila',type:'fill',source:'vila',filter:filtro('mourao'),minzoom:16,
        paint:{'fill-color':'#5b412a','fill-outline-color':'#2b2119','fill-opacity':surgir(16,16.8,1)}},
      {id:'tinta-muros-vila',type:'line',source:'vila',filter:filtro('muro'),minzoom:14.8,
        layout:{'line-join':'miter','line-cap':'square'},paint:{'line-color':'#37332c','line-width':pes(5),'line-opacity':surgir(14.8,15.6,1)}},
      {id:'muros-vila',type:'line',source:'vila',filter:filtro('muro'),minzoom:14.8,
        layout:{'line-join':'miter','line-cap':'square'},paint:{'line-color':'#bab5a8','line-width':pes(3.6),'line-opacity':surgir(14.8,15.6,1)}},
      {id:'juntas-muros-vila',type:'line',source:'vila',filter:filtro('junta-muro'),minzoom:15.6,
        layout:{'line-cap':'butt'},paint:{'line-color':'#57524a','line-width':pes(.6),'line-opacity':surgir(15.6,16.4,.9)}},
      {id:'mouroes-vila',type:'line',source:'vila',filter:['all',filtro('cerca'),['!',['has','comMouroes']]],minzoom:16.6,
        layout:{'line-cap':'butt'},paint:{'line-color':'#4a3a2b','line-width':['interpolate',['linear'],['zoom'],16.6,1.6,18.5,4.2],
          'line-dasharray':[.55,5.5],'line-opacity':['interpolate',['linear'],['zoom'],16.6,0,17.3,1]}},
      {id:'carrocas-vila',type:'fill',source:'vila',filter:filtro('carroca-coberta'),minzoom:16.5,
        paint:{'fill-color':'#8c826c','fill-outline-color':'#635b4b','fill-opacity':.9}},
      {id:'relevo-avistado',type:'line',source:'areas-observadas',filter:filtro('relevo_suave'),minzoom:12,
        layout:{'line-cap':'round','line-join':'round'},
        paint:{'line-color':'#8a7a52','line-width':['interpolate',['linear'],['zoom'],12,.65,16,1.35,20,1.65],
          'line-opacity':['interpolate',['linear'],['zoom'],12,0,13.1,.62,16,.76] }},
      {id:'ravina-croqui',type:'fill',source:'areas-observadas',filter:filtro('ravina'),minzoom:16.8,
        paint:{'fill-color':'#b9ad88','fill-opacity':['interpolate',['linear'],['zoom'],16.8,0,18.4,.57]}},
      {id:'borda-croqui',type:'line',source:'areas-observadas',filter:filtro('borda'),minzoom:17.3,
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#85735a','line-opacity':.65,'line-width':['interpolate',['linear'],['zoom'],17.3,.55,20,1.35]}},
      {id:'brejo-croqui',type:'fill',source:'areas-observadas',filter:filtro('brejo'),minzoom:17.3,
        paint:{'fill-color':'#96ab89','fill-outline-color':'#677f65','fill-opacity':.85}},
      {id:'escoamento-croqui',type:'line',source:'areas-observadas',filter:filtro('escoamento'),minzoom:17.8,
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#688e94','line-width':['interpolate',['linear'],['zoom'],17.8,.65,20,2.1]}},
      {id:'rocha-croqui',type:'line',source:'areas-observadas',filter:filtro('rocha'),minzoom:17.5,
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#756b5a','line-width':['interpolate',['linear'],['zoom'],17.5,1.3,20,4]}},
      {id:'boca-croqui',type:'line',source:'areas-observadas',filter:filtro('boca'),minzoom:18.65,
        layout:{'line-cap':'butt'},paint:{'line-color':'#29251f','line-width':['interpolate',['linear'],['zoom'],18.65,2,20,4]}},
      {id:'rotas-referencia',type:'line',source:'rotas',filter:['==',['get','classe'],'via_de_referencia'],
        layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':['coalesce',['get','cor'],'#805b3d'],'line-offset':afastamentoDeRota,'line-opacity':.7,'line-width':['case',['==',['get','ladoALado'],true],2,3.5],'line-dasharray':[5,2]}},
      // Rastros: sombra escura, halo de pergaminho e o traço na cor do personagem, todos engrossando com o zoom. As
      // cores são tons intermediários, e o par sombra-halo as separa de qualquer fundo (estrada, mata, água ou vila).
      {id:'rotas-sombra',type:'line',source:'rotas',filter:['==',['get','classe'],'registrada'],
        layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#2b2a1f','line-opacity':.38,'line-blur':1.2,'line-offset':afastamentoDaRota,'line-width':larguraDaRota(4.6)}},
      {id:'rotas-contorno',type:'line',source:'rotas',filter:['==',['get','classe'],'registrada'],
        layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#f4ead0','line-opacity':.9,'line-offset':afastamentoDaRota,'line-width':larguraDaRota(2.4)}},
      {id:'rotas-jogadas',type:'line',source:'rotas',filter:['all',['==',['get','classe'],'registrada'],['!',['in',['get','tipoVia'],['literal',['trilha','fora_de_via']]]]],
        layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':['coalesce',['get','cor'],'#805b3d'],'line-offset':afastamentoDaRota,'line-width':larguraDaRota(0)}},
      {id:'rotas-trilhas',type:'line',source:'rotas',filter:['all',['==',['get','classe'],'registrada'],['==',['get','tipoVia'],'trilha']],
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['coalesce',['get','cor'],'#805b3d'],'line-offset':afastamentoDaRota,'line-width':larguraDaRota(0),'line-dasharray':[2.2,1.1]}},
      {id:'rotas-fora-de-via',type:'line',source:'rotas',filter:['all',['==',['get','classe'],'registrada'],['==',['get','tipoVia'],'fora_de_via']],
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':['coalesce',['get','cor'],'#805b3d'],'line-offset':afastamentoDaRota,'line-width':larguraDaRota(0),'line-dasharray':[.1,1.5]}},
      {id:'rotas-reconstruidas',type:'line',source:'rotas',filter:['==',['get','classe'],'reconstruida'],
        layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':['coalesce',['get','cor'],'#805b3d'],'line-offset':afastamentoDaRota,'line-opacity':.85,'line-width':larguraDaRota(0),'line-dasharray':[1.2,1.6]}},
      {id:'sombra-edificios-vila',type:'fill',source:'vila',filter:filtro('edificacao'),minzoom:14.7,
        paint:{'fill-color':'#3d3022','fill-translate':sombra(2.4,3.3),
          'fill-opacity':['interpolate',['linear'],['zoom'],14.7,0,16,.3]}},
      {id:'silhuetas-vila',type:'fill',source:'vila',filter:filtro('edificacao'),minzoom:14.7,
        paint:{'fill-color':['case',['has','parede'],['match',['get','pintura_parede'],...Object.entries(pinturas).flat(),tabela('parede',paredes,'#7a5532')],corDoTelhado],'fill-outline-color':'#524a3a','fill-opacity':['interpolate',['linear'],['zoom'],14.7,0,15.3,.91,16.3,.96]}},
      {id:'juntas-paredes-vila',type:'line',source:'vila',filter:filtro('junta-parede'),minzoom:16,
        paint:{'line-color':['match',['get','parede'],'pedra','#5c574d','#432c17'],'line-width':pes(.5),'line-opacity':surgir(16,16.8,.85)}},
      {id:'telhados-vila',type:'fill',source:'vila',filter:filtro('telhado'),minzoom:14.7,
        paint:{'fill-color':corDoTelhado,'fill-opacity':surgir(14.7,15.3,1)}},
      {id:'aguas-sombra-vila',type:'fill',source:'vila',filter:filtro('agua-sombra'),minzoom:15.3,
        paint:{'fill-color':'#1e150d','fill-opacity':['interpolate',['linear'],['zoom'],15.3,0,16.3,.28]}},
      {id:'fiadas-vila',type:'line',source:'vila',filter:filtro('fiada'),minzoom:15.6,
        paint:{'line-color':tabela('cobertura',coluna(fiadas,0),'#4c3520'),'line-width':pes(tabela('cobertura',coluna(fiadas,1),.5)),
          'line-opacity':surgir(15.6,16.6,tabela('cobertura',coluna(fiadas,2),.6))}},
      {id:'tinta-telhados-vila',type:'line',source:'vila',filter:filtro('telhado'),minzoom:15.2,
        layout:{'line-join':'miter'},paint:{'line-color':tinta,'line-width':pes(.8),'line-opacity':surgir(15.2,16,.9)}},
      {id:'cantos-paredes-vila',type:'fill',source:'vila',filter:filtro('canto-parede'),minzoom:15.6,
        paint:{'fill-color':['match',['get','parede'],'pedra','#c4c0b4','#5b3c20'],'fill-outline-color':tinta,'fill-opacity':surgir(15.6,16.4,1)}},
      {id:'tinta-edificios-vila',type:'line',source:'vila',filter:filtro('edificacao'),minzoom:14.7,
        layout:{'line-join':'miter'},paint:{'line-color':tinta,'line-width':['interpolate',['linear'],['zoom'],14.7,.4,18,1.9],
          'line-opacity':['interpolate',['linear'],['zoom'],14.7,0,15.5,.95]}},
      {id:'cumeeiras-vila',type:'line',source:'vila',filter:filtro('cumeeira'),minzoom:16.5,
        layout:{'line-cap':'round'},paint:{'line-color':'#633c2c','line-width':1,'line-opacity':.72}},
      {id:'contorno-local-em-foco',type:'line',source:'vila',filter:['==',['get','numero'],0],minzoom:15.1,
        paint:{'line-color':'#643d17','line-width':2}},
      {id:'agua-vila',type:'line',source:'vila',filter:filtro('rio'),minzoom:15,paint:{'line-color':'#76a1a6','line-width':3}},
      {id:'referencia-destaque',type:'line',source:'toril',filter:['==',['get','ref'],''],
        layout:{'line-cap':'round','line-join':'round'},paint:{'line-color':'#745222','line-width':4.5,'line-opacity':.85}},
      {id:'referencias-nomes',type:'symbol',source:'toril',minzoom:7,filter:['all',['has','ref'],['in',['get','tipo'],['literal',['rio','estrada']]]],
        layout:{...texto,'symbol-placement':'line','symbol-spacing':260,'text-size':12},paint:{
          'text-color':['match',['get','tipo'],'rio','#315b68','#5d4129'],'text-halo-color':'#f5ebca','text-halo-width':1.7}},
      {id:'regioes',type:'symbol',source:'toril',filter:filtro('regiao'),minzoom:2,maxzoom:8,
        layout:{...texto,'text-font':[fonte],'text-size':14,'text-letter-spacing':.19,'text-transform':'uppercase','text-max-width':12},
        paint:{'text-color':'#496052','text-halo-color':'#e9e0c2','text-halo-width':1.25}},
      {id:'nomes-relevo',type:'symbol',source:'toril',filter:filtro('rotulo-relevo'),minzoom:6,maxzoom:13,
        layout:{...texto,'text-size':14,'text-letter-spacing':.06,'text-max-width':10,'text-allow-overlap':true},
        paint:{'text-color':'#5e4d2c','text-halo-color':'#fff4d2','text-halo-width':1.8}},
      {id:'cidades-pontos',type:'circle',source:'toril',minzoom:4,filter:['all',filtro('cidade'),['==',['get','campanha'],'']],
        paint:{'circle-radius':['interpolate',['linear'],['zoom'],4,1.4,8,2.4,13,3.4],'circle-color':'#53432e','circle-opacity':.82}},
      {id:'cidades-nomes',type:'symbol',source:'toril',minzoom:5,
        filter:['all',filtro('cidade'),['==',['get','campanha'],'']],
        layout:{...texto,'text-font':[fonte],'text-size':['interpolate',['linear'],['zoom'],5,10,10,13,16,15],'symbol-sort-key':['get','importancia'],
          'text-variable-anchor':['top','bottom','right','left'],'text-radial-offset':.65},
        paint:{'text-color':'#3a3023','text-halo-color':'#f2e8ce','text-halo-width':1.5}},
      {id:'ruas-nomes',type:'symbol',source:'vila',filter:filtro('rotulo'),minzoom:16,
        layout:{...texto,'text-font':[fonte]},paint:{'text-color':'#695940','text-halo-color':'#e9ddc2','text-halo-width':1.4}},
      {id:'passos-pontos',type:'circle',source:'passos',paint:{
        'circle-color':['coalesce',['get','cor'],'#805b3d'],'circle-radius':4,'circle-stroke-color':'#53432e','circle-stroke-width':1.6}},
      {id:'passos-nomes',type:'symbol',source:'passos',minzoom:8,filter:['==',['get','rotulo'],true],
        layout:{...texto,'text-font':[fonte],'text-variable-anchor':['top','bottom','right','left'],'text-radial-offset':.8},
        paint:{'text-color':'#443420','text-halo-color':'#fff1c6','text-halo-width':1.5}},
      {id:'lacunas-pontos',type:'circle',source:'lacunas',minzoom:5,paint:{
        'circle-color':'#fbf3dd','circle-radius':['interpolate',['linear'],['zoom'],5,5,11,7],
        'circle-stroke-color':['coalesce',['get','cor'],'#805b3d'],'circle-stroke-width':2.5}},
      {id:'lacunas-sinais',type:'symbol',source:'lacunas',minzoom:7,
        layout:{'text-field':'?','text-font':[fonte],'text-size':12,'text-allow-overlap':true},
        paint:{'text-color':'#60452d'}},
      {id:'area-observada',type:'line',source:'areas-observadas',filter:['!',['has','tipo']],minzoom:13,paint:{'line-color':['case',['==',['get','perfil'],true],'#865733','#456c79'],'line-width':2,'line-opacity':.7,'line-dasharray':[2,2]}},
      {id:'cavernas',type:'symbol',source:'lugares',minzoom:12,filter:['==',['get','simbolo'],'entrada_de_caverna'],layout:{'icon-image':'observacao-caverna','icon-allow-overlap':true},
        paint:{'icon-opacity':['interpolate',['linear'],['zoom'],18.7,1,19.45,['case',['==',['get','temExterior'],true],0,1]]}},
      {id:'monolitos',type:'symbol',source:'lugares',minzoom:5,filter:['==',['get','simbolo'],'monolito'],
        layout:{'icon-image':'observacao-monolito','icon-anchor':'bottom','icon-offset':[0,3],'icon-allow-overlap':true,
          'icon-size':['interpolate',['linear'],['zoom'],5,.72,14,1.15,18,1.45]}},
      // Pinos da campanha por distância: de longe só a região e o grupo; de perto os lugares, com os de capítulos
      // passados esmaecidos (lugaresNoTempo, em descobertas.js) e os ainda não pisados fora do mapa (escondido).
      {id:'marcos',type:'circle',source:'lugares',minzoom:5,filter:['all',['==',['get','local'],false],['!=',['get','semAlfinete'],true],['!=',['get','escondido'],true]],paint:{'circle-color':['case',['==',['get','observacao'],true],'#456c79','#86652b'],'circle-stroke-width':2,'circle-stroke-color':'#fcf4dc','circle-radius':5.5,
        'circle-opacity':opacidadeDosPinos,'circle-stroke-opacity':opacidadeDosPinos}},
      {id:'marcos-nomes',type:'symbol',source:'lugares',minzoom:5,filter:['all',['==',['get','local'],false],['!=',['get','escondido'],true]],
        layout:{...texto,'text-font':[fonte],'text-variable-anchor':['top','bottom','right','left'],'text-radial-offset':1,'symbol-sort-key':0,
          // Os pinos da campanha só mostram o nome de perto (ou sob o mouse); os de Toril, sempre.
          'text-field':['step',['zoom'],['case',['==',['get','campanha'],true],'',['coalesce',['get','rotulo'],['get','nome']]],ZOOM_DOS_NOMES,['coalesce',['get','rotulo'],['get','nome']]]},
        paint:{'text-color':'#3d2e1a','text-halo-color':'#fff1c6','text-halo-width':1.6,'text-opacity':opacidadeDosPinos}},
      {id:'pontos-vila',type:'circle',source:'lugares',minzoom:15.3,filter:['==',['get','local'],true],paint:{'circle-color':['match',['get','marcador'],'area_aberta','#738358','#784c32'],'circle-radius':['interpolate',['linear'],['zoom'],15.3,2,18,3.5],'circle-stroke-color':'#fff5d8','circle-stroke-width':1.5}},
      {id:'nomes-vila',type:'symbol',source:'lugares',minzoom:16.25,filter:['==',['get','local'],true],layout:{...texto,'text-font':[fonte],'text-variable-anchor':['top','right','bottom','left'],'text-radial-offset':.8,'text-size':['interpolate',['linear'],['zoom'],16.25,11,18,13]},paint:{'text-color':'#4c301f','text-halo-color':'#fff2d7','text-halo-width':1.3}},
      // Pinos dos personagens (pinos.js): anel escuro e borda clara para qualquer cor aparecer; o pino do grupo é
      // maior e mostra quantos estão juntos; quem caiu fica esmaecido, com a cruz no nome.
      // Rastro curto (os últimos minutos de cada personagem, cada vez mais forte) e o pulso do lugar de um acontecimento.
      {id:'rastro-curto',type:'line',source:'rastro',minzoom:6,layout:{'line-cap':'round','line-join':'round'},
        paint:{'line-color':['get','cor'],'line-opacity':['get','alfa'],'line-width':['interpolate',['linear'],['zoom'],8,2.5,16,6]}},
      {id:'pulso-cena',type:'circle',source:'pulso',minzoom:6,
        paint:{'circle-radius':['get','r'],'circle-color':'rgba(0,0,0,0)','circle-stroke-color':'#fff4d3','circle-stroke-width':3,'circle-stroke-opacity':['get','alfa']}},
      {id:'grupo-halo',type:'circle',source:'personagens',minzoom:6,
        paint:{'circle-color':'#2b2a1f','circle-opacity':['case',['==',['get','morto'],true],.45,.8],'circle-blur':.15,
          'circle-radius':['interpolate',['linear'],['zoom'],6,['case',['has','grupo'],10,6],11,['case',['has','grupo'],13.5,9.5],17,['case',['has','grupo'],14.5,10.5]]}},
      {id:'grupo-pontos',type:'circle',source:'personagens',minzoom:6,
        paint:{'circle-color':['coalesce',['get','cor'],'#805b3d'],'circle-opacity':['case',['==',['get','morto'],true],.55,1],
          'circle-radius':['interpolate',['linear'],['zoom'],6,['case',['has','grupo'],8,4],11,['case',['has','grupo'],11,7],17,['case',['has','grupo'],12,8]],'circle-stroke-color':'#fff4d3','circle-stroke-width':2}},
      {id:'grupo-contagem',type:'symbol',source:'personagens',minzoom:6,filter:['has','grupo'],
        layout:{'text-field':['to-string',['get','grupo']],'text-font':[fonte],'text-size':12,'text-allow-overlap':true,'text-ignore-placement':true},
        paint:{'text-color':'#3a261b'}},
      {id:'grupo-nomes',type:'symbol',source:'personagens',minzoom:9,
        // O pino do grupo mostra só quantos estão juntos; os nomes ficam nos retratos e aparecem de perto.
        layout:{...texto,'text-field':['step',['zoom'],['case',['has','grupo'],'',['get','nome']],ZOOM_DOS_NOMES,['get','nome']],'text-font':[fonte],'text-variable-anchor':['top','bottom','right','left'],'text-radial-offset':['case',['has','grupo'],1.5,1.1],'symbol-sort-key':-4},
        paint:{'text-color':['case',['==',['get','morto'],true],'#5d5148','#3a261b'],'text-halo-color':'#fff4d3','text-halo-width':1.8}},
      {id:'locais-campanha',source:'campanha',type:'circle',
        paint:{'circle-radius':['interpolate',['linear'],['zoom'],2,3,9,6],'circle-color':'#953d24','circle-stroke-color':'#fff2cb','circle-stroke-width':2}},
      {id:'entidades-fill',type:'fill',source:'entidades',filter:['==',['geometry-type'],'Polygon'],
        paint:{'fill-color':['match',['get','tipo'],['lago','rio','lagoa','riacho'],'#76a1a6',['bosque','floresta','vegetacao'],'#88a273',['caverna','cripta','masmorra'],'#afa28e',['edificacao','casa','templo','torre'],'#b67f5d','#c9ae80'],'fill-opacity':0.75,'fill-outline-color':'#493f36'}},
      {id:'entidades-line',type:'line',source:'entidades',filter:['==',['geometry-type'],'LineString'],
        paint:{'line-color':['match',['get','tipo'],['rio','riacho'],'#62979c',['estrada','trilha'],'#aa825c','janela','#9ec9cd','porta','#955833','#503d31'],'line-width':['interpolate',['linear'],['zoom'],12,1,21,4]}},
      {id:'entidades-circle',type:'circle',source:'entidades',filter:['==',['geometry-type'],'Point'],
        paint:{'circle-color':'#923e25','circle-radius':5,'circle-stroke-color':'#fff3d2','circle-stroke-width':1}},
      {id:'linha-medida',type:'line',source:'medicao',paint:{'line-color':'#792914','line-width':3,'line-dasharray':[3,1]}},
      {id:'vertices-medida',type:'circle',source:'medicao',filter:['==',['geometry-type'],'Point'],
        paint:{'circle-radius':4,'circle-color':'#fff2c6','circle-stroke-color':'#792914','circle-stroke-width':2}},
    ],
  };
}

// Zoom a partir do qual os pinos de lugar da campanha aparecem; abaixo dele ficam só as regiões e os pinos do grupo.
export const ZOOM_DOS_LUGARES = 11.5;
const opacidadeDosPinos = ['interpolate',['linear'],['zoom'],ZOOM_DOS_LUGARES - 1,['case',['==',['get','campanha'],true],0,1],
  ZOOM_DOS_LUGARES,['case',['==',['get','esmaecido'],true],.45,1]];

// Largura do rastro pelo zoom: fino de longe e firme de perto; `extra` soma a largura do halo ou da sombra. Quem anda
// junto vira uma fita: cada fio fica ao lado do outro, na distância exata da sua largura, sem se cobrirem.
// Por zoom: [largura de cada fio na fita, largura de quem anda só, quanto do halo ou da sombra entra].
const FIO = {8:[1.4,2.2,.6], 13:[2.3,3.4,.8], 17:[3.4,4.8,1], 20:[4.4,6,1.2]};
function larguraDaRota(extra) {
  const lado = ['==',['get','ladoALado'],true];
  return ['interpolate',['linear'],['zoom'],...Object.entries(FIO).flatMap(([z,[fio,so,k]])=>[+z,['case',lado,fio+extra*k,so+extra*k]])];
}
const afastamentoDaRota = ['interpolate',['linear'],['zoom'],...Object.entries(FIO).flatMap(([z,[fio]])=>[+z,['*',['number',['get','faixa'],0],fio]])];
