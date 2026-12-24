import { existsSync, mkdirSync, copyFileSync, cpSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(dirname(fileURLToPath(import.meta.url)));

const base = 'geografia/toril';
const biblioteca = 'node_modules/maplibre-gl';
const destino = 'atlas/dados';
mkdirSync(destino, {recursive:true});
const ler = caminho => readFileSync(caminho,'utf8');
const { lugares, snapshot } = JSON.parse(ler(base+'/indice.json'));
copyFileSync(base+'/indice.json', destino+'/indice.json');
cpSync(base+'/fontes', destino+'/fontes', {recursive:true});
copyFileSync(base+'/superficie.geojson', destino+'/superficie.geojson');
copyFileSync(biblioteca+'/LICENSE.txt', destino+'/licenca-maplibre.txt');
copyFileSync(biblioteca+'/dist/maplibre-gl.css', destino+'/mapa.css');
for (const nome of ['maplibre-gl','maplibre-gl-worker']) {
  copyFileSync(biblioteca+'/dist/'+nome+'.mjs', destino+'/'+nome+'.js');
}
console.log(snapshot, lugares.length, 'localidades');

if (process.argv.includes('--recursos')) process.exit(0);
const { execFileSync } = await import('node:child_process');
const { version } = JSON.parse(ler('atlas/module.json'));
mkdirSync('pacotes', {recursive:true});
const nome = process.argv.includes('--previa') ? 'atlas-previa.zip' : 'pacotes/atlas-'+version+'.zip';
if (!process.argv.includes('--previa') && existsSync(nome)) throw Error('Pacote já existente. Incremente a versão após homologar ou use --previa.');
const fontes = ['atlas.css','atlas.js','modulo.js','nucleo.js','mapa.js','camera.js','camadas.js',
  'persistencia.js','registros.js','paginas.js','pinos.js', 'linha-do-tempo.js', 'descobertas.js','codice.js','investigacao.js','missoes.js','dom.js','heroi.js','mesa.js','icones.js','legenda.js','jogo.js','campanha-mapa.js','tempo.js','trajetos.js','harptos.js','arte.js','texturas.js','padroes.js','calendario.js','ferramentas.js',
  'mundos.js','croqui.js','dessarin.js','estilo.js','geografia.js','coordenadas.js','viagens.js','contrato.js'];
const recursos = ['fontes','indice.json','superficie.geojson','licenca-maplibre.txt','mapa.css','maplibre-gl.js','maplibre-gl-worker.js'];
const previa = process.argv.includes('--previa');
const pasta = previa ? 'node_modules/.previa-atlas' : 'atlas';
if (previa) {
  mkdirSync(pasta,{recursive:true});
  const {manifest, download, ...dados} = JSON.parse(ler('atlas/module.json'));
  writeFileSync(pasta+'/module.json',JSON.stringify({...dados,version:version+'-dev',title:dados.title+' (teste local)'},null,2));
}
execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows','System32','tar.exe'),
  ['-a','-cf',nome,'-C',pasta,'module.json','-C',previa?'../../atlas':'.',...fontes,...recursos.map(nome=>'dados/'+nome)]);
