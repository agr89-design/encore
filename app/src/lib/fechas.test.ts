import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  anioDe,
  esProximo,
  fechaAproximadaValida,
  leerAnio,
  leerFechaAproximada,
  textoFecha,
  hoyLocal,
  leerFecha,
  diasEntre,
  estrellas,
  fechaCorta,
  partesFechaCorta,
  fechaLarga,
  mesDe,
  tamanoTitulo,
  textoValoracion,
} from './fechas.ts';

test('partesFechaCorta separa día y mes', () => {
  assert.deepEqual(partesFechaCorta('2025-09-12'), { dia: '12', mes: 'SEP' });
  assert.deepEqual(partesFechaCorta('2026-01-03'), { dia: '3', mes: 'ENE' });
});

test('fechaCorta', () => {
  assert.equal(fechaCorta('2025-09-12'), '12 SEP');
  assert.equal(fechaCorta('2025-01-01'), '1 ENE');
  assert.equal(fechaCorta('2025-12-31'), '31 DIC');
});

test('anioDe y mesDe', () => {
  assert.equal(anioDe('2025-12-31'), 2025);
  assert.equal(mesDe('2025-12-31'), 12);
  assert.equal(mesDe('2025-01-05'), 1);
});

test('diasEntre incluye ambos extremos y cruza meses y años', () => {
  assert.deepEqual(diasEntre('2026-07-09', '2026-07-11'), ['2026-07-09', '2026-07-10', '2026-07-11']);
  assert.deepEqual(diasEntre('2026-07-09', '2026-07-09'), ['2026-07-09']);
  assert.deepEqual(diasEntre('2025-12-31', '2026-01-01'), ['2025-12-31', '2026-01-01']);
  assert.deepEqual(diasEntre('2024-02-28', '2024-03-01'), ['2024-02-28', '2024-02-29', '2024-03-01']);
  assert.deepEqual(diasEntre('2026-07-11', '2026-07-09'), []);
});

test('fechaLarga', () => {
  assert.equal(fechaLarga('2025-09-12'), '12 de septiembre de 2025');
  assert.equal(fechaLarga('2025-01-01'), '1 de enero de 2025');
});

test('textoValoracion y estrellas', () => {
  assert.equal(textoValoracion(4), '4 de 5');
  assert.equal(textoValoracion(undefined), 'Sin valorar');
  assert.equal(estrellas(3), '★★★☆☆');
  assert.equal(estrellas(5), '★★★★★');
  assert.equal(estrellas(undefined), '');
});

test('tamanoTitulo', () => {
  assert.equal(tamanoTitulo('Jungle', 56), 56);
  assert.equal(tamanoTitulo('123456789012', 56), 56);
  const largo = tamanoTitulo('King Gizzard & The Lizard Wizard', 56);
  assert.ok(largo >= 56 * 0.55);
  assert.ok(largo < 56);
  assert.ok(Number.isInteger(largo));
  assert.equal(tamanoTitulo('x'.repeat(500), 56), Math.round(56 * 0.55));
  assert.equal(tamanoTitulo('x'.repeat(24), 56), 31);
});

test('estrellas no pasa de 5 ni baja de 0', () => {
  assert.equal(estrellas(7), '★★★★★');
  assert.equal(estrellas(-1), '☆☆☆☆☆');
  assert.equal(estrellas(4.5), '★★★★☆'); // la media estrella se dibuja en la fase 5
});

test('textoValoracion con medias estrellas', () => {
  assert.equal(textoValoracion(4.5), '4,5 de 5');
  assert.equal(textoValoracion(4), '4 de 5');
});

test('leerFecha acepta D/M/AAAA, DD/MM/AAAA y DD-MM-AAAA con espacios', () => {
  assert.equal(leerFecha('5/7/2024'), '2024-07-05');
  assert.equal(leerFecha(' 05-07-2024 '), '2024-07-05');
  assert.equal(leerFecha('05/07/2024'), '2024-07-05');
});

