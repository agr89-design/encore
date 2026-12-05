// Solo variables PÚBLICAS (EXPO_PUBLIC_*): todo lo que se empaqueta en la app lo puede leer
// cualquiera. La clave publicable de Supabase está pensada para el cliente; lo que protege
// los datos es RLS. Nunca una clave secreta de Supabase, de setlist.fm ni de Anthropic.
// Los mensajes de error nunca incluyen el valor recibido.

function obligatoria(nombre: string, valor: string | undefined): string {
  if (!valor) throw new Error(`Falta la variable de entorno ${nombre}. Revisa app/.env (ver .env.example).`);
  return valor;
}

export function validarConfiguracion(
  url: string | undefined,
  clave: string | undefined,
): { supabaseUrl: string; supabaseKey: string } {
  const supabaseUrl = obligatoria('EXPO_PUBLIC_SUPABASE_URL', url);
  const supabaseKey = obligatoria('EXPO_PUBLIC_SUPABASE_KEY', clave);
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(supabaseUrl)) {
    throw new Error('EXPO_PUBLIC_SUPABASE_URL debe ser https://<proyecto>.supabase.co');
  }
  if (/sb_secret_|service_role/.test(supabaseKey) || !supabaseKey.startsWith('sb_publishable_')) {
    // Defensa en profundidad: nunca arrancar con una clave secreta en el cliente.
    throw new Error('EXPO_PUBLIC_SUPABASE_KEY debe ser la clave PUBLICABLE (sb_publishable_…).');
  }
  return { supabaseUrl, supabaseKey };
}
