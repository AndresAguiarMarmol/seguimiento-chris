# Plan Técnico — Spec 007 (Documentos y fotos cifradas en Incidencias)

## Arquitectura de datos (Opción 1-A + 2-A + 3-B)

1. **Registro de incidencia (dentro de la bóveda cifrada `private_vault/incidents`):**
   - Cada incidencia añade opcionalmente `attachment`:
     ```json
     {
       "id": "att-1797640000000-a1b2c3",
       "name": "certificado-medico.pdf",
       "mime": "application/pdf",
       "kind": "pdf",
       "size": 148200
     }
     ```
   - Si no tiene adjunto (o es histórica), `attachment` es `null` (o `undefined`).

2. **Subcolección cifrada en Cloud Firestore:**
   - Ruta: `private_vault/incidents/attachments/{attachmentId}`
   - Esquema exacto (mismo sobre AES-GCM que `private_vault/incidents`):
     `{ version, alg, salt, iv, ciphertext, updatedAt }`
   - El `ciphertext` cifra `{ name, mime, kind, dataUrl }` con AES-GCM-256 + PBKDF2 SHA-256 (100 000 iteraciones) usando `vaultPassphrase`.
   - Tamaño máximo verificado en cliente (`900 KB`) y en servidor (`ciphertext.size() <= 900000`).
   - Reglas en `firestore.rules` (autoría delegada a `firestore-rules-author`): `allow read, create, update, delete: if isMama()` con validación de esquema `isValidIncidentsVault(request.resource.data)` en `create, update`.

## Componentes afectados

1. **`firestore.rules` (vía `firestore-rules-author`):** añadir subcolección `match /attachments/{attachmentId}` dentro de `match /private_vault/incidents`.
2. **`assets/js/incidents.js` (lógica pura):**
   - `MAX_DOCUMENT_IMAGE_BYTES` (15 MB), `MAX_DOCUMENT_PDF_BYTES` (500 KB), `DOC_IMAGE_MAX_DIM` (1200), `DOC_IMAGE_QUALITY` (0.78).
   - `validateDocumentFile(file)`
   - `normalizeAttachmentMeta(raw)`
   - `generateAttachmentId(now)`
   - `formatFileSize(bytes)`
   - `encryptAttachment(payload, passphrase)` y `decryptAttachment(encryptedDoc, passphrase)`
   - Integración opcional de `attachment` en `createIncident`.
3. **`assets/js/firebase-store.js`:**
   - `normalizeAttachmentDoc(payload)` (reutiliza validación AES-GCM y `MAX_DOC_BYTES`).
   - `saveIncidentAttachment(attachmentId, payload)`
   - `getIncidentAttachment(attachmentId)`
   - `deleteIncidentAttachment(attachmentId)`
4. **`assets/js/export.js`:**
   - Añadir columna `'Documento adjunto'` a `buildIncidentsRows`.
5. **`index.html`:**
   - Bloque de adjunto únicamente dentro de `<dialog id="dialog-incident">` (`#inc-file-camera`, `#inc-file-gallery`, `#inc-doc-preview-wrap`, `#inc-doc-preview-img`, `#inc-doc-preview-pdf`, `#inc-doc-preview-name`, `#inc-doc-preview-meta`, `#btn-preview-inc-doc`, `#btn-remove-inc-doc`).
6. **`assets/js/main.js`:**
   - Estado `pendingIncidentAttachment` y caché en memoria `decryptedAttachmentCache` (vaciada al bloquear bóveda o cerrar sesión).
   - Manejo de cámara/galería/PDF, compresión Canvas `1200 px / 0.78`, vista previa, apertura en `#dialog-lightbox` (imagen) o `Blob` URL (PDF), persistencia cifrada en `private_vault/incidents/attachments/{id}` y limpieza de adjuntos reemplazados/eliminados.
   - Sin modificar flujos de Calendario, Rutinas, Categorías, Boletas/Gastos ni Recuperación.
