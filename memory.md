# memory.md — Memoria del proyecto Seguimiento Chris

Registro de todo lo que debe preservarse entre sesiones de trabajo: arquitectura de datos, decisiones técnicas vigentes e historial de cambios.
**Los agentes deben leer este archivo antes de empezar y actualizarlo al terminar cada tarea** (ver `AGENTS.md`).

---

## 1. Estructura de datos y persistencia

### A. Persistencia en `localStorage` (caché local y preferencias de dispositivo)
- **`chris_theme`**: `"light"` | `"dark"` (respeta preferencia del sistema si no existe).
- **`chris_session`**: preferencia de vista local `{ email, role, activeView, signedInAt }` (la identidad real la verifica Firebase Authentication).
- **`chris_cache_v1`**: caché local offline `{ events, expenses, categories: { events, expenses }, incidentsEncrypted, updatedAt, pendingSync }`.
- **`chris_pre_firedb_backup_v1`**: respaldo local inmutable creado automáticamente antes de suscribir a FireDB para impedir pérdida de datos por snapshots vacíos (también lee la clave heredada `chris_app_v1` si existe en el dispositivo).

### B. Persistencia maestra en Cloud Firestore (`seguimiento-chris-app` · `southamerica-west1`, Standard Edition)
- `events/{eventId}`: documentos de actividades y rutinas `{ id, title, cat, date, start, end, routines: { dientes, comida, siesta, bano, tareas, meds }, foodDetail, napDetail, notes, updatedBy, updatedAt }`.
- `expenses/{expenseId}`: documentos de boletas/gastos CLP `{ id, who, createdByEmail, amount, date, desc, cat, img, updatedAt }` (con imagen comprimida < 900 KB).
- `meta/categories`: catálogos dinámicos de categorías `{ events: [{ id, label, color, protected }], expenses: [{ id, label, protected }], updatedAt }`.
- `private_vault/incidents`: bóveda cifrada AES-GCM `{ version, alg, salt, iv, ciphertext, updatedAt }` — acceso lectura/escritura exclusivo de `mariamaguiar23@gmail.com` reforzado en servidor por `firestore.rules`. Cada incidencia admite un campo opcional `attachment: { id, name, mime, kind, size } | null`.
- `private_vault/incidents/attachments/{attachmentId}`: documentos o fotos de respaldo cifrados individualmente en AES-GCM `{ version, alg, salt, iv, ciphertext, updatedAt }` (≤ 900 KB por archivo, `salt`/`iv`/`ciphertext` obligatorios no vacíos) — acceso lectura/creación/actualización/borrado exclusivo de `mariamaguiar23@gmail.com` en `firestore.rules`.

---

## 2. Decisiones vigentes

Decisiones aprobadas que deben respetarse salvo indicación explícita del usuario:

- **Persistencia en tiempo real en Cloud Firestore + Código en GitHub Pages (Spec 005, Opciones 1-A, 2-A, 3-A, 4-A):** Código público en `seguimiento-chris` (GitHub Pages); datos en tiempo real en **Cloud Firestore Standard Edition** (`seguimiento-chris-app`, región `southamerica-west1` Santiago de Chile) con caché offline persistente y respaldo/importación JSON local.
- **Autenticación con Firebase Auth (Google Sign-In) + Reglas en Servidor (`firestore.rules`):**
  - `mariamaguiar23@gmail.com` → rol `mama` (acceso total + facultad de alternar a vista `papa`).
  - `mcardenasing@gmail.com` → rol `papa` (acceso exclusivo a vista Papá/Marvin).
  - Cualquier tercer correo es desconectado inmediatamente en cliente y bloqueado en servidor (`allow read, write: if false`).
  - `firestore.rules` (redactadas por `firestore-rules-author`) restringe a Marvin a actualizar solo `routines`/`foodDetail`/`napDetail`/`notes`/`updatedBy`/`updatedAt` en `events`, gestionar únicamente sus propias boletas en `expenses` y deniega por completo `private_vault/incidents` y escritura en `meta/categories`.
