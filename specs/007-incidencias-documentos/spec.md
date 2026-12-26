# Especificación 007 — Documentos y fotos cifradas en Incidencias (Spec 007)

- **Estado:** aprobado (Opciones 1-A, 2-A, 3-B, 5-SI)
- **Fecha:** 2026-12-26
- **Proyecto:** Seguimiento Chris (`seguimiento-chris` / `seguimiento-chris-app`)
- **Alcance estricto:** Extender exclusivamente el módulo privado de **Incidencias** (solo Mamá `mariamaguiar23@gmail.com`). Mantener intactos Calendario, Rutinas, Categorías CRUD, Boletas/Gastos, Auth, Preservación de foco y Recuperación.

---

## Requisitos Funcionales (EARS)

- **RF-56 (Captura desde cámara o memoria del dispositivo):** Cuando Mamá abra el formulario de creación o edición de una incidencia (`#dialog-incident`), el sistema deberá ofrecer dos controles táctiles independientes (≥ 44×44 px): **Tomar foto** (`#inc-file-camera` con `accept="image/*"` y `capture="environment"`) y **Elegir del dispositivo** (`#inc-file-gallery` con `accept="image/*,application/pdf,.pdf"` y **sin** atributo `capture`), permitiendo adjuntar **1 documento o foto** por incidencia.
- **RF-57 (Validación pura de documentos y compresión legible):** Cuando Mamá seleccione un archivo en Incidencias, el módulo puro `assets/js/incidents.js` deberá validar tipo y tamaño mediante `validateDocumentFile(file)`:
  - Imágenes (`image/*` o extensiones `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.heic`, `.heif`): máximo **15 MB** antes de compresión automática en Canvas orientada a lectura de documentos (máx. `1200 px`, JPEG calidad `0.78`).
  - Documentos PDF (`application/pdf` o extensión `.pdf`): máximo **500 KB** sin pérdida, garantizando que su payload cifrado respete el límite de `900 KB` por documento en Cloud Firestore.
  - Cualquier otro formato o archivo que exceda el tamaño deberá rechazarse con un mensaje claro en español sin perder los datos ya escritos en el formulario.
- **RF-58 (Almacenamiento cifrado dedicado y control de acceso exclusivo de Mamá):** Cuando Mamá guarde una incidencia con documento adjunto, el sistema deberá cifrar el documento en cliente con **AES-GCM 256-bit** (misma clave de la bóveda de Incidencias) y persistirlo en su propio documento de Cloud Firestore bajo `private_vault/incidents/attachments/{attachmentId}` (≤ 900 KB). En `private_vault/incidents` solo se almacenarán los metadatos livianos (`attachment: { id, name, mime, kind, size }`). Las reglas `firestore.rules` deberán restringir `read, create, update, delete` exclusivamente a `mariamaguiar23@gmail.com` (`isMama()`), manteniendo acceso cero para Marvin (`mcardenasing@gmail.com`) y terceros.
- **RF-59 (Vista previa, visor ampliado, descarga y limpieza de adjuntos):**
  - El modal de incidencia mostrará vista previa (miniatura si es imagen o distintivo PDF con nombre y tamaño) con opciones para ver o quitar el archivo antes de guardar, y reseteará ambos `<input type="file">` tras seleccionar o cerrar.
  - Cada tarjeta de incidencia con adjunto mostrará un botón táctil para abrir el documento: al pulsarlo, se descargará y descifrará bajo demanda (con caché solo en memoria de sesión), abriendo las imágenes en `<dialog id="dialog-lightbox">` con descarga y los PDFs en visor/descarga segura mediante `Blob` URL.
  - Al reemplazar o quitar un adjunto al editar, o al eliminar la incidencia completa, el documento cifrado anterior deberá eliminarse de `private_vault/incidents/attachments/{attachmentId}`.
  - Al bloquear la bóveda o cerrar sesión, la caché en memoria de adjuntos descifrados deberá vaciarse inmediatamente.
- **RF-60 (Retrocompatibilidad y exportación CSV):** Las incidencias históricas sin campo `attachment` deberán mostrarse, editarse y exportarse sin errores. `buildIncidentsRows` en `assets/js/export.js` añadirá la columna `'Documento adjunto'` indicando el nombre del archivo adjunto o `'No'`.

---

## Requisitos No Funcionales

- **RNF-13 (Aislamiento estricto y no regresión):** Ningún módulo fuera de Incidencias (Calendario, Rutinas, Categorías, Boletas/Gastos, Auth, Recuperación) debe alterar su comportamiento ni su interfaz; toda la suite previa (`50/50`) debe permanecer en verde junto con las nuevas pruebas TDD.
- **RNF-14 (Seguridad anti-XSS y privacidad en memoria):** Todo el renderizado del bloque de adjuntos y tarjetas de incidencias se construirá mediante APIs seguras del DOM (cero `innerHTML`, cero `eval`), y el contenido descifrado del adjunto nunca se guardará en texto plano en `localStorage` ni en `firestore`.
