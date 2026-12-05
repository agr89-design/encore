// Lógica pura de la pantalla de acceso: validación y mensajes.

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;

export const MENSAJES = {
  emailInvalido: 'Revisa el email.',
  codigoEnviado: 'Si este email tiene acceso, te llegará un código de 6 dígitos. Caduca en 10 minutos.',
  demasiados: 'Demasiados intentos seguidos. Espera un minuto y vuelve a probar.',
  codigoIncompleto: 'El código tiene 6 dígitos.',
  codigoMalo: 'Código incorrecto o caducado.',
  sinConexion: 'No hay conexión. Prueba otra vez.',
} as const;

/** Email en minúsculas y sin espacios en los extremos; `null` si no es válido. */
export function normalizarEmail(texto: string): string | null {
  const e = texto.trim().toLowerCase();
  if (e.length > 254 || !EMAIL.test(e)) return null;
  return e;
}

/** Solo dígitos, como mucho 6. */
export function limpiarCodigo(texto: string): string {
  return texto.replace(/\D/g, '').slice(0, 6);
}

export function codigoCompleto(codigo: string): boolean {
  return /^\d{6}$/.test(codigo);
}

/** Un error de red llega sin `status` o con `status: 0`. */
function esRed(error: { status?: number }): boolean {
  return !error.status;
}

/**
 * Mensaje tras pedir el código: la app muestra el mismo exista o no el email. La respuesta de la API
 * sí puede variar (con el registro cerrado, un email desconocido devuelve error); es un límite de Supabase.
 */
export function mensajeAlPedir(error: { status?: number } | null): string {
  if (!error) return MENSAJES.codigoEnviado;
  if (error.status === 429) return MENSAJES.demasiados;
  if (esRed(error)) return MENSAJES.sinConexion;
  return MENSAJES.codigoEnviado;
}

/** Mensaje cuando falla la comprobación del código. */
export function mensajeAlVerificar(error: { status?: number }): string {
  if (error.status === 429) return MENSAJES.demasiados;
  if (esRed(error)) return MENSAJES.sinConexion;
  return MENSAJES.codigoMalo;
}
