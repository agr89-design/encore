import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  aConcierto,
  aSetlistsEncontrados,
  mensajeAlGuardar,
  nuevoAMano,
  nuevoDesdeSetlist,
  separarPorFecha,
  type FilaConciertoBD,
  type SetlistEncontrado,
} from './conciertos.ts';

const setlist: SetlistEncontrado = {
  id: 'abc123',
  url: 'https://www.setlist.fm/setlist/x/abc123.html',
  fecha: '2026-06-01',
  artista: { nombre: 'Muse', mbid: '9c9f1380-2516-4fc9-a3e6-f9f61941d090' },
  sala: 'Wizink',
  ciudad: 'Madrid',
  pais: 'España',
  gira: null,
  canciones: [
    { titulo: 'Uno', enEncore: false },
    { titulo: 'Dos', enEncore: true },
  ],
};

test('nuevoDesdeSetlist copia los datos de setlist.fm y separa acompañantes', () => {
  const n = nuevoDesdeSetlist(setlist, 'Laura/Pablo');
  assert.deepEqual(n.concierto, {
    artista: 'Muse',
    fecha: '2026-06-01',
    sala: 'Wizink',
    ciudad: 'Madrid',
    pais: 'España',
    setlistfm_id: 'abc123',
    setlistfm_url: 'https://www.setlist.fm/setlist/x/abc123.html',
    artista_mbid: '9c9f1380-2516-4fc9-a3e6-f9f61941d090',
  });
  assert.deepEqual(n.canciones, [
    { titulo: 'Uno', en_encore: false },
    { titulo: 'Dos', en_encore: true },
  ]);
  assert.deepEqual(n.acompanantes, ['Laura', 'Pablo']);
});

test('nuevoAMano deja vacío como null y sin datos de setlist.fm', () => {
  const n = nuevoAMano({ artista: ' Muse ', fecha: '2026-06-01', sala: '  ', ciudad: 'Madrid', pais: '' }, '');
  assert.equal(n.concierto.artista, 'Muse');
  assert.equal(n.concierto.sala, null);
  assert.equal(n.concierto.ciudad, 'Madrid');
  assert.equal(n.concierto.pais, null);
  assert.equal(n.concierto.setlistfm_id, null);
  assert.equal(n.concierto.setlistfm_url, null);
  assert.equal(n.concierto.artista_mbid, null);
  assert.deepEqual(n.canciones, []);
  assert.deepEqual(n.acompanantes, []);
});

const fila = (o: Partial<FilaConciertoBD> = {}): FilaConciertoBD => ({
  id: 'c1',
  artista: 'Muse',
  fecha: '2026-06-01',
  sala: null,
  ciudad: null,
  pais: null,
  estado: 'asistido',
  valoracion: null,
  nota: null,
  favorito: false,
  festival_id: null,
  emparejado: 'si',
  setlistfm_url: null,
  canciones: [],
  concierto_acompanantes: [],
  ...o,
});

test('aConcierto ordena las canciones por posición y normaliza nulos', () => {
  const c = aConcierto(
    fila({
      canciones: [
        { posicion: 2, titulo: 'B', en_encore: true, favorita: false },
        { posicion: 1, titulo: 'A', en_encore: false, favorita: true },
      ],
      concierto_acompanantes: [{ acompanantes: { nombre: 'Laura' } }, { acompanantes: null }],
    }),
  );
  assert.deepEqual(c.setlist.map((s) => s.titulo), ['A', 'B']);
  assert.equal(c.setlist[0].favorita, true);
  assert.equal(c.setlist[1].enEncore, true);
  assert.equal(c.sala, '');
  assert.equal(c.ciudad, '');
  assert.equal(c.pais, '');
  assert.equal(c.valoracion, undefined);
  assert.equal(c.nota, undefined);
  assert.equal(c.festivalId, undefined);
  assert.deepEqual(c.acompanantes, ['Laura']);
  assert.equal(c.noAsistido, false);
});

test('aConcierto redondea la valoración a 1–5 y marca no asistido', () => {
  assert.equal(aConcierto(fila({ valoracion: 4.5 })).valoracion, 5);
  assert.equal(aConcierto(fila({ valoracion: 0.5 })).valoracion, 1);
  assert.equal(aConcierto(fila({ estado: 'no_asistido' })).noAsistido, true);
});

