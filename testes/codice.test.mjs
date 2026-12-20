import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { montarCodice, procurar, quando, juntarVisoes } from '../atlas/codice.js';

// Dados fictícios: nenhum nome da campanha.
const h = (horario, local, descricao, extra = {}) => ({episodio:1, data:'3 de Mês de 1 CV', horario, local, tipo:'Aparição', certeza:'Confirmado', descricao, ...extra});
const registros = [
  {id:'l1', categoria:'local', nome:'Moinho Azul', resumo:'Um moinho.', historico:[h('08h00m','Moinho Azul, Vale Verde','O grupo chega ao moinho.')]},
  {id:'l2', categoria:'local', nome:'Vale Verde', historico:[h('07h00m','Vale Verde','O vale.')]},
  {id:'n1', categoria:'npc', nome:'Orla Ventania', resumo:'Moleira do lugar.', historico:[h('08h00m','Moinho Azul, Vale Verde','Orla recebe o grupo.')],
    rumores:[{tipo:'Rumor', texto:'Dizem que ela guarda trigo encantado.'}, {tipo:'Questão em Aberto', texto:'Quem quebrou a pá?'}]},
  {id:'n2', categoria:'npc', nome:'Tomé', historico:[h('09h30m','Celeiro do Moinho Azul','Tomé conta que Orla sumiu à noite.')]},
  {id:'i1', categoria:'item', nome:'Pá Quebrada', historico:[h('Desconhecido','lugar nenhum','Uma pá partida.', {data:'Data Desconhecida, Desconhecido'})]}
];

test('liga fichas por cena, por menção e por lugar', () => {
  const c = montarCodice(registros, {ateEpisodio:1});
  const ligadas = id => c.ficha(id).ligacoes;
  assert.ok(ligadas('n1').includes('l1'), 'a moleira está no moinho');
  assert.ok(ligadas('n2').includes('n1'), 'Tomé cita Orla pelo primeiro nome');
  assert.ok(ligadas('n2').includes('l1'), 'o celeiro do moinho conta como o moinho');
  assert.ok(!ligadas('n1').includes('l2'), 'fica com o lugar mais específico do endereço');
  assert.deepEqual(ligadas('i1'), []);
});

test('a ficha do lugar mostra o que se passou nele, em ordem', () => {
  const c = montarCodice(registros, {ateEpisodio:1});
  assert.deepEqual(c.ficha('l1').passagens.map(p => p.registro), ['n1', 'n2']);
  assert.equal(c.ficha('l1').passagens[1].quando, '3 de Mês de 1 CV, 09h30');
});

test('fala a língua do mundo: datas incertas, pistas e placar', () => {
  const c = montarCodice(registros, {ateEpisodio:1});
  assert.equal(quando({data:'Data Desconhecida, Desconhecido', horario:'Desconhecido'}), 'Data incerta');
  assert.deepEqual(c.ficha('n1').pistas.map(p => p.tipo), ['Sussurro', 'Mistério']);
  assert.equal(c.ficha('n1').historico[0].certeza, 'Visto');
  assert.equal(c.ficha('n1').tipo.rotulo, 'Rostos');
  assert.deepEqual(c.placar, {rostos:2, lugares:2, achados:1, pistas:2, missoes:0, novidades:5});
  assert.deepEqual(procurar(c, 'trigo').map(f => f.id), []);
  assert.deepEqual(procurar(c, 'moleira').map(f => f.id), ['n1']);
  assert.deepEqual(procurar(c, '', 'local').map(f => f.id), ['l1', 'l2']);
});

test('nada do que o diário e o mapa escrevem na tela é de bastidor', () => {
  const pasta = join(dirname(fileURLToPath(import.meta.url)), '..', 'atlas');
  const proibidas = /dossi|cronolog|transcri|minutagem|youtube|v[ií]deo|epis[oó]dio|estimativa de mesa|toril gis|\bjson\b|\bEp\. |'EP '/i;
  for (const nome of ['registros.js', 'missoes.js', 'investigacao.js', 'codice.js', 'campanha-mapa.js', 'modulo.js', 'mapa.js']) {
    const texto = readFileSync(join(pasta, nome), 'utf8');
    const literais = [...texto.matchAll(/'([^'\n]*)'|`([^`]*)`|>([^<{}\n]+)</g)].map(m => m[1] ?? m[2] ?? m[3]);
    const achados = literais.filter(l => proibidas.test(l) && !/^[\w.:/-]+$/.test(l) && !/\.json|application\/json/.test(l));
    assert.deepEqual(achados, [], nome);
  }
});

