import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { Atribucion } from '../components/Atribucion.tsx';
import { Seccion } from '../components/bloques.tsx';
import { Cabecera } from '../components/Cabecera.tsx';
import { Entrada } from '../components/Entrada.tsx';
import { Boton, Pantalla, Texto, Titular } from '../components/ui.tsx';
import { nuevoAMano, nuevoDesdeSetlist, type NuevoConcierto, type SetlistEncontrado } from '../lib/conciertos.ts';
import { crearConcierto } from '../lib/datos.ts';
import { fechaCorta, leerFecha } from '../lib/fechas.ts';
import { buscarConcierto, ErrorSetlistfm } from '../lib/setlistfm.ts';
import { useHistoria } from '../state/Historia.tsx';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';

const CAMPO = {
  height: 52,
  borderRadius: MEDIDAS.radio,
  borderWidth: 2,
  borderColor: COLORES.line2,
  backgroundColor: COLORES.surface,
  color: COLORES.text,
  paddingHorizontal: 14,
  fontFamily: FUENTES.texto,
  fontSize: 16,
} as const;

type Vista =
  | { tipo: 'buscar' }
  | { tipo: 'resultados'; estado: 'cargando' | 'error' | 'listo'; setlists: SetlistEncontrado[]; mensaje?: string }
  | { tipo: 'elegido'; setlist: SetlistEncontrado; lista: SetlistEncontrado[] }
  | { tipo: 'a_mano' };

const textoEtiqueta = { fontFamily: FUENTES.textoMedio, fontSize: 12, letterSpacing: 2, textTransform: 'uppercase', color: COLORES.muted } as const;

function Campo({ id, etiqueta, ...props }: { id: string; etiqueta: string } & React.ComponentProps<typeof TextInput>) {
  return (
    <View style={{ gap: 6, marginTop: 16 }}>
      <Text nativeID={id} style={textoEtiqueta}>
        {etiqueta}
      </Text>
      <TextInput accessibilityLabelledBy={id} placeholderTextColor={COLORES.muted} style={CAMPO} {...props} />
    </View>
  );
}

function Enlace({ texto, onPress }: { texto: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={{ minHeight: MEDIDAS.tactil, justifyContent: 'center' }}>
      <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 14, letterSpacing: 1, color: COLORES.text, textTransform: 'uppercase', textDecorationLine: 'underline' }}>{texto}</Text>
    </Pressable>
  );
}

