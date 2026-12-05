import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { ColumnaFecha } from '../components/bloques.tsx';
import { BotonFlotante } from '../components/BotonFlotante.tsx';
import { FilaConcierto } from '../components/FilaConcierto.tsx';
import { FilaFestival } from '../components/FilaFestival.tsx';
import { Icono } from '../components/Iconos.tsx';
import { Boton, Chip, Pantalla, Texto } from '../components/ui.tsx';
import { useHistoria } from '../state/Historia.tsx';
import { anioDe, fechaCorta, tamanoTitulo } from '../lib/fechas.ts';
import { historiaPorAnio } from '../lib/historia.ts';
import { primerAnio as primerAnioDe, proximosOrdenados } from '../lib/pantallas.ts';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';

type Vista = 'historia' | 'proximos';

function contarEnAnio(filas: ReturnType<typeof historiaPorAnio>[number]['filas']): number {
  return filas.reduce((n, f) => n + (f.tipo === 'concierto' ? 1 : f.conciertos.length), 0);
}

export default function Inicio() {
  const router = useRouter();
  const [vista, setVista] = useState<Vista>('historia');
  const { conciertos, festivales, proximos: proximosSinOrdenar, fotos, cargando, error, recargar } = useHistoria();
  const historia = useMemo(() => historiaPorAnio(conciertos, festivales), [conciertos, festivales]);
  const proximos = useMemo(() => proximosOrdenados(proximosSinOrdenar), [proximosSinOrdenar]);
  const siguiente = proximos[0];
  const primerAnio = primerAnioDe(historia);
  const sinEmparejar = conciertos.filter((c) => c.emparejado === 'revisar').length;
  const primeraCarga = cargando && conciertos.length === 0 && proximosSinOrdenar.length === 0;
  const vacio = !cargando && !error && conciertos.length === 0 && proximosSinOrdenar.length === 0;

  return (
    <View style={{ flex: 1 }}>
      <Pantalla barra="inicio" holguraInferior={MEDIDAS.fab + 16}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ fontFamily: FUENTES.titulo, fontSize: 60, lineHeight: 54, color: COLORES.text, textTransform: 'uppercase' }}>Encore</Text>
            <View style={{ marginTop: 8 }}>
              <Texto variante="etiqueta">{primeraCarga ? 'Cargando…' : `${conciertos.length} ${conciertos.length === 1 ? 'concierto' : 'conciertos'}${primerAnio ? ` · desde ${primerAnio}` : ''}`}</Texto>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Buscar"
            style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icono nombre="buscar" />
          </Pressable>
        </View>
        <View style={{ height: 4, backgroundColor: COLORES.accent, marginTop: 16 }} />

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 16 }}>
          <Chip texto="Mi historia" activo={vista === 'historia'} onPress={() => setVista('historia')} />
          <Chip texto={`Próximos · ${proximosSinOrdenar.length}`} activo={vista === 'proximos'} onPress={() => setVista('proximos')} />
        </View>

        {error ? (
          <View style={{ marginTop: 16, gap: 12 }}>
            <View accessibilityLiveRegion="polite">
              <Texto>{error}</Texto>
            </View>
            <Boton texto="Reintentar" tipo="principal" onPress={() => void recargar()} />
          </View>
        ) : null}

        {primeraCarga ? (
          <View style={{ marginTop: 24 }} accessibilityLiveRegion="polite">
            <Texto variante="secundario">Cargando…</Texto>
          </View>
        ) : null}

        {vacio ? (
          <View style={{ marginTop: 24 }}>
            <Texto variante="secundario">Aún no hay conciertos. Pulsa + para añadir el primero.</Texto>
          </View>
        ) : null}

        {sinEmparejar > 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${sinEmparejar} líneas de tu nota sin emparejar. Revisar`}
            onPress={() => router.push('/importar')}
            style={{ marginTop: 16, minHeight: 44, paddingVertical: 12, paddingHorizontal: 14, borderWidth: 1, borderColor: COLORES.accent, borderRadius: MEDIDAS.radio, flexDirection: 'row', alignItems: 'center', gap: 12 }}
          >
            <Text style={{ fontFamily: FUENTES.titulo, fontSize: 26, lineHeight: 28, color: COLORES.accent }}>{sinEmparejar}</Text>
            <View style={{ flex: 1 }}>
              <Texto variante="cuerpo" tamano={14}>líneas de tu nota sin emparejar</Texto>
            </View>
            <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 13, letterSpacing: 1, color: COLORES.accent }}>REVISAR</Text>
          </Pressable>
        ) : null}

        {siguiente ? (
          <View
            accessible
            accessibilityLabel={`Próximo concierto: ${siguiente.titulo}, ${fechaCorta(siguiente.fecha)} ${anioDe(siguiente.fecha)}`}
            style={{ marginTop: 16, padding: 16, backgroundColor: COLORES.accent, borderRadius: MEDIDAS.radio }}
          >
            <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 11, letterSpacing: 2, color: COLORES.onAccent }}>{`PRÓXIMO · ${fechaCorta(siguiente.fecha)} ${anioDe(siguiente.fecha)}`}</Text>
            <Text style={{ fontFamily: FUENTES.titulo, fontSize: tamanoTitulo(siguiente.titulo, 40), lineHeight: Math.round(tamanoTitulo(siguiente.titulo, 40) * 1.05), color: COLORES.onAccent, textTransform: 'uppercase', marginTop: 4 }}>{siguiente.titulo}</Text>
            <Text style={{ fontFamily: FUENTES.textoMedio, fontSize: 14, lineHeight: 20, color: COLORES.onAccent, marginTop: 6 }}>
              {[siguiente.sala ? `${siguiente.sala}, ${siguiente.ciudad}` : siguiente.ciudad, siguiente.acompanantes.length ? `con ${siguiente.acompanantes.join(' y ')}` : '']
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
        ) : null}

        {vista === 'historia'
          ? historia.map(({ anio, filas }) => {
              const cuantos = contarEnAnio(filas);
              return (
                <View key={anio}>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 26 }}>
                    <Text accessibilityRole="header" style={{ fontFamily: FUENTES.tituloMedio, fontSize: 30, lineHeight: 32, color: COLORES.text }}>{anio}</Text>
                    <Texto variante="etiqueta">{`${cuantos} ${cuantos === 1 ? 'concierto' : 'conciertos'}`}</Texto>
                  </View>
                  {filas.map((fila) =>
                    fila.tipo === 'concierto' ? (
                      <FilaConcierto key={fila.concierto.id} concierto={fila.concierto} onPress={() => router.push(`/concierto/${fila.concierto.id}`)} />
                    ) : (
                      <FilaFestival key={fila.festival.id} festival={fila.festival} vistos={fila.conciertos.length} onPress={() => router.push(`/festival/${fila.festival.id}`)} />
                    ),
                  )}
                </View>
              );
            })
          : proximos.map((p) => (
              <View key={p.id} style={{ paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORES.line, flexDirection: 'row', gap: 14 }}>
                <ColumnaFecha fecha={p.fecha} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontFamily: FUENTES.tituloMedio, fontSize: tamanoTitulo(p.titulo, 30), lineHeight: Math.round(tamanoTitulo(p.titulo, 30) * 1.05), color: COLORES.text, textTransform: 'uppercase' }}>{p.titulo}</Text>
                  <Texto variante="secundario" tamano={13}>{`${p.sala ? `${p.sala}, ` : ''}${p.ciudad} · ${anioDe(p.fecha)}`}</Texto>
                </View>
              </View>
            ))}

        {vista === 'historia' && fotos.length > 0 ? (
          <Pressable
            accessibilityRole="link"
            onPress={() => router.push('/creditos')}
            style={{ marginTop: 24, minHeight: MEDIDAS.tactil, justifyContent: 'center' }}
          >
            <Text style={{ fontFamily: FUENTES.texto, fontSize: 12, color: COLORES.muted, textDecorationLine: 'underline' }}>Fotos de Wikimedia Commons · Créditos</Text>
          </Pressable>
        ) : null}
      </Pantalla>
      <BotonFlotante accessibilityLabel="Añadir concierto o festival" onPress={() => router.push('/anadir')} />
    </View>
  );
}