- **Doble capa en Incidencias (Spec 005, Opción 4-A):** `private_vault/incidents` está bloqueado en servidor para todo usuario distinto de `mariamaguiar23@gmail.com` y además cifrado en cliente con AES-GCM 256-bit.
- **Protección anti-sobrescritura y auto-rescate local (Spec 006):** Antes de abrir suscripciones `onSnapshot`, `ensureImmutableLocalBackup()` resguarda en `chris_pre_firedb_backup_v1` cualquier dato existente en `chris_cache_v1` o en la clave heredada `chris_app_v1`. En el primer snapshot de FireDB, `findMissingForRemote` y `mergeRemoteWithLocalRecovery` fusionan y suben automáticamente registros locales faltantes sin pisarlos jamás con `[]`.
- **Permisos granulares para Marvin (Opción 3):**
  - Calendario: solo lectura de horarios, sin crear/editar/borrar ni exportar CSV calendario; sí marca rutinas, completa comida/siesta/notas y copia resumen WhatsApp.
  - Gastos: puede registrar boletas, editar/eliminar **únicamente las creadas por Marvin** y exportar Excel (CSV) de Gastos.
  - Incidencias: **cero acceso** (oculto en UI, bloqueado en lógica y cifrado en disco).
- **Moneda y localización (Opción 5):** Pesos chilenos (`CLP`, formato `es-CL`), fechas siempre calculadas en hora local (sin bugs UTC), interfaz 100% en español.
- **Estándar visual y cero compilación:** HTML5 semántico, Tailwind CSS CDN, CSS personalizado con variables `:root`, modo Claro/Oscuro, `<dialog>` nativos, firma obligatoria en `<footer>` (`Análisis/Diseño de Andrés Aguiar | Santiago de Chile`), sanitización anti-XSS y protección anti CSV-Injection.
- **Metodología SDD estricta:** Constitución → Spec EARS → Clarificación → Plan → Tareas → TDD Red-Green con `node --test` → Validación integral.
- **Preservación de foco y sincronización en `blur` (Spec 002, Opción 1-B):** Mientras el usuario escribe en campos de detalle (`foodDetail`, `napDetail`, `notes`), los cambios se respaldan solo localmente en `localStorage`; la sincronización a GitHub se dispara únicamente al salir del campo (`blur`) o al ocultar la pestaña (`visibilitychange`), mediante cola serializada (`syncQueues`) y reconciliación `Storage.reconcileAfterSync` para no perder texto nuevo en vuelo. Si no hubo fusión remota (`!res.merged`), no se re-renderiza el DOM; cuando sí ocurre re-renderizado (`pullFromGitHub` o `res.merged`), `renderPreservingFocus` restaura foco y selección exacta mediante `data-focus-key`.
- **CRUD de Categorías en Calendario y Gastos (Spec 003, Opciones 1-A y 2-A):** Exclusivo de Mamá (`canManageCategories = isMamaView`), activado por clic derecho (`contextmenu`) sobre los selectores `#ev-cat` / `#gas-cat` y por botón auxiliar ⚙️ para móviles/teclado. Los catálogos se persisten en `data/categories.json` (`seguimiento-chris-datos`); la categoría `Otro` está protegida contra eliminación y borrar una categoría en uso reasigna automáticamente los registros asociados a `Otro`.
- **Comprobante de boleta desde cámara o memoria del dispositivo (Spec 004, Opción 1-A):** El modal de Boletas ofrece dos botones táctiles dedicados: **Tomar foto** (`#gas-file-camera` con `capture="environment"`) y **Elegir del dispositivo** (`#gas-file-gallery` sin `capture`), admitiendo solo imágenes (máx. 15 MB antes de compresión automática en Canvas a 800 px JPEG 0.72), con validación pura `Expenses.validateReceiptFile` y vista previa ampliable.
- **Documentos y fotos cifradas en Incidencias (Spec 007, Opciones 1-A, 2-A, 3-B + Hotfix RF-61):** El modal `#dialog-incident` (exclusivo de Mamá) permite adjuntar **1 foto o documento** por incidencia mediante dos botones táctiles: **Tomar foto** (`#inc-file-camera` con `capture="environment"`) y **Elegir del dispositivo** (`#inc-file-gallery` sin `capture`, admitiendo imágenes ≤ 15 MB comprimidas a máx. 1200 px JPEG 0.78 y archivos PDF ≤ 500 KB), usando `.file-input-hidden` y pie fijo `.dialog-actions-sticky`. Cada archivo se cifra en cliente con AES-GCM-256 usando la misma clave de la bóveda, se guarda de forma no bloqueante en segundo plano en `private_vault/incidents/attachments/{attachmentId}` (protegido exclusivamente para `isMama()` en `firestore.rules`), con cierre inmediato del modal, delegación global `closest('[data-close-dialog]')`, cache-busting `?v=` en `index.html`, descarga/descifrado bajo demanda, caché solo en memoria vaciada al bloquear o cerrar sesión, visor lightbox/PDF y borrado limpio al reemplazar o eliminar.

