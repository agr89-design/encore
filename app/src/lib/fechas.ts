import type { Fecha, PrecisionFecha } from '../datos/tipos.ts';

const MESES_CORTOS = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
const MESES_LARGOS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

// Las fechas se parten como texto: nunca new Date(f), para no depender de la zona horaria.
function partes(f: Fecha): { anio: number; mes: number; dia: number } {
  const [a, m, d] = f.split('-');
  return { anio: Number(a), mes: Number(m), dia: Number(d) };
}

export function anioDe(f: Fecha): number {
  return partes(f).anio;
}

export function mesDe(f: Fecha): number {
  return partes(f).mes;
}

export function fechaCorta(f: Fecha): string {
  const { mes, dia } = partes(f);
  return `${dia} ${MESES_CORTOS[mes - 1]}`;
}

export function partesFechaCorta(f: Fecha, p: PrecisionFecha = 'dia'): { dia: string; mes: string } {
  const { mes, dia } = partes(f);
  if (p === 'anio') return { dia: '—', mes: '' };
  if (p === 'mes') return { dia: '—', mes: MESES_CORTOS[mes - 1] };
  return { dia: String(dia), mes: MESES_CORTOS[mes - 1] };
}

export function fechaLarga(f: Fecha, p: PrecisionFecha = 'dia'): string {
  const { anio, mes, dia } = partes(f);
  if (p === 'anio') return String(anio);
  if (p === 'mes') return `${MESES_LARGOS[mes - 1]} de ${anio}`;
  return `${dia} de ${MESES_LARGOS[mes - 1]} de ${anio}`;
}

/** Fecha en mayúsculas con año: `28 ABR 2023`, `ABR 2023` o `2023`. */
export function textoFecha(f: Fecha, p: PrecisionFecha = 'dia'): string {
  const { anio, mes, dia } = partes(f);
  if (p === 'anio') return String(anio);
  if (p === 'mes') return `${MESES_CORTOS[mes - 1]} ${anio}`;
  return `${dia} ${MESES_CORTOS[mes - 1]} ${anio}`;
}

function aTexto(ms: number): Fecha {
  const d = new Date(ms);
  const a = String(d.getUTCFullYear()).padStart(4, '0');
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dia = String(d.getUTCDate()).padStart(2, '0');
  return `${a}-${m}-${dia}`;
}

export function diasEntre(inicio: Fecha, fin: Fecha): Fecha[] {
  const i = partes(inicio);
  const f = partes(fin);
  const desde = Date.UTC(i.anio, i.mes - 1, i.dia);
  const hasta = Date.UTC(f.anio, f.mes - 1, f.dia);
  const dias: Fecha[] = [];
  for (let t = desde; t <= hasta; t += 86_400_000) dias.push(aTexto(t));
  return dias;
}

export function textoValoracion(v?: number): string {
  return v === undefined ? 'Sin valorar' : `${String(v).replace('.', ',')} de 5`;
}

export function estrellas(v?: number): string {
  if (v === undefined) return '';
  const llenas = Math.floor(Math.min(5, Math.max(0, v))); // acotado a [0, 5]; la media estrella llega en la fase 5
  return '★'.repeat(llenas) + '☆'.repeat(5 - llenas);
}

export function tamanoTitulo(texto: string, base: number): number {
  const limite = 12;
  const minimo = Math.round(base * 0.55);
  if (texto.length <= limite) return base;
  return Math.max(minimo, Math.round((base * limite) / texto.length));
}

/** Lee `D/M/AAAA`, `DD/MM/AAAA` o `DD-MM-AAAA`; null si no existe o el año no está entre 1950 y 2100. */
export function leerFecha(texto: string): Fecha | null {
  const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(texto.trim());
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  const anio = Number(m[3]);
  if (anio < 1950 || anio > 2100 || mes < 1 || mes > 12 || dia < 1) return null;
  if (dia > new Date(Date.UTC(anio, mes, 0)).getUTCDate()) return null;
  return `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Hoy en hora local (nunca toISOString, que es UTC y a veces cambia el día). */
export function hoyLocal(ahora: Date = new Date()): Fecha {
  const a = String(ahora.getFullYear()).padStart(4, '0');
  const m = String(ahora.getMonth() + 1).padStart(2, '0');
  const d = String(ahora.getDate()).padStart(2, '0');
  return `${a}-${m}-${d}`;
}

export function esProximo(f: Fecha, hoy: Fecha): boolean {
  return f >= hoy;
}

/** Año de 4 cifras entre 1950 y 2100; null si no. */
export function leerAnio(texto: string): number | null {
  const t = texto.trim();
  if (!/^\d{4}$/.test(t)) return null;
  const n = Number(t);
  return n >= 1950 && n <= 2100 ? n : null;
}

/** Como `leerFecha`, y además `M/AAAA`, `MM/AAAA`, `MM-AAAA` y `AAAA` (primer día del mes o del año). */
export function leerFechaAproximada(texto: string): { fecha: Fecha; precision: PrecisionFecha } | null {
  const exacta = leerFecha(texto);
  if (exacta) return { fecha: exacta, precision: 'dia' };
  const t = texto.trim();
  const m = /^(\d{1,2})[/-](\d{4})$/.exec(t);
  if (m) {
    const mes = Number(m[1]);
    const anio = Number(m[2]);
    if (mes < 1 || mes > 12 || anio < 1950 || anio > 2100) return null;
    return { fecha: `${anio}-${String(mes).padStart(2, '0')}-01`, precision: 'mes' };
  }
  const anio = leerAnio(t);
  return anio === null ? null : { fecha: `${anio}-01-01`, precision: 'anio' };
}

/** Un concierto de día exacto puede ser futuro (es un próximo); uno aproximado, no. */
export function fechaAproximadaValida(f: Fecha, p: PrecisionFecha, hoy: Fecha): boolean {
  return p === 'dia' || f <= hoy;
}
