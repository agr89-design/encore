import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, Text, TextInput, View } from 'react-native';
import { Cabecera } from '../components/Cabecera.tsx';
import { FilaCifras } from '../components/bloques.tsx';
import { Boton, Pantalla, Texto } from '../components/ui.tsx';
import type { SetlistEncontrado } from '../lib/conciertos.ts';
import { guardarLote, interpretarConIa, leerExistentes } from '../lib/datos.ts';
import { anioDe, hoyLocal, textoFecha } from '../lib/fechas.ts';
import {
  aElementosLote,
  combinar,
  emparejar,
  marcarYaGuardados,
  resumen,
  type EstadoItem,
  type ItemImportacion,
  type LineaIa,
} from '../lib/importacion.ts';
import { MAX_CARACTERES, prepararNota, TANDA, type LineaNota, type MotivoPendiente } from '../lib/nota.ts';
import { buscarConcierto } from '../lib/setlistfm.ts';
import { useHistoria } from '../state/Historia.tsx';
import { COLORES, FUENTES, MEDIDAS } from '../theme/tokens.ts';

// La petición a `ai` admite 32.768 bytes: cada tanda se queda muy por debajo.
const MAX_BYTES_TANDA = 24000;
const ESPERA_BUSQUEDA_MS = 700;

/** Una línea en la revisión. `previo` guarda el concierto original si se pasó a festival, para poder deshacerlo. */
type Fila = { item: ItemImportacion; previo: ItemImportacion | null };

type Revision = { filas: Fila[]; avisoReglas: boolean; quedanSinEmparejar: number | null };

type Fase =
  | { tipo: 'pegar'; error: string | null }
  | { tipo: 'leyendo'; progreso: string; avisoReglas: boolean }
  | { tipo: 'revisar'; revision: Revision; error: string | null }
  | { tipo: 'guardando'; revision: Revision }
  | { tipo: 'hecho'; creados: number; yaEstaban: number; noEntendidas: number };

type EstadoVisible = Exclude<EstadoItem, 'ignorada'>;

const ESTADOS: Record<EstadoVisible, { texto: string; fondo: string; color: string; borde?: string }> = {
  emparejado: { texto: 'Concierto · setlist encontrado', fondo: COLORES.text, color: COLORES.onPaper },
  sin_emparejar: { texto: 'Concierto · sin emparejar', fondo: 'transparent', color: COLORES.text, borde: COLORES.line2 },
  festival: { texto: 'Festival · elige luego a quién viste', fondo: COLORES.line2, color: COLORES.text },
  proximo: { texto: 'Próximo', fondo: 'transparent', color: COLORES.text, borde: COLORES.text },
  no_asistido: { texto: 'No fuiste', fondo: 'transparent', color: COLORES.muted, borde: COLORES.line2 },
  ya_guardado: { texto: 'Ya la tienes', fondo: COLORES.surface, color: COLORES.muted },
  pendiente: { texto: 'Revisar', fondo: COLORES.accent, color: COLORES.onAccent },
};

const MOTIVOS: Record<MotivoPendiente, string> = {
  sin_artista: 'Falta el artista',
  sin_fecha: 'Falta la fecha',
  fecha_aproximada: 'Fecha aproximada',
  dudosa: 'No está clara',
};

const CAJA_NOTA = {
  minHeight: 220,
  borderRadius: MEDIDAS.radio,
  borderWidth: 2,
  borderColor: COLORES.line2,
  backgroundColor: COLORES.surface,
  color: COLORES.text,
  padding: 14,
  fontFamily: 'monospace',
  fontSize: 13,
  lineHeight: 21,
  textAlignVertical: 'top',
} as const;

const codificador = new TextEncoder();

/** Tandas de como mucho TANDA líneas y MAX_BYTES_TANDA bytes (medidos como van en la petición). */
function partirEnTandas(lineas: LineaNota[]): LineaNota[][] {
  const tandas: LineaNota[][] = [];
  let actual: LineaNota[] = [];
  let bytes = 0;
  for (const l of lineas) {
    const b = codificador.encode(JSON.stringify({ n: l.n, texto: l.texto, anio_bloque: l.anioBloque })).length + 1;
    if (actual.length > 0 && (actual.length >= TANDA || bytes + b > MAX_BYTES_TANDA)) {
      tandas.push(actual);
      actual = [];
      bytes = 0;
    }
    actual.push(l);
    bytes += b;
  }
  if (actual.length > 0) tandas.push(actual);
  return tandas;
}

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

