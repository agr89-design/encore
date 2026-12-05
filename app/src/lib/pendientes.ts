import type { Fecha, PrecisionFecha } from '../datos/tipos.ts';
import type { SetlistEncontrado } from './conciertos.ts';
import { elegirSetlist } from './importacion.ts';
import type { MotivoPendiente } from './nota.ts';

/** Motivo de una línea pendiente, en claro. */
export function textoMotivo(m: MotivoPendiente): string {
  switch (m) {
    case 'sin_artista':
      return 'Falta el artista';
    case 'sin_fecha':
      return 'Falta la fecha';
    case 'fecha_aproximada':
      return 'Solo mes o año';
    default:
      return 'Dudosa';
  }
}

/** Mensajes de «Buscar otra vez» en Por revisar. */
export const TEXTO_EMPAREJADO = 'Emparejado con setlist.fm.';
export const TEXTO_SIN_SETLIST = 'setlist.fm no tiene este concierto.';
export const TEXTO_SIN_RESPUESTA = 'setlist.fm no responde. Inténtalo en un rato.';

/** Resultado de buscar otra vez: el setlist elegido (uno solo del mismo artista) o el aviso de que no hay. */
export function resolverBusqueda(artista: string, setlists: SetlistEncontrado[]): { setlist: SetlistEncontrado } | { aviso: string } {
  const setlist = elegirSetlist(artista, setlists);
  return setlist ? { setlist } : { aviso: TEXTO_SIN_SETLIST };
}

/** Datos con los que se abre «Añadir» desde una línea pendiente. Todo opcional: lo inválido se ignora. */
export type ParamsAnadir = {
  artista?: string;
  fecha?: { fecha: Fecha; precision: PrecisionFecha };
  pendiente?: string;
};

type Crudos = Record<string, string | string[] | undefined>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PRECISIONES: readonly PrecisionFecha[] = ['dia', 'mes', 'anio'];

function uno(v: string | string[] | undefined): string | undefined {
  return typeof v === 'string' ? v : undefined;
}

/** `AAAA-MM-DD` que existe y con el año entre 1950 y 2100 (como el formulario). */
export function fechaIsoValida(t: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return false;
  const anio = Number(m[1]);
  const mes = Number(m[2]);
  const dia = Number(m[3]);
  if (anio < 1950 || anio > 2100 || mes < 1 || mes > 12 || dia < 1) return false;
  return dia <= new Date(Date.UTC(anio, mes, 0)).getUTCDate();
}

/** Valida los parámetros de `/anadir` (llegan por la URL: no confiables). */
export function leerParamsAnadir(p: Crudos): ParamsAnadir {
  const salida: ParamsAnadir = {};
  const artista = uno(p.artista)?.trim();
  if (artista && artista.length <= 200) salida.artista = artista;
  const fecha = uno(p.fecha);
  const precision = uno(p.precision);
  if (fecha && fechaIsoValida(fecha) && precision && (PRECISIONES as readonly string[]).includes(precision)) {
    salida.fecha = { fecha, precision: precision as PrecisionFecha };
  }
  const pendiente = uno(p.pendiente);
  if (pendiente && UUID.test(pendiente)) salida.pendiente = pendiente.toLowerCase();
  return salida;
}

/** Fecha ISO al texto del formulario «a mano»: DD/MM/AAAA, MM/AAAA o AAAA según la precisión. */
export function textoFormulario(f: Fecha, p: PrecisionFecha): string {
  const [anio, mes, dia] = f.split('-');
  if (p === 'anio') return anio!;
  if (p === 'mes') return `${mes}/${anio}`;
  return `${dia}/${mes}/${anio}`;
}
