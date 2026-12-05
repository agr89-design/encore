import type { Concierto, FilaHistoria, Festival } from '../datos/tipos.ts';
import { anioDe } from './fechas.ts';

/** Orden por fecha y, a igualdad de fecha, por id (estable). */
export function porFechaYId(a: Concierto, b: Concierto): number {
  return a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id);
}

export function historiaPorAnio(
  conciertos: Concierto[],
  festivales: Festival[],
): { anio: number; filas: FilaHistoria[] }[] {
  const idsFestival = new Set(festivales.map((f) => f.id));
  const filas: { fecha: string; anio?: number; fila: FilaHistoria }[] = [];

  for (const c of conciertos) {
    // Un concierto de un festival desconocido no se pierde: sale suelto.
    if (c.festivalId && idsFestival.has(c.festivalId)) continue;
    filas.push({ fecha: c.fecha, fila: { tipo: 'concierto', concierto: c } });
  }
  for (const f of festivales) {
    const suyos = conciertos.filter((c) => c.festivalId === f.id).sort(porFechaYId);
    // Sin días, el festival va al final de su año (clave vacía: lo último al ordenar de más nuevo a más viejo).
    filas.push({ fecha: f.inicio ?? '', anio: f.inicio ? undefined : f.edicion, fila: { tipo: 'festival', festival: f, conciertos: suyos } });
  }

  const porAnio = new Map<number, { fecha: string; fila: FilaHistoria }[]>();
  for (const x of filas) {
    const anio = x.anio ?? anioDe(x.fecha);
    const lista = porAnio.get(anio) ?? [];
    lista.push(x);
    porAnio.set(anio, lista);
  }

  return [...porAnio.keys()]
    .sort((a, b) => b - a)
    .map((anio) => ({
      anio,
      filas: (porAnio.get(anio) ?? []).sort((a, b) => b.fecha.localeCompare(a.fecha)).map((x) => x.fila),
    }));
}

export function numeroEnHistoria(conciertos: Concierto[], id: string): number {
  const orden = [...conciertos].sort(porFechaYId);
  return orden.findIndex((c) => c.id === id) + 1;
}
