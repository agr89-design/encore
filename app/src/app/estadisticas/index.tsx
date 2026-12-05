import React from 'react';
import { Text, View } from 'react-native';
import { Barras } from '../../components/Barras.tsx';
import { FilaCifras, ListaRanking, PestanasEstadisticas, SeccionEstadisticas } from '../../components/BloquesEstadisticas.tsx';
import { Pantalla, Texto, Titular } from '../../components/ui.tsx';
import { CONCIERTOS, FESTIVALES, HOY } from '../../datos/ejemplo.ts';
import { conciertosPorAnio, festivalFavorito, racha, ranking } from '../../lib/estadisticas.ts';
import { anioDe } from '../../lib/fechas.ts';
import { COLORES, FUENTES } from '../../theme/tokens.ts';

export default function Estadisticas() {
  const anios = CONCIERTOS.map((c) => anioDe(c.fecha));
  const desde = anios.length > 0 ? Math.min(...anios) : anioDe(HOY);
  const hasta = anioDe(HOY);
  const porAnio = conciertosPorAnio(CONCIERTOS, desde, hasta);
  const maximo = Math.max(0, ...porAnio.map((a) => a.total));
  const datos = porAnio.map((a) => ({ etiqueta: String(a.anio), total: a.total, destacado: maximo > 0 && a.total === maximo }));

  const artistas = new Set(CONCIERTOS.map((c) => c.artista)).size;
  const ciudades = new Set(CONCIERTOS.map((c) => c.ciudad).filter((c) => c !== '')).size;
  const seguidos = racha(CONCIERTOS);
  const conQuien = ranking(CONCIERTOS, (c) => c.acompanantes, 5);
  const masVistos = ranking(CONCIERTOS, (c) => c.artista, 5);
  const topCiudades = ranking(CONCIERTOS, (c) => c.ciudad, 5);
  const favorito = festivalFavorito(FESTIVALES);
  const canciones = ranking(CONCIERTOS, (c) => c.setlist.map((s) => s.titulo), 5);

  return (
    <Pantalla barra="estadisticas">
      <Titular>Estadísticas</Titular>
      <PestanasEstadisticas actual="todo" />
      <FilaCifras
        columnas={2}
        cifras={[
          { valor: CONCIERTOS.length, etiqueta: 'CONCIERTOS', descripcion: `${CONCIERTOS.length} conciertos` },
          { valor: FESTIVALES.length, etiqueta: 'FESTIVALES', descripcion: `${FESTIVALES.length} festivales` },
          { valor: artistas, etiqueta: 'ARTISTAS', descripcion: `${artistas} artistas` },
          { valor: ciudades, etiqueta: 'CIUDADES', descripcion: `${ciudades} ciudades` },
        ]}
      />

      <SeccionEstadisticas titulo="Por año" aparte={`DESDE ${desde}`}>
        <Barras datos={datos} alto={120} />
      </SeccionEstadisticas>

      {seguidos ? (
        <View accessible accessibilityLabel={`Tu racha: ${seguidos.anios} ${seguidos.anios === 1 ? 'año seguido' : 'años seguidos'}, de ${seguidos.desde} a ${seguidos.hasta}`} style={{ marginTop: 26, backgroundColor: COLORES.accent, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <Text aria-hidden style={{ fontFamily: FUENTES.titulo, fontSize: 72, lineHeight: 64, color: COLORES.onAccent }}>{seguidos.anios}</Text>
          <View aria-hidden style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: FUENTES.tituloMedio, fontSize: 28, lineHeight: 30, color: COLORES.onAccent, textTransform: 'uppercase' }}>{seguidos.anios === 1 ? 'año seguido' : 'años seguidos'}</Text>
            <Text style={{ fontFamily: FUENTES.textoFuerte, fontSize: 13, letterSpacing: 1, color: COLORES.onAccent }}>{`Tu racha: ${seguidos.desde} – ${seguidos.hasta}`}</Text>
          </View>
        </View>
      ) : null}

      {conQuien.length > 0 ? (
        <SeccionEstadisticas titulo="Con quién más">
          <ListaRanking items={conQuien} unidad={['concierto', 'conciertos']} />
        </SeccionEstadisticas>
      ) : null}

      {masVistos.length > 0 ? (
        <SeccionEstadisticas titulo="Más vistos">
          <ListaRanking items={masVistos} unidad={['vez', 'veces']} />
        </SeccionEstadisticas>
      ) : null}

      {topCiudades.length > 0 ? (
        <SeccionEstadisticas titulo="Ciudades que más pisas" aparte={String(ciudades)}>
          <ListaRanking items={topCiudades} unidad={['concierto', 'conciertos']} barra />
        </SeccionEstadisticas>
      ) : null}

      {favorito ? (
        <SeccionEstadisticas titulo="Festival favorito">
          <View accessible accessibilityLabel={`${favorito.nombre}, ${favorito.ediciones} ${favorito.ediciones === 1 ? 'edición' : 'ediciones'}`} style={{ backgroundColor: COLORES.paper, padding: 16 }}>
            <Text aria-hidden style={{ fontFamily: FUENTES.titulo, fontSize: 48, lineHeight: 46, color: COLORES.onPaper, textTransform: 'uppercase' }}>{favorito.nombre}</Text>
            <Text aria-hidden style={{ marginTop: 6, fontFamily: FUENTES.textoFuerte, fontSize: 12, letterSpacing: 2, color: COLORES.onPaper, textTransform: 'uppercase' }}>{`${favorito.ediciones} ${favorito.ediciones === 1 ? 'edición' : 'ediciones'}`}</Text>
          </View>
        </SeccionEstadisticas>
      ) : null}

      {canciones.length > 0 ? (
        <SeccionEstadisticas titulo="Canciones más oídas en directo">
          <ListaRanking items={canciones} unidad={['vez', 'veces']} />
          <View style={{ marginTop: 10 }}>
            <Texto variante="secundario" tamano={12}>Setlists de setlist.fm</Texto>
          </View>
        </SeccionEstadisticas>
      ) : null}
    </Pantalla>
  );
}
