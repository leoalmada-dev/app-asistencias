import { useEffect } from 'react';
import { liveQuery } from 'dexie';
import { enviarPractica } from './data';
import { confirmarLocal, leerOperaciones, marcarBloqueada } from './plantelesLocal';

async function enviarPendientes(operaciones, accessToken, signal) {
  const bloqueadas = new Set(operaciones.filter(item => item.bloqueada).map(item => item.practicaId));
  for (const operacion of operaciones) {
    if (signal.aborted || !navigator.onLine) return;
    if (bloqueadas.has(operacion.practicaId)) continue;
    const { data, error, status } = await enviarPractica(accessToken, operacion, signal);
    if (signal.aborted) return;
    if (error) {
      if (status === 401) return 'sesion';
      if (status < 400 || status >= 500 || [408, 425, 429].includes(status)) return;
      await marcarBloqueada(operacion.orden);
      bloqueadas.add(operacion.practicaId);
      continue;
    }
    if (data?.id !== operacion.practicaId || data.operacion_id !== operacion.id ||
      data.revision !== (operacion.practica.revision ?? 0) + 1) return;
    await confirmarLocal(operacion, data.revision, signal);
  }
}

export function useSincronizacion(cuentaId, accessToken) {
  useEffect(() => {
    if (!accessToken) return;
    const controller = new AbortController();
    let pendientes = false;
    let enCurso = false;
    let sesionVencida = false;

    async function sincronizar() {
      if (enCurso || !pendientes || sesionVencida || !navigator.onLine || controller.signal.aborted) return;
      enCurso = true;
      try {
        sesionVencida = await enviarPendientes(await leerOperaciones(cuentaId), accessToken, controller.signal) === 'sesion';
      } catch {
        // A failed send or local confirmation leaves the original operation available for retry.
      } finally {
        enCurso = false;
      }
    }

    const subscription = liveQuery(() => leerOperaciones(cuentaId)).subscribe({
      next(operaciones) {
        pendientes = operaciones.some(item => !item.bloqueada);
        sincronizar();
      },
      error() {
        pendientes = false;
      },
    });
    const timer = window.setInterval(sincronizar, 5000);
    window.addEventListener('online', sincronizar);
    window.addEventListener('focus', sincronizar);
    return () => {
      controller.abort();
      subscription.unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener('online', sincronizar);
      window.removeEventListener('focus', sincronizar);
    };
  }, [cuentaId, accessToken]);
}
