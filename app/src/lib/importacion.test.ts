import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SetlistEncontrado } from './conciertos.ts';
import {
  aElementosLote,
  aInterpretacion,
  aLineasIa,
  combinar,
  elegirSetlist,
  emparejar,
  incluirIgnorada,
  marcarYaGuardados,
  resumen,
  separarPorClave,
  type EstadoItem,
  type ItemImportacion,
  type LineaIa,
} from './importacion.ts';
import { claveLinea, type LineaNota } from './nota.ts';

const HOY = '2026-12-05';

function linea(n: number, texto: string, anioBloque: number | null = 2026): LineaNota {
  const base = claveLinea(texto);
  return { n, texto, anioBloque, clave: anioBloque === null ? base : `${anioBloque}|${base}` };
}

function ia(n: number, parcial: Partial<LineaIa> = {}): LineaIa {
  return {
    n,
    tipo: 'concierto',
    nombre: 'Muse',
    dia: 12,
    mes: 6,
    anio: 2026,
    fui: true,
    acompanantes: [],
    comentario: null,
    ...parcial,
  };
}

function setlist(nombre: string, parcial: Partial<SetlistEncontrado> = {}): SetlistEncontrado {
  return {
    id: '63de4613',
    url: 'https://www.setlist.fm/setlist/muse/2026/x-63de4613.html',
    fecha: '2026-06-12',
    artista: { nombre, mbid: '9c9f1380-2516-4fc9-a3e6-f9f61941d090' },
    sala: 'WiZink Center',
    ciudad: 'Madrid',
    pais: 'Spain',
    gira: null,
    canciones: [{ titulo: 'Uprising', enEncore: false }],
    ...parcial,
  };
}

// ── aInterpretacion ──

test('aInterpretacion: concierto con fecha completa', () => {
  const r = aInterpretacion(ia(1, { acompanantes: ['Ana'], comentario: 'brutal' }), linea(1, '✅ Muse 12/06 (Ana) - brutal'));
  assert.deepEqual(r, {
    tipo: 'concierto',
    artista: 'Muse',
    fecha: '2026-06-12',
    fui: true,
    acompanantes: ['Ana'],
    comentario: 'brutal',
  });
});

test('aInterpretacion: ignorar, dudosa, sin día, sin año, sin nombre y festivales', () => {
  const l = linea(1, 'x');
  assert.deepEqual(aInterpretacion(ia(1, { tipo: 'ignorar' }), l), { tipo: 'ignorar' });
  assert.equal(aInterpretacion(ia(1, { tipo: 'dudosa' }), l)?.tipo, 'pendiente');
  assert.deepEqual(aInterpretacion(ia(1, { dia: null }), l), {
    tipo: 'pendiente',
    motivo: 'fecha_aproximada',
    artista: 'Muse',
    fecha: '2026-06-01',
    precision: 'mes',
  });
  assert.deepEqual(aInterpretacion(ia(1, { dia: null, mes: null }), l), {
    tipo: 'pendiente',
    motivo: 'fecha_aproximada',
    artista: 'Muse',
    fecha: '2026-01-01',
    precision: 'anio',
  });
  const sinAnio = aInterpretacion(ia(1, { anio: null }), l);
  assert.equal(sinAnio?.tipo === 'pendiente' && sinAnio.motivo, 'sin_fecha');
  const sinNombre = aInterpretacion(ia(1, { nombre: null }), l);
  assert.equal(sinNombre?.tipo === 'pendiente' && sinNombre.motivo, 'sin_artista');
  const sinNombreFestival = aInterpretacion(ia(1, { tipo: 'festival', nombre: null }), l);
  assert.equal(sinNombreFestival?.tipo === 'pendiente' && sinNombreFestival.motivo, 'sin_artista');
  assert.deepEqual(aInterpretacion(ia(1, { tipo: 'festival', nombre: 'Mad Cool', dia: null, mes: null }), l), {
    tipo: 'festival',
    nombre: 'Mad Cool',
    anio: 2026,
    fui: true,
    acompanantes: [],
    comentario: null,
  });
  const festivalSinAnio = aInterpretacion(ia(1, { tipo: 'festival', nombre: 'Mad Cool', anio: null }), l);
  assert.equal(festivalSinAnio?.tipo === 'pendiente' && festivalSinAnio.motivo, 'sin_fecha');
});