test('separarPorFecha reparte historia y próximos; los no asistidos no salen', () => {
  const base = aConcierto(fila());
  const cs = [
    { ...base, id: 'hoy', artista: 'Hoy', fecha: '2026-12-05' },
    { ...base, id: 'ayer', artista: 'Ayer', fecha: '2026-12-04' },
    { ...base, id: 'no', fecha: '2027-01-01', noAsistido: true },
  ];
  const { historia, proximos } = separarPorFecha(cs, '2026-12-05');
  assert.deepEqual(historia.map((c) => c.id), ['ayer']);
  assert.deepEqual(proximos.map((p) => [p.id, p.titulo]), [['hoy', 'Hoy']]);
});

test('mensajeAlGuardar distingue duplicados', () => {
  assert.equal(mensajeAlGuardar({ code: '23505' }), 'Ya tienes este concierto.');
  assert.equal(mensajeAlGuardar({ code: 'x' }), 'No se ha podido guardar. Inténtalo otra vez.');
  assert.equal(mensajeAlGuardar(null), 'No se ha podido guardar. Inténtalo otra vez.');
});

test('mensajeAlGuardar traduce la fecha aproximada futura y deja el genérico en otros 22023', () => {
  assert.equal(
    mensajeAlGuardar({ code: '22023', message: 'Una fecha aproximada no puede ser futura.' }),
    'Una fecha aproximada no puede ser futura.',
  );
  assert.equal(mensajeAlGuardar({ code: '22023', message: 'Demasiados conciertos' }), 'No se ha podido guardar. Inténtalo otra vez.');
  assert.equal(mensajeAlGuardar({ code: '22023' }), 'No se ha podido guardar. Inténtalo otra vez.');
});

test('aSetlistsEncontrados descarta lo inválido', () => {
  const { id: _id, ...sinId } = setlist;
  assert.deepEqual(aSetlistsEncontrados([sinId, setlist, 5, null]), [setlist]);
  assert.deepEqual(aSetlistsEncontrados('x'), []);
  assert.deepEqual(aSetlistsEncontrados([{ ...setlist, fecha: '2026-13-40' }]), []);
});

test('nuevoAMano envía fecha_precision', () => {
  const dia = nuevoAMano({ artista: 'Muse', fecha: '2023-04-28', sala: '', ciudad: '', pais: '' }, '');
  assert.equal(dia.concierto.fecha_precision, 'dia');
  const mes = nuevoAMano({ artista: 'Muse', fecha: '2023-04-01', fechaPrecision: 'mes', sala: '', ciudad: '', pais: '' }, '');
  assert.equal(mes.concierto.fecha_precision, 'mes');
  assert.equal(mes.concierto.fecha, '2023-04-01');
});

test('aConcierto pasa artista_mbid a artistaMbid', () => {
  const m = '9c9f1380-2516-4fc9-a3e6-f9f61941d090';
  assert.equal(aConcierto(fila({ artista_mbid: m })).artistaMbid, m);
  assert.equal(aConcierto(fila({ artista_mbid: null })).artistaMbid, undefined);
  assert.equal(aConcierto(fila()).artistaMbid, undefined);
});

test('aConcierto pasa la precisión solo si no es día', () => {
  assert.equal(aConcierto(fila({ fecha_precision: 'anio' })).fechaPrecision, 'anio');
  assert.equal(aConcierto(fila({ fecha_precision: 'mes' })).fechaPrecision, 'mes');
  assert.equal(aConcierto(fila({ fecha_precision: 'dia' })).fechaPrecision, undefined);
  assert.equal(aConcierto(fila()).fechaPrecision, undefined);
});

test('separarPorFecha manda un aproximado de este año a la historia', () => {
  const base = aConcierto(fila());
  const cs = [
    { ...base, id: 'anio', fecha: '2026-12-31', fechaPrecision: 'anio' as const },
    { ...base, id: 'mes', fecha: '2026-12-05', fechaPrecision: 'mes' as const },
  ];
  const { historia, proximos } = separarPorFecha(cs, '2026-12-05');
  assert.deepEqual(historia.map((c) => c.id), ['anio', 'mes']);
  assert.deepEqual(proximos, []);
});
