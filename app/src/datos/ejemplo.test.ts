import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONCIERTOS, FESTIVALES, PROXIMOS, HOY, LINEAS_SIN_EMPAREJAR, buscarConcierto, buscarFestival } from './ejemplo.ts';

test('ids únicos', () => {
  for (const lista of [CONCIERTOS, FESTIVALES, PROXIMOS]) {
    const ids = lista.map((x) => x.id);
    assert.equal(new Set(ids).size, ids.length);
  }
});

test('todo festivalId existe y la fecha cae dentro del festival', () => {
  for (const c of CONCIERTOS) {
    if (!c.festivalId) continue;
    const f = FESTIVALES.find((x) => x.id === c.festivalId);
    assert.ok(f, `festival ${c.festivalId} de ${c.id}`);
    assert.ok(f.inicio && f.fin, `festival ${f.id} sin días`);
    assert.ok(c.fecha >= f.inicio && c.fecha <= f.fin, `${c.id} fuera de ${f.id}`);
  }
});

test('cada festival tiene entre 2 y 4 conciertos', () => {
  for (const f of FESTIVALES) {
    const n = CONCIERTOS.filter((c) => c.festivalId === f.id).length;
    assert.ok(n >= 2 && n <= 4, `${f.id}: ${n}`);
  }
});

test('próximos posteriores a HOY y conciertos pasados no', () => {
  assert.equal(HOY, '2026-12-05');
  assert.ok(PROXIMOS.length >= 2);
  for (const p of PROXIMOS) assert.ok(p.fecha > HOY);
  for (const c of CONCIERTOS) assert.ok(c.fecha <= HOY);
});

test('sin conciertos en 2020 y con rango 2018–2026', () => {
  const anios = CONCIERTOS.map((c) => Number(c.fecha.slice(0, 4)));
  assert.ok(!anios.includes(2020));
  assert.equal(Math.min(...anios), 2018);
  assert.equal(Math.max(...anios), 2026);
});

test('casos límite: concierto vacío y nombre largo', () => {
  assert.ok(CONCIERTOS.some((c) => c.valoracion === undefined && !c.nota && c.setlist.length === 0));
  assert.ok(CONCIERTOS.some((c) => c.artista.length > 30));
});

test('Limp Bizkit sin «Yellow» y con encore', () => {
  const lb = CONCIERTOS.find((c) => c.artista === 'Limp Bizkit');
  assert.ok(lb);
  assert.ok(!lb.setlist.some((s) => /yellow/i.test(s.titulo)));
  assert.ok(lb.setlist.some((s) => s.enEncore));
});

test('buscadores y constantes', () => {
  assert.equal(buscarConcierto(CONCIERTOS[0].id), CONCIERTOS[0]);
  assert.equal(buscarConcierto('nope'), undefined);
  assert.equal(buscarFestival(FESTIVALES[0].id), FESTIVALES[0]);
  assert.equal(LINEAS_SIN_EMPAREJAR, 2);
});
