const test = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../assets/js/auth.js');

test('RF-1: normaliza correos y autoriza únicamente a Mamá y Marvin', () => {
  assert.equal(auth.normalizeEmail('  MariaMAguiar23@GMAIL.com  '), 'mariamaguiar23@gmail.com');

  const mama = auth.getAuthorizedUser('  MARIAMAGUIAR23@gmail.com ');
  assert.ok(mama);
  assert.equal(mama.role, 'mama');
  assert.equal(mama.displayName, 'Mamá (Mariam)');
  assert.equal(mama.canSwitchView, true);

  const papa = auth.getAuthorizedUser('mcardenasing@gmail.com');
  assert.ok(papa);
  assert.equal(papa.role, 'papa');
  assert.equal(papa.canSwitchView, false);
});

test('RF-2: rechaza correos no autorizados o vacíos', () => {
  assert.equal(auth.getAuthorizedUser(''), null);
  assert.equal(auth.getAuthorizedUser(null), null);
  assert.equal(auth.getAuthorizedUser('intruso@gmail.com'), null);
  assert.equal(auth.getAuthorizedUser('mariamaguiar23@hotmail.com'), null);
});

test('RF-3: valida formato de PIN y genera/verifica hash PBKDF2 con sal', async () => {
  assert.equal(auth.validatePinFormat('123').valid, false);
  assert.equal(auth.validatePinFormat('abcd').valid, false);
  assert.equal(auth.validatePinFormat('1234').valid, true);
  assert.equal(auth.validatePinFormat('202699').valid, true);

  const record = await auth.hashPin('4829');
  assert.ok(record.hash && record.salt);
  assert.notEqual(record.hash, '4829');
  assert.equal(await auth.verifyPin('4829', record), true);
  assert.equal(await auth.verifyPin('0000', record), false);
});

test('RF-4 y RF-5: Mamá puede alternar a Vista Papá pero Marvin jamás puede acceder a Modo Mamá', () => {
  const mamaSession = auth.createSession('mariamaguiar23@gmail.com');
  assert.equal(mamaSession.role, 'mama');
  assert.equal(mamaSession.activeView, 'mama');
  assert.equal(auth.canSwitchToView(mamaSession, 'papa'), true);
  assert.equal(auth.canSwitchToView(mamaSession, 'mama'), true);

  const mamaInPapaView = auth.switchSessionView(mamaSession, 'papa');
  assert.equal(mamaInPapaView.role, 'mama');
  assert.equal(mamaInPapaView.activeView, 'papa');

  const papaSession = auth.createSession('mcardenasing@gmail.com');
  assert.equal(papaSession.role, 'papa');
  assert.equal(papaSession.activeView, 'papa');
  assert.equal(auth.canSwitchToView(papaSession, 'mama'), false);
  const attempted = auth.switchSessionView(papaSession, 'mama');
  assert.equal(attempted.activeView, 'papa');
});

test('RF-4, RF-5 y RF-21: matriz de permisos estricta según sesión y vista activa', () => {
  const mamaFull = auth.getPermissions(auth.createSession('mariamaguiar23@gmail.com'));
  assert.equal(mamaFull.canManageEvents, true);
  assert.equal(mamaFull.canExportCalendar, true);
  assert.equal(mamaFull.canEditRoutines, true);
  assert.equal(mamaFull.canCreateExpense, true);
  assert.equal(mamaFull.canSelectExpenseOwner, true);
  assert.equal(mamaFull.canEditAnyExpense, true);
  assert.equal(mamaFull.canExportExpenses, true);
  assert.equal(mamaFull.canAccessIncidents, true);
  assert.equal(mamaFull.canManageCategories, true);
  assert.equal(mamaFull.canResetPins, true);

  const mamaPreviewPapa = auth.getPermissions(
    auth.switchSessionView(auth.createSession('mariamaguiar23@gmail.com'), 'papa')
  );
  assert.equal(mamaPreviewPapa.canManageEvents, false);
  assert.equal(mamaPreviewPapa.canExportCalendar, false);
  assert.equal(mamaPreviewPapa.canEditRoutines, true);
  assert.equal(mamaPreviewPapa.canExportExpenses, true);
  assert.equal(mamaPreviewPapa.canAccessIncidents, false);
  assert.equal(mamaPreviewPapa.canManageCategories, false);

  const papaPerms = auth.getPermissions(auth.createSession('mcardenasing@gmail.com'));
  assert.equal(papaPerms.canManageEvents, false);
  assert.equal(papaPerms.canExportCalendar, false);
  assert.equal(papaPerms.canEditRoutines, true);
  assert.equal(papaPerms.canCreateExpense, true);
  assert.equal(papaPerms.canSelectExpenseOwner, false);
  assert.equal(papaPerms.canEditAnyExpense, false);
  assert.equal(papaPerms.canExportExpenses, true);
  assert.equal(papaPerms.canAccessIncidents, false);
  assert.equal(papaPerms.canManageCategories, false);
  assert.equal(papaPerms.canResetPins, false);
});
