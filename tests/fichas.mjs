import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compararFicha } from '../src/cuenta/fichas.js';

test('dos correcciones equivalentes no requieren elección', () => {
  const base = { nombre: 'Sur', modalidad: 7 };
  const nueva = { ...base, modalidad: 11 };
  assert.deepEqual(compararFicha(base, nueva, nueva), { propia: nueva, remota: nueva, diferencias: [] });
});

test('una corrección independiente se conserva al elegir cualquiera de los nombres', () => {
  const base = { nombre: 'Ana', numero: 8, posicion: null, posicion_secundaria: null };
  const local = { ...base, nombre: 'Ana Luz', numero: null };
  const servidor = { ...base, nombre: 'Ana L.', posicion: 'DC' };
  assert.deepEqual(compararFicha(base, local, servidor), {
    propia: { ...local, posicion: 'DC' }, remota: { ...servidor, numero: null }, diferencias: ['nombre'],
  });
});

test('las posiciones se combinan si son compatibles y se eligen juntas si la combinación es inválida', () => {
  const base = { posicion: 'DC', posicion_secundaria: 'LI' };
  const local = { ...base, posicion_secundaria: 'LD' };
  const compatible = { ...base, posicion: 'MC' };
  const ambas = { posicion: 'MC', posicion_secundaria: 'LD' };
  assert.deepEqual(compararFicha(base, local, compatible), { propia: ambas, remota: ambas, diferencias: [] });
  for (const servidor of [{ ...base, posicion: 'LD' }, { posicion: null, posicion_secundaria: null }]) {
    const { propia, remota, diferencias } = compararFicha(base, local, servidor);
    assert.deepEqual(propia, local);
    assert.deepEqual(remota, servidor);
    assert.deepEqual(diferencias.sort(), ['posicion', 'posicion_secundaria']);
  }
});
