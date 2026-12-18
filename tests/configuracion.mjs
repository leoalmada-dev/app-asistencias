import test from 'node:test';
import assert from 'node:assert/strict';
import { configuracionCuenta } from '../src/cuenta/configuracion.js';

test('permite HTTPS y el acceso HTTP de desarrollo sólo en loopback', () => {
  const clave = 'sb_publishable_' + crypto.randomUUID();
  for (const url of ['http://127.0.0.1:43211', 'http://localhost:43211', 'http://[::1]:43211', 'https://api.example.test']) {
    assert.deepEqual(configuracionCuenta(url + '/', clave), { url, clave });
  }
  for (const url of [undefined, 'invalida', 'http://localhost.example.test', 'http://api.example.test',
    'https://usuario@api.example.test', 'https://api.example.test/ruta', 'https://api.example.test/?q=1', 'file:///']) {
    assert.equal(configuracionCuenta(url, clave), null);
  }
  for (const valor of [undefined, '', 'sb_publishable_', 'sb_secret_' + crypto.randomUUID()]) {
    assert.equal(configuracionCuenta('https://api.example.test', valor), null);
  }
});
