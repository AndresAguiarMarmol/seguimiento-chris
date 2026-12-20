(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChrisEvents = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CATEGORY_LABELS = Object.freeze({
    visita: 'Visita Papá (Marvin)',
    colegio: 'Colegio / Jardín',
    medico: 'Médico / Salud',
    taller: 'Deporte / Taller',
    otro: 'Otro'
  });

  const ROUTINE_KEYS = Object.freeze(['dientes', 'comida', 'siesta', 'bano', 'tareas', 'meds']);

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function formatLocalDate(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function formatLocalTime(date = new Date()) {
    const d = date instanceof Date ? date : new Date(date);
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }

  function parseDateParts(dateStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    const check = new Date(year, month - 1, day);
    if (
      check.getFullYear() !== year ||
      check.getMonth() !== month - 1 ||
      check.getDate() !== day
    ) {
      return null;
    }
    return { year, month, day };
  }

  function addDaysLocal(dateStr, days) {
    const parts = parseDateParts(dateStr);
    if (!parts) return dateStr;
    const d = new Date(parts.year, parts.month - 1, parts.day + days);
    return formatLocalDate(d);
  }

  function addMonthsClamped(dateStr, monthsToAdd) {
    const parts = parseDateParts(dateStr);
    if (!parts) return dateStr;
    const totalMonths = (parts.month - 1) + monthsToAdd;
    const targetYear = parts.year + Math.floor(totalMonths / 12);
    const targetMonth = ((totalMonths % 12) + 12) % 12 + 1;
    const lastDay = new Date(targetYear, targetMonth, 0).getDate();
    const clampedDay = Math.min(parts.day, lastDay);
    return `${targetYear}-${pad2(targetMonth)}-${pad2(clampedDay)}`;
  }

  function normalizeText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function validateEventInput(input) {
    const errors = [];
    const title = String(input?.title || '').trim();
    const date = String(input?.date || '').trim();
    const start = String(input?.start || '').trim();
    const end = String(input?.end || '').trim();
    const freq = String(input?.freq || 'none');

    if (!title) {
      errors.push('Ingresa un título para la actividad.');
    }
    if (!parseDateParts(date)) {
      errors.push('Selecciona una fecha válida.');
    }
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
      errors.push('Ingresa horas de inicio y término válidas.');
    } else if (end <= start) {
      errors.push('La hora de término debe ser posterior a la hora de inicio.');
    }
    if (freq !== 'none') {
      const count = Number(input?.count);
      if (!Number.isInteger(count) || count < 2 || count > 52) {
        errors.push('La cantidad de repeticiones debe estar entre 2 y 52.');
      }
    }
    return { valid: errors.length === 0, errors };
  }

  function generateOccurrenceDates({ date, freq = 'none', count = 1, weeklyDays = [] }) {
    const parts = parseDateParts(date);
    if (!parts) return [];
    const safeCount = freq === 'none' ? 1 : Math.min(52, Math.max(2, parseInt(count, 10) || 2));

    if (freq === 'none') {
      return [date];
    }
    if (freq === 'daily') {
      return Array.from({ length: safeCount }, (_, k) => addDaysLocal(date, k));
    }
    if (freq === 'biweekly') {
      return Array.from({ length: safeCount }, (_, k) => addDaysLocal(date, k * 14));
    }
    if (freq === 'monthly') {
      return Array.from({ length: safeCount }, (_, k) => addMonthsClamped(date, k));
    }
    if (freq === 'weekly') {
      const startObj = new Date(parts.year, parts.month - 1, parts.day);
      const validDays = Array.isArray(weeklyDays)
        ? [...new Set(weeklyDays.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))]
        : [];
      const activeDays = validDays.length ? validDays : [startObj.getDay()];
      const dates = [];
      let cursor = new Date(parts.year, parts.month - 1, parts.day);
      let guard = 0;
      while (dates.length < safeCount && guard < 1500) {
        if (activeDays.includes(cursor.getDay())) {
          dates.push(formatLocalDate(cursor));
        }
        cursor.setDate(cursor.getDate() + 1);
        guard += 1;
      }
      return dates;
    }
    return [date];
  }

  function createEmptyRoutines() {
    return {
      dientes: false,
      comida: false,
      siesta: false,
      bano: false,
      tareas: false,
      meds: false
    };
  }

  function resolveCategoryMap(categories) {
    if (!Array.isArray(categories) || !categories.length) {
      return CATEGORY_LABELS;
    }
    const map = {};
    for (const c of categories) {
      if (c && c.id) map[c.id] = c.label || c.id;
    }
    return map;
  }

  function createEventsFromInput(input, now = new Date(), idSeed = Date.now(), categories = null) {
    const validation = validateEventInput(input);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }
    const dates = generateOccurrenceDates({
      date: input.date,
      freq: input.freq || 'none',
      count: input.count || 2,
      weeklyDays: input.weeklyDays || []
    });
    const isoNow = (now instanceof Date ? now : new Date(now)).toISOString();
    const catMap = resolveCategoryMap(categories);
    const cat = catMap[input.cat] ? input.cat : 'otro';

    return dates.map((d, idx) => ({
      id: idSeed + idx,
      title: String(input.title).trim(),
      cat,
      date: d,
      start: input.start,
      end: input.end,
      routines: createEmptyRoutines(),
      foodDetail: '',
      napDetail: '',
      notes: '',
      updatedBy: '',
      updatedAt: isoNow
    }));
  }

  function toggleEventRoutine(event, routineKey, actorLabel, now = new Date()) {
    if (!event || !ROUTINE_KEYS.includes(routineKey)) return event;
    const timestamp = formatLocalTime(now);
    const isoNow = (now instanceof Date ? now : new Date(now)).toISOString();
    return {
      ...event,
      routines: {
        ...createEmptyRoutines(),
        ...(event.routines || {}),
        [routineKey]: !(event.routines && event.routines[routineKey])
      },
      updatedBy: `${actorLabel} · ${timestamp}`,
      updatedAt: isoNow
    };
  }

  function updateEventDetail(event, field, value, actorLabel, now = new Date()) {
    const allowedFields = ['foodDetail', 'napDetail', 'notes'];
    if (!event || !allowedFields.includes(field)) return event;
    const timestamp = formatLocalTime(now);
    const isoNow = (now instanceof Date ? now : new Date(now)).toISOString();
    return {
      ...event,
      [field]: String(value ?? ''),
      updatedBy: `${actorLabel} · ${timestamp}`,
      updatedAt: isoNow
    };
  }

  function getRoutineProgress(event) {
    const r = (event && event.routines) || {};
    const done = ROUTINE_KEYS.reduce((acc, key) => acc + (r[key] ? 1 : 0), 0);
    const total = ROUTINE_KEYS.length;
    return {
      done,
      total,
      percent: Math.round((done / total) * 100)
    };
  }

  function sortEvents(list) {
    return [...(list || [])].sort((a, b) =>
      `${a.date || ''}T${a.start || ''}`.localeCompare(`${b.date || ''}T${b.start || ''}`)
    );
  }

  function filterEvents(events, { category = 'all', query = '', categories = null } = {}) {
    const q = normalizeText(query);
    const catMap = resolveCategoryMap(categories);
    return sortEvents(events).filter((ev) => {
      if (category && category !== 'all' && ev.cat !== category) return false;
      if (!q) return true;
      const haystack = normalizeText(
        `${ev.title} ${ev.date} ${catMap[ev.cat] || CATEGORY_LABELS[ev.cat] || ev.cat} ${ev.foodDetail || ''} ${ev.napDetail || ''} ${ev.notes || ''}`
      );
      return haystack.includes(q);
    });
  }

  function formatWhatsAppSummary(events, limit = 10) {
    const items = sortEvents(events).slice(0, limit);
    if (!items.length) return 'No hay actividades registradas para resumir.';
    return items
      .map((e) => {
        const r = e.routines || {};
        const lines = [
          `📅 ${e.date} (${e.start}-${e.end}) · ${e.title}`,
          `   🪥Dientes:${r.dientes ? '✅' : '❌'} | 🍽Comida:${r.comida ? '✅' : '❌'}${e.foodDetail ? ` (${e.foodDetail})` : ''} | 😴Siesta:${r.siesta ? '✅' : '❌'}${e.napDetail ? ` (${e.napDetail})` : ''}`,
          `   🛁Baño:${r.bano ? '✅' : '❌'} | 📚Tareas:${r.tareas ? '✅' : '❌'} | 💊Remedios:${r.meds ? '✅' : '❌'}`
        ];
        if (e.notes) {
          lines.push(`   📝 ${e.notes}`);
        }
        return lines.join('\n');
      })
      .join('\n\n');
  }

  return {
    CATEGORY_LABELS,
    ROUTINE_KEYS,
    formatLocalDate,
    formatLocalTime,
    addDaysLocal,
    addMonthsClamped,
    validateEventInput,
    generateOccurrenceDates,
    createEmptyRoutines,
    createEventsFromInput,
    toggleEventRoutine,
    updateEventDetail,
    getRoutineProgress,
    sortEvents,
    filterEvents,
    formatWhatsAppSummary
  };
});
