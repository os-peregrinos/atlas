import { validarEntidades } from './atlas/contrato.js';
import {readFile, readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {validarAtlas} from './atlas/nucleo.js';

export async function projetarCampanha(raiz) {
  const ler = async caminho => JSON.parse(await readFile(join(raiz,caminho),'utf8'));
  const {campaign_id:campanha} = await ler('campaign.json');
  const {versao,mundo,destino,locais,entidades} = await ler('campanha/cartografia/atlas.json');
  const pasta = 'campanha/cronologia/arquivos-json/Locais';
  const indice = new Map();
  for (const arquivo of await readdir(join(raiz,pasta))) {
    if (!arquivo.endsWith('.json')) continue;
    const registro = await ler(join(pasta,arquivo));
    if (indice.has(registro.id)) throw Error('Dossiê duplicado: '+registro.id);
    indice.set(registro.id, registro);
  }
  const linha = await readFile(join(raiz,'campanha/cronologia/LinhaDoTempo.md'),'utf8');
  const datas = new Map();
  for (const trecho of linha.split('\n')) {
    const data = trecho.match(/^\*\*(.+? CV)\s/)?.[1];
    if (data) datas.set(data,trecho);
  }
  return validarAtlas({versao,campanha,mundo,destino,...(entidades!==undefined ? {entidades:validarEntidades(entidades,campanha,mundo)} : {}),locais:locais.map(local=>{
    const registro = indice.get(local.id);
    const marco = registro?.historico.find(h=>h.revelacao.episodio===local.episodio)?.revelacao;
    const data = marco?.data.texto;
    const dia = datas.get(data);
    if (!dia || ![...dia.matchAll(/EP\s*(\d+)(?:\s*[-–]\s*(\d+))?/gi)].some(([,a,b])=>
      local.episodio>=Number(a) && local.episodio<=Number(b??a))) {
      throw Error('Confira a data do episódio na Linha do Tempo e no dossiê: '+local.id);
    }
    const {id,episodio,gravacao,situacao,precisao,geometria,fonte} = local;
    return {id,episodio,gravacao,situacao,precisao,geometria,...(fonte ? {fonte} : {}),
      nome:registro.titulo,data,horario:marco.horario.texto};
  })});
}
