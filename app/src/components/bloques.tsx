import React from 'react';
import { Text, View } from 'react-native';
import type { Fecha, PrecisionFecha } from '../datos/tipos.ts';
import { partesFechaCorta } from '../lib/fechas.ts';
import { COLORES, FUENTES } from '../theme/tokens.ts';
import { Texto } from './ui.tsx';

type SeccionProps = {
  titulo: string;
  /** Texto pequeño a la derecha del título. */
  derecha?: string;
  /** Espacio bajo el título, en px. */
  espacio?: number;
  children: React.ReactNode;
};

/** Sección: raya de 2 px blanco roto, título en mayúsculas y, opcional, un dato a la derecha. */
export function Seccion({ titulo, derecha, espacio = 12, children }: SeccionProps) {
  return (
    <View style={{ marginTop: 26, paddingTop: 14, borderTopWidth: 2, borderTopColor: COLORES.text }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: espacio }}>
        <Text accessibilityRole="header" style={{ fontFamily: FUENTES.tituloMedio, fontSize: 28, lineHeight: 30, color: COLORES.text, textTransform: 'uppercase' }}>{titulo}</Text>
        {derecha ? <Texto variante="etiqueta">{derecha}</Texto> : null}
      </View>
      {children}
    </View>
  );
}

export type Cifra = {
  /** Número o, para casos como estrellas, un nodo ya pintado. */
  numero: React.ReactNode;
  etiqueta: string;
  /** Lectura para lector de pantalla; por defecto «número etiqueta». */
  descripcion?: string;
  /** Número en naranja sobre fondo negro. */
  naranja?: boolean;
  /** Caja destacada: fondo naranja y texto negro. */
  destacado?: boolean;
};

/** Fila de cajas con una cifra grande y su etiqueta. La etiqueta nunca se corta ni se parte a mitad de palabra. */
export function FilaCifras({ cifras, columnas = 3 }: { cifras: Cifra[]; columnas?: 2 | 3 }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {cifras.map((c) => {
        const descripcion = c.descripcion ?? `${typeof c.numero === 'string' || typeof c.numero === 'number' ? c.numero : ''} ${c.etiqueta}`.trim();
        const textoNumero = typeof c.numero === 'string' || typeof c.numero === 'number';
        return (
          <View
            key={c.etiqueta}
            accessible
            accessibilityLabel={descripcion}
            style={{
              flexGrow: 1,
              flexShrink: 0,
              flexBasis: columnas === 2 ? '45%' : '28%',
              minWidth: 0,
              borderWidth: 1,
              borderColor: c.destacado ? COLORES.accent : COLORES.line2,
              backgroundColor: c.destacado ? COLORES.accent : 'transparent',
              paddingVertical: 10,
              paddingHorizontal: 8,
            }}
          >
            <View style={{ minHeight: 42, justifyContent: 'center' }}>
              {textoNumero ? (
                <Text style={{ fontFamily: FUENTES.titulo, fontSize: 40, lineHeight: 42, color: c.destacado ? COLORES.onAccent : c.naranja ? COLORES.accent : COLORES.text }}>{String(c.numero)}</Text>
              ) : (
                c.numero
              )}
            </View>
            <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 10, lineHeight: 14, letterSpacing: columnas === 2 ? 2 : 1, color: c.destacado ? COLORES.onAccent : COLORES.muted, textTransform: 'uppercase' }}>{c.etiqueta}</Text>
          </View>
        );
      })}
    </View>
  );
}

/** Columna naranja con el día y el mes, a la izquierda de las filas de historia y próximos. */
export function ColumnaFecha({ fecha, precision = 'dia' }: { fecha: Fecha; precision?: PrecisionFecha }) {
  const { dia, mes } = partesFechaCorta(fecha, precision);
  return (
    <View style={{ width: 54 }}>
      <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 13, lineHeight: 17, color: COLORES.accent }}>{dia}</Text>
      <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 13, lineHeight: 17, color: COLORES.accent }}>{mes}</Text>
    </View>
  );
}
