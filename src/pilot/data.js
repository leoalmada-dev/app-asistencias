import { createClient } from '@supabase/supabase-js';
import { estadoConexion } from './conexion';
import { guardarDescarga } from './plantelesLocal';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const sessionKey = 'miplantel-asis10-session';
export const signedOutKey = 'miplantel-asis10-signed-out';
export const recoveryPath = '/restablecer';

function fetchLocal(input, { signal, ...options } = {}) {
  if (estadoConexion() !== 'online') return Promise.reject(new TypeError('Sin conexión en este perfil.'));
  const timeout = AbortSignal.timeout(6000);
  return fetch(input, { ...options, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
}

function localAuth(options) {
  if (!url || !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) || !publishableKey?.startsWith('sb_publishable_')) {
    return null;
  }

  return createClient(url, publishableKey, {
    auth: { detectSessionInUrl: false, lockAcquireTimeout: 5000, ...options },
    global: { fetch: fetchLocal },
  });
}

export const supabase = localAuth({ storageKey: sessionKey });

export function createRecoveryClient() {
  return localAuth({ storageKey: `${sessionKey}-recovery`, persistSession: false, autoRefreshToken: false });
}

async function rpc(nombre, accessToken, args, signal) {
  // Data requests use the current access token. Session refresh belongs to Auth, outside the queue.
  const response = await fetchLocal(`${url}/rest/v1/rpc/${nombre}`, {
    method: 'POST',
    headers: { apikey: publishableKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal,
  });
  const contenido = await response.json().catch(() => null);
  return {
    data: response.ok ? contenido : null,
    error: response.ok ? null : contenido ?? new Error(`Error del servidor (${response.status}).`),
    status: response.status,
  };
}

export async function descargarPlanteles(cuentaId, accessToken, signal) {
  const { data, error } = await rpc('mis_planteles', accessToken, {}, signal);
  if (error) throw error;
  if (data?.cuenta_id !== cuentaId || !Array.isArray(data.equipos) || data.equipos.some(equipo => !Array.isArray(equipo.practicas))) {
    throw new Error('La descarga no corresponde a la cuenta abierta.');
  }
  await guardarDescarga(cuentaId, data.equipos, signal);
  return data.equipos;
}

export function enviarPractica(accessToken, { id, equipoId, practica, resolucion }, signal) {
  const contexto = resolucion ? { resolver: resolucion.resolver, elegir: resolucion.elegir }
    : practica.notas === undefined ? null : { notas: practica.notas, base: practica.base ?? null };
  return rpc('sincronizar_version_practica', accessToken, {
    p_operacion_id: resolucion?.id ?? id,
    p_id: practica.id,
    p_equipo_id: equipoId,
    p_revision: practica.revision ?? null,
    p_fecha: practica.fecha ?? null,
    p_hora: practica.hora ?? null,
    p_lugar: practica.lugar ?? null,
    p_duracion: practica.duracion ?? null,
    p_asistencias: practica.asistencias,
    p_contexto: contexto,
  }, signal);
}

export async function enviarAlta(accessToken, alta, signal) {
  const { id, nombre, modalidad, equipoId } = alta;
  const { data, error } = equipoId
    ? await rpc('incorporar_jugador', accessToken, { p_id: id, p_equipo_id: equipoId, p_nombre: nombre }, signal)
    : await rpc('crear_plantel', accessToken, { p_id: id, p_nombre: nombre, p_modalidad: modalidad }, signal);
  if (error) throw error;
  if (data !== id) throw new Error('No se confirmó el alta.');
}

export async function enviarEdicion(accessToken, equipoId, jugadorId, revision, ficha, signal) {
  const args = { p_revision: revision, p_nombre: ficha.nombre };
  const { data, error } = jugadorId
    ? await rpc('editar_jugador', accessToken, {
      ...args, p_id: jugadorId, p_equipo_id: equipoId, p_numero: ficha.numero,
      p_posicion: ficha.posicion, p_posicion_secundaria: ficha.posicion_secundaria,
    }, signal)
    : await rpc('editar_plantel', accessToken, {
      ...args, p_id: equipoId, p_modalidad: ficha.modalidad,
    }, signal);
  if (error) throw error;
  if (!Number.isInteger(data) || data < revision) throw new Error('No se confirmó la edición.');
  return data;
}
