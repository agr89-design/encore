// Pruebas de la limpieza de las respuestas de setlist.fm (módulo puro del proxy). Sin red.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  aFechaSetlistfm,
  limpiarBusqueda,
  MAX_CANCIONES,
  MAX_RESULTADOS,
} from '../../../supabase/functions/setlistfm-proxy/limpieza.ts';

const MBID = '0383dadf-2a4e-4d10-a46a-e9e041da8eb3';

function setlist(cambios: Record<string, unknown> = {}) {
  return {
    id: '63de4613',
    versionId: '7b3b4c1d',
    eventDate: '05-07-2024',
    artist: { mbid: MBID, name: 'Queen', sortName: 'Queen', url: 'https://www.setlist.fm/x' },
    venue: {
      id: '1',
      name: 'Wembley Stadium',
      city: { id: '2', name: 'Londres', country: { code: 'GB', name: 'Reino Unido' } },
    },
    tour: { name: 'The Works Tour' },
    sets: {
      set: [
        { song: [{ name: 'Intro', tape: true }, { name: 'Tie Your Mother Down' }] },
        { encore: 1, song: [{ name: 'Bohemian Rhapsody' }] },
        { encore: 2, song: [{ name: 'We Will Rock You' }] },
      ],
    },
    url: 'https://www.setlist.fm/setlist/queen/2024/wembley-63de4613.html',
    ...cambios,
  };
}

const busqueda = (...setlists: unknown[]) => ({ type: 'setlists', itemsPerPage: 20, page: 1, total: 42, setlist: setlists });

describe('aFechaSetlistfm', () => {
  it('pasa de YYYY-MM-DD a dd-MM-yyyy', () => {
    assert.equal(aFechaSetlistfm('2024-07-05'), '05-07-2024');
  });
});

describe('limpiarBusqueda', () => {
  it('limpia un setlist: campos, canciones y encores', () => {
    const r = limpiarBusqueda(busqueda(setlist()));
    assert.equal(r.total, 42);
    assert.equal(r.pagina, 1);
    assert.equal(r.setlists.length, 1);
    const s = r.setlists[0]!;
    assert.equal(s.id, '63de4613');
    assert.equal(s.fecha, '2024-07-05');
    assert.deepEqual(s.artista, { nombre: 'Queen', mbid: MBID });
    assert.equal(s.sala, 'Wembley Stadium');
    assert.equal(s.ciudad, 'Londres');
    assert.equal(s.pais, 'Reino Unido');
    assert.equal(s.gira, 'The Works Tour');
    assert.equal(s.url, 'https://www.setlist.fm/setlist/queen/2024/wembley-63de4613.html');
    assert.deepEqual(s.canciones, [
      { titulo: 'Tie Your Mother Down', enEncore: false },
      { titulo: 'Bohemian Rhapsody', enEncore: true },
      { titulo: 'We Will Rock You', enEncore: true },
    ]);
  });

  it('una respuesta vacía o no objeto da una búsqueda vacía', () => {
    const vacia = { setlists: [], total: 0, pagina: 0 };
    assert.deepEqual(limpiarBusqueda({}), vacia);
    assert.deepEqual(limpiarBusqueda(null), vacia);
  });

  it('descarta id, fecha o artista no válidos', () => {
    const r = limpiarBusqueda(
      busqueda(
        setlist({ id: 'XYZ' }),
        setlist({ eventDate: '2024-07-05' }),
        setlist({ eventDate: '31-02-2024' }),
        setlist({ artist: { mbid: MBID } }),
        setlist({ eventDate: '01-01-1900' }),
        setlist({ eventDate: '01-01-2101' }),
        setlist({ id: 'abcd1234' }),
      ),
    );
    assert.deepEqual(r.setlists.map((s) => s.id), ['abcd1234']);
  });

  it('acepta los años límite 1950 y 2100', () => {
    const r = limpiarBusqueda(busqueda(setlist({ eventDate: '01-01-1950' }), setlist({ eventDate: '31-12-2100' })));
    assert.deepEqual(r.setlists.map((s) => s.fecha), ['1950-01-01', '2100-12-31']);
  });

  it('mbid o url no válidos pasan a null', () => {
    const s = limpiarBusqueda(
      busqueda(setlist({ artist: { name: 'Queen', mbid: 'no-es-uuid' }, url: 'http://evil.example' })),
    ).setlists[0]!;
    assert.equal(s.artista.mbid, null);
    assert.equal(s.url, null);
  });

  it('un mbid válido en mayúsculas sale en minúsculas', () => {
    const s = limpiarBusqueda(busqueda(setlist({ artist: { name: 'Queen', mbid: MBID.toUpperCase() } }))).setlists[0]!;
    assert.equal(s.artista.mbid, MBID);
  });

  it('recorta los títulos a 300 y las canciones a 150', () => {
    const largo = limpiarBusqueda(busqueda(setlist({ sets: { set: [{ song: [{ name: 'x'.repeat(400) }] }] } })));
    assert.equal(largo.setlists[0]!.canciones[0]!.titulo.length, 300);
    const muchas = Array.from({ length: 200 }, (_, i) => ({ name: `Canción ${i}` }));
    const r = limpiarBusqueda(busqueda(setlist({ sets: { set: [{ song: muchas }] } })));
    assert.equal(r.setlists[0]!.canciones.length, MAX_CANCIONES);
  });

  it('como mucho 20 setlists', () => {
    const r = limpiarBusqueda(busqueda(...Array.from({ length: 30 }, () => setlist())));
    assert.equal(r.setlists.length, MAX_RESULTADOS);
  });

  it('un set sin song no rompe nada y los campos que faltan son null', () => {
    const s = limpiarBusqueda(busqueda(setlist({ sets: { set: [{ encore: 1 }, { song: [{ name: 'A' }] }] }, venue: {}, tour: null }))).setlists[0]!;
    assert.equal(s.canciones.length, 1);
    assert.equal(s.sala, null);
    assert.equal(s.ciudad, null);
    assert.equal(s.pais, null);
    assert.equal(s.gira, null);
  });

  it('total y pagina son enteros desde 0', () => {
    const r = limpiarBusqueda({ total: -3, page: 'x', setlist: [] });
    assert.equal(r.total, 0);
    assert.equal(r.pagina, 0);
  });
});
