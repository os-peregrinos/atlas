import { periodoDoDia } from './tempo.js';
const eventos = ['canvasReady','calendaria.ready','calendaria.dateTimeChange','calendaria.calendarSwitched',
  'calendaria.calendarUpdated','calendaria.clockStartStop','calendaria.clockUpdate',
  'calendaria.weatherChange','calendaria.weatherPeriodChange'];
// Faixa do calendário como painel de jogo: data e hora em destaque e cada informação do Calendaria
// como um selo com ícone (período, estação, tempo, temperatura, sol, lua e se o tempo corre).
const traduzir = texto => { try { return game.i18n?.localize?.(texto) ?? texto; } catch { return texto; } };
// Quando o Calendaria não traz a tradução, a chave vira a palavra do mundo em português.
const palavras = {Clear:'Céu limpo', Sunny:'Ensolarado', PartlyCloudy:'Parcialmente nublado', Cloudy:'Nublado', Overcast:'Encoberto',
  Drizzle:'Garoa', Rain:'Chuva', HeavyRain:'Chuva forte', Thunderstorm:'Tempestade', Storm:'Tempestade', Fog:'Neblina', Mist:'Bruma',
  Snow:'Neve', HeavySnow:'Neve forte', Blizzard:'Nevasca', Sleet:'Chuva com neve', Hail:'Granizo', Windy:'Ventania', Wind:'Vento',
  Heatwave:'Onda de calor', Hot:'Calor', Cold:'Frio'};
const limpo = texto => {
  const t = traduzir(texto ?? '');
  if (!/^[A-Z]+(\.\w+)+$/.test(t)) return t;
  const chave = t.split('.').pop();
  return palavras[chave] ?? chave.replace(/([a-z])([A-Z])/g,'$1 $2');
};
function hora(valor) {
  const minutos = Math.round(valor*60);
  return [Math.floor(minutos/60)%24,minutos%60].map(n=>String(n).padStart(2,'0')).join(':');
}
const iconeDoTempo = (tempo, rotulo) => {
  const proprio = String(tempo?.icon ?? '').match(/fa-[\w-]+/g)?.find(c => !['fa-solid','fa-regular','fa-fw'].includes(c));
  if (proprio) return proprio;
  const t = (rotulo+' '+(tempo?.id ?? '')).toLowerCase();
  return /tempest|storm|trov|thunder/.test(t) ? 'fa-cloud-bolt' : /neve|snow|nevasc|blizzard/.test(t) ? 'fa-snowflake'
    : /chuv|rain|garoa|drizzle/.test(t) ? 'fa-cloud-rain' : /nebl|fog|mist|bruma/.test(t) ? 'fa-smog'
    : /vent|wind/.test(t) ? 'fa-wind' : /nubl|cloud|encob|overcast/.test(t) ? 'fa-cloud' : 'fa-sun';
};
const iconeDaEstacao = nome => /primav|spring/i.test(nome) ? 'fa-seedling' : /ver[aã]o|summer/i.test(nome) ? 'fa-sun'
  : /outon|autumn|fall/i.test(nome) ? 'fa-leaf' : /invern|winter/i.test(nome) ? 'fa-snowflake' : 'fa-calendar-days';
const iconeDaLua = fase => /nova|new/i.test(fase) ? 'fa-circle' : /cheia|full/i.test(fase) ? 'fa-circle-half-stroke' : 'fa-moon';

export function resumoCalendario(api) {
  const bruta = api?.formatDate(null,'DD MMMM YYYY');
  if (!bruta) return null;
  const data = String(bruta).replace(/^(\d+)\s+(.+?)\s+(-?\d+)$/, (_, d, m, a) => Number(d)+' de '+m+' de '+a);
  const horas = api.formatDate(null,'time24');
  const [h, m] = String(horas).split(':').map(Number);
  const periodo = Number.isFinite(h) ? periodoDoDia(h*60+(m||0)) : null;
  const tempo = api.getCurrentWeather?.();
  const rotuloTempo = tempo?.label ? limpo(tempo.label) : '';
  const temperatura = api.getTemperature?.()?.celsius;
  const nascer = api.getSunrise?.(), por = api.getSunset?.();
  const estacao = api.getCurrentSeason?.()?.name;
  const ativo = api.isClockRunning?.();
  const selos = [
    periodo && {icone:periodo.icone, texto:periodo.nome, dica:'Período do dia'},
    estacao && {icone:iconeDaEstacao(estacao), texto:limpo(estacao), dica:'Estação'},
    rotuloTempo && {icone:iconeDoTempo(tempo, rotuloTempo), texto:rotuloTempo, dica:'Tempo'},
    Number.isFinite(temperatura) && {icone:'fa-temperature-half', texto:String(api.formatTemperature?.(temperatura) ?? Math.round(temperatura)+' °C'), dica:'Temperatura'},
    Number.isFinite(nascer) && {icone:'fa-sun', texto:hora(nascer), dica:'Alvorada'},
    Number.isFinite(por) && {icone:'fa-cloud-moon', texto:hora(por), dica:'Ocaso'},
    ...(api.getAllMoonPhases?.() ?? []).filter(l => l?.name).map(l => ({icone:iconeDaLua(l.name), texto:limpo(l.name).replace(/^Lua\s+/,''), dica:limpo(l.moonName ?? 'Lua')}))
  ].filter(Boolean);
  return {data, hora:String(horas), periodo, selos, correndo: typeof ativo === 'boolean' ? ativo : null};
}

const no = (etiqueta, classe, texto) => { const n = document.createElement(etiqueta); if (classe) n.className = classe; if (texto !== undefined) n.textContent = texto; return n; };
const icone = classe => { const i = no('i', 'fa-solid '+classe); i.setAttribute('aria-hidden','true'); return i; };

export function acompanharCalendario(secao, modulo) {
  if (!game.modules.get(modulo)?.active) return;
  const faixa = no('div', 'calendario');
  const botao = no('button', 'data-do-mundo'); botao.type = 'button';
  botao.title = 'Abrir o calendário';
  botao.onclick = ()=>globalThis.CALENDARIA?.api?.showBigCal?.();
  const selos = no('div', 'selos-do-dia');
  const corre = no('span', 'tempo-corre');
  faixa.append(botao, selos, corre);
  secao.querySelector('header').after(faixa);
  let ultimo = '';
  function atualizar() {
    try {
      const r = resumoCalendario(globalThis.CALENDARIA?.api);
      faixa.hidden = !r;
      if (!r) return;
      const chave = JSON.stringify(r);
      if (chave === ultimo) return;
      ultimo = chave;
      botao.replaceChildren(icone(r.periodo?.icone ?? 'fa-calendar-days'), no('span', 'dia', r.data), no('b', 'hora', r.hora));
      selos.replaceChildren(...r.selos.map(s => { const e = no('span', 'selo-dia'); e.title = s.dica; e.append(icone(s.icone), no('span', '', s.texto)); return e; }));
      corre.hidden = r.correndo === null;
      corre.replaceChildren(icone(r.correndo ? 'fa-hourglass-half' : 'fa-hourglass'), no('span', '', r.correndo ? 'O tempo corre' : 'Tempo parado'));
      corre.classList.toggle('ativo', Boolean(r.correndo));
    } catch { faixa.hidden = true; }
  }
  atualizar();
  for (const evento of eventos) Hooks.on(evento,atualizar);
  return ()=>{ for (const evento of eventos) Hooks.off(evento,atualizar); };
}
