(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChrisExpenses = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CATEGORIES = Object.freeze([
    'Alimentación',
    'Salud / Farmacia',
    'Ropa / Calzado',
    'Colegio / Útiles',
    'Recreación / Paseos',
    'Otro'
  ]);

  const MAX_RECEIPT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB antes de compresión
  const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i;

  function normalizeText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function formatCLP(amount) {
    const num = Math.round(Number(amount) || 0);
    const absFormatted = Math.abs(num)
      .toString()
      .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${num < 0 ? '-' : ''}$${absFormatted}`;
  }

  function validateReceiptFile(file) {
    if (!file || typeof file !== 'object') {
      return { valid: false, error: 'No se seleccionó ninguna imagen.' };
    }
    const mime = String(file.type || '').trim().toLowerCase();
    const name = String(file.name || '').trim();
    const isImageMime = mime.startsWith('image/');
    const isImageExt = !mime && IMAGE_EXT_REGEX.test(name);
    if (!isImageMime && !isImageExt) {
      return { valid: false, error: 'Selecciona un archivo de imagen válido (JPG, PNG, WebP o captura de pantalla).' };
    }
    const size = Number(file.size);
    if (Number.isFinite(size) && size > MAX_RECEIPT_FILE_BYTES) {
      return { valid: false, error: 'La imagen supera el máximo permitido de 15 MB.' };
    }
    return { valid: true };
  }

  function validateExpenseInput(input) {
    const errors = [];
    const amount = Number(input?.amount);
    const desc = String(input?.desc || '').trim();
    const date = String(input?.date || '').trim();

    if (!Number.isFinite(amount) || amount <= 0) {
      errors.push('Ingresa un monto válido mayor a $0 CLP.');
    }
    if (!desc) {
      errors.push('Ingresa el comercio o descripción del gasto.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      errors.push('Selecciona una fecha válida para la boleta.');
    }
    return { valid: errors.length === 0, errors };
  }

  function canModifyExpense(session, expense) {
    if (!session || !expense) return false;
    if (session.role === 'mama' && session.activeView === 'mama') {
      return true;
    }
    // En vista Papá (Marvin): únicamente boletas creadas por Marvin
    const createdBy = String(expense.createdByEmail || '').toLowerCase();
    if (createdBy) {
      return createdBy === 'mcardenasing@gmail.com';
    }
    return expense.who === 'Marvin';
  }

  function createExpense(input, session, now = new Date(), id = Date.now(), allowedCategories = null) {
    const validation = validateExpenseInput(input);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }
    const isMamaView = Boolean(session && session.role === 'mama' && session.activeView === 'mama');
    const who = isMamaView && (input.who === 'Mamá' || input.who === 'Marvin')
      ? input.who
      : 'Marvin';
    const validList = Array.isArray(allowedCategories) && allowedCategories.length
      ? allowedCategories.map((c) => (typeof c === 'string' ? c : c.label))
      : CATEGORIES;
    const cat = validList.includes(input.cat) ? input.cat : 'Otro';
    const isoNow = (now instanceof Date ? now : new Date(now)).toISOString();

    return {
      id,
      who,
      createdByEmail: session ? session.email : '',
      amount: Math.round(Number(input.amount)),
      date: String(input.date).trim(),
      desc: String(input.desc).trim(),
      cat,
      img: typeof input.img === 'string' ? input.img : '',
      updatedAt: isoNow
    };
  }

  function computeExpenseStats(list) {
    let total = 0;
    let mama = 0;
    let marvin = 0;
    for (const g of list || []) {
      const amount = Number(g.amount) || 0;
      total += amount;
      if (g.who === 'Mamá') mama += amount;
      else marvin += amount;
    }
    const diff = Math.abs(mama - marvin);
    const leader = mama === marvin ? 'Empate' : mama > marvin ? 'Mamá' : 'Marvin';
    return { total, mama, marvin, diff, leader };
  }

  function filterExpenses(list, { who = 'all', cat = 'all', month = '', query = '' } = {}) {
    const q = normalizeText(query);
    return [...(list || [])]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.id - a.id))
      .filter((g) => {
        if (who && who !== 'all' && g.who !== who) return false;
        if (cat && cat !== 'all' && g.cat !== cat) return false;
        if (month && !String(g.date || '').startsWith(month)) return false;
        if (!q) return true;
        const hay = normalizeText(`${g.desc} ${g.cat} ${g.who} ${g.date} ${g.amount}`);
        return hay.includes(q);
      });
  }

  return {
    CATEGORIES,
    MAX_RECEIPT_FILE_BYTES,
    formatCLP,
    validateReceiptFile,
    validateExpenseInput,
    canModifyExpense,
    createExpense,
    computeExpenseStats,
    filterExpenses
  };
});
