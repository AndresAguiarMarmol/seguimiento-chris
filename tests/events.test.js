const test = require('node:test');
const assert = require('node:assert/strict');
const events = require('../assets/js/events.js');

test('RF-8 y RNF-4: formatea fecha local sin desplazamiento UTC', () => {
  const localLateNight = new Date(2026, 4, 15, 23, 45, 0); // 15 mayo 2026 23:45 local
  assert.equal(events.formatLocalDate(localLateNight), '2026-05-15');
  assert.equal(events.formatLocalTime(localLateNight), '23:45');
});

test('RF-9: valida campos obligatorios y que hora fin sea posterior a hora inicio', () => {
  const missing = events.validateEventInput({ title: '  ', date: '', start: '10:00', end: '11:00' });
  assert.equal(missing.valid, false);
  assert.ok(missing.errors.length >= 2);

  const inverted = events.validateEventInput({ title: 'Visita', date: '2026-05-10', start: '18:00', end: '10:00' });
  assert.equal(inverted.valid, false);

  const ok = events.validateEventInput({ title: 'Visita', date: '2026-05-10', start: '10:00', end: '18:00', freq: 'none' });
  assert.equal(ok.valid, true);
});

test('RF-8: genera recurrencias diaria, semanal, quincenal y mensual con ajuste de día 31', () => {
  const daily = events.generateOccurrenceDates({ date: '2026-03-01', freq: 'daily', count: 3 });
  assert.deepEqual(daily, ['2026-03-01', '2026-03-02', '2026-03-03']);

  const biweekly = events.generateOccurrenceDates({ date: '2026-03-01', freq: 'biweekly', count: 3 });
  assert.deepEqual(biweekly, ['2026-03-01', '2026-03-15', '2026-03-29']);

  // 2026-03-02 es lunes (1), 2026-03-04 miércoles (3)
  const weekly = events.generateOccurrenceDates({ date: '2026-03-02', freq: 'weekly', count: 4, weeklyDays: [1, 3] });
  assert.deepEqual(weekly, ['2026-03-02', '2026-03-04', '2026-03-09', '2026-03-11']);

  // Fin de mes: 31 de enero -> 28 feb (2026 no bisiesto) -> 31 mar -> 30 abr
  const monthly = events.generateOccurrenceDates({ date: '2026-01-31', freq: 'monthly', count: 4 });
  assert.deepEqual(monthly, ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);

  // Año bisiesto 2028: 31 ene -> 29 feb
  const monthlyLeap = events.generateOccurrenceDates({ date: '2028-01-31', freq: 'monthly', count: 2 });
  assert.deepEqual(monthlyLeap, ['2028-01-31', '2028-02-29']);
});

test('RF-12 y RF-13: alterna rutinas, calcula progreso y registra auditoría local', () => {
  const now = new Date(2026, 4, 15, 14, 30, 0);
  const created = events.createEventsFromInput(
    { title: 'Visita Papá', cat: 'visita', date: '2026-05-15', start: '10:00', end: '18:00', freq: 'none' },
    now,
    1000
  );
  assert.equal(created.length, 1);
  assert.deepEqual(events.getRoutineProgress(created[0]), { done: 0, total: 6, percent: 0 });

  const step1 = events.toggleEventRoutine(created[0], 'dientes', 'Papá', now);
  const step2 = events.toggleEventRoutine(step1, 'comida', 'Papá', now);
  const step3 = events.updateEventDetail(step2, 'foodDetail', 'Fideos con pollo', 'Papá', now);

  assert.equal(step3.routines.dientes, true);
  assert.equal(step3.routines.comida, true);
  assert.equal(step3.foodDetail, 'Fideos con pollo');
  assert.equal(step3.updatedBy, 'Papá · 14:30');
  assert.deepEqual(events.getRoutineProgress(step3), { done: 2, total: 6, percent: 33 });
});

test('RF-11 y RF-14: filtra actividades por categoría/búsqueda y genera resumen WhatsApp', () => {
  const list = [
    {
      id: 1, title: 'Control Pediatra', cat: 'medico', date: '2026-05-16', start: '09:00', end: '10:00',
      routines: { dientes: true, comida: true, siesta: false, bano: false, tareas: false, meds: true },
      foodDetail: 'Avena', napDetail: '', notes: 'Llevar carnet'
    },
    {
      id: 2, title: 'Visita Marvin', cat: 'visita', date: '2026-05-15', start: '10:00', end: '18:00',
      routines: { dientes: false, comida: false, siesta: true, bano: false, tareas: false, meds: false },
      foodDetail: '', napDetail: '14:00 a 15:30', notes: ''
    }
  ];

  const sorted = events.sortEvents(list);
  assert.equal(sorted[0].id, 2);

  const byCat = events.filterEvents(sorted, { category: 'medico', query: '' });
  assert.equal(byCat.length, 1);
  assert.equal(byCat[0].id, 1);

  const byQuery = events.filterEvents(sorted, { category: 'all', query: 'carnet' });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].id, 1);

  const summary = events.formatWhatsAppSummary(sorted);
  assert.ok(summary.includes('Visita Marvin'));
  assert.ok(summary.includes('Control Pediatra'));
  assert.ok(summary.includes('Avena'));
  assert.ok(summary.includes('Llevar carnet'));
});

test('RF-37 y RF-38: acepta categorías personalizadas de calendario en creación y búsqueda', () => {
  const customCats = [
    { id: 'terapia', label: 'Terapia Ocupacional', color: 'purple' },
    { id: 'otro', label: 'Otro', color: 'slate' }
  ];
  const created = events.createEventsFromInput(
    { title: 'Sesión semanal', cat: 'terapia', date: '2026-12-21', start: '15:00', end: '16:00', freq: 'none' },
    new Date(2026, 11, 20, 13, 0, 0),
    500,
    customCats
  );
  assert.equal(created[0].cat, 'terapia');
  const found = events.filterEvents(created, { category: 'all', query: 'ocupacional', categories: customCats });
  assert.equal(found.length, 1);
});
