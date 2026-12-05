import { useRouter } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { COLORES, FUENTES } from '../theme/tokens.ts';
import { Chip, Texto } from './ui.tsx';

/** Chips «Todo» · «Por año» (pestañas); la actual va activa. */
export function PestanasEstadisticas({ actual }: { actual: 'todo' | 'anio' }) {
  const router = useRouter();
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
      <Chip rol="tab" texto="Todo" activo={actual === 'todo'} onPress={() => actual !== 'todo' && router.replace('/estadisticas' as never)} />
      <Chip rol="tab" texto="Por año" activo={actual === 'anio'} onPress={() => actual !== 'anio' && router.replace('/estadisticas/anio' as never)} />
    </View>
  );
}

export function SeccionEstadisticas({ titulo, aparte, children }: { titulo: string; aparte?: string; children: React.ReactNode }) {
  return (
    <View style={{ marginTop: 26, paddingTop: 14, borderTopWidth: 2, borderTopColor: COLORES.text }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: 8 }}>
        <Text accessibilityRole="header" style={{ fontFamily: FUENTES.tituloMedio, fontSize: 28, lineHeight: 30, color: COLORES.text, textTransform: 'uppercase' }}>{titulo}</Text>
        {aparte ? <Texto variante="etiqueta">{aparte}</Texto> : null}
      </View>
      {children}
    </View>
  );
}

export type CifraDato = { valor: number; etiqueta: string; descripcion: string };

export function FilaCifras({ cifras, columnas = 3 }: { cifras: CifraDato[]; columnas?: 2 | 3 }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {cifras.map((c) => (
        <View key={c.etiqueta} accessible accessibilityLabel={c.descripcion} style={{ flexGrow: 1, flexShrink: 0, flexBasis: columnas === 2 ? '45%' : '28%', minWidth: 0, borderWidth: 1, borderColor: COLORES.line2, paddingVertical: 10, paddingHorizontal: 8 }}>
          <Text style={{ fontFamily: FUENTES.titulo, fontSize: 40, lineHeight: 42, color: COLORES.text }}>{String(c.valor)}</Text>
          <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 10, lineHeight: 14, letterSpacing: columnas === 2 ? 2 : 1, color: COLORES.muted, textTransform: 'uppercase' }}>{c.etiqueta}</Text>
        </View>
      ))}
    </View>
  );
}

type Entrada = { nombre: string; total: number };

/** Lista numerada. Con `barra`, cada fila lleva debajo una barra proporcional al primero. */
export function ListaRanking({ items, unidad, barra }: { items: Entrada[]; unidad: [string, string]; barra?: boolean }) {
  const maximo = Math.max(1, ...items.map((i) => i.total));
  return (
    <View>
      {items.map((it, i) => (
        <View key={it.nombre} accessible accessibilityLabel={`${i + 1}. ${it.nombre}, ${it.total} ${it.total === 1 ? unidad[0] : unidad[1]}`} style={{ minHeight: 52, justifyContent: 'center', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: COLORES.line }}>
          <View aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ width: 26, fontFamily: FUENTES.titulo, fontSize: 24, lineHeight: 26, color: COLORES.accent }}>{i + 1}</Text>
            <Text numberOfLines={2} style={{ flex: 1, minWidth: 0, fontFamily: FUENTES.tituloMedio, fontSize: 22, lineHeight: 24, color: COLORES.text, textTransform: 'uppercase' }}>{it.nombre}</Text>
            <Text style={{ fontFamily: FUENTES.textoMedio, fontSize: 13, color: COLORES.muted }}>{`${it.total} ${it.total === 1 ? unidad[0] : unidad[1]}`}</Text>
          </View>
          {barra ? (
            <View aria-hidden style={{ marginTop: 6, marginLeft: 38, height: 4, backgroundColor: COLORES.line }}>
              <View style={{ width: `${Math.round((it.total / maximo) * 100)}%`, height: 4, backgroundColor: COLORES.accent }} />
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

