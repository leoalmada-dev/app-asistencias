// node tests/compilacion.mjs <directorio de validación> <directorio de producción>
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';

const [, , validacion, produccion] = process.argv;
assert.ok(validacion && produccion, 'Indicá ambos directorios de build.');
for (const directorio of [validacion, produccion]) {
  const worker = readFileSync(join(directorio, 'sw.js'), 'utf8');
  const archivos = JSON.parse(worker.match(/^const BUILD_FILES = (.+);$/m)[1]);
  const js = [];
  for (const [nombre, integridad] of archivos) {
    const contenido = readFileSync(join(directorio, nombre));
    assert.equal('sha256-' + createHash('sha256').update(contenido).digest('base64'), integridad, nombre);
    if (nombre.endsWith('.js')) js.push(contenido.toString());
  }
  assert.ok(archivos.some(([nombre]) => nombre === 'index.html'));
  const contiene = texto => js.some(codigo => codigo.includes(texto));
  assert.equal(contiene('AsistenciasFutbolDB'), directorio === produccion);
  assert.equal(contiene('mis_planteles'), directorio === validacion);
  // El SDK incluye ambos prefijos literales para reconocer el tipo de clave.
  assert.equal(js.some(codigo => /sb_publishable_[a-zA-Z0-9_-]+/.test(codigo)), directorio === validacion);
  assert.ok(!js.some(codigo => /sb_secret_[a-zA-Z0-9_-]+/.test(codigo)));
  console.log('PASS', directorio === produccion ? 'producción' : 'validación', archivos.length, 'recursos íntegros y acceso a datos aislado');
}
