import type { Fecha, PrecisionFecha } from '../datos/tipos.ts';
import { leerAcompanantes } from './acompanantes.ts';
import { leerAnio, leerFecha, leerFechaAproximada } from './fechas.ts';

export const MAX_CARACTERES = 65536;
export const MAX_LINEAS = 1500;
export const MAX_LARGO_LINEA = 300;
export const TANDA = 40;

export type LineaNota = { n: number; texto: string; anioBloque: number | null; clave: string };
export type MotivoPendiente = 'sin_artista' | 'sin_fecha' | 'fecha_aproximada' | 'dudosa';
export type Interpretacion =
  | { tipo: 'concierto'; artista: string; fecha: Fecha; fui: boolean; acompanantes: string[]; comentario: string | null }
  | { tipo: 'festival'; nombre: string; anio: number; fui: boolean; acompanantes: string[]; comentario: string | null }
  | { tipo: 'pendiente'; motivo: MotivoPendiente; artista: string | null; fecha: Fecha | null; precision: PrecisionFecha | null }
  | { tipo: 'ignorar' };

// Emoji (con selector de variación o unión) y espacios al principio de la línea.
const EMOJI_INICIAL = /^[\p{Extended_Pictographic}️‍\s]+/u;

function sinTildes(t: string): string {
  return t.normalize('NFD').replace(/\p{M}/gu, '');
}

function colapsar(t: string): string {
  return t.replace(/\s+/g, ' ').trim();
}

/** Prepara el texto pegado: límites, líneas sin vacíos y año de cada bloque. El texto no se interpreta aquí. */
export function prepararNota(texto: string): { lineas: LineaNota[]; recortada: boolean } {
  let recortada = texto.length > MAX_CARACTERES;
  const crudas = texto.slice(0, MAX_CARACTERES).split(/\r?\n/);
  const lineas: LineaNota[] = [];
  let anioBloque: number | null = null;
  for (const cruda of crudas) {
    const t = cruda.trim();
    if (!t) continue;
    const anio = leerAnio(t);
    if (anio !== null) {
      anioBloque = anio;
      continue;
    }
    if (lineas.length >= MAX_LINEAS) {
      recortada = true;
      break;
    }
    const recorte = t.slice(0, MAX_LARGO_LINEA);
    const base = claveLinea(recorte);
    const clave = (anioBloque === null ? base : `${anioBloque}|${base}`).slice(0, MAX_LARGO_LINEA);
    lineas.push({ n: lineas.length + 1, texto: recorte, anioBloque, clave });
  }
  return { lineas, recortada };
}

/** Clave estable de una línea (sin ✅ ni otros emoji iniciales, minúsculas, sin tildes, espacios colapsados). */
export function claveLinea(texto: string): string {
  return colapsar(sinTildes(texto.replace(EMOJI_INICIAL, '')).toLowerCase()).slice(0, MAX_LARGO_LINEA);
}

/** Clave de duplicado de un artista (spec §10). */
export function normalizarArtista(nombre: string): string {
  const base = colapsar(sinTildes(nombre).toLowerCase()).replace(/^the /, '');
  return colapsar(base.replace(/[\p{P}\p{S}]/gu, ''));
}

const FECHA_DIA = /(^|\s)(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?(?=\s|\(|$)/;
const FECHA_APROX = /(^|\s)(\d{1,2}[/-]\d{4}|\d{4})(?=\s|\(|$)/;

function pendiente(
  motivo: MotivoPendiente,
  artista: string | null,
  fecha: Fecha | null = null,
  precision: PrecisionFecha | null = null,
): Interpretacion {
  return { tipo: 'pendiente', motivo, artista: artista ? artista.slice(0, 200) : null, fecha, precision };
}

/** Lee `[✅ ]Nombre DD/MM[/AAAA] [(acompañantes)] [- comentario]` solo con reglas. Nunca devuelve festival. */
export function leerPorReglas(l: LineaNota, _hoy: Fecha): Interpretacion {
  const prefijo = EMOJI_INICIAL.exec(l.texto)?.[0] ?? '';
  const fui = prefijo.includes('✅');
  const texto = l.texto.slice(prefijo.length).trim();

  const dia = FECHA_DIA.exec(texto);
  if (dia) {
    const nombre = texto.slice(0, dia.index).trim();
    const anio = dia[4] ?? (l.anioBloque !== null ? String(l.anioBloque) : null);
    const fecha = anio === null ? null : leerFecha(`${dia[2]}/${dia[3]}/${anio}`);
    if (!fecha) return pendiente('sin_fecha', nombre || null);
    if (!nombre) return pendiente('sin_artista', null, fecha, 'dia');
    const resto = texto.slice(dia.index + dia[0].length).trim();
    const paren = /^\(([^)]*)\)/.exec(resto);
    const acompanantes = paren ? leerAcompanantes(paren[1]) : [];
    const tras = (paren ? resto.slice(paren[0].length) : resto).trim();
    // Un rango de fechas (`12/06 - 14/06`) no es un comentario: lo decide la revisión.
    if (/^[-–—]\s*\d{1,2}\/\d{1,2}/.test(tras)) return pendiente('dudosa', nombre);
    const textoComentario = tras.replace(/^[-–—]\s*/, '').trim();
    const comentario = textoComentario.slice(0, MAX_LARGO_LINEA) || null;
    return { tipo: 'concierto', artista: nombre.slice(0, 200), fecha, fui, acompanantes, comentario };
  }

  const aprox = FECHA_APROX.exec(texto);
  if (aprox) {
    const nombre = texto.slice(0, aprox.index).trim();
    const f = leerFechaAproximada(aprox[2]);
    if (f && nombre) return pendiente('fecha_aproximada', nombre, f.fecha, f.precision);
  }
  return pendiente('sin_fecha', null);
}
