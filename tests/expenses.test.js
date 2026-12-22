const test = require('node:test');
const assert = require('node:assert/strict');
const auth = require('../assets/js/auth.js');
const expenses = require('../assets/js/expenses.js');

test('RF-15: formatea montos CLP y calcula totales por responsable y balance', () => {
  assert.equal(expenses.formatCLP(15990), '$15.990');
  assert.equal(expenses.formatCLP(0), '$0');

  const stats = expenses.computeExpenseStats([
    { id: 1, who: 'Mamá', amount: 30000 },
    { id: 2, who: 'Marvin', amount: 12000 },
    { id: 3, who: 'Mamá', amount: 8000 }
  ]);
  assert.equal(stats.total, 50000);
  assert.equal(stats.mama, 38000);
  assert.equal(stats.marvin, 12000);
  assert.equal(stats.diff, 26000);
  assert.equal(stats.leader, 'Mamá');
});

test('RF-16: valida monto positivo y descripción obligatoria', () => {
  assert.equal(expenses.validateExpenseInput({ amount: 0, desc: 'Farmacia', date: '2026-05-10' }).valid, false);
  assert.equal(expenses.validateExpenseInput({ amount: -500, desc: 'Farmacia', date: '2026-05-10' }).valid, false);
  assert.equal(expenses.validateExpenseInput({ amount: 5000, desc: '  ', date: '2026-05-10' }).valid, false);
  assert.equal(expenses.validateExpenseInput({ amount: 15990, desc: 'Lider', date: '2026-05-10', who: 'Marvin', cat: 'Alimentación' }).valid, true);
});

test('RF-17 y RF-18: Marvin solo edita/elimina sus propias boletas; Mamá gestiona todas', () => {
  const mamaSession = auth.createSession('mariamaguiar23@gmail.com');
  const papaSession = auth.createSession('mcardenasing@gmail.com');
  const now = new Date(2026, 4, 15, 12, 0, 0);

  const mamaExpense = expenses.createExpense(
    { amount: 25000, desc: 'Pediatra', date: '2026-05-15', who: 'Mamá', cat: 'Salud / Farmacia' },
    mamaSession,
    now,
    1
  );
  // Aunque Marvin pase who='Mamá', el sistema fija who='Marvin'
  const marvinExpense = expenses.createExpense(
    { amount: 12990, desc: 'Fruta', date: '2026-05-15', who: 'Mamá', cat: 'Alimentación' },
    papaSession,
    now,
    2
  );

  assert.equal(marvinExpense.who, 'Marvin');
  assert.equal(marvinExpense.createdByEmail, 'mcardenasing@gmail.com');

  assert.equal(expenses.canModifyExpense(papaSession, marvinExpense), true);
  assert.equal(expenses.canModifyExpense(papaSession, mamaExpense), false);

  assert.equal(expenses.canModifyExpense(mamaSession, mamaExpense), true);
  assert.equal(expenses.canModifyExpense(mamaSession, marvinExpense), true);
});

test('RF-19: filtra boletas por responsable, categoría, mes y búsqueda de texto', () => {
  const items = [
    { id: 1, who: 'Mamá', amount: 15000, date: '2026-05-02', desc: 'Farmacia Cruz Verde', cat: 'Salud / Farmacia' },
    { id: 2, who: 'Marvin', amount: 8500, date: '2026-05-10', desc: 'Colación supermercado', cat: 'Alimentación' },
    { id: 3, who: 'Marvin', amount: 22000, date: '2026-04-20', desc: 'Zapatillas', cat: 'Ropa / Calzado' }
  ];

  assert.equal(expenses.filterExpenses(items, { who: 'Marvin' }).length, 2);
  assert.equal(expenses.filterExpenses(items, { month: '2026-05' }).length, 2);
  assert.equal(expenses.filterExpenses(items, { cat: 'Salud / Farmacia' }).length, 1);
  assert.equal(expenses.filterExpenses(items, { query: 'colacion' }).length, 1);
});

test('RF-37: createExpense acepta categorías personalizadas activas del catálogo', () => {
  const mamaSession = auth.createSession('mariamaguiar23@gmail.com');
  const customCats = ['Alimentación', 'Transporte / Uber', 'Otro'];
  const exp = expenses.createExpense(
    { amount: 9500, desc: 'Uber clínica', date: '2026-12-20', who: 'Mamá', cat: 'Transporte / Uber' },
    mamaSession,
    new Date(2026, 11, 20, 13, 0, 0),
    99,
    customCats
  );
  assert.equal(exp.cat, 'Transporte / Uber');
});

test('RF-43 y RF-44: validateReceiptFile valida imágenes y rechaza tipos inválidos o archivos > 15 MB', () => {
  assert.equal(
    expenses.validateReceiptFile({ name: 'boleta.jpg', type: 'image/jpeg', size: 120000 }).valid,
    true
  );
  assert.equal(
    expenses.validateReceiptFile({ name: 'captura.png', type: 'image/png', size: 2 * 1024 * 1024 }).valid,
    true
  );
  // Tolerancia si el navegador móvil omite type MIME pero la extensión es de imagen
  assert.equal(
    expenses.validateReceiptFile({ name: 'IMG_2026.webp', type: '', size: 500000 }).valid,
    true
  );

  const badType = expenses.validateReceiptFile({ name: 'boleta.pdf', type: 'application/pdf', size: 50000 });
  assert.equal(badType.valid, false);
  assert.match(badType.error, /imagen/i);

  const tooBig = expenses.validateReceiptFile({ name: 'foto.jpg', type: 'image/jpeg', size: 16 * 1024 * 1024 });
  assert.equal(tooBig.valid, false);
  assert.match(tooBig.error, /15 MB/i);

  assert.equal(expenses.validateReceiptFile(null).valid, false);
});
