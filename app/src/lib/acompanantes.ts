const MAX_NOMBRES = 30;
const MAX_LARGO = 80;

/** Separa por `/` y `,`; sin vacíos ni repetidos (sin distinguir mayúsculas, gana la primera forma). */
export function leerAcompanantes(texto: string): string[] {
  const vistos = new Set<string>();
  const nombres: string[] = [];
  for (const trozo of texto.split(/[/,]/)) {
    const nombre = trozo.trim().slice(0, MAX_LARGO).trim();
    if (!nombre) continue;
    const clave = nombre.toLowerCase();
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    nombres.push(nombre);
    if (nombres.length >= MAX_NOMBRES) break;
  }
  return nombres;
}
