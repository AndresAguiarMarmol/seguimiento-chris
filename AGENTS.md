# AGENTS.md — Seguimiento Chris (Calendario, Rutinas, Gastos e Incidencias)

Guía obligatoria para agentes de IA que trabajen en este proyecto.

## Memoria del proyecto (`memory.md`) — OBLIGATORIO
`memory.md` guarda todo lo que debe preservarse entre sesiones: el esquema de datos, persistencia en `localStorage` y GitHub, decisiones de arquitectura vigentes e historial de cambios.

1. **Al empezar cualquier tarea:** leer `memory.md` y `docs/constitution.md` completos antes de tocar código.
2. **Durante la tarea:** seguir estrictamente la metodología SDD (`.agents/skills/sdd/SKILL.md`), los estándares visuales (`plantilla_base_apps_skill_md.md`) y la separación entre módulos puros y capa DOM.
3. **Al terminar cualquier tarea que cambie algo:** ejecutar `node --test tests/*.test.js` y actualizar `memory.md`:
   - Sección 1 si cambia el esquema de datos, persistencia local o estructura en GitHub.
   - Sección 2 si se toma, cambia o elimina una decisión arquitectónica o de diseño.
   - Sección 3: añadir arriba una entrada fechada (`YYYY-MM-DD`) con resumen breve del cambio.
4. Si `memory.md` y el código no coinciden, avisar al usuario antes de seguir.

---

## Descripción del proyecto
Aplicación web de coparentalidad y seguimiento infantil para **Chris**: gestión de calendario y actividades recurrentes, registro de rutinas diarias (dientes, comida, siesta, baño, tareas, remedios), control de boletas y gastos en CLP con foto de comprobante, y bitácora privada de incidencias.

### Control de acceso por correo y roles
- **Perfil Mamá (`mama`):** exclusivo de `mariamaguiar23@gmail.com`. Acceso completo a Calendario (CRUD + recurrencias + exportar CSV), Rutinas, Gastos (CRUD total + exportar CSV), Incidencias privadas (CRUD + cifrado + exportar CSV) y selector para alternar a **Vista Papá (Marvin)**.
- **Perfil Papá / Marvin (`papa`):** accesible por `mcardenasing@gmail.com` (y por `mariamaguiar23@gmail.com` en modo vista Papá). Horarios protegidos (solo lectura de agenda, sin exportar calendario), puede marcar rutinas y completar detalles/notas, registrar boletas de gastos, editar/eliminar **solo sus propias boletas** y exportar Excel de Gastos. **Sin acceso alguno a Incidencias.**

---

## Stack y restricciones técnicas
- **HTML5 semántico:** `index.html` con `<header>`, `<nav>`, `<main>`, `<section>`, `<footer>` (firma oficial `Análisis/Diseño de Andrés Aguiar | Santiago de Chile`) y `<dialog>` nativos.
- **Tailwind CSS vía CDN:** configurado en `<head>` con `darkMode: 'class'`.
- **CSS personalizado:** `assets/css/custom.css` con variables `:root` (tema claro/oscuro), animaciones respetando `prefers-reduced-motion` y reglas de impresión `@media print`.
- **JavaScript Vanilla ES6+ modular (sin bundlers):**
  - `assets/js/auth.js`: RBAC por correo autorizado, validación PIN (hash SHA-256/PBKDF2) y sesión.
  - `assets/js/categories.js`: Lógica pura CRUD de categorías de Calendario y Boletas/Gastos (solo `mama`, anti-duplicados, reasignación segura a `Otro`).
  - `assets/js/events.js`: Lógica pura de actividades, recurrencias, rutinas y resumen WhatsApp.
  - `assets/js/expenses.js`: Lógica pura de gastos CLP, estadísticas, permisos por propietario y compresión de boletas.
  - `assets/js/incidents.js`: Lógica pura de incidencias privadas (solo `mama`) y cifrado AES-GCM.
  - `assets/js/storage.js`: Persistencia híbrida GitHub Contents API (`seguimiento-chris-datos` privado) + caché offline `localStorage`.
  - `assets/js/export.js`: Exportación CSV (UTF-8 BOM, protección anti CSV-Injection) e impresión PDF.
  - `assets/js/main.js`: Controlador de UI, hidratación segura del DOM (anti-XSS), eventos, modales `<dialog>` y toasts.
- **Iconografía:** Lucide Icons vía CDN (`window.lucide.createIcons()`).
- **Pruebas:** Ejecutor nativo `node --test tests/*.test.js` (Node.js ≥ 20).
- **Despliegue:** Código público en GitHub (`seguimiento-chris` + GitHub Pages); datos sincronizados en repositorio privado (`seguimiento-chris-datos`).

---

## Cómo probar
1. **Pruebas unitarias:** Ejecutar `node --test tests/*.test.js` y verificar 100% en verde.
2. **Control de acceso:**
   - Iniciar sesión con `mariamaguiar23@gmail.com` → confirmar acceso a Calendario (crear/editar/borrar), Gastos, Incidencias y cambio a Vista Papá.
   - Iniciar sesión con `mcardenasing@gmail.com` → confirmar horarios protegidos, marcado de rutinas, CRUD solo sobre boletas de Marvin, exportación de gastos y **ausencia total de Incidencias**.
   - Intentar ingresar con un correo no autorizado → confirmar rechazo claro.
3. **Tema Claro / Oscuro:** Verificar alternancia y persistencia tras recargar (`localStorage`).
4. **Boletas y Lightbox:** Subir foto de comprobante tanto desde **Tomar foto** (cámara) como desde **Elegir del dispositivo** (galería/archivos), abrir visor `<dialog>` y comprobar cierre con Escape/botón.
5. **Exportación e Impresión:** Probar descarga CSV (Excel) y previsualización PDF (`Ctrl + P`).
6. **Vista móvil:** Verificar en DevTools (375×667 px y 390×844 px) sin desbordamiento horizontal y con botones táctiles cómodos.
7. **Escritura fluida durante sincronización:** Escribir en los campos de comida, siesta y notas con GitHub sincronizado y confirmar que el cursor/foco nunca se pierde al escribir ni al pasar de un campo a otro (la sincronización ocurre al salir del campo `blur` sin destruir el DOM).
8. **CRUD de Categorías (clic derecho / botón ⚙️):** En Modo Mamá, abrir *Nueva actividad* y *Registrar boleta/gasto*, hacer clic derecho sobre el campo Categoría (o pulsar ⚙️) y comprobar creación, edición, protección de `Otro` y reasignación a `Otro` al eliminar; en Vista Papá (Marvin), confirmar que el gestor de categorías no está disponible.

---

## Formato de respuesta al terminar una tarea
- Resumen de 3-4 líneas de lo creado o cambiado.
- Pasos para probarlo.
- Decisiones tomadas por cuenta propia que el usuario deba revisar.
- Confirmar que `memory.md` se ha actualizado.
