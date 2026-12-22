const test = require('node:test');
const assert = require('node:assert/strict');
const fbStore = require('../assets/js/firebase-store.js');

test('RF-47: valida configuración Firebase Web y detecta configuración incompleta', () => {
  assert.equal(fbStore.hasFirebaseConfig(null), false);
  assert.equal(fbStore.hasFirebaseConfig({ projectId: 'x' }), false);
  assert.equal(
    fbStore.hasFirebaseConfig({
      projectId: 'seguimiento-chris-app',
      apiKey: 'AIzaTest',
      authDomain: 'seguimiento-chris-app.firebaseapp.com',
      appId: '1:123:web:abc'
    }),
    true
  );
});

test('RF-48: normaliza documentos de actividad y boleta para cumplir exactamente el esquema de firestore.rules', () => {
  const ev = fbStore.normalizeEventDoc({
    id: 101,
    title: 'Visita Papá',
    cat: 'visita',
    date: '2026-12-22',
    start: '10:00',
    end: '18:00',
    routines: { dientes: true, comida: 1 },
    foodDetail: 'Pasta',
    extraUnknownField: 'debe-eliminarse'
  });
  assert.equal(ev.id, 101);
  assert.equal(ev.routines.dientes, true);
  assert.equal(ev.routines.comida, true);
  assert.equal(ev.routines.siesta, false);
  assert.equal('extraUnknownField' in ev, false);

  const exp = fbStore.normalizeExpenseDoc({
    id: 202,
    who: 'Marvin',
    createdByEmail: 'MCARDENASING@GMAIL.COM',
    amount: '15990',
    date: '2026-12-22',
    desc: 'Supermercado',
    cat: 'Alimentación',
    img: '',
    extraField: 'drop'
  });
  assert.equal(exp.id, 202);
  assert.equal(exp.amount, 15990);
  assert.equal(exp.createdByEmail, 'mcardenasing@gmail.com');
  assert.equal('extraField' in exp, false);
});

test('RF-49: buildMarvinRoutinePatch limita la actualización estrictamente a campos de rutinas y cuidado', () => {
  const patch = fbStore.buildMarvinRoutinePatch({
    id: 1,
    title: 'No debe incluirse',
    date: '2026-12-22',
    routines: { dientes: true, comida: false, siesta: true, bano: false, tareas: false, meds: false },
    foodDetail: 'Arroz',
    napDetail: '14:00-15:00',
    notes: 'Tranquilo',
    updatedBy: 'Papá · 15:10',
    updatedAt: '2026-12-22T18:10:00.000Z'
  });
  assert.deepEqual(Object.keys(patch).sort(), [
    'foodDetail',
    'napDetail',
    'notes',
    'routines',
    'updatedAt',
    'updatedBy'
  ]);
  assert.equal('title' in patch, false);
  assert.equal('date' in patch, false);
});

test('RF-48: validateDocByteSize rechaza documentos mayores a 900 KB para respetar límite de Firestore', () => {
  assert.equal(fbStore.validateDocByteSize({ desc: 'ok', img: '' }).valid, true);
  const huge = { desc: 'boleta', img: 'x'.repeat(920 * 1024) };
  const check = fbStore.validateDocByteSize(huge);
  assert.equal(check.valid, false);
  assert.match(check.error, /900 KB|tamaño/i);
});
