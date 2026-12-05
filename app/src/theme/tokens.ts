// Tokens de diseño «Cartel de gira» (ver DISENO.md).

export const COLORES = {
  bg: '#0D0D0D',
  surface: '#161514',
  line: '#2B2927',
  line2: '#3A3734',
  text: '#F5F1E8',
  muted: '#A39E95',
  accent: '#FF5A3C',
  /** Texto sobre naranja: siempre negro. */
  onAccent: '#0D0D0D',
  paper: '#F5F1E8',
  onPaper: '#0D0D0D',
  /** Texto secundario sobre papel (etiquetas de la entrada). */
  onPaperMuted: '#5E5A55',
  paperRed: '#C2381F',
} as const;

export const FUENTES = {
  titulo: 'BigShouldersDisplay_900Black',
  tituloMedio: 'BigShouldersDisplay_800ExtraBold',
  texto: 'Archivo_400Regular',
  textoMedio: 'Archivo_500Medium',
  textoFuerte: 'Archivo_700Bold',
} as const;

export const MEDIDAS = {
  margen: 24,
  tactil: 44,
  radio: 2,
  botonAlto: 52,
  fab: 60,
  /** Alto mínimo de la barra inferior (sin el margen de seguridad). */
  barra: 56,
} as const;
