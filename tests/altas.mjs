// Run only against a disposable local Supabase project with two synthetic Auth users.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { env } from 'node:process';

const url = env.VITE_SUPABASE_URL;
const apikey = env.VITE_SUPABASE_PUBLISHABLE_KEY;
assert.match(url, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.ok(apikey.startsWith('sb_publishable_'));

async function login(email, password) {
  const response = await fetch(url + '/auth/v1/token?grant_type=password', {
    method: 'POST', redirect: 'error', headers: { apikey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(response.status, 200);
  const { access_token, user } = await response.json();
  return { id: user.id, token: access_token };
}

async function rest(user, path, body, status = 200, method = 'POST') {
  const headers = { apikey, 'Content-Type': 'application/json' };
  if (user) headers.Authorization = 'Bearer ' + user.token;
  const response = await fetch(url + '/rest/v1/' + path, {
    method, redirect: 'error', headers, body: JSON.stringify(body),
  });
  const data = await response.json();
  assert.equal(response.status, status, path + ' ' + (data?.code ?? response.status));
  return data;
}

const a = await login(env.TEST_EMAIL_A, env.TEST_PASSWORD_A);
const b = await login(env.TEST_EMAIL_B, env.TEST_PASSWORD_B);
assert.notEqual(a.id, b.id);
const crear = 'rpc/crear_plantel';
const sumar = 'rpc/incorporar_jugador';
const equipo = { p_id: randomUUID(), p_nombre: '  Norte ', p_modalidad: 7 };
const otro = { p_id: randomUUID(), p_nombre: 'Sur', p_modalidad: 11 };
const rival = { ...otro, p_id: randomUUID() };
const jugador = { p_id: randomUUID(), p_nombre: 'Ana', p_equipo_id: equipo.p_id };

for (const [path, args] of [[crear, equipo], [sumar, jugador]]) {
  await rest(null, path, args, 401);
  await rest(a, path, { ...args, p_cuenta_id: b.id }, 404);
  for (const cambios of [{ p_id: null }, { p_nombre: null }, { p_nombre: ' \t\n ' }, { p_nombre: 'a'.repeat(121) }]) {
    await rest(a, path, { ...args, ...cambios }, 400);
  }
  const ids = await Promise.all(Array.from({ length: 6 }, () => rest(a, path, args)));
  assert.deepEqual(ids, Array(6).fill(args.p_id));
  assert.equal(await rest(a, path, args), args.p_id);
  await rest(a, path, { ...args, p_nombre: 'Otro' }, 409);
}
console.log('PASS anónimo, propietario inyectado, entradas inválidas, seis envíos concurrentes y replay por entidad');

for (const p_modalidad of [null, 5]) await rest(a, crear, { ...equipo, p_modalidad }, 400);
await rest(a, crear, { ...equipo, p_modalidad: 11 }, 409);
await rest(a, crear, otro);
await rest(b, crear, rival);
await rest(a, sumar, { ...jugador, p_equipo_id: otro.p_id }, 409);
await rest(b, sumar, { ...jugador, p_id: randomUUID() }, 403);
await rest(b, sumar, { ...jugador, p_equipo_id: rival.p_id }, 409);
await rest(b, crear, equipo, 409);
for (const [tabla, id] of [['equipos', equipo.p_id], ['jugadores', jugador.p_id]]) {
  await rest(a, tabla, { cuenta_id: a.id, nombre: 'Directo' }, 403);
  const fila = tabla + '?id=eq.' + id;
  await rest(b, fila, { nombre: 'Cambio' }, 403, 'PATCH');
  await rest(b, fila, undefined, 403, 'DELETE');
  assert.deepEqual(await rest(b, fila, undefined, 200, 'GET'), []);
}
const planteles = async user => (await rest(user, 'rpc/mis_planteles', {})).equipos;
assert.ok(!(await planteles(b)).some(item => item.id === equipo.p_id));
const norte = (await planteles(a)).filter(item => item.id === equipo.p_id);
assert.deepEqual(norte, [{ id: equipo.p_id, nombre: 'Norte', modalidad: 7,
  jugadores: [{ id: jugador.p_id, nombre: 'Ana' }], practicas: [] }]);
console.log('PASS RLS, DML directo denegado, colisiones entre cuentas y planteles sin sobrescritura', equipo.p_id);

// The practice must reference the complete current roster exactly once on creation.
const sync = 'rpc/sincronizar_version_practica';
const asistencia = { jugador_id: jugador.p_id, presente: true, motivo: '' };
const practica = {
  p_operacion_id: randomUUID(), p_id: randomUUID(), p_equipo_id: equipo.p_id, p_revision: null,
  p_fecha: '2026-12-17', p_hora: '18:30', p_lugar: 'Cancha', p_duracion: 60,
  p_asistencias: [asistencia], p_contexto: { notas: '', base: null },
};
const otraSesion = await login(env.TEST_EMAIL_A, env.TEST_PASSWORD_A);
assert.deepEqual((await planteles(otraSesion)).find(item => item.id === equipo.p_id), norte[0]);
await rest(b, sync, practica, 403);
await rest(a, sync, { ...practica, p_equipo_id: otro.p_id }, 400);
await rest(a, sync, { ...practica, p_asistencias: [asistencia, asistencia] }, 400);
const aplicada = await rest(otraSesion, sync, practica);
assert.equal(aplicada.estado, 'aplicada');
assert.equal(aplicada.revision, 1);
await rest(a, sumar, { ...jugador, p_id: randomUUID(), p_nombre: 'Bea' });
assert.deepEqual(await rest(a, sync, practica), aplicada);
await rest(a, sync, { ...practica, p_id: randomUUID(), p_operacion_id: randomUUID() }, 400);
const edicion = { ...practica, p_operacion_id: randomUUID(), p_revision: 1,
  p_asistencias: [{ ...asistencia, presente: false, motivo: 'Estudio' }] };
await rest(b, sync, edicion, 403);
const editada = await rest(a, sync, edicion);
assert.equal(editada.revision, 2);
assert.deepEqual(editada.practica.asistencias, edicion.p_asistencias);
assert.deepEqual((await planteles(otraSesion)).find(item => item.id === equipo.p_id).practicas, [editada.practica]);
for (const tabla of ['practicas?id', 'asistencias_practica?practica_id']) {
  assert.deepEqual(await rest(b, tabla + '=eq.' + practica.p_id, undefined, 200, 'GET'), []);
}
console.log('PASS segunda sesión, práctica y replay, rechazo de lista incompleta, repetida o ajena, edición histórica y RLS');
