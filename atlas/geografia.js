import { dessarin, corredoresEstimados } from './dessarin.js';
import { contornoDeCopa, suavizarLinha } from './arte.js';
import { pontoDeAcampamento, pontoEmToril, pontoNormalizado } from './coordenadas.js';
import { distancia, deslocamento } from './nucleo.js';
import { toril } from './mundos.js';
export const RAIO_TORIL = toril.raio;
const RAD = Math.PI / 180;
export function deslocar(centro, leste, norte) {
    return deslocamento(centro, leste, norte, RAIO_TORIL);
}
export function metrosEmToril(a, b) {
    return distancia(a, b, RAIO_TORIL);
}
export function projetarPrancha(mapa, ponto, centro) {
    const ancora = mapa.ancoras[dessarin.vila], escala = mapa.escala;
    if (!ancora || !escala || ![
        dessarin.planta,
        dessarin.arredores
    ].includes(mapa.id)) return;
    const metros = escala.unidades_por_pixel * (escala.unidade === 'pes' ? .3048 : 1609.344);
    return deslocar(centro, (ponto[0] - ancora[0]) * metros, (ancora[1] - ponto[1]) * metros);
}
export function colecao(features = []) {
    return {
        type: 'FeatureCollection',
        features
    };
}
export function lugar(coordinates, properties) {
    return {
        type: 'Feature',
        geometry: {
            type: 'Point',
            coordinates
        },
        properties
    };
}
export function caminho(coordinates, properties) {
    return {
        type: 'Feature',
        geometry: {
            type: 'LineString',
            coordinates
        },
        properties
    };
}
function hachurarTalude(pontos, projetar) {
    const tracos = [];
    let acum = 0, proxima = 3;
    for(let i = 1; i < pontos.length; i++){
        const a = pontos[i - 1], b = pontos[i], dx = b[0] - a[0], dy = b[1] - a[1], distancia = Math.hypot(dx, dy);
        if (!distancia) continue;
        while(proxima < acum + distancia){
            const t = (proxima - acum) / distancia, x = a[0] + dx * t, y = a[1] + dy * t;
            const sx = (dx - 2 * dy) / distancia, sy = (dy + 2 * dx) / distancia;
            tracos.push(caminho([
                projetar([
                    x - sx,
                    y - sy
                ]),
                projetar([
                    x + sx,
                    y + sy
                ])
            ], {
                tipo: 'hachura-talude'
            }));
            proxima += 5;
        }
        acum += distancia;
    }
    return tracos;
}
function silhueta(pontos, tipo, numero, cobertura) {
    const inicio = pontos[0], fim = pontos.at(-1);
    const anel = inicio[0] === fim?.[0] && inicio[1] === fim[1] ? pontos : [
        ...pontos,
        inicio
    ];
    return {
        type: 'Feature',
        geometry: {
            type: 'Polygon',
            coordinates: [
                anel
            ]
        },
        properties: {
            tipo,
            ...numero != null ? {
                numero
            } : {},
            ...cobertura ? {
                cobertura
            } : {}
        }
    };
}
function comprimento(parte) {
    return parte.pontos.slice(1).reduce((total, p, i)=>total + metrosEmToril(parte.pontos[i], p), 0);
}
function recortar(partes, inicio, fim) {
    let desde = 0;
    return partes.flatMap((parte)=>{
        const pontos = [];
        for(let i = 1; i < parte.pontos.length; i++){
            const a = parte.pontos[i - 1], b = parte.pontos[i], tamanho = metrosEmToril(a, b), ate = desde + tamanho;
            if (tamanho && desde < fim && ate > inicio) {
                const em = (m)=>{
                    if (m === desde) return a;
                    if (m === ate) return b;
                    const t = (m - desde) / tamanho;
                    const mercator = (lat)=>Math.asinh(Math.tan(lat * RAD));
                    const y = mercator(a[1]) * (1 - t) + mercator(b[1]) * t;
                    return [
                        a[0] + (b[0] - a[0]) * t,
                        Math.atan(Math.sinh(y)) / RAD
                    ];
                };
                if (!pontos.length) pontos.push(em(Math.max(desde, inicio)));
                pontos.push(em(Math.min(ate, fim)));
            }
            desde = ate;
        }
        return pontos.length >= 2 ? [
            {
                ...parte,
                pontos
            }
        ] : [];
    });
}
export function alinharChegadaNaVia(pontos, eixo, unirComTrechoSeguinte = false) {
    if (pontos.length < 2 || eixo.length < 2) return pontos;
    const [entrada, borda] = [
        eixo[0],
        eixo.at(-1)
    ];
    const inicio = pontos[0], fim = pontos.at(-1);
    if (metrosEmToril(fim, entrada) > 12 || metrosEmToril(inicio, entrada) <= metrosEmToril(borda, entrada)) return pontos;
    let segmento = -1, menor = Infinity;
    const peso = Math.cos(borda[1] * RAD) ** 2;
    for(let i = 1; i < pontos.length; i++){
        const a = pontos[i - 1], b = pontos[i];
        const dx = b[0] - a[0], dy = b[1] - a[1];
        const fator = dx ** 2 * peso + dy ** 2;
        if (!fator) continue;
        const t = Math.max(0, Math.min(1, ((borda[0] - a[0]) * dx * peso + (borda[1] - a[1]) * dy) / fator));
        const projecao = [
            a[0] + dx * t,
            a[1] + dy * t
        ];
        const d = metrosEmToril(borda, projecao);
        if (d < menor) {
            menor = d;
            segmento = i;
        }
    }
    if (segmento < 0 || menor > 15) return pontos;
    const alinhados = [
        ...pontos.slice(0, segmento),
        ...eixo.slice().reverse(),
        ...unirComTrechoSeguinte ? [] : [
            fim
        ]
    ];
    return alinhados.filter((p, i)=>i === 0 || metrosEmToril(p, alinhados[i - 1]) > .01 || i === alinhados.length - 1);
}
export function ligarAcesso(inicio, dentro, borda, rumo) {
    const extensao = metrosEmToril(inicio, borda) / 3;
    const controle = (a, b)=>{
        const dist = metrosEmToril(a, b);
        return dist ? [
            a[0] + (a[0] - b[0]) * extensao / dist,
            a[1] + (a[1] - b[1]) * extensao / dist
        ] : a;
    };
    const c = controle(inicio, dentro);
    const d = controle(borda, [
        2 * borda[0] - rumo[0],
        2 * borda[1] - rumo[1]
    ]);
    return [
        inicio,
        ...Array.from({
            length: 47
        }, (_, i)=>{
            const t = (i + 1) / 48, u = 1 - t;
            const eixo = (k)=>u ** 3 * inicio[k] + 3 * u * u * t * c[k] + 3 * u * t * t * d[k] + t ** 3 * borda[k];
            return [
                eixo(0),
                eixo(1)
            ];
        }),
        borda
    ];
}
function prolongarMargem(margem, eixo) {
    const inicio = eixo[0];
    const dx = margem[0] - inicio[0], dy = margem[1] - inicio[1];
    const comprimento = Math.max(20, metrosEmToril(inicio, margem) * 5);
    let distancia = 0;
    const prolongamento = [
        margem
    ];
    for(let i = 1; i < eixo.length; i++){
        distancia += metrosEmToril(eixo[i - 1], eixo[i]);
        const t = Math.min(1, distancia / comprimento);
        const largura = 1 - t * t * (3 - 2 * t);
        prolongamento.push([
            eixo[i][0] + dx * largura,
            eixo[i][1] + dy * largura
        ]);
        if (t === 1) break;
    }
    return prolongamento;
}
export function vincularToril(atlas, indice) {
    const centro = indice.localidades[dessarin.vila];
    const posicoes = {
        ...indice.localidades
    };
    const planta = atlas.mapas.find((m)=>m.id === dessarin.planta);
    const linhasLocais = [];
    const acessos = new Map();
    const placasLocais = [];
    if (planta && centro) {
        const projetar = (xy)=>projetarPrancha(planta, xy, centro);
        for (const [id, ponto] of Object.entries(planta.ancoras))posicoes[id] = projetar(ponto);
        for (const placa of planta.placas ?? []){
            const coordinates = projetar(placa.ponto);
            if (placa.entidade_id) posicoes[placa.entidade_id] = coordinates;
            placasLocais.push({
                ...placa,
                coordinates,
                tipo: 'Local da planta oficial',
                campanha: placa.entidade_id ?? ''
            });
        }
        for (const linha of planta.linhas ?? []){
            const pontos = (linha.tipo === 'relevo' || linha.tipo === 'talude' ? suavizarLinha(linha.pontos) : linha.pontos).map(projetar);
            const margens = linha.margens?.map((margem)=>margem.map(projetar));
            linhasLocais.push(caminho(pontos, {
                tipo: linha.tipo,
                nome: linha.nome,
                ref: linha.local_id,
                viaRegional: Boolean(linha.acessos),
                temMargens: Boolean(margens)
            }));
            if (linha.tipo === 'talude') linhasLocais.push(...hachurarTalude(linha.pontos, projetar));
            if (pontos.length < 2) continue;
            for (const [extremidade, lado] of Object.entries(linha.acessos ?? {})){
                if (!lado || !indice.aproximacoes?.[lado]) continue;
                const { borda, rumo } = indice.aproximacoes[lado];
                const n = extremidade === 'inicio' ? 0 : pontos.length - 1;
                const adjacente = n === 0 ? 1 : n - 1;
                const eixo = ligarAcesso(pontos[n], pontos[adjacente], borda, rumo);
                acessos.set(lado, eixo);
                linhasLocais.push(caminho(eixo, {
                    tipo: 'ligacao-vila',
                    nome: linha.nome,
                    ref: linha.local_id,
                    lado
                }));
                for (const margem of margens ?? []){
                    const trechos = prolongarMargem(margem[extremidade === 'inicio' ? 0 : margem.length - 1], eixo).slice(1);
                    if (extremidade === 'inicio') margem.unshift(...trechos.reverse());
                    else margem.push(...trechos);
                }
            }
            if (margens) {
                const tipo = linha.tipo === 'estrada' ? 'faixa-estrada' : 'faixa-caminho';
                linhasLocais.push(silhueta([
                    ...margens[0],
                    ...margens[1].reverse()
                ], tipo));
            }
        }
        for (const area of planta.areas ?? [])if (area.pontos.length >= 3) {
            const borda = area.tipo === 'colina' ? suavizarLinha([
                ...area.pontos,
                area.pontos[0]
            ]) : area.pontos;
            linhasLocais.push(silhueta(borda.map(projetar), area.tipo, area.numero_local, area.cobertura));
        }
        for (const copa of planta.copas ?? []){
            linhasLocais.push(silhueta(contornoDeCopa(copa.centro, copa.raio).map(projetar), 'copa'));
            linhasLocais.push(silhueta(contornoDeCopa([
                copa.centro[0] - copa.raio * .13,
                copa.centro[1] - copa.raio * .18
            ], copa.raio, .68).map(projetar), 'luz-copa'));
        }
        for (const r of planta.rotulos ?? [])linhasLocais.push(lugar(projetar([
            r.x,
            r.y
        ]), {
            tipo: 'rotulo',
            nome: r.nome
        }));
    }
    const bases = new Map(atlas.mapas.map((m)=>[
            m.id,
            m
        ]));
    for (const mapa of atlas.mapas)if (centro && mapa.id === dessarin.arredores) {
        for (const [id, ponto] of Object.entries(mapa.ancoras)){
            if (posicoes[id]) continue;
            const geo = projetarPrancha(mapa, ponto, centro);
            if (geo) posicoes[id] = geo;
        }
    }
    const arredores = bases.get(dessarin.arredores);
    function acampamento(id) {
        const pos = atlas.abertura?.[id];
        const ancora = arredores?.ancoras[dessarin.vila];
        if (!arredores?.escala || !ancora || !centro || !pos) return;
        const local = pontoDeAcampamento(ancora, pos, arredores.escala.unidades_por_pixel);
        return local ? projetarPrancha(arredores, local, centro) : undefined;
    }
    function projetarPosicao(pos) {
        const toril = pontoEmToril(pos.ponto_toril);
        if (toril) return toril;
        const mapa = pos.mapa_id ? bases.get(pos.mapa_id) : undefined;
        const ponto = mapa && pontoNormalizado(mapa, pos.ponto);
        return ponto && centro ? projetarPrancha(mapa, ponto, centro) : undefined;
    }
    const pontoDaRota = (id)=>id ? indice.pontos_de_rota?.[id] ?? posicoes[id] : undefined;
    const posicaoFixa = (e)=>e.abertura || e.chegadaAosArredores ? acampamento(e.personagem) : pontoDaRota(e.local);
    const referencia = (e)=>{
        if (!e.origem || !e.local) return undefined;
        if (!e.chegadaAosArredores) return indice.vias[e.origem + '/' + e.local];
        const via = indice.vias[e.origem + '/' + dessarin.vila];
        const destino = acampamento(e.personagem);
        if (!via || !destino || !centro) return undefined;
        return cortarNosArredores(via, centro, metrosEmToril(centro, destino));
    };
    const eixoDaChegada = (e)=>{
        if (e.origem !== e.local || e.tipoVia !== 'estrada' && e.tipoVia !== 'trilha') return;
        const primeiro = e.pontosToril?.[0];
        const lado = dessarin.acessos[e.local] ?? (e.local === dessarin.eixo && primeiro && centro ? primeiro[1] > centro[1] ? 'norte' : 'sul' : undefined);
        return lado ? acessos.get(lado) : undefined;
    };
    const emendas = new Map();
    const chegadaPorPersonagem = new Map();
    for (const atual of atlas.entradas ?? []){
        if (!atual.cena) continue;
        const anterior = chegadaPorPersonagem.get(atual.personagem);
        chegadaPorPersonagem.set(atual.personagem, atual);
        if (!anterior || anterior.cena !== atual.cena || atual.origem !== anterior.local || atual.tipoVia !== anterior.tipoVia || atual.local !== dessarin.vila) continue;
        const inicio = atual.pontosToril?.[0], fim = anterior.pontosToril?.at(-1);
        const eixo = eixoDaChegada(anterior);
        if (!eixo || !inicio || !fim || metrosEmToril(inicio, fim) > .3 || atual.pontosToril.length < 2) continue;
        const alinhado = alinharChegadaNaVia(anterior.pontosToril, eixo, true);
        if (alinhado === anterior.pontosToril) continue;
        emendas.set(anterior.id, alinhado);
        emendas.set(atual.id, [
            eixo[0],
            ...atual.pontosToril.slice(1)
        ]);
    }
    const trechoJogado = (e)=>{
        if (e.pontosToril) {
            const emenda = emendas.get(e.id);
            if (emenda) return emenda;
            const eixo = eixoDaChegada(e);
            return eixo ? alinharChegadaNaVia(e.pontosToril, eixo) : e.pontosToril;
        }
        const carta = e.geometria && bases.get(e.geometria.mapa);
        if (!carta || !centro) return;
        const caminho = e.geometria.pontos.map((p)=>projetarPrancha(carta, p, centro));
        return caminho.every((p)=>Boolean(p)) ? caminho : undefined;
    };
    function ligar(e) {
        const origem = pontoDaRota(e.origem), destino = posicaoFixa(e);
        if (!origem || !destino || metrosEmToril(origem, destino) < 1) return [];
        const via = referencia(e);
        const reconstruir = (pontos, ambiente)=>metrosEmToril(pontos[0], pontos.at(-1)) < 1 ? [] : [
                {
                    pontos,
                    classe: 'reconstruida',
                    ambiente
                }
            ];
        if (via && via.length >= 2) {
            const linha = [
                ...via
            ];
            if (metrosEmToril(origem, linha[0]) < 1) linha[0] = origem;
            if (metrosEmToril(destino, linha.at(-1)) < 1) linha[linha.length - 1] = destino;
            return [
                ...reconstruir([
                    origem,
                    linha[0]
                ], 'Ligação local com a estrada'),
                {
                    pontos: linha,
                    classe: 'via_de_referencia'
                },
                ...reconstruir([
                    linha.at(-1),
                    destino
                ], e.chegadaAosArredores ? 'Saída da estrada até o acampamento' : 'Acesso ao local de passagem')
            ];
        }
        const corredor = corredoresEstimados[e.origem + '/' + e.local];
        return corredor ? reconstruir([
            origem,
            ...corredor.passagem,
            destino
        ], corredor.ambiente) : reconstruir([
            origem,
            destino
        ], 'Ligação aproximada entre marcos');
    }
    const partesPorEtapa = new Map();
    const passosIntermediarios = new Map();
    const emMarcha = new Set();
    const anteriores = new Map();
    for (const e of atlas.entradas ?? []){
        if (e.cena || e.abertura) continue;
        if (!e.origem) {
            if (!posicaoFixa(e) || e.tipoVia) {
                const fila = anteriores.get(e.personagem) ?? [];
                fila.push(e);
                anteriores.set(e.personagem, fila);
            } else anteriores.delete(e.personagem);
            continue;
        }
        const partes = ligar(e), total = partes.reduce((s, p)=>s + comprimento(p), 0);
        const etapas = [
            ...anteriores.get(e.personagem) ?? [],
            e
        ];
        anteriores.delete(e.personagem);
        if (!total) continue;
        const pesos = etapas.every((x)=>Number.isFinite(x.milhasPrologo) && x.milhasPrologo > 0) ? etapas.map((x)=>x.milhasPrologo) : etapas.map(()=>1);
        const soma = pesos.reduce((a, b)=>a + b, 0);
        let acumulado = 0;
        etapas.forEach((etapa, i)=>{
            const anterior = acumulado;
            acumulado += pesos[i];
            const fatia = recortar(partes, total * anterior / soma, total * acumulado / soma);
            partesPorEtapa.set(etapa.id, fatia);
            const ponto = fatia.at(-1)?.pontos.at(-1);
            if (ponto && etapa !== e) {
                passosIntermediarios.set(etapa.id, ponto);
                emMarcha.add(etapa.id);
            }
        });
    }
    const desenhoDaEtapa = (e)=>{
        const mapa = e.desenho && bases.get(e.desenho.mapa);
        if (!mapa || !centro || !e.desenho) return;
        const desenho = e.desenho.pontos.map((p)=>projetarPrancha(mapa, p, centro));
        if (desenho.length < 2 || !desenho.every((p)=>Boolean(p))) return;
        return desenho;
    };
    const partesDaEtapa = (e)=>{
        if (!e.cena) return partesPorEtapa.get(e.id) ?? (e.origem ? ligar(e) : []);
        const pontos = trechoJogado(e);
        const desenho = desenhoDaEtapa(e);
        if (!pontos) {
            if (!desenho || e.ambiente === 'interno') return [];
            const fim = e.chegada && projetarPosicao(e.chegada);
            if (e.chegada && (!fim || metrosEmToril(desenho.at(-1), fim) > .3)) return [];
            return [
                {
                    pontos: fim ? [
                        ...desenho.slice(0, -1),
                        fim
                    ] : desenho,
                    classe: 'reconstruida',
                    ambiente: 'Traçado aproximado pelos marcos do diário; não altera a distância registrada.'
                }
            ];
        }
        const ajustado = desenho && metrosEmToril(desenho[0], pontos[0]) <= .3 && metrosEmToril(desenho.at(-1), pontos.at(-1)) <= .3;
        return [
            {
                pontos: ajustado ? [
                    pontos[0],
                    ...desenho.slice(1, -1),
                    pontos.at(-1)
                ] : pontos,
                classe: 'registrada',
                ambiente: ajustado ? 'Contorno ajustado à planta; distância do diário preservada.' : undefined
            }
        ];
    };
    const partesVisiveisDaEtapa = (e)=>{
        if (e.ambiente !== 'interno') return partesDaEtapa(e);
        const acesso = desenhoDaEtapa(e);
        return acesso ? [
            {
                pontos: acesso,
                classe: 'registrada'
            }
        ] : [];
    };
    const trecho = (e)=>{
        const partes = partesDaEtapa(e);
        return partes.length ? partes.flatMap((p)=>p.pontos) : undefined;
    };
    const posicaoDaEtapa = (e)=>e.cena ? e.chegada ? projetarPosicao(e.chegada) : e.pontosToril?.at(-1) ?? trecho(e)?.at(-1) : passosIntermediarios.get(e.id) ?? posicaoFixa(e);
    function descricaoDaEtapa(e) {
        const partes = partesDaEtapa(e);
        if (e.ambiente === 'interno') return partesVisiveisDaEtapa(e).length ? 'Apenas o acesso externo está desenhado; o interior permanece no diário.' : 'Percurso interno registrado no diário, não desenhado no atlas externo.';
        if (e.cena) return partes[0]?.ambiente;
        const ambientes = [
            ...new Set(partes.flatMap((p)=>p.ambiente ? [
                    p.ambiente
                ] : []))
        ];
        if (ambientes.length) return 'Traçado reconstruído: ' + ambientes.join(' · ') + (emMarcha.has(e.id) ? '. Posição intermediária aproximada.' : '.');
        if (emMarcha.has(e.id)) return 'Posição intermediária aproximada na via de referência.';
        if (partes.some((p)=>p.classe === 'via_de_referencia')) return 'Via de referência do prólogo.';
    }
    function lacuna(e) {
        if (!e.origem || !e.local || partesDaEtapa(e).length) return undefined;
        if (e.ambiente === 'interno') return {
            pontos: [],
            texto: 'Trecho interno registrado, sem planta para traçar o percurso.'
        };
        if (e.chegada) return {
            pontos: [],
            texto: 'Chegada registrada; geometria do percurso não informada.'
        };
        const origem = pontoDaRota(e.origem), destino = posicaoFixa(e);
        if (!e.cena && origem && destino && metrosEmToril(origem, destino) < 1) return undefined;
        return {
            pontos: [
                origem,
                e.local === e.origem ? undefined : destino
            ].filter((p)=>Boolean(p)),
            texto: e.cena ? 'Deslocamento registrado no diário, mas sem traçado confirmável no mapa.' : 'Marco sem posição disponível nesta base cartográfica.'
        };
    }
    return {
        centro,
        posicoes,
        placasLocais,
        linhasLocais: colecao(linhasLocais),
        trecho,
        partesDaEtapa,
        posicaoDaEtapa,
        projetarPosicao,
        descricaoDaEtapa,
        partesVisiveisDaEtapa,
        lacuna
    };
}
export function cortarNosArredores(via, vila, raio) {
    if (via.length < 2 || raio <= 0 || metrosEmToril(via[0], vila) <= raio) return;
    for(let i = 1; i < via.length; i++){
        const a = via[i - 1], b = via[i];
        if (metrosEmToril(b, vila) > raio) continue;
        let inicio = 0, fim = 1;
        for(let j = 0; j < 20; j++){
            const t = (inicio + fim) / 2;
            const p = [
                a[0] + (b[0] - a[0]) * t,
                a[1] + (b[1] - a[1]) * t
            ];
            if (metrosEmToril(p, vila) > raio) inicio = t;
            else fim = t;
        }
        return [
            ...via.slice(0, i),
            [
                a[0] + (b[0] - a[0]) * inicio,
                a[1] + (b[1] - a[1]) * inicio
            ]
        ];
    }
}
