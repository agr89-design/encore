import { useRouter } from 'expo-router';
import React from 'react';
import { Pressable, Text } from 'react-native';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';

/** Pie de atribución de las fotos: lleva a la pantalla de créditos. */
export function EnlaceCreditos() {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push('/creditos')}
      style={{ marginTop: 24, minHeight: MEDIDAS.tactil, justifyContent: 'center' }}
    >
      <Text style={{ fontFamily: FUENTES.texto, fontSize: 12, color: COLORES.muted, textDecorationLine: 'underline' }}>Fotos de Wikimedia Commons · Créditos</Text>
    </Pressable>
  );
}