---

## 3. Historial de cambios

### 2026-12-26 — Corrección de botones Guardar y Cancelar en modal de Incidencias (Spec 007 Hotfix · RF-61)
- Añadido requisito `RF-61` y tarea `T8` en `specs/007-incidencias-documentos/{spec,tasks}.md` con prueba de regresión TDD en `tests/ui-integrity.test.js`.
- Corregido cierre de modales en `assets/js/main.js` mediante delegación global `closest('[data-close-dialog]')`, enlace explícito `#btn-cancel-inc`, helper defensivo `onById` y limpieza garantizada en el evento `close` de `#dialog-incident`.
- Refactorizado `handleSaveIncident` a guardado no bloqueante (Opción 2-A) dentro de `try/catch/finally` con indicador `Guardando...`: cifra localmente, cierra el modal al instante y sincroniza `saveIncidentAttachment` → `saveIncidentsVault` → `deleteIncidentAttachment` en segundo plano vía `runFireWrite`.
- Añadidos `.file-input-hidden` (evita reaparición del `<input type="file">` al tomar foco), pie fijo `.dialog-actions-sticky` en `assets/css/custom.css`, y cache-busting `?v=20261226-2` en `index.html` para evitar desincronización de caché en GitHub Pages.
- Suite ampliada a `56/56` pruebas en verde y publicada en GitHub Pages.

### 2026-12-26 — Documentos y fotos cifradas en Incidencias (Spec 007)
- Creada `specs/007-incidencias-documentos/{spec,plan,tasks}.md` (requisitos EARS `RF-56` a `RF-60`, opciones 1-A, 2-A, 3-B) manteniendo el resto de los módulos completamente intacto.
- Delegada a `firestore-rules-author` la actualización de `firestore.rules` para añadir la subcolección `private_vault/incidents/attachments/{attachmentId}` restringida exclusivamente a `mariamaguiar23@gmail.com` (`isMama()`) con validación de ID y sobre AES-GCM no vacío (≤ 900 KB), y desplegadas las reglas en `seguimiento-chris-app`.
- Ampliado `assets/js/incidents.js` con validación pura `validateDocumentFile` (imágenes ≤ 15 MB y PDF ≤ 500 KB), `normalizeAttachmentMeta`, `generateAttachmentId`, `formatFileSize`, `encryptAttachment` y `decryptAttachment`; ampliado `assets/js/firebase-store.js` con `saveIncidentAttachment`, `getIncidentAttachment` y `deleteIncidentAttachment`; añadida columna `'Documento adjunto'` en `assets/js/export.js`.
- Integrados en `#dialog-incident` (`index.html`) y `assets/js/main.js` los controles **Tomar foto** y **Elegir del dispositivo**, compresión legible de documentos (1200 px JPEG 0.78), vista previa, visor lightbox/PDF bajo demanda, limpieza de caché al bloquear/salir y borrado de adjuntos huérfanos.
- Suite ampliada a `55/55` pruebas en verde; `AGENTS.md` actualizado y cambios publicados en GitHub Pages.

