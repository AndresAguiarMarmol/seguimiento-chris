# Plan Técnico — Spec 005 (Migración a Cloud Firestore y Google Sign-In)

## 1. Infraestructura Firebase (`seguimiento-chris-app`)
- **Proyecto Firebase:** `seguimiento-chris-app` ("Seguimiento Chris").
- **Base de datos:** Cloud Firestore Standard Edition (`(default)`) en `southamerica-west1` (Santiago de Chile; fallback `southamerica-east1`).
- **Autenticación:** Firebase Authentication con proveedor **Google Sign-In** habilitado y dominios autorizados `andresaguiarmarmol.github.io`, `localhost` y `127.0.0.1`.
- **Modelo de colecciones Firestore:**
  - `events/{eventId}` — documentos de actividades y rutinas (`id`, `title`, `cat`, `date`, `start`, `end`, `routines`, `foodDetail`, `napDetail`, `notes`, `updatedBy`, `updatedAt`).
  - `expenses/{expenseId}` — documentos de boletas CLP (`id`, `who`, `createdByEmail`, `amount`, `date`, `desc`, `cat`, `img`, `updatedAt`).
  - `meta/categories` — documento único con `{ events: [...], expenses: [...], updatedAt }`.
  - `private_vault/incidents` — documento único cifrado AES-GCM (`{ version, alg, salt, iv, ciphertext, updatedAt }`), accesible exclusivamente por `mariamaguiar23@gmail.com`.

## 2. Archivos Involucrados y Responsabilidades
- `.firebaserc`, `firebase.json`, `firestore.indexes.json`, `firestore.rules` (redactadas por `firestore-rules-author`).
- `assets/js/firebase-config.js`: expone `window.CHRIS_FIREBASE_CONFIG` con la configuración web pública obtenida vía `firebase apps:sdkconfig WEB`.
- `assets/js/firebase-store.js`:
  - Parte pura (exportada también vía `module.exports` para `node --test`): `normalizeEventDoc`, `normalizeExpenseDoc`, `validateDocByteSize`, `buildMarvinRoutinePatch`, `hasFirebaseConfig`.
  - Parte cliente (ES module dinámico `import('https://www.gstatic.com/firebasejs/11.6.0/firebase-*.js')` sin bundler): `initFirebase`, `signInWithGoogle`, `signOutFirebase`, `onAuthChanged`, `subscribeCollections`, `saveEvent`, `patchEventRoutines`, `deleteEventDoc`, `saveExpense`, `deleteExpenseDoc`, `saveCategoriesDoc`, `saveIncidentsVault`, `migrateLocalCacheToFirestore`.
- `index.html` y `assets/js/main.js`:
  - Pantalla de acceso con botón principal **"Iniciar sesión con Google"** (`#btn-google-signin`) verificando la lista blanca `ChrisAuth.getAuthorizedUser(email)` + estado de sesión Firebase.
  - Suscripción en tiempo real a Firestore usando `renderPreservingFocus` y manteniendo guardado de detalles en `blur` (Spec 002) mediante `patchEventRoutines` para que Marvin respete las reglas de servidor de solo-rutinas.
  - Modal de Configuración actualizado: muestra proyecto/estado de Firestore, respaldo/importación JSON local y botón **"Subir caché local a Firestore"** para migración sin pérdida de datos.
- `tests/firebase-store.test.js` y `tests/ui-integrity.test.js`: pruebas TDD completas.

## 3. Decisiones Técnicas y Alternativas Descartadas
- **Decisión 1 — Firebase Web SDK v11 vía CDN ESM dinámico sin compilación:**
  - *Alternativa descartada:* Introducir `npm` + `vite` bundler. Descartada para preservar el Principio 1 de la Constitución (cero compilación y despliegue directo en GitHub Pages).
- **Decisión 2 — `private_vault/incidents` cifrado AES-GCM + reglas `firestore.rules` solo Mamá (Opción 4-A):**
  - *Alternativa descartada:* Incidencias en texto plano. Descartada para mantener doble capa de confidencialidad (servidor + cifrado cliente).
- **Decisión 3 — Escucha en tiempo real `onSnapshot` (Standard Edition) + `renderPreservingFocus`:**
  - *Justificación:* La sincronización instantánea entre los teléfonos de Mariam y Marvin y la operación offline son requisitos directos de la app.
