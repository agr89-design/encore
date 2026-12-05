import React from 'react';
import { Text, View } from 'react-native';
import { estrellas, textoValoracion } from '../lib/fechas.ts';
import { COLORES, FUENTES } from '../theme/tokens.ts';

type Props = { valor?: number; tamano?: number };

/** Estrellas visuales; se anuncian como texto («4 de 5»). */
export function Estrellas({ valor, tamano = 30 }: Props) {
  if (valor === undefined) {
    return <Text style={{ fontFamily: FUENTES.texto, fontSize: 17, lineHeight: 24, color: COLORES.muted }}>{textoValoracion(valor)}</Text>;
  }
  const glifos = Array.from(estrellas(valor));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={textoValoracion(valor)}>
      <Text aria-hidden style={{ fontSize: tamano, lineHeight: Math.round(tamano * 1.2), letterSpacing: 3 }}>
        {glifos.map((g, i) => (
          <Text key={i} style={{ color: g === '★' ? COLORES.accent : COLORES.line2 }}>
            ★
          </Text>
        ))}
      </Text>
    </View>
  );
}
