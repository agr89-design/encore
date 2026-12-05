import type { Fecha } from '../datos/tipos.ts';
import { leerAnio, leerFecha } from './fechas.ts';

export type Consulta = { artista: string; fecha?: Fecha; ciudad?: string; anio?: number };

const MAXIMO = 100; // límite del proxy para artista y ciudad

/** Valida los campos de la búsqueda en setlist.fm; `consulta` es null mientras no se pueda buscar. */
export function validarBusqueda(c: { artista: string; fecha: string; ciudad: string; anio: string }): {
  consulta: Consulta | null;
  errorArtista: string | null;
  errorFecha: string | null;
  errorCiudad: string | null;
  errorAnio: string | null;
  errorJuntos: string | null;
} {
  const artista = c.artista.trim();
  const ciudad = c.ciudad.trim();
  const fecha = leerFecha(c.fecha);
  const anio = leerAnio(c.anio);
  const errorArtista = artista.length > MAXIMO ? 'El artista admite hasta 100 letras para buscar.' : null;
  const errorFecha = c.fecha.trim() !== '' && !fecha ? 'Fecha no válida. Usa DD/MM/AAAA.' : null;
  const errorAnio = c.anio.trim() !== '' && anio === null ? 'Año no válido (entre 1950 y 2100).' : null;
  const errorCiudad =
    ciudad.length === 1 ? 'La ciudad necesita al menos 2 letras.' : ciudad.length > MAXIMO ? 'La ciudad admite hasta 100 letras para buscar.' : null;
  const errorJuntos = fecha && anio !== null ? 'Pon la fecha o el año, no los dos.' : null;
  const hayCriterio = fecha !== null || anio !== null || ciudad.length >= 2;
  const bien = artista.length >= 2 && hayCriterio && !errorArtista && !errorFecha && !errorAnio && !errorCiudad && !errorJuntos;
  let consulta: Consulta | null = null;
  if (bien) {
    consulta = { artista };
    if (fecha) consulta.fecha = fecha;
    if (ciudad.length >= 2) consulta.ciudad = ciudad;
    if (anio !== null) consulta.anio = anio;
  }
  return { consulta, errorArtista, errorFecha, errorCiudad, errorAnio, errorJuntos };
}
