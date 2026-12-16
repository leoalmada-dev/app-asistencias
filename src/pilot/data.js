import { createClient } from '@supabase/supabase-js';
import { guardarDescarga } from './plantelesLocal';

const url = import.meta.env.VITE_SUPABASE_URL;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
export const sessionKey = 'miplantel-asis10-session';
export const signedOutKey = 'miplantel-asis10-signed-out';
export const recoveryPath = '/restablecer';

function localAuth(options) {
  if (!url || !/^http:\/\/127\.0\.0\.1:\d+$/.test(url) || !publishableKey?.startsWith('sb_publishable_')) {
    return null;
  }

  return createClient(url, publishableKey, {
    auth: { detectSessionInUrl: false, lockAcquireTimeout: 5000, ...options },
    global: {
      fetch: (input, { signal, ...options } = {}) => fetch(input, {
        ...options,
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(6000)]) : AbortSignal.timeout(6000),
      }),
    },
  });
}

export const supabase = localAuth({ storageKey: sessionKey });

export function createRecoveryClient() {
  return localAuth({ storageKey: `${sessionKey}-recovery`, persistSession: false, autoRefreshToken: false });
}

export async function descargarPlanteles(cuentaId, accessToken, signal) {
  const { data, error } = await supabase.rpc('mis_planteles')
    .setHeader('Authorization', `Bearer ${accessToken}`)
    .abortSignal(signal);
  if (error) throw error;
  if (data?.cuenta_id !== cuentaId || !Array.isArray(data.equipos) || data.equipos.some(equipo => !Array.isArray(equipo.practicas))) {
    throw new Error('La descarga no corresponde a la cuenta abierta.');
  }
  await guardarDescarga(cuentaId, data.equipos, signal);
}

export function enviarPractica(accessToken, { id, equipoId, practica }, signal) {
  return supabase.rpc('sincronizar_practica', {
    p_operacion_id: id,
    p_id: practica.id,
    p_equipo_id: equipoId,
    p_revision: practica.revision ?? null,
    p_fecha: practica.fecha ?? null,
    p_hora: practica.hora ?? null,
    p_lugar: practica.lugar ?? null,
    p_duracion: practica.duracion ?? null,
    p_asistencias: practica.asistencias,
  }).setHeader('Authorization', `Bearer ${accessToken}`).abortSignal(signal);

}
