// Ilustração sem escala. Só símbolos conhecidos podem produzir caminhos SVG.
const formas = {
  encosta: { x: 448, y: 113, desenho: 'M212 154 Q314 71 393 99 Q465 58 556 105 Q591 108 623 149 M225 166 Q319 94 389 120 Q474 82 568 122 L616 163', cor: '#b69260' },
  mato: { x: 210, y: 272, desenho: 'M83 240q20-42 35-5q19-33 29-3q18-42 43 7q11-27 30-11 M130 289q19-38 34-13q19-49 34-11q22-35 40 8 M444 316q18-34 37-10q9-44 38-19q22-27 40 7 M64 333q24-51 45-17q8-25 33 1', cor: '#8da56f' },
  abrigo: { x: 384, y: 255, desenho: 'M250 238l17-9 11-20 48-9 29 7 23 15 36 5-12 16-64 4-30 12-53-6z M254 242l34-4 32 5 45-9 38-1', cor: '#dfbf89' },
  fogueira: { x: 303, y: 333, desenho: 'M337 300q-16-9-5-27q4 12 8 9q9-12 6-18q14 16 8 29q-5 11-17 7z M324 305l38 0 M328 312l30-14 M330 298l28 13', cor: '#ffad58' },
  carroca: { x: 487, y: 236, desenho: 'M477 187h68l-8 22h-48z M486 187l6-21h44l7 21 M500 169v18 M513 169v18 M526 169v18 M545 202l25 6 M505 214a9 9 0 1 0-18 0a9 9 0 1 0 18 0 M542 214a9 9 0 1 0-18 0a9 9 0 1 0 18 0', cor: '#d4a26f' },
  entrada: { x: 195, y: 178, desenho: 'M179 179v-18q14-32 43-10q9 8 9 27z M192 176v-13q11-17 26 0v13', cor: '#d8b986' },
};

export const tiposDeCroqui = Object.freeze(Object.keys(formas));
const deslocamentos = {abrigo:'translate(0 76)',fogueira:'translate(0 -67)',carroca:'translate(-68 30)'};
export function desenharCroqui(elementos) {
  const marcas = elementos.map(({tipo},i)=>{
    if (!Object.hasOwn(formas,tipo)) throw Error('Símbolo de croqui desconhecido.');
    const f = formas[tipo];
    return `<g transform="${deslocamentos[tipo] ?? 'translate(0 0)'}" stroke="${f.cor}" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
      <path d="${f.desenho}"/>
      <circle cx="${f.x}" cy="${f.y}" r="13" fill="#28241a" stroke-width="2"/>
      <text x="${f.x}" y="${f.y+1}" text-anchor="middle" dominant-baseline="middle" stroke="none" fill="${f.cor}" font-size="16">${i+1}</text>
    </g>`;
  });
  return `<svg viewBox="0 0 680 390" role="img" aria-label="Croqui sem escala com legenda numerada" xmlns="http://www.w3.org/2000/svg">
    <rect width="680" height="390" rx="18" fill="#22221b"/>
        <path d="M16 360Q48 189 174 132Q286 67 493 86Q645 103 663 318Q563 392 16 360Z" fill="#33291e" stroke="#65563a" stroke-width="2" />
    ${marcas.join('')}
  </svg>`;
}
