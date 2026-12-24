// Marcos da jornada para a mesa: a primeira vez em cada lugar, a queda de cada personagem e o fim de cada capítulo,
// todos tirados do mapa gravado de quem consulta (os acontecimentos já vêm filtrados por quem os presenciou).
// Puro (sem DOM nem mapa).

// Capítulo em que o tempo está: o do último acontecimento até ele; antes do primeiro, o primeiro.
export function capituloEm(eventos, minuto) {
  const ordem = [...(eventos ?? [])].sort((a, b) => a.minuto - b.minuto);
  return (ordem.filter(e => e.minuto <= minuto + .01).at(-1) ?? ordem[0])?.capitulo ?? null;
}

export function marcosDaJornada(mapa) {
  if (!mapa) return [];
  const pinos = new Map((mapa.pontos ?? []).map(p => [p.id, p]));
  const ordem = [...(mapa.eventos ?? [])].sort((a, b) => a.minuto - b.minuto || (a.ordem ?? 0) - (b.ordem ?? 0));
  const marcos = [], vistos = new Set(), fins = new Map();
  for (const e of ordem) {
    const pino = e.ponto && pinos.get(e.ponto);
    if (pino && !vistos.has(pino.nome)) {
      vistos.add(pino.nome);
      marcos.push({minuto:e.minuto, tipo:'lugar', texto:pino.nome, ponto:pino.id});
    }
    if (Number.isFinite(e.capitulo)) fins.set(e.capitulo, e.minuto);
  }
  for (const [id, p] of Object.entries(mapa.personagens ?? {}))
    if (Number.isFinite(p.morte?.minuto)) marcos.push({minuto:p.morte.minuto, tipo:'queda', texto:p.nome, personagem:id});
  for (const [capitulo, minuto] of fins) marcos.push({minuto, tipo:'capitulo', capitulo});
  return marcos.sort((a, b) => a.minuto - b.minuto);
}

// Os marcos que o tempo cruzou ao andar para a frente, de "de" (exclusive) até "ate" (inclusive).
export const cruzados = (marcos, de, ate) => ate > de ? marcos.filter(m => m.minuto > de && m.minuto <= ate) : [];
