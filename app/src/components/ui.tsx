import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';
import { BarraInferior, type Seccion } from './BarraInferior.tsx';

type Variante = 'titulo' | 'cuerpo' | 'etiqueta' | 'secundario';

type TextoProps = { variante?: Variante; tamano?: number; color?: string; children: React.ReactNode };

/** Texto con los tipos del cartel: títulos en Big Shoulders mayúsculas, etiquetas con espaciado ancho. */
export function Texto({ variante = 'cuerpo', tamano, color, children }: TextoProps) {
  const base = ESTILOS[variante];
  return <Text style={[base, tamano ? { fontSize: tamano, lineHeight: Math.round(tamano * (variante === 'titulo' ? 1.05 : 1.4)) } : null, color ? { color } : null]}>{children}</Text>;
}

/** Título de pantalla: raya de 2 px blanco roto encima y el texto en mayúsculas. */
export function Titular({ children }: { children: React.ReactNode }) {
  return (
    <View style={{ borderTopWidth: 2, borderTopColor: COLORES.text, paddingTop: 10, marginBottom: 16 }}>
      <Text accessibilityRole="header" style={ESTILOS.titulo}>
        {children}
      </Text>
    </View>
  );
}

type BotonProps = { texto: string; tipo: 'principal' | 'secundario'; onPress?: () => void; desactivado?: boolean; /** Etiqueta accesible si el texto solo no basta (p. ej. botones repetidos en una lista). */ etiqueta?: string };

export function Boton({ texto, tipo, onPress, desactivado = false, etiqueta }: BotonProps) {
  const principal = tipo === 'principal';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta ?? texto}
      accessibilityState={{ disabled: desactivado }}
      disabled={desactivado}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: MEDIDAS.botonAlto,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
        borderRadius: MEDIDAS.radio,
        backgroundColor: principal ? COLORES.accent : 'transparent',
        borderWidth: principal ? 0 : 2,
        borderColor: COLORES.text,
        opacity: desactivado ? 0.4 : pressed ? 0.8 : 1,
      })}
    >
      <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 15, letterSpacing: 1.5, textTransform: 'uppercase', color: principal ? COLORES.onAccent : COLORES.text }}>{texto}</Text>
    </Pressable>
  );
}

type ChipProps = { texto: string; activo: boolean; onPress?: () => void; rol?: 'button' | 'tab' };

/** Chip rectangular: seleccionado = fondo blanco roto y texto negro. */
export function Chip({ texto, activo, onPress, rol = 'button' }: ChipProps) {
  return (
    <Pressable
      accessibilityRole={rol}
      accessibilityState={{ selected: activo }}
      onPress={onPress}
      style={{
        minHeight: MEDIDAS.tactil,
        justifyContent: 'center',
        paddingHorizontal: 14,
        borderRadius: MEDIDAS.radio,
        borderWidth: 1,
        borderColor: activo ? COLORES.text : COLORES.line2,
        backgroundColor: activo ? COLORES.text : 'transparent',
      }}
    >
      <Text style={{ fontFamily: FUENTES.textoMedio, fontSize: 14, color: activo ? COLORES.onPaper : COLORES.text }}>{texto}</Text>
    </Pressable>
  );
}

type PantallaProps = { children: React.ReactNode; barra?: Seccion; /** Espacio extra al final del scroll (p. ej. para que el botón flotante no tape la última fila). */ holguraInferior?: number };

/** Fondo negro, márgenes laterales de 24, scroll y barra inferior opcional. */
export function Pantalla({ children, barra, holguraInferior = 0 }: PantallaProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: COLORES.bg }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: MEDIDAS.margen, paddingTop: insets.top + 16, paddingBottom: 24 + holguraInferior }}
      >
        {children}
      </ScrollView>
      {barra ? <BarraInferior activa={barra} /> : null}
    </View>
  );
}

const ESTILOS = StyleSheet.create({
  titulo: { fontFamily: FUENTES.titulo, fontSize: 40, lineHeight: 42, color: COLORES.text, textTransform: 'uppercase' },
  cuerpo: { fontFamily: FUENTES.texto, fontSize: 16, lineHeight: 22, color: COLORES.text },
  etiqueta: { fontFamily: FUENTES.textoFuerte, fontSize: 12, lineHeight: 16, letterSpacing: 2, color: COLORES.muted, textTransform: 'uppercase' },
  secundario: { fontFamily: FUENTES.texto, fontSize: 14, lineHeight: 20, color: COLORES.muted },
});
