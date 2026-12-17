# Tareas — Spec 001 (Seguimiento Chris)

- [x] **T1. Implementar módulo de autenticación, PIN seguro y RBAC (`assets/js/auth.js`).** RF-1, RF-2, RF-3, RF-4, RF-5, RF-6
  - Hecho cuando: `node --test tests/auth.test.js` pase 100% verificando normalización de correos, rechazo de no autorizados, hash/verificación PBKDF2 de PIN, bloqueo de Vista Papá para Marvin y permisos completos + cambio de vista para Mamá.

- [x] **T2. Implementar módulo de eventos, recurrencias locales, rutinas y resumen WhatsApp (`assets/js/events.js`).** RF-7, RF-8, RF-9, RF-10, RF-11, RF-12, RF-13, RF-14
  - Hecho cuando: `node --test tests/events.test.js` pase 100% cubriendo fechas locales, validaciones de horario, recurrencias diaria/semanal/quincenal/mensual (incluyendo día 31 y bisiestos), conteo de rutinas, filtros y resumen WhatsApp.

- [x] **T3. Implementar módulo de boletas y gastos CLP con control de propiedad (`assets/js/expenses.js`).** RF-15, RF-16, RF-17, RF-18, RF-19
  - Hecho cuando: `node --test tests/expenses.test.js` pase 100% validando totales CLP, balance, filtros combinados y que Marvin solo pueda modificar/eliminar sus propias boletas mientras Mamá gestiona todas.

- [x] **T4. Implementar módulo de incidencias privadas y cifrado AES-GCM (`assets/js/incidents.js`).** RF-21, RF-22, RF-23
  - Hecho cuando: `node --test tests/incidents.test.js` pase 100% verificando acceso exclusivo a Mamá, rechazo total para Marvin o Vista Papá, y cifrado/descifrado AES-GCM con fallo controlado ante clave errónea.

- [x] **T5. Implementar módulo de exportación segura CSV anti CSV-Injection (`assets/js/export.js`).** RF-20, RF-26
  - Hecho cuando: `node --test tests/export.test.js` pase 100% verificando BOM UTF-8, escape de comillas y neutralización de celdas que inicien con `=`, `+`, `-`, `@`.

- [x] **T6. Implementar capa de persistencia híbrida GitHub Contents API + caché offline y merge (`assets/js/storage.js`).** RF-24, RF-25
  - Hecho cuando: `node --test tests/storage.test.js` pase 100% comprobando Base64 UTF-8, fusión por `id`/`updatedAt`, resolución de conflictos HTTP 409 con `fetch` simulado y preservación offline.

- [x] **T7. Construir interfaz semántica (`index.html`, `assets/css/custom.css`, `manifest.json`) y controlador DOM seguro (`assets/js/main.js`).** RF-1 a RF-28, RNF-1 a RNF-5
  - Hecho cuando: La aplicación renderice ambos perfiles sin XSS, con `<dialog>` nativos (formularios, lightbox, confirmación, ajustes), modo Claro/Oscuro, `@media print`, footer oficial y cero errores de consola en desktop y móvil (375×667 px).

- [ ] **T8. Validación integral RF por RF, documentación (`README.md`), actualización de `memory.md` y despliegue en GitHub (`seguimiento-chris` + `seguimiento-chris-datos`).** DoD completo
  - Hecho cuando: Toda la suite `node --test tests/*.test.js` pase en verde, todos los RFs queden validados en navegador, `spec.md` pase a `implementada`, `memory.md` esté al día y ambos repositorios + GitHub Pages estén publicados.
