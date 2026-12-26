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

test('RF-57: validateDocumentFile admite imágenes (<=15 MB) y PDF (<=500 KB), y rechaza formatos o tamaños inválidos', () => {
  assert.deepEqual(
    incidents.validateDocumentFile({ name: 'certificado.jpg', type: 'image/jpeg', size: 1024 * 500 }),
    { valid: true, kind: 'image' }
  );
  assert.deepEqual(
    incidents.validateDocumentFile({ name: 'captura.PNG', type: '', size: 1024 * 200 }),
    { valid: true, kind: 'image' }
  );
  assert.deepEqual(
    incidents.validateDocumentFile({ name: 'receta.pdf', type: 'application/pdf', size: 400 * 1024 }),
    { valid: true, kind: 'pdf' }
  );
  assert.deepEqual(
    incidents.validateDocumentFile({ name: 'informe.PDF', type: '', size: 120 * 1024 }),
    { valid: true, kind: 'pdf' }
  );

  const bigImg = incidents.validateDocumentFile({ name: 'foto.jpg', type: 'image/jpeg', size: 16 * 1024 * 1024 });
  assert.equal(bigImg.valid, false);
  assert.match(bigImg.error, /15 MB/i);

  const bigPdf = incidents.validateDocumentFile({ name: 'largo.pdf', type: 'application/pdf', size: 600 * 1024 });
  assert.equal(bigPdf.valid, false);
  assert.match(bigPdf.error, /500 KB/i);

  const badFormat = incidents.validateDocumentFile({ name: 'archivo.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: 20000 });
  assert.equal(badFormat.valid, false);
  assert.match(badFormat.error, /formato|imagen|PDF/i);

  const missing = incidents.validateDocumentFile(null);
  assert.equal(missing.valid, false);
});

test('RF-58 y RF-60: createIncident normaliza attachment opcional y encryptAttachment/decryptAttachment protegen documentos con AES-GCM', async () => {
  const mamaSession = auth.createSession('mariamaguiar23@gmail.com');
  const now = new Date(2026, 11, 26, 19, 0, 0);

  const attId = incidents.generateAttachmentId(now.getTime());
  assert.match(attId, /^att-[a-z0-9-]+$/i);

  const withDoc = incidents.createIncident(
    {
      date: '2026-12-26',
      type: 'Salud / Cuidado',
      title: 'Certificado pediatra',
      notes: 'Reposo 48h',
      attachment: {
        id: attId,
        name: 'certificado.pdf',
        mime: 'application/pdf',
        kind: 'pdf',
        size: 120400,
        extraSecret: 'ignorar'
      }
    },
    mamaSession,
    now,
    777
  );

  assert.equal(withDoc.attachment.id, attId);
  assert.equal(withDoc.attachment.kind, 'pdf');
  assert.equal('extraSecret' in withDoc.attachment, false);

  const withoutDoc = incidents.createIncident(
    { date: '2026-12-26', type: 'Retraso', title: 'Sin adjunto', notes: '' },
    mamaSession,
    now,
    778
  );
  assert.equal(withoutDoc.attachment, null);

  const rawDoc = {
    name: 'certificado.pdf',
    mime: 'application/pdf',
    kind: 'pdf',
    dataUrl: 'data:application/pdf;base64,JVBERi0xLjQKJcOkw7zDtsOf'
  };
  const encrypted = await incidents.encryptAttachment(rawDoc, 'clave-privada-mama-2026');
  assert.equal(encrypted.version, 1);
  assert.equal(encrypted.alg, 'AES-GCM-256');
  assert.ok(encrypted.salt && encrypted.iv && encrypted.ciphertext);
  assert.equal(JSON.stringify(encrypted).includes('certificado.pdf'), false);

  const decrypted = await incidents.decryptAttachment(encrypted, 'clave-privada-mama-2026');
  assert.deepEqual(decrypted, rawDoc);

  await assert.rejects(async () => {
    await incidents.decryptAttachment(encrypted, 'otra-clave');
  }, /Clave privada incorrecta|descifrar/);

  await assert.rejects(async () => {
    await incidents.encryptAttachment({ ...rawDoc, dataUrl: 'javascript:alert(1)' }, 'clave-privada-mama-2026');
  }, /válido|formato/i);
});
