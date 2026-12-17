const eventos = ['canvasReady','calendaria.ready','calendaria.dateTimeChange','calendaria.calendarSwitched',
  'calendaria.calendarUpdated','calendaria.clockStartStop','calendaria.clockUpdate',
  'calendaria.weatherChange','calendaria.weatherPeriodChange'];
const periodos = {morning:'Manhã',afternoon:'Tarde',evening:'Entardecer',night:'Noite'};
function hora(valor) {
  const minutos = Math.round(valor*60);
  return [Math.floor(minutos/60)%24,minutos%60].map(n=>String(n).padStart(2,'0')).join(':');
}

export function resumoCalendario(api) {
  const data = api?.formatDate(null,'DD MMMM YYYY');
  if (!data) return null;
  const tempo = api.getCurrentWeather?.();
  const temperatura = api.getTemperature?.()?.celsius;
  const nascer = api.getSunrise?.(), por = api.getSunset?.();
  const ativo = api.isClockRunning?.();
  const informacoes = [
    periodos[api.getCurrentWeatherPeriod?.()],api.getCurrentSeason?.()?.name,tempo?.label,
    Number.isFinite(temperatura) && (api.formatTemperature?.(temperatura) ?? temperatura+' °C'),
    Number.isFinite(nascer) && 'Alvorada '+hora(nascer), Number.isFinite(por) && 'Ocaso '+hora(por),
    ...(api.getAllMoonPhases?.() ?? []).map(lua=>lua?.name && (lua.moonName ?? 'Lua')+' · '+lua.name),
    typeof ativo==='boolean' && (ativo?'Em curso':'Pausado')
  ];
  return {data:data+' · '+api.formatDate(null,'time24'),detalhes:informacoes.filter(Boolean).join('  ·  ')};
}

export function acompanharCalendario(secao, modulo) {
  if (!game.modules.get(modulo)?.active) return;
  const faixa = document.createElement('div');
  faixa.className = 'calendario';
  const botao = document.createElement('button');
  botao.title = 'Abrir calendário';
  botao.onclick = ()=>globalThis.CALENDARIA?.api?.showBigCal?.();
  const relogio = document.createElement('time');
  botao.append(relogio);
  const detalhes = document.createElement('span');
  faixa.append(botao,detalhes);
  secao.querySelector('header').after(faixa);
  function atualizar() {
    try {
      const resumo = resumoCalendario(globalThis.CALENDARIA?.api);
      faixa.hidden = !resumo;
      if (!resumo) return;
      if (relogio.textContent!==resumo.data) relogio.textContent = resumo.data;
      if (detalhes.textContent!==resumo.detalhes) detalhes.textContent = resumo.detalhes;
    } catch { faixa.hidden = true; }
  }
  atualizar();
  for (const evento of eventos) Hooks.on(evento,atualizar);
  return ()=>{ for (const evento of eventos) Hooks.off(evento,atualizar); };
}
