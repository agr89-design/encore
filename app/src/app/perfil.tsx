import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { IconoApilado } from '../components/IconoApilado.tsx';
import { Pantalla, Texto } from '../components/ui.tsx';
import { CONCIERTOS, PROXIMOS, USUARIA } from '../datos/ejemplo.ts';
import { anioDe, tamanoTitulo } from '../lib/fechas.ts';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';

const VERSION = Constants.expoConfig?.version ?? '0.1.0';

export default function Perfil() {
  const router = useRouter();
  const [aviso, setAviso] = useState(true);
  const primerAnio = CONCIERTOS.length > 0 ? Math.min(...CONCIERTOS.map((c) => anioDe(c.fecha))) : undefined;
  const favoritos = CONCIERTOS.filter((c) => c.favorito).length;
  const cifras = [
    { numero: CONCIERTOS.length, etiqueta: 'Vistos', completa: 'Conciertos' },
    { numero: favoritos, etiqueta: 'Favoritos' },
    { numero: PROXIMOS.length, etiqueta: 'Próximos', naranja: true },
  ];
  return (
    <Pantalla barra="perfil">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View accessible accessibilityLabel={`Inicial ${USUARIA.nombre.charAt(0).toUpperCase()}`} style={{ width: 76, height: 76, backgroundColor: COLORES.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontFamily: FUENTES.titulo, fontSize: 60, lineHeight: 66, color: COLORES.onAccent }}>{USUARIA.nombre.charAt(0).toUpperCase()}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={{ fontFamily: FUENTES.titulo, fontSize: tamanoTitulo(USUARIA.nombre, 52), lineHeight: Math.round(tamanoTitulo(USUARIA.nombre, 52) * 0.96), color: COLORES.text, textTransform: 'uppercase' }}>{USUARIA.nombre}</Text>
          {primerAnio ? <Texto variante="secundario">{`En directo desde ${primerAnio}`}</Texto> : null}
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, marginTop: 20 }}>
        {cifras.map((c) => (
          <View key={c.etiqueta} accessible accessibilityLabel={`${c.numero} ${c.completa ?? c.etiqueta}`} style={{ flex: 1, borderWidth: 1, borderColor: COLORES.line2, paddingVertical: 10, paddingHorizontal: 8 }}>
            <Text style={{ fontFamily: FUENTES.titulo, fontSize: 40, lineHeight: 38, color: c.naranja ? COLORES.accent : COLORES.text }}>{c.numero}</Text>
            <Text style={{ marginTop: 4, fontFamily: FUENTES.textoFuerte, fontSize: 10, letterSpacing: 1, color: COLORES.muted, textTransform: 'uppercase' }}>{c.etiqueta}</Text>
          </View>
        ))}
      </View>

      <Seccion titulo="Tus datos" />
      <Fila titulo="Importar de tu nota" subtitulo="Pega el texto de Google Keep" onPress={() => router.push('/importar')} />
      <Fila titulo="Exportar una copia" subtitulo="Próximamente" />

      <Seccion titulo="Preferencias" />
      <Fila titulo="Avisarme de los próximos" subtitulo="El día antes de cada concierto" final={<Interruptor valor={aviso} etiqueta="Avisarme de los próximos" alCambiar={setAviso} />} />

      <Seccion titulo="Cuenta" />
      <Fila titulo="Tu email" subtitulo="tu@correo" />
      <Fila
        titulo="Sobre Encore"
        subtitulo={`Versión ${VERSION} · Setlists de setlist.fm`}
        inicio={<IconoApilado tamano={56} />}
        sinBorde
      />
    </Pantalla>
  );
}

function Seccion({ titulo }: { titulo: string }) {
  return (
    <View style={{ marginTop: 26, paddingTop: 12, borderTopWidth: 2, borderTopColor: COLORES.text }}>
      <Text accessibilityRole="header" style={{ fontFamily: FUENTES.textoFuerte, fontSize: 12, letterSpacing: 2, color: COLORES.text, textTransform: 'uppercase' }}>{titulo}</Text>
    </View>
  );
}

type FilaProps = { titulo: string; subtitulo: string; onPress?: () => void; final?: React.ReactNode; inicio?: React.ReactNode; sinBorde?: boolean };

/** Fila de ajustes. Sin `onPress` no es pulsable: no finge ser un botón. */
function Fila({ titulo, subtitulo, onPress, final, inicio, sinBorde }: FilaProps) {
  const contenido = (
    <>
      {inicio}
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 16, lineHeight: 22, color: COLORES.text }}>{titulo}</Text>
        <Text style={{ fontFamily: FUENTES.texto, fontSize: 13, lineHeight: 18, color: COLORES.muted }}>{subtitulo}</Text>
      </View>
      {final ?? (onPress ? <Text aria-hidden style={{ fontFamily: FUENTES.texto, fontSize: 18, color: COLORES.text }}>→</Text> : null)}
    </>
  );
  const estilo = { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, paddingVertical: 6, borderBottomWidth: sinBorde ? 0 : 1, borderBottomColor: COLORES.line } as const;
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`${titulo}. ${subtitulo}`} onPress={onPress} style={estilo}>
        {contenido}
      </Pressable>
    );
  }
  return <View style={estilo}>{contenido}</View>;
}

function Interruptor({ valor, etiqueta, alCambiar }: { valor: boolean; etiqueta: string; alCambiar: (v: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={etiqueta}
      accessibilityState={{ checked: valor }}
      onPress={() => alCambiar(!valor)}
      style={{ minHeight: MEDIDAS.tactil, minWidth: 52, justifyContent: 'center' }}
    >
      <View style={{ width: 52, height: 30, borderRadius: 2, backgroundColor: valor ? COLORES.accent : COLORES.line2 }}>
        <View style={{ position: 'absolute', top: 4, width: 22, height: 22, backgroundColor: valor ? COLORES.onAccent : COLORES.text, ...(valor ? { right: 4 } : { left: 4 }) }} />
      </View>
    </Pressable>
  );
}