class Cancelado extends Error {}

// ── Cambios de la revisión ──

function pasarAFestival(f: Fila): Fila {
  const i = f.item.interpretacion;
  if (i.tipo !== 'concierto') return f;
  return {
    item: {
      ...f.item,
      interpretacion: { tipo: 'festival', nombre: i.artista, anio: anioDe(i.fecha), acompanantes: i.acompanantes, comentario: i.comentario },
      estado: 'festival',
      setlist: null,
    },
    previo: f.item,
  };
}

function pasarAConcierto(f: Fila): Fila {
  const i = f.item.interpretacion;
  if (i.tipo !== 'festival') return f;
  if (f.previo && f.previo.interpretacion.tipo === 'concierto') return { item: { ...f.previo, incluir: f.item.incluir }, previo: null };
  // Un festival no tiene día: como concierto queda pendiente de fecha.
  return {
    item: { ...f.item, interpretacion: { tipo: 'pendiente', motivo: 'sin_fecha', artista: i.nombre, fecha: null, precision: null }, estado: 'pendiente', setlist: null },
    previo: null,
  };
}

function marcarFui(f: Fila): Fila {
  const i = f.item.interpretacion;
  if (i.tipo !== 'concierto' || f.item.estado !== 'no_asistido') return f;
  return { item: { ...f.item, interpretacion: { ...i, fui: true }, estado: 'sin_emparejar' }, previo: f.previo };
}

// ── Presentación de una línea ──

function tituloDe(item: ItemImportacion): string {
  const i = item.interpretacion;
  if (i.tipo === 'concierto') return i.artista;
  if (i.tipo === 'festival') return `${i.nombre} ${i.anio}`;
  if (i.tipo === 'pendiente' && i.artista) return i.artista;
  return `«${item.linea.texto}»`;
}

function nombreDe(item: ItemImportacion): string {
  const i = item.interpretacion;
  if (i.tipo === 'concierto') return i.artista;
  if (i.tipo === 'festival') return i.nombre;
  if (i.tipo === 'pendiente' && i.artista) return i.artista;
  return item.linea.texto;
}

function detalleDe(item: ItemImportacion): string {
  const i = item.interpretacion;
  if (i.tipo === 'concierto') {
    const s = item.setlist;
    const lugar = s ? [s.sala, s.ciudad].filter(Boolean).join(', ') : '';
    return [textoFecha(i.fecha), lugar, i.acompanantes.join(', ')].filter(Boolean).join(' · ');
  }
  if (i.tipo === 'festival') return i.acompanantes.join(', ');
  if (i.tipo === 'pendiente') {
    const fecha = i.fecha ? `: ${textoFecha(i.fecha, i.precision ?? 'dia')}` : '';
    return `${MOTIVOS[i.motivo]}${i.motivo === 'fecha_aproximada' ? fecha : ''}`;
  }
  return '';
}

function BotonLinea({ texto, etiqueta, onPress }: { texto: string; etiqueta: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      onPress={onPress}
      style={({ pressed }) => ({ minHeight: MEDIDAS.tactil, minWidth: MEDIDAS.tactil, justifyContent: 'center', paddingHorizontal: 4, opacity: pressed ? 0.7 : 1 })}
    >
      <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 13, letterSpacing: 1, color: COLORES.text, textTransform: 'uppercase', textDecorationLine: 'underline' }}>{texto}</Text>
    </Pressable>
  );
}

