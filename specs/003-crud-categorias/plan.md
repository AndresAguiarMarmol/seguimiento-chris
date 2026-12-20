# Plan Técnico — Spec 003 (CRUD de Categorías)

## 1. Archivos Involucrados y Responsabilidades
- `assets/js/categories.js` (`ChrisCategories`): Módulo puro sin DOM con catálogos iniciales (`DEFAULT_EVENT_CATEGORIES`, `DEFAULT_EXPENSE_CATEGORIES`, `EVENT_COLORS`), normalización, generación segura de slug `id`, validación anti-duplicados, CRUD (`createEventCategory`, `updateEventCategory`, `deleteEventCategory`, `createExpenseCategory`, `updateExpenseCategory`, `deleteExpenseCategory`), conteo de uso y reasignación automática a `otro` / `Otro`.
- `assets/js/auth.js`: Añadir permiso explícito `canManageCategories: isMamaView` dentro de `getPermissions(session)`.
- `assets/js/events.js`: Permitir pasar catálogo opcional `categories` a `createEventsFromInput`, `filterEvents` y helper `getCategoryLabel(catId, categories)` con fallback a `CATEGORY_LABELS`.
- `assets/js/expenses.js`: Permitir pasar lista opcional `categories` a `createExpense` para aceptar cualquier categoría activa del catálogo.
- `assets/js/export.js`: Permitir pasar catálogo opcional `eventCategories` a `buildCalendarRows(events, eventCategories)` para exportar los nombres personalizados.
- `index.html` y `assets/css/custom.css`:
  - Modal nativo `<dialog id="dialog-categories">` con formulario de crear/editar categoría (nombre + selector de color en Calendario) y listado CRUD con contador de uso y botones Editar/Eliminar.
  - Botones auxiliares `#btn-manage-ev-cats` y `#btn-manage-gas-cats` junto a `#ev-cat` y `#gas-cat` (visibles solo para Mamá) + pista discreta.
  - Clases de insignia dinámicas `.cat-color-blue`, `.cat-color-green`, `.cat-color-red`, `.cat-color-amber`, `.cat-color-purple`, `.cat-color-slate`.
- `assets/js/main.js`:
  - Estado `appData.categories = { events: [...], expenses: [...] }` persistido en `chris_cache_v1` y sincronizado en `data/categories.json` de `seguimiento-chris-datos`.
  - Poblado dinámico de `#ev-cat`, `#filter-cat`, `#gas-cat`, `#filter-gas-cat` y selects inline de boletas.
  - Listeners `contextmenu` sobre `#ev-cat` / `#ev-cat-wrap` y `#gas-cat` / `#gas-cat-wrap` + clicks en los botones ⚙️ (con guarda `canManageCategories`).
  - Al renombrar una categoría de gastos, actualiza `g.cat` en `appData.expenses` y sincroniza `expenses` + `categories`; al eliminar una categoría en uso, reasigna `events` o `expenses` a `otro`/`Otro` y sincroniza ambos archivos.

## 2. Lógica Pura (`assets/js/categories.js`)
```javascript
// Calendario: { id: 'visita', label: 'Visita Papá (Marvin)', color: 'blue', protected?: true }
// Gastos: { id: 'alimentacion', label: 'Alimentación', protected?: true }
function normalizeCategoriesData(raw) -> { events: EventCat[], expenses: ExpenseCat[] }
function createEventCategory(list, { label, color }) -> { list, created }
function updateEventCategory(list, id, { label, color }) -> { list, updated }
function deleteEventCategory(list, id, events) -> { list, events, reassignedCount }
function createExpenseCategory(list, { label }) -> { list, created }
function updateExpenseCategory(list, id, { label }, expenses) -> { list, updated, expenses, updatedCount }
function deleteExpenseCategory(list, id, expenses) -> { list, expenses, reassignedCount }
function countCategoryUsage(kind, cat, items) -> number
```

## 3. Decisiones Técnicas y Alternativas Descartadas
- **Decisión 1 — Archivo dedicado `data/categories.json` en `seguimiento-chris-datos`:**
  - *Alternativa descartada:* Mezclar categorías dentro de `data/config.json` junto a los hashes PBKDF2 de PIN. Descartada para mantener separación limpia de responsabilidades y evitar colisiones entre cambios de PIN y ediciones de categorías.
- **Decisión 2 — Reasignación a `Otro` al eliminar (Opción 2-A aprobada) y CRUD exclusivo de Mamá (Opción 1-A aprobada):**
  - *Alternativa descartada:* Permitir borrar `Otro` o dejar registros con categoría inválida. Descartada para preservar integridad referencial en filtros y exportaciones CSV.
