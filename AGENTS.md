# AGENTS.md — Seguimiento Chris (Calendario, Rutinas, Gastos e Incidencias)

Guía obligatoria para agentes de IA que trabajen en este proyecto.

## Memoria del proyecto (`memory.md`) — OBLIGATORIO
`memory.md` guarda todo lo que debe preservarse entre sesiones: el esquema de datos en Cloud Firestore y `localStorage`, decisiones de arquitectura vigentes e historial de cambios.

1. **Al empezar cualquier tarea:** leer `memory.md` y `docs/constitution.md` completos antes de tocar código.
2. **Durante la tarea:** seguir estrictamente la metodología SDD (`.agents/skills/sdd/SKILL.md`), los estándares visuales (`plantilla_base_apps_skill_md.md`), la separación entre módulos puros y capa DOM, y delegar cualquier cambio en `firestore.rules` al subagente `firestore-rules-author`.
3. **Al terminar cualquier tarea que cambie algo:** ejecutar `node --test tests/*.test.js` y actualizar `memory.md`:
   - Sección 1 si cambia el esquema de datos, colecciones Firestore o persistencia local.
   - Sección 2 si se toma, cambia o elimina una decisión arquitectónica o de diseño.
   - Sección 3: añadir arriba una entrada fechada (`YYYY-MM-DD`) con resumen breve del cambio.
4. Si `memory.md` y el código no coinciden, avisar al usuario antes de seguir.

---

## Descripción del proyecto
Aplicación web de coparentalidad y seguimiento infantil para **Chris**: gestión de calendario y actividades recurrentes, registro de rutinas diarias (dientes, comida, siesta, baño, tareas, remedios), control de boletas y gastos en CLP con foto de comprobante (cámara o galería), y bitácora privada de incidencias.

### Control de acceso por correo y roles (Firebase Auth + `firestore.rules`)
- **Perfil Mamá (`mama`):** exclusivo de `mariamaguiar23@gmail.com` (Google Sign-In verificado). Acceso completo a Calendario (CRUD + recurrencias + exportar CSV), Rutinas, Categorías CRUD, Gastos (CRUD total + exportar CSV), Incidencias privadas (`private_vault/incidents` + adjuntos cifrados en `private_vault/incidents/attachments/{id}` con AES-GCM desde cámara o dispositivo + exportar CSV) y selector para alternar a **Vista Papá (Marvin)**.
- **Perfil Papá / Marvin (`papa`):** accesible por `mcardenasing@gmail.com` (y por `mariamaguiar23@gmail.com` en modo vista Papá). Horarios protegidos (solo lectura de agenda, sin exportar calendario), puede marcar rutinas y completar detalles/notas (`patchEventRoutines`), registrar boletas de gastos, editar/eliminar **solo sus propias boletas** y exportar Excel de Gastos. **Sin acceso alguno a Incidencias ni a CRUD de categorías** (bloqueado tanto en UI como en servidor por `firestore.rules`).

---

## Stack y restricciones técnicas
- **HTML5 semántico:** `index.html` con `<header>`, `<nav>`, `<main>`, `<section>`, `<footer>` (firma oficial `Análisis/Diseño de Andrés Aguiar | Santiago de Chile`) y `<dialog>` nativos.
- **Tailwind CSS vía CDN:** configurado en `<head>` con `darkMode: 'class'`.
- **CSS personalizado:** `assets/css/custom.css` con variables `:root` (tema claro/oscuro), animaciones respetando `prefers-reduced-motion` y reglas de impresión `@media print`.
- **JavaScript Vanilla ES6+ modular (sin bundlers):**
  - `assets/js/auth.js`: RBAC por correo autorizado, permisos por rol y vista activa.
  - `assets/js/categories.js`: Lógica pura CRUD de categorías de Calendario y Boletas/Gastos (solo `mama`, anti-duplicados, reasignación segura a `Otro`).
  - `assets/js/events.js`: Lógica pura de actividades, recurrencias, rutinas y resumen WhatsApp.
  - `assets/js/expenses.js`: Lógica pura de gastos CLP, estadísticas, permisos por propietario y validación de imágenes.
  - `assets/js/incidents.js`: Lógica pura de incidencias privadas (solo `mama`), validación de documentos adjuntos (imágenes/PDF) y cifrado AES-GCM.
  - `assets/js/storage.js`: Helpers de almacenamiento local (`localStorage`), fusión por timestamp y reconciliación anti-sobrescritura.
  - `assets/js/firebase-config.js`: Configuración pública del Web App Firebase (`seguimiento-chris-app`).
  - `assets/js/firebase-store.js`: Adaptador Cloud Firestore + Firebase Auth (Google Sign-In, `onSnapshot` tiempo real, escrituras atómicas por documento, `patchEventRoutines` y migración local).
  - `assets/js/export.js`: Exportación CSV (UTF-8 BOM, protección anti CSV-Injection) e impresión PDF.
  - `assets/js/main.js`: Controlador de UI, hidratación segura del DOM (anti-XSS), preservación de foco (`renderPreservingFocus`), modales `<dialog>` y toasts.
