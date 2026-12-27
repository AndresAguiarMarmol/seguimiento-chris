(function () {
  'use strict';

  const Auth = window.ChrisAuth;
  const Categories = window.ChrisCategories;
  const Events = window.ChrisEvents;
  const Expenses = window.ChrisExpenses;
  const Incidents = window.ChrisIncidents;
  const Exporter = window.ChrisExport;
  const Storage = window.ChrisStorage;
  const FirebaseStore = window.ChrisFirebase;
  const FIREBASE_CONFIG = window.CHRIS_FIREBASE_CONFIG;

  const KEYS = {
    THEME: 'chris_theme',
    SESSION: 'chris_session',
    GH_CONFIG: 'chris_gh_config',
    PINS: 'chris_pins',
    CACHE: 'chris_cache_v1',
    LEGACY_V1: 'chris_app_v1',
    PRE_FIREDB_BACKUP: 'chris_pre_firedb_backup_v1'
  };

  const DAY_NAMES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const ROUTINE_META = [
    { key: 'dientes', label: 'Lavó dientes', emoji: '🪥' },
    { key: 'comida', label: 'Comió', emoji: '🍽' },
    { key: 'siesta', label: 'Tomó siesta', emoji: '😴' },
    { key: 'bano', label: 'Baño', emoji: '🛁' },
    { key: 'tareas', label: 'Tareas', emoji: '📚' },
    { key: 'meds', label: 'Remedios', emoji: '💊' }
  ];

  // Estado de aplicación en memoria
  let session = null;
  let activeTab = 'cal';
  let selectedWeeklyDays = [6];
  let currentReceiptDataUrl = '';
  let vaultPassphrase = ''; // Solo en memoria mientras Mamá desbloquea Incidencias
  let unlockedIncidents = null; // Array descifrado solo en memoria para Mamá
  let pendingIncidentAttachment = null; // null | { mode: 'existing' | 'new' | 'removed', meta, dataUrl?, previousId? }
  let isSavingIncident = false;
  const decryptedAttachmentCache = new Map(); // attachmentId -> { name, mime, kind, dataUrl } solo en memoria
  let syncInFlight = false;
  let detailHasUnsyncedChanges = false;
  let activeCategoryCrudKind = 'events'; // 'events' | 'expenses'
  let unsubscribeFirestore = null;
  let firestoreReady = false;
  let firestoreOnline = false;
  const dirtyDetailEventIds = new Set();
  const syncQueues = {
    events: { inFlight: false, queued: false },
    expenses: { inFlight: false, queued: false }
  };

  let appData = loadInitialCache();

  function loadInitialCache() {
    const cached = Storage.safeReadLocal(KEYS.CACHE, null);
    if (cached && Array.isArray(cached.events) && Array.isArray(cached.expenses)) {
      return {
        events: cached.events,
        expenses: cached.expenses,
        categories: Categories.normalizeCategoriesData(cached.categories),
        incidentsEncrypted: cached.incidentsEncrypted || null,
        deletedEventIds: Array.isArray(cached.deletedEventIds) ? cached.deletedEventIds : [],
        deletedExpenseIds: Array.isArray(cached.deletedExpenseIds) ? cached.deletedExpenseIds : [],
        pendingSync: Boolean(cached.pendingSync),
        updatedAt: cached.updatedAt || new Date().toISOString()
      };
    }
    const today = Events.formatLocalDate();
    return {
      events: [
        {
          id: 1,
          title: 'Visita Papá (Marvin)',
          cat: 'visita',
          date: today,
          start: '10:00',
          end: '18:00',
          routines: Events.createEmptyRoutines(),
          foodDetail: '',
          napDetail: '',
          notes: '',
          updatedBy: '',
          updatedAt: new Date().toISOString()
        }
      ],
      expenses: [],
      categories: Categories.normalizeCategoriesData(null),
      incidentsEncrypted: null,
      deletedEventIds: [],
      deletedExpenseIds: [],
      pendingSync: false,
      updatedAt: new Date().toISOString()
    };
  }

  function saveCache(markPending = false) {
    if (markPending) {
      appData.pendingSync = true;
    }
    appData.updatedAt = new Date().toISOString();
    Storage.safeWriteLocal(KEYS.CACHE, appData);
    updateSyncBadge();
  }

  function refreshIcons() {
    if (window.lucide && typeof window.lucide.createIcons === 'function') {
      window.lucide.createIcons();
    }
  }

  function announceSR(text) {
    const el = document.getElementById('sr-announcer');
    if (el) {
      el.textContent = '';
      setTimeout(() => { el.textContent = text; }, 30);
    }
  }

  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const item = document.createElement('div');
    item.className = `toast-item ${type === 'error' ? 'toast-error' : type === 'success' ? 'toast-success' : ''}`;
    item.textContent = message;
    container.appendChild(item);
    announceSR(message);
    setTimeout(() => {
      item.remove();
    }, 3400);
  }

  // =========================================================================
  // TEMA CLARO / OSCURO (sincronizado con <meta name="color-scheme"> y .dark)
  // =========================================================================
  function getEffectiveTheme() {
    const stored = localStorage.getItem(KEYS.THEME);
    if (stored === 'dark' || stored === 'light') return stored;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function applyTheme(target) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const isDark = target === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    if (meta) {
      meta.content = target || 'light dark';
    }
    const iconName = isDark ? 'sun' : 'moon';
    ['btn-theme', 'btn-theme-auth'].forEach((id) => {
      const btn = document.getElementById(id);
      if (!btn) return;
      btn.textContent = '';
      const icon = document.createElement('i');
      icon.setAttribute('data-lucide', iconName);
      icon.className = 'w-4 h-4';
      btn.appendChild(icon);
    });
    refreshIcons();
  }

  function toggleTheme() {
    const current = getEffectiveTheme();
    const next = current === 'dark' ? 'light' : 'dark';
    const systemPref = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    try {
      if (next === systemPref) {
        localStorage.removeItem(KEYS.THEME);
      } else {
        localStorage.setItem(KEYS.THEME, next);
      }
    } catch (_e) {}
    applyTheme(next);
  }

  window.addEventListener('storage', (e) => {
    if (e.key === KEYS.THEME) {
      applyTheme(getEffectiveTheme());
    }
  });

  // =========================================================================
  // MODALES NATIVOS <dialog> Y CONFIRMACIÓN
  // =========================================================================
  function onById(id, eventName, handler) {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener(eventName, handler);
    }
  }

  function setupDialogFallbacks() {
    // Delegación global: captura clicks incluso en iconos SVG internos tras lucide.createIcons()
    document.addEventListener('click', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('[data-close-dialog]') : null;
      if (!btn) return;
      const dialogId = btn.getAttribute('data-close-dialog');
      const dialog = dialogId ? document.getElementById(dialogId) : null;
      if (dialog && dialog.open) {
        e.preventDefault();
        dialog.close();
      }
    });

    // Fallback de light-dismiss para navegadores sin `closedBy` (ej. Safari)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e, dialog); });
        dialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && isOutside(e, dialog)) dialog.close();
        });
      });
    }
  }

  function askConfirm(title, message, confirmLabel = 'Eliminar') {
    return new Promise((resolve) => {
      const dialog = document.getElementById('dialog-confirm');
      document.getElementById('confirm-title').textContent = title;
      document.getElementById('confirm-message').textContent = message;
      document.getElementById('confirm-accept-btn').textContent = confirmLabel;
      dialog.returnValue = '';

      const onClose = () => {
        const val = dialog.returnValue;
        dialog.returnValue = '';
        dialog.removeEventListener('close', onClose);
        resolve(val === 'confirm');
      };
      dialog.addEventListener('close', onClose);
      dialog.showModal();
    });
  }

  // =========================================================================
  // AUTENTICACIÓN (Firebase Auth · Google Sign-In con Allowlist)
  // =========================================================================
  function showAuthError(msg) {
    const el = document.getElementById('auth-error');
    if (!msg) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = msg;
    el.classList.remove('hidden');
    announceSR(msg);
  }

  function setAuthLoading(isLoading) {
    const btn = document.getElementById('btn-google-signin');
    const txt = document.getElementById('google-signin-text');
    const loadingEl = document.getElementById('auth-status-loading');
    if (btn) btn.disabled = isLoading;
    if (txt) txt.textContent = isLoading ? 'Conectando con Google...' : 'Iniciar sesión con Google';
    if (loadingEl) loadingEl.classList.toggle('hidden', !isLoading);
  }

  async function handleGoogleSignInClick() {
    showAuthError('');
    if (window.location.protocol === 'file:') {
      showAuthError('El inicio de sesión con Google requiere abrir la app vía HTTPS (GitHub Pages) o http://localhost.');
      return;
    }
    if (!firestoreReady) {
      showAuthError('Firebase aún está inicializando. Intenta en un segundo.');
      return;
    }
    setAuthLoading(true);
    try {
      await FirebaseStore.signInWithGoogle();
    } catch (err) {
      setAuthLoading(false);
      if (err && err.code === 'auth/popup-closed-by-user') {
        showAuthError('Inicio de sesión cancelado.');
        return;
      }
      if (err && err.code === 'auth/unauthorized-domain') {
        showAuthError('Dominio no autorizado en Firebase Auth. Abre la app desde la URL oficial de GitHub Pages.');
        return;
      }
      showAuthError(err?.message || 'No fue posible iniciar sesión con Google.');
    }
  }

  async function handleFirebaseUserChange(fbUser) {
    setAuthLoading(false);
    if (!fbUser) {
      cleanupSessionState();
      return;
    }

    const email = Auth.normalizeEmail(fbUser.email || '');
    const authorized = Auth.getAuthorizedUser(email);
    if (!authorized || !fbUser.emailVerified) {
      await FirebaseStore.signOut().catch(() => {});
      cleanupSessionState();
      showAuthError(`Acceso denegado: la cuenta "${email || 'desconocida'}" no está autorizada para Seguimiento Chris.`);
      return;
    }

    const saved = Storage.safeReadLocal(KEYS.SESSION, null);
    const preferredView = (saved && saved.email === authorized.email && saved.activeView)
      ? saved.activeView
      : (authorized.role === 'mama' ? 'mama' : 'papa');

    session = Auth.switchSessionView(Auth.createSession(authorized.email), preferredView);
    Storage.safeWriteLocal(KEYS.SESSION, session);
    showAuthError('');
    enterAuthenticatedApp();
  }

  function cleanupSessionState() {
    if (typeof unsubscribeFirestore === 'function') {
      unsubscribeFirestore();
      unsubscribeFirestore = null;
    }
    firestoreOnline = false;
    session = null;
    vaultPassphrase = '';
    unlockedIncidents = null;
    pendingIncidentAttachment = null;
    decryptedAttachmentCache.clear();
    activeTab = 'cal';
    Storage.safeRemoveLocal(KEYS.SESSION);
    document.getElementById('app-shell').classList.add('hidden');
    document.getElementById('auth-screen').classList.remove('hidden');
    updateSyncBadge();
  }

  async function logout() {
    await FirebaseStore.signOut().catch(() => {});
    cleanupSessionState();
    showToast('Sesión cerrada de forma segura.');
  }

  function enterAuthenticatedApp() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');
    applyPermissionsToUI();
    showTab(activeTab);
    renderAll();
    startFirestoreSubscriptions();
  }

  // =========================================================================
  // PERMISOS Y CAMBIO DE VISTA (MAMÁ ↔ VISTA PAPÁ)
  // =========================================================================
  function getActorLabel() {
    if (!session) return '';
    return session.activeView === 'papa' ? 'Papá' : 'Mamá';
  }

  function applyPermissionsToUI() {
    const perms = Auth.getPermissions(session);
    const headerUser = document.getElementById('header-user-label');
    headerUser.textContent = session
      ? `${session.displayName}${session.role === 'mama' && session.activeView === 'papa' ? ' · Simulando Vista Papá' : ''}`
      : '';

    const switchWrap = document.getElementById('mode-switch-wrap');
    switchWrap.classList.toggle('hidden', !perms.canSwitchView);
    if (perms.canSwitchView) {
      document.getElementById('btn-mode-mama').className = `mode-pill ${session.activeView === 'mama' ? 'active-mama' : ''}`;
      document.getElementById('btn-mode-papa').className = `mode-pill ${session.activeView === 'papa' ? 'active-papa' : ''}`;
    }

    document.getElementById('banner-papa').classList.toggle('hidden', session?.activeView !== 'papa');
    document.getElementById('btn-new-ev').classList.toggle('hidden', !perms.canManageEvents);
    document.getElementById('btn-exp-cal').classList.toggle('hidden', !perms.canExportCalendar);
    document.getElementById('tab-inc').classList.toggle('hidden', !perms.canAccessIncidents);
    document.getElementById('btn-manage-ev-cats').classList.toggle('hidden', !perms.canManageCategories);
    document.getElementById('ev-cat-hint').classList.toggle('hidden', !perms.canManageCategories);
    document.getElementById('btn-manage-gas-cats').classList.toggle('hidden', !perms.canManageCategories);
    document.getElementById('gas-cat-hint').classList.toggle('hidden', !perms.canManageCategories);

    if (!perms.canAccessIncidents && activeTab === 'inc') {
      showTab('cal');
    }
  }

  function handleSwitchView(targetView) {
    if (!session || !Auth.canSwitchToView(session, targetView)) return;
    session = Auth.switchSessionView(session, targetView);
    Storage.safeWriteLocal(KEYS.SESSION, session);
    if (targetView === 'papa') {
      // Al entrar en Vista Papá, limpiamos incidencias en memoria para máxima privacidad
      vaultPassphrase = '';
      unlockedIncidents = null;
    }
    applyPermissionsToUI();
    renderAll();
    showToast(targetView === 'papa' ? 'Vista Papá (Marvin) activada.' : 'Modo Mamá activado.');
  }

  function showTab(tab) {
    const perms = Auth.getPermissions(session);
    if (tab === 'inc' && !perms.canAccessIncidents) {
      tab = 'cal';
    }
    activeTab = tab;
    const tabs = ['cal', 'gas', 'inc'];
    tabs.forEach((t) => {
      const sec = document.getElementById(`sec-${t}`);
      const btn = document.getElementById(`tab-${t}`);
      const active = t === tab;
      sec.classList.toggle('hidden', !active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    if (tab === 'inc') {
      renderIncidentsPanel();
    }
  }

  // =========================================================================
  // POBLADO DINÁMICO Y CRUD DE CATEGORÍAS (Solo Mamá · Calendario y Gastos)
  // =========================================================================
  function populateSelectOptions(selectEl, items, { includeAll = false, allLabel = 'Todas las categorías', valueKey = 'id', labelKey = 'label', preferredValue = null } = {}) {
    if (!selectEl) return;
    const current = preferredValue !== null ? preferredValue : selectEl.value;
    selectEl.textContent = '';

    if (includeAll) {
      const allOpt = document.createElement('option');
      allOpt.value = 'all';
      allOpt.textContent = allLabel;
      selectEl.appendChild(allOpt);
    }

    (items || []).forEach((item) => {
      const opt = document.createElement('option');
      opt.value = item[valueKey];
      opt.textContent = item[labelKey];
      selectEl.appendChild(opt);
    });

    const values = Array.from(selectEl.options).map((o) => o.value);
    if (values.includes(current)) {
      selectEl.value = current;
    } else if (includeAll) {
      selectEl.value = 'all';
    } else if (values.length) {
      selectEl.value = values[0];
    }
  }

  function populateAllCategorySelects(preferred = {}) {
    const cats = Categories.normalizeCategoriesData(appData.categories);
    appData.categories = cats;

    populateSelectOptions(document.getElementById('filter-cat'), cats.events, {
      includeAll: true,
      allLabel: 'Todas las categorías',
      valueKey: 'id',
      labelKey: 'label'
    });
    populateSelectOptions(document.getElementById('ev-cat'), cats.events, {
      includeAll: false,
      valueKey: 'id',
      labelKey: 'label',
      preferredValue: preferred.evCat ?? null
    });
    populateSelectOptions(document.getElementById('filter-gas-cat'), cats.expenses, {
      includeAll: true,
      allLabel: 'Todas las categorías',
      valueKey: 'label',
      labelKey: 'label'
    });
    populateSelectOptions(document.getElementById('gas-cat'), cats.expenses, {
      includeAll: false,
      valueKey: 'label',
      labelKey: 'label',
      preferredValue: preferred.gasCat ?? null
    });
  }

  function resetCategoryForm() {
    document.getElementById('cat-edit-id').value = '';
    document.getElementById('cat-name-input').value = '';
    document.getElementById('cat-color-select').value = 'blue';
    document.getElementById('cat-form-heading').textContent = 'Nueva categoría';
    document.getElementById('btn-cat-submit-text').textContent = 'Agregar categoría';
    document.getElementById('btn-cat-cancel-edit').classList.add('hidden');
    const errEl = document.getElementById('cat-error');
    errEl.classList.add('hidden');
    errEl.textContent = '';
  }

  function openCategoriesCrudModal(kind) {
    const perms = Auth.getPermissions(session);
    if (!perms.canManageCategories) return;

    activeCategoryCrudKind = kind === 'expenses' ? 'expenses' : 'events';
    const isEvents = activeCategoryCrudKind === 'events';
    document.getElementById('dialog-categories-title').textContent = isEvents
      ? 'Categorías de Calendario'
      : 'Categorías de Boletas y Gastos';
    document.getElementById('dialog-categories-subtitle').textContent = isEvents
      ? 'Crea, edita o elimina categorías para actividades y visitas de Chris.'
      : 'Crea, edita o elimina categorías para clasificar las boletas en CLP.';

    document.getElementById('cat-color-wrap').classList.toggle('hidden', !isEvents);
    document.getElementById('cat-name-col').className = isEvents ? 'sm:col-span-2' : 'sm:col-span-3';
    resetCategoryForm();
    renderCategoriesCrudList();
    document.getElementById('dialog-categories').showModal();
    document.getElementById('cat-name-input').focus();
  }

  function renderCategoriesCrudList() {
    const listEl = document.getElementById('categories-crud-list');
    listEl.textContent = '';
    const isEvents = activeCategoryCrudKind === 'events';
    const cats = isEvents ? appData.categories.events : appData.categories.expenses;
    const records = isEvents ? appData.events : appData.expenses;
    const unitSingular = isEvents ? 'actividad' : 'boleta';
    const unitPlural = isEvents ? 'actividades' : 'boletas';

    cats.forEach((cat) => {
      const usage = Categories.countCategoryUsage(activeCategoryCrudKind, cat, records);
      const row = document.createElement('div');
      row.className = 'surface-card px-3 py-2.5 flex items-center justify-between gap-2';

      const left = document.createElement('div');
      left.className = 'flex items-center gap-2 min-w-0 flex-1 flex-wrap';

      if (isEvents) {
        const pill = document.createElement('span');
        pill.className = `cat-badge cat-color-${cat.color || 'slate'}`;
        pill.textContent = cat.label;
        left.appendChild(pill);
      } else {
        const nameEl = document.createElement('strong');
        nameEl.className = 'text-sm font-bold truncate';
        nameEl.textContent = cat.label;
        left.appendChild(nameEl);
      }

      const usageTag = document.createElement('span');
      usageTag.className = 'text-xs tabular-nums';
      usageTag.style.color = 'var(--text-secondary)';
      usageTag.textContent = `${usage} ${usage === 1 ? unitSingular : unitPlural}`;
      left.appendChild(usageTag);

      if (cat.protected) {
        const lockTag = document.createElement('span');
        lockTag.className = 'text-[11px] font-semibold px-2 py-0.5 rounded-full';
        lockTag.style.background = 'var(--bg-subtle)';
        lockTag.style.color = 'var(--text-secondary)';
        lockTag.textContent = 'Respaldo';
        left.appendChild(lockTag);
      }

      row.appendChild(left);

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-1 flex-shrink-0';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-base btn-soft btn-icon';
      editBtn.setAttribute('aria-label', `Editar categoría ${cat.label}`);
      editBtn.title = 'Editar categoría';
      const editIcon = document.createElement('i');
      editIcon.setAttribute('data-lucide', 'pencil');
      editIcon.className = 'w-4 h-4';
      editBtn.appendChild(editIcon);
      editBtn.addEventListener('click', () => {
        document.getElementById('cat-edit-id').value = cat.id;
        document.getElementById('cat-name-input').value = cat.label;
        if (isEvents) {
          document.getElementById('cat-color-select').value = cat.color || 'slate';
        }
        document.getElementById('cat-form-heading').textContent = `Editando "${cat.label}"`;
        document.getElementById('btn-cat-submit-text').textContent = 'Guardar cambios';
        document.getElementById('btn-cat-cancel-edit').classList.remove('hidden');
        document.getElementById('cat-error').classList.add('hidden');
        document.getElementById('cat-name-input').focus();
      });
      actions.appendChild(editBtn);

      if (!cat.protected) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-base btn-danger-soft btn-icon';
        delBtn.setAttribute('aria-label', `Eliminar categoría ${cat.label}`);
        delBtn.title = 'Eliminar categoría';
        const delIcon = document.createElement('i');
        delIcon.setAttribute('data-lucide', 'trash-2');
        delIcon.className = 'w-4 h-4';
        delBtn.appendChild(delIcon);
        delBtn.addEventListener('click', () => handleDeleteCategory(cat, usage));
        actions.appendChild(delBtn);
      }

      row.appendChild(actions);
      listEl.appendChild(row);
    });

    refreshIcons();
  }

  function handleSaveCategory(e) {
    e.preventDefault();
    const perms = Auth.getPermissions(session);
    if (!perms.canManageCategories) return;

    const errEl = document.getElementById('cat-error');
    errEl.classList.add('hidden');
    const editId = document.getElementById('cat-edit-id').value.trim();
    const label = document.getElementById('cat-name-input').value;
    const color = document.getElementById('cat-color-select').value;
    const isEvents = activeCategoryCrudKind === 'events';

    try {
      let preferred = {};
      let expensesChanged = false;

      if (isEvents) {
        if (editId) {
          const res = Categories.updateEventCategory(appData.categories.events, editId, { label, color });
          appData.categories.events = res.list;
          preferred.evCat = res.updated.id;
          showToast(`Categoría "${res.updated.label}" actualizada.`, 'success');
        } else {
          const res = Categories.createEventCategory(appData.categories.events, { label, color });
          appData.categories.events = res.list;
          preferred.evCat = res.created.id;
          showToast(`Categoría "${res.created.label}" creada.`, 'success');
        }
      } else {
        if (editId) {
          const res = Categories.updateExpenseCategory(
            appData.categories.expenses,
            editId,
            { label },
            appData.expenses
          );
          appData.categories.expenses = res.list;
          appData.expenses = res.expenses;
          expensesChanged = res.updatedCount > 0;
          preferred.gasCat = res.updated.label;
          showToast(`Categoría "${res.updated.label}" actualizada.`, 'success');
        } else {
          const res = Categories.createExpenseCategory(appData.categories.expenses, { label });
          appData.categories.expenses = res.list;
          preferred.gasCat = res.created.label;
          showToast(`Categoría "${res.created.label}" creada.`, 'success');
        }
      }

      saveCache(true);
      populateAllCategorySelects(preferred);
      resetCategoryForm();
      renderCategoriesCrudList();
      renderAll();
      persistCategoriesToFireDB();
      if (expensesChanged) {
        persistModifiedExpensesToFireDB(appData.expenses);
      }
    } catch (err) {
      errEl.textContent = err.message || 'No fue posible guardar la categoría.';
      errEl.classList.remove('hidden');
    }
  }

  async function handleDeleteCategory(cat, usage) {
    const perms = Auth.getPermissions(session);
    if (!perms.canManageCategories) return;

    const isEvents = activeCategoryCrudKind === 'events';
    const unit = usage === 1 ? (isEvents ? 'actividad' : 'boleta') : (isEvents ? 'actividades' : 'boletas');
    const detailMsg = usage > 0
      ? `Hay ${usage} ${unit} usando "${cat.label}". Se reasignarán automáticamente a "Otro" sin perder ningún dato.`
      : `¿Eliminar la categoría "${cat.label}"?`;

    const confirmed = await askConfirm('Eliminar categoría', detailMsg, 'Eliminar');
    if (!confirmed) return;

    try {
      let reassigned = 0;
      if (isEvents) {
        const res = Categories.deleteEventCategory(appData.categories.events, cat.id, appData.events);
        appData.categories.events = res.list;
        appData.events = res.events;
        reassigned = res.reassignedCount;
        populateAllCategorySelects({ evCat: document.getElementById('ev-cat').value === cat.id ? 'otro' : null });
      } else {
        const res = Categories.deleteExpenseCategory(appData.categories.expenses, cat.id, appData.expenses);
        appData.categories.expenses = res.list;
        appData.expenses = res.expenses;
        reassigned = res.reassignedCount;
        populateAllCategorySelects({ gasCat: document.getElementById('gas-cat').value === cat.label ? 'Otro' : null });
      }

      saveCache(true);
      resetCategoryForm();
      renderCategoriesCrudList();
      renderAll();
      showToast(
        reassigned > 0
          ? `Categoría "${cat.label}" eliminada (${reassigned} reasignado/s a "Otro").`
          : `Categoría "${cat.label}" eliminada.`
      );
      persistCategoriesToFireDB();
      if (reassigned > 0) {
        if (isEvents) {
          persistModifiedEventsToFireDB(appData.events.filter((e) => e.cat === 'otro'));
        } else {
          persistModifiedExpensesToFireDB(appData.expenses.filter((g) => g.cat === 'Otro'));
        }
      }
    } catch (err) {
      showToast(err.message || 'No se pudo eliminar la categoría.', 'error');
    }
  }

  // =========================================================================
  // RENDERIZADO SEGURO — CALENDARIO Y RUTINAS (Cero innerHTML inseguro)
  // =========================================================================
  function renderEvents() {
    const perms = Auth.getPermissions(session);
    const cat = document.getElementById('filter-cat').value;
    const query = document.getElementById('search-cal').value;
    const list = Events.filterEvents(appData.events, {
      category: cat,
      query,
      categories: appData.categories.events
    });

    const container = document.getElementById('events-list');
    container.textContent = '';

    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'surface-card p-8 text-center text-sm';
      empty.style.color = 'var(--text-secondary)';
      empty.textContent = 'No hay actividades que coincidan con el filtro actual.';
      container.appendChild(empty);
      return;
    }

    list.forEach((ev) => {
      const card = document.createElement('article');
      card.className = 'surface-card p-4 space-y-3';

      // Cabecera de actividad
      const topRow = document.createElement('div');
      topRow.className = 'flex items-start justify-between gap-2';

      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1';

      const badgeRow = document.createElement('div');
      badgeRow.className = 'flex items-center gap-2 flex-wrap mb-1';

      const evCatMeta = Categories.findEventCategory(appData.categories.events, ev.cat);
      const badge = document.createElement('span');
      badge.className = `cat-badge cat-color-${evCatMeta.color || 'slate'}`;
      badge.textContent = evCatMeta.label;
      badgeRow.appendChild(badge);

      const prog = Events.getRoutineProgress(ev);
      const progBadge = document.createElement('span');
      progBadge.className = 'text-xs font-bold tabular-nums';
      progBadge.style.color = prog.done === prog.total ? 'var(--success-color)' : 'var(--text-secondary)';
      progBadge.textContent = `${prog.done}/${prog.total} rutinas`;
      badgeRow.appendChild(progBadge);
      info.appendChild(badgeRow);

      const titleEl = document.createElement('h2');
      titleEl.className = 'text-base font-bold leading-snug break-words';
      titleEl.textContent = ev.title;
      info.appendChild(titleEl);

      const meta = document.createElement('p');
      meta.className = 'text-xs font-medium mt-0.5 tabular-nums';
      meta.style.color = 'var(--text-secondary)';
      meta.textContent = `📅 ${ev.date} · ⏰ ${ev.start} – ${ev.end}`;
      info.appendChild(meta);

      topRow.appendChild(info);

      if (perms.canManageEvents) {
        const actions = document.createElement('div');
        actions.className = 'flex items-center gap-1.5 no-print flex-shrink-0';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn-base btn-soft btn-icon';
        editBtn.setAttribute('aria-label', `Editar ${ev.title}`);
        editBtn.title = 'Editar actividad';
        const editIcon = document.createElement('i');
        editIcon.setAttribute('data-lucide', 'pencil');
        editIcon.className = 'w-4 h-4';
        editBtn.appendChild(editIcon);
        editBtn.addEventListener('click', () => openEventModal(ev));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-base btn-danger-soft btn-icon';
        delBtn.setAttribute('aria-label', `Eliminar ${ev.title}`);
        delBtn.title = 'Eliminar actividad';
        const delIcon = document.createElement('i');
        delIcon.setAttribute('data-lucide', 'trash-2');
        delIcon.className = 'w-4 h-4';
        delBtn.appendChild(delIcon);
        delBtn.addEventListener('click', () => deleteEvent(ev));

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);
        topRow.appendChild(actions);
      }

      card.appendChild(topRow);

      // Barra visual de avance de rutinas
      const track = document.createElement('div');
      track.className = 'progress-track';
      const fill = document.createElement('div');
      fill.className = 'progress-fill';
      fill.style.width = `${prog.percent}%`;
      track.appendChild(fill);
      card.appendChild(track);

      // Chips de rutinas diarias
      const routinesWrap = document.createElement('div');
      routinesWrap.className = 'flex flex-wrap gap-2 pt-1';

      ROUTINE_META.forEach((rm) => {
        const done = Boolean(ev.routines && ev.routines[rm.key]);
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'routine-chip';
        chip.setAttribute('aria-pressed', done ? 'true' : 'false');
        chip.textContent = `${rm.emoji} ${rm.label}`;
        chip.addEventListener('click', () => handleToggleRoutine(ev.id, rm.key));
        routinesWrap.appendChild(chip);
      });
      card.appendChild(routinesWrap);

      // Campos de detalle de cuidado
      const detailsBox = document.createElement('div');
      detailsBox.className = 'subtle-box p-3 space-y-2';

      const detailFields = [
        { field: 'foodDetail', placeholder: '🍽 ¿Qué comió Chris?', label: 'Detalle de comida' },
        { field: 'napDetail', placeholder: '😴 Siesta (ej: 14:00 a 15:30)', label: 'Detalle de siesta' },
        { field: 'notes', placeholder: '📝 Notas de la visita / cuidados', label: 'Notas de cuidado' }
      ];

      detailFields.forEach((df) => {
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.className = 'field-input text-sm';
        inp.placeholder = df.placeholder;
        inp.setAttribute('data-focus-key', `ev:${ev.id}:${df.field}`);
        inp.setAttribute('aria-label', `${df.label} para ${ev.title}`);
        inp.value = ev[df.field] || '';
        inp.addEventListener('input', (e) => handleDetailInput(ev.id, df.field, e.target.value, savedTag));
        inp.addEventListener('blur', handleDetailBlur);
        detailsBox.appendChild(inp);
      });

      const savedTag = document.createElement('div');
      savedTag.className = 'text-xs font-bold';
      savedTag.style.color = 'var(--success-color)';
      savedTag.textContent = ev.updatedBy ? `✓ Guardado (${ev.updatedBy})` : '';
      detailsBox.appendChild(savedTag);

      card.appendChild(detailsBox);
      container.appendChild(card);
    });

    refreshIcons();
  }

  function handleToggleRoutine(eventId, routineKey) {
    const idx = appData.events.findIndex((e) => e.id === eventId);
    if (idx === -1) return;
    appData.events[idx] = Events.toggleEventRoutine(appData.events[idx], routineKey, getActorLabel());
    saveCache(true);
    renderEvents();
    persistRoutinePatchToFireDB(appData.events[idx]);
  }

  function handleDetailInput(eventId, field, value, savedTagEl) {
    const idx = appData.events.findIndex((e) => e.id === eventId);
    if (idx === -1) return;
    appData.events[idx] = Events.updateEventDetail(appData.events[idx], field, value, getActorLabel());
    if (savedTagEl) {
      savedTagEl.textContent = `✓ Guardado (${appData.events[idx].updatedBy})`;
    }
    detailHasUnsyncedChanges = true;
    dirtyDetailEventIds.add(eventId);
    saveCache(true);
  }

  function handleDetailBlur() {
    if (!detailHasUnsyncedChanges) return;
    detailHasUnsyncedChanges = false;
    const idsToFlush = [...dirtyDetailEventIds];
    dirtyDetailEventIds.clear();
    idsToFlush.forEach((evId) => {
      const ev = appData.events.find((e) => e.id === evId);
      if (ev) persistRoutinePatchToFireDB(ev);
    });
  }

  function renderPreservingFocus(renderFn) {
    const active = document.activeElement;
    let snapshot = null;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
      const focusKey = active.getAttribute('data-focus-key');
      const id = active.id;
      if (focusKey || id) {
        snapshot = {
          focusKey,
          id,
          value: active.value,
          start: typeof active.selectionStart === 'number' ? active.selectionStart : null,
          end: typeof active.selectionEnd === 'number' ? active.selectionEnd : null,
          direction: active.selectionDirection || 'none'
        };
      }
    }

    renderFn();

    if (!snapshot) return;
    let target = null;
    if (snapshot.focusKey) {
      target = document.querySelector(`[data-focus-key="${CSS.escape(snapshot.focusKey)}"]`);
    } else if (snapshot.id) {
      target = document.getElementById(snapshot.id);
    }
    if (!target) return;

    if (detailHasUnsyncedChanges && snapshot.focusKey && snapshot.focusKey.startsWith('ev:')) {
      target.value = snapshot.value;
    }
    try {
      target.focus({ preventScroll: true });
      if (snapshot.start !== null && snapshot.end !== null && typeof target.setSelectionRange === 'function') {
        const maxLen = target.value.length;
        target.setSelectionRange(
          Math.min(snapshot.start, maxLen),
          Math.min(snapshot.end, maxLen),
          snapshot.direction
        );
      }
    } catch (_e) {}
  }

  function buildDaysGrid() {
    const grid = document.getElementById('days-grid');
    grid.textContent = '';
    DAY_NAMES.forEach((name, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'day-pill';
      btn.setAttribute('aria-pressed', selectedWeeklyDays.includes(i) ? 'true' : 'false');
      btn.textContent = name;
      btn.addEventListener('click', () => {
        if (selectedWeeklyDays.includes(i)) {
          if (selectedWeeklyDays.length > 1) {
            selectedWeeklyDays = selectedWeeklyDays.filter((d) => d !== i);
          }
        } else {
          selectedWeeklyDays = [...selectedWeeklyDays, i];
        }
        buildDaysGrid();
      });
      grid.appendChild(btn);
    });
  }

  function toggleFreqFields() {
    const freq = document.getElementById('ev-freq').value;
    document.getElementById('ev-weekly-days-box').classList.toggle('hidden', freq !== 'weekly');
    document.getElementById('ev-repeat-count-box').classList.toggle('hidden', freq === 'none');
  }

  function openEventModal(editingEvent = null) {
    const perms = Auth.getPermissions(session);
    if (!perms.canManageEvents) return;

    const dialog = document.getElementById('dialog-event');
    const errEl = document.getElementById('ev-error');
    errEl.classList.add('hidden');
    errEl.textContent = '';

    populateAllCategorySelects({
      evCat: editingEvent ? editingEvent.cat : (appData.categories.events[0]?.id || 'visita')
    });
    document.getElementById('dialog-event-title').textContent = editingEvent ? 'Editar actividad' : 'Nueva actividad / visita';
    document.getElementById('ev-id').value = editingEvent ? String(editingEvent.id) : '';
    document.getElementById('ev-title').value = editingEvent ? editingEvent.title : '';
    document.getElementById('ev-date').value = editingEvent ? editingEvent.date : Events.formatLocalDate();
    document.getElementById('ev-start').value = editingEvent ? editingEvent.start : '10:00';
    document.getElementById('ev-end').value = editingEvent ? editingEvent.end : '18:00';
    document.getElementById('ev-freq').value = 'none';
    document.getElementById('ev-count').value = '6';
    document.getElementById('ev-recurrence-wrap').classList.toggle('hidden', Boolean(editingEvent));

    const startDay = new Date(`${document.getElementById('ev-date').value}T12:00:00`).getDay();
    selectedWeeklyDays = [Number.isNaN(startDay) ? 6 : startDay];
    buildDaysGrid();
    toggleFreqFields();
    dialog.showModal();
  }

  function handleSaveEvent(e) {
    e.preventDefault();
    const perms = Auth.getPermissions(session);
    if (!perms.canManageEvents) return;

    const errEl = document.getElementById('ev-error');
    errEl.classList.add('hidden');

    const editId = document.getElementById('ev-id').value;
    const payload = {
      title: document.getElementById('ev-title').value,
      cat: document.getElementById('ev-cat').value,
      date: document.getElementById('ev-date').value,
      start: document.getElementById('ev-start').value,
      end: document.getElementById('ev-end').value,
      freq: editId ? 'none' : document.getElementById('ev-freq').value,
      count: Number(document.getElementById('ev-count').value || 2),
      weeklyDays: selectedWeeklyDays
    };

    const validation = Events.validateEventInput(payload);
    if (!validation.valid) {
      errEl.textContent = validation.errors.join(' ');
      errEl.classList.remove('hidden');
      return;
    }

    let savedEvents = [];
    if (editId) {
      const idx = appData.events.findIndex((ev) => String(ev.id) === editId);
      if (idx !== -1) {
        appData.events[idx] = {
          ...appData.events[idx],
          title: payload.title.trim(),
          cat: payload.cat,
          date: payload.date,
          start: payload.start,
          end: payload.end,
          updatedAt: new Date().toISOString()
        };
        savedEvents = [appData.events[idx]];
      }
      showToast('Actividad actualizada.', 'success');
    } else {
      const created = Events.createEventsFromInput(payload, new Date(), Date.now(), appData.categories.events);
      appData.events = Events.sortEvents([...appData.events, ...created]);
      savedEvents = created;
      showToast(
        created.length > 1 ? `${created.length} actividades periódicas agregadas.` : 'Actividad agregada al calendario.',
        'success'
      );
    }

    saveCache(true);
    document.getElementById('dialog-event').close();
    renderEvents();
    persistModifiedEventsToFireDB(savedEvents);
  }

  async function deleteEvent(ev) {
    const perms = Auth.getPermissions(session);
    if (!perms.canManageEvents) return;
    const confirmed = await askConfirm('Eliminar actividad', `¿Eliminar "${ev.title}" del ${ev.date}?`);
    if (!confirmed) return;
    appData.events = appData.events.filter((x) => x.id !== ev.id);
    saveCache(true);
    renderEvents();
    showToast('Actividad eliminada.');
    runFireWrite(() => FirebaseStore.deleteEvent(ev.id));
  }

  async function copySummary() {
    const cat = document.getElementById('filter-cat').value;
    const query = document.getElementById('search-cal').value;
    const visible = Events.filterEvents(appData.events, { category: cat, query });
    const text = Events.formatWhatsAppSummary(visible, 10);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Resumen copiado listo para pegar en WhatsApp.', 'success');
    } catch (_e) {
      showToast('No fue posible acceder al portapapeles en este navegador.', 'error');
    }
  }

  // =========================================================================
  // RENDERIZADO SEGURO — BOLETAS Y GASTOS (CLP + Propiedad Marvin/Mamá)
  // =========================================================================
  function renderExpenses() {
    const stats = Expenses.computeExpenseStats(appData.expenses);
    document.getElementById('stat-total').textContent = Expenses.formatCLP(stats.total);
    document.getElementById('stat-mama').textContent = Expenses.formatCLP(stats.mama);
    document.getElementById('stat-marvin').textContent = Expenses.formatCLP(stats.marvin);
    document.getElementById('stat-diff').textContent = Expenses.formatCLP(stats.diff);
    document.getElementById('stat-balance-label').textContent =
      stats.leader === 'Empate' ? 'Balance igualado' : `Diferencia (${stats.leader})`;

    const list = Expenses.filterExpenses(appData.expenses, {
      who: document.getElementById('filter-who').value,
      cat: document.getElementById('filter-gas-cat').value,
      month: document.getElementById('filter-gas-month').value,
      query: document.getElementById('search-gas').value
    });

    const container = document.getElementById('gastos-list');
    container.textContent = '';

    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'surface-card p-8 text-center text-sm';
      empty.style.color = 'var(--text-secondary)';
      empty.textContent = 'No hay boletas registradas con los filtros seleccionados.';
      container.appendChild(empty);
      return;
    }

    list.forEach((g) => {
      const canModify = Expenses.canModifyExpense(session, g);

      const card = document.createElement('article');
      card.className = 'surface-card p-4 flex items-start justify-between gap-3 flex-wrap sm:flex-nowrap';

      const left = document.createElement('div');
      left.className = 'flex items-start gap-3 flex-1 min-w-0';

      if (g.img) {
        const imgBtn = document.createElement('button');
        imgBtn.type = 'button';
        imgBtn.className = 'p-0 border-0 bg-transparent flex-shrink-0 rounded-lg';
        imgBtn.setAttribute('aria-label', `Ver comprobante de ${g.desc}`);
        const img = document.createElement('img');
        img.src = g.img;
        img.alt = `Boleta ${g.desc}`;
        img.className = 'receipt-thumb';
        imgBtn.appendChild(img);
        imgBtn.addEventListener('click', () => openLightbox(g.img, `${g.desc} (${Expenses.formatCLP(g.amount)})`));
        left.appendChild(imgBtn);
      }

      const body = document.createElement('div');
      body.className = 'min-w-0 flex-1 space-y-1';

      const topLine = document.createElement('div');
      topLine.className = 'flex items-center gap-2 flex-wrap';

      const ownerBadge = document.createElement('span');
      ownerBadge.className = `cat-badge ${g.who === 'Mamá' ? 'cat-visita' : 'badge-papa'}`;
      ownerBadge.textContent = g.who;
      topLine.appendChild(ownerBadge);

      const amountStrong = document.createElement('strong');
      amountStrong.className = 'text-base font-extrabold tabular-nums';
      amountStrong.textContent = Expenses.formatCLP(g.amount);
      topLine.appendChild(amountStrong);

      const descSpan = document.createElement('span');
      descSpan.className = 'text-sm font-semibold break-words';
      descSpan.textContent = `— ${g.desc}`;
      topLine.appendChild(descSpan);

      body.appendChild(topLine);

      const metaDate = document.createElement('p');
      metaDate.className = 'text-xs tabular-nums';
      metaDate.style.color = 'var(--text-secondary)';
      metaDate.textContent = `📅 ${g.date}`;
      body.appendChild(metaDate);

      // Selector de categoría editable únicamente si el usuario tiene permiso sobre esta boleta
      const catSelect = document.createElement('select');
      catSelect.className = 'field-input text-xs mt-1';
      catSelect.style.minHeight = '36px';
      catSelect.style.maxWidth = '230px';
      catSelect.setAttribute('aria-label', `Categoría del gasto ${g.desc}`);
      catSelect.disabled = !canModify;
      const expenseCats = appData.categories.expenses.map((c) => c.label);
      if (g.cat && !expenseCats.includes(g.cat)) {
        expenseCats.push(g.cat);
      }
      expenseCats.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        opt.selected = g.cat === c;
        catSelect.appendChild(opt);
      });
      catSelect.addEventListener('change', (e) => {
        if (!Expenses.canModifyExpense(session, g)) return;
        g.cat = e.target.value;
        g.updatedAt = new Date().toISOString();
        saveCache(true);
        renderExpenses();
        runFireWrite(() => FirebaseStore.saveExpense(g));
      });
      body.appendChild(catSelect);

      left.appendChild(body);
      card.appendChild(left);

      if (canModify) {
        const actions = document.createElement('div');
        actions.className = 'flex items-center gap-1.5 no-print flex-shrink-0';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn-base btn-soft btn-icon';
        editBtn.setAttribute('aria-label', `Editar boleta ${g.desc}`);
        editBtn.title = 'Editar boleta';
        const editIcon = document.createElement('i');
        editIcon.setAttribute('data-lucide', 'pencil');
        editIcon.className = 'w-4 h-4';
        editBtn.appendChild(editIcon);
        editBtn.addEventListener('click', () => openExpenseModal(g));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-base btn-danger-soft btn-icon';
        delBtn.setAttribute('aria-label', `Eliminar boleta ${g.desc}`);
        delBtn.title = 'Eliminar boleta';
        const delIcon = document.createElement('i');
        delIcon.setAttribute('data-lucide', 'trash-2');
        delIcon.className = 'w-4 h-4';
        delBtn.appendChild(delIcon);
        delBtn.addEventListener('click', () => deleteExpense(g));

        actions.appendChild(editBtn);
        actions.appendChild(delBtn);
        card.appendChild(actions);
      }

      container.appendChild(card);
    });

    refreshIcons();
  }

  function openLightbox(imgSrc, titleText, downloadName = 'boleta-chris.jpg') {
    const dialog = document.getElementById('dialog-lightbox');
    document.getElementById('lightbox-title').textContent = titleText || 'Comprobante de boleta';
    document.getElementById('lightbox-img').src = imgSrc;
    const dl = document.getElementById('lightbox-download');
    dl.href = imgSrc;
    dl.setAttribute('download', downloadName || 'boleta-chris.jpg');
    dialog.showModal();
  }

  function openExpenseModal(editing = null) {
    const perms = Auth.getPermissions(session);
    if (editing && !Expenses.canModifyExpense(session, editing)) {
      showToast('Solo puedes editar las boletas registradas por ti.', 'error');
      return;
    }

    const dialog = document.getElementById('dialog-expense');
    const errEl = document.getElementById('gas-error');
    errEl.classList.add('hidden');

    document.getElementById('dialog-expense-title').textContent = editing ? 'Editar boleta / gasto' : 'Registrar boleta / gasto';
    document.getElementById('gas-id').value = editing ? String(editing.id) : '';
    resetReceiptFileInputs();
    currentReceiptDataUrl = editing ? (editing.img || '') : '';

    const prevWrap = document.getElementById('gas-preview-wrap');
    const prevImg = document.getElementById('gas-preview');
    const prevName = document.getElementById('gas-preview-name');
    if (currentReceiptDataUrl) {
      prevImg.src = currentReceiptDataUrl;
      prevName.textContent = 'Comprobante adjunto';
      prevWrap.classList.remove('hidden');
    } else {
      prevName.textContent = '';
      prevWrap.classList.add('hidden');
    }

    const whoSelect = document.getElementById('gas-who');
    whoSelect.value = editing ? editing.who : (perms.canSelectExpenseOwner ? 'Mamá' : 'Marvin');
    whoSelect.disabled = !perms.canSelectExpenseOwner;

    populateAllCategorySelects({
      gasCat: editing ? editing.cat : (appData.categories.expenses[0]?.label || 'Alimentación')
    });
    document.getElementById('gas-amount').value = editing ? String(editing.amount) : '';
    document.getElementById('gas-date').value = editing ? editing.date : Events.formatLocalDate();
    document.getElementById('gas-desc').value = editing ? editing.desc : '';

    dialog.showModal();
  }

  function resetReceiptFileInputs() {
    const cam = document.getElementById('gas-file-camera');
    const gal = document.getElementById('gas-file-gallery');
    if (cam) cam.value = '';
    if (gal) gal.value = '';
  }

  function handleReceiptFileChange(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const check = Expenses.validateReceiptFile(file);
    if (!check.valid) {
      resetReceiptFileInputs();
      showToast(check.error, 'error');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      resetReceiptFileInputs();
      showToast('No fue posible leer la imagen seleccionada.', 'error');
    };
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => {
        resetReceiptFileInputs();
        showToast('La imagen está dañada o en un formato no soportado por el navegador.', 'error');
      };
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxW = 800;
        const scale = Math.min(1, maxW / img.width);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        currentReceiptDataUrl = canvas.toDataURL('image/jpeg', 0.72);
        const prev = document.getElementById('gas-preview');
        prev.src = currentReceiptDataUrl;
        document.getElementById('gas-preview-name').textContent = file.name || 'Comprobante adjunto';
        document.getElementById('gas-preview-wrap').classList.remove('hidden');
        resetReceiptFileInputs();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function handleSaveExpense(e) {
    e.preventDefault();
    const errEl = document.getElementById('gas-error');
    errEl.classList.add('hidden');

    const editId = document.getElementById('gas-id').value;
    const payload = {
      who: document.getElementById('gas-who').value,
      amount: Number(document.getElementById('gas-amount').value),
      date: document.getElementById('gas-date').value,
      desc: document.getElementById('gas-desc').value,
      cat: document.getElementById('gas-cat').value,
      img: currentReceiptDataUrl
    };

    const validation = Expenses.validateExpenseInput(payload);
    if (!validation.valid) {
      errEl.textContent = validation.errors.join(' ');
      errEl.classList.remove('hidden');
      return;
    }

    let savedExpense = null;
    if (editId) {
      const idx = appData.expenses.findIndex((g) => String(g.id) === editId);
      if (idx !== -1 && Expenses.canModifyExpense(session, appData.expenses[idx])) {
        const perms = Auth.getPermissions(session);
        appData.expenses[idx] = {
          ...appData.expenses[idx],
          who: perms.canSelectExpenseOwner ? payload.who : appData.expenses[idx].who,
          amount: Math.round(payload.amount),
          date: payload.date,
          desc: payload.desc.trim(),
          cat: payload.cat,
          img: currentReceiptDataUrl,
          updatedAt: new Date().toISOString()
        };
        savedExpense = appData.expenses[idx];
        showToast('Boleta actualizada.', 'success');
      }
    } else {
      const created = Expenses.createExpense(payload, session, new Date(), Date.now(), appData.categories.expenses);
      appData.expenses.unshift(created);
      savedExpense = created;
      showToast('Boleta registrada correctamente.', 'success');
    }

    saveCache(true);
    document.getElementById('dialog-expense').close();
    renderExpenses();
    if (savedExpense) {
      runFireWrite(() => FirebaseStore.saveExpense(savedExpense));
    }
  }

  async function deleteExpense(g) {
    if (!Expenses.canModifyExpense(session, g)) {
      showToast('No tienes permiso para eliminar esta boleta.', 'error');
      return;
    }
    const confirmed = await askConfirm(
      'Eliminar boleta',
      `¿Eliminar el gasto "${g.desc}" por ${Expenses.formatCLP(g.amount)}?`
    );
    if (!confirmed) return;
    appData.expenses = appData.expenses.filter((x) => x.id !== g.id);
    saveCache(true);
    renderExpenses();
    showToast('Boleta eliminada.');
    runFireWrite(() => FirebaseStore.deleteExpense(g.id));
  }

  // =========================================================================
  // INCIDENCIAS PRIVADAS CIFRADAS AES-GCM (EXCLUSIVO MAMÁ)
  // =========================================================================
  function renderIncidentsPanel() {
    if (!Incidents.hasIncidentsAccess(session)) return;
    const locked = unlockedIncidents === null;
    document.getElementById('inc-vault-lock').classList.toggle('hidden', !locked);
    document.getElementById('inc-content').classList.toggle('hidden', locked);

    const hasExistingEncrypted = Boolean(appData.incidentsEncrypted && appData.incidentsEncrypted.ciphertext);
    document.getElementById('inc-vault-btn-text').textContent = hasExistingEncrypted
      ? 'Desbloquear bóveda'
      : 'Crear clave y abrir bóveda';

    if (!locked) {
      renderIncidentsList();
    }
    refreshIcons();
  }

  async function handleUnlockVault(e) {
    e.preventDefault();
    if (!Incidents.hasIncidentsAccess(session)) return;

    const keyInput = document.getElementById('inc-vault-key');
    const pass = keyInput.value.trim();
    if (pass.length < 4) {
      showToast('Ingresa una clave privada de al menos 4 caracteres.', 'error');
      return;
    }

    try {
      if (appData.incidentsEncrypted && appData.incidentsEncrypted.ciphertext) {
        unlockedIncidents = await Incidents.decryptIncidents(appData.incidentsEncrypted, pass);
      } else {
        unlockedIncidents = [];
        appData.incidentsEncrypted = await Incidents.encryptIncidents(unlockedIncidents, pass);
        saveCache(true);
      }
      vaultPassphrase = pass;
      keyInput.value = '';
      renderIncidentsPanel();
      showToast('Bóveda privada de incidencias desbloqueada.', 'success');
    } catch (err) {
      showToast(err.message || 'Clave incorrecta.', 'error');
    }
  }

  function lockIncidentsVault() {
    vaultPassphrase = '';
    unlockedIncidents = null;
    pendingIncidentAttachment = null;
    decryptedAttachmentCache.clear();
    renderIncidentsPanel();
    showToast('Bóveda de incidencias bloqueada.');
  }

  function resetIncidentFileInputs() {
    const cam = document.getElementById('inc-file-camera');
    const gal = document.getElementById('inc-file-gallery');
    if (cam) cam.value = '';
    if (gal) gal.value = '';
  }

  function renderIncidentAttachmentPreview() {
    const wrap = document.getElementById('inc-doc-preview-wrap');
    const imgEl = document.getElementById('inc-doc-preview-img');
    const pdfEl = document.getElementById('inc-doc-preview-pdf');
    const nameEl = document.getElementById('inc-doc-preview-name');
    const metaEl = document.getElementById('inc-doc-preview-meta');

    if (!pendingIncidentAttachment || pendingIncidentAttachment.mode === 'removed' || !pendingIncidentAttachment.meta) {
      wrap.classList.add('hidden');
      imgEl.classList.add('hidden');
      imgEl.removeAttribute('src');
      pdfEl.classList.add('hidden');
      nameEl.textContent = '';
      metaEl.textContent = '';
      return;
    }

    const { meta, dataUrl } = pendingIncidentAttachment;
    nameEl.textContent = meta.name || 'Documento adjunto';
    const typeLabel = meta.kind === 'pdf' ? 'PDF cifrado' : 'Imagen cifrada';
    metaEl.textContent = meta.size ? `${typeLabel} · ${Incidents.formatFileSize(meta.size)}` : typeLabel;

    if (meta.kind === 'pdf') {
      imgEl.classList.add('hidden');
      imgEl.removeAttribute('src');
      pdfEl.classList.remove('hidden');
    } else {
      pdfEl.classList.add('hidden');
      const cached = dataUrl || decryptedAttachmentCache.get(meta.id)?.dataUrl || '';
      if (cached) {
        imgEl.src = cached;
        imgEl.classList.remove('hidden');
      } else {
        imgEl.classList.add('hidden');
      }
    }

    wrap.classList.remove('hidden');
    refreshIcons();
  }

  function openPdfDocument(dataUrl, fileName) {
    try {
      const base64 = String(dataUrl).split(',')[1] || '';
      const binary = atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i += 1) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);
      const win = window.open(blobUrl, '_blank', 'noopener,noreferrer');
      if (!win) {
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = fileName || 'documento-incidencia.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        showToast('Documento PDF descargado.', 'success');
      }
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    } catch (_err) {
      showToast('No fue posible abrir el archivo PDF.', 'error');
    }
  }

  async function loadDecryptedIncidentAttachment(attachmentMeta) {
    if (!Incidents.hasIncidentsAccess(session) || !vaultPassphrase) {
      throw new Error('Desbloquea la bóveda privada para ver este documento.');
    }
    if (!attachmentMeta || !attachmentMeta.id) {
      throw new Error('Documento adjunto inválido.');
    }
    if (decryptedAttachmentCache.has(attachmentMeta.id)) {
      return decryptedAttachmentCache.get(attachmentMeta.id);
    }
    const encryptedDoc = await FirebaseStore.getIncidentAttachment(attachmentMeta.id);
    if (!encryptedDoc) {
      throw new Error('No se encontró el documento cifrado en FireDB.');
    }
    const decrypted = await Incidents.decryptAttachment(encryptedDoc, vaultPassphrase);
    decryptedAttachmentCache.set(attachmentMeta.id, decrypted);
    return decrypted;
  }

  async function openIncidentAttachmentViewer(attachmentMeta, incidentTitle) {
    if (!Incidents.hasIncidentsAccess(session) || !attachmentMeta || !attachmentMeta.id) return;
    try {
      if (!decryptedAttachmentCache.has(attachmentMeta.id)) {
        showToast('Descifrando documento privado...', 'info');
      }
      const doc = await loadDecryptedIncidentAttachment(attachmentMeta);
      const label = incidentTitle ? `${incidentTitle} · ${doc.name}` : doc.name;
      if (doc.kind === 'pdf') {
        openPdfDocument(doc.dataUrl, doc.name);
      } else {
        openLightbox(doc.dataUrl, label, doc.name || 'documento-incidencia.jpg');
      }
    } catch (err) {
      showToast(err?.message || 'No fue posible abrir el documento adjunto.', 'error');
    }
  }

  function handleIncidentFileChange(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    const check = Incidents.validateDocumentFile(file);
    if (!check.valid) {
      resetIncidentFileInputs();
      showToast(check.error, 'error');
      return;
    }

    const previousId = pendingIncidentAttachment?.previousId || pendingIncidentAttachment?.meta?.id || null;

    if (check.kind === 'pdf') {
      const reader = new FileReader();
      reader.onerror = () => {
        resetIncidentFileInputs();
        showToast('No fue posible leer el archivo PDF seleccionado.', 'error');
      };
      reader.onload = (ev) => {
        const dataUrl = String(ev.target.result || '');
        if (!dataUrl.startsWith('data:application/pdf;base64,')) {
          resetIncidentFileInputs();
          showToast('El archivo seleccionado no es un PDF válido.', 'error');
          return;
        }
        const newId = Incidents.generateAttachmentId(Date.now());
        pendingIncidentAttachment = {
          mode: 'new',
          previousId,
          dataUrl,
          meta: Incidents.normalizeAttachmentMeta({
            id: newId,
            name: file.name || 'documento.pdf',
            mime: 'application/pdf',
            kind: 'pdf',
            size: file.size
          })
        };
        renderIncidentAttachmentPreview();
        resetIncidentFileInputs();
      };
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      resetIncidentFileInputs();
      showToast('No fue posible leer la imagen seleccionada.', 'error');
    };
    reader.onload = (ev) => {
      const img = new Image();
      img.onerror = () => {
        resetIncidentFileInputs();
        showToast('La imagen está dañada o en un formato no soportado por el navegador.', 'error');
      };
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = Incidents.DOC_IMAGE_MAX_DIM || 1200;
        const largest = Math.max(img.width, img.height) || 1;
        const scale = Math.min(1, maxDim / largest);
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);

        let dataUrl = canvas.toDataURL('image/jpeg', Incidents.DOC_IMAGE_QUALITY || 0.78);
        if (dataUrl.length > 620 * 1024) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.62);
        }
        const approxBytes = Math.round((dataUrl.length * 3) / 4);
        const rawName = String(file.name || 'documento.jpg').replace(/\.[^.]+$/, '') + '.jpg';
        const newId = Incidents.generateAttachmentId(Date.now());
        pendingIncidentAttachment = {
          mode: 'new',
          previousId,
          dataUrl,
          meta: Incidents.normalizeAttachmentMeta({
            id: newId,
            name: rawName,
            mime: 'image/jpeg',
            kind: 'image',
            size: approxBytes
          })
        };
        renderIncidentAttachmentPreview();
        resetIncidentFileInputs();
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  }

  function renderIncidentsList() {
    if (!Incidents.hasIncidentsAccess(session) || unlockedIncidents === null) return;
    const list = Incidents.filterIncidents(unlockedIncidents, {
      type: document.getElementById('filter-inc-type').value,
      query: document.getElementById('search-inc').value
    });

    const container = document.getElementById('inc-list');
    container.textContent = '';

    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'surface-card p-8 text-center text-sm';
      empty.style.color = 'var(--text-secondary)';
      empty.textContent = 'Sin incidencias registradas.';
      container.appendChild(empty);
      return;
    }

    list.forEach((inc) => {
      const card = document.createElement('article');
      card.className = 'surface-card p-4 flex items-start justify-between gap-3';

      const info = document.createElement('div');
      info.className = 'min-w-0 flex-1 space-y-1';

      const head = document.createElement('div');
      head.className = 'flex items-center gap-2 flex-wrap';

      const badge = document.createElement('span');
      badge.className = 'cat-badge cat-medico';
      badge.textContent = inc.type;
      head.appendChild(badge);

      const title = document.createElement('strong');
      title.className = 'text-sm font-bold break-words';
      title.textContent = inc.title;
      head.appendChild(title);
      info.appendChild(head);

      const dateEl = document.createElement('p');
      dateEl.className = 'text-xs tabular-nums';
      dateEl.style.color = 'var(--text-secondary)';
      dateEl.textContent = `📅 ${inc.date}`;
      info.appendChild(dateEl);

      if (inc.notes) {
        const notesEl = document.createElement('p');
        notesEl.className = 'text-sm whitespace-pre-wrap break-words pt-1';
        notesEl.textContent = inc.notes;
        info.appendChild(notesEl);
      }

      if (inc.attachment && inc.attachment.id) {
        const docWrap = document.createElement('div');
        docWrap.className = 'pt-2 no-print';

        const docBtn = document.createElement('button');
        docBtn.type = 'button';
        docBtn.className = 'btn-base btn-soft text-xs max-w-full';
        docBtn.setAttribute('aria-label', `Ver documento adjunto ${inc.attachment.name || ''}`);

        const docIcon = document.createElement('i');
        docIcon.setAttribute('data-lucide', inc.attachment.kind === 'pdf' ? 'file-text' : 'paperclip');
        docIcon.className = 'w-3.5 h-3.5 flex-shrink-0';
        docBtn.appendChild(docIcon);

        const docLabel = document.createElement('span');
        docLabel.className = 'truncate';
        const prefix = inc.attachment.kind === 'pdf' ? 'Ver PDF' : 'Ver foto';
        docLabel.textContent = `${prefix}: ${inc.attachment.name || 'Documento'}`;
        docBtn.appendChild(docLabel);

        docBtn.addEventListener('click', () => openIncidentAttachmentViewer(inc.attachment, inc.title));
        docWrap.appendChild(docBtn);
        info.appendChild(docWrap);
      }

      card.appendChild(info);

      const actions = document.createElement('div');
      actions.className = 'flex items-center gap-1.5 no-print flex-shrink-0';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-base btn-soft btn-icon';
      editBtn.setAttribute('aria-label', `Editar incidencia ${inc.title}`);
      const editIcon = document.createElement('i');
      editIcon.setAttribute('data-lucide', 'pencil');
      editIcon.className = 'w-4 h-4';
      editBtn.appendChild(editIcon);
      editBtn.addEventListener('click', () => openIncidentModal(inc));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-base btn-danger-soft btn-icon';
      delBtn.setAttribute('aria-label', `Eliminar incidencia ${inc.title}`);
      const delIcon = document.createElement('i');
      delIcon.setAttribute('data-lucide', 'trash-2');
      delIcon.className = 'w-4 h-4';
      delBtn.appendChild(delIcon);
      delBtn.addEventListener('click', () => deleteIncident(inc));

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);
      card.appendChild(actions);

      container.appendChild(card);
    });

    refreshIcons();
  }

  function setIncidentSaveBusy(busy) {
    isSavingIncident = Boolean(busy);
    const saveBtn = document.getElementById('btn-save-inc');
    if (saveBtn) {
      saveBtn.disabled = isSavingIncident;
      saveBtn.textContent = isSavingIncident ? 'Guardando...' : 'Guardar incidencia';
    }
  }

  function closeIncidentModal() {
    const dialog = document.getElementById('dialog-incident');
    setIncidentSaveBusy(false);
    pendingIncidentAttachment = null;
    resetIncidentFileInputs();
    if (dialog && dialog.open) {
      dialog.close();
    }
  }

  function openIncidentModal(editing = null) {
    if (!Incidents.hasIncidentsAccess(session) || unlockedIncidents === null) return;
    const dialog = document.getElementById('dialog-incident');
    setIncidentSaveBusy(false);
    document.getElementById('inc-error').classList.add('hidden');
    document.getElementById('dialog-incident-title').textContent = editing ? 'Editar incidencia privada' : 'Nueva incidencia privada';
    document.getElementById('inc-id').value = editing ? String(editing.id) : '';
    document.getElementById('inc-date').value = editing ? editing.date : Events.formatLocalDate();
    document.getElementById('inc-type').value = editing ? editing.type : 'Retraso';
    document.getElementById('inc-title').value = editing ? editing.title : '';
    document.getElementById('inc-notes').value = editing ? editing.notes : '';
    resetIncidentFileInputs();

    if (editing && editing.attachment && editing.attachment.id) {
      pendingIncidentAttachment = {
        mode: 'existing',
        meta: Incidents.normalizeAttachmentMeta(editing.attachment),
        dataUrl: decryptedAttachmentCache.get(editing.attachment.id)?.dataUrl || '',
        previousId: editing.attachment.id
      };
      renderIncidentAttachmentPreview();

      if (pendingIncidentAttachment.meta.kind === 'image' && !pendingIncidentAttachment.dataUrl) {
        const targetId = editing.attachment.id;
        loadDecryptedIncidentAttachment(pendingIncidentAttachment.meta)
          .then((doc) => {
            if (pendingIncidentAttachment && pendingIncidentAttachment.mode === 'existing' && pendingIncidentAttachment.meta?.id === targetId) {
              pendingIncidentAttachment.dataUrl = doc.dataUrl;
              renderIncidentAttachmentPreview();
            }
          })
          .catch(() => {});
      }
    } else {
      pendingIncidentAttachment = null;
      renderIncidentAttachmentPreview();
    }

    dialog.showModal();
  }

  async function persistEncryptedIncidents() {
    if (!Incidents.hasIncidentsAccess(session) || !vaultPassphrase) return;
    appData.incidentsEncrypted = await Incidents.encryptIncidents(unlockedIncidents, vaultPassphrase);
    saveCache(true);
    runFireWrite(() => FirebaseStore.saveIncidentsVault(appData.incidentsEncrypted));
  }

  async function handleSaveIncident(e) {
    e.preventDefault();
    if (isSavingIncident) return;
    if (!Incidents.hasIncidentsAccess(session) || unlockedIncidents === null) {
      showToast('Desbloquea la bóveda privada para guardar incidencias.', 'error');
      return;
    }

    const errEl = document.getElementById('inc-error');
    errEl.classList.add('hidden');

    const editId = document.getElementById('inc-id').value;
    const payload = {
      date: document.getElementById('inc-date').value,
      type: document.getElementById('inc-type').value,
      title: document.getElementById('inc-title').value,
      notes: document.getElementById('inc-notes').value
    };

    const validation = Incidents.validateIncidentInput(payload);
    if (!validation.valid) {
      errEl.textContent = validation.errors.join(' ');
      errEl.classList.remove('hidden');
      return;
    }

    setIncidentSaveBusy(true);
    try {
      let attachmentMeta = null;
      let attachmentIdToDelete = null;
      let newAttachmentToUpload = null;

      if (pendingIncidentAttachment && pendingIncidentAttachment.mode === 'new') {
        const meta = pendingIncidentAttachment.meta;
        const encryptedDoc = await Incidents.encryptAttachment(
          {
            name: meta.name,
            mime: meta.mime,
            kind: meta.kind,
            dataUrl: pendingIncidentAttachment.dataUrl
          },
          vaultPassphrase
        );
        decryptedAttachmentCache.set(meta.id, {
          name: meta.name,
          mime: meta.mime,
          kind: meta.kind,
          dataUrl: pendingIncidentAttachment.dataUrl
        });
        newAttachmentToUpload = { id: meta.id, encryptedDoc };
        attachmentMeta = meta;
        if (pendingIncidentAttachment.previousId && pendingIncidentAttachment.previousId !== meta.id) {
          attachmentIdToDelete = pendingIncidentAttachment.previousId;
        }
      } else if (pendingIncidentAttachment && pendingIncidentAttachment.mode === 'existing') {
        attachmentMeta = pendingIncidentAttachment.meta;
      } else if (pendingIncidentAttachment && pendingIncidentAttachment.mode === 'removed') {
        attachmentMeta = null;
        attachmentIdToDelete = pendingIncidentAttachment.previousId || null;
      }

      if (editId) {
        const idx = unlockedIncidents.findIndex((x) => String(x.id) === editId);
        if (idx !== -1) {
          unlockedIncidents[idx] = {
            ...unlockedIncidents[idx],
            date: payload.date,
            type: payload.type,
            title: payload.title.trim(),
            notes: payload.notes.trim(),
            attachment: attachmentMeta,
            updatedAt: new Date().toISOString()
          };
        }
      } else {
        const created = Incidents.createIncident(
          { ...payload, attachment: attachmentMeta },
          session,
          new Date(),
          Date.now()
        );
        unlockedIncidents.unshift(created);
      }

      appData.incidentsEncrypted = await Incidents.encryptIncidents(unlockedIncidents, vaultPassphrase);
      saveCache(true);

      if (attachmentIdToDelete) {
        decryptedAttachmentCache.delete(attachmentIdToDelete);
      }

      const vaultSnapshot = appData.incidentsEncrypted;
      runFireWrite(async () => {
        if (newAttachmentToUpload) {
          await FirebaseStore.saveIncidentAttachment(
            newAttachmentToUpload.id,
            newAttachmentToUpload.encryptedDoc
          );
        }
        await FirebaseStore.saveIncidentsVault(vaultSnapshot);
        if (attachmentIdToDelete) {
          await FirebaseStore.deleteIncidentAttachment(attachmentIdToDelete);
        }
      });

      closeIncidentModal();
      renderIncidentsList();
      showToast(
        editId ? 'Incidencia actualizada y cifrada.' : 'Incidencia guardada de forma cifrada.',
        'success'
      );
    } catch (err) {
      const msg = err?.message || 'No fue posible cifrar y guardar la incidencia.';
      errEl.textContent = msg;
      errEl.classList.remove('hidden');
      showToast(msg, 'error');
    } finally {
      setIncidentSaveBusy(false);
    }
  }

  async function deleteIncident(inc) {
    if (!Incidents.hasIncidentsAccess(session) || unlockedIncidents === null) return;
    const confirmed = await askConfirm('Eliminar incidencia', `¿Eliminar la incidencia "${inc.title}"?`);
    if (!confirmed) return;
    unlockedIncidents = unlockedIncidents.filter((x) => x.id !== inc.id);
    await persistEncryptedIncidents();
    if (inc.attachment && inc.attachment.id) {
      decryptedAttachmentCache.delete(inc.attachment.id);
      runFireWrite(() => FirebaseStore.deleteIncidentAttachment(inc.attachment.id));
    }
    renderIncidentsList();
    showToast('Incidencia eliminada.');
  }

  // =========================================================================
  // SINCRONIZACIÓN EN TIEMPO REAL CON CLOUD FIRESTORE (FireDB)
  // =========================================================================
  function updateSyncBadge(statusOverride = null) {
    const dot = document.getElementById('sync-dot');
    const txt = document.getElementById('sync-text');
    if (!dot || !txt) return;

    if (statusOverride === 'syncing') {
      dot.style.background = 'var(--accent-color)';
      txt.textContent = 'Guardando en FireDB...';
      return;
    }
    if (!firestoreReady || !session) {
      dot.style.background = 'var(--warning-color)';
      txt.textContent = 'Conectando FireDB...';
      return;
    }
    if (appData.pendingSync || !firestoreOnline) {
      dot.style.background = 'var(--warning-color)';
      txt.textContent = 'Sin conexión (caché local)';
      return;
    }
    dot.style.background = 'var(--success-color)';
    txt.textContent = 'FireDB conectado';
  }

  async function runFireWrite(taskFn) {
    if (!firestoreReady || !session) return;
    syncQueues.events.inFlight = true;
    updateSyncBadge('syncing');
    try {
      await taskFn();
      firestoreOnline = true;
      appData.pendingSync = false;
      saveCache(false);
    } catch (err) {
      appData.pendingSync = true;
      saveCache(true);
      showToast(err?.message || 'Error al guardar en FireDB (respaldado localmente).', 'error');
    } finally {
      syncQueues.events.inFlight = false;
      updateSyncBadge();
    }
  }

  function persistRoutinePatchToFireDB(ev) {
    runFireWrite(() => FirebaseStore.patchEventRoutines(ev));
  }

  function persistModifiedEventsToFireDB(list) {
    if (!Array.isArray(list) || !list.length) return;
    runFireWrite(async () => {
      for (const ev of list) {
        await FirebaseStore.saveEvent(ev);
      }
    });
  }

  function persistModifiedExpensesToFireDB(list) {
    if (!Array.isArray(list) || !list.length) return;
    runFireWrite(async () => {
      for (const g of list) {
        await FirebaseStore.saveExpense(g);
      }
    });
  }

  function persistCategoriesToFireDB() {
    runFireWrite(() => FirebaseStore.saveCategories(appData.categories));
  }

  function ensureImmutableLocalBackup() {
    const existingBackup = Storage.safeReadLocal(KEYS.PRE_FIREDB_BACKUP, null);
    const cacheV1 = Storage.safeReadLocal(KEYS.CACHE, null);
    const legacyV1 = Storage.safeReadLocal(KEYS.LEGACY_V1, null);
    const recovered = FirebaseStore.extractRecoverableLocalData(cacheV1, legacyV1, existingBackup, '');
    const hasData =
      recovered.events.length > 0 ||
      recovered.expenses.length > 0 ||
      Boolean(recovered.incidentsEncrypted && recovered.incidentsEncrypted.ciphertext);
    if (!existingBackup && hasData) {
      Storage.safeWriteLocal(KEYS.PRE_FIREDB_BACKUP, {
        ...recovered,
        capturedAt: new Date().toISOString()
      });
    }
    return recovered;
  }

  function startFirestoreSubscriptions() {
    if (!firestoreReady || !session) return;
    if (typeof unsubscribeFirestore === 'function') {
      unsubscribeFirestore();
      unsubscribeFirestore = null;
    }
    updateSyncBadge('syncing');

    const localRecoverable = FirebaseStore.extractRecoverableLocalData(
      Storage.safeReadLocal(KEYS.CACHE, null),
      Storage.safeReadLocal(KEYS.LEGACY_V1, null),
      Storage.safeReadLocal(KEYS.PRE_FIREDB_BACKUP, null),
      session.email
    );
    let firstEventsSnap = true;
    let firstExpensesSnap = true;

    unsubscribeFirestore = FirebaseStore.subscribeAll({
      isMama: session.role === 'mama',
      onEvents: (remoteEvents) => {
        firestoreOnline = true;
        if (firstEventsSnap) {
          firstEventsSnap = false;
          const missingLocal = FirebaseStore.findMissingForRemote(localRecoverable.events, remoteEvents);
          if (missingLocal.length > 0 && session.role === 'mama') {
            appData.events = Events.sortEvents(
              FirebaseStore.mergeRemoteWithLocalRecovery(remoteEvents, localRecoverable.events)
            );
            persistModifiedEventsToFireDB(missingLocal);
            showToast(`Rescatadas ${missingLocal.length} actividad(es) locales hacia FireDB.`, 'success');
          } else {
            appData.events = Events.sortEvents(remoteEvents);
          }
        } else if (dirtyDetailEventIds.size > 0) {
          const reconciled = Storage.reconcileAfterSync(appData.events, remoteEvents, []);
          appData.events = Events.sortEvents(reconciled.items);
        } else {
          appData.events = Events.sortEvents(remoteEvents);
        }
        appData.pendingSync = false;
        saveCache(false);
        renderPreservingFocus(renderEvents);
      },
      onExpenses: (remoteExpenses) => {
        firestoreOnline = true;
        if (firstExpensesSnap) {
          firstExpensesSnap = false;
          const missingLocal = FirebaseStore.findMissingForRemote(localRecoverable.expenses, remoteExpenses);
          const allowedMissing = missingLocal.filter(
            (g) => session.role === 'mama' || String(g.createdByEmail || '').toLowerCase() === session.email
          );
          if (allowedMissing.length > 0) {
            appData.expenses = FirebaseStore.mergeRemoteWithLocalRecovery(remoteExpenses, allowedMissing);
            persistModifiedExpensesToFireDB(allowedMissing);
            showToast(`Rescatadas ${allowedMissing.length} boleta(s) locales hacia FireDB.`, 'success');
          } else {
            appData.expenses = remoteExpenses;
          }
        } else {
          appData.expenses = remoteExpenses;
        }
        appData.pendingSync = false;
        saveCache(false);
        renderPreservingFocus(renderExpenses);
      },
      onCategories: (remoteCats) => {
        firestoreOnline = true;
        if (remoteCats) {
          appData.categories = Categories.normalizeCategoriesData(remoteCats);
          populateAllCategorySelects();
          saveCache(false);
          renderPreservingFocus(renderAll);
        }
      },
      onVault: (remoteVault) => {
        firestoreOnline = true;
        if (remoteVault && remoteVault.ciphertext) {
          appData.incidentsEncrypted = remoteVault;
          saveCache(false);
          if (activeTab === 'inc') renderIncidentsPanel();
        } else if (session.role === 'mama' && localRecoverable.incidentsEncrypted?.ciphertext) {
          appData.incidentsEncrypted = localRecoverable.incidentsEncrypted;
          runFireWrite(() => FirebaseStore.saveIncidentsVault(localRecoverable.incidentsEncrypted));
        }
      },
      onError: (_col, err) => {
        if (err && err.code === 'permission-denied') {
          showToast('Permiso denegado por reglas de FireDB para esta operación.', 'error');
        }
        updateSyncBadge();
      }
    });
  }

  // =========================================================================
  // CONFIGURACIÓN, MIGRACIÓN A FIREDB Y RESPALDO JSON
  // =========================================================================
  function showFbStatus(message, isError = false) {
    const el = document.getElementById('fb-status-msg');
    if (!message) {
      el.classList.add('hidden');
      el.textContent = '';
      return;
    }
    el.textContent = message;
    el.style.background = isError ? 'var(--danger-soft)' : 'var(--success-soft)';
    el.style.color = isError ? 'var(--danger-color)' : 'var(--success-color)';
    el.classList.remove('hidden');
  }

  function openSettingsModal() {
    document.getElementById('fb-project-label').textContent = FIREBASE_CONFIG?.projectId || 'seguimiento-chris-app';
    document.getElementById('fb-user-email-label').textContent = session ? session.email : '—';
    const badge = document.getElementById('fb-settings-badge');
    badge.textContent = firestoreOnline ? 'FireDB Conectado' : 'Modo Caché Local';
    badge.className = `cat-badge ${firestoreOnline ? 'cat-color-green' : 'cat-color-amber'}`;

    const recoverable = FirebaseStore.extractRecoverableLocalData(
      Storage.safeReadLocal(KEYS.CACHE, null),
      Storage.safeReadLocal(KEYS.LEGACY_V1, null),
      Storage.safeReadLocal(KEYS.PRE_FIREDB_BACKUP, null),
      session ? session.email : ''
    );
    document.getElementById('fb-recovery-summary').textContent =
      `Respaldo local detectado en este dispositivo: ${recoverable.events.length} actividad(es) y ${recoverable.expenses.length} boleta(s).`;

    showFbStatus('');
    document.getElementById('settings-backup-section').classList.toggle('hidden', !session);
    document.getElementById('dialog-settings').showModal();
  }

  async function handleRecoverLocalBackup() {
    if (!session || !firestoreReady) return;
    const recoverable = FirebaseStore.extractRecoverableLocalData(
      Storage.safeReadLocal(KEYS.CACHE, null),
      Storage.safeReadLocal(KEYS.LEGACY_V1, null),
      Storage.safeReadLocal(KEYS.PRE_FIREDB_BACKUP, null),
      session.email
    );
    if (!recoverable.events.length && !recoverable.expenses.length && !recoverable.incidentsEncrypted) {
      showFbStatus('No se encontraron registros previos pendientes en la memoria de este navegador.', false);
      return;
    }
    showFbStatus('Rescatando respaldo local hacia Cloud Firestore...', false);
    try {
      const res = await FirebaseStore.migrateLocalData({
        events: recoverable.events,
        expenses: recoverable.expenses,
        categories: recoverable.categories,
        incidentsEncrypted: recoverable.incidentsEncrypted,
        isMama: session.role === 'mama',
        userEmail: session.email
      });
      showFbStatus(`✓ Rescate completado: ${res.uploaded} registro(s) subidos a FireDB sin duplicar.`, false);
      showToast(`Rescate local completado (${res.uploaded} registros).`, 'success');
    } catch (err) {
      showFbStatus(err?.message || 'Error al rescatar respaldo local.', true);
    }
  }

  async function handleMigrateLocalToFireDB() {
    if (!session || !firestoreReady) return;
    showFbStatus('Subiendo registros locales permitidos a Cloud Firestore...', false);
    try {
      const res = await FirebaseStore.migrateLocalData({
        events: appData.events,
        expenses: appData.expenses,
        categories: appData.categories,
        incidentsEncrypted: appData.incidentsEncrypted,
        isMama: session.role === 'mama',
        userEmail: session.email
      });
      showFbStatus(`✓ ${res.uploaded} registro(s) sincronizados en Cloud Firestore.`, false);
      showToast(`Migración a FireDB completada (${res.uploaded} registros).`, 'success');
    } catch (err) {
      showFbStatus(err?.message || 'Error al migrar datos a FireDB.', true);
      showToast('Error al subir datos a FireDB.', 'error');
    }
  }

  function handleExportJsonBackup() {
    const perms = Auth.getPermissions(session);
    const exportObj = {
      exportedAt: new Date().toISOString(),
      events: appData.events,
      expenses: appData.expenses,
      categories: appData.categories,
      incidentsEncrypted: perms.canAccessIncidents ? appData.incidentsEncrypted : null
    };
    const blob = new Blob([JSON.stringify(exportObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `respaldo-chris-${Events.formatLocalDate()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast('Respaldo JSON descargado.', 'success');
  }

  function handleImportJsonBackup(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        if (Array.isArray(parsed.events)) {
          appData.events = Events.sortEvents(Storage.mergeByIdAndTimestamp(appData.events, parsed.events, []));
        }
        if (Array.isArray(parsed.expenses)) {
          appData.expenses = Storage.mergeByIdAndTimestamp(appData.expenses, parsed.expenses, []);
        }
        if (parsed.categories) {
          appData.categories = Categories.normalizeCategoriesData(parsed.categories);
          populateAllCategorySelects();
        }
        const perms = Auth.getPermissions(session);
        if (perms.canAccessIncidents && parsed.incidentsEncrypted) {
          appData.incidentsEncrypted = parsed.incidentsEncrypted;
        }
        saveCache(true);
        renderAll();
        if (session && firestoreReady) {
          await FirebaseStore.migrateLocalData({
            events: appData.events,
            expenses: appData.expenses,
            categories: appData.categories,
            incidentsEncrypted: perms.canAccessIncidents ? appData.incidentsEncrypted : null,
            isMama: session.role === 'mama',
            userEmail: session.email
          });
        }
        showToast('Respaldo JSON importado y sincronizado en FireDB.', 'success');
      } catch (_err) {
        showToast('El archivo seleccionado no es un respaldo JSON válido.', 'error');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  }

  function renderAll() {
    if (!session) return;
    renderEvents();
    renderExpenses();
    if (activeTab === 'inc') {
      renderIncidentsPanel();
    }
  }

  // =========================================================================
  // INICIALIZACIÓN Y ENLACE DE EVENTOS
  // =========================================================================
  function bindEvents() {
    setupDialogFallbacks();

    document.getElementById('btn-theme').addEventListener('click', toggleTheme);
    document.getElementById('btn-theme-auth').addEventListener('click', toggleTheme);
    document.getElementById('btn-print').addEventListener('click', () => window.print());
    document.getElementById('btn-settings').addEventListener('click', openSettingsModal);
    document.getElementById('btn-logout').addEventListener('click', logout);
    document.getElementById('btn-sync-status').addEventListener('click', openSettingsModal);

    // Acceso Google Sign-In
    document.getElementById('btn-google-signin').addEventListener('click', handleGoogleSignInClick);

    // Cambio de vista (solo Mamá)
    document.getElementById('btn-mode-mama').addEventListener('click', () => handleSwitchView('mama'));
    document.getElementById('btn-mode-papa').addEventListener('click', () => handleSwitchView('papa'));

    // Pestañas
    document.getElementById('tab-cal').addEventListener('click', () => showTab('cal'));
    document.getElementById('tab-gas').addEventListener('click', () => showTab('gas'));
    document.getElementById('tab-inc').addEventListener('click', () => showTab('inc'));

    // Calendario
    document.getElementById('btn-new-ev').addEventListener('click', () => openEventModal(null));
    document.getElementById('btn-copy-summary').addEventListener('click', copySummary);
    document.getElementById('btn-exp-cal').addEventListener('click', () => {
      if (!Auth.getPermissions(session).canExportCalendar) return;
      Exporter.triggerCsvDownload(
        'calendario-chris.csv',
        Exporter.buildCalendarRows(appData.events, appData.categories.events)
      );
      showToast('Calendario exportado a Excel (CSV).', 'success');
    });
    document.getElementById('filter-cat').addEventListener('change', renderEvents);
    document.getElementById('search-cal').addEventListener('input', renderEvents);
    document.getElementById('ev-freq').addEventListener('change', toggleFreqFields);
    document.getElementById('form-event').addEventListener('submit', handleSaveEvent);

    // CRUD Categorías: clic derecho (contextmenu) + botón auxiliar (solo Mamá)
    document.getElementById('ev-cat-wrap').addEventListener('contextmenu', (e) => {
      if (!Auth.getPermissions(session).canManageCategories) return;
      e.preventDefault();
      openCategoriesCrudModal('events');
    });
    document.getElementById('btn-manage-ev-cats').addEventListener('click', () => openCategoriesCrudModal('events'));

    document.getElementById('gas-cat-wrap').addEventListener('contextmenu', (e) => {
      if (!Auth.getPermissions(session).canManageCategories) return;
      e.preventDefault();
      openCategoriesCrudModal('expenses');
    });
    document.getElementById('btn-manage-gas-cats').addEventListener('click', () => openCategoriesCrudModal('expenses'));
    document.getElementById('form-category').addEventListener('submit', handleSaveCategory);
    document.getElementById('btn-cat-cancel-edit').addEventListener('click', resetCategoryForm);

    // Boletas y Gastos
    document.getElementById('btn-new-gas').addEventListener('click', () => openExpenseModal(null));
    document.getElementById('btn-exp-gas').addEventListener('click', () => {
      if (!Auth.getPermissions(session).canExportExpenses) return;
      Exporter.triggerCsvDownload('boletas-gastos-chris.csv', Exporter.buildExpensesRows(appData.expenses));
      showToast('Gastos exportados a Excel (CSV).', 'success');
    });
    document.getElementById('filter-who').addEventListener('change', renderExpenses);
    document.getElementById('filter-gas-cat').addEventListener('change', renderExpenses);
    document.getElementById('filter-gas-month').addEventListener('change', renderExpenses);
    document.getElementById('search-gas').addEventListener('input', renderExpenses);
    document.getElementById('gas-file-camera').addEventListener('change', handleReceiptFileChange);
    document.getElementById('gas-file-gallery').addEventListener('change', handleReceiptFileChange);
    document.getElementById('gas-preview').addEventListener('click', () => {
      if (currentReceiptDataUrl) {
        openLightbox(currentReceiptDataUrl, document.getElementById('gas-preview-name').textContent || 'Vista previa de boleta');
      }
    });
    document.getElementById('btn-remove-gas-photo').addEventListener('click', () => {
      currentReceiptDataUrl = '';
      resetReceiptFileInputs();
      document.getElementById('gas-preview-name').textContent = '';
      document.getElementById('gas-preview-wrap').classList.add('hidden');
    });
    document.getElementById('form-expense').addEventListener('submit', handleSaveExpense);

    // Incidencias
    document.getElementById('inc-vault-form').addEventListener('submit', handleUnlockVault);
    document.getElementById('btn-lock-inc').addEventListener('click', lockIncidentsVault);
    document.getElementById('btn-new-inc').addEventListener('click', () => openIncidentModal(null));
    document.getElementById('btn-exp-inc').addEventListener('click', () => {
      if (!Incidents.hasIncidentsAccess(session) || unlockedIncidents === null) return;
      Exporter.triggerCsvDownload('incidencias-chris.csv', Exporter.buildIncidentsRows(unlockedIncidents));
      showToast('Incidencias exportadas a Excel (CSV).', 'success');
    });
    onById('filter-inc-type', 'change', renderIncidentsList);
    onById('search-inc', 'input', renderIncidentsList);
    onById('inc-file-camera', 'change', handleIncidentFileChange);
    onById('inc-file-gallery', 'change', handleIncidentFileChange);
    onById('inc-doc-preview-img', 'click', () => {
      if (!pendingIncidentAttachment || !pendingIncidentAttachment.meta) return;
      if (pendingIncidentAttachment.mode === 'new' && pendingIncidentAttachment.dataUrl) {
        openLightbox(pendingIncidentAttachment.dataUrl, pendingIncidentAttachment.meta.name, pendingIncidentAttachment.meta.name);
      } else if (pendingIncidentAttachment.mode === 'existing') {
        openIncidentAttachmentViewer(pendingIncidentAttachment.meta, document.getElementById('inc-title').value || 'Documento adjunto');
      }
    });
    onById('btn-preview-inc-doc', 'click', () => {
      if (!pendingIncidentAttachment || !pendingIncidentAttachment.meta) return;
      if (pendingIncidentAttachment.mode === 'new' && pendingIncidentAttachment.dataUrl) {
        if (pendingIncidentAttachment.meta.kind === 'pdf') {
          openPdfDocument(pendingIncidentAttachment.dataUrl, pendingIncidentAttachment.meta.name);
        } else {
          openLightbox(pendingIncidentAttachment.dataUrl, pendingIncidentAttachment.meta.name, pendingIncidentAttachment.meta.name);
        }
      } else if (pendingIncidentAttachment.mode === 'existing') {
        openIncidentAttachmentViewer(pendingIncidentAttachment.meta, document.getElementById('inc-title').value || 'Documento adjunto');
      }
    });
    onById('btn-remove-inc-doc', 'click', () => {
      const previousId = pendingIncidentAttachment?.previousId || (pendingIncidentAttachment?.mode === 'existing' ? pendingIncidentAttachment.meta?.id : null);
      pendingIncidentAttachment = previousId ? { mode: 'removed', meta: null, previousId } : null;
      resetIncidentFileInputs();
      renderIncidentAttachmentPreview();
    });
    onById('btn-cancel-inc', 'click', closeIncidentModal);
    onById('dialog-incident', 'close', () => {
      setIncidentSaveBusy(false);
      pendingIncidentAttachment = null;
      resetIncidentFileInputs();
    });
    onById('form-incident', 'submit', handleSaveIncident);

    // Configuración FireDB y Respaldo
    document.getElementById('btn-migrate-local').addEventListener('click', handleMigrateLocalToFireDB);
    document.getElementById('btn-recover-local').addEventListener('click', handleRecoverLocalBackup);
    document.getElementById('btn-export-backup').addEventListener('click', handleExportJsonBackup);
    document.getElementById('input-import-backup').addEventListener('change', handleImportJsonBackup);

    // Respaldo de seguridad al cambiar de app o bloquear pantalla en celular
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && detailHasUnsyncedChanges) {
        handleDetailBlur();
      }
    });
  }

  async function init() {
    ensureImmutableLocalBackup();
    applyTheme(getEffectiveTheme());
    populateAllCategorySelects();
    bindEvents();
    refreshIcons();

    setAuthLoading(true);
    try {
      await FirebaseStore.init(FIREBASE_CONFIG);
      firestoreReady = true;
      FirebaseStore.onAuthChanged(handleFirebaseUserChange);
    } catch (err) {
      setAuthLoading(false);
      showAuthError(err?.message || 'No fue posible conectar con Cloud Firestore.');
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
