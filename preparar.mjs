import { mkdirSync, copyFileSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(dirname(fileURLToPath(import.meta.url)));

const web = '../os-peregrinos-web';
const base = web + '/public/atlas/toril';
const biblioteca = web + '/node_modules/maplibre-gl';
const destino = 'atlas/dados';
mkdirSync(destino, {recursive:true});
const ler = caminho => readFileSync(caminho,'utf8');
const gravar = (nome, dados) => writeFileSync(destino+'/'+nome,dados);
const { lugares, snapshot } = JSON.parse(ler(base+'/indice.json'));
gravar('indice.json', JSON.stringify({ snapshot, lugares: lugares.map(({nome,alias,coordinates})=>({nome,alias,coordinates})) }));
cpSync(base+'/fontes', destino+'/fontes', {recursive:true});
copyFileSync(base+'/superficie.geojson', destino+'/superficie.json');
copyFileSync(biblioteca+'/LICENSE.txt', destino+'/licenca-maplibre.txt');
copyFileSync(biblioteca+'/dist/maplibre-gl.css', destino+'/mapa.css');
for (const nome of ['maplibre-gl','maplibre-gl-worker']) {
  copyFileSync(biblioteca+'/dist/'+nome+'.mjs', destino+'/'+nome+'.js');
}
const estilo = ler(web+'/src/lib/jogos/toril-estilo.ts');
gravar('estilo.js',stripTypeScriptTypes(estilo));
console.log(snapshot, lugares.length, 'localidades');

// A arte da campanha tem de coincidir com a da aventura solo: confere a origem no projeto web.
const { createHash } = await import('node:crypto');
const { ORIGEM_WEB } = await import('./atlas/arte.js');
const geografia = ler(web+'/src/lib/jogos/toril-geografia.ts'), cartografia = ler(web+'/src/lib/jogos/cartografia.ts');
const copa = createHash('sha1').update(geografia.match(/function contornoDeCopa[\s\S]*?\n}\n/)[0].replace(/\s+/g,'')).digest('hex');
const cores = JSON.stringify(JSON.parse(cartografia.match(/CORES_ATLAS = (\[[^\]]*\])/)[1].replace(/'/g,'"')));
if (copa !== ORIGEM_WEB.contornoDeCopa || cores !== JSON.stringify(ORIGEM_WEB.coresAtlas)) {
  console.error('A arte da aventura solo mudou (contornoDeCopa ou CORES_ATLAS). Atualize atlas/arte.js e ORIGEM_WEB antes de publicar.');
  process.exit(1);
}

const { execFileSync } = await import('node:child_process');
const { version } = JSON.parse(ler('atlas/module.json'));
mkdirSync('pacotes', {recursive:true});
execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-cf', 'pacotes/atlas-' + version + '.zip', '-C', 'atlas', 'module.json','atlas.css','atlas.js','modulo.js','nucleo.js','mapa.js','persistencia.js','registros.js','campanha-mapa.js','trajetos.js','arte.js','calendario.js','ferramentas.js','mundos.js','dados']);
