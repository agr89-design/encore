import React from 'react';
import { Text, View } from 'react-native';
import { tamanoTitulo, textoFecha } from '../lib/fechas.ts';
import type { PrecisionFecha } from '../datos/tipos.ts';
import { COLORES, FUENTES } from '../theme/tokens.ts';

type Props = { artista: string; fecha: string; fechaPrecision?: PrecisionFecha; sala: string; ciudad: string; numero: number };

const etiqueta = { fontFamily: FUENTES.textoFuerte, fontSize: 10, letterSpacing: 1.5, color: COLORES.onPaperMuted } as const;
const dato = { fontFamily: FUENTES.textoFuerte, fontSize: 15, lineHeight: 20, color: COLORES.onPaper } as const;

/** Entrada de papel: artista, fecha, sala y el número del concierto en tu historia. */
export function Entrada({ artista, fecha, fechaPrecision = 'dia', sala, ciudad, numero }: Props) {
  const tam = tamanoTitulo(artista, 56);
  const fechaLeida = textoFecha(fecha, fechaPrecision);
  return (
    <View
      accessible
      accessibilityLabel={`Entrada: ${artista}, ${fechaLeida}, ${sala}, ${ciudad}. Número ${numero} en tu historia`}
      style={{ backgroundColor: COLORES.paper, flexDirection: 'row' }}
    >
      <View aria-hidden style={{ position: 'absolute', left: -12, top: '50%', marginTop: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: COLORES.bg }} />
      <View aria-hidden style={{ position: 'absolute', right: -12, top: '50%', marginTop: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: COLORES.bg }} />
      <View style={{ flex: 1, minWidth: 0, paddingTop: 20, paddingBottom: 18, paddingLeft: 24, paddingRight: 18, borderRightWidth: 2, borderRightColor: COLORES.muted, borderStyle: 'dashed' }}>
        <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 11, letterSpacing: 2, color: COLORES.paperRed }}>ENTRADA · CONCIERTO</Text>
        <Text style={{ marginTop: 6, fontFamily: FUENTES.titulo, fontSize: tam, lineHeight: Math.round(tam * 0.95), color: COLORES.onPaper, textTransform: 'uppercase' }}>{artista}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18, marginTop: 16 }}>
          <View>
            <Text style={etiqueta}>FECHA</Text>
            <Text style={dato}>{fechaLeida}</Text>
          </View>
          <View style={{ flexShrink: 1 }}>
            <Text style={etiqueta}>SALA</Text>
            <Text style={dato}>{`${sala}, ${ciudad}`}</Text>
          </View>
        </View>
        <Text style={{ marginTop: 14, fontFamily: FUENTES.textoFuerte, fontSize: 12, letterSpacing: 0.5, color: COLORES.paperRed }}>{`Nº ${numero} en tu historia`}</Text>
      </View>
      <View aria-hidden style={{ width: 70, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={etiqueta}>Nº</Text>
        <Text style={{ fontFamily: FUENTES.titulo, fontSize: 40, lineHeight: 44, color: COLORES.onPaper }}>{numero}</Text>
      </View>
    </View>
  );
}