test('aInterpretacion: null si la entrada no casa (otra línea o fecha imposible)', () => {
  assert.equal(aInterpretacion(ia(2), linea(1, 'x')), null);
  assert.equal(aInterpretacion(ia(1, { dia: 31, mes: 2 }), linea(1, 'x')), null);
});

test('aLineasIa descarta lo que no tiene la forma', () => {
  assert.equal(aLineasIa(null), null);
  assert.equal(aLineasIa({ lineas: 'x' }), null);
  const r = aLineasIa({ lineas: [ia(1), { n: 2, tipo: 'otro' }, { ...ia(3), acompanantes: [1, 'Ana'] }] });
  assert.equal(r?.length, 2);
  assert.deepEqual(r?.[1].acompanantes, ['Ana']);
});

// ── combinar ──

test('combinar sin IA: todo por reglas', () => {
  const items = combinar([linea(1, '✅ Muse 12/06'), linea(2, 'Otro 08/01')], null, HOY);
  assert.deepEqual(items.map((i) => i.origen), ['reglas', 'reglas']);
  assert.equal(items[0].estado, 'sin_emparejar');
  assert.equal(items[0].incluir, true);
});

test('combinar: la IA omite la línea 2 y repite la 1', () => {
  const items = combinar(
    [linea(1, '✅ Muse 12/06'), linea(2, '✅ Otro 08/01')],
    [ia(1), ia(1, { nombre: 'Repetida' })],
    HOY,
  );
  assert.equal(items.length, 2);
  assert.equal(items[0].origen, 'ia');
  assert.equal(items[0].interpretacion.tipo === 'concierto' && items[0].interpretacion.artista, 'Muse');
  assert.equal(items[1].origen, 'reglas');
  assert.equal(items[1].linea.n, 2);
});

test('combinar: estados iniciales', () => {
  const lineas = [linea(1, 'Mad Cool'), linea(2, 'Futuro 20/12'), linea(3, 'Pasado 12/06'), linea(4, '??'), linea(5, 'Título')];
  const items = combinar(
    lineas,
    [
      ia(1, { tipo: 'festival', nombre: 'Mad Cool' }),
      ia(2, { nombre: 'Futuro', dia: 20, mes: 12, fui: false }),
      ia(3, { nombre: 'Pasado', fui: false }),
      ia(4, { tipo: 'dudosa' }),
      ia(5, { tipo: 'ignorar' }),
    ],
    HOY,
  );
  assert.deepEqual(
    items.map((i) => i.estado),
    ['festival', 'proximo', 'no_asistido', 'pendiente', 'ignorada'],
  );
  assert.deepEqual(items.map((i) => i.incluir), [true, true, true, true, false]);
});

// ── marcarYaGuardados ──

test('marcarYaGuardados por clave de línea y por artista y fecha', () => {
  const items = combinar([linea(1, '✅ Muse 12/06'), linea(2, '✅ Killers 13/06'), linea(3, '✅ Nuevo 14/06')], null, HOY);
  const r = marcarYaGuardados(items, {
    claves: new Set([items[0].linea.clave]),
    conciertos: [
      { artista: 'Otro artista', fecha: '2026-06-12' },
      { artista: 'The Killers', fecha: '2026-06-13' },
    ],
    festivales: [],
  });
  assert.deepEqual(r.map((i) => i.estado), ['ya_guardado', 'ya_guardado', 'sin_emparejar']);
  assert.deepEqual(r.map((i) => i.incluir), [false, false, true]);
});

test('marcarYaGuardados por nombre de festival y año', () => {
  const items = combinar([linea(1, 'Mad Cool')], [ia(1, { tipo: 'festival', nombre: 'Mad Cool' })], HOY);
  const r = marcarYaGuardados(items, { claves: new Set(), conciertos: [], festivales: [{ nombre: ' mad cool ', anio: 2026 }] });
  assert.equal(r[0].estado, 'ya_guardado');
});

// ── elegirSetlist ──

