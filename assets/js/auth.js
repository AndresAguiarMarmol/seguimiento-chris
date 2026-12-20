(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChrisAuth = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ALLOWED_USERS = Object.freeze({
    'mariamaguiar23@gmail.com': Object.freeze({
      email: 'mariamaguiar23@gmail.com',
      role: 'mama',
      displayName: 'Mamá (Mariam)',
      shortLabel: 'Mamá',
      canSwitchView: true
    }),
    'mcardenasing@gmail.com': Object.freeze({
      email: 'mcardenasing@gmail.com',
      role: 'papa',
      displayName: 'Papá (Marvin)',
      shortLabel: 'Papá',
      canSwitchView: false
    })
  });

  const PBKDF2_ITERATIONS = 100000;

  function getCrypto() {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
      return globalThis.crypto;
    }
    if (typeof require === 'function') {
      return require('node:crypto').webcrypto;
    }
    throw new Error('Web Crypto API no disponible en este entorno.');
  }

  function bytesToHex(bytes) {
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function hexToBytes(hex) {
    const clean = String(hex || '').trim();
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i += 1) {
      out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  function timingSafeEqualHex(a, b) {
    if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
      return false;
    }
    let diff = 0;
    for (let i = 0; i < a.length; i += 1) {
      diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
    }
    return diff === 0;
  }

  function normalizeEmail(email) {
    if (typeof email !== 'string') return '';
    return email.trim().toLowerCase();
  }

  function getAuthorizedUser(email) {
    const normalized = normalizeEmail(email);
    if (!normalized) return null;
    const found = ALLOWED_USERS[normalized];
    return found ? { ...found } : null;
  }

  function validatePinFormat(pin) {
    const raw = String(pin ?? '').trim();
    if (!/^\d{4,12}$/.test(raw)) {
      return {
        valid: false,
        error: 'El PIN debe tener entre 4 y 12 dígitos numéricos.'
      };
    }
    return { valid: true };
  }

  async function hashPin(pin, saltHex, iterations = PBKDF2_ITERATIONS) {
    const check = validatePinFormat(pin);
    if (!check.valid) {
      throw new Error(check.error);
    }
    const cryptoApi = getCrypto();
    const salt = saltHex ? hexToBytes(saltHex) : cryptoApi.getRandomValues(new Uint8Array(16));
    const encoder = new TextEncoder();
    const keyMaterial = await cryptoApi.subtle.importKey(
      'raw',
      encoder.encode(String(pin).trim()),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const derived = await cryptoApi.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt,
        iterations,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );
    return {
      hash: bytesToHex(new Uint8Array(derived)),
      salt: bytesToHex(salt),
      iterations
    };
  }

  async function verifyPin(pin, record) {
    if (!record || !record.hash || !record.salt) return false;
    const check = validatePinFormat(pin);
    if (!check.valid) return false;
    const computed = await hashPin(pin, record.salt, record.iterations || PBKDF2_ITERATIONS);
    return timingSafeEqualHex(computed.hash, record.hash);
  }

  function createSession(email, now = new Date()) {
    const user = getAuthorizedUser(email);
    if (!user) return null;
    return {
      email: user.email,
      role: user.role,
      displayName: user.displayName,
      shortLabel: user.shortLabel,
      activeView: user.role === 'mama' ? 'mama' : 'papa',
      canSwitchView: user.canSwitchView,
      signedInAt: now.toISOString()
    };
  }

  function canSwitchToView(session, targetView) {
    if (!session || !getAuthorizedUser(session.email)) return false;
    if (targetView !== 'mama' && targetView !== 'papa') return false;
    if (session.role !== 'mama') {
      return targetView === 'papa';
    }
    return true;
  }

  function switchSessionView(session, targetView) {
    if (!session) return null;
    if (!canSwitchToView(session, targetView)) {
      return { ...session, activeView: 'papa' };
    }
    return {
      ...session,
      activeView: targetView
    };
  }

  function getPermissions(session) {
    const user = session ? getAuthorizedUser(session.email) : null;
    if (!user) {
      return {
        isAuthenticated: false,
        canManageEvents: false,
        canExportCalendar: false,
        canEditRoutines: false,
        canCreateExpense: false,
        canSelectExpenseOwner: false,
        canEditAnyExpense: false,
        canExportExpenses: false,
        canAccessIncidents: false,
        canManageCategories: false,
        canSwitchView: false,
        canResetPins: false
      };
    }

    const isMamaActual = user.role === 'mama';
    const isMamaView = isMamaActual && session.activeView === 'mama';

    return {
      isAuthenticated: true,
      canManageEvents: isMamaView,
      canExportCalendar: isMamaView,
      canEditRoutines: true,
      canCreateExpense: true,
      canSelectExpenseOwner: isMamaView,
      canEditAnyExpense: isMamaView,
      canExportExpenses: true,
      canAccessIncidents: isMamaView,
      canManageCategories: isMamaView,
      canSwitchView: isMamaActual,
      canResetPins: isMamaActual
    };
  }

  return {
    ALLOWED_USERS,
    normalizeEmail,
    getAuthorizedUser,
    validatePinFormat,
    hashPin,
    verifyPin,
    createSession,
    canSwitchToView,
    switchSessionView,
    getPermissions
  };
});
