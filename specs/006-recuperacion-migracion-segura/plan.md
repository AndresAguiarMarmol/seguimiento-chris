# Plan Técnico — Spec 006 (Recuperación y Migración Segura Anti-Sobrescritura)

## 1. Archivos Involucrados y Responsabilidades
- `assets/js/firebase-store.js`:
  - `extractRecoverableLocalData(cacheV1, legacyV1, backupV1, userEmail)`: extrae, normaliza y fusiona sin duplicados los registros provenientes de `chris_cache_v1`, `chris_app_v1` (mapeando `gastos` → `expenses`) y `chris_pre_firedb_backup_v1`.
  - `findMissingForRemote(localItems, remoteItems)`: devuelve únicamente los registros locales cuyo `id` no existe en `remoteItems` (para subida automática no destructiva).
  - `mergeRemoteWithLocalRecovery(remoteItems, localItems, pendingLocalRecovery)`: si la nube llega vacía mientras hay registros locales pendientes de rescate, preserva los locales y fusiona por `id` + `updatedAt`.
- `index.html` y `assets/js/main.js`:
  - Nueva clave `KEYS.PRE_FIREDB_BACKUP = 'chris_pre_firedb_backup_v1'` y lectura de clave heredada `KEYS.LEGACY_V1 = 'chris_app_v1'`.
  - Al iniciar la app (`init`), antes de suscribir a Firestore, si `chris_pre_firedb_backup_v1` aún no existe y hay registros en `chris_cache_v1` o `chris_app_v1`, guardar snapshot inmutable en `chris_pre_firedb_backup_v1`.
  - En `onEvents` y `onExpenses`: en el primer snapshot tras iniciar sesión, fusionar con `mergeRemoteWithLocalRecovery` y subir automáticamente los registros locales faltantes (permitidos por el rol) a FireDB, sin borrar jamás la copia local ante un `[]` vacío inicial.
  - En `#dialog-settings`: mostrar contador de respaldo local recuperable (`#fb-recovery-summary`) y botón **"Rescatar respaldo local del dispositivo"** (`#btn-recover-local`) + descarga directa de respaldo.
- `tests/firebase-store.test.js` y `tests/ui-integrity.test.js`: pruebas TDD completas para RF-52 a RF-55.
