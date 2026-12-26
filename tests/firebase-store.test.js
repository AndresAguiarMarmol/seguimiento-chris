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

test('RF-52 y RF-54: extractRecoverableLocalData rescata y normaliza chris_cache_v1, chris_app_v1 (legacy) y backup sin duplicar', () => {
  const legacyV1 = {
    events: [
      { id: 50, title: 'Pediatra antiguo', cat: 'medico', date: '2026-12-10', start: '09:00', end: '10:00', routines: { dientes: true } }
    ],
    gastos: [
      { id: 90, who: 'Mamá', amount: 18500, date: '2026-12-11', desc: 'Farmacia', cat: 'Salud / Farmacia', img: '' }
    ]
  };
  const cacheV1 = {
    events: [
      { id: 50, title: 'Pediatra antiguo editado', cat: 'medico', date: '2026-12-10', start: '09:00', end: '10:00', updatedAt: '2026-12-20T10:00:00.000Z' },
      { id: 51, title: 'Visita nueva', cat: 'visita', date: '2026-12-21', start: '10:00', end: '18:00', updatedAt: '2026-12-21T10:00:00.000Z' }
    ],
    expenses: [
      { id: 91, who: 'Marvin', createdByEmail: 'mcardenasing@gmail.com', amount: 7000, date: '2026-12-21', desc: 'Colación', cat: 'Alimentación', img: '' }
    ],
    incidentsEncrypted: { version: 1, alg: 'AES-GCM-256', salt: 's', iv: 'i', ciphertext: 'abc' }
  };

  const recovered = fbStore.extractRecoverableLocalData(cacheV1, legacyV1, null, 'mariamaguiar23@gmail.com');
  assert.equal(recovered.events.length, 2);
  assert.equal(recovered.events.find((e) => e.id === 50).title, 'Pediatra antiguo editado');
  assert.equal(recovered.expenses.length, 2);
  assert.equal(recovered.expenses.find((g) => g.id === 90).createdByEmail, 'mariamaguiar23@gmail.com');
  assert.ok(recovered.incidentsEncrypted && recovered.incidentsEncrypted.ciphertext === 'abc');
});

test('RF-53 y RNF-12: mergeRemoteWithLocalRecovery nunca borra registros locales ante snapshot vacío y detecta faltantes', () => {
  const local = [
    { id: 1, title: 'Local 1', updatedAt: '2026-12-20T10:00:00.000Z' },
    { id: 2, title: 'Local 2', updatedAt: '2026-12-21T10:00:00.000Z' }
  ];
  const emptyRemote = [];
  const mergedEmpty = fbStore.mergeRemoteWithLocalRecovery(emptyRemote, local);
  assert.equal(mergedEmpty.length, 2);

  const missing = fbStore.findMissingForRemote(local, [{ id: 1, title: 'Remoto 1' }]);
  assert.equal(missing.length, 1);
  assert.equal(missing[0].id, 2);
});

test('RF-58: normalizeAttachmentDoc y funciones de adjuntos cifrados en FireDB cumplen esquema y tope 900 KB', () => {
  assert.equal(typeof fbStore.saveIncidentAttachment, 'function');
  assert.equal(typeof fbStore.getIncidentAttachment, 'function');
  assert.equal(typeof fbStore.deleteIncidentAttachment, 'function');

  const doc = fbStore.normalizeAttachmentDoc({
    version: 1,
    alg: 'AES-GCM-256',
    salt: 'c2FsdA==',
    iv: 'aXY=',
    ciphertext: 'Y2lwaGVy',
    extraUnknown: 'drop-me'
  });
  assert.deepEqual(Object.keys(doc).sort(), ['alg', 'ciphertext', 'iv', 'salt', 'updatedAt', 'version']);
  assert.equal('extraUnknown' in doc, false);
  assert.equal(fbStore.validateDocByteSize(doc).valid, true);
});
