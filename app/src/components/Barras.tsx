import React from 'react';
import { Text, View } from 'react-native';
import { alturasBarras, textoBarras, type DatoBarra } from '../lib/barras.ts';
import { COLORES, FUENTES } from '../theme/tokens.ts';

type Props = { datos: DatoBarra[]; alto?: number; unidad?: [string, string] };

/** Gráfica de barras con Views: el destacado va en naranja. Se anuncia como una sola imagen con todos los valores. */
export function Barras({ datos, alto = 120, unidad }: Props) {
  const alturas = alturasBarras(datos, alto);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={textoBarras(datos, unidad)}>
      <View aria-hidden style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: alto + 20 }}>
        {datos.map((d, i) => (
          <View key={`${d.etiqueta}-${i}`} style={{ flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'flex-end' }}>
            {d.destacado ? <Text style={{ fontFamily: FUENTES.titulo, fontSize: 16, lineHeight: 20, color: COLORES.accent }}>{d.total}</Text> : null}
            <View style={{ width: '100%', height: alturas[i], backgroundColor: d.destacado ? COLORES.accent : COLORES.line2 }} />
          </View>
        ))}
      </View>
      <View aria-hidden style={{ flexDirection: 'row', gap: 2, marginTop: 6, borderTopWidth: 1, borderTopColor: COLORES.line2, paddingTop: 6 }}>
        {datos.map((d, i) => (
          <Text key={`${d.etiqueta}-${i}`} numberOfLines={1} style={{ flex: 1, minWidth: 0, textAlign: 'center', fontFamily: FUENTES.textoFuerte, fontSize: 10, color: d.destacado ? COLORES.text : COLORES.muted }}>
            {d.etiqueta}
          </Text>
        ))}
      </View>
    </View>
  );
}
