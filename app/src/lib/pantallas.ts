import type { Concierto, Fecha, Proximo } from '../datos/tipos.ts';
import { anioDe } from './fechas.ts';

// Años con algún concierto hasta el año de `hoy`, de más reciente a más antiguo.
export function aniosConHistoria(conciertos: Concierto[], hoy: Fecha): number[] {
  const tope = anioDe(hoy);
  return [...new Set(conciertos.map((c) => anioDe(c.fecha)).filter((a) => a <= tope))].sort((a, b) => b - a);
}

export function anioInicial(anios: number[], hoy: Fecha): number {
  return anios[0] ?? anioDe(hoy);
}

// Copia ordenada por fecha ascendente; no muta la lista original.
export function proximosOrdenados(proximos: Proximo[]): Proximo[] {
  return [...proximos].sort((a, b) => a.fecha.localeCompare(b.fecha));
}

// `historia` viene de más reciente a más antiguo: el primer año es el último elemento.
export function primerAnio(historia: { anio: number }[]): number | undefined {
  return historia.length > 0 ? historia[historia.length - 1].anio : undefined;
}
