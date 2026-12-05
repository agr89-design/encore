import React from 'react';
import { Text, View } from 'react-native';
import { COLORES, FUENTES } from '../theme/tokens.ts';

type Props = { tamano: number; redondo?: boolean };

/** Icono «Apilado» (propuesta 6): EN / CO / RE en tres líneas, RE en naranja. `redondo` simula la máscara circular de Android. */
export function IconoApilado({ tamano, redondo = false }: Props) {
  const fuente = Math.round(tamano * (redondo ? 0.28 : 0.39));
  const linea = { fontFamily: FUENTES.titulo, fontSize: fuente, lineHeight: Math.round(fuente * 0.9), textTransform: 'uppercase', textAlign: 'center' } as const;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="Icono de Encore"
      style={{
        width: tamano,
        height: tamano,
        backgroundColor: COLORES.bg,
        borderWidth: 1,
        borderColor: COLORES.line2,
        alignItems: 'center',
        justifyContent: 'center',
        overflow: 'hidden',
        borderRadius: redondo ? tamano / 2 : 0,
      }}
    >
      <Text style={[linea, { color: COLORES.text }]}>En</Text>
      <Text style={[linea, { color: COLORES.text }]}>Co</Text>
      <Text style={[linea, { color: COLORES.accent }]}>Re</Text>
    </View>
  );
}
