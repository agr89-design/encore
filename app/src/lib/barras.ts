export type DatoBarra = { etiqueta: string; total: number; destacado?: boolean; lectura?: string };

/** Altura de cada barra en píxeles: proporcional al máximo; 0 se queda en 0 y el resto mide al menos 3. */
export function alturasBarras(datos: DatoBarra[], alto: number): number[] {
  const maximo = Math.max(0, ...datos.map((d) => d.total));
  if (maximo === 0) return datos.map(() => 0);
  return datos.map((d) => (d.total === 0 ? 0 : Math.max(3, Math.round((d.total / maximo) * alto))));
}

/** Texto que lee el lector de pantalla: «2025: 4 conciertos, 2026: 1 concierto…». */
export function textoBarras(datos: DatoBarra[], unidad: [string, string] = ['concierto', 'conciertos']): string {
  return datos.map((d) => `${d.lectura ?? d.etiqueta}: ${d.total} ${d.total === 1 ? unidad[0] : unidad[1]}`).join(', ');
}
