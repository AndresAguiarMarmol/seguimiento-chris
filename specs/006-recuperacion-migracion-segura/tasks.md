# Tareas — Spec 006 (Recuperación y Migración Segura Anti-Sobrescritura)

- [x] **T1. Restaurar datos existentes de `seguimiento-chris-datos` hacia Cloud Firestore (`seguimiento-chris-app`).** RF-52
  - Hecho cuando: `events/1`, `events/1797635424871`, `expenses/1797634645347`, `meta/categories` y `private_vault/incidents` estén verificados en Cloud Firestore.

- [x] **T2. Implementar funciones puras `extractRecoverableLocalData`, `findMissingForRemote` y `mergeRemoteWithLocalRecovery` en `assets/js/firebase-store.js` con TDD.** RF-52, RF-53, RF-54, RNF-12
  - Hecho cuando: `node --test tests/firebase-store.test.js` valide rescate desde `chris_app_v1` + `chris_cache_v1`, protección contra snapshot vacío `[]` e idempotencia sin duplicados.

- [x] **T3. Integrar respaldo automático inmutable `chris_pre_firedb_backup_v1`, fusión anti-sobrescritura y UI de rescate en `index.html` y `assets/js/main.js`.** RF-52, RF-53, RF-55
  - Hecho cuando: `node --test tests/*.test.js` pase 100% incluyendo validaciones en `tests/ui-integrity.test.js`.

- [x] **T4. Actualizar `memory.md`, `AGENTS.md`, Spec 006 y publicar parche en GitHub Pages.** DoD completo
  - Hecho cuando: Suite completa en verde y commit publicado en `origin/main`.
