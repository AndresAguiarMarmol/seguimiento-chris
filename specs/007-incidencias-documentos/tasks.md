# Tareas — Spec 007 (Documentos y fotos cifradas en Incidencias)

- [x] **T1:** Actualizar `firestore.rules` mediante subagente `firestore-rules-author` para autorizar exclusivamente a Mamá (`isMama()`) sobre `private_vault/incidents/attachments/{attachmentId}` con validación de sobre AES-GCM.
- [x] **T2 (TDD Red → Green):** Implementar pruebas y lógica pura en `assets/js/incidents.js` (`validateDocumentFile`, `normalizeAttachmentMeta`, `generateAttachmentId`, `formatFileSize`, `encryptAttachment`, `decryptAttachment`, soporte de `attachment` en `createIncident`).
- [x] **T3 (TDD Red → Green):** Implementar pruebas y operaciones Firestore en `assets/js/firebase-store.js` (`normalizeAttachmentDoc`, `saveIncidentAttachment`, `getIncidentAttachment`, `deleteIncidentAttachment`).
- [x] **T4 (TDD Red → Green):** Actualizar `buildIncidentsRows` en `assets/js/export.js` con columna `'Documento adjunto'` y pruebas en `tests/export.test.js`.
- [x] **T5:** Integrar UI dual en `#dialog-incident` (`index.html`) y lógica de captura, compresión legible, cifrado, visor lightbox/PDF y borrado limpio en `assets/js/main.js` manteniendo el resto intacto.
- [x] **T6:** Añadir pruebas de integridad UI/RBAC en `tests/ui-integrity.test.js` y ejecutar `node --test tests/*.test.js` (100% en verde).
- [x] **T7:** Desplegar `firestore.rules` en `seguimiento-chris-app`, actualizar `memory.md` y `AGENTS.md`, hacer commit y `git push` a GitHub Pages.
- [x] **T8 (Hotfix TDD Red → Green):** Blindar botones **Guardar** (`#btn-save-inc`) y **Cancelar** (`#btn-cancel-inc`) en `#dialog-incident` (delegación `closest('[data-close-dialog]')`, guardado no bloqueante con `try/catch/finally`, `.file-input-hidden`, pie sticky y cache-busting `?v=` en `index.html`).
