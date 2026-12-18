import test from 'node:test';
import assert from 'node:assert/strict';
import { resumirAsistencias } from '../src/utils/asistencias.js';

for (const cuenta of [true, false]) {
  test('preserva los registros, motivos y denominador de ' + (cuenta ? 'cuenta' : 'Beta'), () => {
    const id = cuenta ? crypto.randomUUID() : 1;
    const jugador = { id, [cuenta ? 'posicion_secundaria' : 'posicionSecundaria']: 'MC' };
    const marca = { [cuenta ? 'jugador_id' : 'jugadorId']: id };
    const entrenamientos = [
      { fecha: '2025-12-01', asistencias: [] },
      { fecha: '2026-01-02', asistencias: [{ ...marca, presente: true }] },
      { fecha: '2026-02-03', asistencias: [{ ...marca, presente: false, motivo: 'Estudio' }] },
    ];
    const resumen = filtros => resumirAsistencias([jugador], entrenamientos, filtros)[0];
    const total = resumen({});
    assert.equal(total.asistencias, 1);
    assert.equal(total.faltas, 1);
    assert.equal(total.porcentaje, 33);
    assert.deepEqual(total.motivos, ['Estudio']);
    assert.equal(total.posicionSecundaria, 'MC');
    assert.equal(resumen({ anio: '2026' }).porcentaje, 50);
    assert.equal(resumen({ anio: '2026', mes: '01' }).porcentaje, 100);
    assert.equal(resumen({ anio: '2025' }).faltas, 0);
    assert.equal(resumen({ anio: '2024' }).porcentaje, 0);
  });
}