test('elegirSetlist: solo con un único resultado del mismo artista', () => {
  assert.equal(elegirSetlist('Muse', [setlist('Muse'), setlist('MUSE', { id: '1234abcd' })]), null);
  assert.equal(elegirSetlist('Muse', [setlist('Otro')]), null);
  assert.equal(elegirSetlist('Muse', []), null);
  assert.equal(elegirSetlist('Killers', [setlist('The Killers'), setlist('Otro')])?.artista.nombre, 'The Killers');
});

// ── emparejar ──

test('emparejar: para con un 429 y deja los restantes sin emparejar', async () => {
  const items = combinar([linea(1, '✅ Muse 12/06'), linea(2, '✅ Dos 13/06'), linea(3, '✅ Tres 14/06')], null, HOY);
  let llamadas = 0;
  const avances: [number, number][] = [];
  const r = await emparejar(
    items,
    async (artista) => {
      llamadas++;
      if (llamadas === 1) return [setlist(artista)];
      throw Object.assign(new Error('límite'), { estado: 429 });
    },
    (h, t) => avances.push([h, t]),
  );
  assert.equal(r.cortado, true);
  assert.equal(llamadas, 2);
  assert.deepEqual(r.items.map((i) => i.estado), ['emparejado', 'sin_emparejar', 'sin_emparejar']);
  assert.equal(r.items[0].setlist?.artista.nombre, 'Muse');
  assert.deepEqual(avances[0], [1, 3]);
});

test('emparejar: otro error deja ese item y sigue', async () => {
  const items = combinar([linea(1, '✅ Muse 12/06'), linea(2, '✅ Dos 13/06'), linea(3, 'Futuro 20/12')], null, HOY);
  let llamadas = 0;
  const r = await emparejar(
    items,
    async (artista) => {
      llamadas++;
      if (llamadas === 1) throw new Error('red');
      return [setlist(artista)];
    },
    () => {},
  );
  assert.equal(r.cortado, false);
  assert.equal(llamadas, 2);
  assert.deepEqual(r.items.map((i) => i.estado), ['sin_emparejar', 'emparejado', 'proximo']);
});

// ── aElementosLote ──

test('aElementosLote: estados, emparejado y excluidos', () => {
  const items = combinar(
    [linea(1, '✅ Muse 12/06 (Ana)'), linea(2, 'Pasado 12/06'), linea(3, 'Título'), linea(4, 'Futuro 20/12'), linea(5, 'Mad Cool'), linea(6, '?? raro')],
    [
      ia(1, { acompanantes: ['Ana'], comentario: 'brutal' }),
      ia(2, { nombre: 'Pasado', fui: false }),
      ia(3, { tipo: 'ignorar' }),
      ia(4, { nombre: 'Futuro', dia: 20, mes: 12, fui: false }),
      ia(5, { tipo: 'festival', nombre: 'Mad Cool' }),
      ia(6, { tipo: 'dudosa', nombre: null, dia: null, mes: null, anio: null }),
    ],
    HOY,
  );
  const el = aElementosLote(items) as Record<string, unknown>[];
  assert.equal(el.length, 5);
  assert.deepEqual(el[0], {
    tipo: 'concierto',
    linea_clave: items[0].linea.clave,
    artista: 'Muse',
    fecha: '2026-06-12',
    sala: null,
    ciudad: null,
    pais: null,
    setlistfm_id: null,
    setlistfm_url: null,
    artista_mbid: null,
    estado: 'asistido',
    emparejado: 'revisar',
    nota: 'brutal',
    acompanantes: ['Ana'],
    canciones: [],
  });
  assert.equal(el[1].estado, 'no_asistido');
  assert.equal(el[1].emparejado, 'no');
  assert.equal(el[2].emparejado, 'no');
  assert.equal(el[2].estado, 'asistido');
  assert.deepEqual(el[3], { tipo: 'festival', linea_clave: items[4].linea.clave, nombre: 'Mad Cool', anio: 2026, nota: null, acompanantes: [] });
  assert.deepEqual(el[4], {
    tipo: 'pendiente',
    linea_clave: items[5].linea.clave,
    texto: '?? raro',
    motivo: 'dudosa',
    artista: null,
    fecha: null,
    fecha_precision: null,
  });
});

