(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChrisIncidents = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const INCIDENT_TYPES = Object.freeze([
    'Retraso',
    'Inasistencia',
    'Cambio de horario',
    'Salud / Cuidado',
    'Otro'
  ]);

  const PBKDF2_ITERATIONS = 100000;

  function getCrypto() {
    if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
      return globalThis.crypto;
    }
    if (typeof require === 'function') {
      return require('node:crypto').webcrypto;
    }
    throw new Error('Web Crypto API no disponible.');
  }

  function bytesToBase64(bytes) {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(bytes).toString('base64');
    }
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function base64ToBytes(b64) {
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(b64, 'base64'));
    }
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function normalizeText(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function hasIncidentsAccess(session) {
    return Boolean(
      session &&
      session.email === 'mariamaguiar23@gmail.com' &&
      session.role === 'mama' &&
      session.activeView === 'mama'
    );
  }

  function assertMamaAccess(session) {
    if (!hasIncidentsAccess(session)) {
      throw new Error('Acceso denegado: la bitácora de incidencias es exclusiva de Mamá.');
    }
    return true;
  }

  function validateIncidentInput(input) {
    const errors = [];
    const title = String(input?.title || '').trim();
    const date = String(input?.date || '').trim();
    if (!title) {
      errors.push('Describe brevemente la incidencia.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      errors.push('Selecciona una fecha válida.');
    }
    return { valid: errors.length === 0, errors };
  }

  function createIncident(input, session, now = new Date(), id = Date.now()) {
    assertMamaAccess(session);
    const validation = validateIncidentInput(input);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }
    const type = INCIDENT_TYPES.includes(input.type) ? input.type : 'Otro';
    const isoNow = (now instanceof Date ? now : new Date(now)).toISOString();

    return {
      id,
      date: String(input.date).trim(),
      type,
      title: String(input.title).trim(),
      notes: String(input.notes || '').trim(),
      updatedAt: isoNow
    };
  }

  function filterIncidents(list, { type = 'all', query = '' } = {}) {
    const q = normalizeText(query);
    return [...(list || [])]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')) || (b.id - a.id))
      .filter((item) => {
        if (type && type !== 'all' && item.type !== type) return false;
        if (!q) return true;
        const hay = normalizeText(`${item.title} ${item.type} ${item.notes || ''} ${item.date}`);
        return hay.includes(q);
      });
  }

  async function deriveAesKey(passphrase, saltBytes) {
    const cryptoApi = getCrypto();
    const keyMaterial = await cryptoApi.subtle.importKey(
      'raw',
      new TextEncoder().encode(String(passphrase)),
      { name: 'PBKDF2' },
      false,
      ['deriveKey']
    );
    return cryptoApi.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: saltBytes,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256'
      },
      keyMaterial,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encryptIncidents(incidentsList, passphrase) {
    if (!passphrase || String(passphrase).trim().length < 4) {
      throw new Error('La clave privada para cifrar incidencias debe tener al menos 4 caracteres.');
    }
    const cryptoApi = getCrypto();
    const salt = cryptoApi.getRandomValues(new Uint8Array(16));
    const iv = cryptoApi.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(String(passphrase).trim(), salt);
    const plaintext = new TextEncoder().encode(JSON.stringify(incidentsList || []));
    const encrypted = await cryptoApi.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      plaintext
    );
    return {
      version: 1,
      alg: 'AES-GCM-256',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext: bytesToBase64(new Uint8Array(encrypted))
    };
  }

  async function decryptIncidents(payload, passphrase) {
    if (!payload || !payload.ciphertext || !payload.iv || !payload.salt) {
      return [];
    }
    try {
      const cryptoApi = getCrypto();
      const salt = base64ToBytes(payload.salt);
      const iv = base64ToBytes(payload.iv);
      const cipherBytes = base64ToBytes(payload.ciphertext);
      const key = await deriveAesKey(String(passphrase || '').trim(), salt);
      const decrypted = await cryptoApi.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        cipherBytes
      );
      const parsed = JSON.parse(new TextDecoder().decode(decrypted));
      return Array.isArray(parsed) ? parsed : [];
    } catch (_err) {
      throw new Error('Clave privada incorrecta: no fue posible descifrar las incidencias.');
    }
  }

  return {
    INCIDENT_TYPES,
    hasIncidentsAccess,
    assertMamaAccess,
    validateIncidentInput,
    createIncident,
    filterIncidents,
    encryptIncidents,
    decryptIncidents
  };
});
