import { useSyncExternalStore } from 'react';

const pausaKey = 'miplantel-asis10-simulacion-offline';
const cambio = 'asis10:conexion';

export function estadoConexion() {
  if (localStorage.getItem(pausaKey)) return 'pausada';
  return navigator.onLine ? 'online' : 'offline';
}

export function cambiarPausa(pausada) {
  if (pausada) localStorage.setItem(pausaKey, '1');
  else localStorage.removeItem(pausaKey);
  window.dispatchEvent(new Event(cambio));
}

export function observarConexion(actualizar) {
  function cambioEnOtraPestana(event) {
    if (event.key === pausaKey) actualizar();
  }
  window.addEventListener('storage', cambioEnOtraPestana);
  window.addEventListener('online', actualizar);
  window.addEventListener('offline', actualizar);
  window.addEventListener(cambio, actualizar);
  return () => {
    window.removeEventListener('storage', cambioEnOtraPestana);
    window.removeEventListener('online', actualizar);
    window.removeEventListener('offline', actualizar);
    window.removeEventListener(cambio, actualizar);
  };
}

export function useConexion() {
  return useSyncExternalStore(observarConexion, estadoConexion);
}
