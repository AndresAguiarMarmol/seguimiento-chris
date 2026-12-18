(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChrisStorage = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_CONFIG = Object.freeze({
    owner: 'AndresAguiarMarmol',
    repo: 'seguimiento-chris-datos',
    branch: 'main',
    token: ''
  });

  function sanitizeToken(token) {
    return String(token || '')
      .trim()
      .replace(/^(?:bearer|token)\s+/i, '')
      .replace(/^["']+|["']+$/g, '')
      .replace(/\s+/g, '');
  }

  function detectTokenFormat(token) {
    const clean = sanitizeToken(token);
    if (!clean) return 'empty';
    if (clean.startsWith('github_pat_')) return 'fine-grained';
    if (/^(?:ghp|gho|ghu|ghs)_/.test(clean)) return 'classic';
    return 'unknown';
  }

  function isGitHubConfigReady(config) {
    return Boolean(
      config &&
      String(config.owner || '').trim() &&
      String(config.repo || '').trim() &&
      sanitizeToken(config.token)
    );
  }

  function encodeBase64Utf8(str) {
    const text = String(str ?? '');
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(text, 'utf8').toString('base64');
    }
    const bytes = new TextEncoder().encode(text);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function decodeBase64Utf8(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    if (!clean) return '';
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(clean, 'base64').toString('utf8');
    }
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  function mergeByIdAndTimestamp(remoteItems, localItems, deletedIds = []) {
    const deletedSet = new Set((deletedIds || []).map(String));
    const map = new Map();

    for (const item of remoteItems || []) {
      if (!item || item.id === undefined || item.id === null) continue;
      const key = String(item.id);
      if (deletedSet.has(key)) continue;
      map.set(key, item);
    }

    for (const item of localItems || []) {
      if (!item || item.id === undefined || item.id === null) continue;
      const key = String(item.id);
      if (deletedSet.has(key)) continue;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, item);
      } else {
        const localTs = Date.parse(item.updatedAt || '') || 0;
        const remoteTs = Date.parse(existing.updatedAt || '') || 0;
        map.set(key, localTs >= remoteTs ? item : existing);
      }
    }

    return Array.from(map.values());
  }

  function reconcileAfterSync(currentLocal, syncedItems, deletedIds = []) {
    const deletedSet = new Set((deletedIds || []).map(String));
    const syncedMap = new Map();
    for (const item of syncedItems || []) {
      if (!item || item.id === undefined || item.id === null) continue;
      syncedMap.set(String(item.id), item);
    }

    let hasNewerLocalChanges = deletedSet.size > 0;
    for (const localItem of currentLocal || []) {
      if (!localItem || localItem.id === undefined || localItem.id === null) continue;
      const key = String(localItem.id);
      if (deletedSet.has(key)) continue;
      const syncedItem = syncedMap.get(key);
      if (!syncedItem) {
        hasNewerLocalChanges = true;
        break;
      }
      const localTs = Date.parse(localItem.updatedAt || '') || 0;
      const syncedTs = Date.parse(syncedItem.updatedAt || '') || 0;
      if (localTs > syncedTs) {
        hasNewerLocalChanges = true;
        break;
      }
    }

    const items = mergeByIdAndTimestamp(syncedItems, currentLocal, deletedIds);
    return { items, hasNewerLocalChanges };
  }

  function buildContentsUrl(config, path) {
    const owner = encodeURIComponent(String(config.owner).trim());
    const repo = encodeURIComponent(String(config.repo).trim());
    const cleanPath = String(path).replace(/^\/+/, '');
    const branch = encodeURIComponent(String(config.branch || 'main').trim());
    return `https://api.github.com/repos/${owner}/${repo}/contents/${cleanPath}?ref=${branch}`;
  }

  function buildPutUrl(config, path) {
    const owner = encodeURIComponent(String(config.owner).trim());
    const repo = encodeURIComponent(String(config.repo).trim());
    const cleanPath = String(path).replace(/^\/+/, '');
    return `https://api.github.com/repos/${owner}/${repo}/contents/${cleanPath}`;
  }

  function buildHeaders(token, withJsonBody = false) {
    const headers = {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${sanitizeToken(token)}`,
      'X-GitHub-Api-Version': '2022-11-28'
    };
    if (withJsonBody) {
      headers['Content-Type'] = 'application/json';
    }
    return headers;
  }

  async function testGitHubConnection(config, fetchImpl = fetch) {
    if (!isGitHubConfigReady(config)) {
      return { ok: false, message: 'Completa usuario, repositorio y token de GitHub.' };
    }
    const cleanToken = sanitizeToken(config.token);
    const owner = encodeURIComponent(String(config.owner).trim());
    const repo = encodeURIComponent(String(config.repo).trim());
    const url = `https://api.github.com/repos/${owner}/${repo}/contents/data/events.json?ref=${encodeURIComponent(String(config.branch || 'main').trim())}`;

    try {
      const res = await fetchImpl(url, {
        method: 'GET',
        headers: buildHeaders(cleanToken, false)
      });
      if (res.ok || res.status === 404) {
        if (res.status === 404) {
          return {
            ok: false,
            status: 404,
            message: `No se encontró "${config.owner}/${config.repo}" o el Fine-Grained Token no incluyó ese repositorio en "Only select repositories".`
          };
        }
        return { ok: true, status: res.status, message: 'Conexión verificada correctamente con GitHub.' };
      }
      if (res.status === 401) {
        return {
          ok: false,
          status: 401,
          message: 'Bad credentials (401): Token inválido, truncado, expirado o sobrescrito por el autocompletado del navegador. Verifica que comience con "github_pat_" o "ghp_" y genera uno nuevo si hace falta.'
        };
      }
      if (res.status === 403) {
        return {
          ok: false,
          status: 403,
          message: 'Permiso insuficiente (403): Activa el permiso "Contents: Read and write" en tu Fine-Grained Token para este repositorio.'
        };
      }
      const errBody = await res.json().catch(() => ({}));
      return { ok: false, status: res.status, message: errBody.message || `Error GitHub (${res.status}).` };
    } catch (err) {
      return { ok: false, message: `Error de red al conectar con GitHub: ${err.message}` };
    }
  }

  async function readGitHubJsonFile(config, path, fetchImpl = fetch) {
    if (!isGitHubConfigReady(config)) return null;
    const res = await fetchImpl(buildContentsUrl(config, path), {
      method: 'GET',
      headers: buildHeaders(config.token, false)
    });
    if (res.status === 404) {
      return { data: null, sha: null };
    }
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || `Error GitHub (${res.status}) al leer ${path}`);
    }
    const json = await res.json();
    const rawText = decodeBase64Utf8(json.content || '');
    return {
      data: rawText ? JSON.parse(rawText) : null,
      sha: json.sha || null
    };
  }

  async function writeGitHubJsonFile(config, path, data, message, expectedSha, fetchImpl = fetch) {
    if (!isGitHubConfigReady(config)) {
      throw new Error('Configuración de GitHub incompleta.');
    }
    const payload = {
      message: message || `Actualización ${path}`,
      content: encodeBase64Utf8(JSON.stringify(data, null, 2)),
      branch: String(config.branch || 'main').trim()
    };
    if (expectedSha) {
      payload.sha = expectedSha;
    }

    const res = await fetchImpl(buildPutUrl(config, path), {
      method: 'PUT',
      headers: buildHeaders(config.token, true),
      body: JSON.stringify(payload)
    });

    if (res.status === 409 || res.status === 422) {
      const conflictErr = new Error('Conflicto de versión en GitHub (sha desactualizado).');
      conflictErr.status = res.status;
      throw conflictErr;
    }

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.message || `Error GitHub (${res.status}) al guardar ${path}`);
    }

    const body = await res.json();
    return { sha: body?.content?.sha || null };
  }

  async function syncCollectionWithRetry({
    config,
    path,
    localItems,
    deletedIds = [],
    expectedSha = null,
    message = 'Sincronización Seguimiento Chris',
    fetchImpl = fetch
  }) {
    let sha = expectedSha;
    let itemsToWrite = Array.isArray(localItems) ? localItems : [];
    let merged = false;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const res = await writeGitHubJsonFile(config, path, itemsToWrite, message, sha, fetchImpl);
        return { items: itemsToWrite, sha: res.sha, merged };
      } catch (err) {
        if ((err.status === 409 || err.status === 422) && attempt === 0) {
          const remote = await readGitHubJsonFile(config, path, fetchImpl);
          const remoteArr = Array.isArray(remote?.data) ? remote.data : [];
          itemsToWrite = mergeByIdAndTimestamp(remoteArr, itemsToWrite, deletedIds);
          sha = remote?.sha || null;
          merged = true;
          continue;
        }
        throw err;
      }
    }
    throw new Error('No fue posible resolver el conflicto de sincronización.');
  }

  function safeReadLocal(key, fallback = null) {
    try {
      const raw = globalThis.localStorage?.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_e) {
      return fallback;
    }
  }

  function safeWriteLocal(key, value) {
    try {
      globalThis.localStorage?.setItem(key, JSON.stringify(value));
      return true;
    } catch (_e) {
      return false;
    }
  }

  function safeRemoveLocal(key) {
    try {
      globalThis.localStorage?.removeItem(key);
      return true;
    } catch (_e) {
      return false;
    }
  }

  return {
    DEFAULT_CONFIG,
    sanitizeToken,
    detectTokenFormat,
    isGitHubConfigReady,
    testGitHubConnection,
    encodeBase64Utf8,
    decodeBase64Utf8,
    mergeByIdAndTimestamp,
    reconcileAfterSync,
    readGitHubJsonFile,
    writeGitHubJsonFile,
    syncCollectionWithRetry,
    safeReadLocal,
    safeWriteLocal,
    safeRemoveLocal
  };
});
