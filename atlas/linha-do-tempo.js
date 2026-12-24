// Linha do tempo da campanha, em dois modos. Resumido: uma régua com a campanha inteira, um trecho por dia (os dias sem
// nada recolhidos numa pausa); passar o mouse sobre um dia abre as horas dele logo acima. Expandido: o almanaque de
// Harptos, mês a mês, com as horas do dia escolhido embaixo. Nas horas, arrastar move o tempo e gruda no acontecimento
// mais próximo, a roda aproxima, o clique duplo mostra o dia inteiro e as setas pulam de acontecimento em acontecimento
// (com Shift, de dia em dia).
// As funções puras vêm primeiro; o componente usa só o DOM.
import { dataNoTempo, diaCorrido, diaDoCorrido } from './harptos.js';
import { horaTexto } from './trajetos.js';
import { periodoDoDia } from './tempo.js';

export const DIA = 1440;
const FOLGA_PX = 9;

// Os dias da jornada, cada um com os acontecimentos, se houve algo nele e o trecho do dia em que algo acontece.
export function diasDaLinha(m) {
  const primeiro = Math.floor(m.inicio / DIA), ultimo = Math.floor(m.fim / DIA);
  return Array.from({length:ultimo - primeiro + 1}, (_, i) => {
    const d = primeiro + i, inicio = Math.max(m.inicio, d * DIA), fim = Math.min(m.fim, d * DIA + DIA - 1);
    const eventos = m.eventos.filter(e => e.minuto >= d * DIA && e.minuto < (d + 1) * DIA).sort((a, b) => a.minuto - b.minuto);
    const marcas = [...eventos.map(e => e.minuto),
      ...m.trechos.filter(t => t.inicio <= fim && t.fim >= inicio).flatMap(t => [Math.max(t.inicio, inicio), Math.min(t.fim, fim)])];
    let de = marcas.length ? Math.max(inicio, Math.min(...marcas) - 20) : inicio;
    let ate = marcas.length ? Math.min(fim, Math.max(...marcas) + 20) : fim;
    if (ate - de < 60) { de = Math.max(inicio, (de + ate) / 2 - 30); ate = Math.min(fim, de + 60); }
    const data = dataNoTempo(m.dia, d * DIA);
    return {indice:d, inicio, fim, de, ate, eventos, ativo:marcas.length > 0, rotulo:data ? data.replace(/ de \d+ CV$/, '') : 'Dia ' + (i + 1)};
  });
}

// Quantos acontecimentos há em cada hora do dia (só os que passam no filtro, se houver).
export const porHora = (dia, vale = () => true) => {
  const horas = Array(24).fill(0);
  for (const e of dia.eventos) if (vale(e)) horas[Math.floor((e.minuto - dia.indice * DIA) / 60)]++;
  return horas;
};

export function diaDe(dias, minuto) {
  return dias.find(d => minuto >= d.indice * DIA && minuto < (d.indice + 1) * DIA) ?? (minuto < (dias[0]?.inicio ?? 0) ? dias[0] : dias.at(-1));
}

// O acontecimento mais perto do minuto, se estiver a no máximo `folga` minutos dele.
export function maisProximo(eventos, minuto, folga) {
  let melhor = null;
  for (const e of eventos) if (Math.abs(e.minuto - minuto) <= folga && (!melhor || Math.abs(e.minuto - minuto) < Math.abs(melhor.minuto - minuto))) melhor = e;
  return melhor;
}

// O próximo minuto com acontecimento (sentido 1) ou o anterior (-1); com porDia, a primeira cena do dia ativo seguinte ou anterior.
export function vizinho(dias, minuto, sentido, porDia = false) {
  if (porDia) {
    const ativos = dias.filter(d => d.ativo), atual = diaDe(dias, minuto);
    const alvo = sentido > 0 ? ativos.find(d => d.indice > atual.indice) : ativos.filter(d => d.indice < atual.indice).pop();
    return alvo ? (alvo.eventos[0]?.minuto ?? alvo.de) : null;
  }
  const minutos = [...new Set(dias.flatMap(d => d.eventos.map(e => e.minuto)))].sort((a, b) => a - b);
  return (sentido > 0 ? minutos.find(x => x > minuto + .5) : minutos.filter(x => x < minuto - .5).pop()) ?? null;
}

