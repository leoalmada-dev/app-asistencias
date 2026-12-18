import { configuracionCuenta } from './configuracion';

export const api = configuracionCuenta(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
// No reutilizar una sesión, un borrador ni una cola al cambiar de proyecto Supabase.
export const espacio = `miPlantel:${import.meta.env.MODE}:${api?.url ?? 'sin-configurar'}`;
