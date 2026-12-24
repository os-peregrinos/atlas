// Controle de tempo compartilhado: reproduzir, régua e leitura. A campanha principal o usa com minutos contínuos
// e as viagens com os passos do diário; cada projeção decide o que cada valor significa.
const criar = (etiqueta, classe) => {
  const no = document.createElement(etiqueta);
  if (classe) no.className = classe;
  return no;
};

// Períodos do dia no mundo, a partir dos minutos desde a meia-noite.
const periodos = [[0,'Noite','fa-moon'],[300,'Alvorada','fa-cloud-sun'],[420,'Manhã','fa-sun'],[720,'Meio-dia','fa-sun'],
  [840,'Tarde','fa-sun'],[1080,'Crepúsculo','fa-cloud-moon'],[1200,'Noite','fa-moon']];
export function periodoDoDia(minutos) {
  const m = ((Math.round(minutos) % 1440) + 1440) % 1440;
  const [, nome, icone] = periodos.filter(([inicio]) => m >= inicio).pop();
  return {nome, icone};
}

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

  // ritmo: valores avançados a cada passo do relógio; limite: onde a reprodução para (o fim da régua, ou o fim de um dia).
  let cronometro = null, ritmo = passo, limite = null;
  const alvo = () => Math.min(Number(faixa.max), limite ?? Infinity);
  const fim = () => Number(faixa.value) >= alvo();
  function parar() {
    clearInterval(cronometro);
    cronometro = null;
    limite = null;
    jogar.textContent = '▶';
    jogar.title = 'Reproduzir';
  }
  function tocar({de = null, ate = null} = {}) {
    clearInterval(cronometro);
    limite = ate;
    if (de !== null) { faixa.value = de; faixa.dispatchEvent(new Event('input')); }
    else if (fim()) faixa.value = faixa.min;
    jogar.textContent = '⏸';
    jogar.title = 'Pausar';
    const meu = cronometro = setInterval(() => {
      if (cronometro !== meu) return;
      faixa.value = Math.min(alvo(), Number(faixa.value) + ritmo);
      faixa.dispatchEvent(new Event('input'));
      if (fim()) parar();
    }, intervalo);
  }
  jogar.onclick = () => cronometro ? parar() : tocar();
  // Arrastar a régua interrompe a reprodução; as alterações programáticas não chegam como eventos confiáveis.
  faixa.addEventListener('input', evento => { if (evento.isTrusted) parar(); });

  return {raiz, faixa, saida, jogar, parar, tocar, tocando: () => cronometro !== null, definirRitmo: n => { ritmo = n; },
    liberar() { parar(); raiz.remove(); }};
}
