# memory.md — Memoria del proyecto Seguimiento Chris

Registro de todo lo que debe preservarse entre sesiones de trabajo: arquitectura de datos, decisiones técnicas vigentes e historial de cambios.
**Los agentes deben leer este archivo antes de empezar y actualizarlo al terminar cada tarea** (ver `AGENTS.md`).

---

## 1. Estructura de datos y persistencia

### A. Persistencia en `localStorage` (caché local y preferencias de dispositivo)
- **`chris_theme`**: `"light"` | `"dark"` (respeta preferencia del sistema si no existe).
- **`chris_session`**: sesión activa `{ email, role, activeView, signedInAt }` (nunca guarda PIN ni clave en texto plano).
- **`chris_gh_config`**: configuración de sincronización del dispositivo `{ owner, repo, branch, token }` apuntando al repositorio privado `seguimiento-chris-datos` (el token PAT jamás se almacena en el código fuente).
- **`chris_pins`**: hashes PBKDF2/SHA-256 con sal de los PIN configurados por correo autorizado (sincronizable en `data/config.json` sin texto plano).
- **`chris_cache_v1`**: caché local offline `{ events, expenses, categories: { events, expenses }, incidentsEncrypted, updatedAt, pendingSync }`.

### B. Persistencia maestra en GitHub (repositorio privado `seguimiento-chris-datos`)
- `data/events.json`: arreglo de actividades y rutinas `{ id, title, cat, date, start, end, routines: { dientes, comida, siesta, bano, tareas, meds }, foodDetail, napDetail, notes, updatedBy, updatedAt }`.
- `data/expenses.json`: arreglo de boletas/gastos `{ id, who, createdByEmail, amount, date, desc, cat, imgPath, imgDataUrl, updatedAt }`.
- `data/incidents.enc.json`: contenedor cifrado AES-GCM (Web Crypto API) con las incidencias privadas de Mamá `{ version, iv, salt, ciphertext }` cuyo contenido plano `{ id, date, type, title, notes, updatedAt }` solo puede descifrarse en sesión `mama`.
- `data/config.json`: metadatos no sensibles y hashes de PIN por perfil.
- `data/categories.json`: catálogos dinámicos de categorías `{ events: [{ id, label, color, protected }], expenses: [{ id, label, protected }], updatedAt }`.

---

## 2. Decisiones vigentes

Decisiones aprobadas que deben respetarse salvo indicación explícita del usuario:

- **Arquitectura de 2 repositorios en GitHub (Opción 1-A):** Repositorio público `seguimiento-chris` para código y publicación en GitHub Pages; repositorio privado `seguimiento-chris-datos` para todos los datos JSON y comprobantes vía GitHub REST API (Contents API) con manejo de concurrencia (`sha`) y respaldo offline en `localStorage`.
- **Autenticación por correo autorizado + PIN individual (Opción 2-B):**
  - `mariamaguiar23@gmail.com` → rol `mama` (acceso total + facultad de alternar a vista `papa`).
  - `mcardenasing@gmail.com` → rol `papa` (acceso exclusivo a vista Papá/Marvin).
  - Validación de PIN mediante Web Crypto API (hash con sal, nunca en texto plano).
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

---

## 3. Historial de cambios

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
