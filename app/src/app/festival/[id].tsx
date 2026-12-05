import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { FilaCifras, Seccion } from '../../components/bloques.tsx';
import { Cabecera } from '../../components/Cabecera.tsx';
import { Estrellas } from '../../components/Estrellas.tsx';
import { EnlaceCreditos } from '../../components/EnlaceCreditos.tsx';
import { FilaConcierto } from '../../components/FilaConcierto.tsx';
import { NoEncontrado } from '../../components/NoEncontrado.tsx';
import { Chip, Pantalla, Texto } from '../../components/ui.tsx';
import { buscarFestival, CONCIERTOS } from '../../datos/ejemplo.ts';
import { porFechaYId } from '../../lib/historia.ts';
import { useHistoria } from '../../state/Historia.tsx';
import { diasEntre, fechaCorta, partesFechaCorta, tamanoTitulo, textoValoracion } from '../../lib/fechas.ts';
import { COLORES, FUENTES, MEDIDAS } from '../../theme/tokens.ts';

// DATOS DE EJEMPLO (fase 1): cartel inventado por día, en el orden de diasEntre.
// En la fase 3 el cartel real vendrá de setlist.fm. Los días que no estén aquí usan un cartel genérico.
const CARTEL_EJEMPLO: Record<string, string[][]> = {
  'f-madcool-2025': [
    ['Green Day', 'Sam Fender', 'Idles', 'Beabadoobee'],
    ['Pulp', 'Fontaines D.C.', 'Jungle', 'Wet Leg'],
    ['Weezer', 'Sum 41', 'Royel Otis', 'Amyl and The Sniffers'],
    ['Cigarettes After Sex', 'Raye', 'Nothing But Thieves', 'Slowdive'],
  ],
  'f-madcool-2026': [
    ['Muse', 'Interpol', 'Yard Act', 'Wolf Alice'],
    ['The Last Dinner Party', 'Pixies', 'Bleachers', 'Blondshell'],
    ['Lorde', 'Arlo Parks', 'Sleaford Mods', 'Fcukers'],
    ['Charli XCX', 'Rosalía', 'Papooz', 'Magdalena Bay'],
  ],
  'f-primavera-2023': [
    ['Caroline Polachek', 'Pet Shop Boys', 'Yeah Yeah Yeahs', 'Slowdive'],
    ['Rosalía', 'Blur', 'Fred again..', 'Beach House'],
    ['Kendrick Lamar', 'Rosalía', 'Pulp', 'Black Midi'],
  ],
};
const CARTEL_GENERICO = ['Cabeza de cartel', 'Segundo cabeza', 'Banda emergente', 'Telonero'];

function Casilla({ marcada }: { marcada: boolean }) {
  return (
    <View
      aria-hidden
      style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center', borderRadius: MEDIDAS.radio, borderWidth: 2, borderColor: marcada ? COLORES.accent : COLORES.line2, backgroundColor: marcada ? COLORES.accent : 'transparent' }}
    >
      {marcada ? (
        <Svg width={16} height={16} viewBox="0 0 24 24">
          <Path d="M4 12l5 5 11-11" stroke={COLORES.onAccent} strokeWidth={3.5} strokeLinecap="square" fill="none" />
        </Svg>
      ) : null}
    </View>
  );
}