### 2026-12-22 — Recuperación de datos de GitHub a FireDB y blindaje anti-sobrescritura (Spec 006)
- Restaurados en Cloud Firestore (`seguimiento-chris-app`) todos los registros respaldados en `seguimiento-chris-datos`: `events/1`, `events/1797635424871`, `expenses/1797634645347`, `meta/categories` y `private_vault/incidents`.
- Creada `specs/006-recuperacion-migracion-segura/{spec,plan,tasks}.md` (RF-52 a RF-55) e implementadas funciones puras `extractRecoverableLocalData`, `findMissingForRemote` y `mergeRemoteWithLocalRecovery` en `assets/js/firebase-store.js` con TDD.
- Blindado `assets/js/main.js` e `index.html` con respaldo automático inmutable `chris_pre_firedb_backup_v1`, lectura de clave heredada `chris_app_v1`, fusión automática en primer snapshot y botón **Rescatar respaldo local** en Configuración.
- Suite ampliada a `50/50` pruebas en verde; `AGENTS.md` actualizado y parche publicado en GitHub Pages.

### 2026-12-22 — Migración de datos a Cloud Firestore (FireDB) y Google Sign-In (Spec 005)
- Creado proyecto Firebase **`seguimiento-chris-app`** (*Seguimiento Chris*), registrada Web App (`1:247701096124:web:a37b5e1a73d5b00a82f2b9`), provisionada base **Cloud Firestore Standard Edition** en `southamerica-west1` (Santiago de Chile) y habilitado **Firebase Auth (Google Sign-In)**.
- Delegada la autoría de `firestore.rules` al subagente especialista `firestore-rules-author` (RBAC estricto en servidor por correo verificado, horarios inmutables para Marvin, propiedad inmutable en boletas y `private_vault/incidents` exclusivo de Mamá) y desplegadas reglas e índices en Firebase.
- Creada `specs/005-migracion-firestore/{spec,plan,tasks}.md`, implementados `assets/js/firebase-config.js` y `assets/js/firebase-store.js` (TDD en `tests/firebase-store.test.js`), actualizada interfaz en `index.html` y `assets/js/main.js` con Google Sign-In, escucha en tiempo real (`onSnapshot` + `renderPreservingFocus` + guardado de notas en `blur`) y herramienta de migración de datos locales a FireDB.
- Actualizados `docs/constitution.md`, `AGENTS.md`, `README.md` y `memory.md`; suite ampliada a `47/47` pruebas en verde y publicada en GitHub Pages.

### 2026-12-22 — Comprobante de boleta desde cámara o memoria del dispositivo (Spec 004)
- Creada `specs/004-comprobante-galeria/{spec,plan,tasks}.md` con requisitos EARS `RF-42` a `RF-45`.
- Añadida función pura `validateReceiptFile` (solo imágenes, máx. 15 MB) en `assets/js/expenses.js` con pruebas TDD en `tests/expenses.test.js`.
- Reemplazado el selector único forzado a cámara en `index.html` y `assets/js/main.js` por dos controles táctiles dedicados (**Tomar foto** con `capture="environment"` y **Elegir del dispositivo** sin `capture`), con vista previa ampliable, nombre de archivo, manejo de errores de lectura/imagen y reseteo de ambos inputs.
- Suite ampliada a `42/42` pruebas en verde; `AGENTS.md` actualizado y cambios publicados en GitHub Pages.

### 2026-12-20 — CRUD de Categorías en Calendario y Boletas/Gastos (Spec 003)
- Creada `specs/003-crud-categorias/{spec,plan,tasks}.md` con requisitos EARS `RF-34` a `RF-41`.
- Implementado módulo puro `assets/js/categories.js` y permiso `canManageCategories` en `assets/js/auth.js` (exclusivo de Mamá), con validación anti-duplicados (insensible a tildes/mayúsculas), protección de `Otro`, cascada al renombrar gastos y reasignación automática a `Otro` al eliminar.
- Integrados catálogos dinámicos en `events.js`, `expenses.js`, `export.js`, `index.html`, `assets/css/custom.css` y `assets/js/main.js` con modal nativo `<dialog id="dialog-categories">`, activación por clic derecho (`contextmenu`) + botón ⚙️ para móviles y sincronización en `data/categories.json` (`seguimiento-chris-datos`).
- Suite ampliada a `40/40` pruebas en verde; `AGENTS.md` actualizado y cambios publicados en GitHub Pages.

