// Controle de tempo compartilhado: reproduzir, régua e leitura. A campanha principal o usa com minutos contínuos
// e as viagens com os passos do diário; cada projeção decide o que cada valor significa.
const criar = (etiqueta, classe) => {
  const no = document.createElement(etiqueta);
  if (classe) no.className = classe;
  return no;
};

export function controleDeTempo({rotulo, intervalo = 110, passo = 1}) {
  const raiz = criar('div', 'controle-tempo');
  const jogar = criar('button', 'jogar');
  jogar.type = 'button';
  jogar.textContent = '▶';
  jogar.title = 'Reproduzir';
  const saida = criar('output', 'relogio');
  saida.setAttribute('aria-live', 'polite');
  const faixa = criar('input');
  faixa.type = 'range';
  faixa.min = faixa.max = faixa.value = '0';
  faixa.step = '1';
  faixa.setAttribute('aria-label', rotulo);
  raiz.append(jogar, saida, faixa);

  let cronometro = null;
  const fim = () => Number(faixa.value) >= Number(faixa.max);
  function parar() {
    clearInterval(cronometro);
    cronometro = null;
    jogar.textContent = '▶';
    jogar.title = 'Reproduzir';
  }
  jogar.onclick = () => {
    if (cronometro) return parar();
    if (fim()) faixa.value = faixa.min;
    jogar.textContent = '⏸';
    jogar.title = 'Pausar';
    cronometro = setInterval(() => {
      faixa.value = Math.min(Number(faixa.max), Number(faixa.value) + passo);
      faixa.dispatchEvent(new Event('input'));
      if (fim()) parar();
    }, intervalo);
  };
  // Arrastar a régua interrompe a reprodução; as alterações programáticas não chegam como eventos confiáveis.
  faixa.addEventListener('input', evento => { if (evento.isTrusted) parar(); });

  return {raiz, faixa, saida, jogar, parar, tocando: () => cronometro !== null, liberar() { parar(); raiz.remove(); }};
}
