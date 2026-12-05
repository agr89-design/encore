import { FunctionsHttpError } from '@supabase/supabase-js';
import type { Fecha } from '../datos/tipos.ts';
import { aSetlistsEncontrados, type SetlistEncontrado } from './conciertos.ts';
import { supabase } from './supabase.ts';

// Cliente del proxy de setlist.fm (Edge Function `setlistfm-proxy`). La app nunca habla con
// setlist.fm ni conoce su clave: todo pasa por el proxy con la sesión de la usuaria.

export class ErrorSetlistfm extends Error {
  estado: number;
  constructor(estado: number, mensaje: string) {
    super(mensaje);
    this.estado = estado;
  }
}

async function llamar(cuerpo: Record<string, unknown>): Promise<{ setlists: SetlistEncontrado[]; total: number }> {
  const { data, error } = await supabase.functions.invoke<unknown>('setlistfm-proxy', { body: cuerpo });
  if (error) {
    const estado = error instanceof FunctionsHttpError ? error.context.status : 0;
    throw new ErrorSetlistfm(estado, estado === 429 ? 'Demasiadas búsquedas; espera un minuto.' : 'No se ha podido consultar setlist.fm.');
  }
  if (typeof data !== 'object' || data === null) throw new ErrorSetlistfm(0, 'No se ha podido consultar setlist.fm.');
  const { setlists, total } = data as { setlists?: unknown; total?: unknown };
  return {
    setlists: aSetlistsEncontrados(setlists),
    total: typeof total === 'number' && Number.isInteger(total) && total >= 0 ? total : 0,
  };
}

export async function buscarConcierto(b: {
  artista: string;
  fecha?: Fecha;
  ciudad?: string;
  anio?: number;
  pagina?: number;
  paraImportar?: boolean;
}): Promise<{ setlists: SetlistEncontrado[]; total: number }> {
  // Solo los campos presentes: el esquema del proxy es estricto.
  const cuerpo: Record<string, unknown> = { op: 'buscar_concierto', artista: b.artista };
  if (b.fecha !== undefined) cuerpo.fecha = b.fecha;
  if (b.ciudad !== undefined) cuerpo.ciudad = b.ciudad;
  if (b.anio !== undefined) cuerpo.anio = b.anio;
  if (b.pagina !== undefined) cuerpo.pagina = b.pagina;
  if (b.paraImportar === true) cuerpo.para_importar = true;
  return llamar(cuerpo);
}

export async function buscarFestival(
  nombre: string,
  anio: number,
  pagina = 1,
): Promise<{ setlists: SetlistEncontrado[]; total: number }> {
  return llamar({ op: 'buscar_festival', nombre, anio, pagina });
}