// A janela do detalhe depois de aproximar (fator > 1) ou afastar (fator < 1) em volta de um minuto, sem sair do dia.
export function aproximar(janela, limites, fator, centro) {
  const total = limites.fim - limites.inicio;
  const largura = Math.min(total, Math.max(15, (janela.ate - janela.de) / fator));
  const proporcao = (centro - janela.de) / Math.max(1, janela.ate - janela.de);
  const de = Math.min(Math.max(limites.inicio, centro - proporcao * largura), limites.fim - largura);
  return {de, ate:de + largura};
}

// Leva a janela até o minuto, se ele saiu dela, mantendo a largura.
export function acompanhar(janela, limites, minuto) {
  if (minuto >= janela.de && minuto <= janela.ate) return janela;
  const largura = janela.ate - janela.de;
  const de = Math.min(Math.max(limites.inicio, minuto - largura * .2), limites.fim - largura);
  return {de, ate:de + largura};
}

// Passo das marcas de hora, para nunca passarem de umas oito na faixa.
export const passoDasHoras = minutos => [15, 30, 60, 120, 180, 360].find(p => minutos / p <= 8) ?? 360;

// A faixa da campanha inteira, de 0 a 1. Cada dia em que algo acontece ocupa a mesma largura (só o trecho ativo dele);
// dias seguidos sem nada viram uma pausa estreita. Assim quatro dias ou quatrocentos cabem na mesma faixa.
const PESO_PAUSA = .35;
export function faixaDaCampanha(dias) {
  const partes = [];
  for (const d of dias) {
    const anterior = partes.at(-1);
    if (d.ativo) partes.push({tipo:'dia', dias:[d], de:d.de, ate:d.ate, inicio:d.inicio, fim:d.fim});
    else if (anterior?.tipo === 'pausa') { anterior.dias.push(d); anterior.ate = anterior.fim = d.fim; }
    else partes.push({tipo:'pausa', dias:[d], de:d.inicio, ate:d.fim, inicio:d.inicio, fim:d.fim});
  }
  const total = partes.reduce((s, p) => s + (p.tipo === 'dia' ? 1 : PESO_PAUSA), 0) || 1;
  let x = 0;
  for (const p of partes) { p.x0 = x; x += (p.tipo === 'dia' ? 1 : PESO_PAUSA) / total; p.x1 = x; }
  const parteDe = minuto => partes.find(p => minuto >= p.inicio && minuto <= p.fim)
    ?? (minuto < (partes[0]?.inicio ?? 0) ? partes[0] : partes.at(-1));
  return {
    partes,
    xDe(minuto) {
      const p = parteDe(minuto);
      if (!p) return 0;
      const t = Math.min(p.ate, Math.max(p.de, minuto));
      return p.x0 + (t - p.de) / Math.max(1, p.ate - p.de) * (p.x1 - p.x0);
    },
    minutoEm(x) {
      const p = partes.find(q => x >= q.x0 && x <= q.x1) ?? (x < 0 ? partes[0] : partes.at(-1));
      return p ? p.de + Math.min(1, Math.max(0, (x - p.x0) / Math.max(1e-9, p.x1 - p.x0))) * (p.ate - p.de) : 0;
    }
  };
}

// Os meses de Harptos que a jornada toca, cada um com os seus trinta dias (três dezenas) e o festival que vem logo
// depois dele, se houver. Cada casa sabe o número do dia na linha (indice) e, se for da jornada, o dia dela.
export function mesesDoCalendario(base, dias) {
  if (!base || !dias.length) return [];
  const zero = diaCorrido(base), porIndice = new Map(dias.map(d => [d.indice, d]));
  const casa = corrido => ({corrido, indice:corrido - zero, dia:porIndice.get(corrido - zero) ?? null});
  const meses = new Map();
  for (const d of dias) {
    let data = diaDoCorrido(zero + d.indice);
    // O festival fica no mês anterior a ele.
    if (data.festival) data = diaDoCorrido(zero + d.indice - 1);
    const chave = data.ano + '/' + data.mes;
    if (meses.has(chave)) continue;
    const primeiro = diaCorrido({dia:1, mes:data.mes, ano:data.ano}), festivais = [];
    for (let k = 0; diaDoCorrido(primeiro + 30 + k)?.festival; k++)
      festivais.push({...casa(primeiro + 30 + k), nome:diaDoCorrido(primeiro + 30 + k).mes});
    meses.set(chave, {chave, mes:data.mes, ano:data.ano, casas:Array.from({length:30}, (_, k) => ({...casa(primeiro + k), numero:k + 1})), festivais});
  }
  return [...meses.values()];
}