function FilaLinea({ fila, onCambiar, bloqueada }: { fila: Fila; onCambiar: (f: Fila) => void; bloqueada: boolean }) {
  const { item } = fila;
  if (item.estado === 'ignorada') return null;
  const e = ESTADOS[item.estado];
  const nombre = nombreDe(item);
  const detalle = detalleDe(item);
  const editable = item.estado !== 'ya_guardado';
  const tipo = item.interpretacion.tipo;
  return (
    <View style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: COLORES.line, opacity: item.incluir || !editable ? 1 : 0.5 }}>
      <Text style={{ fontFamily: FUENTES.tituloMedio, fontSize: 24, lineHeight: 26, color: COLORES.text, textTransform: 'uppercase' }}>{tituloDe(item)}</Text>
      {detalle ? (
        <Texto variante="secundario" tamano={13}>
          {detalle}
        </Texto>
      ) : null}
      <View style={{ alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: e.fondo, borderWidth: e.borde ? 1 : 0, borderColor: e.borde }}>
        <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 11, letterSpacing: 1, color: e.color, textTransform: 'uppercase' }}>{item.incluir || !editable ? e.texto : 'Quitada'}</Text>
      </View>
      {editable && !bloqueada ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 18, marginTop: 4 }}>
          <BotonLinea
            texto={item.incluir ? 'Quitar' : 'Incluir'}
            etiqueta={`${item.incluir ? 'Quitar' : 'Incluir'} ${nombre}`}
            onPress={() => onCambiar({ ...fila, item: { ...item, incluir: !item.incluir } })}
          />
          {tipo === 'concierto' ? <BotonLinea texto="Es un festival" etiqueta={`Es un festival ${nombre}`} onPress={() => onCambiar(pasarAFestival(fila))} /> : null}
          {tipo === 'festival' ? <BotonLinea texto="Es un concierto" etiqueta={`Es un concierto ${nombre}`} onPress={() => onCambiar(pasarAConcierto(fila))} /> : null}
          {item.estado === 'no_asistido' ? <BotonLinea texto="Fui" etiqueta={`Fui ${nombre}`} onPress={() => onCambiar(marcarFui(fila))} /> : null}
        </View>
      ) : null}
    </View>
  );
}

function Aviso({ texto }: { texto: string }) {
  return (
    <View style={{ marginTop: 10 }} accessibilityLiveRegion="polite">
      <Texto variante="secundario" color={COLORES.accent}>
        {texto}
      </Texto>
    </View>
  );
}