test('junta dois personagens do mesmo jogador e diz quem viu cada coisa', () => {
  const mapa = (id, t) => ({inicio:t, fim:t+10, personagens:{[id]:{nome:id, cor:'#fff'}}, pontos:[{id:'p'+t}], areas:[], linhas:[], arvores:[],
    trechos:[{id:'t'+t}], eventos:[{ordem:t, minuto:t}]});
  const a = {tipo:'personagem', diario:'a', nome:'Ana Alfa', ate_episodio:1, registros:[registros[2]], mapa:mapa('a', 10)};
  const b = {tipo:'personagem', diario:'b', nome:'Beto Beta', ate_episodio:1, registros:[registros[2], registros[3]], mapa:mapa('b', 30)};
  const j = juntarVisoes([a, b]);
  assert.equal(j.nome, 'Ana e Beto');
  assert.deepEqual(j.registros.map(r => r.id).sort(), ['n1', 'n2']);
  assert.deepEqual(j.registros.find(r => r.id === 'n1').historico[0].quem, ['Ana', 'Beto']);
  assert.deepEqual([j.mapa.inicio, j.mapa.fim, j.mapa.trechos.length, Object.keys(j.mapa.personagens).length], [10, 40, 2, 2]);
  const c = montarCodice(j.registros, {ateEpisodio:1});
  assert.deepEqual(c.ficha('n1').historico[0].quem, ['Ana', 'Beto']);
});

test('o diário conjunto leva o fim da jornada mais recente',()=>{
  const j1 = {capitulo:1, titulo:'Um', estado:'a', pontas:'', gancho:''}, j2 = {capitulo:2, titulo:'Dois', estado:'b', pontas:'', gancho:''};
  const v = juntarVisoes([{diario:'x', nome:'Ana Alfa', registros:[], jornada:j1}, {diario:'y', nome:'Beto Beta', registros:[], jornada:j2}]);
  assert.equal(v.jornada.capitulo, 2);
});

test('os ecos do passado chegam à ficha e o diário conjunto junta ecos e cenas sem repetir', async () => {
  const { montarCodice, juntarVisoes } = await import('../atlas/codice.js');
  const eco = {titulo:'Coroação antiga', quando:'1 CV', contado_por:'Velha', contado_em:null, texto:'O rei foi coroado.'};
  const cena = {capitulo:1, tipo:'prologo', titulo:'Sombra', texto:'Uma sombra.'};
  const visao = nome => ({nome, diario:nome, ate_episodio:1, mapa:null, cenas:[cena],
    registros:[{id:'n1', categoria:'npc', nome:'Rei', ecos:[eco], historico:[]}]});
  const junta = juntarVisoes([visao('Ana Alfa'), visao('Beto Beta')]);
  assert.equal(junta.cenas.length, 1);
  const codice = montarCodice(junta.registros, {ateEpisodio:1});
  assert.deepEqual(codice.ficha('n1').ecos, [eco]);
});

test('o lugar de um pino fica dentro do lugar maior e não infla as contagens', () => {
  const c = montarCodice([...registros, {id:'ponto:1:a', categoria:'local', nome:'Roda do Moinho', pertence_a:'l1', historico:[]},
    {id:'ponto:1:b', categoria:'local', nome:'Curva', pertence_a:'sumido', historico:[]}], {ateEpisodio:1});
  assert.deepEqual(c.ficha('l1').dentro, ['ponto:1:a']);
  assert.ok(c.ficha('ponto:1:a').ligacoes.includes('l1'));
  assert.equal(c.ficha('ponto:1:b').pertence_a, null);
  assert.equal(c.placar.lugares, 3);
});
