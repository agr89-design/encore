/** Iniciales del artista: primera letra de las dos primeras palabras, en mayúsculas. */
export function iniciales(artista: string): string {
  return artista
    .split(/\s+/)
    .filter((p) => p.length > 0)
    .slice(0, 2)
    .map((p) => Array.from(p)[0]!.toUpperCase())
    .join('');
}
