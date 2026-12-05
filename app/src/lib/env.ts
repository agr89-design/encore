import { validarConfiguracion } from './configuracion.ts';

// Expo solo sustituye process.env.EXPO_PUBLIC_* si se escribe literalmente.
export const ENV = validarConfiguracion(
  process.env.EXPO_PUBLIC_SUPABASE_URL,
  process.env.EXPO_PUBLIC_SUPABASE_KEY,
);