### 2026-12-18 — Preservación de foco y sincronización en `blur` sin reproceso (Spec 002)
- Creada `specs/002-preservacion-foco-sync/{spec,plan,tasks}.md` con requisitos EARS `RF-29` a `RF-33`.
- Añadida función pura `reconcileAfterSync` en `assets/js/storage.js` con cobertura TDD para proteger modificaciones locales hechas durante un `PUT` en vuelo.
- Refactorizado `assets/js/main.js` para sincronizar detalles únicamente en `blur` (y `visibilitychange`), serializar envíos con `syncQueues`, omitir `renderAll()` cuando no hay fusión remota y preservar foco/cursor con `renderPreservingFocus` + `data-focus-key`.
- Actualizado `AGENTS.md` con verificación de escritura fluida y suite ampliada a `32/32` pruebas en verde.

### 2026-12-18 — Corrección de nombre de perfil a "Mamá (Mariam)"
- Corregido `displayName` en `assets/js/auth.js` y `specs/001-seguimiento-chris/plan.md` de `Mamá (Mariams)` a `Mamá (Mariam)` (y validado en `tests/auth.test.js`).
- Publicado en `main` para actualización automática de GitHub Pages.

### 2026-12-17 — Saneamiento de PAT GitHub y diagnóstico interactivo de conexión
- Añadidos `sanitizeToken`, `detectTokenFormat` y `testGitHubConnection` en `assets/js/storage.js` para limpiar espacios/comillas/prefijos `Bearer` en tokens pegados, evitar envío innecesario de `Content-Type` en `GET`, y diferenciar errores HTTP 401 (`Bad credentials`), 403 (falta `Contents: Read and write`) y 404 (repo fuera del alcance del token).
- Añadido botón mostrar/ocultar token, `autocomplete="new-password"` (evita sobrescritura por autocompletado de contraseña/PIN del navegador), indicador en vivo de formato (`github_pat_` / `ghp_`) y validación previa al cerrar el modal de Configuración.
- Suite ampliada a `30/30` pruebas en verde.

### 2026-12-17 — Publicación en GitHub y activación de GitHub Pages (T8 completada)
- Creado repositorio público de código `https://github.com/AndresAguiarMarmol/seguimiento-chris` y activado **GitHub Pages** en `https://andresaguiarmarmol.github.io/seguimiento-chris/` (HTTPS forzado, rama `main`).
- Creado repositorio privado de datos `https://github.com/AndresAguiarMarmol/seguimiento-chris-datos` e inicializados `data/events.json`, `data/expenses.json`, `data/incidents.enc.json` y `data/config.json`.
- Tareas `T1` a `T8` de `specs/001-seguimiento-chris/tasks.md` completadas al 100% con suite `28/28` en verde.

### 2026-12-17 — Implementación completa TDD (Spec 001), suite 28/28 en verde y repositorio Git limpio
- Implementados bajo ciclo TDD (Red-Green) los 6 módulos puros (`auth.js`, `events.js`, `expenses.js`, `incidents.js`, `export.js`, `storage.js`) más el controlador DOM seguro anti-XSS (`main.js`).
- Construida la interfaz HTML5 semántica (`index.html`), estilos accesibles Claro/Oscuro y `@media print` (`assets/css/custom.css`), icono SVG y manifiesto PWA (`manifest.json`), además de `README.md` y `.gitignore`.
- Suite de pruebas automatizadas pasando al 100% (`28/28` en `tests/{auth,events,expenses,incidents,export,storage,ui-integrity}.test.js`).
- Desvinculado el historial y remoto heredado `cv-web.git`; inicializado historial Git limpio en rama `main` listo para crear `seguimiento-chris` (público + GitHub Pages) y `seguimiento-chris-datos` (privado) tras `gh auth login`.

### 2026-12-17 — Inicialización del proyecto Seguimiento Chris (Fase 0 y Fase 1 SDD)
- Migración formal del proyecto desde plantilla base `cv-web` a **Seguimiento Chris** (`seguimiento-chris` + `seguimiento-chris-datos`).
- Eliminación de archivos heredados obsoletos (`assets/js/{data,i18n,search}.js`, `tests/{i18n,search}.test.js`).
- Actualización de `docs/constitution.md`, `AGENTS.md` y `memory.md` con las decisiones aprobadas por el usuario (1-A, 2-B, 3, 4, 5).
- Creación de `specs/001-seguimiento-chris/spec.md` (estado `borrador`) en sintaxis EARS.
