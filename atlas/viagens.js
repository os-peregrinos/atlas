import { suavizarLinha } from './arte.js';
import { dessarin } from './dessarin.js';
import { controleDeTempo } from './tempo.js';
import { atualizarFeicoes, definirVisibilidade } from './camadas.js';
import { pontoDeAcampamento } from './coordenadas.js';
import { caminho, colecao, lugar, metrosEmToril, projetarPrancha, vincularToril } from './geografia.js';
const fmt = new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 2
});
export function prepararViagens(raiz, atlas, indice, integracao) {
    const { viaLegivel, distanciaLegivel, linkExterno } = integracao;
    const painel = document.createElement('div');
    painel.className = 'atlas-tempo';
    painel.hidden = !!raiz.dataset.compacto;
    painel.innerHTML = `
    <label>Trajetória de <select data-personagem><option value="">Todos</option></select></label>
          <p class="atlas-leitura" data-origem></p>
      <div class="atlas-controles"><strong>Linha do tempo</strong><div class="atlas-acoes-tempo"><button type="button" data-inicio-rota hidden>Partida</button><button type="button" data-ver-rota>Ver rota</button><button type="button" data-agora>Agora</button></div></div>
      <div data-controle-tempo></div><p class="atlas-leitura" data-soma></p>
      <div class="atlas-detalhe" data-detalhe aria-live="polite"></div>
      <div class="atlas-posicoes-locais" data-posicoes-locais aria-label="Posições nas grades locais" hidden></div>
      <ol class="atlas-etapas" data-etapas aria-label="Passos até o momento selecionado"></ol>
  `;
    const tempo = controleDeTempo({rotulo: 'Momento da viagem', intervalo: 900});
    tempo.faixa.dataset.tempo = '';
    tempo.saida.dataset.data = '';
    painel.querySelector('[data-controle-tempo]').replaceWith(tempo.raiz);
    raiz.append(painel);
    raiz.querySelector('.navegacao').insertAdjacentHTML('beforeend', '<button data-acao="vale">Região</button><button data-acao="grupo">Grupo</button><button data-acao="vila">Vila</button>');
    const q = (s)=>raiz.querySelector(s);
    const busca = q('input[type=search]'), pessoa = q('[data-personagem]'), faixa = q('[data-tempo]');
    for (const p of atlas.personagens)pessoa.add(new Option(p.nome, p.id, false, p.id === raiz.dataset.pj));
    const palco = q('.cartografia'), detalhe = q('[data-detalhe]');
    const personagens = new Map(atlas.personagens.map((p)=>[
            p.id,
            p
        ]));
    let entradas = atlas.entradas, agora = true, pronto = false;
    let grupo = [];
    const reduzir = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let toril = vincularToril(atlas, indice);
    const centro = toril.centro;
    if (!centro) throw new Error('Referência de Larício ausente.');
    const limitesSumber = indice.feicoes?.find((f)=>f.id === dessarin.relevo)?.limites;
    const centroRegional = limitesSumber ? [
        (centro[0] + limitesSumber[2]) / 2,
        (centro[1] + (limitesSumber[1] + limitesSumber[3]) / 2) / 2
    ] : centro;
    const inicio = {
        center: raiz.dataset.compacto ? centro : centroRegional,
        zoom: raiz.dataset.compacto ? 12.9 : 7.45
    };
    return {
        inicio,
        liberar: tempo.liberar,
        conectar (mapa, popup, camera) {
            const realcarLocal = (numero = 0)=>mapa.setFilter('contorno-local-em-foco', [
                    '==',
                    [
                        'get',
                        'numero'
                    ],
                    numero
                ]);
            popup.on('close', ()=>realcarLocal());
            const alimentar = (id, feicoes)=>atualizarFeicoes(mapa, id, feicoes);
            const ateAgora = ()=>agora ? entradas : entradas.slice(0, Number(faixa.value) + 1);
            const observacoesVisiveis = ()=>(atlas.observacoes ?? []).filter((o)=>{
                    const ordem = pessoa.value ? o.descobertas[pessoa.value] : o.ordem;
                    return ordem !== undefined && (agora || ordem <= (ateAgora().at(-1)?.ordem ?? -Infinity));
                });
            function link(pai, texto, rota, jogada, preservarCorte = false) {
                linkExterno?.({
                    pai,
                    texto,
                    rota,
                    jogada,
                    preservarCorte,
                    pessoa: pessoa.value,
                    etapa: agora ? null : ateAgora().at(-1)
                });
            }
            function mover(onde, zoom) {
                if (reduzir) mapa.jumpTo({
                    center: onde,
                    zoom
                });
                else mapa.easeTo({
                    center: onde,
                    zoom,
                    duration: 800
                });
            }
            function abrirLocal(nome, ponto, id, extra) {
                const corpo = document.createElement('div'), h = document.createElement('strong');
                h.textContent = nome;
                corpo.append(h);
                if (extra) {
                    const p = document.createElement('p');
                    p.textContent = extra;
                    corpo.append(p);
                }
                if (id && (id in atlas.nomes || observacoesVisiveis().some((o)=>o.id === id && Object.keys(o.descobertas).length > 0))) link(corpo, 'Abrir no almanaque', 'entidades/' + encodeURIComponent(id));
                const observacao = observacoesVisiveis().find((o)=>o.id === id);
                const limite = agora ? Infinity : ateAgora().at(-1)?.ordem ?? -Infinity;
                if (observacao?.croqui && (pessoa.value || raiz.dataset.pj || observacao.croquiGeral !== undefined && observacao.croquiGeral <= limite)) {
                    const linha = document.createElement('p');
                    link(linha, 'Ver croqui', 'locais/' + encodeURIComponent(observacao.id) + '/croqui', undefined, true);
                    corpo.append(linha);
                }
                popup.setDOMContent(corpo).setLngLat(ponto).addTo(mapa);
            }
            function atualizar() {
                if (!pronto) return;
                const visiveis = ateAgora(), historico = new Map();
                const ultimosPontos = new Map();
                for (const etapa of visiveis){
                    historico.set(etapa.personagem, etapa);
                    const ponto = toril.posicaoDaEtapa(etapa);
                    if (ponto) ultimosPontos.set(etapa.personagem, ponto);
                }
                const idsVistos = new Set(visiveis.flatMap((e)=>[
                        e.local,
                        e.origem
                    ]));
                const local = q('[data-posicoes-locais]');
                local.replaceChildren();
                const pontosDoGrupo = atlas.personagens.flatMap((p)=>{
                    if (pessoa.value && pessoa.value !== p.id) return [];
                    const e = historico.get(p.id);
                    const pos = agora ? atlas.atual.find((a)=>a.entidade_id === p.id) : undefined;
                    const arredores = atlas.mapas.find((m)=>m.id === dessarin.arredores);
                    const ancora = arredores?.ancoras[dessarin.vila];
                    const camp = arredores?.escala && ancora && pos ? pontoDeAcampamento(ancora, pos, arredores.escala.unidades_por_pixel) : undefined;
                    const chegada = agora ? pos : e?.chegada;
                    const posicaoLocal = chegada?.ponto;
                    const ponto = agora ? pos && toril.projetarPosicao(pos) || !posicaoLocal && (camp && arredores ? projetarPrancha(arredores, camp, centro) : undefined) : e ? toril.posicaoDaEtapa(e) ?? (!posicaoLocal && e.ambiente === 'interno' ? ultimosPontos.get(p.id) : undefined) : undefined;
                    if (!ponto && posicaoLocal && chegada.mapa_id) {
                        const painel = document.createElement('figure'), texto = document.createElement('figcaption');
                        texto.textContent = p.nome + ' · ' + (atlas.nomes[chegada.local_id ?? ''] ?? atlas.nomesPranchas[chegada.mapa_id] ?? chegada.mapa_id);
                        const grade = document.createElement('div'), marcador = document.createElement('span');
                        grade.className = 'atlas-grade-local';
                        grade.setAttribute('role', 'img');
                        grade.setAttribute('aria-label', 'Posição na grade local: ' + fmt.format(posicaoLocal.x * 100) + '% da esquerda e ' + fmt.format(posicaoLocal.y * 100) + '% do topo.');
                        marcador.style.left = posicaoLocal.x * 100 + '%';
                        marcador.style.top = posicaoLocal.y * 100 + '%';
                        marcador.style.background = p.cor;
                        grade.append(marcador);
                        painel.append(texto, grade);
                        local.append(painel);
                    }
                    return ponto ? [
                        lugar(ponto, {
                            nome: p.nome.split(' ')[0],
                            completo: p.nome,
                            cor: p.cor,
                            descricao: (!agora && e?.ambiente === 'interno' && !toril.posicaoDaEtapa(e) ? 'Último ponto cartografado. Percurso interno no diário. ' : '') + (chegada?.descricao ?? e?.titulo ?? '')
                        })
                    ] : [];
                });
                const placasVisiveis = toril.placasLocais.filter((p)=>agora || !raiz.dataset.pj || idsVistos.has(p.campanha));
                const comPlaca = new Set(toril.placasLocais.map((p)=>p.campanha));
                const lugares = Object.entries(toril.posicoes).flatMap(([id, ponto])=>{
                    if (comPlaca.has(id)) return [];
                    if (!(id in atlas.nomes) || !agora && raiz.dataset.pj && !idsVistos.has(id) && id !== dessarin.vila) return [];
                    const local = atlas.mapas.find((m)=>m.id === dessarin.planta)?.ancoras[id] && id !== dessarin.vila;
                    const nome = atlas.nomes[id], partida = personagens.get(pessoa.value)?.partida === nome;
                    return [
                        lugar(ponto, {
                            nome,
                            rotulo: partida ? 'Partida · ' + nome : nome,
                            id,
                            local: Boolean(local)
                        })
                    ];
                });
                local.hidden = !local.childElementCount;
                const lacunas = [], passos = [];
                const rotas = new Map();
                const terrenosMarcados = new Set();
                for (const e of visiveis){
                    const cor = personagens.get(e.personagem)?.cor ?? '#7c3655';
                    for (const parte of toril.partesVisiveisDaEtapa(e)){
                        const tipoVia = e.tipoVia ?? 'desconhecida';
                        const chave = JSON.stringify([
                            parte.classe,
                            tipoVia,
                            parte.pontos
                        ]);
                        const trecho = {
                            pontos: parte.pontos,
                            id: e.id,
                            personagem: e.personagem,
                            cor,
                            classe: parte.classe,
                            tipoVia
                        };
                        const coincidentes = rotas.get(chave);
                        if (coincidentes) coincidentes.push(trecho);
                        else rotas.set(chave, [
                            trecho
                        ]);
                    }
                    const falta = toril.lacuna(e);
                    if (falta) for (const p of falta.pontos)lacunas.push(lugar(p, {
                        id: e.id,
                        cor,
                        texto: falta.texto
                    }));
                    const ponto = toril.posicaoDaEtapa(e);
                    const chave = e.personagem + ':' + e.terreno;
                    const selecionado = !agora && e === visiveis.at(-1);
                    if (ponto && (selecionado || !e.cena && e.terreno && !terrenosMarcados.has(chave))) {
                        passos.push(lugar(ponto, {
                            id: e.id,
                            cor,
                            nome: e.titulo,
                            rotulo: Boolean(e.terreno),
                            texto: toril.descricaoDaEtapa(e) ?? e.data
                        }));
                        if (e.terreno) terrenosMarcados.add(chave);
                    }
                }
                const porCoordenada = new Map();
                for (const pin of pontosDoGrupo){
                    const chave = JSON.stringify(pin.geometry.coordinates);
                    const lista = porCoordenada.get(chave);
                    if (lista) lista.push(pin);
                    else porCoordenada.set(chave, [
                        pin
                    ]);
                }
                const pins = [
                    ...porCoordenada.values()
                ].map((lista)=>lista.length === 1 ? lista[0] : lugar(lista[0].geometry.coordinates, {
                        nome: lista.length + ' personagens',
                        completo: lista.map((p)=>p.properties?.completo).join(' · '),
                        cor: '#554675',
                        descricao: [
                            ...new Set(lista.map((p)=>p.properties?.descricao).filter(Boolean))
                        ].join(' | ')
                    }));
                grupo = pins.map((f)=>f.geometry.coordinates);
                alimentar('personagens', colecao(pins));
                const idsComPlaca = new Set(placasVisiveis.map((p)=>p.campanha));
                const observacoes = observacoesVisiveis().map((o)=>o.ordemSimbolo !== undefined && !agora &&
                    o.ordemSimbolo > (ateAgora().at(-1)?.ordem ?? -Infinity) ? {...o, simbolo:undefined} : o).flatMap((o)=>o.ponto && !idsComPlaca.has(o.id) ? [
                        lugar(o.ponto, {
                            nome: o.nome,
                            id: o.id,
                            local: false,
                            observacao: true,
                            semAlfinete: Boolean(o.raio || o.simbolo || o.tracado),
                            temExterior: Boolean(o.exterior?.length),
                            simbolo: o.simbolo ?? '',
                            descricao: o.descricao
                        })
                    ] : []);
                const areas = observacoesVisiveis().flatMap((o)=>{
                    if (o.tracado) return [
                        caminho(o.tracado, {
                            id: o.id,
                            perfil: true
                        })
                    ];
                    if (!o.ponto || !o.raio) return [];
                    const [long, lat] = o.ponto;
                    const graus = o.raio * .3048 / 111195;
                    const escalaLong = Math.cos(lat * Math.PI / 180);
                    return [
                        caminho(Array.from({
                            length: 49
                        }, (_, i)=>{
                            const a = i * Math.PI / 24;
                            return [
                                long + Math.cos(a) * graus / escalaLong,
                                lat + Math.sin(a) * graus
                            ];
                        }), {
                            id: o.id
                        })
                    ];
                });
                const exterior = observacoesVisiveis().flatMap((o)=>(o.exterior ?? []).map((f)=>{
                        const propriedades = {
                            id: o.id,
                            tipo: f.tipo
                        };
                        if (f.forma === 'linha') return caminho(f.tipo === 'relevo_suave' ? suavizarLinha(f.pontos) : f.pontos, propriedades);
                        return {
                            type: 'Feature',
                            geometry: {
                                type: 'Polygon',
                                coordinates: [
                                    [
                                        ...f.pontos,
                                        f.pontos[0]
                                    ]
                                ]
                            },
                            properties: propriedades
                        };
                    }));
                alimentar('areas-observadas', colecao([
                    ...areas,
                    ...exterior
                ]));
                alimentar('lugares', colecao([
                    ...lugares,
                    ...observacoes,
                    ...placasVisiveis.map((p)=>lugar(p.coordinates, {
                            nome: p.nome,
                            id: p.campanha,
                            local: true,
                            numero: p.numero,
                            marcador: p.marcador,
                            descricao: p.marcador === 'area_aberta' ? 'Área aberta · local ' + p.numero + ' da planta.' : 'Edificação · local ' + p.numero + ' da planta.'
                        }))
                ]));
                alimentar('rotas', colecao([
                    ...rotas.values()
                ].flatMap((trechos)=>{
                    const faixa = [
                        ...new Set(trechos.map((t)=>t.personagem))
                    ].sort();
                    return trechos.map((t)=>caminho(t.pontos, {
                            id: t.id,
                            personagem: t.personagem,
                            cor: t.cor,
                            classe: t.classe,
                            tipoVia: t.tipoVia,
                            faixa: faixa.indexOf(t.personagem) - (faixa.length - 1) / 2,
                            ladoALado: faixa.length > 1
                        }));
                })));
                alimentar('passos', colecao(passos));
                alimentar('lacunas', colecao(lacunas));
            }
            function diario() {
                const i = Number(faixa.value), e = agora ? undefined : entradas[i], p = personagens.get(pessoa.value);
                q('[data-origem]').textContent = p ? [
                    p.origem && 'Origem: ' + p.origem,
                    p.partida && 'Partida: ' + p.partida
                ].filter(Boolean).join(' · ') : '';
                q('[data-data]').textContent = e?.data ?? 'Agora · posições do save';
                const jogados = ateAgora().filter((x)=>x.cena), medidos = jogados.filter((x)=>x.trecho?.valor != null && [
                        'milha',
                        'pes'
                    ].includes(x.trecho.unidade));
                const milhas = medidos.reduce((s, x)=>s + x.trecho.valor / (x.trecho.unidade === 'pes' ? 5280 : 1), 0);
                q('[data-soma]').textContent = !pessoa.value ? 'Selecione um personagem para ver a distância individual.' : jogados.length ? (medidos.length ? 'Percorrido em jogo: ' + fmt.format(milhas) + ' mi' + (medidos.some((x)=>x.trecho?.qualidade === 'estimativa_de_mesa') ? ' (inclui estimativas)' : '') : 'Sem distância medida') + (medidos.length < jogados.length ? ' · ' + (jogados.length - medidos.length) + ' sem medida' : '') : 'Sem deslocamentos jogados até aqui.';
                detalhe.textContent = e ? [
                    personagens.get(e.personagem)?.nome,
                    e.titulo,
                    e.inicio && 'Partida: ' + e.inicio,
                    e.modo?.replaceAll('_', ' '),
                    viaLegivel(e.tipoVia, e.terreno),
                    e.duracao != null && e.duracao + ' min',
                    e.cena && distanciaLegivel(e.trecho),
                    e.milhasPrologo != null && '≈' + fmt.format(e.milhasPrologo) + ' mi de marcha no prólogo'
                ].filter(Boolean).join(' · ') : '';
                if (e) {
                    if (e.chegada?.descricao) detalhe.append(' · Chegada: ' + e.chegada.descricao);
                    const aviso = toril.descricaoDaEtapa(e) ?? toril.lacuna(e)?.texto;
                    if (aviso) detalhe.append(' · ' + aviso);
                }
                if (e?.cena && !raiz.dataset.pj) link(detalhe, e.jogada ? 'Abrir jogada' : 'Abrir cena', 'cenas/' + encodeURIComponent(e.cena), e.jogada);
                const lista = q('[data-etapas]');
                lista.replaceChildren();
                const fim = agora ? entradas.length : i + 1;
                const inicio = pessoa.value ? 0 : Math.max(0, fim - 14);
                for(let j = inicio; j < fim; j++){
                    const item = entradas[j], li = document.createElement('li'), b = document.createElement('button');
                    const data = document.createElement('small'), titulo = document.createElement('span');
                    b.type = 'button';
                    b.dataset.passo = item.id;
                    b.style.setProperty('--trajeto', personagens.get(item.personagem)?.cor ?? '');
                    data.textContent = [
                        personagens.get(item.personagem)?.nome,
                        item.data
                    ].join(' · ');
                    titulo.textContent = item.titulo;
                    b.append(data, titulo);
                    if (e === item) b.setAttribute('aria-current', 'true');
                    b.addEventListener('click', ()=>{
                        mostrarPasso(j);
                        lista.querySelector('[aria-current=true]')?.focus({
                            preventScroll: true
                        });
                    });
                    li.append(b);
                    lista.append(li);
                }
                for (const o of observacoesVisiveis()){
                    const li = document.createElement('li'), b = document.createElement('button');
                    b.type = 'button';
                    b.textContent = 'Marco observado: ' + o.nome;
                    b.addEventListener('click', ()=>abrirObservacao(o));
                    li.append(b);
                    lista.append(li);
                }
                atualizar();
            }
            function mostrarPasso(i) {
                const e = entradas[i];
                if (!e) return;
                agora = false;
                faixa.value = String(i);
                popup.remove();
                buscar();
                const local = toril.posicaoDaEtapa(e);
                if (local) {
                    const naVila = e.cena && centro && metrosEmToril(local, centro) < 270;
                    mover(local, naVila ? Math.max(16.6, mapa.getZoom()) : e.chegadaAosArredores ? 12.65 : Math.max(9.2, Math.min(12.5, mapa.getZoom())));
                }
                diario();
            }
            function filtrar() {
                entradas = atlas.entradas.filter((e)=>!pessoa.value || e.personagem === pessoa.value);
                faixa.max = String(Math.max(0, entradas.length - 1));
                faixa.value = faixa.max;
                faixa.disabled = !entradas.length;
                q('[data-inicio-rota]').hidden = !pessoa.value || !entradas.some((e)=>atlas.nomes[e.local ?? ''] === personagens.get(pessoa.value)?.partida && e.local);
                for (const item of (raiz.parentElement ?? raiz).querySelectorAll('[data-auditoria-id]')){
                    item.hidden = Boolean(pessoa.value && pessoa.value !== item.dataset.auditoriaId);
                }
                agora = true;
                popup.remove();
                diario();
                buscar();
            }
            function abrirObservacao(o) {
                destacarReferencia();
                if (o.ponto) {
                    const escalaDeCampo = o.exterior?.some(f=>f.tipo === 'relevo_suave');
                    mover(o.ponto, escalaDeCampo || o.simbolo === 'monolito' ? 14.5 : o.exterior?.length ? 19.45 : o.simbolo ? 18.4 : o.raio || o.tracado ? 16.8 : 11.1);
                    abrirLocal(o.nome, o.ponto, o.id, o.descricao);
                    return;
                }
                popup.remove();
                detalhe.textContent = o.nome + ' · ' + o.descricao;
                if (Object.keys(o.descobertas).length) link(detalhe, 'Abrir no almanaque', 'entidades/' + encodeURIComponent(o.id));
            }
            function destacarReferencia(id = '') {
                const ref = [
                    '==',
                    [
                        'get',
                        'ref'
                    ],
                    id
                ];
                const temPlanta = toril.linhasLocais.features.some((f)=>f.properties?.tipo === 'ligacao-vila');
                mapa.setFilter('referencia-destaque', temPlanta ? [
                    'all',
                    ref,
                    [
                        '!=',
                        [
                            'get',
                            'tipo'
                        ],
                        'aproximacao'
                    ]
                ] : ref);
                mapa.setFilter('vila-referencia-destaque', ref);
            }
            function buscar() {
                busca.dispatchEvent(new Event('input'));
            }
            function opcoesDeBusca() {
                const oficiais = indice.lugares;
                const locaisComPlaca = new Set(toril.placasLocais.map((l)=>l.campanha));
                const conhecidos = Object.entries(toril.posicoes).filter(([id])=>id in atlas.nomes && !locaisComPlaca.has(id) && !oficiais.some((l)=>l.campanha === id)).map(([id, coordinates])=>({
                        nome: atlas.nomes[id],
                        alias: '',
                        coordinates,
                        tipo: 'Marco da campanha',
                        campanha: id
                    }));
                return [
                    ...oficiais.map((l)=>({
                            nome: l.nome,
                            aliases: [
                                l.alias
                            ],
                            abrir: ()=>{
                                destacarReferencia();
                                mover(l.coordinates, l.tipo === 'Marco da campanha' ? 17 : l.campanha === dessarin.vila ? 15.6 : 11.6);
                                abrirLocal(l.nome, l.coordinates, l.campanha, l.tipo);
                            }
                        })),
                    ...toril.placasLocais.map((l)=>({
                            nome: l.nome,
                            aliases: [
                                l.alias
                            ],
                            abrir: ()=>{
                                destacarReferencia();
                                mover(l.coordinates, 17.3);
                                abrirLocal(l.nome, l.coordinates, l.campanha, (l.marcador === 'area_aberta' ? 'Área aberta' : 'Edificação') + ' · local ' + l.numero + ' da planta.');
                                realcarLocal(l.numero);
                            }
                        })),
                    ...observacoesVisiveis().filter((o)=>!locaisComPlaca.has(o.id)).map((o)=>({
                            nome: o.nome,
                            aliases: o.aliases,
                            abrir: ()=>abrirObservacao(o)
                        })),
                    ...conhecidos.map((l)=>({
                            nome: l.nome,
                            aliases: [
                                l.alias
                            ],
                            abrir: ()=>{
                                destacarReferencia();
                                mover(l.coordinates, 17);
                                abrirLocal(l.nome, l.coordinates, l.campanha, l.tipo);
                            }
                        })),
                    ...(indice.feicoes ?? []).map((f)=>({
                            nome: f.nome,
                            aliases: f.aliases,
                            abrir: ()=>{
                                popup.remove();
                                destacarReferencia(f.id);
                                const [oeste, sul, leste, norte] = f.limites;
                                mapa.fitBounds([
                                    [
                                        oeste,
                                        sul
                                    ],
                                    [
                                        leste,
                                        norte
                                    ]
                                ], {
                                    padding: 44,
                                    maxZoom: 12,
                                    duration: reduzir ? 0 : 800
                                });
                                detalhe.textContent = f.nome + ' · ' + (f.tipo === 'relevo' ? 'Região de colinas no Toril GIS (extensão aproximada).' : (f.tipo === 'rio' ? 'Rio' : 'Via') + ' no Toril GIS (traçado cartográfico de referência).');
                                if (f.id in atlas.nomes && !raiz.dataset.pj) link(detalhe, 'Abrir no almanaque', 'entidades/' + encodeURIComponent(f.id));
                            }
                        }))
                ];
            }
            function clicar(e) {
                if (!pronto) return;
                const geo = [
                    e.lngLat.lng,
                    e.lngLat.lat
                ];
                const { x, y } = e.point, alvo = mapa.queryRenderedFeatures([
                    [
                        x - 7,
                        y - 7
                    ],
                    [
                        x + 7,
                        y + 7
                    ]
                ], {
                    layers: [
                        'lacunas-pontos',
                        'grupo-pontos',
                        'passos-pontos',
                        'pontos-vila',
                        'cavernas',
                    'monolitos',
                        'marcos',
                        'boca-croqui',
                        'area-observada',
                        'rotas-jogadas',
                        'rotas-trilhas',
                        'rotas-fora-de-via',
                        'rotas-reconstruidas',
                        'rotas-referencia',
                        'cidades-pontos'
                    ]
                });
                const item = alvo.sort((a, b)=>prioridade(a.layer.id) - prioridade(b.layer.id))[0];
                if (item?.layer.id.startsWith('rotas')) {
                    const exato = mapa.queryRenderedFeatures(e.point, {
                        layers: [
                            'rotas-jogadas',
                            'rotas-trilhas',
                            'rotas-fora-de-via',
                            'rotas-reconstruidas',
                            'rotas-referencia'
                        ]
                    })[0];
                    const i = entradas.findIndex((x)=>x.id === (exato ?? item).properties.id);
                    if (i >= 0) mostrarPasso(i);
                    return;
                }
                if (!item) {
                    popup.remove();
                    return;
                }
                const props = item.properties;
                if (item.layer.id === 'lacunas-pontos') {
                    const i = entradas.findIndex((x)=>x.id === props.id);
                    if (i >= 0) {
                        faixa.value = String(i);
                        agora = false;
                        diario();
                    }
                    abrirLocal('Lacuna do itinerário', geo, undefined, props.texto);
                } else if (item.layer.id === 'passos-pontos' && item.geometry.type === 'Point') {
                    const i = entradas.findIndex((x)=>x.id === props.id);
                    if (i >= 0) mostrarPasso(i);
                    abrirLocal(props.nome, item.geometry.coordinates, undefined, props.texto);
                } else if (item.layer.id === 'area-observada' || item.layer.id === 'boca-croqui') {
                    const o = observacoesVisiveis().find((x)=>x.id === props.id);
                    if (o) abrirObservacao(o);
                } else if (item.geometry.type === 'Point') {
                    abrirLocal(props.completo ?? props.nome, item.geometry.coordinates, props.id, props.descricao);
                    if (Number.isInteger(props.numero)) realcarLocal(props.numero);
                }
            }
            function prioridade(id) {
                return [
                    'lacunas-pontos',
                    'grupo-pontos',
                    'passos-pontos',
                    'pontos-vila',
                    'cavernas',
                    'monolitos',
                    'marcos',
                    'boca-croqui',
                    'area-observada',
                    'rotas-jogadas',
                    'rotas-trilhas',
                    'rotas-fora-de-via',
                    'rotas-reconstruidas',
                    'rotas-referencia',
                    'cidades-pontos'
                ].indexOf(id);
            }
            function carregar() {
                const icone = document.createElement('canvas');
                icone.width = 36;
                icone.height = 36;
                const desenho = icone.getContext('2d');
                if (desenho) {
                    desenho.beginPath();
                    desenho.moveTo(7, 28);
                    desenho.lineTo(7, 18);
                    desenho.bezierCurveTo(7, 4, 29, 4, 29, 18);
                    desenho.lineTo(29, 28);
                    desenho.closePath();
                    desenho.fillStyle = '#32251c';
                    desenho.fill();
                    desenho.strokeStyle = '#fae9be';
                    desenho.lineWidth = 4;
                    desenho.stroke();
                    mapa.addImage('observacao-caverna', desenho.getImageData(0, 0, 36, 36), {
                        pixelRatio: 2
                    });
                }
                if (desenho) {
                    desenho.clearRect(0, 0, 36, 36);
                    desenho.beginPath();
                    desenho.moveTo(6, 31);
                    desenho.lineTo(18, 8);
                    desenho.lineTo(27, 4);
                    desenho.lineTo(30, 10);
                    desenho.lineTo(16, 31);
                    desenho.closePath();
                    desenho.fillStyle = '#83837c';
                    desenho.strokeStyle = '#fae9be';
                    desenho.lineJoin = 'round';
                    desenho.lineWidth = 3.5;
                    desenho.stroke();
                    desenho.fill();
                    desenho.beginPath();
                    desenho.moveTo(24, 9);
                    desenho.lineTo(12, 29);
                    desenho.strokeStyle = '#514d44';
                    desenho.lineWidth = 2.2;
                    desenho.stroke();
                    mapa.addImage('observacao-monolito', desenho.getImageData(0, 0, 36, 36), {pixelRatio:2});
                }
                pronto = true;
                alimentar('vila', toril.linhasLocais);
                if (toril.linhasLocais.features.some((f)=>f.properties?.tipo === 'ligacao-vila')) {
                    definirVisibilidade(mapa, [
                        'estradas-aproximacao'
                    ], false);
                }
                filtrar();
                if (raiz.dataset.compacto && !camera && grupo.length) enquadrar(grupo);
            }
            q('[data-agora]').addEventListener('click', ()=>{
                agora = true;
                faixa.value = faixa.max;
                popup.remove();
                diario();
                buscar();
            });
            q('[data-acao=vale]').addEventListener('click', ()=>{
                if (!limitesSumber) {
                    mover(centro, 7.45);
                    return;
                }
                const [oeste, sul, leste, norte] = limitesSumber;
                mapa.fitBounds([
                    [
                        Math.min(centro[0], oeste),
                        Math.min(centro[1], sul)
                    ],
                    [
                        leste,
                        norte
                    ]
                ], {
                    padding: 44,
                    maxZoom: 8.5,
                    duration: reduzir ? 0 : 800
                });
            });
            function enquadrar(pontos) {
                if (!pontos.length) return;
                if (pontos.length === 1) {
                    mover(pontos[0], 12.8);
                    return;
                }
                const l = pontos.map((p)=>p[0]), a = pontos.map((p)=>p[1]);
                mapa.fitBounds([
                    [
                        Math.min(...l),
                        Math.min(...a)
                    ],
                    [
                        Math.max(...l),
                        Math.max(...a)
                    ]
                ], {
                    padding: Math.min(90, palco.clientWidth / 5),
                    maxZoom: 13.6,
                    duration: reduzir ? 0 : 800
                });
            }
            q('[data-acao=grupo]').addEventListener('click', ()=>{
                if (grupo.length) enquadrar(grupo);
                else detalhe.textContent = 'Nenhuma posição deste recorte está georreferenciada.';
            });
            q('[data-inicio-rota]').addEventListener('click', ()=>{
                const partida = personagens.get(pessoa.value)?.partida;
                if (!partida) return;
                const i = entradas.findIndex((e)=>e.titulo.startsWith('Partida de ') && e.local && atlas.nomes[e.local] === partida);
                if (i >= 0) mostrarPasso(i);
            });
            q('[data-ver-rota]').addEventListener('click', ()=>{
                const marcados = ateAgora().flatMap((e)=>{
                    const pos = toril.posicaoDaEtapa(e), tr = toril.trecho(e);
                    return [
                        ...pos ? [
                            pos
                        ] : [],
                        ...tr ?? []
                    ];
                });
                if (marcados.length) enquadrar(marcados);
                else detalhe.textContent = 'Não há pontos cartografados no trecho selecionado.';
            });
            function mostrarVila() {
                popup.remove();
                const planta = atlas.mapas.find((m)=>m.id === dessarin.planta);
                if (!planta) {
                    mover(centro, 16.3);
                    return;
                }
                const [x, y, largura, altura] = planta.limites;
                const so = projetarPrancha(planta, [
                    x,
                    y + altura
                ], centro), ne = projetarPrancha(planta, [
                    x + largura,
                    y
                ], centro);
                if (!so || !ne) {
                    mover(centro, 16.3);
                    return;
                }
                mapa.fitBounds([
                    so,
                    ne
                ], {
                    padding: {
                        top: 56,
                        right: 24,
                        bottom: 40,
                        left: 24
                    },
                    maxZoom: 17.2,
                    duration: reduzir ? 0 : 800
                });
            }
            q('[data-acao=vila]').addEventListener('click', mostrarVila);
            pessoa.addEventListener('change', filtrar);
            faixa.addEventListener('input', ()=>mostrarPasso(Number(faixa.value)));
            return {
                carregar,
                clicar,
                opcoesDeBusca,
                substituir(nova) {
                    if (!['mapas','personagens','entradas','atual','observacoes'].every(c=>Array.isArray(nova?.[c])) ||
                        !nova.nomes || !nova.abertura || !nova.mapas.length ||
                        nova.personagens.some(p=>!p.id || !p.nome || raiz.dataset.pj && p.id!==raiz.dataset.pj) ||
                        new Set(nova.entradas.map(e=>e.id)).size!==nova.entradas.length) throw Error('Viagens inconsistentes.');
                    const projecao = vincularToril(nova,indice);
                    const etapa = !agora && ateAgora().at(-1)?.id;
                    const anterior = pessoa.value;
                    const opcoes = nova.personagens.map(p=>new Option(p.nome,p.id,false,p.id===anterior));
                    atlas = nova;
                    toril = projecao;
                    personagens.clear();
                    for (const p of nova.personagens) personagens.set(p.id,p);
                    pessoa.replaceChildren(new Option('Todos',''),...opcoes);
                    alimentar('vila',toril.linhasLocais);
                    filtrar();
                    const i = etapa ? entradas.findIndex(e=>e.id===etapa) : -1;
                    if (i>=0) {
                        agora = false;
                        faixa.value = String(i);
                        diario();
                    }
                }
            };
        }
    };
}
