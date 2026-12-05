import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { Atribucion } from '../components/Atribucion.tsx';
import { Seccion } from '../components/bloques.tsx';
import { Cabecera } from '../components/Cabecera.tsx';
import { Entrada } from '../components/Entrada.tsx';
import { Boton, Pantalla, Texto, Titular } from '../components/ui.tsx';
import { nuevoAMano, nuevoDesdeSetlist, type NuevoConcierto, type SetlistEncontrado } from '../lib/conciertos.ts';
import { validarBusqueda, type Consulta } from '../lib/busqueda.ts';
import { crearConcierto, marcarPendiente } from '../lib/datos.ts';
import { fechaAproximadaValida, fechaLarga, hoyLocal, leerFechaAproximada, textoFecha } from '../lib/fechas.ts';
import { leerParamsAnadir, textoFormulario } from '../lib/pendientes.ts';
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

const PAGINA_MAXIMA = 10; // el proxy no admite más páginas

/** Lo ya traído de setlist.fm para una búsqueda: lo que se muestra y por dónde va. */
type Resultados = { setlists: SetlistEncontrado[]; total: number; pagina: number; hayMas: boolean };

type Vista =
  | { tipo: 'buscar' }
  | ({ tipo: 'resultados'; estado: 'cargando' | 'error' | 'listo'; mensaje?: string } & Resultados)
  | { tipo: 'elegido'; setlist: SetlistEncontrado; previa: Resultados }
  | { tipo: 'a_mano' };

const SIN_RESULTADOS: Resultados = { setlists: [], total: 0, pagina: 1, hayMas: false };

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

