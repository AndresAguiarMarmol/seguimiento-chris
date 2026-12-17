const test = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../assets/js/auth.js');
const incidents = require('../assets/js/incidents.js');

test('RF-21: bloquea totalmente el acceso a incidencias para Marvin y para Vista Papá', () => {
  const mamaSession = auth.createSession('mariamaguiar23@gmail.com');
  const mamaInPapa = auth.switchSessionView(mamaSession, 'papa');
  const papaSession = auth.createSession('mcardenasing@gmail.com');

  assert.equal(incidents.hasIncidentsAccess(mamaSession), true);
  assert.equal(incidents.hasIncidentsAccess(mamaInPapa), false);
  assert.equal(incidents.hasIncidentsAccess(papaSession), false);
  assert.equal(incidents.hasIncidentsAccess(null), false);

  assert.throws(() => {
    incidents.createIncident(
      { date: '2026-05-15', type: 'Retraso', title: 'Llegada tarde', notes: '30 min' },
      papaSession
    );
  }, /Acceso denegado/);

  assert.throws(() => {
    incidents.createIncident(
      { date: '2026-05-15', type: 'Retraso', title: 'Llegada tarde', notes: '30 min' },
      mamaInPapa
    );
  }, /Acceso denegado/);
});

test('RF-22: permite crear y filtrar incidencias exclusivamente en Modo Mamá', () => {
  const mamaSession = auth.createSession('mariamaguiar23@gmail.com');
  const now = new Date(2026, 4, 15, 18, 0, 0);

  const inc1 = incidents.createIncident(
    { date: '2026-05-15', type: 'Retraso', title: 'Entrega 40 min tarde', notes: 'Sin aviso previo' },
    mamaSession,
    now,
    1
  );
  const inc2 = incidents.createIncident(
    { date: '2026-05-10', type: 'Salud / Cuidado', title: 'No trajo remedio', notes: 'Olvidó jarabe' },
    mamaSession,
    now,
    2
  );

  assert.equal(inc1.title, 'Entrega 40 min tarde');
  assert.equal(incidents.filterIncidents([inc1, inc2], { type: 'Retraso' }).length, 1);
  assert.equal(incidents.filterIncidents([inc1, inc2], { query: 'jarabe' }).length, 1);
});

test('RF-23: cifra y descifra incidencias con AES-GCM y rechaza clave incorrecta', async () => {
  const sample = [
    { id: 1, date: '2026-05-15', type: 'Retraso', title: 'Dato confidencial', notes: 'Solo Mamá' }
  ];
  const payload = await incidents.encryptIncidents(sample, 'clave-privada-mama-2026');
  assert.equal(payload.version, 1);
  assert.ok(payload.iv && payload.salt && payload.ciphertext);
  assert.equal(JSON.stringify(payload).includes('Dato confidencial'), false);

  const decrypted = await incidents.decryptIncidents(payload, 'clave-privada-mama-2026');
  assert.deepEqual(decrypted, sample);

  await assert.rejects(async () => {
    await incidents.decryptIncidents(payload, 'clave-equivocada');
  }, /Clave privada incorrecta|Error al descifrar/);
});