- **Backend Firebase (`seguimiento-chris-app`):** `firebase.json`, `.firebaserc`, `firestore.rules`, `firestore.indexes.json`. Despliegue de reglas con `npx -y firebase-tools@latest deploy --only firestore:rules --project seguimiento-chris-app`.
- **Iconografía:** Lucide Icons vía CDN (`window.lucide.createIcons()`).
- **Pruebas:** Ejecutor nativo `node --test tests/*.test.js` (Node.js ≥ 20).
- **Despliegue:** Código público en GitHub (`seguimiento-chris` + GitHub Pages); datos en tiempo real en Cloud Firestore (`seguimiento-chris-app`, `southamerica-west1`).

---

## Cómo probar
1. **Pruebas unitarias:** Ejecutar `node --test tests/*.test.js` y verificar 100% en verde.
2. **Control de acceso (Google Sign-In + `firestore.rules`):**
   - Iniciar sesión con `mariamaguiar23@gmail.com` → confirmar acceso a Calendario (crear/editar/borrar), Categorías CRUD, Gastos, Incidencias cifradas y cambio a Vista Papá.
   - Iniciar sesión con `mcardenasing@gmail.com` → confirmar horarios protegidos, marcado de rutinas/detalles, CRUD solo sobre boletas de Marvin, exportación de gastos y **ausencia total de Incidencias**.
   - Intentar ingresar con una cuenta Google no autorizada → confirmar cierre automático de sesión y rechazo claro.
3. **Tema Claro / Oscuro:** Verificar alternancia y persistencia tras recargar (`localStorage`).
4. **Boletas y Lightbox:** Subir foto de comprobante tanto desde **Tomar foto** (cámara) como desde **Elegir del dispositivo** (galería/archivos), abrir visor `<dialog>` y comprobar cierre con Escape/botón.
5. **Exportación e Impresión:** Probar descarga CSV (Excel) y previsualización PDF (`Ctrl + P`).
6. **Vista móvil:** Verificar en DevTools (375×667 px y 390×844 px) sin desbordamiento horizontal y con botones táctiles cómodos.
7. **Escritura fluida durante sincronización:** Escribir en los campos de comida, siesta y notas con FireDB conectado y confirmar que el cursor/foco nunca se pierde al escribir ni al llegar cambios en tiempo real (`blur` + `renderPreservingFocus`).
8. **CRUD de Categorías (clic derecho / botón ⚙️):** En Modo Mamá, abrir *Nueva actividad* y *Registrar boleta/gasto*, hacer clic derecho sobre el campo Categoría (o pulsar ⚙️) y comprobar creación, edición, protección de `Otro` y reasignación a `Otro` al eliminar; en Vista Papá (Marvin), confirmar que el gestor de categorías no está disponible.
9. **Rescate anti-sobrescritura:** Verificar en Configuración (⚙️) el resumen de respaldo local (`chris_pre_firedb_backup_v1` / `chris_app_v1`) y que los registros previos nunca sean borrados por un snapshot inicial vacío.
10. **Documentos en Incidencias (solo Mamá):** Desbloquear la bóveda con `mariamaguiar23@gmail.com`, crear/editar una incidencia adjuntando una foto con **Tomar foto** o una imagen/PDF con **Elegir del dispositivo**, comprobar vista previa, que **Cancelar** y **Guardar incidencia** cierren y guarden de inmediato (con y sin adjunto), apertura desde la tarjeta (lightbox para imágenes / visor o descarga para PDF), reemplazo/eliminación y verificar que en Vista Papá / Marvin no existe acceso alguno.

---

## Formato de respuesta al terminar una tarea
- Resumen de 3-4 líneas de lo creado o cambiado.
- Pasos para probarlo.
- Decisiones tomadas por cuenta propia que el usuario deba revisar.
- Confirmar que `memory.md` se ha actualizado.
