(function () {
  'use strict';

  const Auth = window.ChrisAuth;
  const Categories = window.ChrisCategories;
  const Events = window.ChrisEvents;
  const Expenses = window.ChrisExpenses;
  const Incidents = window.ChrisIncidents;
  const Exporter = window.ChrisExport;
  const Storage = window.ChrisStorage;

  const KEYS = {
    THEME: 'chris_theme',
    SESSION: 'chris_session',
    GH_CONFIG: 'chris_gh_config',
    PINS: 'chris_pins',
    CACHE: 'chris_cache_v1'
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
  let syncInFlight = false;
  let detailHasUnsyncedChanges = false;
  let activeCategoryCrudKind = 'events'; // 'events' | 'expenses'
  const syncQueues = {
    events: { inFlight: false, queued: false },
    expenses: { inFlight: false, queued: false }
  };

  const shas = {
    events: null,
    expenses: null,
    incidents: null,
    config: null,
    categories: null
  };

  let pinsStore = Storage.safeReadLocal(KEYS.PINS, {});
  let ghConfig = { ...Storage.DEFAULT_CONFIG, ...(Storage.safeReadLocal(KEYS.GH_CONFIG, {}) || {}) };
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
  function setupDialogFallbacks() {
    document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dialog = document.getElementById(btn.getAttribute('data-close-dialog'));
        if (dialog && dialog.open) dialog.close();
      });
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
  // AUTENTICACIÓN (Correo autorizado + PIN PBKDF2)
  // =========================================================================
  function updateAuthFormForEmail() {
    const emailInput = document.getElementById('auth-email');
    const confirmGroup = document.getElementById('auth-pin-confirm-group');
    const confirmInput = document.getElementById('auth-pin-confirm');
    const modeBadge = document.getElementById('auth-pin-mode-badge');
    const submitText = document.getElementById('auth-submit-text');
    const pinLabel = document.getElementById('auth-pin-label');

    const user = Auth.getAuthorizedUser(emailInput.value);
    const needsSetup = Boolean(user && !pinsStore[user.email]);

    confirmGroup.classList.toggle('hidden', !needsSetup);
    modeBadge.classList.toggle('hidden', !needsSetup);
    confirmInput.required = needsSetup;
    pinLabel.textContent = needsSetup ? 'Crea tu PIN personal (4 a 12 dígitos)' : 'PIN personal (4 a 12 dígitos)';
    submitText.textContent = needsSetup ? 'Crear PIN e ingresar' : 'Ingresar';
  }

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

  async function handleAuthSubmit(e) {
    e.preventDefault();
    showAuthError('');

    const emailVal = document.getElementById('auth-email').value;
    const pinVal = document.getElementById('auth-pin').value.trim();
    const pinConfirmVal = document.getElementById('auth-pin-confirm').value.trim();

    const user = Auth.getAuthorizedUser(emailVal);
    if (!user) {
      showAuthError('Acceso denegado. Este correo no está autorizado para Seguimiento Chris.');
      return;
    }

    const pinCheck = Auth.validatePinFormat(pinVal);
    if (!pinCheck.valid) {
      showAuthError(pinCheck.error);
      return;
    }

    const existingRecord = pinsStore[user.email];
    if (!existingRecord) {
      if (pinVal !== pinConfirmVal) {
        showAuthError('Los PIN ingresados no coinciden. Verifica ambos campos.');
        return;
      }
      const hashed = await Auth.hashPin(pinVal);
      pinsStore[user.email] = hashed;
      Storage.safeWriteLocal(KEYS.PINS, pinsStore);
      if (Storage.isGitHubConfigReady(ghConfig)) {
        syncConfigToGitHub().catch(() => {});
      }
      showToast('PIN personal creado y protegido correctamente.', 'success');
    } else {
      const ok = await Auth.verifyPin(pinVal, existingRecord);
      if (!ok) {
        showAuthError('PIN incorrecto. Intenta nuevamente.');
        return;
      }
    }

    session = Auth.createSession(user.email);
    Storage.safeWriteLocal(KEYS.SESSION, session);
    document.getElementById('auth-pin').value = '';
    document.getElementById('auth-pin-confirm').value = '';
    enterAuthenticatedApp();
  }

  function logout() {
    session = null;
    vaultPassphrase = '';
    unlockedIncidents = null;
    activeTab = 'cal';
    Storage.safeRemoveLocal(KEYS.SESSION);
    document.getElementById('app-shell').classList.add('hidden');
    document.getElementById('auth-screen').classList.remove('hidden');
    document.getElementById('auth-pin').value = '';
    document.getElementById('auth-pin-confirm').value = '';
    showAuthError('');
    updateAuthFormForEmail();
    showToast('Sesión cerrada de forma segura.');
  }

  function enterAuthenticatedApp() {
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');
    applyPermissionsToUI();
    showTab(activeTab);
    renderAll();
    updateSyncBadge();
    if (Storage.isGitHubConfigReady(ghConfig)) {
      pullFromGitHub(true);
    }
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
    document.getElementById('settings-pins-section').classList.toggle('hidden', !perms.canResetPins);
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
      syncCategoriesToGitHub().catch(() => {});
      if (expensesChanged) {
        syncCollectionQuiet('expenses');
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
      syncCategoriesToGitHub().catch(() => {});
      if (reassigned > 0) {
        syncCollectionQuiet(isEvents ? 'events' : 'expenses');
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
    syncCollectionQuiet('events');
  }

  function handleDetailInput(eventId, field, value, savedTagEl) {
    const idx = appData.events.findIndex((e) => e.id === eventId);
    if (idx === -1) return;
    appData.events[idx] = Events.updateEventDetail(appData.events[idx], field, value, getActorLabel());
    if (savedTagEl) {
      savedTagEl.textContent = `✓ Guardado (${appData.events[idx].updatedBy})`;
    }
    detailHasUnsyncedChanges = true;
    saveCache(true);
  }

  function handleDetailBlur() {
    if (!detailHasUnsyncedChanges) return;
    detailHasUnsyncedChanges = false;
    syncCollectionQuiet('events');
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
      }
      showToast('Actividad actualizada.', 'success');
    } else {
      const created = Events.createEventsFromInput(payload, new Date(), Date.now(), appData.categories.events);
      appData.events = Events.sortEvents([...appData.events, ...created]);
      showToast(
        created.length > 1 ? `${created.length} actividades periódicas agregadas.` : 'Actividad agregada al calendario.',
        'success'
      );
    }

    saveCache(true);
    document.getElementById('dialog-event').close();
    renderEvents();
    syncCollectionQuiet('events');
  }

  async function deleteEvent(ev) {
    const perms = Auth.getPermissions(session);
    if (!perms.canManageEvents) return;
    const confirmed = await askConfirm('Eliminar actividad', `¿Eliminar "${ev.title}" del ${ev.date}?`);
    if (!confirmed) return;
    appData.events = appData.events.filter((x) => x.id !== ev.id);
    appData.deletedEventIds.push(ev.id);
    saveCache(true);
    renderEvents();
    showToast('Actividad eliminada.');
    syncCollectionQuiet('events');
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
        syncCollectionQuiet('expenses');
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

  function openLightbox(imgSrc, titleText) {
    const dialog = document.getElementById('dialog-lightbox');
    document.getElementById('lightbox-title').textContent = titleText || 'Comprobante de boleta';
    document.getElementById('lightbox-img').src = imgSrc;
    document.getElementById('lightbox-download').href = imgSrc;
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
        showToast('Boleta actualizada.', 'success');
      }
    } else {
      const created = Expenses.createExpense(payload, session, new Date(), Date.now(), appData.categories.expenses);
      appData.expenses.unshift(created);
      showToast('Boleta registrada correctamente.', 'success');
    }

    saveCache(true);
    document.getElementById('dialog-expense').close();
    renderExpenses();
    syncCollectionQuiet('expenses');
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
    appData.deletedExpenseIds.push(g.id);
    saveCache(true);
    renderExpenses();
    showToast('Boleta eliminada.');
    syncCollectionQuiet('expenses');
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
    renderIncidentsPanel();
    showToast('Bóveda de incidencias bloqueada.');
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

  function openIncidentModal(editing = null) {
    if (!Incidents.hasIncidentsAccess(session) || unlockedIncidents === null) return;
    const dialog = document.getElementById('dialog-incident');
    document.getElementById('inc-error').classList.add('hidden');
    document.getElementById('dialog-incident-title').textContent = editing ? 'Editar incidencia privada' : 'Nueva incidencia privada';
    document.getElementById('inc-id').value = editing ? String(editing.id) : '';
    document.getElementById('inc-date').value = editing ? editing.date : Events.formatLocalDate();
    document.getElementById('inc-type').value = editing ? editing.type : 'Retraso';
    document.getElementById('inc-title').value = editing ? editing.title : '';
    document.getElementById('inc-notes').value = editing ? editing.notes : '';
    dialog.showModal();
  }

  async function persistEncryptedIncidents() {
    if (!Incidents.hasIncidentsAccess(session) || !vaultPassphrase) return;
    appData.incidentsEncrypted = await Incidents.encryptIncidents(unlockedIncidents, vaultPassphrase);
    saveCache(true);
    if (Storage.isGitHubConfigReady(ghConfig)) {
      syncIncidentsToGitHub().catch(() => {});
    }
  }

  async function handleSaveIncident(e) {
    e.preventDefault();
    if (!Incidents.hasIncidentsAccess(session) || unlockedIncidents === null) return;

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

    if (editId) {
      const idx = unlockedIncidents.findIndex((x) => String(x.id) === editId);
      if (idx !== -1) {
        unlockedIncidents[idx] = {
          ...unlockedIncidents[idx],
          date: payload.date,
          type: payload.type,
          title: payload.title.trim(),
          notes: payload.notes.trim(),
          updatedAt: new Date().toISOString()
        };
      }
      showToast('Incidencia actualizada y cifrada.', 'success');
    } else {
      const created = Incidents.createIncident(payload, session, new Date(), Date.now());
      unlockedIncidents.unshift(created);
      showToast('Incidencia guardada de forma cifrada.', 'success');
    }

    await persistEncryptedIncidents();
    document.getElementById('dialog-incident').close();
    renderIncidentsList();
  }

  async function deleteIncident(inc) {
    if (!Incidents.hasIncidentsAccess(session) || unlockedIncidents === null) return;
    const confirmed = await askConfirm('Eliminar incidencia', `¿Eliminar la incidencia "${inc.title}"?`);
    if (!confirmed) return;
    unlockedIncidents = unlockedIncidents.filter((x) => x.id !== inc.id);
    await persistEncryptedIncidents();
    renderIncidentsList();
    showToast('Incidencia eliminada.');
  }

  // =========================================================================
  // SINCRONIZACIÓN CON GITHUB (repositorio privado seguimiento-chris-datos)
  // =========================================================================
  function updateSyncBadge(statusOverride = null) {
    const dot = document.getElementById('sync-dot');
    const txt = document.getElementById('sync-text');
    if (!dot || !txt) return;

    if (statusOverride === 'syncing') {
      dot.style.background = 'var(--accent-color)';
      txt.textContent = 'Sincronizando...';
      return;
    }
    if (!Storage.isGitHubConfigReady(ghConfig)) {
      dot.style.background = 'var(--warning-color)';
      txt.textContent = 'Modo local';
      return;
    }
    if (appData.pendingSync) {
      dot.style.background = 'var(--warning-color)';
      txt.textContent = 'Pendiente de sincronizar';
      return;
    }
    dot.style.background = 'var(--success-color)';
    txt.textContent = 'Sincronizado en GitHub';
  }

  async function pullFromGitHub(silent = false) {
    if (!Storage.isGitHubConfigReady(ghConfig) || syncInFlight) return;
    syncInFlight = true;
    updateSyncBadge('syncing');

    try {
      const [evRes, expRes, cfgRes, catRes] = await Promise.all([
        Storage.readGitHubJsonFile(ghConfig, 'data/events.json'),
        Storage.readGitHubJsonFile(ghConfig, 'data/expenses.json'),
        Storage.readGitHubJsonFile(ghConfig, 'data/config.json'),
        Storage.readGitHubJsonFile(ghConfig, 'data/categories.json')
      ]);

      if (evRes) {
        shas.events = evRes.sha;
        if (Array.isArray(evRes.data)) {
          appData.events = Events.sortEvents(
            Storage.mergeByIdAndTimestamp(evRes.data, appData.events, appData.deletedEventIds)
          );
        }
      }
      if (expRes) {
        shas.expenses = expRes.sha;
        if (Array.isArray(expRes.data)) {
          appData.expenses = Storage.mergeByIdAndTimestamp(expRes.data, appData.expenses, appData.deletedExpenseIds);
        }
      }
      if (cfgRes) {
        shas.config = cfgRes.sha;
        if (cfgRes.data && cfgRes.data.pins && typeof cfgRes.data.pins === 'object') {
          pinsStore = { ...cfgRes.data.pins, ...pinsStore };
          Storage.safeWriteLocal(KEYS.PINS, pinsStore);
          updateAuthFormForEmail();
        }
      }
      if (catRes) {
        shas.categories = catRes.sha;
        if (catRes.data && (Array.isArray(catRes.data.events) || Array.isArray(catRes.data.expenses))) {
          appData.categories = Categories.normalizeCategoriesData(catRes.data);
          populateAllCategorySelects();
        }
      }

      if (session && Incidents.hasIncidentsAccess(session)) {
        const incRes = await Storage.readGitHubJsonFile(ghConfig, 'data/incidents.enc.json');
        if (incRes) {
          shas.incidents = incRes.sha;
          if (incRes.data && incRes.data.ciphertext) {
            appData.incidentsEncrypted = incRes.data;
          }
        }
      }

      appData.pendingSync = false;
      saveCache(false);
      renderPreservingFocus(renderAll);
      if (!silent) showToast('Datos sincronizados desde GitHub.', 'success');
    } catch (err) {
      appData.pendingSync = true;
      saveCache(true);
      if (!silent) showToast(`Sin sincronización GitHub: ${err.message}`, 'error');
    } finally {
      syncInFlight = false;
      updateSyncBadge();
    }
  }

  async function syncCollectionQuiet(kind) {
    if (!Storage.isGitHubConfigReady(ghConfig)) return;
    const queue = syncQueues[kind];
    if (!queue) return;
    if (queue.inFlight) {
      queue.queued = true;
      return;
    }

    queue.inFlight = true;
    queue.queued = false;
    updateSyncBadge('syncing');

    try {
      let mergedRemote = false;
      let hasNewerLocal = false;

      if (kind === 'events') {
        const deletedSnapshot = [...appData.deletedEventIds];
        const res = await Storage.syncCollectionWithRetry({
          config: ghConfig,
          path: 'data/events.json',
          localItems: appData.events,
          deletedIds: deletedSnapshot,
          expectedSha: shas.events,
          message: `Actualización calendario (${getActorLabel()})`
        });
        const deletedSet = new Set(deletedSnapshot.map(String));
        appData.deletedEventIds = appData.deletedEventIds.filter((id) => !deletedSet.has(String(id)));
        const reconciled = Storage.reconcileAfterSync(appData.events, res.items, appData.deletedEventIds);
        appData.events = Events.sortEvents(reconciled.items);
        shas.events = res.sha;
        mergedRemote = Boolean(res.merged);
        hasNewerLocal = reconciled.hasNewerLocalChanges;
      } else if (kind === 'expenses') {
        const deletedSnapshot = [...appData.deletedExpenseIds];
        const res = await Storage.syncCollectionWithRetry({
          config: ghConfig,
          path: 'data/expenses.json',
          localItems: appData.expenses,
          deletedIds: deletedSnapshot,
          expectedSha: shas.expenses,
          message: `Actualización boletas (${getActorLabel()})`
        });
        const deletedSet = new Set(deletedSnapshot.map(String));
        appData.deletedExpenseIds = appData.deletedExpenseIds.filter((id) => !deletedSet.has(String(id)));
        const reconciled = Storage.reconcileAfterSync(appData.expenses, res.items, appData.deletedExpenseIds);
        appData.expenses = reconciled.items;
        shas.expenses = res.sha;
        mergedRemote = Boolean(res.merged);
        hasNewerLocal = reconciled.hasNewerLocalChanges;
      }

      if (hasNewerLocal) {
        queue.queued = true;
        saveCache(true);
      } else {
        appData.pendingSync = false;
        saveCache(false);
      }

      // Solo re-renderizar si hubo fusión remota real; evita destruir el DOM y perder el foco al escribir
      if (mergedRemote) {
        renderPreservingFocus(renderAll);
      }
    } catch (_err) {
      appData.pendingSync = true;
      saveCache(true);
    } finally {
      queue.inFlight = false;
      updateSyncBadge();
      if (queue.queued) {
        queue.queued = false;
        syncCollectionQuiet(kind);
      }
    }
  }

  async function syncIncidentsToGitHub() {
    if (!Storage.isGitHubConfigReady(ghConfig) || !appData.incidentsEncrypted) return;
    const remote = await Storage.readGitHubJsonFile(ghConfig, 'data/incidents.enc.json');
    const currentSha = remote ? remote.sha : shas.incidents;
    const res = await Storage.writeGitHubJsonFile(
      ghConfig,
      'data/incidents.enc.json',
      appData.incidentsEncrypted,
      'Actualización incidencias cifradas (Mamá)',
      currentSha
    );
    shas.incidents = res.sha;
    appData.pendingSync = false;
    saveCache(false);
  }

  async function syncConfigToGitHub() {
    if (!Storage.isGitHubConfigReady(ghConfig)) return;
    const remote = await Storage.readGitHubJsonFile(ghConfig, 'data/config.json');
    const currentSha = remote ? remote.sha : shas.config;
    const res = await Storage.writeGitHubJsonFile(
      ghConfig,
      'data/config.json',
      { pins: pinsStore, updatedAt: new Date().toISOString() },
      'Actualización configuración de perfiles',
      currentSha
    );
    shas.config = res.sha;
  }

  async function syncCategoriesToGitHub() {
    if (!Storage.isGitHubConfigReady(ghConfig)) return;
    updateSyncBadge('syncing');
    try {
      const remote = await Storage.readGitHubJsonFile(ghConfig, 'data/categories.json');
      const currentSha = remote ? remote.sha : shas.categories;
      const res = await Storage.writeGitHubJsonFile(
        ghConfig,
        'data/categories.json',
        {
          events: appData.categories.events,
          expenses: appData.categories.expenses,
          updatedAt: new Date().toISOString()
        },
        'Actualización catálogo de categorías (Mamá)',
        currentSha
      );
      shas.categories = res.sha;
      appData.pendingSync = false;
      saveCache(false);
    } catch (_err) {
      appData.pendingSync = true;
      saveCache(true);
    } finally {
      updateSyncBadge();
    }
  }

  async function syncAllNow() {
    if (!Storage.isGitHubConfigReady(ghConfig)) {
      openSettingsModal();
      return;
    }
    await pullFromGitHub(false);
    await syncCollectionQuiet('events');
    await syncCollectionQuiet('expenses');
    if (session && Auth.getPermissions(session).canManageCategories) {
      await syncCategoriesToGitHub().catch(() => {});
    }
    if (session && Incidents.hasIncidentsAccess(session) && appData.incidentsEncrypted) {
      await syncIncidentsToGitHub().catch(() => {});
    }
  }

  // =========================================================================
  // CONFIGURACIÓN, RESPALDO JSON Y RESETEO DE PIN
  // =========================================================================
  function updateTokenHint() {
    const hint = document.getElementById('gh-token-hint');
    const raw = document.getElementById('gh-token').value;
    const clean = Storage.sanitizeToken(raw);
    const fmt = Storage.detectTokenFormat(clean);
    if (!clean) {
      hint.textContent = '';
      return;
    }
    if (fmt === 'fine-grained') {
      hint.textContent = `✓ Formato Fine-Grained detectado (${clean.length} caracteres).`;
      hint.style.color = 'var(--success-color)';
    } else if (fmt === 'classic') {
      hint.textContent = `✓ Formato Classic PAT detectado (${clean.length} caracteres).`;
      hint.style.color = 'var(--success-color)';
    } else {
      hint.textContent = `⚠️ El texto pegado (${clean.length} car.) no comienza con "github_pat_" ni "ghp_". Verifica que no sea tu contraseña o PIN autocompletado.`;
      hint.style.color = 'var(--warning-color)';
    }
  }

  function showGhStatus(message, isError = false) {
    const el = document.getElementById('gh-status-msg');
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
    document.getElementById('gh-owner').value = ghConfig.owner || 'AndresAguiarMarmol';
    document.getElementById('gh-repo').value = ghConfig.repo || 'seguimiento-chris-datos';
    document.getElementById('gh-branch').value = ghConfig.branch || 'main';
    const tokenInput = document.getElementById('gh-token');
    tokenInput.type = 'password';
    tokenInput.value = ghConfig.token || '';
    showGhStatus('');
    updateTokenHint();
    const perms = Auth.getPermissions(session);
    document.getElementById('settings-backup-section').classList.toggle('hidden', !session);
    document.getElementById('settings-pins-section').classList.toggle('hidden', !perms.canResetPins);
    document.getElementById('dialog-settings').showModal();
  }

  async function handleSaveGhConfig(e) {
    e.preventDefault();
    showGhStatus('');
    const candidate = {
      owner: document.getElementById('gh-owner').value.trim(),
      repo: document.getElementById('gh-repo').value.trim(),
      branch: document.getElementById('gh-branch').value.trim() || 'main',
      token: Storage.sanitizeToken(document.getElementById('gh-token').value)
    };
    document.getElementById('gh-token').value = candidate.token;
    updateTokenHint();

    if (!Storage.isGitHubConfigReady(candidate)) {
      ghConfig = candidate;
      Storage.safeWriteLocal(KEYS.GH_CONFIG, ghConfig);
      document.getElementById('dialog-settings').close();
      updateSyncBadge();
      showToast('Configuración guardada en modo local.');
      return;
    }

    showGhStatus('Verificando credenciales y permisos en GitHub...', false);
    const check = await Storage.testGitHubConnection(candidate);
    if (!check.ok) {
      showGhStatus(check.message, true);
      showToast(check.message, 'error');
      return;
    }

    ghConfig = candidate;
    Storage.safeWriteLocal(KEYS.GH_CONFIG, ghConfig);
    document.getElementById('dialog-settings').close();
    updateSyncBadge();
    await pullFromGitHub(false);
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
    reader.onload = (ev) => {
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
        showToast('Respaldo JSON importado correctamente.', 'success');
      } catch (_err) {
        showToast('El archivo seleccionado no es un respaldo JSON válido.', 'error');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  }

  async function handleResetPin(targetEmail, label) {
    const perms = Auth.getPermissions(session);
    if (!perms.canResetPins) return;
    const ok = await askConfirm(
      `Restablecer PIN de ${label}`,
      `Al restablecer el PIN de ${label}, se pedirá crear un nuevo PIN en el próximo inicio de sesión.`,
      'Restablecer'
    );
    if (!ok) return;
    delete pinsStore[targetEmail];
    Storage.safeWriteLocal(KEYS.PINS, pinsStore);
    if (Storage.isGitHubConfigReady(ghConfig)) {
      await syncConfigToGitHub().catch(() => {});
    }
    showToast(`PIN de ${label} restablecido.`, 'success');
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
    document.getElementById('btn-open-gh-from-auth').addEventListener('click', openSettingsModal);
    document.getElementById('btn-logout').addEventListener('click', logout);
    document.getElementById('btn-sync-status').addEventListener('click', syncAllNow);

    // Acceso
    document.getElementById('auth-email').addEventListener('input', updateAuthFormForEmail);
    document.getElementById('auth-email').addEventListener('blur', updateAuthFormForEmail);
    document.getElementById('auth-form').addEventListener('submit', handleAuthSubmit);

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
    document.getElementById('filter-inc-type').addEventListener('change', renderIncidentsList);
    document.getElementById('search-inc').addEventListener('input', renderIncidentsList);
    document.getElementById('form-incident').addEventListener('submit', handleSaveIncident);

    // Configuración
    document.getElementById('form-gh-config').addEventListener('submit', handleSaveGhConfig);
    document.getElementById('gh-token').addEventListener('input', updateTokenHint);
    document.getElementById('btn-toggle-gh-token').addEventListener('click', () => {
      const inp = document.getElementById('gh-token');
      const showing = inp.type === 'text';
      inp.type = showing ? 'password' : 'text';
      const btn = document.getElementById('btn-toggle-gh-token');
      btn.textContent = '';
      const icon = document.createElement('i');
      icon.setAttribute('data-lucide', showing ? 'eye' : 'eye-off');
      icon.className = 'w-4 h-4';
      btn.appendChild(icon);
      refreshIcons();
    });
    document.getElementById('btn-gh-disconnect').addEventListener('click', () => {
      ghConfig.token = '';
      Storage.safeWriteLocal(KEYS.GH_CONFIG, ghConfig);
      document.getElementById('gh-token').value = '';
      showGhStatus('');
      updateTokenHint();
      updateSyncBadge();
      showToast('Token desconectado de este dispositivo.');
    });
    document.getElementById('btn-export-backup').addEventListener('click', handleExportJsonBackup);
    document.getElementById('input-import-backup').addEventListener('change', handleImportJsonBackup);
    document.getElementById('btn-reset-pin-mama').addEventListener('click', () =>
      handleResetPin('mariamaguiar23@gmail.com', 'Mamá')
    );
    document.getElementById('btn-reset-pin-papa').addEventListener('click', () =>
      handleResetPin('mcardenasing@gmail.com', 'Marvin')
    );

    // Respaldo de seguridad al cambiar de app o bloquear pantalla en celular
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && detailHasUnsyncedChanges) {
        detailHasUnsyncedChanges = false;
        syncCollectionQuiet('events');
      }
    });
  }

  function init() {
    applyTheme(getEffectiveTheme());
    populateAllCategorySelects();
    bindEvents();

    const savedSession = Storage.safeReadLocal(KEYS.SESSION, null);
    if (savedSession && Auth.getAuthorizedUser(savedSession.email)) {
      session = Auth.switchSessionView(
        Auth.createSession(savedSession.email),
        savedSession.activeView || (savedSession.role === 'mama' ? 'mama' : 'papa')
      );
      enterAuthenticatedApp();
    } else {
      updateAuthFormForEmail();
    }
    refreshIcons();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
