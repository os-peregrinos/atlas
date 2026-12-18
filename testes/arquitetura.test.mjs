import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const atlas = join(raiz, 'atlas');
const fontes = readdirSync(atlas).filter(n => n.endsWith('.js')).map(n => [n, readFileSync(join(atlas, n), 'utf8')]);
const irmao = nome => join(raiz, '..', nome);

function percorrer(pasta, aceita, achados = []) {
  for (const nome of readdirSync(pasta)) {
    if (['node_modules', 'dist', '.git', '.astro'].includes(nome)) continue;
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) percorrer(caminho, aceita, achados);
    else if (aceita(nome)) achados.push(caminho);
  }
  return achados;
}

test('só a câmera compartilhada constrói o mapa e só o estilo declara fontes e camadas', () => {
  const constroem = fontes.filter(([, t]) => /new Mapa\(/.test(t)).map(([n]) => n);
  assert.deepEqual(constroem, ['camera.js']);
  const acrescentam = fontes.filter(([, t]) => /\.addLayer\(/.test(t)).map(([n]) => n);
  assert.deepEqual(acrescentam, []);
  assert.deepEqual(fontes.filter(([, t]) => /\.addSource\(/.test(t)).map(([n]) => n), []);
  const estilos = fontes.filter(([, t]) => /type:'(fill|line|circle|symbol|background)'/.test(t)).map(([n]) => n);
  assert.deepEqual(estilos, ['estilo.js']);
});

test('a matemática geográfica existe uma só vez, em nucleo.js', () => {
  for (const [nome, texto] of fontes) {
    if (nome === 'nucleo.js') continue;
    assert.ok(!/Math\.PI\s*\/\s*180/.test(texto.replace(/\/\/.*$/gm, '')) || nome === 'viagens.js', nome + ' repete a conversão de graus');
    assert.ok(!/0\.3048|\.3048/.test(texto) || nome === 'geografia.js' || nome === 'viagens.js', nome + ' repete a constante de pés');
  }
});

test('o Web e a aventura solo consomem o motor sem renderizador, estilo ou geografia próprios', { skip: !existsSync(irmao('os-peregrinos-web')) }, () => {
  for (const projeto of ['os-peregrinos-web/src', 'os-peregrinos-aventura-solo']) {
    const pasta = irmao(projeto);
    if (!existsSync(pasta)) continue;
    for (const arquivo of percorrer(pasta, n => /\.(ts|astro|js|mjs)$/.test(n))) {
      const texto = readFileSync(arquivo, 'utf8');
      assert.ok(!/from\s+['"]maplibre-gl/.test(texto) && !/maplibregl/.test(texto), arquivo + ' carrega o MapLibre por conta própria');
      assert.ok(!/['"]background['"]\s*,\s*paint/.test(texto), arquivo + ' declara estilo cartográfico próprio');
    }
  }
});

test('o web importa o motor do Atlas e a geografia pública vem do pacote', { skip: !existsSync(irmao('os-peregrinos-web')) }, () => {
  const comp = readFileSync(irmao('os-peregrinos-web/src/components/jogos/AtlasDaCampanha.astro'), 'utf8');
  assert.match(comp, /os-peregrinos-foundry-atlas\/atlas\/web\.js/);
});

test('o pacote distribuído é um ZIP de verdade, tem a versão do manifesto e não leva dados da mesa', () => {
  const manifesto = JSON.parse(readFileSync(join(atlas, 'module.json'), 'utf8'));
  const pacotes = readdirSync(join(raiz, 'pacotes')).filter(n => n.endsWith('.zip'));
  assert.deepEqual(pacotes, [`atlas-${manifesto.version}.zip`], 'só o ZIP da versão atual');
  assert.ok(manifesto.download.endsWith(pacotes[0]));
  const bytes = readFileSync(join(raiz, 'pacotes', pacotes[0]));
  assert.equal(bytes.subarray(0, 4).toString('hex'), '504b0304', 'assinatura PK de ZIP');
  assert.ok(bytes.includes(Buffer.from('module.json')));
  // O ZIP guarda os nomes sem compressão; os textos distribuídos ficam em arquivos próprios e são conferidos por preparar.mjs.
  for (const proibido of ['pj_', 'Barbatos', 'Farbough', "Kil'Druel"]) {
    assert.ok(!fontes.some(([, t]) => t.includes(proibido)), 'dado da mesa no código: ' + proibido);
  }
});

test('a reprodução do tempo existe uma só vez, em tempo.js, e as duas projeções a usam', () => {
  assert.deepEqual(fontes.filter(([, t]) => /setInterval\(/.test(t)).map(([n]) => n), ['tempo.js']);
  for (const nome of ['viagens.js', 'campanha-mapa.js']) {
    assert.match(fontes.find(([n]) => n === nome)[1], /controleDeTempo\(/, nome + ' deve usar o controle compartilhado');
  }
});

test('o pacote leva todo módulo importado pelo Atlas', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const lista = readFileSync(new URL('../preparar.mjs', import.meta.url), 'utf8');
  const pasta = new URL('../atlas/', import.meta.url);
  const importados = new Set();
  for (const nome of readdirSync(pasta).filter(n => n.endsWith('.js'))) {
    for (const m of readFileSync(new URL(nome, pasta), 'utf8').matchAll(/from\s+'\.\/([\w-]+\.js)'/g)) importados.add(m[1]);
  }
  const faltam = [...importados].filter(n => !lista.includes("'" + n + "'") && !n.startsWith('maplibre'));
  assert.deepEqual(faltam, []);
});
