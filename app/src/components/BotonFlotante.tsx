import React from 'react';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORES, MEDIDAS } from '../theme/tokens.ts';
import { Icono } from './Iconos.tsx';

type Props = { onPress?: () => void; accessibilityLabel: string };

/** FAB cuadrado naranja de 60 px, flotando sobre la barra inferior. */
export function BotonFlotante({ onPress, accessibilityLabel }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => ({
        position: 'absolute',
        right: MEDIDAS.margen,
        bottom: MEDIDAS.barra + Math.max(insets.bottom, 10) + 32,
        width: MEDIDAS.fab,
        height: MEDIDAS.fab,
        borderRadius: MEDIDAS.radio,
        backgroundColor: COLORES.accent,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <Icono nombre="mas" tamano={28} color={COLORES.onAccent} />
    </Pressable>
  );
}
