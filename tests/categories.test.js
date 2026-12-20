const test = require('node:test');
const assert = require('node:assert/strict');
const categories = require('../assets/js/categories.js');

test('RNF-7: normaliza y devuelve catálogos iniciales por defecto cuando no existen datos', () => {
  const data = categories.normalizeCategoriesData(null);
  assert.equal(data.events.length, 5);
  assert.equal(data.expenses.length, 6);
  assert.ok(data.events.some((c) => c.id === 'otro' && c.protected === true));
  assert.ok(data.expenses.some((c) => c.id === 'otro' && c.label === 'Otro' && c.protected === true));
});

test('RF-37 y RF-38: CRUD de categorías de Calendario valida duplicados con tildes/mayúsculas y edita color', () => {
  const base = categories.normalizeCategoriesData(null).events;

  const { list: afterCreate, created } = categories.createEventCategory(base, {
    label: 'Fútbol / Natación',
    color: 'purple'
  });
  assert.equal(created.label, 'Fútbol / Natación');
  assert.equal(created.color, 'purple');
  assert.ok(created.id);
  assert.equal(afterCreate.length, 6);

  // Rechaza duplicado variando acentos y mayúsculas
  assert.throws(() => {
    categories.createEventCategory(afterCreate, { label: '  futbol / natacion ', color: 'blue' });
  }, /Ya existe/);

  // Rechaza nombre vacío
  assert.throws(() => {
    categories.createEventCategory(afterCreate, { label: '   ', color: 'blue' });
  }, /nombre/i);

  // Edita nombre y color
  const { list: afterEdit, updated } = categories.updateEventCategory(afterCreate, created.id, {
    label: 'Deportes Acuáticos',
    color: 'green'
  });
  assert.equal(updated.label, 'Deportes Acuáticos');
  assert.equal(updated.color, 'green');
  assert.equal(afterEdit.find((c) => c.id === created.id).label, 'Deportes Acuáticos');
});

test('RF-39 y RF-40: eliminar categoría de Calendario reasigna eventos a "otro" y protege "otro"', () => {
  const base = categories.normalizeCategoriesData(null).events;
  const { list: withCustom, created } = categories.createEventCategory(base, {
    label: 'Terapia',
    color: 'amber'
  });

  assert.throws(() => {
    categories.deleteEventCategory(withCustom, 'otro', []);
  }, /Otro/i);

  const sampleEvents = [
    { id: 1, title: 'Sesión 1', cat: created.id, updatedAt: '2026-12-01T10:00:00.000Z' },
    { id: 2, title: 'Visita', cat: 'visita', updatedAt: '2026-12-01T10:00:00.000Z' }
  ];
  assert.equal(categories.countCategoryUsage('events', created, sampleEvents), 1);

  const res = categories.deleteEventCategory(withCustom, created.id, sampleEvents, new Date(2026, 11, 20, 13, 0, 0));
  assert.equal(res.list.some((c) => c.id === created.id), false);
  assert.equal(res.reassignedCount, 1);
  assert.equal(res.events.find((e) => e.id === 1).cat, 'otro');
  assert.equal(res.events.find((e) => e.id === 2).cat, 'visita');
});

test('RF-37, RF-38, RF-39 y RF-40: CRUD de categorías de Gastos actualiza en cascada y reasigna a "Otro"', () => {
  const base = categories.normalizeCategoriesData(null).expenses;
  const { list: withNew, created } = categories.createExpenseCategory(base, { label: 'Transporte / Uber' });
  assert.equal(created.label, 'Transporte / Uber');

  assert.throws(() => {
    categories.createExpenseCategory(withNew, { label: 'alimentacion' });
  }, /Ya existe/);

  const sampleExpenses = [
    { id: 10, desc: 'Viaje pediatra', cat: 'Transporte / Uber', amount: 8000, updatedAt: '2026-12-01T10:00:00.000Z' },
    { id: 11, desc: 'Fruta', cat: 'Alimentación', amount: 5000, updatedAt: '2026-12-01T10:00:00.000Z' }
  ];

  // Renombrar actualiza las boletas asociadas en cascada
  const edited = categories.updateExpenseCategory(
    withNew,
    created.id,
    { label: 'Movilización' },
    sampleExpenses,
    new Date(2026, 11, 20, 13, 5, 0)
  );
  assert.equal(edited.updatedCount, 1);
  assert.equal(edited.expenses.find((g) => g.id === 10).cat, 'Movilización');
  assert.equal(edited.expenses.find((g) => g.id === 11).cat, 'Alimentación');

  // Protege "Otro"
  assert.throws(() => {
    categories.deleteExpenseCategory(edited.list, 'otro', edited.expenses);
  }, /Otro/i);

  // Eliminar reasigna boletas a "Otro"
  const deleted = categories.deleteExpenseCategory(
    edited.list,
    created.id,
    edited.expenses,
    new Date(2026, 11, 20, 13, 10, 0)
  );
  assert.equal(deleted.reassignedCount, 1);
  assert.equal(deleted.expenses.find((g) => g.id === 10).cat, 'Otro');
  assert.equal(deleted.list.some((c) => c.id === created.id), false);
});
