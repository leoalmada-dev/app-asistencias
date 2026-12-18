// Este valor es público. Una clave privilegiada nunca debe entrar al bundle.
export function configuracionCuenta(url, clave) {
  if (!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(clave)) return null;
  let api;
  try {
    api = new URL(url);
  } catch {
    return null;
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(api.hostname);
  if (api.protocol !== 'https:' && !(local && api.protocol === 'http:')) return null;
  if (api.username || api.password || api.pathname !== '/' || api.search || api.hash) return null;
  return { url: api.origin, clave };
}
