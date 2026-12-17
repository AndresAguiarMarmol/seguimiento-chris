# Plan Técnico — Spec 001 (Seguimiento Chris)

## 1. Archivos Involucrados y Responsabilidades

| Archivo | Responsabilidad única | Cobertura RF |
| :--- | :--- | :--- |
| `assets/js/auth.js` | Normalización de correo, lista blanca estricta (`ALLOWLIST`), hashing PBKDF2/SHA-256 con sal (Web Crypto), validación/creación/reseteo de PIN y cálculo de permisos por rol y vista activa. | RF-1, RF-2, RF-3, RF-4, RF-5, RF-6 |
| `assets/js/events.js` | Fechas en hora local (sin desfase UTC), validación de horarios, generación determinista de recurrencias (diaria, semanal, quincenal, mensual con ajuste fin de mes), mutación inmutable de rutinas, filtros/búsqueda y formateo de resumen WhatsApp. | RF-7, RF-8, RF-9, RF-10, RF-11, RF-12, RF-13, RF-14 |
| `assets/js/expenses.js` | Validación de montos positivos CLP, formateo `es-CL`, estadísticas (Total, Mamá, Marvin, balance), permisos de edición/eliminación por propietario, filtros combinados y helpers de compresión de boletas. | RF-15, RF-16, RF-17, RF-18, RF-19 |
| `assets/js/incidents.js` | Lógica CRUD de incidencias con guarda estricta `role === 'mama' && activeView === 'mama'`, filtros por tipo/texto y cifrado/descifrado AES-GCM 256-bit (Web Crypto PBKDF2 + IV aleatorio). | RF-21, RF-22, RF-23 |
| `assets/js/export.js` | Construcción de CSV con BOM UTF-8 (`\uFEFF`), delimitador `;`, escape de comillas y neutralización de celdas que inicien con `=`, `+`, `-`, `@`, `\t`, `\r` (anti CSV-Injection). | RF-20, RF-26 |
| `assets/js/storage.js` | Adaptador híbrido GitHub Contents API (`seguimiento-chris-datos`) + caché offline `localStorage`, fusión determinista de colecciones por `id` + `updatedAt` ante conflictos HTTP 409, y gestión de estado de sincronización. | RF-24, RF-25 |
| `assets/js/main.js` | Controlador de UI: hidratación segura del DOM (solo `textContent` / creación de nodos, cero interpolación insegura en `innerHTML`), delegación de eventos, modales `<dialog>`, lightbox de boletas, toasts `aria-live`, modo Claro/Oscuro e integración con los módulos puros. | RF-1 a RF-28 |
| `index.html` | HTML5 semántico (`<header>`, `<nav>`, `<main>`, `<section>`, `<footer>`), script anti-FOUC de tema, Tailwind CSS CDN, Lucide Icons CDN, pantalla de acceso y `<dialog>` nativos. | RF-1 a RF-28, RNF-1 a RNF-5 |
| `assets/css/custom.css` | Tokens `:root` (claro/oscuro), `color-scheme`, estilos de `<dialog>` con `overscroll-behavior: contain` (incluyendo `::backdrop`), `:user-invalid`, chips táctiles ≥ 44 px, `prefers-reduced-motion` y `@media print`. | RF-27, RF-28, RNF-1, RNF-2 |
| `manifest.json` | Manifiesto PWA instalable en móviles. | RNF-2 |
| `tests/*.test.js` | Suite unitaria completa ejecutada con `node --test tests/*.test.js`. | RF-1 a RF-26 |

---

## 2. Lógica Pura y Modelos de Datos

Todos los módulos en `assets/js/*.js` (excepto `main.js`) usan patrón dual UMD ligero (compatible con navegador vía `window.Chris*` y con Node.js vía `module.exports`) sin bundlers ni paso de compilación.

### `assets/js/auth.js` (`ChrisAuth`)
```javascript
const ALLOWED_EMAILS = {
  'mariamaguiar23@gmail.com': { role: 'mama', displayName: 'Mamá (Mariams)', canSwitchView: true },
  'mcardenasing@gmail.com': { role: 'papa', displayName: 'Papá (Marvin)', canSwitchView: false }
};
function normalizeEmail(email) -> string
function getAuthorizedUser(email) -> { email, role, displayName, canSwitchView } | null
function validatePinFormat(pin) -> { valid: boolean, error?: string }
async function hashPin(pin, saltHex?) -> { hash, salt, iterations }
async function verifyPin(pin, record) -> boolean
function canSwitchToView(session, targetView) -> boolean
function getPermissions(session) -> {
  canManageEvents, canExportCalendar, canEditRoutines,
  canCreateExpense, canSelectExpenseOwner, canEditAnyExpense,
  canExportExpenses, canAccessIncidents, canManageSettings
}
```

