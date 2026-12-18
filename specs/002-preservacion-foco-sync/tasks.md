# Tareas — Spec 002 (Preservación de Foco y Escritura Fluida)

- [x] **T1. Implementar función pura `reconcileAfterSync` en `assets/js/storage.js` con TDD.** RF-32
  - Hecho cuando: `node --test tests/storage.test.js` verifique que ediciones locales realizadas durante un `PUT` en vuelo nunca se sobrescriben y activan `hasNewerLocalChanges: true`.

- [x] **T2. Implementar sync en `blur`, cola serializada anti-colisiones y preservación de foco (`data-focus-key` + `renderPreservingFocus`) en `assets/js/main.js`.** RF-29, RF-30, RF-31, RF-32, RF-33
  - Hecho cuando: `node --test tests/*.test.js` pase 100% verificando los invariantes de preservación de foco y ausencia de re-render destructivo tras guardado limpio.

- [x] **T3. Actualizar `memory.md`, `AGENTS.md`, estado de Spec 002 y publicar en GitHub Pages.** DoD completo
  - Hecho cuando: Toda la suite `node --test tests/*.test.js` pase en verde y el commit esté publicado en `origin/main`.
