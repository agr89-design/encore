import type { Fecha } from '../datos/tipos.ts';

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

export function partesFechaCorta(f: Fecha): { dia: string; mes: string } {
  const { mes, dia } = partes(f);
  return { dia: String(dia), mes: MESES_CORTOS[mes - 1] };
}

export function fechaLarga(f: Fecha): string {
  const { anio, mes, dia } = partes(f);
  return `${dia} de ${MESES_LARGOS[mes - 1]} de ${anio}`;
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
