const test = require('node:test');
const assert = require('node:assert/strict');
const exporter = require('../assets/js/export.js');

test('RF-26: neutraliza fórmulas potencialmente peligrosas (anti CSV-Injection) y escapa comillas', () => {
  assert.equal(exporter.sanitizeCsvCell('=SUM(A1:A5)'), "'=SUM(A1:A5)");
  assert.equal(exporter.sanitizeCsvCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(exporter.sanitizeCsvCell('-10+20'), "'-10+20");
  assert.equal(exporter.sanitizeCsvCell('@HYPERLINK("x")'), "'@HYPERLINK(\"x\")");
  assert.equal(exporter.sanitizeCsvCell('Nota "especial"'), 'Nota "especial"');
  assert.equal(exporter.sanitizeCsvCell(15990), '15990');
});

test('RF-20 y RF-26: construye CSV con BOM UTF-8, separador ; y columnas completas', () => {
  const rows = exporter.buildExpensesRows([
    {
      date: '2026-05-15',
      who: 'Marvin',
      amount: 15990,
      desc: '=Supermercado "Lider"',
      cat: 'Alimentación',
      img: 'data:image/jpeg;base64,abc'
    }
  ]);
  const csv = exporter.buildCsvContent(rows);
  assert.equal(csv.startsWith('\uFEFF'), true);
  assert.ok(csv.includes('"\'=Supermercado ""Lider"""'));
  assert.ok(csv.includes('"15990"'));
  assert.ok(csv.includes('"Si"'));
});

test('RF-26: construye filas de calendario e incidencias', () => {
  const calRows = exporter.buildCalendarRows([
    {
      date: '2026-05-15',
      start: '10:00',
      end: '18:00',
      cat: 'visita',
      title: 'Visita Papá',
      routines: { dientes: true, comida: true, siesta: false, bano: false, tareas: false, meds: false },
      foodDetail: 'Arroz',
      napDetail: '',
      notes: 'Todo bien',
      updatedBy: 'Papá · 14:00'
    }
  ]);
  assert.equal(calRows.length, 2);
  assert.equal(calRows[1][5], 'Si');
  assert.equal(calRows[1][7], 'Arroz');

  const incRows = exporter.buildIncidentsRows([
    { date: '2026-05-15', type: 'Retraso', title: 'Tarde', notes: '30 minutos' }
  ]);
  assert.equal(incRows.length, 2);
  assert.equal(incRows[1][2], 'Tarde');
});

test('RF-38: buildCalendarRows usa nombres de categorías personalizadas al exportar CSV', () => {
  const rows = exporter.buildCalendarRows(
    [{ date: '2026-12-20', start: '10:00', end: '11:00', cat: 'terapia', title: 'Sesión', routines: {} }],
    [{ id: 'terapia', label: 'Terapia Ocupacional', color: 'purple' }]
  );
  assert.equal(rows[1][3], 'Terapia Ocupacional');
});

test('RF-60: buildIncidentsRows incluye columna de documento adjunto manteniendo compatibilidad con incidencias previas', () => {
  const rows = exporter.buildIncidentsRows([
    { date: '2026-12-20', type: 'Retraso', title: 'Sin doc', notes: 'Antigua' },
    {
      date: '2026-12-26',
      type: 'Salud / Cuidado',
      title: 'Con certificado',
      notes: 'Pediatra',
      attachment: { id: 'att-1', name: 'certificado.pdf', mime: 'application/pdf', kind: 'pdf', size: 12000 }
    }
  ]);
  assert.equal(rows[0][4], 'Documento adjunto');
  assert.equal(rows[1][4], 'No');
  assert.equal(rows[2][4], 'certificado.pdf');
});
