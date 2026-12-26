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
  const MAX_DOCUMENT_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB antes de compresión
  const MAX_DOCUMENT_PDF_BYTES = 500 * 1024; // 500 KB para respetar tope 900 KB cifrado en Firestore
  const MAX_ENCRYPTED_ATTACHMENT_BYTES = 900 * 1024;
  const DOC_IMAGE_MAX_DIM = 1200;
  const DOC_IMAGE_QUALITY = 0.78;
  const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|heic|heif)$/i;
  const PDF_EXT_RE = /\.pdf$/i;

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
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const slice = bytes.subarray(i, i + chunkSize);
      binary += String.fromCharCode.apply(null, slice);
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

  function isAllowedDocumentDataUrl(dataUrl) {
    if (typeof dataUrl !== 'string') return false;
    return (
      dataUrl.startsWith('data:image/') ||
      dataUrl.startsWith('data:application/pdf;base64,')
    );
  }

  function validateDocumentFile(file) {
    if (!file) {
      return { valid: false, error: 'No se seleccionó ningún archivo.' };
    }
    const mime = String(file.type || '').trim().toLowerCase();
    const name = String(file.name || '').trim();
    const size = Number(file.size) || 0;

    const isImage = mime.startsWith('image/') || (!mime && IMAGE_EXT_RE.test(name));
    const isPdf = mime === 'application/pdf' || (!mime && PDF_EXT_RE.test(name));

    if (!isImage && !isPdf) {
      return {
        valid: false,
        error: 'Formato no soportado. Selecciona una imagen (JPG, PNG, WebP) o un documento PDF.'
      };
    }

    if (isImage && size > MAX_DOCUMENT_IMAGE_BYTES) {
      return {
        valid: false,
        error: 'La imagen seleccionada es demasiado pesada (máximo 15 MB).'
      };
    }

    if (isPdf && size > MAX_DOCUMENT_PDF_BYTES) {
      return {
        valid: false,
        error: 'El archivo PDF supera el límite de 500 KB. Comprímelo o tómale una foto con la cámara.'
      };
    }

    return { valid: true, kind: isPdf ? 'pdf' : 'image' };
  }

  function normalizeAttachmentMeta(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = String(raw.id || '').trim().slice(0, 128);
    if (!id) return null;
    const kind = raw.kind === 'pdf' ? 'pdf' : 'image';
    const mime = String(raw.mime || (kind === 'pdf' ? 'application/pdf' : 'image/jpeg')).trim().slice(0, 80);
    const name = String(raw.name || (kind === 'pdf' ? 'documento.pdf' : 'documento.jpg')).trim().slice(0, 160);
    const size = Math.max(0, Math.round(Number(raw.size) || 0));
    return { id, name, mime, kind, size };
  }

  function generateAttachmentId(now = Date.now()) {
    const rand = Math.random().toString(36).slice(2, 8);
    return `att-${now}-${rand}`;
  }

  function formatFileSize(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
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
      attachment: normalizeAttachmentMeta(input.attachment),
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

  async function encryptAttachment(docPayload, passphrase) {
    if (!passphrase || String(passphrase).trim().length < 4) {
      throw new Error('La clave privada para cifrar el documento debe tener al menos 4 caracteres.');
    }
    if (!docPayload || !isAllowedDocumentDataUrl(docPayload.dataUrl)) {
      throw new Error('El contenido del documento no tiene un formato válido (imagen o PDF).');
    }
    const clean = {
      name: String(docPayload.name || 'documento').trim().slice(0, 160),
      mime: String(docPayload.mime || 'image/jpeg').trim().slice(0, 80),
      kind: docPayload.kind === 'pdf' ? 'pdf' : 'image',
      dataUrl: docPayload.dataUrl
    };
    const cryptoApi = getCrypto();
    const salt = cryptoApi.getRandomValues(new Uint8Array(16));
    const iv = cryptoApi.getRandomValues(new Uint8Array(12));
    const key = await deriveAesKey(String(passphrase).trim(), salt);
    const plaintext = new TextEncoder().encode(JSON.stringify(clean));
    const encrypted = await cryptoApi.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      plaintext
    );
    const ciphertext = bytesToBase64(new Uint8Array(encrypted));
    if (ciphertext.length > MAX_ENCRYPTED_ATTACHMENT_BYTES) {
      throw new Error('El documento cifrado supera el tamaño máximo de 900 KB permitido por FireDB.');
    }
    return {
      version: 1,
      alg: 'AES-GCM-256',
      salt: bytesToBase64(salt),
      iv: bytesToBase64(iv),
      ciphertext
    };
  }

  async function decryptAttachment(payload, passphrase) {
    if (!payload || !payload.ciphertext || !payload.iv || !payload.salt) {
      throw new Error('Documento adjunto no disponible o incompleto.');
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
      if (!parsed || !isAllowedDocumentDataUrl(parsed.dataUrl)) {
        throw new Error('Formato descifrado inválido.');
      }
      return parsed;
    } catch (_err) {
      throw new Error('Clave privada incorrecta: no fue posible descifrar el documento adjunto.');
    }
  }

  return {
    INCIDENT_TYPES,
    MAX_DOCUMENT_IMAGE_BYTES,
    MAX_DOCUMENT_PDF_BYTES,
    DOC_IMAGE_MAX_DIM,
    DOC_IMAGE_QUALITY,
    hasIncidentsAccess,
    assertMamaAccess,
    validateIncidentInput,
    validateDocumentFile,
    normalizeAttachmentMeta,
    generateAttachmentId,
    formatFileSize,
    createIncident,
    filterIncidents,
    encryptIncidents,
    decryptIncidents,
    encryptAttachment,
    decryptAttachment
  };
});