export default function PantallaFestival() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { fotoDe } = useHistoria();
  const festival = buscarFestival(String(id));
  const [diaActivo, setDiaActivo] = useState(0);
  // Solo las casillas que la usuaria ha cambiado; el resto parte de lo que ya viste. Solo en memoria.
  const [cambios, setCambios] = useState<Record<string, boolean>>({});

  if (!festival) return <NoEncontrado que="festival" />;

  const vistos = CONCIERTOS.filter((c) => c.festivalId === festival.id).sort(porFechaYId);
  const dias = festival.inicio && festival.fin ? diasEntre(festival.inicio, festival.fin) : [];
  const dia = dias[Math.min(diaActivo, dias.length - 1)] as string | undefined;
  const cartelDia = dia === undefined ? [] : (CARTEL_EJEMPLO[festival.id]?.[dias.indexOf(dia)] ?? CARTEL_GENERICO);
  const vistosDia = vistos.filter((c) => c.fecha === dia).map((c) => c.artista);
  const cartel = [...vistosDia, ...cartelDia.filter((n) => !vistosDia.some((v) => v.toLowerCase() === n.toLowerCase()))];
  const clave = (nombre: string) => `${festival.id}|${dia}|${nombre}`;
  const marcada = (nombre: string) => cambios[clave(nombre)] ?? vistosDia.includes(nombre);

  let rango = 'Días por confirmar';
  if (festival.inicio && festival.fin) {
    const { dia: d1, mes: m1 } = partesFechaCorta(festival.inicio);
    const { dia: d2, mes: m2 } = partesFechaCorta(festival.fin);
    rango = festival.inicio === festival.fin ? `${d1} ${m1}` : m1 === m2 ? `${d1}–${d2} ${m1}` : `${d1} ${m1} – ${d2} ${m2}`;
  }
  const tamFestival = tamanoTitulo(`${festival.nombre} ${festival.edicion}`, 68);
  const subtitulo = [rango, festival.ciudad.toUpperCase(), festival.acompanantes.length > 0 ? `CON ${festival.acompanantes.join(' Y ').toUpperCase()}` : null].filter(Boolean).join(' · ');

  return (
    <Pantalla>
      <Cabecera />
      <View style={{ alignSelf: 'flex-start', backgroundColor: COLORES.accent, paddingHorizontal: 8, paddingVertical: 3 }}>
        <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 11, letterSpacing: 2, color: COLORES.onAccent }}>FESTIVAL</Text>
      </View>
      <Text accessibilityRole="header" style={{ marginTop: 8, fontFamily: FUENTES.titulo, fontSize: tamFestival, lineHeight: Math.round(tamFestival * 0.85), color: COLORES.text, textTransform: 'uppercase' }}>
        {`${festival.nombre}\n${festival.edicion}`}
      </Text>
      <View style={{ marginTop: 12 }}>
        <Texto variante="etiqueta">{subtitulo}</Texto>
      </View>
      {festival.nota ? <Text style={{ marginTop: 10, fontFamily: FUENTES.texto, fontSize: 16, lineHeight: 24, color: COLORES.text }}>{festival.nota}</Text> : null}

      <View style={{ marginTop: 20 }}>
        <FilaCifras
          cifras={[
            { numero: dias.length, etiqueta: 'DÍAS', descripcion: `${dias.length} ${dias.length === 1 ? 'día' : 'días'}` },
            { numero: vistos.length, etiqueta: 'VISTOS', descripcion: `${vistos.length} ${vistos.length === 1 ? 'concierto visto' : 'conciertos vistos'}` },
            {
              numero: festival.valoracion === undefined ? <Text style={{ fontFamily: FUENTES.texto, fontSize: 14, lineHeight: 18, color: COLORES.muted }}>Sin valorar</Text> : <Estrellas valor={festival.valoracion} tamano={14} />,
              etiqueta: 'NOTA',
              descripcion: `Valoración: ${textoValoracion(festival.valoracion)}`,
            },
          ]}
        />
      </View>

      <Seccion titulo="Los que viste" espacio={4}>
        {vistos.length === 0 ? (
          <Text style={{ marginTop: 8, fontFamily: FUENTES.texto, fontSize: 14, color: COLORES.muted }}>Todavía no has apuntado ningún concierto de este festival.</Text>
        ) : (
          vistos.map((c) => <FilaConcierto key={c.id} concierto={c} onPress={() => router.push(`/concierto/${c.id}`)} />)
        )}
        {vistos.some((c) => fotoDe(c.artistaMbid) !== undefined) ? <EnlaceCreditos /> : null}
      </Seccion>

      {dias.length > 0 ? (
      <Seccion titulo="¿A quién más viste?" espacio={4}>
        <Text style={{ marginBottom: 12, fontFamily: FUENTES.texto, fontSize: 13, color: COLORES.muted }}>Quién tocó cada día (cartel de ejemplo)</Text>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {dias.map((d, i) => (
            <Chip key={d} rol="tab" texto={fechaCorta(d)} activo={i === diaActivo} onPress={() => setDiaActivo(i)} />
          ))}
        </View>
        <View style={{ marginTop: 8 }}>
          {cartel.map((nombre) => {
            const activa = marcada(nombre);
            return (
              <Pressable
                key={clave(nombre)}
                accessibilityRole="checkbox"
                accessibilityLabel={nombre}
                accessibilityState={{ checked: activa }}
                onPress={() => setCambios((p) => ({ ...p, [clave(nombre)]: !activa }))}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, borderBottomWidth: 1, borderBottomColor: COLORES.line }}
              >
                <Casilla marcada={activa} />
                <Text style={{ flex: 1, fontFamily: FUENTES.texto, fontSize: 16, lineHeight: 22, color: COLORES.text }}>{nombre}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={{ marginTop: 10, fontFamily: FUENTES.texto, fontSize: 12, color: COLORES.muted }}>Setlists de setlist.fm</Text>
      </Seccion>
      ) : null}
    </Pantalla>
  );
}