function FilaResultado({ s, onElegir }: { s: SetlistEncontrado; onElegir: () => void }) {
  const lugar = [s.sala, s.ciudad].filter(Boolean).join(', ');
  const n = s.canciones.length;
  const canciones = n === 0 ? 'Sin setlist todavía' : `${n} ${n === 1 ? 'canción' : 'canciones'}`;
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: COLORES.line }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${s.artista.nombre}, ${fechaCorta(s.fecha)} ${s.fecha.slice(0, 4)}${lugar ? `, ${lugar}` : ''}, ${canciones}`}
        onPress={onElegir}
        style={{ minHeight: MEDIDAS.tactil, paddingVertical: 14, gap: 2 }}
      >
        <Text style={{ fontFamily: FUENTES.tituloMedio, fontSize: 26, lineHeight: 28, color: COLORES.text, textTransform: 'uppercase' }}>{s.artista.nombre}</Text>
        <Text style={{ fontFamily: FUENTES.textoMedio, fontSize: 14, color: COLORES.text }}>{`${fechaCorta(s.fecha)} ${s.fecha.slice(0, 4)}`}</Text>
        {lugar ? <Texto variante="secundario">{lugar}</Texto> : null}
        <Texto variante="secundario">{canciones}</Texto>
      </Pressable>
      {s.url ? (
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`Ver ${s.artista.nombre} en setlist.fm`}
          onPress={() => Linking.openURL(s.url ?? 'https://www.setlist.fm').catch(() => {})}
          style={{ minHeight: MEDIDAS.tactil, justifyContent: 'center' }}
        >
          <Text style={{ fontFamily: FUENTES.texto, fontSize: 12, color: COLORES.muted, textDecorationLine: 'underline' }}>Ver en setlist.fm</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function FilaCancion({ n, titulo }: { n: number; titulo: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 48, borderBottomWidth: 1, borderBottomColor: COLORES.line }}>
      <Text style={{ width: 26, textAlign: 'right', fontFamily: FUENTES.textoFuerte, fontSize: 14, color: COLORES.accent }}>{n}</Text>
      <Text style={{ flex: 1, fontFamily: FUENTES.texto, fontSize: 16, lineHeight: 22, color: COLORES.text }}>{titulo}</Text>
    </View>
  );
}

function SetlistElegido({ s }: { s: SetlistEncontrado }) {
  const principales = s.canciones.filter((c) => !c.enEncore);
  const encore = s.canciones.filter((c) => c.enEncore);
  const total = s.canciones.length;
  if (total === 0) return <Texto color={COLORES.muted}>Sin setlist todavía en setlist.fm.</Texto>;
  return (
    <Seccion titulo="Setlist" derecha={`${total} ${total === 1 ? 'canción' : 'canciones'}`}>
      {principales.map((c, i) => (
        <FilaCancion key={`p-${i}`} n={i + 1} titulo={c.titulo} />
      ))}
      {encore.length > 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 40 }}>
          <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 12, letterSpacing: 2, color: COLORES.accent }}>ENCORE</Text>
          <View aria-hidden style={{ flex: 1, height: 1, backgroundColor: COLORES.line2 }} />
        </View>
      ) : null}
      {encore.map((c, i) => (
        <FilaCancion key={`e-${i}`} n={principales.length + i + 1} titulo={c.titulo} />
      ))}
    </Seccion>
  );
}

export default function Anadir() {
  const router = useRouter();
  const { conciertos, recargar } = useHistoria();
  const [vista, setVista] = useState<Vista>({ tipo: 'buscar' });
  const [artista, setArtista] = useState('');
  const [fechaTexto, setFechaTexto] = useState('');
  const [sala, setSala] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [pais, setPais] = useState('');
  const [conQuien, setConQuien] = useState('');
  const [guardando, setGuardando] = useState(false);
  const guardandoRef = useRef(false);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);

  const fecha = leerFecha(fechaTexto);
  const artistaValido = artista.trim().length >= 2;

  async function buscar() {
    if (!fecha || !artistaValido) return;
    setVista({ tipo: 'resultados', estado: 'cargando', setlists: [] });
    try {
      const { setlists } = await buscarConcierto({ artista: artista.trim(), fecha });
      setVista({ tipo: 'resultados', estado: 'listo', setlists });
    } catch (e) {
      const mensaje = e instanceof ErrorSetlistfm ? e.message : 'No se ha podido consultar setlist.fm.';
      setVista({ tipo: 'resultados', estado: 'error', setlists: [], mensaje });
    }
  }

  async function guardar(nuevo: NuevoConcierto) {
    if (guardandoRef.current) return;
    guardandoRef.current = true;
    setGuardando(true);
    setErrorGuardar(null);
    try {
      const id = await crearConcierto(nuevo);
      await recargar();
      router.replace(`/concierto/${id}`);
    } catch (e) {
      setErrorGuardar(e instanceof Error ? e.message : 'No se ha podido guardar. Inténtalo otra vez.');
    } finally {
      guardandoRef.current = false;
      setGuardando(false);
    }
  }

  function volverABuscar() {
    setErrorGuardar(null);
    setVista({ tipo: 'buscar' });
  }

  function aMano() {
    setErrorGuardar(null);
    setVista({ tipo: 'a_mano' });
  }

  const pie = (nuevo: NuevoConcierto | null) => (
    <View style={{ marginTop: 24, gap: 12 }}>
      {errorGuardar ? (
        <View accessibilityLiveRegion="polite">
          <Texto variante="secundario" color={COLORES.accent}>
            {errorGuardar}
          </Texto>
        </View>
      ) : null}
      {guardando ? (
        <View style={{ height: MEDIDAS.botonAlto, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={COLORES.accent} />
        </View>
      ) : (
        <Boton texto="Guardar" tipo="principal" desactivado={!nuevo} onPress={nuevo ? () => void guardar(nuevo) : undefined} />
      )}
    </View>
  );

  const campoConQuien = (
    <Campo id="etiqueta-con-quien" etiqueta="Con quién fuiste" value={conQuien} onChangeText={setConQuien} maxLength={200} placeholder="Laura / Pablo" />
  );

  let contenido: React.ReactNode;
  if (vista.tipo === 'buscar') {
    contenido = (
      <>
        <Campo id="etiqueta-artista" etiqueta="Artista" value={artista} onChangeText={setArtista} maxLength={100} autoCorrect={false} placeholder="Nombre del artista" />
        <Campo id="etiqueta-fecha" etiqueta="Fecha" value={fechaTexto} onChangeText={setFechaTexto} maxLength={10} keyboardType="numbers-and-punctuation" placeholder="DD/MM/AAAA" onSubmitEditing={() => void buscar()} />
        {fechaTexto.trim() !== '' && !fecha ? (
          <View style={{ marginTop: 6 }} accessibilityLiveRegion="polite">
            <Texto variante="secundario">Fecha no válida</Texto>
          </View>
        ) : null}
        <View style={{ marginTop: 24 }}>
          <Boton texto="Buscar" tipo="principal" desactivado={!fecha || !artistaValido} onPress={() => void buscar()} />
        </View>
        <View style={{ marginTop: 8, alignItems: 'flex-start' }}>
          <Enlace texto="Añadir a mano" onPress={aMano} />
        </View>
      </>
    );
  } else if (vista.tipo === 'resultados') {
    if (vista.estado === 'cargando') {
      contenido = (
        <View style={{ marginTop: 32, alignItems: 'center' }} accessibilityLabel="Buscando">
          <ActivityIndicator color={COLORES.accent} />
        </View>
      );
    } else if (vista.estado === 'error') {
      contenido = (
        <View style={{ marginTop: 16, gap: 16 }}>
          <View accessibilityLiveRegion="polite">
            <Texto>{vista.mensaje ?? 'No se ha podido consultar setlist.fm.'}</Texto>
          </View>
          <Boton texto="Reintentar" tipo="principal" onPress={() => void buscar()} />
          <Boton texto="Cambiar la búsqueda" tipo="secundario" onPress={volverABuscar} />
        </View>
      );
    } else if (vista.setlists.length === 0) {
      contenido = (
        <View style={{ marginTop: 16, gap: 16 }}>
          <Texto>No aparece en setlist.fm</Texto>
          <Boton texto="Añadir a mano" tipo="principal" onPress={aMano} />
          <Boton texto="Cambiar la búsqueda" tipo="secundario" onPress={volverABuscar} />
        </View>
      );
    } else {
      contenido = (
        <View style={{ marginTop: 8 }}>
          {vista.setlists.map((s) => (
            <FilaResultado key={s.id} s={s} onElegir={() => setVista({ tipo: 'elegido', setlist: s, lista: vista.setlists })} />
          ))}
          <Atribucion url={null} />
          <View style={{ marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
            <Enlace texto="Ninguno es el mío: añadir a mano" onPress={aMano} />
            <Enlace texto="Cambiar la búsqueda" onPress={volverABuscar} />
          </View>
        </View>
      );
    }
  } else if (vista.tipo === 'elegido') {
    const s = vista.setlist;
    contenido = (
      <>
        <View style={{ marginTop: 8 }}>
          <Entrada artista={s.artista.nombre} fecha={s.fecha} sala={s.sala ?? 'Sala sin indicar'} ciudad={s.ciudad ?? '—'} numero={conciertos.length + 1} />
        </View>
        {campoConQuien}
        <View style={{ marginTop: 8 }}>
          <SetlistElegido s={s} />
          <Atribucion url={s.url} />
        </View>
        {pie(nuevoDesdeSetlist(s, conQuien))}
        <View style={{ marginTop: 8, alignItems: 'flex-start' }}>
          <Enlace texto="Elegir otro resultado" onPress={() => setVista({ tipo: 'resultados', estado: 'listo', setlists: vista.lista })} />
        </View>
      </>
    );
  } else {
    const fechaMano = leerFecha(fechaTexto);
    const nuevo = fechaMano && artistaValido ? nuevoAMano({ artista, fecha: fechaMano, sala, ciudad, pais }, conQuien) : null;
    contenido = (
      <>
        <Campo id="etiqueta-artista" etiqueta="Artista" value={artista} onChangeText={setArtista} maxLength={200} autoCorrect={false} />
        <Campo id="etiqueta-fecha" etiqueta="Fecha" value={fechaTexto} onChangeText={setFechaTexto} maxLength={10} keyboardType="numbers-and-punctuation" placeholder="DD/MM/AAAA" />
        {fechaTexto.trim() !== '' && !fechaMano ? (
          <View style={{ marginTop: 6 }} accessibilityLiveRegion="polite">
            <Texto variante="secundario">Fecha no válida</Texto>
          </View>
        ) : null}
        <Campo id="etiqueta-sala" etiqueta="Sala" value={sala} onChangeText={setSala} maxLength={200} />
        <Campo id="etiqueta-ciudad" etiqueta="Ciudad" value={ciudad} onChangeText={setCiudad} maxLength={120} />
        <Campo id="etiqueta-pais" etiqueta="País (opcional)" value={pais} onChangeText={setPais} maxLength={80} />
        {campoConQuien}
        {pie(nuevo)}
        <View style={{ marginTop: 8, alignItems: 'flex-start' }}>
          <Enlace texto="Buscar en setlist.fm" onPress={volverABuscar} />
        </View>
      </>
    );
  }

  return (
    <Pantalla>
      <Cabecera />
      <Titular>Añadir concierto</Titular>
      {contenido}
    </Pantalla>
  );
}