test('leerFecha devuelve null si la fecha no existe o el año está fuera de 1950–2100', () => {
  assert.equal(leerFecha('31/02/2025'), null);
  assert.equal(leerFecha('01/01/1949'), null);
  assert.equal(leerFecha('01/01/2101'), null);
  assert.equal(leerFecha('hoy'), null);
});

test('hoyLocal usa la fecha local, no la UTC', () => {
  assert.equal(hoyLocal(new Date(2026, 11, 5, 0, 30)), '2026-12-05');
});

test('esProximo incluye hoy', () => {
  assert.equal(esProximo('2026-12-05', '2026-12-05'), true);
  assert.equal(esProximo('2026-12-04', '2026-12-05'), false);
});

test('leerFechaAproximada admite día, mes y año', () => {
  assert.deepEqual(leerFechaAproximada('28/04/2023'), { fecha: '2023-04-28', precision: 'dia' });
  assert.deepEqual(leerFechaAproximada('4/2023'), { fecha: '2023-04-01', precision: 'mes' });
  assert.deepEqual(leerFechaAproximada('04/2023'), { fecha: '2023-04-01', precision: 'mes' });
  assert.deepEqual(leerFechaAproximada(' 04-2023 '), { fecha: '2023-04-01', precision: 'mes' });
  assert.deepEqual(leerFechaAproximada('2023'), { fecha: '2023-01-01', precision: 'anio' });
});

test('leerFechaAproximada rechaza lo inválido', () => {
  for (const t of ['29/02/2023', '13/2023', '0/2023', '1949', '2101', '12/1949', '23', '20233', 'abc', '', '4/23']) {
    assert.equal(leerFechaAproximada(t), null, t);
  }
});

test('leerAnio', () => {
  assert.equal(leerAnio('2023'), 2023);
  assert.equal(leerAnio(' 1950 '), 1950);
  assert.equal(leerAnio('2100'), 2100);
  assert.equal(leerAnio('1949'), null);
  assert.equal(leerAnio('2101'), null);
  assert.equal(leerAnio('23'), null);
  assert.equal(leerAnio('20x3'), null);
});

test('textoFecha y fechaLarga según la precisión', () => {
  assert.equal(textoFecha('2023-04-28'), '28 ABR 2023');
  assert.equal(textoFecha('2023-04-28', 'dia'), '28 ABR 2023');
  assert.equal(textoFecha('2023-04-01', 'mes'), 'ABR 2023');
  assert.equal(textoFecha('2023-01-01', 'anio'), '2023');
  assert.equal(fechaLarga('2023-04-28'), '28 de abril de 2023');
  assert.equal(fechaLarga('2023-04-01', 'mes'), 'abril de 2023');
  assert.equal(fechaLarga('2023-01-01', 'anio'), '2023');
});

test('partesFechaCorta con precisión', () => {
  assert.deepEqual(partesFechaCorta('2023-04-01', 'mes'), { dia: '—', mes: 'ABR' });
  assert.deepEqual(partesFechaCorta('2023-01-01', 'anio'), { dia: '—', mes: '' });
  assert.deepEqual(partesFechaCorta('2023-04-28', 'dia'), { dia: '28', mes: 'ABR' });
});

test('fechaAproximadaValida: las aproximadas no pueden ser futuras', () => {
  const hoy = '2026-12-05';
  assert.equal(fechaAproximadaValida('2027-03-10', 'dia', hoy), true);
  assert.equal(fechaAproximadaValida('2026-12-01', 'mes', hoy), true);
  assert.equal(fechaAproximadaValida('2026-01-01', 'anio', hoy), true);
  assert.equal(fechaAproximadaValida('2027-01-01', 'mes', hoy), false);
  assert.equal(fechaAproximadaValida('2027-01-01', 'anio', hoy), false);
});
