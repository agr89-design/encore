import { useRouter } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { Cabecera } from '../components/Cabecera.tsx';
import { Boton, Pantalla, Texto } from '../components/ui.tsx';
import { CONCIERTOS, FESTIVALES, LINEAS_SIN_EMPAREJAR, PROXIMOS } from '../datos/ejemplo.ts';
import { COLORES, FUENTES } from '../theme/tokens.ts';

type Estado = 'entendida' | 'festival' | 'proximo' | 'revisar';

// Nota y líneas de EJEMPLO: la importación real llega en la fase 4. Aquí solo se ve el aspecto.
const NOTA_EJEMPLO = ['Limp Bizkit - 12/09/2018 - con Dani y Laura', 'Mad Cool - 10/07/2025 - con Laura y Dani', 'Harry Styles - 31/07/2027 - con Marta', '…'].join('\n');

const LINEAS_EJEMPLO: { titulo: string; detalle: string; estado: Estado }[] = [
  { titulo: 'Limp Bizkit', detalle: '12 sep 2018 · La Riviera, Madrid · Dani, Laura', estado: 'entendida' },
  { titulo: 'Mad Cool 2025', detalle: '10 jul 2025 · Madrid · Laura, Dani', estado: 'festival' },
  { titulo: 'Muse', detalle: '03 jun 2019 · WiZink Center, Madrid · Laura', estado: 'entendida' },
  { titulo: 'Harry Styles', detalle: '31 jul 2027 · con Marta', estado: 'proximo' },
  { titulo: '«Concierto del cole, 2009?»', detalle: 'No sé qué artista ni qué fecha', estado: 'revisar' },
  { titulo: '«Aquel festival de Benicàssim»', detalle: 'Falta el año', estado: 'revisar' },
];

const ESTADOS: Record<Estado, { texto: string; fondo: string; color: string; borde?: string }> = {
  entendida: { texto: 'Concierto · setlist encontrado', fondo: COLORES.text, color: COLORES.onPaper },
  festival: { texto: 'Festival · elige luego a quién viste', fondo: COLORES.line2, color: COLORES.text },
  proximo: { texto: 'Próximo', fondo: 'transparent', color: COLORES.text, borde: COLORES.text },
  revisar: { texto: 'Revisar', fondo: COLORES.accent, color: COLORES.onAccent },
};

export default function Importar() {
  const router = useRouter();
  const entendidas = CONCIERTOS.length;
  const total = entendidas + LINEAS_SIN_EMPAREJAR;
  const resumen = [
    { numero: CONCIERTOS.length, etiqueta: 'Conciertos' },
    { numero: FESTIVALES.length, etiqueta: 'Festivales' },
    { numero: PROXIMOS.length, etiqueta: 'Próximos' },
  ];
  return (
    <Pantalla>
      <Cabecera titulo="Importar tu nota" />
      <View style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: COLORES.line2, paddingHorizontal: 8, paddingVertical: 3, marginBottom: 12 }}>
        <Texto variante="etiqueta" color={COLORES.text}>Vista de ejemplo</Texto>
      </View>

      <View style={{ padding: 14, backgroundColor: COLORES.surface }}>
        <Texto variante="etiqueta" color={COLORES.text}>Tu nota · muestra</Texto>
        <Text accessibilityLabel="Texto de la nota de ejemplo, solo lectura" style={{ marginTop: 10, fontFamily: 'monospace', fontSize: 13, lineHeight: 21, color: COLORES.muted }}>
          {NOTA_EJEMPLO}
        </Text>
      </View>

      <View style={{ marginTop: 22, paddingTop: 14, borderTopWidth: 2, borderTopColor: COLORES.text }}>
        <Text accessibilityRole="header" accessibilityLabel={`${entendidas} de ${total} entendidas`} style={{ fontFamily: FUENTES.titulo, fontSize: 34, lineHeight: 34, color: COLORES.text, textTransform: 'uppercase' }}>
          {`${entendidas} de ${total}`}
          {'\n'}
          <Text style={{ color: COLORES.accent }}>entendidas</Text>
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
        {resumen.map((r) => (
          <Caja key={r.etiqueta} numero={r.numero} etiqueta={r.etiqueta} />
        ))}
        <Caja numero={LINEAS_SIN_EMPAREJAR} etiqueta="Revisar" resaltada />
      </View>

      <View style={{ marginTop: 8 }}>
        {LINEAS_EJEMPLO.map((l) => {
          const e = ESTADOS[l.estado];
          return (
            <View key={l.titulo} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORES.line }}>
              <Text style={{ fontFamily: FUENTES.tituloMedio, fontSize: 24, lineHeight: 26, color: COLORES.text, textTransform: 'uppercase' }}>{l.titulo}</Text>
              <Texto variante="secundario" tamano={13}>{l.detalle}</Texto>
              <View style={{ alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: e.fondo, borderWidth: e.borde ? 1 : 0, borderColor: e.borde }}>
                <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 11, letterSpacing: 1, color: e.color, textTransform: 'uppercase' }}>{e.texto}</Text>
              </View>
            </View>
          );
        })}
      </View>

      <View style={{ marginTop: 18 }}>
        <Boton texto="Guardar" tipo="principal" onPress={() => {
          // Inicio queda como única raíz de la pila, se entre desde Inicio o desde Perfil.
          if (router.canDismiss()) router.dismissAll();
          router.replace('/');
        }} />
        <View style={{ marginTop: 10 }}>
          <Text style={{ fontFamily: FUENTES.texto, fontSize: 12, color: COLORES.muted, textAlign: 'center' }}>Las fechas futuras se guardan en Próximos</Text>
        </View>
      </View>
    </Pantalla>
  );
}

function Caja({ numero, etiqueta, resaltada = false }: { numero: number; etiqueta: string; resaltada?: boolean }) {
  const color = resaltada ? COLORES.onAccent : COLORES.text;
  return (
    <View
      accessible
      accessibilityLabel={`${numero} ${etiqueta}`}
      style={{ flexBasis: '48%', flexGrow: 1, paddingVertical: 10, paddingHorizontal: 12, borderWidth: 1, borderColor: resaltada ? COLORES.accent : COLORES.line2, backgroundColor: resaltada ? COLORES.accent : 'transparent' }}
    >
      <Text style={{ fontFamily: FUENTES.titulo, fontSize: 30, lineHeight: 30, color }}>{numero}</Text>
      <Text style={{ marginTop: 4, fontFamily: FUENTES.textoFuerte, fontSize: 11, letterSpacing: 1.5, color: resaltada ? COLORES.onAccent : COLORES.muted, textTransform: 'uppercase' }}>
        {etiqueta}
      </Text>
    </View>
  );
}
