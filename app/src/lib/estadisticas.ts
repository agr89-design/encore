import type { Concierto, Festival } from '../datos/tipos.ts';
import { anioDe, mesDe } from './fechas.ts';
import { porFechaYId } from './historia.ts';

type Entrada = { nombre: string; total: number };

export function conciertosPorAnio(
  conciertos: Concierto[],
  desde: number,
  hasta: number,
): { anio: number; total: number }[] {
  const resultado: { anio: number; total: number }[] = [];
  for (let anio = desde; anio <= hasta; anio++) {
    resultado.push({ anio, total: conciertos.filter((c) => anioDe(c.fecha) === anio).length });
  }
  return resultado;
}

export function racha(conciertos: Concierto[]): { desde: number; hasta: number; anios: number } | null {
  const anios = [...new Set(conciertos.map((c) => anioDe(c.fecha)))].sort((a, b) => a - b);
  if (anios.length === 0) return null;
  let mejor = { desde: anios[0], hasta: anios[0], anios: 1 };
  let actual = mejor;
  for (let i = 1; i < anios.length; i++) {
    actual =
      anios[i] === anios[i - 1] + 1
        ? { desde: actual.desde, hasta: anios[i], anios: actual.anios + 1 }
        : { desde: anios[i], hasta: anios[i], anios: 1 };
    if (actual.anios >= mejor.anios) mejor = actual; // empate: gana la más reciente
  }
  return mejor;
}

export function ranking<T>(items: T[], clave: (x: T) => string | string[], limite: number): Entrada[] {
  const cuenta = new Map<string, number>();
  for (const item of items) {
    const k = clave(item);
    const nombres = new Set(Array.isArray(k) ? k : [k]);
    for (const nombre of nombres) {
      if (nombre === '') continue;
      cuenta.set(nombre, (cuenta.get(nombre) ?? 0) + 1);
    }
  }
  return [...cuenta.entries()]
    .map(([nombre, total]) => ({ nombre, total }))
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, limite);
}

export function resumenAnio(
  conciertos: Concierto[],
  festivales: Festival[],
  anio: number,
): {
  total: number;
  festivales: number;
  ciudades: number;
  porMes: number[];
  primero?: Concierto;
  ultimo?: Concierto;
  mejor?: Concierto;
  conQuien: Entrada[];
  primerasVeces: string[];
} {
  const delAnio = conciertos.filter((c) => anioDe(c.fecha) === anio).sort(porFechaYId);

  const idsFestival = new Set<string>();
  for (const c of delAnio) if (c.festivalId) idsFestival.add(c.festivalId);
  for (const f of festivales) if ((f.inicio ? anioDe(f.inicio) : f.edicion) === anio) idsFestival.add(f.id);

  const porMes = new Array<number>(12).fill(0);
  for (const c of delAnio) if (c.fechaPrecision !== 'anio') porMes[mesDe(c.fecha) - 1]++; // sin mes conocido no se cuenta

  let mejor: Concierto | undefined;
  for (const c of delAnio) {
    if (c.valoracion === undefined) continue;
    // delAnio va en orden ascendente: >= deja la más reciente en caso de empate.
    if (mejor === undefined || c.valoracion >= (mejor.valoracion ?? 0)) mejor = c;
  }

  const anterior = new Set(conciertos.filter((c) => anioDe(c.fecha) < anio).map((c) => c.artista));
  const primerasVeces = [...new Set(delAnio.map((c) => c.artista))].filter((a) => !anterior.has(a));

  return {
    total: delAnio.length,
    festivales: idsFestival.size,
    ciudades: new Set(delAnio.map((c) => c.ciudad).filter((c) => c !== '')).size,
    porMes,
    primero: delAnio[0],
    ultimo: delAnio[delAnio.length - 1],
    mejor,
    conQuien: ranking(delAnio, (c) => c.acompanantes, 5),
    primerasVeces,
  };
}

/** Festival con más ediciones; en empate, el de la edición más reciente. */
export function festivalFavorito(festivales: Festival[]): { nombre: string; ediciones: number } | null {
  const porNombre = new Map<string, { ediciones: number; ultima: number }>();
  for (const f of festivales) {
    const previo = porNombre.get(f.nombre);
    porNombre.set(f.nombre, { ediciones: (previo?.ediciones ?? 0) + 1, ultima: Math.max(previo?.ultima ?? 0, f.edicion) });
  }
  let mejor: { nombre: string; ediciones: number; ultima: number } | null = null;
  for (const [nombre, v] of porNombre) {
    if (mejor === null || v.ediciones > mejor.ediciones || (v.ediciones === mejor.ediciones && v.ultima > mejor.ultima)) mejor = { nombre, ...v };
  }
  return mejor ? { nombre: mejor.nombre, ediciones: mejor.ediciones } : null;
}