### `assets/js/events.js` (`ChrisEvents`)
```javascript
function formatLocalDate(date = new Date()) -> 'YYYY-MM-DD'
function formatLocalTime(date = new Date()) -> 'HH:MM'
function addMonthsClamped(dateStr, monthsToAdd) -> 'YYYY-MM-DD'
function generateOccurrenceDates({ date, freq, count, weeklyDays }) -> string[]
function validateEventInput({ title, date, start, end, freq, count }) -> { valid, errors }
function createEventsFromInput(input, now = new Date(), idSeed = Date.now()) -> Event[]
function toggleEventRoutine(event, routineKey, actorLabel, now = new Date()) -> Event
function updateEventDetail(event, field, value, actorLabel, now = new Date()) -> Event
function getRoutineProgress(event) -> { done: number, total: 6, percent: number }
function filterEvents(events, { category, query }) -> Event[]
function formatWhatsAppSummary(events, limit = 10) -> string
```

### `assets/js/expenses.js` (`ChrisExpenses`)
```javascript
function formatCLP(amount) -> string // ej. "$15.990"
function validateExpenseInput({ amount, desc, date, who, cat }) -> { valid, errors }
function canModifyExpense(session, expense) -> boolean
function createExpense(input, session, now = new Date(), id = Date.now()) -> Expense
function computeExpenseStats(expenses) -> { total, mama, marvin, diff, leader }
function filterExpenses(expenses, { who, cat, month, query }) -> Expense[]
```

### `assets/js/incidents.js` (`ChrisIncidents`)
```javascript
function assertMamaAccess(session) -> boolean
function validateIncidentInput({ date, type, title, notes }) -> { valid, errors }
function createIncident(input, session, now = new Date(), id = Date.now()) -> Incident
function filterIncidents(incidents, { type, query }) -> Incident[]
async function encryptIncidents(incidents, passphrase) -> EncryptedPayload
async function decryptIncidents(payload, passphrase) -> Incident[]
```

### `assets/js/export.js` (`ChrisExport`)
```javascript
function sanitizeCsvCell(value) -> string
function buildCsvContent(rows, delimiter = ';') -> string // incluye '\uFEFF'
function buildCalendarRows(events) -> string[][]
function buildExpensesRows(expenses) -> string[][]
function buildIncidentsRows(incidents) -> string[][]
```

### `assets/js/storage.js` (`ChrisStorage`)
```javascript
function mergeByIdAndTimestamp(remoteItems, localItems, deletedIds = []) -> Item[]
function encodeBase64Utf8(str) -> string
function decodeBase64Utf8(b64) -> string
async function readGitHubJsonFile(config, path, fetchImpl = fetch) -> { data, sha } | null
async function writeGitHubJsonFile(config, path, data, message, expectedSha, fetchImpl = fetch) -> { sha }
async function syncCollectionWithRetry({ config, path, localItems, deletedIds, message, fetchImpl }) -> { items, sha, merged }
```

---

## 3. Algoritmos y Flujo de Datos

### Algoritmo de Recurrencias Mensuales (sin desfase UTC ni salto de mes)
```text
Parsear dateStr "YYYY-MM-DD" en enteros (y, m, d) sin pasar por UTC.
Para k = 0 .. count - 1:
  targetMonthIndex = (m - 1) + k
  targetYear = y + floor(targetMonthIndex / 12)
  targetMonth = (targetMonthIndex % 12) + 1
  lastDayOfTargetMonth = new Date(targetYear, targetMonth, 0).getDate()
  clampedDay = min(d, lastDayOfTargetMonth)
  emitir format(targetYear, targetMonth, clampedDay)
```

### Algoritmo de Sincronización con Manejo de Conflictos HTTP 409
```text
1. Guardar inmediatamente en localStorage (`chris_cache_v1`) con `pendingSync = true`.
2. Si existe configuración válida de GitHub (`owner`, `repo`, `token`):
   a. Intentar PUT del archivo JSON con el `sha` conocido.
   b. Si GitHub responde 409 (Conflict) o 422 (sha faltante):
      - Hacer GET del archivo remoto actual + nuevo `sha`.
      - Ejecutar `mergeByIdAndTimestamp(remoto, local, deletedIds)` conservando la versión más reciente por `updatedAt` y respetando eliminaciones explícitas.
      - Reintentar PUT con el nuevo `sha` (hasta 2 intentos).
   c. Al tener éxito, actualizar caché local con `pendingSync = false` y mostrar estado "Sincronizado".
3. Si no hay red o falla la API, mantener `pendingSync = true` y mostrar aviso no bloqueante con botón "Reintentar".
```

---

## 4. Interfaz y Componentes del DOM

