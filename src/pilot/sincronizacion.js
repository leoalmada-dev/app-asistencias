import { useEffect } from 'react';
import { liveQuery } from 'dexie';
import { estadoConexion, observarConexion } from './conexion';
import { enviarPractica } from './data';
import { confirmarLocal, conservarConflicto, idEnvio, leerOperaciones, marcarBloqueada, requiereEleccion } from './plantelesLocal';

async function enviarPendientes(operaciones, accessToken, signal) {
  const bloqueadas = new Set(operaciones.filter(item => item.bloqueada || requiereEleccion(item)).map(item => item.practicaId));
  for (const operacion of operaciones) {
    if (signal.aborted || estadoConexion() !== 'online') return;
    if (bloqueadas.has(operacion.practicaId)) continue;
    const { data, error, status } = await enviarPractica(accessToken, operacion, signal);
    if (signal.aborted) return;
    if (error) {
      if (status === 401) return 'sesion';
      if (status < 400 || status >= 500 || [408, 425, 429].includes(status)) return;
      await marcarBloqueada(operacion);
      bloqueadas.add(operacion.practicaId);
      continue;
    }
    if (data?.id !== operacion.practicaId || data.operacion_id !== idEnvio(operacion) || !Number.isInteger(data.revision)) return;
    if (data.estado === 'conflicto') {
      await conservarConflicto(operacion, data);
      bloqueadas.add(operacion.practicaId);
    } else if (data.estado === 'aplicada' && (!data.practica || data.practica.id === data.id && data.practica.revision === data.revision)) {
      await confirmarLocal(operacion, data, signal);
    } else return;
  }
}

export function useSincronizacion(cuentaId, obtenerToken) {
  useEffect(() => {
    let montada = true;
    let pendientes = false;
    let envio = null;
    let tokenRechazado;

    async function sincronizar() {
      const token = obtenerToken(cuentaId);
      if (!montada || envio || !pendientes || !token || token === tokenRechazado || estadoConexion() !== 'online') return;
      envio = new AbortController();
      try {
        const resultado = await enviarPendientes(await leerOperaciones(cuentaId), token, envio.signal);
        if (resultado === 'sesion') tokenRechazado = token;
      } catch {
        // A failed send or local confirmation leaves the original operation available for retry.
      } finally {
        envio = null;
      }
    }

    const dejarDeObservar = observarConexion(() => {
      if (estadoConexion() !== 'online') envio?.abort();
      else sincronizar();
    });

    const subscription = liveQuery(() => leerOperaciones(cuentaId)).subscribe({
      next(operaciones) {
        const bloqueadas = new Set(operaciones.filter(item => item.bloqueada || requiereEleccion(item)).map(item => item.practicaId));
        pendientes = operaciones.some(item => !bloqueadas.has(item.practicaId));
        sincronizar();
      },
      error() {
        pendientes = false;
      },
    });
    const timer = window.setInterval(sincronizar, 5000);
    window.addEventListener('focus', sincronizar);
    return () => {
      montada = false;
      envio?.abort();
      dejarDeObservar();
      subscription.unsubscribe();
      window.clearInterval(timer);
      window.removeEventListener('focus', sincronizar);
    };
  }, [cuentaId, obtenerToken]);
}
