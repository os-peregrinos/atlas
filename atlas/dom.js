// Peças de interface compartilhadas pelos painéis do Atlas (diário, herói, sessão).
export const criar = (etiqueta, classe, texto) => {
  const no = document.createElement(etiqueta);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
};
export const icone = (classe, extra = '') => {
  const i = criar('i', 'fa-solid '+classe+(extra ? ' '+extra : ''));
  i.setAttribute('aria-hidden', 'true');
  return i;
};
export const botao = (classe, ...filhos) => { const b = criar('button', classe); b.type = 'button'; b.append(...filhos); return b; };

// Número do capítulo em algarismos romanos, como nos livros.
export function romano(n) {
  const casas = [[1000,'M'],[900,'CM'],[500,'D'],[400,'CD'],[100,'C'],[90,'XC'],[50,'L'],[40,'XL'],[10,'X'],[9,'IX'],[5,'V'],[4,'IV'],[1,'I']];
  let saida = '';
  for (const [v, l] of casas) while (n >= v) { saida += l; n -= v; }
  return saida;
}
