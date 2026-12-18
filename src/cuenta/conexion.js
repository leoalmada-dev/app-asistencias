import { useSyncExternalStore } from 'react';

export function estadoConexion() {
  return navigator.onLine ? 'online' : 'offline';
}

export function observarConexion(actualizar) {
  window.addEventListener('online', actualizar);
  window.addEventListener('offline', actualizar);
  return () => {
    window.removeEventListener('online', actualizar);
    window.removeEventListener('offline', actualizar);
  };
}

export function useConexion() {
  return useSyncExternalStore(observarConexion, estadoConexion);
}
