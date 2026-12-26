'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '../..');
const dir = path.join(root, 'laboratorio-topologia-estricta');
const materials = path.join(dir, 'materiales');
const topPath = path.join(dir, 'topologia.k5b');
const cutPath = path.join(dir, 'topologia.k5b.corte.json');

const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');

const core = [
  'original/k2p.js',
  'original/k4b.js',
  'original/k5b.js',
  'almacen.js',
  'nucleo.js',
  'ambiente.js',
  'recursivo.js'
].map(p => read('kipu/' + p)).join('\n;\n');

const ctx = vm.createContext({
  crypto: crypto.webcrypto,
  TextEncoder,
  TextDecoder,
  structuredClone,
  console
});
ctx.window = ctx;
vm.runInContext(
  core + '\n;' + read('experimentos/topologia/topologia.js') +
  '\n;' + read('experimentos/topologia-estricta/estricta.js'),
  ctx
);

const { N, A, R, T, E } = vm.runInContext(
  '({N:Nucleo,A:Ambiente,R:Recursivo,T:TopologiaPosicional,E:Estricta})',
  ctx
);

const open = async bytes => {
  const state = N.memoria();
  await N.restaurar(state, new Uint8Array(bytes), A.usar(N));
  return R.conectar(N, A, state);
};

(async () => {
  const before = fs.readFileSync(topPath);
  const topology = await open(before);
  const current = await E.abrir(topology);
  const [oldHtml, oldJs] = Array.from(current.ui);

  assert.equal(oldHtml, '8d6836a88850b0494ec5ec9d0d7bcbf4c8d167e71ffe85997a90e6ddb548d6db');
  assert.equal(oldJs, '7373f243a056edb77e966b547f40100e9cc76b5308959ea6e82e2deb9d15b987');

  let html = fs.readFileSync(path.join(materials, oldHtml), 'utf8');
  const resources = /<nav aria-label="Catálogo público y recursos para IA">[\s\S]*?<\/nav>/;
  assert(resources.test(html), 'No se encontró la navegación SEO del footer');
  html = html.replace(resources, '');

  let js = fs.readFileSync(path.join(materials, oldJs), 'utf8');
  const marker = '</div><h3>Área restringida</h3><form id="configLogin"';
  assert(js.includes(marker), 'No se encontró el formulario de configuración');
  const publicResources =
    '</div><h3>Área restringida</h3>' +
    '<nav id="configPublicResources" aria-label="Recursos públicos para buscadores y máquinas">' +
    '<h3>Recursos públicos</h3>' +
    '<a href="https://kobalt.store/seo/">Catálogo público</a>' +
    '<a href="https://kobalt.store/catalogo.json">Datos del catálogo</a>' +
    '<a href="https://kobalt.store/llms.txt">Información para IA</a>' +
    '</nav><form id="configLogin"';
  js = js.replace(marker, publicResources);

  const styleMarker = '#configClose{';
  assert(js.includes(styleMarker), 'No se encontró el estilo de configuración');
  js = js.replace(
    styleMarker,
    '#configPublicResources{display:grid;gap:8px;padding:10px 0;border-block:1px solid #e2e8f0}' +
    '#configPublicResources h3{font-size:14px}' +
    '#configPublicResources a{color:#17334b;text-decoration:underline}' +
    styleMarker
  );
  new vm.Script(js);

  const htmlHash = hash(Buffer.from(html));
  const jsHash = hash(Buffer.from(js));
  fs.writeFileSync(path.join(materials, htmlHash), html);
  fs.writeFileSync(path.join(materials, jsHash), js);

  const oldCommerce = current.comercio;
  await topology.api.asignar([
    { tabla: 'Realizacion', entidad: 0, dimension: 'r', valor: T.codificar({ emit: htmlHash }) },
    { tabla: 'Realizacion', entidad: 1, dimension: 'r', valor: T.codificar({ emit: jsHash }) }
  ], 'footer-seo-config');

  const after = Buffer.from(await topology.exportar());
  assert(after.subarray(0, before.length).equals(before), 'La trayectoria no es append-only');
  const next = await E.abrir(await open(after));
  assert.deepEqual(Array.from(next.ui), [htmlHash, jsHash]);
  assert.deepEqual(next.comercio, oldCommerce);
  fs.writeFileSync(topPath, after);
  fs.writeFileSync(cutPath, JSON.stringify(next.head) + '\n');

  fs.writeFileSync(
    path.join(root, '.footer-seo-result.json'),
    JSON.stringify({ oldHtml, oldJs, html: htmlHash, js: jsHash, head: next.head }) + '\n'
  );
  console.log('FOOTER SEO EXTENDIDO', JSON.stringify({ oldHtml, oldJs, html: htmlHash, js: jsHash, head: next.head }));
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
