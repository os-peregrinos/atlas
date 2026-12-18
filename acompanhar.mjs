import {watch} from 'node:fs';
import {join} from 'node:path';
import {projetarCampanha} from './campanha.mjs';

// Observa diretórios para também detectar gravações por troca de arquivo.
/** @param {((raiz: string) => Promise<unknown>) | null} [lerDiario] */
export function acompanhar(raiz, receber, avisar, inicial = null, lerDiario = null) {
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
      const atlas = await projetarCampanha(raiz);
      const dados = lerDiario ? {...atlas, diario:await lerDiario(raiz)} : atlas;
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
    for (const [pasta, nome, recursive = false] of [
      ['.', 'campaign.json'],
      ['campanha/cartografia', 'atlas.json'],
      ['campanha/cronologia', 'LinhaDoTempo.md'],
      ...(lerDiario ? [
        ['campanha/cronologia/arquivos-json', null, true],
        ['campanha/cartografia/almanaque', null],
        ['campanha/cartografia/rotas', null]
      ] : [['campanha/cronologia/arquivos-json/Locais', null]])
    ]) {
      watch(join(raiz,pasta), {signal, recursive}, (_, arquivo) => {
        if (!arquivo || (nome ? arquivo === nome : arquivo.endsWith('.json'))) agendar();
      }).on('error', erro => { parar(); avisar(erro, true); });
    }
  } catch (erro) { parar(); throw erro; }
  void atualizar();
  return parar;
}