function Progreso({ texto }: { texto: string }) {
  return (
    <View accessibilityLiveRegion="polite" style={{ marginTop: 24, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <ActivityIndicator color={COLORES.accent} />
      <Texto>{texto}</Texto>
    </View>
  );
}

const AVISO_REGLAS = 'La IA no está disponible: se ha usado el analizador por reglas';

export default function Importar() {
  const router = useRouter();
  const { recargar } = useHistoria();
  const [texto, setTexto] = useState('');
  const [fase, setFase] = useState<Fase>({ tipo: 'pegar', error: null });
  // Cada lectura tiene su número; cancelar o salir de la pantalla lo cambia y los bucles paran.
  const lectura = useRef(0);
  // Evita dos guardados a la vez (doble pulsación).
  const guardandoRef = useRef(false);

  useEffect(
    () => () => {
      lectura.current++;
    },
    [],
  );

  const nota = useMemo(() => prepararNota(texto), [texto]);
  const numLineas = nota.lineas.length;

  async function leer() {
    const esta = ++lectura.current;
    const sigue = () => lectura.current === esta;
    const lineas = nota.lineas;
    const hoy = hoyLocal();
    let avisoReglas = false;
    try {
      const tandas = partirEnTandas(lineas);
      let items: ItemImportacion[] = [];
      for (let t = 0; t < tandas.length; t++) {
        if (!sigue()) return;
        setFase({ tipo: 'leyendo', progreso: `Interpretando tanda ${t + 1} de ${tandas.length}`, avisoReglas });
        let respuesta: LineaIa[] | null;
        try {
          respuesta = await interpretarConIa(tandas[t]);
        } catch {
          respuesta = null;
        }
        if (!sigue()) return;
        if (respuesta === null) avisoReglas = true;
        items = items.concat(combinar(tandas[t], respuesta, hoy));
      }

      setFase({ tipo: 'leyendo', progreso: 'Comprobando lo que ya tienes guardado', avisoReglas });
      const existentes = await leerExistentes();
      if (!sigue()) return;
      items = marcarYaGuardados(items, existentes);

      const buscar = async (artista: string, fecha: string): Promise<SetlistEncontrado[]> => {
        if (!sigue()) throw new Cancelado();
        try {
          const r = await buscarConcierto({ artista, fecha, paraImportar: true });
          return r.setlists;
        } finally {
          if (sigue()) await esperar(ESPERA_BUSQUEDA_MS);
        }
      };
      const porBuscar = items.filter((i) => i.estado === 'sin_emparejar').length;
      if (porBuscar > 0) setFase({ tipo: 'leyendo', progreso: `Buscando en setlist.fm 1 de ${porBuscar}`, avisoReglas });
      const emparejados = await emparejar(items, buscar, (hechos, total) => {
        if (sigue() && hechos < total) setFase({ tipo: 'leyendo', progreso: `Buscando en setlist.fm ${hechos + 1} de ${total}`, avisoReglas });
      });
      if (!sigue()) return;

      const quedan = emparejados.items.filter((i) => i.estado === 'sin_emparejar').length;
      setFase({
        tipo: 'revisar',
        revision: {
          filas: emparejados.items.map((item) => ({ item, previo: null })),
          avisoReglas,
          quedanSinEmparejar: emparejados.cortado ? quedan : null,
        },
        error: null,
      });
    } catch (e) {
      if (!sigue()) return;
      setFase({ tipo: 'pegar', error: e instanceof Error ? e.message : 'No se ha podido leer la nota.' });
    }
  }

  function cancelar() {
    lectura.current++;
    setFase({ tipo: 'pegar', error: null });
  }

  function cambiarFila(n: number, nueva: Fila) {
    setFase((f) =>
      f.tipo === 'revisar'
        ? { ...f, revision: { ...f.revision, filas: f.revision.filas.map((x) => (x.item.linea.n === n ? nueva : x)) } }
        : f,
    );
  }

  async function guardar(revision: Revision) {
    if (guardandoRef.current) return;
    const items = revision.filas.map((f) => f.item);
    const elementos = aElementosLote(items);
    const noEntendidas = items.filter((i) => i.incluir && i.estado === 'pendiente').length;
    // Las ya guardadas se quitan en la app y no llegan al servidor: se suman aquí.
    const yaEnApp = resumen(items).yaGuardados;
    if (elementos.length === 0) {
      // Nada nuevo (p. ej. al reimportar la misma nota): sin llamada al servidor.
      setFase({ tipo: 'hecho', creados: 0, yaEstaban: yaEnApp, noEntendidas });
      return;
    }
    guardandoRef.current = true;
    setFase({ tipo: 'guardando', revision });
    try {
      const r = await guardarLote(elementos);
      setFase({ tipo: 'hecho', creados: r.creados, yaEstaban: r.yaEstaban + yaEnApp, noEntendidas });
      void recargar();
    } catch (e) {
      const mensaje = e instanceof Error ? e.message : 'No se ha podido guardar. Inténtalo otra vez.';
      setFase({ tipo: 'revisar', revision, error: `${mensaje} Lo ya guardado no se duplicará si vuelves a intentarlo.` });
    } finally {
      guardandoRef.current = false;
    }
  }

  function irAInicio() {
    // Inicio queda como única raíz de la pila, se entre desde Inicio o desde Perfil.
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  }

  let contenido: React.ReactNode;

  if (fase.tipo === 'pegar') {
    contenido = (
      <View>
        <Texto variante="secundario">Pega aquí el texto de tu nota de Google. Una línea por concierto o festival.</Texto>
        <TextInput
          accessibilityLabel="Texto de tu nota"
          multiline
          value={texto}
          onChangeText={setTexto}
          maxLength={MAX_CARACTERES}
          placeholder={'✅ Limp Bizkit 12/09/2018 (Dani y Laura)\n2025\n✅ Muse 03/06 - en la pista'}
          placeholderTextColor={COLORES.muted}
          autoCorrect={false}
          autoCapitalize="none"
          style={[CAJA_NOTA, { marginTop: 14 }]}
        />
        <View style={{ marginTop: 8 }}>
          <Texto variante="etiqueta">{`${numLineas} ${numLineas === 1 ? 'línea' : 'líneas'}`}</Texto>
        </View>
        {nota.recortada ? <Aviso texto="Solo se leen las primeras 1.500 líneas" /> : null}
        {fase.error ? <Aviso texto={fase.error} /> : null}
        <View style={{ marginTop: 18 }}>
          <Boton texto="Leer la nota" tipo="principal" desactivado={numLineas === 0} onPress={numLineas === 0 ? undefined : () => void leer()} />
        </View>
      </View>
    );
  } else if (fase.tipo === 'leyendo') {
    contenido = (
      <View>
        <Progreso texto={fase.progreso} />
        {fase.avisoReglas ? <Aviso texto={AVISO_REGLAS} /> : null}
        <View style={{ marginTop: 24 }}>
          <Boton texto="Cancelar" tipo="secundario" onPress={cancelar} />
        </View>
      </View>
    );
  } else if (fase.tipo === 'revisar' || fase.tipo === 'guardando') {
    const { revision } = fase;
    const items = revision.filas.map((f) => f.item);
    const r = resumen(items);
    const hayQueGuardar = aElementosLote(items).length > 0;
    const error = fase.tipo === 'revisar' ? fase.error : null;
    contenido = (
      <View>
        {revision.avisoReglas ? <Aviso texto={AVISO_REGLAS} /> : null}
        <View style={{ marginTop: 14, paddingTop: 14, borderTopWidth: 2, borderTopColor: COLORES.text }}>
          <Text accessibilityRole="header" accessibilityLabel={`${r.entendidas} de ${r.total} entendidas`} style={{ fontFamily: FUENTES.titulo, fontSize: 34, lineHeight: 34, color: COLORES.text, textTransform: 'uppercase' }}>
            {`${r.entendidas} de ${r.total}`}
            {'\n'}
            <Text style={{ color: COLORES.accent }}>entendidas</Text>
          </Text>
        </View>

        <View style={{ marginTop: 14 }}>
          <FilaCifras
            columnas={2}
            cifras={[
              { numero: r.conciertos, etiqueta: 'Conciertos' },
              { numero: r.festivales, etiqueta: 'Festivales' },
              { numero: r.proximos, etiqueta: 'Próximos' },
              { numero: r.revisar, etiqueta: 'Revisar', destacado: true },
            ]}
          />
        </View>
        {r.yaGuardados > 0 || r.noAsistidos > 0 ? (
          <View style={{ marginTop: 10, gap: 2 }}>
            {r.yaGuardados > 0 ? <Texto variante="secundario">{`${r.yaGuardados} ya estaban en Encore`}</Texto> : null}
            {r.noAsistidos > 0 ? <Texto variante="secundario">{`${r.noAsistidos} no asistidos`}</Texto> : null}
          </View>
        ) : null}
        {revision.quedanSinEmparejar !== null ? (
          <Aviso texto={`Se ha llegado al límite de búsquedas: ${revision.quedanSinEmparejar} quedan sin emparejar`} />
        ) : null}

        <View style={{ marginTop: 8 }}>
          {revision.filas.map((f) => (
            <FilaLinea key={f.item.linea.n} fila={f} onCambiar={(nueva) => cambiarFila(f.item.linea.n, nueva)} bloqueada={fase.tipo === 'guardando'} />
          ))}
        </View>

        <View style={{ marginTop: 18, gap: 12 }}>
          {!hayQueGuardar ? <Aviso texto="Ya tienes todo en Encore." /> : null}
          {error ? <Aviso texto={error} /> : null}
          {fase.tipo === 'guardando' ? (
            <Progreso texto="Guardando" />
          ) : (
            <Boton
              texto={error ? 'Reintentar' : 'Guardar'}
              tipo="principal"
              onPress={() => void guardar(revision)}
            />
          )}
          <Text style={{ fontFamily: FUENTES.texto, fontSize: 12, color: COLORES.muted, textAlign: 'center' }}>Las fechas futuras se guardan en Próximos</Text>
        </View>
      </View>
    );
  } else {
    contenido = (
      <View>
        <View accessibilityLiveRegion="polite" style={{ marginTop: 14, paddingTop: 14, borderTopWidth: 2, borderTopColor: COLORES.text }}>
          <Text accessibilityRole="header" style={{ fontFamily: FUENTES.titulo, fontSize: 34, lineHeight: 34, color: COLORES.text, textTransform: 'uppercase' }}>
            Nota importada
          </Text>
          <View style={{ marginTop: 10 }}>
            <Texto>{`Guardados ${fase.creados} · ${fase.yaEstaban} ya estaban · ${fase.noEntendidas} líneas no entendidas`}</Texto>
          </View>
        </View>
        <View style={{ marginTop: 24 }}>
          <Boton texto="Ir a Inicio" tipo="principal" onPress={irAInicio} />
        </View>
      </View>
    );
  }

  return (
    <Pantalla>
      <Cabecera titulo="Importar tu nota" />
      {contenido}
    </Pantalla>
  );
}
