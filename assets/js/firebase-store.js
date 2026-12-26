(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  root.ChrisFirebase = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FIREBASE_SDK_VERSION = '11.6.0';
  const MAX_DOC_BYTES = 900 * 1024; // Margen seguro bajo el límite 1 MiB de Firestore

  let sdk = null;
  let app = null;
  let auth = null;
  let db = null;

  function hasFirebaseConfig(config) {
    return Boolean(
      config &&
      String(config.projectId || '').trim() &&
      String(config.apiKey || '').trim() &&
      String(config.authDomain || '').trim() &&
      String(config.appId || '').trim()
    );
  }

  function normalizeRoutines(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    return {
      dientes: Boolean(r.dientes),
      comida: Boolean(r.comida),
      siesta: Boolean(r.siesta),
      bano: Boolean(r.bano),
      tareas: Boolean(r.tareas),
      meds: Boolean(r.meds)
    };
  }

  function normalizeEventDoc(ev) {
    return {
      id: typeof ev.id === 'number' || typeof ev.id === 'string' ? ev.id : Date.now(),
      title: String(ev.title || '').trim().slice(0, 200),
      cat: String(ev.cat || 'otro').trim().slice(0, 64),
      date: String(ev.date || '').trim().slice(0, 10),
      start: String(ev.start || '10:00').trim().slice(0, 5),
      end: String(ev.end || '18:00').trim().slice(0, 5),
      routines: normalizeRoutines(ev.routines),
      foodDetail: String(ev.foodDetail || '').slice(0, 1000),
      napDetail: String(ev.napDetail || '').slice(0, 500),
      notes: String(ev.notes || '').slice(0, 3000),
      updatedBy: String(ev.updatedBy || '').slice(0, 120),
      updatedAt: String(ev.updatedAt || new Date().toISOString()).slice(0, 64)
    };
  }

  function buildMarvinRoutinePatch(ev) {
    return {
      routines: normalizeRoutines(ev.routines),
      foodDetail: String(ev.foodDetail || '').slice(0, 1000),
      napDetail: String(ev.napDetail || '').slice(0, 500),
      notes: String(ev.notes || '').slice(0, 3000),
      updatedBy: String(ev.updatedBy || '').slice(0, 120),
      updatedAt: String(ev.updatedAt || new Date().toISOString()).slice(0, 64)
    };
  }

  function normalizeExpenseDoc(exp) {
    return {
      id: typeof exp.id === 'number' || typeof exp.id === 'string' ? exp.id : Date.now(),
      who: exp.who === 'Mamá' ? 'Mamá' : 'Marvin',
      createdByEmail: String(exp.createdByEmail || '').trim().toLowerCase().slice(0, 120),
      amount: Math.round(Number(exp.amount) || 0),
      date: String(exp.date || '').trim().slice(0, 10),
      desc: String(exp.desc || '').trim().slice(0, 300),
      cat: String(exp.cat || 'Otro').trim().slice(0, 80),
      img: typeof exp.img === 'string' ? exp.img : '',
      updatedAt: String(exp.updatedAt || new Date().toISOString()).slice(0, 64)
    };
  }

  function normalizeCategoriesDoc(cats) {
    const safeEvents = Array.isArray(cats?.events)
      ? cats.events.slice(0, 50).map((c) => ({
          id: String(c.id || '').trim().slice(0, 64),
          label: String(c.label || '').trim().slice(0, 48),
          color: String(c.color || 'slate').trim().slice(0, 20),
          protected: Boolean(c.protected)
        }))
      : [];
    const safeExpenses = Array.isArray(cats?.expenses)
      ? cats.expenses.slice(0, 50).map((c) => ({
          id: String(c.id || '').trim().slice(0, 64),
          label: String(c.label || '').trim().slice(0, 48),
          protected: Boolean(c.protected)
        }))
      : [];
    return {
      events: safeEvents,
      expenses: safeExpenses,
      updatedAt: String(new Date().toISOString()).slice(0, 64)
    };
  }

  function normalizeVaultDoc(payload) {
    return {
      version: Number(payload?.version) || 1,
      alg: String(payload?.alg || 'AES-GCM-256').slice(0, 40),
      salt: String(payload?.salt || ''),
      iv: String(payload?.iv || ''),
      ciphertext: String(payload?.ciphertext || ''),
      updatedAt: String(new Date().toISOString()).slice(0, 64)
    };
  }

  function normalizeAttachmentDoc(payload) {
    return normalizeVaultDoc(payload);
  }

  function validateDocByteSize(obj) {
    const json = JSON.stringify(obj || {});
    const bytes = typeof TextEncoder !== 'undefined'
      ? new TextEncoder().encode(json).length
      : json.length;
    if (bytes > MAX_DOC_BYTES) {
      return {
        valid: false,
        bytes,
        error: 'El documento supera el tamaño máximo permitido (900 KB). Reduce el tamaño de la imagen.'
      };
    }
    return { valid: true, bytes };
  }

  function mergeCollectionsById(lists) {
    const map = new Map();
    for (const list of lists || []) {
      if (!Array.isArray(list)) continue;
      for (const item of list) {
        if (!item || item.id === undefined || item.id === null) continue;
        const key = String(item.id);
        const existing = map.get(key);
        if (!existing) {
          map.set(key, item);
        } else {
          const itemTs = Date.parse(item.updatedAt || '') || 0;
          const existingTs = Date.parse(existing.updatedAt || '') || 0;
          map.set(key, itemTs >= existingTs ? item : existing);
        }
      }
    }
    return Array.from(map.values());
  }

  function extractRecoverableLocalData(cacheV1, legacyV1, backupV1, defaultEmail = '') {
    const normEmail = String(defaultEmail || '').trim().toLowerCase();

    const legacyEvents = Array.isArray(legacyV1?.events)
      ? legacyV1.events.map((e) => normalizeEventDoc({ ...e, updatedAt: e.updatedAt || '2026-01-01T00:00:00.000Z' }))
      : [];
    const backupEvents = Array.isArray(backupV1?.events) ? backupV1.events.map(normalizeEventDoc) : [];
    const cacheEvents = Array.isArray(cacheV1?.events) ? cacheV1.events.map(normalizeEventDoc) : [];

    const legacyExpenses = Array.isArray(legacyV1?.gastos)
      ? legacyV1.gastos.map((g) => normalizeExpenseDoc({
          ...g,
          createdByEmail: g.createdByEmail || (g.who === 'Marvin' ? 'mcardenasing@gmail.com' : (normEmail || 'mariamaguiar23@gmail.com')),
          updatedAt: g.updatedAt || '2026-01-01T00:00:00.000Z'
        }))
      : [];
    const backupExpenses = Array.isArray(backupV1?.expenses)
      ? backupV1.expenses.map((g) => normalizeExpenseDoc({
          ...g,
          createdByEmail: g.createdByEmail || (g.who === 'Marvin' ? 'mcardenasing@gmail.com' : (normEmail || 'mariamaguiar23@gmail.com'))
        }))
      : [];
    const cacheExpenses = Array.isArray(cacheV1?.expenses)
      ? cacheV1.expenses.map((g) => normalizeExpenseDoc({
          ...g,
          createdByEmail: g.createdByEmail || (g.who === 'Marvin' ? 'mcardenasing@gmail.com' : (normEmail || 'mariamaguiar23@gmail.com'))
        }))
      : [];

    const events = mergeCollectionsById([legacyEvents, backupEvents, cacheEvents]);
    const expenses = mergeCollectionsById([legacyExpenses, backupExpenses, cacheExpenses]);
    const categories = cacheV1?.categories || backupV1?.categories || null;
    const incidentsEncrypted =
      (cacheV1?.incidentsEncrypted && cacheV1.incidentsEncrypted.ciphertext ? cacheV1.incidentsEncrypted : null) ||
      (backupV1?.incidentsEncrypted && backupV1.incidentsEncrypted.ciphertext ? backupV1.incidentsEncrypted : null) ||
      null;

    return { events, expenses, categories, incidentsEncrypted };
  }

  function findMissingForRemote(localItems, remoteItems) {
    const remoteIds = new Set((remoteItems || []).filter((x) => x && x.id !== undefined && x.id !== null).map((x) => String(x.id)));
    return (localItems || []).filter((item) => item && item.id !== undefined && item.id !== null && !remoteIds.has(String(item.id)));
  }

  function mergeRemoteWithLocalRecovery(remoteItems, localItems) {
    return mergeCollectionsById([localItems || [], remoteItems || []]);
  }

  async function loadSdk() {
    if (sdk) return sdk;
    const base = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${base}/firebase-app.js`),
      import(`${base}/firebase-auth.js`),
      import(`${base}/firebase-firestore.js`)
    ]);
    sdk = { appMod, authMod, fsMod };
    return sdk;
  }

  async function init(config) {
    if (!hasFirebaseConfig(config)) {
      throw new Error('Configuración de Firebase incompleta.');
    }
    if (app && auth && db) {
      return { app, auth, db };
    }
    const { appMod, authMod, fsMod } = await loadSdk();
    app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(config);
    auth = authMod.getAuth(app);
    try {
      db = fsMod.initializeFirestore(app, {
        localCache: fsMod.persistentLocalCache({
          tabManager: fsMod.persistentMultipleTabManager()
        })
      });
    } catch (_e) {
      db = fsMod.getFirestore(app);
    }
    return { app, auth, db };
  }

  async function signInWithGoogle() {
    if (!auth || !sdk) throw new Error('Firebase no inicializado.');
    const provider = new sdk.authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    try {
      return await sdk.authMod.signInWithPopup(auth, provider);
    } catch (err) {
      if (err && (err.code === 'auth/popup-blocked' || err.code === 'auth/operation-not-supported-in-this-environment')) {
        await sdk.authMod.signInWithRedirect(auth, provider);
        return null;
      }
      throw err;
    }
  }

  async function signOut() {
    if (!auth || !sdk) return;
    await sdk.authMod.signOut(auth);
  }

  function onAuthChanged(handler) {
    if (!auth || !sdk) return () => {};
    return sdk.authMod.onAuthStateChanged(auth, handler);
  }

  function subscribeAll({ isMama = false, onEvents, onExpenses, onCategories, onVault, onError }) {
    if (!db || !sdk) return () => {};
    const { collection, doc, onSnapshot } = sdk.fsMod;
    const unsubs = [];

    unsubs.push(
      onSnapshot(
        collection(db, 'events'),
        (snap) => {
          const items = [];
          snap.forEach((d) => items.push(d.data()));
          if (onEvents) onEvents(items);
        },
        (err) => { if (onError) onError('events', err); }
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'expenses'),
        (snap) => {
          const items = [];
          snap.forEach((d) => items.push(d.data()));
          if (onExpenses) onExpenses(items);
        },
        (err) => { if (onError) onError('expenses', err); }
      )
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'meta', 'categories'),
        (snap) => {
          if (onCategories) onCategories(snap.exists() ? snap.data() : null);
        },
        (err) => { if (onError) onError('categories', err); }
      )
    );

    if (isMama) {
      unsubs.push(
        onSnapshot(
          doc(db, 'private_vault', 'incidents'),
          (snap) => {
            if (onVault) onVault(snap.exists() ? snap.data() : null);
          },
          (err) => { if (onError) onError('incidents', err); }
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => {
        try { fn(); } catch (_e) {}
      });
    };
  }

  async function saveEvent(ev) {
    if (!db || !sdk) return;
    const clean = normalizeEventDoc(ev);
    const sizeCheck = validateDocByteSize(clean);
    if (!sizeCheck.valid) throw new Error(sizeCheck.error);
    await sdk.fsMod.setDoc(sdk.fsMod.doc(db, 'events', String(clean.id)), clean);
  }

  async function patchEventRoutines(ev) {
    if (!db || !sdk) return;
    const patch = buildMarvinRoutinePatch(ev);
    await sdk.fsMod.updateDoc(sdk.fsMod.doc(db, 'events', String(ev.id)), patch);
  }

  async function deleteEvent(id) {
    if (!db || !sdk) return;
    await sdk.fsMod.deleteDoc(sdk.fsMod.doc(db, 'events', String(id)));
  }

  async function saveExpense(exp) {
    if (!db || !sdk) return;
    const clean = normalizeExpenseDoc(exp);
    const sizeCheck = validateDocByteSize(clean);
    if (!sizeCheck.valid) throw new Error(sizeCheck.error);
    await sdk.fsMod.setDoc(sdk.fsMod.doc(db, 'expenses', String(clean.id)), clean);
  }

  async function deleteExpense(id) {
    if (!db || !sdk) return;
    await sdk.fsMod.deleteDoc(sdk.fsMod.doc(db, 'expenses', String(id)));
  }

  async function saveCategories(cats) {
    if (!db || !sdk) return;
    const clean = normalizeCategoriesDoc(cats);
    await sdk.fsMod.setDoc(sdk.fsMod.doc(db, 'meta', 'categories'), clean);
  }

  async function saveIncidentsVault(payload) {
    if (!db || !sdk) return;
    const clean = normalizeVaultDoc(payload);
    const sizeCheck = validateDocByteSize(clean);
    if (!sizeCheck.valid) throw new Error(sizeCheck.error);
    await sdk.fsMod.setDoc(sdk.fsMod.doc(db, 'private_vault', 'incidents'), clean);
  }

  async function saveIncidentAttachment(attachmentId, payload) {
    if (!db || !sdk) return;
    const safeId = String(attachmentId || '').trim();
    if (!safeId) throw new Error('Identificador de documento inválido.');
    const clean = normalizeAttachmentDoc(payload);
    const sizeCheck = validateDocByteSize(clean);
    if (!sizeCheck.valid) throw new Error(sizeCheck.error);
    await sdk.fsMod.setDoc(
      sdk.fsMod.doc(db, 'private_vault', 'incidents', 'attachments', safeId),
      clean
    );
  }

  async function getIncidentAttachment(attachmentId) {
    if (!db || !sdk) return null;
    const safeId = String(attachmentId || '').trim();
    if (!safeId) return null;
    const snap = await sdk.fsMod.getDoc(
      sdk.fsMod.doc(db, 'private_vault', 'incidents', 'attachments', safeId)
    );
    return snap.exists() ? snap.data() : null;
  }

  async function deleteIncidentAttachment(attachmentId) {
    if (!db || !sdk) return;
    const safeId = String(attachmentId || '').trim();
    if (!safeId) return;
    await sdk.fsMod.deleteDoc(
      sdk.fsMod.doc(db, 'private_vault', 'incidents', 'attachments', safeId)
    );
  }

  async function migrateLocalData({ events = [], expenses = [], categories = null, incidentsEncrypted = null, isMama = false, userEmail = '' }) {
    let uploaded = 0;
    const normEmail = String(userEmail || '').trim().toLowerCase();

    if (isMama) {
      for (const ev of events) {
        await saveEvent(ev);
        uploaded += 1;
      }
      if (categories) {
        await saveCategories(categories);
        uploaded += 1;
      }
      if (incidentsEncrypted && incidentsEncrypted.ciphertext) {
        await saveIncidentsVault(incidentsEncrypted);
        uploaded += 1;
      }
    }

    for (const g of expenses) {
      const canUpload = isMama || String(g.createdByEmail || '').toLowerCase() === normEmail || g.who === 'Marvin';
      if (!canUpload) continue;
      const prepared = isMama
        ? { ...g, createdByEmail: g.createdByEmail || normEmail }
        : { ...g, who: 'Marvin', createdByEmail: normEmail };
      await saveExpense(prepared);
      uploaded += 1;
    }
    return { uploaded };
  }

  return {
    MAX_DOC_BYTES,
    hasFirebaseConfig,
    normalizeEventDoc,
    normalizeExpenseDoc,
    normalizeCategoriesDoc,
    normalizeVaultDoc,
    normalizeAttachmentDoc,
    buildMarvinRoutinePatch,
    validateDocByteSize,
    extractRecoverableLocalData,
    findMissingForRemote,
    mergeRemoteWithLocalRecovery,
    init,
    signInWithGoogle,
    signOut,
    onAuthChanged,
    subscribeAll,
    saveEvent,
    patchEventRoutines,
    deleteEvent,
    saveExpense,
    deleteExpense,
    saveCategories,
    saveIncidentsVault,
    saveIncidentAttachment,
    getIncidentAttachment,
    deleteIncidentAttachment,
    migrateLocalData
  };
});
