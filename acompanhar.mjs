import {watch} from 'node:fs';
import {join} from 'node:path';
import {projetarCampanha} from './campanha.mjs';

// Observa diretórios para também detectar gravações por troca de arquivo.
export function acompanhar(raiz, receber, avisar, inicial = null) {
  const controle = new AbortController();
  const {signal} = controle;
  let ultima = JSON.stringify(inicial);
  let temporizador, ocupado = false, pendente = false, falhou = false;
  function agendar() {
    clearTimeout(temporizador);
    if (!signal.aborted) temporizador = setTimeout(atualizar, 300);
  }
  async function atualizar() {
    if (ocupado) { pendente = true; return; }
    ocupado = true;
    try {
      const dados = await projetarCampanha(raiz);
      const atual = JSON.stringify(dados);
      if (!signal.aborted && (falhou || atual !== ultima)) {
        await receber(dados);
        ultima = atual;
        falhou = false;
      }
    } catch (erro) {
      falhou = true;
      if (!signal.aborted) avisar(erro);
    } finally {
      ocupado = false;
      if (pendente) { pendente = false; agendar(); }
    }
  }
  function parar() {
    controle.abort();
    clearTimeout(temporizador);
  }
  try {
    for (const [pasta, nome] of [
      ['.', 'campaign.json'],
      ['campanha/cartografia', 'atlas.json'],
      ['campanha/cronologia', 'LinhaDoTempo.md'],
      ['campanha/cronologia/arquivos-json/Locais', null]
    ]) {
      watch(join(raiz,pasta), {signal}, (_, arquivo) => {
        if (!arquivo || (nome ? arquivo === nome : arquivo.endsWith('.json'))) agendar();
      }).on('error', erro => { parar(); avisar(erro, true); });
    }
  } catch (erro) { parar(); throw erro; }
  void atualizar();
  return parar;
}
