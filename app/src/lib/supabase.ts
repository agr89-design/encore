import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { almacenSeguro } from './almacenSeguro.ts';
import { ENV } from './env.ts';

export const supabase = createClient(ENV.supabaseUrl, ENV.supabaseKey, {
  auth: {
    // Web: localStorage (se protegerá con CSP en la fase 8). Móvil: almacén cifrado del sistema.
    storage: Platform.OS === 'web' ? undefined : almacenSeguro,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

// En el móvil, refrescar el token solo con la app en primer plano.
// El listener es de módulo (singleton) y no se elimina a propósito.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (estado) => {
    if (estado === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