test('aElementosLote: con setlist usa los datos de setlist.fm', () => {
  const [item] = combinar([linea(1, '✅ muse 12/06')], null, HOY);
  const emparejado: ItemImportacion = { ...item, estado: 'emparejado', setlist: setlist('Muse') };
  const [el] = aElementosLote([emparejado]) as Record<string, unknown>[];
  assert.equal(el.artista, 'Muse');
  assert.equal(el.emparejado, 'si');
  assert.equal(el.setlistfm_id, '63de4613');
  assert.equal(el.sala, 'WiZink Center');
  assert.deepEqual(el.canciones, [{ titulo: 'Uprising', en_encore: false }]);
});

test('aElementosLote recorta y limpia cada campo a los límites de las tablas', () => {
  const largo = (n: number) => 'x'.repeat(n);
  const [item] = combinar([linea(1, '✅ Muse 12/06')], null, HOY);
  const raro: ItemImportacion = {
    ...item,
    linea: { ...item.linea, clave: largo(400) },
    interpretacion: {
      tipo: 'concierto',
      artista: largo(250),
      fecha: '2026-06-12',
      fui: true,
      acompanantes: [...Array.from({ length: 40 }, (_, i) => `A${i}`), largo(100), '   '],
      comentario: `${largo(2500)}\u0000`,
    },
    estado: 'emparejado',
    setlist: setlist(largo(250), {
      url: 'http://malo.example/x',
      artista: { nombre: '😀'.repeat(250), mbid: 'no-uuid' },
      sala: largo(250),
      ciudad: largo(150),
      pais: largo(100),
      canciones: [
        ...Array.from({ length: 160 }, (_, i) => ({ titulo: `C${i}`, enEncore: false })),
      ],
    }),
  };
  const [el] = aElementosLote([raro]) as Record<string, unknown>[];
  assert.equal([...(el.artista as string)].length, 200);
  assert.ok(!(el.artista as string).includes('�'));
  assert.equal((el.linea_clave as string).length, 300);
  assert.equal((el.nota as string).length, 2000);
  assert.ok(!(el.nota as string).includes('\u0000'));
  assert.equal((el.acompanantes as string[]).length, 30);
  assert.ok((el.acompanantes as string[]).every((a) => a.length <= 80 && a.trim() !== ''));
  assert.equal(el.sala, largo(200));
  assert.equal(el.ciudad, largo(120));
  assert.equal(el.pais, largo(80));
  assert.equal(el.setlistfm_id, '63de4613');
  assert.equal(el.setlistfm_url, null);
  assert.equal(el.artista_mbid, null);
  assert.equal(el.emparejado, 'si');
  assert.equal((el.canciones as unknown[]).length, 150);

  // Con un id que no cumple el check: sin datos de setlist.fm y a revisar.
  const [sinId] = aElementosLote([{ ...raro, setlist: { ...raro.setlist!, id: 'NO-VALE' } }]) as Record<string, unknown>[];
  assert.equal(sinId.setlistfm_id, null);
  assert.equal(sinId.artista, largo(200));
  assert.equal(sinId.emparejado, 'revisar');
  assert.deepEqual(sinId.canciones, []);
});

test('aElementosLote: sin artista o con fecha fuera de rango pasa a pendiente', () => {
  const [item] = combinar([linea(1, '✅ Muse 12/06')], null, HOY);
  const sinArtista: ItemImportacion = {
    ...item,
    interpretacion: { tipo: 'concierto', artista: '   ', fecha: '2026-06-12', fui: true, acompanantes: [], comentario: null },
  };
  const fueraDeRango: ItemImportacion = {
    ...item,
    interpretacion: { tipo: 'concierto', artista: 'Muse', fecha: '1900-01-01', fui: true, acompanantes: [], comentario: null },
  };
  const [a, b] = aElementosLote([sinArtista, fueraDeRango]) as Record<string, unknown>[];
  assert.equal(a.tipo, 'pendiente');
  assert.equal(a.motivo, 'sin_artista');
  assert.equal(b.tipo, 'pendiente');
  assert.equal(b.motivo, 'sin_fecha');
  assert.equal(b.fecha, null);
});

// ── resumen ──

