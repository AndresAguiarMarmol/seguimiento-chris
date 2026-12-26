(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChrisExport = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CATEGORY_LABELS = {
    visita: 'Visita Papá (Marvin)',
    colegio: 'Colegio / Jardín',
    medico: 'Médico / Salud',
    taller: 'Deporte / Taller',
    otro: 'Otro'
  };

  function sanitizeCsvCell(value) {
    if (value === null || value === undefined) return '';
    const str = String(value);
    if (/^[\t\r\n]*[=+\-@]/.test(str)) {
      return "'" + str;
    }
    return str;
  }

  function escapeCsvField(value) {
    const safe = sanitizeCsvCell(value).replace(/"/g, '""');
    return `"${safe}"`;
  }

  function buildCsvContent(rows, delimiter = ';') {
    const body = (rows || [])
      .map((row) => row.map((cell) => escapeCsvField(cell)).join(delimiter))
      .join('\r\n');
    return '\uFEFF' + body;
  }

  function buildCalendarRows(events, eventCategories = null) {
    const catMap = { ...CATEGORY_LABELS };
    if (Array.isArray(eventCategories)) {
      eventCategories.forEach((c) => {
        if (c && c.id) catMap[c.id] = c.label || c.id;
      });
    }
    const header = [
      'Fecha', 'Inicio', 'Fin', 'Categoría', 'Actividad',
      'Dientes', 'Comida', 'Qué comió', 'Siesta', 'Detalle siesta',
      'Baño', 'Tareas', 'Remedios', 'Notas', 'Última actualización'
    ];
    const body = (events || []).map((e) => {
      const r = e.routines || {};
      return [
        e.date || '',
        e.start || '',
        e.end || '',
        catMap[e.cat] || e.cat || '',
        e.title || '',
        r.dientes ? 'Si' : 'No',
        r.comida ? 'Si' : 'No',
        e.foodDetail || '',
        r.siesta ? 'Si' : 'No',
        e.napDetail || '',
        r.bano ? 'Si' : 'No',
        r.tareas ? 'Si' : 'No',
        r.meds ? 'Si' : 'No',
        e.notes || '',
        e.updatedBy || ''
      ];
    });
    return [header, ...body];
  }

  function buildExpensesRows(expenses) {
    const header = [
      'Fecha', 'Responsable', 'Monto (CLP)', 'Comercio / Descripción', 'Categoría', 'Tiene foto boleta'
    ];
    const body = (expenses || []).map((g) => [
      g.date || '',
      g.who || '',
      g.amount ?? 0,
      g.desc || '',
      g.cat || '',
      g.img ? 'Si' : 'No'
    ]);
    return [header, ...body];
  }

  function buildIncidentsRows(incidents) {
    const header = ['Fecha', 'Tipo', 'Incidencia', 'Notas detalladas', 'Documento adjunto'];
    const body = (incidents || []).map((i) => [
      i.date || '',
      i.type || '',
      i.title || '',
      i.notes || '',
      i.attachment && i.attachment.id ? (i.attachment.name || 'Si') : 'No'
    ]);
    return [header, ...body];
  }

  function triggerCsvDownload(filename, rows) {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
    const csv = buildCsvContent(rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return {
    sanitizeCsvCell,
    buildCsvContent,
    buildCalendarRows,
    buildExpensesRows,
    buildIncidentsRows,
    triggerCsvDownload
  };
});