const criar = (etiqueta, classe, texto) => {
  const no = document.createElement(etiqueta);
  if (classe) no.className = classe;
  if (texto !== undefined) no.textContent = texto;
  return no;
};
const corDoCeu = minuto => ({Noite:'#241a22', Alvorada:'#8a5a34', 'Crepúsculo':'#7a4a44'})[periodoDoDia(minuto).nome] ?? '#6b5434';
const gradiente = (de, ate) => 'linear-gradient(90deg,' + Array.from({length:13}, (_, i) => corDoCeu(de + (ate - de) * i / 12) + ' ' + Math.round(i / 12 * 100) + '%').join(',') + ')';
const quantos = n => n + (n === 1 ? ' acontecimento' : ' acontecimentos');
const botaoComIcone = (classe, titulo, icone) => {
  const b = criar('button', classe), i = criar('i', 'fa-solid ' + icone);
  b.type = 'button'; b.title = titulo; b.setAttribute('aria-label', titulo);
  i.setAttribute('aria-hidden', 'true');
  b.append(i);
  return b;
};

// aoIr(minuto, {suave}) leva o tempo até o minuto; aoParar() interrompe a reprodução quando a pessoa pega a régua.
export function linhaDoTempo({aoIr, aoParar, aoReviver = null}) {
  const raiz = criar('div', 'linha-dupla');
  // Botão do calendário, para a barra de controles: alterna entre o modo resumido e o expandido.
  const botao = botaoComIcone('salto alternar abrir-calendario', 'Abrir o almanaque de Harptos', 'fa-calendar-days');
  botao.setAttribute('aria-expanded', 'false');

  // Modo resumido: a campanha inteira.
  const campanha = criar('div', 'faixa-campanha');
  campanha.setAttribute('role', 'slider');
  campanha.setAttribute('aria-label', 'A campanha inteira; arraste para ir a qualquer dia');
  const partesNo = criar('div', 'partes-campanha'), mesesNo = criar('div', 'meses-campanha'), cursorCampanha = criar('div', 'cursor-campanha');
  campanha.append(partesNo, mesesNo, cursorCampanha);

  // Modo expandido: o almanaque de Harptos, um livro aberto com o mês à esquerda e o dia escolhido à direita.
  const calendario = criar('div', 'calendario-harptos');
  calendario.hidden = true;
  const antes = botaoComIcone('salto', 'Mês anterior', 'fa-chevron-left'), depois = botaoComIcone('salto', 'Próximo mês', 'fa-chevron-right');
  const tituloMes = criar('b', 'titulo-mes'), hoje = criar('button', 'ir-hoje', 'Hoje');
  hoje.type = 'button';
  hoje.title = 'Voltar ao mês do dia em que o tempo está';
  const cabecaCal = criar('div', 'cabeca-calendario');
  cabecaCal.append(antes, tituloMes, hoje, depois);
  const grade = criar('div', 'grade-calendario');
  grade.setAttribute('role', 'grid');
  const festivaisNo = criar('div', 'festivais-calendario');
  const paginaMes = criar('div', 'pagina-mes'), paginaDia = criar('div', 'pagina-dia');
  paginaMes.append(cabecaCal, grade, festivaisNo);
  calendario.append(paginaMes, paginaDia);

  // O dia escolhido, nos dois modos.
  const detalhe = criar('div', 'detalhe-dia');
  detalhe.tabIndex = 0;
  detalhe.setAttribute('role', 'slider');
  detalhe.setAttribute('aria-label', 'Hora do dia; setas pulam de acontecimento em acontecimento, Shift com as setas pula um dia');
  const nomeDoDia = criar('span', 'nome-do-dia'), horas = criar('div', 'horas-detalhe'), marcos = criar('div', 'marcos-detalhe'), cursor = criar('div', 'cursor-tempo'), dica = criar('div', 'dica-tempo');
  dica.hidden = true;
  detalhe.append(nomeDoDia, horas, marcos, cursor, dica);
  const ajuda = criar('small', 'ajuda-detalhe', 'Arraste para mover o tempo · roda do mouse aproxima · clique duplo mostra o dia inteiro');
  // As horas do dia flutuam sobre a régua quando o mouse passa por ela (ou o teclado entra); no almanaque, ficam à vista.
  const horasDoDia = criar('div', 'horas-do-dia');
  horasDoDia.append(detalhe, ajuda);
  raiz.append(campanha, calendario, horasDoDia);

  let dias = [], faixa = null, meses = [], mesVisto = 0, dia = null, janela = null, minuto = 0, vale = () => true, arrastando = null;
  const expandido = () => botao.getAttribute('aria-expanded') === 'true';
  const xDe = t => (t - janela.de) / Math.max(1, janela.ate - janela.de) * 100;
  const fracaoNo = (no, clientX) => { const r = no.getBoundingClientRect(); return Math.min(1, Math.max(0, (clientX - r.left) / Math.max(1, r.width))); };
  const minutoNoPonto = clientX => janela.de + fracaoNo(detalhe, clientX) * (janela.ate - janela.de);
  const folgaEmMinutos = () => FOLGA_PX / Math.max(1, detalhe.getBoundingClientRect().width) * (janela.ate - janela.de);
  const mesDoIndice = indice => Math.max(0, meses.findIndex(x => [...x.casas, ...x.festivais].some(c => c.indice === indice)));
  // Ir a um dia: fica na mesma hora se ela cabe nele; se não, vai à primeira coisa que acontece nele.
  const irAoDia = d => { aoParar(); escolher(d); aoIr(minuto >= d.inicio && minuto <= d.fim ? minuto : (d.eventos.find(vale)?.minuto ?? d.de), {suave:true}); };

  function pintarCampanha() {
    partesNo.replaceChildren(...faixa.partes.map(p => {
      const parte = criar('span', 'parte-' + p.tipo);
      parte.style.left = p.x0 * 100 + '%';
      parte.style.width = (p.x1 - p.x0) * 100 + '%';
      if (p.tipo === 'pausa') {
        parte.title = p.dias.length === 1 ? p.dias[0].rotulo + ' · nada registrado' : p.dias.length + ' dias sem nada registrado (' + p.dias[0].rotulo + ' a ' + p.dias.at(-1).rotulo + ')';
        return parte;
      }
      const [d] = p.dias;
      parte.dataset.indice = d.indice;
      parte.title = d.rotulo + ' · ' + quantos(d.eventos.filter(vale).length);
      parte.append(criar('b', 'numero-dia', d.rotulo.split(' ')[0]));
      for (const e of d.eventos) {
        const traco = criar('i', vale(e) ? '' : 'fora');
        traco.style.left = (e.minuto - p.de) / Math.max(1, p.ate - p.de) * 100 + '%';
        parte.append(traco);
      }
      return parte;
    }));
    // O nome do mês aparece onde ele começa na faixa.
    let ultimo = '';
    mesesNo.replaceChildren(...faixa.partes.filter(p => p.tipo === 'dia').flatMap(p => {
      const mes = p.dias[0].rotulo.replace(/^\d+ de /, '');
      if (mes === ultimo) return [];
      ultimo = mes;
      const rotulo = criar('span', '', mes);
      rotulo.style.left = p.x0 * 100 + '%';
      return [rotulo];
    }));
  }

  function pintarCalendario() {
    const mes = meses[mesVisto];
    if (!mes) return;
    tituloMes.textContent = mes.mes + ' · ' + mes.ano + ' CV';
    antes.disabled = mesVisto === 0;
    depois.disabled = mesVisto === meses.length - 1;
    const maximo = Math.max(1, ...dias.flatMap(d => porHora(d, vale)));
    const pintarCasa = (c, rotulo, classe) => {
      const b = criar('button', 'casa' + (classe ? ' ' + classe : ''));
      b.type = 'button';
      b.setAttribute('role', 'gridcell');
      b.append(criar('span', 'numero', rotulo));
      if (!c.dia) { b.disabled = true; b.title = 'Fora da jornada'; b.classList.add('fora'); return b; }
      const n = c.dia.eventos.filter(vale).length;
      b.dataset.indice = c.dia.indice;
      b.title = c.dia.rotulo + ' · ' + (c.dia.ativo ? quantos(n) : 'nada registrado');
      if (!c.dia.ativo) b.classList.add('vazio');
      if (n) {
        const barras = criar('span', 'barras');
        for (const k of porHora(c.dia, vale)) { const barra = criar('i'); barra.style.height = (k ? 20 + k / maximo * 80 : 0) + '%'; barras.append(barra); }
        b.append(barras, criar('span', 'contagem', String(n)));
      }
      b.onclick = () => irAoDia(c.dia);
      return b;
    };
    grade.replaceChildren(...[0, 1, 2].map(dezena => {
      const linha = criar('div', 'dezena');
      linha.setAttribute('role', 'row');
      linha.append(criar('span', 'nome-dezena', (dezena + 1) + 'ª'));
      for (const c of mes.casas.slice(dezena * 10, dezena * 10 + 10)) linha.append(pintarCasa(c, String(c.numero), ''));
      return linha;
    }));
    festivaisNo.replaceChildren(...mes.festivais.map(f => pintarCasa(f, f.nome, 'festival')));
    festivaisNo.hidden = !mes.festivais.length;
    marcarCalendario();
    pintarPaginaDia();
  }

  // Página do dia no almanaque: todas as cenas do dia escolhido, em ordem; clicar numa leva até ela.
  function pintarPaginaDia() {
    paginaDia.replaceChildren();
    if (!dia) return;
    const n = dia.eventos.filter(vale).length;
    paginaDia.append(criar('b', 'titulo-dia', dia.rotulo), criar('small', 'resumo-dia', dia.ativo ? quantos(n) + ' · ' + horaTexto(dia.de) + ' a ' + horaTexto(dia.ate) : 'Nada registrado'));
    const lista = criar('ol', 'cenas-do-dia');
    for (const e of dia.eventos) {
      const item = criar('li'), ir = criar('button', 'cena-do-dia' + (vale(e) ? '' : ' fora'));
      ir.type = 'button';
      ir.dataset.minuto = e.minuto;
      ir.append(criar('small', '', horaTexto(e.minuto)), criar('span', '', e.titulo));
      ir.onclick = () => { aoParar(); aoIr(e.minuto, {suave:true}); };
      item.append(ir);
      lista.append(item);
    }
    paginaDia.append(lista);
    if (aoReviver && dia.ativo) {
      const reviver = botaoComIcone('reviver-dia', 'Reviver este dia do começo ao fim', 'fa-play');
      reviver.append(criar('span', '', 'Reviver este dia'));
      reviver.onclick = () => aoReviver(dia);
      paginaDia.append(reviver);
    }
    marcarPaginaDia();
  }
  function marcarPaginaDia() {
    const cenas = [...paginaDia.querySelectorAll('.cena-do-dia')];
    const atual = cenas.filter(c => Number(c.dataset.minuto) <= minuto + .01).at(-1);
    for (const c of cenas) c.classList.toggle('agora', c === atual);
    // A cena da hora fica à vista na lista, sem rolar o resto da página.
    const lista = paginaDia.querySelector('.cenas-do-dia'), item = atual?.parentElement;
    if (lista && item && (item.offsetTop < lista.scrollTop || item.offsetTop + item.offsetHeight > lista.scrollTop + lista.clientHeight))
      lista.scrollTop = item.offsetTop - lista.clientHeight / 2;
  }

  function marcarCalendario() {
    for (const casa of calendario.querySelectorAll('.casa[data-indice]')) {
      const indice = Number(casa.dataset.indice);
      casa.setAttribute('aria-selected', String(indice === dia?.indice));
      casa.classList.toggle('agora', minuto >= indice * DIA && minuto < (indice + 1) * DIA);
    }
  }

  function pintarDetalhe() {
    detalhe.style.setProperty('--ceu', gradiente(janela.de, janela.ate));
    nomeDoDia.textContent = dia.rotulo;
    const passo = passoDasHoras(janela.ate - janela.de);
    horas.replaceChildren();
    for (let t = Math.ceil(janela.de / passo) * passo; t <= janela.ate; t += passo) {
      const marca = criar('span', 'hora-marca', horaTexto(t));
      marca.style.left = xDe(t) + '%';
      horas.append(marca);
    }
    marcos.replaceChildren(...dia.eventos.filter(e => e.minuto >= janela.de && e.minuto <= janela.ate).map(e => {
      const marco = criar('span', 'marco' + (vale(e) ? '' : ' fora'));
      marco.style.left = xDe(e.minuto) + '%';
      marco.dataset.minuto = e.minuto;
      return marco;
    }));
    posicionar();
  }

  function posicionar() {
    if (!janela) return;
    cursor.hidden = !(minuto >= janela.de && minuto <= janela.ate);
    cursor.style.left = xDe(minuto) + '%';
    for (const marco of marcos.children) marco.classList.toggle('passado', Number(marco.dataset.minuto) <= minuto + .01);
    cursorCampanha.style.left = faixa.xDe(minuto) * 100 + '%';
    const hoje = String(diaDe(dias, minuto).indice);
    for (const parte of partesNo.children) parte.classList.toggle('atual', parte.dataset.indice === hoje);
    campanha.setAttribute('aria-valuetext', horaTexto(minuto) + ', ' + diaDe(dias, minuto).rotulo);
    detalhe.setAttribute('aria-valuetext', horaTexto(minuto) + (dia ? ', ' + dia.rotulo : ''));
    if (expandido()) { marcarCalendario(); marcarPaginaDia(); }
  }

  function escolher(d) {
    if (d !== dia || !janela) { dia = d; janela = {de:d.de, ate:d.ate}; }
    pintarDetalhe();
    // No calendário, troca de mês quando o dia escolhido está em outro.
    if (expandido() && mesDoIndice(d.indice) !== mesVisto) { mesVisto = mesDoIndice(d.indice); pintarCalendario(); }
    else if (expandido()) pintarPaginaDia();
  }

  function expandir(sim) {
    botao.setAttribute('aria-expanded', String(sim));
    botao.title = sim ? 'Fechar o almanaque e voltar à linha da campanha' : 'Abrir o almanaque de Harptos';
    botao.setAttribute('aria-label', botao.title);
    raiz.classList.toggle('expandida', sim);
    calendario.hidden = !sim;
    campanha.hidden = sim;
    if (sim) { mesVisto = mesDoIndice(dia?.indice ?? dias[0].indice); pintarCalendario(); }
  }
  botao.onclick = () => expandir(!expandido());
  antes.onclick = () => { mesVisto = Math.max(0, mesVisto - 1); pintarCalendario(); };
  depois.onclick = () => { mesVisto = Math.min(meses.length - 1, mesVisto + 1); pintarCalendario(); };
  hoje.onclick = () => { mesVisto = mesDoIndice(diaDe(dias, minuto).indice); pintarCalendario(); };

  // Faixa da campanha: arrastar percorre a campanha inteira, grudando no acontecimento mais próximo.
  const moverNaCampanha = clientX => {
    let t = faixa.minutoEm(fracaoNo(campanha, clientX));
    const d = diaDe(dias, t), parte = faixa.partes.find(p => p.dias.includes(d));
    const largura = campanha.getBoundingClientRect().width * (parte ? parte.x1 - parte.x0 : 1);
    const e = parte?.tipo === 'dia' ? maisProximo(d.eventos.filter(vale), t, FOLGA_PX / Math.max(1, largura) * (parte.ate - parte.de)) : null;
    if (e) t = e.minuto;
    aoIr(t, {suave:false});
  };
  const moverNoDia = clientX => {
    let t = minutoNoPonto(clientX);
    const e = maisProximo(dia.eventos.filter(vale), t, folgaEmMinutos());
    if (e) t = e.minuto;
    aoIr(t, {suave:false});
  };
  const mostrarDica = clientX => {
    const e = maisProximo(dia.eventos.filter(vale), minutoNoPonto(clientX), folgaEmMinutos());
    dica.hidden = !e;
    if (!e) return;
    dica.replaceChildren(criar('b', '', horaTexto(e.minuto)), criar('span', '', e.titulo));
    dica.style.left = Math.min(88, Math.max(12, xDe(e.minuto))) + '%';
  };
  for (const [no, mover] of [[campanha, moverNaCampanha], [detalhe, moverNoDia]]) {
    no.addEventListener('pointerdown', ev => {
      if (!janela) return;
      arrastando = mover;
      no.setPointerCapture?.(ev.pointerId);
      no.classList.add('arrastando');
      aoParar();
      mover(ev.clientX);
    });
    no.addEventListener('pointermove', ev => {
      if (!janela) return;
      if (arrastando === mover) mover(ev.clientX);
      if (no === detalhe) mostrarDica(ev.clientX);
      else if (!arrastando) espiarDia(ev.clientX);
    });
    const soltar = () => { arrastando = null; no.classList.remove('arrastando'); };
    no.addEventListener('pointerup', soltar);
    no.addEventListener('pointercancel', soltar);
  }
  detalhe.addEventListener('pointerleave', () => { if (!arrastando) dica.hidden = true; });
  // Passar sobre um dia da régua mostra as horas dele; ao sair, as horas voltam ao dia em que o tempo está.
  function espiarDia(clientX) {
    const d = diaDe(dias, faixa.minutoEm(fracaoNo(campanha, clientX)));
    raiz.classList.add('mostrar-horas');
    if (d.ativo && d !== dia) escolher(d);
  }
  raiz.addEventListener('pointerleave', () => {
    if (arrastando || horasDoDia.contains(document.activeElement)) return;
    raiz.classList.remove('mostrar-horas');
    const agora = dias.length ? diaDe(dias, minuto) : null;
    if (agora && agora !== dia) escolher(agora);
  });
  campanha.addEventListener('pointerdown', () => raiz.classList.add('mostrar-horas'));
  detalhe.addEventListener('wheel', ev => {
    if (!janela) return;
    ev.preventDefault();
    janela = aproximar(janela, dia, ev.deltaY < 0 ? 1.3 : 1 / 1.3, minutoNoPonto(ev.clientX));
    pintarDetalhe();
  }, {passive:false});
  detalhe.addEventListener('dblclick', () => { if (dia) { janela = {de:dia.inicio, ate:dia.fim}; pintarDetalhe(); } });
  detalhe.addEventListener('keydown', ev => {
    if (!dia) return;
    let alvo = null;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') alvo = vizinho(dias, minuto, ev.key === 'ArrowRight' ? 1 : -1, ev.shiftKey);
    else if (ev.key === 'Home') alvo = dia.de;
    else if (ev.key === 'End') alvo = dia.ate;
    else return;
    ev.preventDefault();
    if (alvo !== null) { aoParar(); aoIr(alvo, {suave:true}); }
  });

  return {
    raiz, botao,
    definir(m) {
      dias = m ? diasDaLinha(m) : [];
      dia = null; janela = null;
      raiz.hidden = botao.hidden = !dias.length;
      if (!dias.length) return;
      faixa = faixaDaCampanha(dias);
      meses = mesesDoCalendario(m.dia, dias);
      botao.disabled = !meses.length;
      if (!meses.length && expandido()) expandir(false);
      pintarCampanha();
      if (expandido()) pintarCalendario();
    },
    // O tempo mudou: troca de dia quando ele passa para outro e acompanha o cursor dentro do dia.
    atualizar(novo) {
      minuto = novo;
      if (!dias.length) return;
      const d = diaDe(dias, minuto);
      if (d !== dia) escolher(d);
      else {
        const seguida = acompanhar(janela, dia, minuto);
        if (seguida !== janela) { janela = seguida; pintarDetalhe(); } else posicionar();
      }
    },
    // Só os acontecimentos com algum dos personagens visíveis ficam fortes.
    filtrar(visiveis) {
      vale = visiveis ? e => !e.quem || e.quem.some(id => visiveis.has(id)) : () => true;
      if (!dias.length) return;
      pintarCampanha();
      if (expandido()) pintarCalendario();
      if (dia) pintarDetalhe();
    },
    dia: () => dia,
    vizinho: (sentido, porDia) => vizinho(dias, minuto, sentido, porDia)
  };
}
