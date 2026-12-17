import { obterMundo } from './mundos.js';
import { validarAtlas } from './nucleo.js';

const chave = 'cartografia';
function registro() {
  const diarios = game.journal.contents.filter(d => d.getFlag('atlas', chave));
  if (diarios.length > 1) throw Error('Mais de um diário do Atlas neste mundo.');
  return diarios[0];
}

export function consultar() {
  const diario = registro();
  if (!diario) {
    if (!game.user.isGM) throw Error('O mestre precisa compartilhar o diário do Atlas.');
    return {revisao:0, atlas:null};
  }
  if (!diario.testUserPermission(game.user,'OBSERVER')) throw Error('Sem acesso ao Atlas.');
  const valor = diario.getFlag('atlas', chave);
  if (!Number.isSafeInteger(valor.revisao) || valor.revisao<1) throw Error('Revisão inválida.');
  conferir(valor.atlas);
  return structuredClone(valor);
}

function conferir(dados) {
  const atlas = validarAtlas(dados);
  if (atlas.destino !== game.world.id) throw Error('Mundo de destino incompatível.');
  obterMundo(atlas.mundo);
}

let fila = Promise.resolve();
export async function sincronizar(dados, revisao) {
  const copia = structuredClone(dados);
  const tarefa = fila.then(()=>gravar(copia,revisao));
  fila = tarefa.catch(()=>{});
  return tarefa;
}

async function gravar(atlas,revisao) {
  conferir(atlas);
  const anterior = consultar();
  if (anterior.atlas && anterior.atlas.campanha !== atlas.campanha) throw Error('Campanha divergente.');
  if (anterior.revisao !== revisao) throw Error('Revisão desatualizada. Consulte o Atlas novamente.');
  const diario = registro();
  if (diario ? !diario.canUserModify(game.user,'update') : !game.user.isGM) throw Error('Sem permissão para sincronizar.');
  if (JSON.stringify(anterior.atlas) === JSON.stringify(atlas)) return anterior;
  const valor = {revisao:revisao+1, atlas};
  if (diario) await diario.setFlag('atlas', chave, valor);
  else await foundry.documents.JournalEntry.create({name:'Atlas · Cartografia',ownership:{default:0},flags:{atlas:{cartografia:valor}}});
  const salvo = consultar();
  if (JSON.stringify(salvo) !== JSON.stringify(valor)) throw Error('Não foi possível confirmar a gravação.');
  return salvo;
}
