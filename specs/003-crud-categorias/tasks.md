# Tareas — Spec 003 (CRUD de Categorías)

- [x] **T1. Implementar permiso `canManageCategories` en `assets/js/auth.js` y módulo puro `assets/js/categories.js` con TDD.** RF-36, RF-37, RF-38, RF-39, RF-40
  - Hecho cuando: `node --test tests/auth.test.js tests/categories.test.js` pase 100% validando permisos solo-Mamá, anti-duplicados con tildes/mayúsculas, creación, edición con cascada en gastos, protección de `Otro` y reasignación segura al eliminar.

- [x] **T2. Integrar catálogos dinámicos en `assets/js/events.js`, `assets/js/expenses.js` y `assets/js/export.js` con TDD.** RF-37, RF-38, RNF-7
  - Hecho cuando: `node --test tests/events.test.js tests/expenses.test.js tests/export.test.js` pase 100% aceptando categorías personalizadas y manteniendo compatibilidad retroactiva total.

- [x] **T3. Construir modal `<dialog id="dialog-categories">`, activación por clic derecho (`contextmenu`) + botón auxiliar ⚙️ y sincronización `data/categories.json` en `index.html`, `assets/css/custom.css` y `assets/js/main.js`.** RF-34, RF-35, RF-36, RF-41, RNF-8
  - Hecho cuando: `node --test tests/*.test.js` pase 100% (incluyendo pruebas en `tests/ui-integrity.test.js` sin `innerHTML`).

- [x] **T4. Actualizar `AGENTS.md`, `memory.md`, estado de Spec 003, inicializar `data/categories.json` en `seguimiento-chris-datos` y publicar en GitHub Pages.** DoD completo
  - Hecho cuando: Suite completa en verde, commit pusheado a `origin/main` y `data/categories.json` creado en `seguimiento-chris-datos`.