test('resumen cuenta cada estado', () => {
  const estados: EstadoItem[] = ['emparejado', 'sin_emparejar', 'proximo', 'no_asistido', 'festival', 'festival_no_asistido', 'pendiente', 'ya_guardado', 'ignorada'];
  const [base] = combinar([linea(1, '✅ Muse 12/06')], null, HOY);
  const items = estados.map((estado) => ({ ...base, estado }));
  assert.deepEqual(resumen(items), {
    total: 9,
    entendidas: 7,
    conciertos: 2,
    festivales: 1,
    proximos: 1,
    revisar: 2,
    noAsistidos: 2,
    yaGuardados: 1,
    ignoradas: 1,
    quitadas: 0,
  });
});

test('resumen: quitar una línea baja los recuentos y la cuenta como quitada', () => {
  const items = combinar([linea(1, '✅ Muse 12/06'), linea(2, '✅ Dos 13/06'), linea(3, '??')], null, HOY);
  const quitando = items.map((i, k) => (k === 0 ? { ...i, incluir: false } : i));
  const r = resumen(quitando);
  assert.equal(r.conciertos, 1);
  assert.equal(r.quitadas, 1);
  assert.equal(r.total, 3);
});

// ── festivales no asistidos, ignoradas y líneas conocidas ──

test('combinar: un festival con fui=false empieza fuera y se puede incluir', () => {
  const [item] = combinar([linea(1, 'Mad Cool 2027')], [ia(1, { tipo: 'festival', nombre: 'Mad Cool', anio: 2027, fui: false })], HOY);
  assert.equal(item.estado, 'festival_no_asistido');
  assert.equal(item.incluir, false);
  assert.deepEqual(aElementosLote([item]), []);
  assert.equal(aElementosLote([{ ...item, incluir: true }]).length, 1);
});

test('incluirIgnorada: pasa la línea a pendiente dudosa con su texto', () => {
  const [item] = combinar([linea(1, 'BarryB 14/02')], [ia(1, { tipo: 'ignorar' })], HOY);
  assert.equal(item.estado, 'ignorada');
  const nuevo = incluirIgnorada(item);
  assert.equal(nuevo.estado, 'pendiente');
  assert.equal(nuevo.incluir, true);
  const [el] = aElementosLote([nuevo]) as { tipo: string; motivo: string; texto: string }[];
  assert.equal(el.tipo, 'pendiente');
  assert.equal(el.motivo, 'dudosa');
  assert.equal(el.texto, 'BarryB 14/02');
  assert.equal(incluirIgnorada({ ...item, estado: 'pendiente' }).estado, 'pendiente');
});

test('separarPorClave: separa las líneas ya guardadas de las nuevas', () => {
  const lineas = [linea(1, 'A 01/01'), linea(2, 'B 02/01'), linea(3, 'C 03/01')];
  const r = separarPorClave(lineas, new Set([lineas[1].clave]));
  assert.deepEqual(r.conocidas.map((l) => l.n), [2]);
  assert.deepEqual(r.nuevas.map((l) => l.n), [1, 3]);
});

test('emparejar: tras 5 errores seguidos corta y cuenta los fallos', async () => {
  const lineas = Array.from({ length: 8 }, (_, k) => linea(k + 1, `✅ Grupo${k} 1${k}/06`));
  const items = combinar(lineas, null, HOY);
  let llamadas = 0;
  const r = await emparejar(
    items,
    async () => {
      llamadas++;
      throw new Error('502');
    },
    () => {},
  );
  assert.equal(r.cortado, true);
  assert.equal(r.motivo, 'errores');
  assert.equal(r.fallidas, 5);
  assert.equal(llamadas, 5);
  assert.equal(r.items.filter((i) => i.estado === 'sin_emparejar').length, 8);
});

test('emparejar: un acierto reinicia la racha de errores', async () => {
  const lineas = Array.from({ length: 12 }, (_, k) => linea(k + 1, `✅ Grupo${k} 1${k % 10}/06`));
  const items = combinar(lineas, null, HOY);
  let llamadas = 0;
  const r = await emparejar(
    items,
    async (artista) => {
      llamadas++;
      if (llamadas % 5 === 0) return [setlist(artista)];
      throw new Error('502');
    },
    () => {},
  );
  assert.equal(r.cortado, false);
  assert.equal(r.motivo, null);
  assert.equal(r.fallidas, 10);
  assert.equal(llamadas, 12);
});
