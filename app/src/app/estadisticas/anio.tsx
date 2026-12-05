import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Barras } from '../../components/Barras.tsx';
import { ListaRanking, PestanasEstadisticas } from '../../components/BloquesEstadisticas.tsx';
import { FilaCifras, Seccion } from '../../components/bloques.tsx';
import { Estrellas } from '../../components/Estrellas.tsx';
import { Chip, Pantalla, Texto } from '../../components/ui.tsx';
import { CONCIERTOS, FESTIVALES, HOY } from '../../datos/ejemplo.ts';
import type { Concierto } from '../../datos/tipos.ts';
import { resumenAnio } from '../../lib/estadisticas.ts';
import { fechaCorta, tamanoTitulo, textoFecha, textoValoracion } from '../../lib/fechas.ts';
import { anioInicial, aniosConHistoria } from '../../lib/pantallas.ts';
import { COLORES, FUENTES } from '../../theme/tokens.ts';

const INICIALES = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
const MESES_LARGOS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];

const ANIOS = aniosConHistoria(CONCIERTOS, HOY);

const fechaDe = (c: Concierto) => (c.fechaPrecision ? textoFecha(c.fecha, c.fechaPrecision) : fechaCorta(c.fecha));

function TarjetaConcierto({ etiqueta, concierto }: { etiqueta: string; concierto: Concierto }) {
  const router = useRouter();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${etiqueta}: ${concierto.artista}, ${fechaDe(concierto)}`}
      onPress={() => router.push(`/concierto/${concierto.id}`)}
      style={{ flex: 1, minWidth: 0, minHeight: 44, borderWidth: 1, borderColor: COLORES.line2, padding: 12 }}
    >
      <Texto variante="etiqueta" tamano={10}>{etiqueta}</Texto>
      <Text numberOfLines={3} style={{ marginTop: 4, fontFamily: FUENTES.tituloMedio, fontSize: 24, lineHeight: 26, color: COLORES.text, textTransform: 'uppercase' }}>{concierto.artista}</Text>
      <Text style={{ marginTop: 4, fontFamily: FUENTES.textoFuerte, fontSize: 13, color: COLORES.accent }}>{fechaDe(concierto)}</Text>
    </Pressable>
  );
}

export default function EstadisticasAnio() {
  const router = useRouter();
  const [anio, setAnio] = useState<number>(anioInicial(ANIOS, HOY));
  const r = resumenAnio(CONCIERTOS, FESTIVALES, anio);
  const maximo = Math.max(...r.porMes);
  const mesTop = maximo > 0 ? r.porMes.lastIndexOf(maximo) : -1;
  const datosMes = r.porMes.map((total, i) => ({ etiqueta: INICIALES[i], lectura: MESES_LARGOS[i], total, destacado: i === mesTop }));

  return (
    <Pantalla barra="estadisticas">
      <PestanasEstadisticas actual="anio" />

      {ANIOS.length > 0 ? (
      <View accessibilityRole="tablist" style={{ marginHorizontal: -24 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 24, gap: 8 }}>
          {ANIOS.map((a) => (
            <Chip key={a} rol="tab" texto={String(a)} activo={a === anio} onPress={() => setAnio(a)} />
          ))}
        </ScrollView>
      </View>
      ) : null}

      <View style={{ marginTop: 20 }}>
        <Texto variante="etiqueta">TU AÑO EN DIRECTO</Texto>
        <Text accessibilityRole="header" style={{ fontFamily: FUENTES.titulo, fontSize: 96, lineHeight: 84, color: COLORES.text, textTransform: 'uppercase' }}>{`Tu ${anio}`}</Text>
      </View>

      <View style={{ marginTop: 16 }}>
        <FilaCifras
          cifras={[
            { numero: r.total, etiqueta: r.total === 1 ? 'CONCIERTO' : 'CONCIERTOS', descripcion: `${r.total} ${r.total === 1 ? 'concierto' : 'conciertos'}` },
            { numero: r.festivales, etiqueta: r.festivales === 1 ? 'FESTIVAL' : 'FESTIVALES', descripcion: `${r.festivales} ${r.festivales === 1 ? 'festival' : 'festivales'}` },
            { numero: r.ciudades, etiqueta: r.ciudades === 1 ? 'CIUDAD' : 'CIUDADES', descripcion: `${r.ciudades} ${r.ciudades === 1 ? 'ciudad' : 'ciudades'}` },
          ]}
        />
      </View>

      {maximo > 0 ? (
        <Seccion espacio={8} titulo="Tu mes" derecha={`${MESES_LARGOS[mesTop]} · ${maximo}`.toUpperCase()}>
          <Barras datos={datosMes} alto={110} />
        </Seccion>
      ) : null}

      {r.primero && r.ultimo ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 26 }}>
          <TarjetaConcierto etiqueta="EL PRIMERO" concierto={r.primero} />
          <TarjetaConcierto etiqueta="EL ÚLTIMO" concierto={r.ultimo} />
        </View>
      ) : null}

      {r.mejor ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`El mejor del año: ${r.mejor.artista}, ${textoValoracion(r.mejor.valoracion)}`}
          onPress={() => router.push(`/concierto/${r.mejor!.id}`)}
          style={{ marginTop: 8, minHeight: 44, backgroundColor: COLORES.surface, borderWidth: 1, borderColor: COLORES.line2, padding: 16 }}
        >
          <Texto variante="etiqueta" tamano={10}>EL MEJOR DEL AÑO</Texto>
          <Text style={{ marginTop: 4, fontFamily: FUENTES.titulo, fontSize: tamanoTitulo(r.mejor.artista, 36), lineHeight: Math.round(tamanoTitulo(r.mejor.artista, 36) * 1.05), color: COLORES.text, textTransform: 'uppercase' }}>{r.mejor.artista}</Text>
          <View style={{ marginTop: 6 }}>
            <Estrellas valor={r.mejor.valoracion} tamano={20} />
          </View>
          <Text style={{ marginTop: 6, fontFamily: FUENTES.texto, fontSize: 13, color: COLORES.muted }}>
            {r.mejor.sala}
            {r.mejor.nota ? ` · «${r.mejor.nota}»` : ''}
          </Text>
        </Pressable>
      ) : null}

      {r.conQuien.length > 0 ? (
        <Seccion espacio={8} titulo="Con quién">
          <ListaRanking items={r.conQuien} unidad={['concierto', 'conciertos']} />
        </Seccion>
      ) : null}

      {r.primerasVeces.length > 0 ? (
        <Seccion espacio={8} titulo="Primeras veces" derecha={String(r.primerasVeces.length)}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {r.primerasVeces.map((a) => (
              <View key={a} style={{ maxWidth: '100%', minHeight: 36, justifyContent: 'center', paddingHorizontal: 12, borderWidth: 1, borderColor: COLORES.line2 }}>
                <Text style={{ flexShrink: 1, fontFamily: FUENTES.textoMedio, fontSize: 14, color: COLORES.text }}>{a}</Text>
              </View>
            ))}
          </View>
        </Seccion>
      ) : null}
    </Pantalla>
  );
}
