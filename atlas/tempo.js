// Controle de tempo compartilhado: reproduzir, régua e leitura. A campanha principal o usa com minutos contínuos
// e as viagens com os passos do diário; cada projeção decide o que cada valor significa.
const criar = (etiqueta, classe) => {
  const no = document.createElement(etiqueta);
  if (classe) no.className = classe;
  return no;
};

// Mostrador do dia: o astro corre um círculo por dia, com a meia-noite embaixo, o meio-dia no alto e a alvorada à esquerda.
// Devolve o ponto no círculo unitário em coordenadas de tela (y cresce para baixo).
export function posicaoNoMostrador(minutos) {
  const a = ((minutos % 1440) + 1440) % 1440 / 1440 * 2 * Math.PI;
  return {x:-Math.sin(a), y:Math.cos(a)};
}

// Períodos do dia no mundo, a partir dos minutos desde a meia-noite.
const periodos = [[0,'Noite','fa-moon'],[300,'Alvorada','fa-cloud-sun'],[420,'Manhã','fa-sun'],[720,'Meio-dia','fa-sun'],
  [840,'Tarde','fa-sun'],[1080,'Crepúsculo','fa-cloud-moon'],[1200,'Noite','fa-moon']];
export function periodoDoDia(minutos) {
  const m = ((Math.round(minutos) % 1440) + 1440) % 1440;
  const [, nome, icone] = periodos.filter(([inicio]) => m >= inicio).pop();
  return {nome, icone};
}

// Quanto está escuro, de 0 (dia) a 1 (noite), com a alvorada e o crepúsculo em rampa.
export function escuridao(minutos) {
  const m = ((minutos % 1440) + 1440) % 1440;
  if (m < 300 || m >= 1200) return 1;
  if (m < 420) return 1 - (m - 300) / 120;
  if (m >= 1080) return (m - 1080) / 120;
  return 0;
}

// suave: a régua anda a cada quadro, com frações de valor (a campanha); sem ele, um passo inteiro por intervalo (viagens).
export function controleDeTempo({rotulo, intervalo = 110, passo = 1, suave = false}) {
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
  faixa.step = suave ? 'any' : '1';
  faixa.setAttribute('aria-label', rotulo);
  raiz.append(jogar, saida, faixa);

  // ritmo: valores avançados a cada passo do relógio; limite: onde a reprodução para (o fim da régua, ou o fim de um dia).
  let cronometro = null, ritmo = passo, limite = null;
  const soltar = () => { if (cronometro !== null) (suave ? cancelAnimationFrame : clearInterval)(cronometro); };
  const alvo = () => Math.min(Number(faixa.max), limite ?? Infinity);
  const fim = () => Number(faixa.value) >= alvo();
  function parar() {
    soltar();
    cronometro = null;
    limite = null;
    jogar.textContent = '▶';
    jogar.title = 'Reproduzir';
  }
  function tocar({de = null, ate = null} = {}) {
    soltar();
    limite = ate;
    if (de !== null) { faixa.value = de; faixa.dispatchEvent(new Event('input')); }
    else if (fim()) faixa.value = faixa.min;
    jogar.textContent = '⏸';
    jogar.title = 'Pausar';
    if (suave) {
      // O mesmo ritmo do modo por passos (ritmo a cada intervalo), distribuído pelos quadros.
      let antes = performance.now();
      const quadro = agora => {
        const avanco = (agora - antes) / intervalo * ritmo;
        antes = agora;
        faixa.value = Math.min(alvo(), Number(faixa.value) + avanco);
        faixa.dispatchEvent(new Event('input'));
        if (fim()) parar(); else cronometro = requestAnimationFrame(quadro);
      };
      cronometro = requestAnimationFrame(quadro);
      return;
    }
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
