# Tareas — Spec 005 (Migración a Cloud Firestore y Google Sign-In)

- [x] **T1. Crear proyecto Firebase `seguimiento-chris-app`, registrar Web App, provisionar Cloud Firestore (Standard) y configurar Auth Google Sign-In.** RF-46, RF-47
  - Hecho cuando: El proyecto exista en Firebase, el Web App entregue `firebaseConfig` válido y la base Firestore `(default)` esté activa.

- [x] **T2. Delegar autoría de `firestore.rules` a `firestore-rules-author` y desplegar reglas + Auth en Firebase.** RF-46, RF-49, RF-50, RNF-10
  - Hecho cuando: `firestore.rules` cumpla RBAC estricto para Mamá vs Marvin y `npx -y firebase-tools@latest deploy --only firestore:rules` termine con éxito.

- [x] **T3. Implementar módulo `assets/js/firebase-store.js` y `assets/js/firebase-config.js` con TDD.** RF-47, RF-48, RF-49, RF-50, RF-51
  - Hecho cuando: `node --test tests/firebase-store.test.js` pase 100% validando normalización de documentos, límite < 900 KB y parche de rutinas de Marvin.

- [x] **T4. Integrar Google Sign-In, suscripción tiempo real Firestore y migración local en `index.html` y `assets/js/main.js`.** RF-46 a RF-51, RNF-11
  - Hecho cuando: `node --test tests/*.test.js` pase 100% incluyendo pruebas actualizadas en `tests/ui-integrity.test.js`.

- [x] **T5. Actualizar `docs/constitution.md`, `AGENTS.md`, `memory.md` y `README.md`, y publicar en GitHub Pages.** DoD completo
  - Hecho cuando: Suite completa en verde y commit publicado en `origin/main`.
