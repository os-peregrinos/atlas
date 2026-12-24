// Códice do diário: liga as fichas entre si e monta o que cada ficha mostra.
// Puro (sem DOM, sem Foundry): tudo sai dos registros de uma visão, então o jogador
// só liga o que o personagem dele presenciou.

export const tipos = {
  npc:       {rotulo:'Rostos',          um:'Rosto',      icone:'fa-user',          cor:'rosto'},
  local:     {rotulo:'Lugares',         um:'Lugar',      icone:'fa-location-dot',  cor:'lugar'},
  item:      {rotulo:'Achados',         um:'Achado',     icone:'fa-gem',           cor:'achado'},
  documento: {rotulo:'Escritos',        um:'Escrito',    icone:'fa-scroll',        cor:'escrito'},
  sociedade: {rotulo:'Grupos e ordens', um:'Grupo',      icone:'fa-shield-halved', cor:'grupo'},
  missao:    {rotulo:'Missões',         um:'Missão',     icone:'fa-flag',          cor:'missao'},
  criatura:  {rotulo:'Bestiário',       um:'Criatura',   icone:'fa-paw',           cor:'criatura'},
  divindade: {rotulo:'Divindades',      um:'Divindade',  icone:'fa-sun',           cor:'divindade'},
  magia:     {rotulo:'Magias',          um:'Magia',      icone:'fa-wand-sparkles', cor:'magia'},
  combate:   {rotulo:'Batalhas',        um:'Batalha',    icone:'fa-khanda',        cor:'combate'}
};
export const ordemDosTipos = ['npc','local','item','documento','sociedade','missao','criatura','divindade','magia','combate'];

const certezas = {Confirmado:'Visto', 'Provável':'Provável', Suspeito:'Suspeita', Desconhecido:'Incerto'};
const momentos = {'Aparição':'Encontro', 'Revelação':'Revelação', 'Mudança':'Mudança'};
const pistas = {Rumor:'Sussurro', 'Questão em Aberto':'Mistério'};

