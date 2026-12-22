# Tareas — Spec 004 (Comprobante desde Cámara o Galería)

- [x] **T1. Implementar función pura `validateReceiptFile` en `assets/js/expenses.js` con TDD.** RF-43, RF-44
  - Hecho cuando: `node --test tests/expenses.test.js` valide aceptación de imágenes válidas y rechazo con mensaje claro ante archivos no-imagen o mayores a 15 MB.

- [x] **T2. Implementar doble selector táctil ("Tomar foto" y "Elegir del dispositivo") y manejo defensivo de errores en `index.html` y `assets/js/main.js`.** RF-42, RF-43, RF-44, RF-45, RNF-9
  - Hecho cuando: `node --test tests/*.test.js` pase 100% verificando `#gas-file-camera` con `capture="environment"`, `#gas-file-gallery` sin `capture`, existencia de todos los IDs y cero `innerHTML`.

- [x] **T3. Actualizar `AGENTS.md`, `memory.md`, estado de Spec 004 y publicar en GitHub Pages.** DoD completo
  - Hecho cuando: Suite completa en verde y commit publicado en `origin/main`.
