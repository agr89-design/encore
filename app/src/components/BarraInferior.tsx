import { router } from 'expo-router';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';
import { Icono, type NombreIcono } from './Iconos.tsx';

export type Seccion = 'inicio' | 'estadisticas' | 'perfil';

const SECCIONES: { clave: Seccion; texto: string; icono: NombreIcono; ruta: '/' | '/estadisticas' | '/perfil' }[] = [
  { clave: 'inicio', texto: 'Inicio', icono: 'inicio', ruta: '/' },
  { clave: 'estadisticas', texto: 'Estadísticas', icono: 'estadisticas', ruta: '/estadisticas' },
  { clave: 'perfil', texto: 'Perfil', icono: 'perfil', ruta: '/perfil' },
];

/** Navegación principal: Inicio · Estadísticas · Perfil. Cambiar de sección sustituye la pantalla (no se apila). */
export function BarraInferior({ activa }: { activa: Seccion }) {
  const insets = useSafeAreaInsets();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel="Navegación principal"
      style={{
        flexDirection: 'row',
        paddingBottom: Math.max(insets.bottom, 10),
        backgroundColor: COLORES.bg,
        borderTopWidth: StyleSheet.hairlineWidth * 2,
        borderTopColor: COLORES.line,
      }}
    >
      {SECCIONES.map((s) => {
        const actual = s.clave === activa;
        const color = actual ? COLORES.text : COLORES.muted;
        return (
          <Pressable
            key={s.clave}
            accessibilityRole="tab"
            accessibilityState={{ selected: actual }}
            accessibilityLabel={s.texto}
            onPress={actual ? undefined : () => router.replace(s.ruta)}
            style={({ pressed }) => ({ flex: 1, minHeight: MEDIDAS.barra, alignItems: 'center', justifyContent: 'center', gap: 4, opacity: pressed ? 0.7 : 1 })}
          >
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, backgroundColor: actual ? COLORES.accent : 'transparent' }} />
            <Icono nombre={s.icono} color={color} tamano={24} />
            <Text style={{ fontFamily: FUENTES.textoMedio, fontSize: 12, color }}>{s.texto}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