- **Pantalla de Acceso (`#auth-screen`):** Formulario limpio con correo electrónico (`type="email"`, `autocomplete="email"`), campo PIN (`inputmode="numeric"`), modo creación de PIN en primer ingreso y mensajes accesibles (`:user-invalid`, `aria-describedby`, live region).
- **Aplicación Principal (`#app-shell`):**
  - `<header>`: Título `Seguimiento Chris`, insignia de usuario/rol, selector `Modo Mamá / Vista Papá` (solo renderizado si `session.role === 'mama'`), estado de sincronización, botón tema Claro/Oscuro, botón Configuración/Sincronización (solo Mamá o conexión de dispositivo) y botón Cerrar sesión.
  - Banner informativo visible solo en `Vista Papá` indicando horarios protegidos.
  - `<nav role="tablist">`: Pestañas `Calendario`, `Boletas y Gastos` y (solo si `canAccessIncidents`) `Incidencias`.
  - `<main>`: Secciones con barra de acciones, filtros/buscador, KPIs en CLP (en Gastos), tarjetas accesibles construidas con nodos DOM seguros (`document.createElement` + `textContent`).
  - `<footer>`: Firma oficial `Análisis/Diseño de Andrés Aguiar | Santiago de Chile`.
- **Modales `<dialog>` nativos:**
  - `#dialog-event`: Crear/editar actividad y recurrencias.
  - `#dialog-expense`: Crear/editar boleta con vista previa comprimida.
  - `#dialog-incident`: Crear/editar incidencia privada + desbloqueo de bóveda cifrada.
  - `#dialog-lightbox`: Visor ampliado de foto de boleta (`closedby="any"` + fallback de clic externo + botón descargar).
  - `#dialog-confirm`: Confirmación destructiva con `autofocus` en "Cancelar".
  - `#dialog-settings`: Configuración de repositorio privado GitHub (`seguimiento-chris-datos`), token PAT local del dispositivo, exportación/importación JSON de respaldo y gestión/reseteo de PIN (solo Mamá).

---

## 5. Decisiones Técnicas y Alternativas Descartadas

- **Decisión 1 — Módulos Vanilla JS con exportación dual (`window` + `module.exports`) sin ESM bundler:**
  - *Alternativa descartada:* Vite/React o ES Modules puros sin fallback. Descartada por infringir el principio constitucional de cero compilación y dificultar la apertura directa por `file://` y testing directo en Node sin transpilación.
- **Decisión 2 — Cifrado AES-GCM 256-bit nativo con Web Crypto API (`crypto.subtle`):**
  - *Alternativa descartada:* Guardar `incidents.json` en texto plano o usar CryptoJS externo. Descartada porque `crypto.subtle` es estándar nativo en navegadores y Node.js ≥ 20 sin dependencias externas y garantiza confidencialidad real.
- **Decisión 3 — Renderizado DOM con creación de nodos y `textContent`:**
  - *Alternativa descartada:* Interpolación de strings en `innerHTML` y `onclick="..."` (como el prototipo original). Descartada por vulnerabilidad XSS y ruptura de inputs ante comillas.
- **Decisión 4 — `<dialog>` nativo con `overscroll-behavior: contain` y `::backdrop`:**
  - *Alternativa descartada:* Divs `position: fixed` con `body { overflow: hidden }`. Descartada porque `<dialog>` ofrece capa superior nativa, foco gestionado, tecla `Esc` y evita saltos de scrollbar.

---

## 6. Estrategia de Pruebas y Cobertura de RF

Ejecutor: `node --test tests/*.test.js` (Node.js v22.18.0).

- `tests/auth.test.js`: RF-1, RF-2, RF-3, RF-4, RF-5, RF-6 (normalización, rechazo de terceros, hash/verificación de PIN, matriz de permisos Mamá vs Marvin y bloqueo de cambio de vista para Marvin).
- `tests/events.test.js`: RF-7, RF-8, RF-9, RF-10, RF-11, RF-12, RF-13, RF-14 (fecha local, validaciones, recurrencias diaria/semanal/quincenal/mensual incluyendo día 31 en febrero y año bisiesto, progreso de rutinas, filtros y resumen WhatsApp).
- `tests/expenses.test.js`: RF-15, RF-16, RF-17, RF-18, RF-19 (totales CLP y balance, validaciones, permisos de edición/eliminación por propietario para Marvin vs Mamá, filtros por quién/categoría/mes/texto).
- `tests/incidents.test.js`: RF-21, RF-22, RF-23 (bloqueo total para Marvin y Vista Papá, CRUD para Mamá, cifrado y descifrado AES-GCM con clave correcta y rechazo con clave incorrecta).
- `tests/export.test.js`: RF-20, RF-26 (BOM UTF-8, formato de columnas, escape de comillas/saltos de línea y neutralización anti CSV-Injection `= + - @`).
- `tests/storage.test.js`: RF-24, RF-25 (codificación UTF-8 Base64 con tildes/emojis, fusión determinista por ID y timestamp, reintento automático ante conflicto 409 con `fetch` simulado y degradación offline).
