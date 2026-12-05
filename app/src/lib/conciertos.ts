// Lógica pura de la capa de datos: validar lo que llega del proxy y pasar entre
// el formato de la app y el de la base de datos. Sin red ni Supabase (se prueba con `npm test`).
import type { Concierto, Fecha, PrecisionFecha, Proximo, Valoracion } from '../datos/tipos.ts';
import { leerAcompanantes } from './acompanantes.ts';

// Misma forma que `SetlistLimpio` del proxy (supabase/functions/setlistfm-proxy/limpieza.ts);
// se redefine aquí porque la app no importa de supabase/.
export type SetlistEncontrado = {
  id: string;
  url: string | null;
  fecha: Fecha;
  artista: { nombre: string; mbid: string | null };
  sala: string | null;
  ciudad: string | null;
  pais: string | null;
  gira: string | null;
  canciones: { titulo: string; enEncore: boolean }[];
};

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);
const textoONulo = (v: unknown): string | null => (typeof v === 'string' ? v : null);

function fechaValida(v: unknown): v is Fecha {
  if (typeof v !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return false;
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (a < 1950 || a > 2100) return false;
  const f = new Date(Date.UTC(a, mes - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === mes - 1 && f.getUTCDate() === d;
}

function aSetlist(v: unknown): SetlistEncontrado | null {
  if (!esObjeto(v) || !esObjeto(v.artista)) return null;
  const nombre = v.artista.nombre;
  if (typeof v.id !== 'string' || !/^[0-9a-f]{4,16}$/.test(v.id)) return null;
  if (!fechaValida(v.fecha)) return null;
  if (typeof nombre !== 'string' || nombre.trim() === '') return null;
  const canciones = Array.isArray(v.canciones) ? v.canciones : [];
  return {
    id: v.id,
    url: textoONulo(v.url),
    fecha: v.fecha,
    artista: { nombre, mbid: textoONulo(v.artista.mbid) },
    sala: textoONulo(v.sala),
    ciudad: textoONulo(v.ciudad),
    pais: textoONulo(v.pais),
    gira: textoONulo(v.gira),
    canciones: canciones
      .filter((c): c is { titulo: string; enEncore?: unknown } => esObjeto(c) && typeof c.titulo === 'string' && c.titulo.trim() !== '')
      .map((c) => ({ titulo: c.titulo, enEncore: c.enEncore === true })),
  };
}

/** Comprobación defensiva de la respuesta del proxy: descarta lo que no tenga id, fecha y artista válidos. */
export function aSetlistsEncontrados(v: unknown): SetlistEncontrado[] {
  if (!Array.isArray(v)) return [];
  return v.map(aSetlist).filter((s): s is SetlistEncontrado => s !== null);
}

export type NuevoConcierto = {
  concierto: {
    artista: string;
    fecha: Fecha;
    /** Si falta, el servidor entiende día exacto. */
    fecha_precision?: PrecisionFecha;
    sala: string | null;
    ciudad: string | null;
    pais: string | null;
    setlistfm_id: string | null;
    setlistfm_url: string | null;
    artista_mbid: string | null;
  };
  acompanantes: string[];
  canciones: { titulo: string; en_encore: boolean }[];
};

export function nuevoDesdeSetlist(s: SetlistEncontrado, acompanantes: string): NuevoConcierto {
  return {
    concierto: {
      artista: s.artista.nombre,
      fecha: s.fecha,
      sala: s.sala,
      ciudad: s.ciudad,
      pais: s.pais,
      setlistfm_id: s.id,
      setlistfm_url: s.url,
      artista_mbid: s.artista.mbid,
    },
    acompanantes: leerAcompanantes(acompanantes),
    canciones: s.canciones.map((c) => ({ titulo: c.titulo, en_encore: c.enEncore })),
  };
}

const vacioANulo = (t: string): string | null => (t.trim() === '' ? null : t.trim());

export function nuevoAMano(
  d: { artista: string; fecha: Fecha; fechaPrecision?: PrecisionFecha; sala: string; ciudad: string; pais: string },
  acompanantes: string,
): NuevoConcierto {
  return {
    concierto: {
      artista: d.artista.trim(),
      fecha: d.fecha,
      fecha_precision: d.fechaPrecision ?? 'dia',
      sala: vacioANulo(d.sala),
      ciudad: vacioANulo(d.ciudad),
      pais: vacioANulo(d.pais),
      setlistfm_id: null,
      setlistfm_url: null,
      artista_mbid: null,
    },
    acompanantes: leerAcompanantes(acompanantes),
    canciones: [],
  };
}

export type FilaConciertoBD = {
  id: string;
  artista: string;
  artista_mbid?: string | null;
  fecha: string;
  fecha_precision?: PrecisionFecha;
  sala: string | null;
  ciudad: string | null;
  pais: string | null;
  estado: 'asistido' | 'no_asistido';
  valoracion: number | null;
  nota: string | null;
  favorito: boolean;
  festival_id: string | null;
  emparejado: 'si' | 'no' | 'revisar';
  setlistfm_url: string | null;
  canciones: { posicion: number; titulo: string; en_encore: boolean; favorita: boolean }[];
  concierto_acompanantes: { acompanantes: { nombre: string } | null }[];
};

export function aConcierto(f: FilaConciertoBD): Concierto & { noAsistido: boolean } {
  return {
    id: f.id,
    artista: f.artista,
    artistaMbid: f.artista_mbid ?? undefined,
    fecha: f.fecha,
    fechaPrecision: f.fecha_precision === 'mes' || f.fecha_precision === 'anio' ? f.fecha_precision : undefined,
    sala: f.sala ?? '',
    ciudad: f.ciudad ?? '',
    pais: f.pais ?? '',
    setlist: [...f.canciones]
      .sort((a, b) => a.posicion - b.posicion)
      .map((c) => ({ titulo: c.titulo, enEncore: c.en_encore, favorita: c.favorita })),
    setlistfmUrl: f.setlistfm_url ?? undefined,
    acompanantes: f.concierto_acompanantes.flatMap((a) => (a.acompanantes ? [a.acompanantes.nombre] : [])),
    // Hasta la fase 5 (medias estrellas) la app solo muestra 1–5 enteras.
    valoracion: f.valoracion === null ? undefined : (Math.min(5, Math.max(1, Math.round(f.valoracion))) as Valoracion),
    nota: f.nota ?? undefined,
    favorito: f.favorito,
    festivalId: f.festival_id ?? undefined,
    emparejado: f.emparejado,
    noAsistido: f.estado === 'no_asistido',
  };
}

/** Historia (pasados) y próximos (hoy en adelante); los «no asistido» no van a ninguno. */
export function separarPorFecha(
  cs: (Concierto & { noAsistido?: boolean })[],
  hoy: Fecha,
): { historia: Concierto[]; proximos: Proximo[] } {
  const historia: Concierto[] = [];
  const proximos: Proximo[] = [];
  for (const { noAsistido, ...c } of cs) {
    if (noAsistido) continue;
    if (c.fechaPrecision === undefined && c.fecha >= hoy) {
      proximos.push({
        id: c.id,
        titulo: c.artista,
        fecha: c.fecha,
        ciudad: c.ciudad,
        sala: c.sala || undefined,
        festivalId: c.festivalId,
        acompanantes: c.acompanantes,
      });
    } else {
      historia.push(c);
    }
  }
  return { historia, proximos };
}

export function mensajeAlGuardar(error: { code?: string; message?: string } | null): string {
  if (error?.code === '23505') return 'Ya tienes este concierto.';
  // 22023 también se usa para otras entradas inválidas y topes: solo la fecha futura se traduce.
  if (error?.code === '22023' && /futura/i.test(error.message ?? '')) return 'Una fecha aproximada no puede ser futura.';
  return 'No se ha podido guardar. Inténtalo otra vez.';
}