function Aviso({ texto }: { texto: string }) {
  return (
    <View style={{ marginTop: 6 }} accessibilityLiveRegion="polite">
      <Texto variante="secundario" color={COLORES.accent}>
        {texto}
      </Texto>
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
        accessibilityLabel={`${s.artista.nombre}, ${textoFecha(s.fecha)}${lugar ? `, ${lugar}` : ''}, ${canciones}`}
        onPress={onElegir}
        style={{ minHeight: MEDIDAS.tactil, paddingVertical: 14, gap: 2 }}
      >
        <Text style={{ fontFamily: FUENTES.tituloMedio, fontSize: 26, lineHeight: 28, color: COLORES.text, textTransform: 'uppercase' }}>{s.artista.nombre}</Text>
        <Text style={{ fontFamily: FUENTES.textoMedio, fontSize: 14, color: COLORES.text }}>{textoFecha(s.fecha)}</Text>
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
  // Desde «Por revisar» llegan artista, fecha, precisión y la línea pendiente: se validan y,
  // si hay algo útil, se abre directamente el formulario «a mano» relleno. Se leen una sola vez.
  const crudos = useLocalSearchParams();
  const [inicial] = useState(() => leerParamsAnadir(crudos));
  const conDatos = inicial.artista !== undefined || inicial.fecha !== undefined || inicial.pendiente !== undefined;
  const [vista, setVista] = useState<Vista>(conDatos ? { tipo: 'a_mano' } : { tipo: 'buscar' });
  const [artista, setArtista] = useState(inicial.artista ?? '');
  const [fechaTexto, setFechaTexto] = useState('');
  const [anioTexto, setAnioTexto] = useState('');
  const [sala, setSala] = useState('');
  const [ciudad, setCiudad] = useState('');
  const [pais, setPais] = useState('');
  const [conQuien, setConQuien] = useState('');
  const [guardando, setGuardando] = useState(false);
  const guardandoRef = useRef(false);
  const [errorGuardar, setErrorGuardar] = useState<string | null>(null);
  const [errorMas, setErrorMas] = useState<string | null>(null);
  // Sube cada vez que la lista de resultados deja de ser la vista actual (nueva búsqueda,
  // elegir uno, a mano, volver): una respuesta de «Ver más» tardía no debe pisar la vista.
  const generacion = useRef(0);

  const [masCargando, setMasCargando] = useState(false);
  const masRef = useRef(false);
  const [consulta, setConsulta] = useState<Consulta | null>(null);
  const [fechaManoTexto, setFechaManoTexto] = useState(inicial.fecha ? textoFormulario(inicial.fecha.fecha, inicial.fecha.precision) : '');

  // Búsqueda: fecha exacta, ciudad y año (al menos uno; fecha y año no a la vez).
  const { consulta: consultaValida, errorArtista, errorFecha, errorCiudad, errorAnio, errorJuntos } = validarBusqueda({
    artista,
    fecha: fechaTexto,
    ciudad,
    anio: anioTexto,
  });
  const puedeBuscar = consultaValida !== null;
  const artistaValido = artista.trim().length >= 2; // a mano basta con 2 (la base admite hasta 200)

  async function buscar() {
    if (!consultaValida) return;
    const c = consultaValida;
    generacion.current += 1;
    setErrorMas(null);
    setConsulta(c);
    setVista({ tipo: 'resultados', estado: 'cargando', ...SIN_RESULTADOS });
    try {
      const { setlists, total } = await buscarConcierto(c);
      setVista({ tipo: 'resultados', estado: 'listo', setlists, total, pagina: 1, hayMas: total > setlists.length && setlists.length > 0 });
    } catch (e) {
      const mensaje = e instanceof ErrorSetlistfm ? e.message : 'No se ha podido consultar setlist.fm.';
      setVista({ tipo: 'resultados', estado: 'error', ...SIN_RESULTADOS, mensaje });
    }
  }

  async function verMas(actual: Resultados) {
    if (masRef.current || !consulta || actual.pagina >= PAGINA_MAXIMA) return;
    masRef.current = true;
    setMasCargando(true);
    setErrorMas(null);
    const miGeneracion = generacion.current;
    try {
      const pagina = actual.pagina + 1;
      const { setlists, total } = await buscarConcierto({ ...consulta, pagina });
      if (generacion.current !== miGeneracion) return;
      const vistos = new Set(actual.setlists.map((x) => x.id));
      const nuevos = setlists.filter((x) => !vistos.has(x.id));
      const todos = [...actual.setlists, ...nuevos];
      setVista({
        tipo: 'resultados',
        estado: 'listo',
        setlists: todos,
        total,
        pagina,
        hayMas: nuevos.length > 0 && total > todos.length && pagina < PAGINA_MAXIMA,
      });
    } catch (e) {
      if (generacion.current === miGeneracion) {
        setErrorMas(e instanceof ErrorSetlistfm ? e.message : 'No se han podido traer más resultados.');
      }
    } finally {
      masRef.current = false;
      setMasCargando(false);
    }
  }

  async function guardar(nuevo: NuevoConcierto) {
    if (guardandoRef.current) return;
    guardandoRef.current = true;
    setGuardando(true);
    setErrorGuardar(null);
    try {
      const id = await crearConcierto(nuevo);
      if (inicial.pendiente) {
        // El concierto ya está guardado: si no se puede marcar la línea, sigue en «Por revisar» y ya está.
        try {
          await marcarPendiente(inicial.pendiente, 'resuelta');
        } catch {
          // sin bloquear la navegación
        }
      }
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
    generacion.current += 1;
    setErrorGuardar(null);
    setErrorMas(null);
    setVista({ tipo: 'buscar' });
  }

  function aMano() {
    generacion.current += 1;
    setErrorGuardar(null);
    setErrorMas(null);
    // Lo escrito en la búsqueda pasa al formulario (sin tocar los campos de la búsqueda):
    // si no había fecha, el año hace de fecha aproximada.
    // Solo si el campo está vacío: no pisa lo que ya se escribió a mano.
    setFechaManoTexto((previa) => (previa.trim() !== '' ? previa : fechaTexto.trim() !== '' ? fechaTexto : anioTexto.trim()));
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
        {errorArtista ? <Aviso texto={errorArtista} /> : null}
        <Campo id="etiqueta-fecha" etiqueta="Fecha" value={fechaTexto} onChangeText={setFechaTexto} maxLength={10} keyboardType="numbers-and-punctuation" placeholder="DD/MM/AAAA" onSubmitEditing={() => void buscar()} />
        {errorFecha ? <Aviso texto={errorFecha} /> : null}
        <Campo id="etiqueta-ciudad-buscar" etiqueta="Ciudad" value={ciudad} onChangeText={setCiudad} maxLength={100} autoCorrect={false} placeholder="Madrid" onSubmitEditing={() => void buscar()} />
        {errorCiudad ? <Aviso texto={errorCiudad} /> : null}
        <Campo id="etiqueta-anio" etiqueta="Año" value={anioTexto} onChangeText={setAnioTexto} maxLength={4} keyboardType="number-pad" placeholder="AAAA" onSubmitEditing={() => void buscar()} />
        {errorAnio ? <Aviso texto={errorAnio} /> : null}
        {errorJuntos ? <Aviso texto={errorJuntos} /> : null}
        <View style={{ marginTop: 10 }}>
          <Texto variante="secundario" color={COLORES.muted}>Pon la fecha si la sabes; si no, la ciudad, el año o los dos</Texto>
        </View>
        <View style={{ marginTop: 24 }}>
          <Boton texto="Buscar" tipo="principal" desactivado={!puedeBuscar} onPress={() => void buscar()} />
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
            <FilaResultado
              key={s.id}
              s={s}
              onElegir={() => {
                generacion.current += 1;
                setErrorGuardar(null);
                setErrorMas(null);
                setVista({ tipo: 'elegido', setlist: s, previa: { setlists: vista.setlists, total: vista.total, pagina: vista.pagina, hayMas: vista.hayMas } });
              }}
            />
          ))}
          {vista.hayMas ? (
            <View style={{ marginTop: 16, gap: 8 }}>
              {errorMas ? (
                <View accessibilityLiveRegion="polite">
                  <Texto variante="secundario" color={COLORES.accent}>
                    {errorMas}
                  </Texto>
                </View>
              ) : null}
              {masCargando ? (
                <View style={{ height: MEDIDAS.botonAlto, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Buscando">
                  <ActivityIndicator color={COLORES.accent} />
                </View>
              ) : (
                <Boton texto="Ver más" tipo="secundario" onPress={() => void verMas(vista)} />
              )}
            </View>
          ) : null}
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
          <Enlace
            texto="Elegir otro resultado"
            onPress={() => {
              setErrorGuardar(null);
              setVista({ tipo: 'resultados', estado: 'listo', ...vista.previa });
            }}
          />
        </View>
      </>
    );
  } else {
    const aprox = leerFechaAproximada(fechaManoTexto);
    const futura = aprox !== null && !fechaAproximadaValida(aprox.fecha, aprox.precision, hoyLocal());
    const errorFechaMano =
      fechaManoTexto.trim() === ''
        ? null
        : !aprox
          ? 'Fecha no válida. Usa DD/MM/AAAA, MM/AAAA o AAAA.'
          : futura
            ? 'Una fecha aproximada no puede ser futura.'
            : null;
    const nuevo =
      aprox && !futura && artistaValido
        ? nuevoAMano({ artista, fecha: aprox.fecha, fechaPrecision: aprox.precision, sala, ciudad, pais }, conQuien)
        : null;
    contenido = (
      <>
        <Campo id="etiqueta-artista" etiqueta="Artista" value={artista} onChangeText={setArtista} maxLength={200} autoCorrect={false} />
        <Campo id="etiqueta-fecha" etiqueta="Fecha" value={fechaManoTexto} onChangeText={setFechaManoTexto} maxLength={10} keyboardType="numbers-and-punctuation" placeholder="DD/MM/AAAA, MM/AAAA o AAAA" />
        {errorFechaMano ? <Aviso texto={errorFechaMano} /> : null}
        {aprox && !futura ? (
          <View style={{ marginTop: 6 }} accessibilityLiveRegion="polite">
            <Texto variante="secundario" color={COLORES.muted}>{`Se guardará como ${fechaLarga(aprox.fecha, aprox.precision)}`}</Texto>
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
