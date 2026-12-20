(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChrisCategories = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const EVENT_COLORS = Object.freeze([
    { id: 'blue', label: 'Azul' },
    { id: 'green', label: 'Verde' },
    { id: 'red', label: 'Rojo' },
    { id: 'amber', label: 'Ámbar' },
    { id: 'purple', label: 'Morado' },
    { id: 'slate', label: 'Gris' }
  ]);

  const VALID_COLOR_IDS = new Set(EVENT_COLORS.map((c) => c.id));

  const DEFAULT_EVENT_CATEGORIES = Object.freeze([
    Object.freeze({ id: 'visita', label: 'Visita Papá (Marvin)', color: 'blue', protected: false }),
    Object.freeze({ id: 'colegio', label: 'Colegio / Jardín', color: 'green', protected: false }),
    Object.freeze({ id: 'medico', label: 'Médico / Salud', color: 'red', protected: false }),
    Object.freeze({ id: 'taller', label: 'Deporte / Taller', color: 'amber', protected: false }),
    Object.freeze({ id: 'otro', label: 'Otro', color: 'slate', protected: true })
  ]);

  const DEFAULT_EXPENSE_CATEGORIES = Object.freeze([
    Object.freeze({ id: 'alimentacion', label: 'Alimentación', protected: false }),
    Object.freeze({ id: 'salud-farmacia', label: 'Salud / Farmacia', protected: false }),
    Object.freeze({ id: 'ropa-calzado', label: 'Ropa / Calzado', protected: false }),
    Object.freeze({ id: 'colegio-utiles', label: 'Colegio / Útiles', protected: false }),
    Object.freeze({ id: 'recreacion-paseos', label: 'Recreación / Paseos', protected: false }),
    Object.freeze({ id: 'otro', label: 'Otro', protected: true })
  ]);

  function normalizeKey(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim()
      .replace(/\s+/g, ' ');
  }

  function slugify(label) {
    const base = normalizeKey(label)
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    return base || 'cat';
  }

  function uniqueSlug(list, label) {
    const base = slugify(label);
    const existingIds = new Set((list || []).map((c) => String(c.id)));
    if (!existingIds.has(base)) return base;
    let n = 2;
    while (existingIds.has(`${base}-${n}`)) {
      n += 1;
    }
    return `${base}-${n}`;
  }

  function sanitizeColor(color) {
    return VALID_COLOR_IDS.has(color) ? color : 'slate';
  }

  function cloneDefaults() {
    return {
      events: DEFAULT_EVENT_CATEGORIES.map((c) => ({ ...c })),
      expenses: DEFAULT_EXPENSE_CATEGORIES.map((c) => ({ ...c }))
    };
  }

  function normalizeCategoriesData(raw) {
    const defaults = cloneDefaults();
    if (!raw || typeof raw !== 'object') {
      return defaults;
    }

    let events = Array.isArray(raw.events) && raw.events.length
      ? raw.events
          .filter((c) => c && String(c.id || '').trim() && String(c.label || '').trim())
          .map((c) => ({
            id: String(c.id).trim(),
            label: String(c.label).trim(),
            color: sanitizeColor(c.color),
            protected: String(c.id).trim() === 'otro'
          }))
      : defaults.events;

    if (!events.some((c) => c.id === 'otro')) {
      events = [...events, { id: 'otro', label: 'Otro', color: 'slate', protected: true }];
    }

    let expenses = Array.isArray(raw.expenses) && raw.expenses.length
      ? raw.expenses
          .filter((c) => c && String(c.id || '').trim() && String(c.label || '').trim())
          .map((c) => ({
            id: String(c.id).trim(),
            label: String(c.label).trim(),
            protected: String(c.id).trim() === 'otro' || normalizeKey(c.label) === 'otro'
          }))
      : defaults.expenses;

    if (!expenses.some((c) => c.id === 'otro' || normalizeKey(c.label) === 'otro')) {
      expenses = [...expenses, { id: 'otro', label: 'Otro', protected: true }];
    }

    return { events, expenses };
  }

  function validateLabel(list, label, ignoreId = null) {
    const clean = String(label || '').trim();
    if (!clean) {
      throw new Error('Ingresa un nombre válido para la categoría.');
    }
    if (clean.length > 48) {
      throw new Error('El nombre de la categoría no puede superar los 48 caracteres.');
    }
    const norm = normalizeKey(clean);
    const duplicate = (list || []).some(
      (c) => String(c.id) !== String(ignoreId) && normalizeKey(c.label) === norm
    );
    if (duplicate) {
      throw new Error(`Ya existe una categoría con el nombre "${clean}".`);
    }
    return clean;
  }

  function createEventCategory(list, { label, color = 'blue' }) {
    const safeList = Array.isArray(list) ? list : cloneDefaults().events;
    const cleanLabel = validateLabel(safeList, label);
    const created = {
      id: uniqueSlug(safeList, cleanLabel),
      label: cleanLabel,
      color: sanitizeColor(color),
      protected: false
    };
    const next = [...safeList];
    const otroIdx = next.findIndex((c) => c.id === 'otro');
    if (otroIdx >= 0) {
      next.splice(otroIdx, 0, created);
    } else {
      next.push(created);
    }
    return { list: next, created };
  }

  function updateEventCategory(list, id, { label, color }) {
    const safeList = Array.isArray(list) ? list : cloneDefaults().events;
    const target = safeList.find((c) => c.id === id);
    if (!target) {
      throw new Error('Categoría no encontrada.');
    }
    const cleanLabel = validateLabel(safeList, label, id);
    const updated = {
      ...target,
      label: cleanLabel,
      color: color ? sanitizeColor(color) : target.color
    };
    const next = safeList.map((c) => (c.id === id ? updated : c));
    return { list: next, updated };
  }

  function deleteEventCategory(list, id, events = [], now = new Date()) {
    const safeList = Array.isArray(list) ? list : cloneDefaults().events;
    const target = safeList.find((c) => c.id === id);
    if (!target) {
      throw new Error('Categoría no encontrada.');
    }
    if (target.id === 'otro' || target.protected) {
      throw new Error('La categoría "Otro" no se puede eliminar porque sirve como respaldo.');
    }
    const isoNow = (now instanceof Date ? now : new Date(now)).toISOString();
    let reassignedCount = 0;
    const nextEvents = (events || []).map((ev) => {
      if (ev.cat === id) {
        reassignedCount += 1;
        return { ...ev, cat: 'otro', updatedAt: isoNow };
      }
      return ev;
    });
    const nextList = safeList.filter((c) => c.id !== id);
    return { list: nextList, events: nextEvents, reassignedCount };
  }

  function createExpenseCategory(list, { label }) {
    const safeList = Array.isArray(list) ? list : cloneDefaults().expenses;
    const cleanLabel = validateLabel(safeList, label);
    const created = {
      id: uniqueSlug(safeList, cleanLabel),
      label: cleanLabel,
      protected: false
    };
    const next = [...safeList];
    const otroIdx = next.findIndex((c) => c.id === 'otro' || normalizeKey(c.label) === 'otro');
    if (otroIdx >= 0) {
      next.splice(otroIdx, 0, created);
    } else {
      next.push(created);
    }
    return { list: next, created };
  }

  function updateExpenseCategory(list, id, { label }, expenses = [], now = new Date()) {
    const safeList = Array.isArray(list) ? list : cloneDefaults().expenses;
    const target = safeList.find((c) => c.id === id);
    if (!target) {
      throw new Error('Categoría no encontrada.');
    }
    const cleanLabel = validateLabel(safeList, label, id);
    const oldLabel = target.label;
    const updated = { ...target, label: cleanLabel };
    const nextList = safeList.map((c) => (c.id === id ? updated : c));

    const isoNow = (now instanceof Date ? now : new Date(now)).toISOString();
    let updatedCount = 0;
    const nextExpenses = (expenses || []).map((g) => {
      if (g.cat === oldLabel && oldLabel !== cleanLabel) {
        updatedCount += 1;
        return { ...g, cat: cleanLabel, updatedAt: isoNow };
      }
      return g;
    });
    return { list: nextList, updated, expenses: nextExpenses, updatedCount };
  }

  function deleteExpenseCategory(list, id, expenses = [], now = new Date()) {
    const safeList = Array.isArray(list) ? list : cloneDefaults().expenses;
    const target = safeList.find((c) => c.id === id);
    if (!target) {
      throw new Error('Categoría no encontrada.');
    }
    if (target.id === 'otro' || target.protected || normalizeKey(target.label) === 'otro') {
      throw new Error('La categoría "Otro" no se puede eliminar porque sirve como respaldo.');
    }
    const fallbackObj = safeList.find((c) => c.id === 'otro' || normalizeKey(c.label) === 'otro');
    const fallbackLabel = fallbackObj ? fallbackObj.label : 'Otro';
    const isoNow = (now instanceof Date ? now : new Date(now)).toISOString();
    let reassignedCount = 0;
    const nextExpenses = (expenses || []).map((g) => {
      if (g.cat === target.label) {
        reassignedCount += 1;
        return { ...g, cat: fallbackLabel, updatedAt: isoNow };
      }
      return g;
    });
    const nextList = safeList.filter((c) => c.id !== id);
    return { list: nextList, expenses: nextExpenses, reassignedCount };
  }

  function countCategoryUsage(kind, categoryObj, items = []) {
    if (!categoryObj || !Array.isArray(items)) return 0;
    if (kind === 'events') {
      return items.reduce((acc, ev) => acc + (ev.cat === categoryObj.id ? 1 : 0), 0);
    }
    return items.reduce((acc, g) => acc + (g.cat === categoryObj.label ? 1 : 0), 0);
  }

  function findEventCategory(list, id) {
    const safeList = Array.isArray(list) && list.length ? list : DEFAULT_EVENT_CATEGORIES;
    return safeList.find((c) => c.id === id) || { id: id || 'otro', label: id || 'Otro', color: 'slate' };
  }

  function buildEventCategoryLabelMap(list) {
    const safeList = Array.isArray(list) && list.length ? list : DEFAULT_EVENT_CATEGORIES;
    const map = {};
    for (const c of safeList) {
      map[c.id] = c.label;
    }
    return map;
  }

  return {
    EVENT_COLORS,
    DEFAULT_EVENT_CATEGORIES,
    DEFAULT_EXPENSE_CATEGORIES,
    normalizeKey,
    normalizeCategoriesData,
    createEventCategory,
    updateEventCategory,
    deleteEventCategory,
    createExpenseCategory,
    updateExpenseCategory,
    deleteExpenseCategory,
    countCategoryUsage,
    findEventCategory,
    buildEventCategoryLabelMap
  };
});