export const normalizar = texto => String(texto ?? '').normalize('NFD').replace(/\p{M}/gu,'')
  .replace(/[^\p{L}\p{N}' ]/gu,' ').replace(/\s+/g,' ').trim().toLowerCase();

const incerto = texto => !texto || /desconhecid/i.test(texto);
export function quando(h) {
  const data = incerto(h.data) ? 'Data incerta' : h.data;
  const hora = incerto(h.horario) ? '' : h.horario.replace(/m$/,'');
  return hora ? data+', '+hora : data;
}
const minutos = h => {
  const m = /(\d{1,2})h(\d{2})/.exec(h.horario ?? '');
  return m ? Number(m[1])*60+Number(m[2]) : Infinity;
};
const cronologico = (a, b) => (a.episodio??0)-(b.episodio??0) || minutos(a)-minutos(b);

export const certeza = valor => certezas[valor] ?? valor ?? '';
export const momento = valor => momentos[valor] ?? valor ?? '';
export const pista = valor => pistas[valor] ?? valor ?? '';

// Palavras genéricas que nunca servem de apelido para um rosto.
const genericas = new Set(['o','a','os','as','um','uma','jovem','idosa','idoso','velho','velha','dono','dona','madame','primeiro',
  'seis','tres','dois','duas','quatro','cinco','criancas','crianca','humano','humana','anao','ana','cacador','cornigero',
  'meio','meio elfo','filhos','senhor','senhora','lorde','mestre','irmao','irma']);

function nomesDe(registro) {
  const nome = normalizar(registro.nome);
  const lista = [nome];
  if (registro.categoria === 'npc') {
    const [primeiro] = nome.split(' ');
    if (primeiro && primeiro.length >= 3 && !genericas.has(primeiro) && primeiro !== nome) lista.push(primeiro);
  }
  return lista;
}
const contem = (texto, nome) => (' '+texto+' ').includes(' '+nome+' ');

// O lugar de uma entrada: o primeiro trecho do endereço ("Celeiro do Moinho, Vale...")
// que cita um Lugar conhecido, ficando com o nome mais longo (o mais específico).
function lugarDe(textoLocal, lugares) {
  for (const trecho of String(textoLocal ?? '').split(',')) {
    const t = normalizar(trecho);
    const achados = lugares.filter(l => contem(t, normalizar(l.nome)));
    if (achados.length) return achados.sort((a,b)=>b.nome.length-a.nome.length)[0];
  }
  return null;
}

// Monta o códice de uma visão: fichas, ligações e o que se passou em cada lugar.
export function montarCodice(registros, {ateEpisodio} = {}) {
  const porId = new Map(registros.map(r => [r.id, r]));
  const lugares = registros.filter(r => r.categoria === 'local');
  const ligacoes = new Map(registros.map(r => [r.id, new Set()]));
  const ligar = (a, b) => { if (a !== b && porId.has(a) && porId.has(b)) { ligacoes.get(a).add(b); ligacoes.get(b).add(a); } };
  const passagens = new Map(lugares.map(l => [l.id, []]));
  const cenas = new Map();
  const apelidos = registros.map(r => [r.id, nomesDe(r)]);
  for (const r of registros) if (r.pertence_a) ligar(r.id, r.pertence_a);

  for (const r of registros) {
    // Menções: o nome de outra ficha aparece no que se sabe desta.
    const texto = normalizar([r.resumo, r.situacao, r.localizacao, ...(r.historico ?? []).map(h => h.descricao)].join(' '));
    for (const [id, nomes] of apelidos) if (id !== r.id && nomes.some(n => contem(texto, n))) ligar(r.id, id);
    if (r.localizacao) { const l = lugarDe(r.localizacao, lugares); if (l) ligar(r.id, l.id); }
    for (const h of r.historico ?? []) {
      const lugar = lugarDe(h.local, lugares);
      if (lugar) { ligar(r.id, lugar.id); if (lugar.id !== r.id) passagens.get(lugar.id).push({...h, registro:r.id}); }
      // Presença na mesma cena: mesmo dia, mesma hora e mesmo lugar.
      if (!incerto(h.data) && !incerto(h.horario)) {
        const chave = h.data+'|'+h.horario+'|'+normalizar(h.local);
        if (!cenas.has(chave)) cenas.set(chave, new Set());
        cenas.get(chave).add(r.id);
      }
    }
  }
  for (const ids of cenas.values()) { const lista = [...ids]; for (const a of lista) for (const b of lista) ligar(a, b); }

  const primeira = r => [...(r.historico ?? [])].sort(cronologico)[0] ?? null;
  const fichas = registros.map(r => {
    const inicio = primeira(r);
    return {
      id:r.id, categoria:r.categoria, nome:r.nome, tipo:tipos[r.categoria],
      resumo:r.resumo ?? '', situacao:r.situacao ?? '', localizacao:r.localizacao ?? '', pertence_a:porId.has(r.pertence_a) ? r.pertence_a : null, dentro:[],
      conhecido_como:r.conhecido_como ?? null, revelado:r.revelado ?? null,
      combate:r.combate ?? [], perfil:r.perfil ?? null, batalhas:[], tiradas:[], ecos:r.ecos ?? [],
      primeira: inicio ? quando(inicio) : '',
      ordem: inicio ? (inicio.episodio ?? 0) * 1e5 + (Number.isFinite(minutos(inicio)) ? minutos(inicio) : 0) : Infinity,
      nova: Boolean(ateEpisodio && inicio && inicio.episodio === ateEpisodio),
      historico:[...(r.historico ?? [])].sort(cronologico).map(h => ({...h, quando:quando(h), momento:momento(h.tipo), certeza:certeza(h.certeza),
        lugar:lugarDe(h.local, lugares)?.id ?? null})),
      pistas:(r.rumores ?? []).map(p => ({tipo:pista(p.tipo), capitulo:p.capitulo ?? null, texto:p.texto, de:p.de ?? null, local:p.local ?? null,
        quando:p.quando ?? null, ouvido_por:p.ouvido_por ?? [], item:p.item ?? null, trecho:p.trecho ?? null, missoes:p.missoes ?? []})),
      // As palavras de um documento: só chegam a quem o leu.
      escrito:r.escrito ?? null,
      objetivo:r.objetivo ?? '', pedido_por:r.pedido_por ?? null, assumida_por:r.assumida_por ?? [],
      ligacoes:[...ligacoes.get(r.id)].map(id => porId.get(id))
        .sort((a,b)=>ordemDosTipos.indexOf(a.categoria)-ordemDosTipos.indexOf(b.categoria) || a.nome.localeCompare(b.nome,'pt'))
        .map(o => o.id),
      passagens:(passagens.get(r.id) ?? []).sort(cronologico).map(h => ({quando:quando(h), registro:h.registro, descricao:h.descricao}))
    };
  });
  const porFicha = new Map(fichas.map(f => [f.id, f]));
  // Um lugar maior lista os lugares que ficam nele, na ordem em que foram visitados.
  for (const f of [...fichas].sort((a, b) => a.ordem - b.ordem)) if (f.pertence_a) porFicha.get(f.pertence_a).dentro.push(f.id);
  // Cada item sabe que pistas saíram dele.
  for (const f of fichas) for (const p of f.pistas) if (p.item) porFicha.get(p.item)?.tiradas.push({...p, ficha:f.id});
  const placar = {
    rostos: fichas.filter(f => f.categoria === 'npc').length,
    lugares: lugares.filter(l => !porId.has(l.pertence_a)).length,
    achados: fichas.filter(f => f.categoria === 'item' || f.categoria === 'documento').length,
    pistas: fichas.reduce((s, f) => s + f.pistas.length, 0),
    missoes: fichas.filter(f => f.categoria === 'missao').length,
    novidades: fichas.filter(f => f.nova).length
  };
  // Combates: cada envolvido ("Cabrito Bicéfalo de Jovee e três Crias…") liga as fichas cujo nome aparece nele,
  // ficando só com os nomes mais longos ("Jovee" não conta dentro de "Cabrito Bicéfalo de Jovee").
  const lutadores = fichas.filter(f => ['npc','criatura','sociedade','divindade'].includes(f.categoria))
    .map(f => [normalizar(f.nome), f]).filter(([n]) => n.length >= 4);
  const quemEsta = texto => {
    const t = normalizar(texto);
    const achados = lutadores.filter(([n]) => contem(t, n));
    return achados.filter(([n]) => !achados.some(([m]) => m !== n && m.includes(n))).map(([, f]) => f);
  };
  for (const f of fichas) for (const c of f.combate) {
    c.ligados = [...new Set((c.envolvidos ?? []).flatMap(quemEsta).map(o => o.id))];
    for (const id of c.ligados) {
      const outra = porFicha.get(id);
      if (!outra.batalhas.some(b => b.ficha === f.id && b.titulo === c.titulo))
        outra.batalhas.push({ficha:f.id, titulo:c.titulo, quando:c.quando, capitulo:c.capitulo});
    }
  }
  return {fichas, ficha:id => porFicha.get(id) ?? null, placar};
}

// Busca no diário: nome, resumo e o que foi visto.
export function procurar(codice, termo, categoria = null) {
  const t = normalizar(termo);
  return codice.fichas.filter(f => (!categoria || f.categoria === categoria) && (!t
    || normalizar(f.nome).includes(t)
    || normalizar(f.resumo + ' ' + f.historico.map(h => h.descricao).join(' ')).includes(t)));
}

// Onde um termo aparece no diário, capítulo a capítulo: no nome e no retrato das fichas, em cada entrada vista, nas pistas,
// nas lembranças contadas e nas palavras dos escritos. Só procura no que a visão já tem, então respeita o que cada
// personagem sabe. Devolve [{capitulo, achados:[{ficha, nome, onde, trecho, quando}]}], do capítulo mais recente ao primeiro.
export function ondeAparece(codice, termo, {limite = 120} = {}) {
  const t = normalizar(termo);
  if (t.length < 3) return [];
  const achados = [];
  const trecho = texto => {
    const n = normalizar(texto), i = n.indexOf(t);
    if (i < 0) return null;
    const ini = Math.max(0, i - 60), fim = Math.min(texto.length, i + t.length + 90);
    return (ini ? '…' : '') + texto.slice(ini, fim).trim() + (fim < texto.length ? '…' : '');
  };
  const anotar = (capitulo, f, onde, texto, quando = '') => { const tr = texto && trecho(texto); if (tr) achados.push({capitulo:capitulo ?? 0, ficha:f.id, nome:f.nome, onde, trecho:tr, quando}); };
  for (const f of codice.fichas) {
    const primeira = f.historico[0]?.episodio ?? null;
    if (normalizar(f.nome).includes(t)) achados.push({capitulo:primeira ?? 0, ficha:f.id, nome:f.nome, onde:'Ficha', trecho:f.tipo.um, quando:f.primeira});
    else anotar(f.historico.at(-1)?.episodio, f, 'Retrato', f.resumo);
    for (const h of f.historico) anotar(h.episodio, f, 'Visto', h.descricao, h.quando);
    for (const p of f.pistas) anotar(p.capitulo, f, 'Pista', [p.texto, p.trecho].filter(Boolean).join(' '), p.quando ?? '');
    for (const e of f.ecos) anotar(primeira, f, 'Lembrança', [e.titulo, e.texto].filter(Boolean).join(': '), e.quando ?? '');
    if (f.escrito?.texto) anotar(primeira, f, 'Escrito', f.escrito.texto);
  }
  const porCapitulo = new Map();
  for (const a of achados.slice(0, limite)) { if (!porCapitulo.has(a.capitulo)) porCapitulo.set(a.capitulo, []); porCapitulo.get(a.capitulo).push(a); }
  return [...porCapitulo].sort(([a], [b]) => b - a).map(([capitulo, lista]) => ({capitulo, achados:lista}));
}

// Junta as visões de vários personagens do mesmo jogador num diário só: cada entrada guarda quem a viu.
export function juntarVisoes(visoes) {
  const nomeCurto = v => v.nome.split(' ')[0];
  const registros = new Map();
  for (const v of visoes) for (const r of v.registros) {
    const atual = registros.get(r.id) ?? {...r, historico:[], rumores:[], ecos:[]};
    for (const e of r.ecos ?? []) if (!atual.ecos.some(x => x.titulo === e.titulo)) atual.ecos.push(e);
    if (r.escrito && !atual.escrito) atual.escrito = r.escrito;
    for (const p of r.rumores ?? []) if (!atual.rumores.some(x => x.texto === p.texto)) atual.rumores.push(p);
    for (const h of r.historico ?? []) {
      const igual = atual.historico.find(x => x.data === h.data && x.horario === h.horario && x.descricao === h.descricao);
      if (igual) { if (!igual.quem.includes(nomeCurto(v))) igual.quem.push(nomeCurto(v)); }
      else atual.historico.push({...h, quem:[nomeCurto(v)]});
    }
    registros.set(r.id, atual);
  }
  const mapas = visoes.map(v => v.mapa).filter(Boolean);
  const unir = (lista, chave) => { const vistos = new Map(); for (const x of lista) vistos.set(chave(x), x); return [...vistos.values()]; };
  const mapa = mapas.length ? {
    ...mapas[0],
    inicio:Math.min(...mapas.map(m => m.inicio)), fim:Math.max(...mapas.map(m => m.fim)),
    personagens:Object.assign({}, ...mapas.map(m => m.personagens)),
    pontos:unir(mapas.flatMap(m => m.pontos), p => p.id),
    areas:unir(mapas.flatMap(m => m.areas ?? []), a => a.id),
    linhas:unir(mapas.flatMap(m => m.linhas ?? []), l => l.id),
    arvores:unir(mapas.flatMap(m => m.arvores ?? []), a => JSON.stringify(a.ponto)),
    trechos:unir(mapas.flatMap(m => m.trechos), t => t.id),
    eventos:unir(mapas.flatMap(m => m.eventos), e => e.ordem).sort((a, b) => a.minuto - b.minuto || a.ordem - b.ordem)
  } : null;
  return {
    tipo:'grupo', diario:'grupo:'+visoes.map(v => v.diario).join('+'),
    nome:visoes.map(nomeCurto).join(' e '), ate_episodio:Math.max(...visoes.map(v => v.ate_episodio ?? 0)),
    registros:[...registros.values()], mapa,
    jornada:visoes.map(v => v.jornada).filter(Boolean).sort((a, b) => b.capitulo - a.capitulo)[0] ?? null,
    herois:visoes.flatMap(v => v.herois ?? (v.heroi ? [v.heroi] : [])),
    cenas:unir(visoes.flatMap(v => v.cenas ?? []), c => c.capitulo + '|' + c.titulo)
  };
}
