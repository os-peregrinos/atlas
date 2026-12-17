import { dessarin } from './dessarin.js';
const direcoes = [
    'norte',
    'norte-nordeste',
    'nordeste',
    'leste-nordeste',
    'leste',
    'leste-sudeste',
    'sudeste',
    'sul-sudeste',
    'sul',
    'sul-sudoeste',
    'sudoeste',
    'oeste-sudoeste',
    'oeste',
    'oeste-noroeste',
    'noroeste',
    'norte-noroeste'
];
/** @returns {[number, number] | undefined} */
export function pontoDeAcampamento(centro, pos, milhasPorUnidade) {
    const graus = pos.direcao ? direcoes.indexOf(pos.direcao) : -1;
    const milhas = pos.distancia_ate_vila_milhas_aprox;
    if (pos.local_id !== dessarin.entorno || graus < 0 || milhas == null || !Number.isFinite(milhas) || milhas < 0 || milhasPorUnidade <= 0) return;
    const a = graus * Math.PI / 8, r = milhas / milhasPorUnidade;
    return [
        centro[0] + Math.sin(a) * r,
        centro[1] - Math.cos(a) * r
    ];
}
/** @returns {[number, number] | undefined} */
export function pontoNormalizado(mapa, ponto) {
    if (typeof ponto?.x !== "number" || typeof ponto.y !== "number" || !Number.isFinite(ponto.x) || !Number.isFinite(ponto.y) || ponto.x < 0 || ponto.x > 1 || ponto.y < 0 || ponto.y > 1) return;
    const [x, y, largura, altura] = mapa.limites;
    return [
        x + ponto.x * largura,
        y + ponto.y * altura
    ];
}
export function geometriaDoTrecho(s, mapas) {
    const mapa = mapas.find((m)=>m.id === s.mapa_id);
    if (!mapa || !Array.isArray(s.pontos) || s.pontos.length < 2 || s.pontos.some((p)=>!Number.isFinite(p?.x) || !Number.isFinite(p?.y) || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1)) return;
    const [x, y, largura, altura] = mapa.limites;
    return {
        mapa: mapa.id,
        pontos: s.pontos.map((p)=>[
                x + p.x * largura,
                y + p.y * altura
            ])
    };
}
/** @returns {[number, number] | undefined} */
export function pontoEmToril(p) {
    if (!p || !Number.isFinite(p.longitude) || !Number.isFinite(p.latitude) || Math.abs(p.longitude) > 180 || Math.abs(p.latitude) > 90) return;
    return [
        p.longitude,
        p.latitude
    ];
}
/** @returns {Array<[number, number]> | undefined} */
export function pontosEmToril(pontos) {
    if (!Array.isArray(pontos) || pontos.length < 2) return;
    const linha = pontos.map(pontoEmToril);
    if (!linha.every((p)=>Boolean(p))) return;
    return linha.some((p)=>p[0] !== linha[0][0] || p[1] !== linha[0][1]) ? linha : undefined;
}
