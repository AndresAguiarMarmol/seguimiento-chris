# Spec 006 — Recuperación de Datos y Migración Segura Anti-Sobrescritura hacia FireDB

Estado: implementada

## 1. Contexto y Objetivo
Al migrar a Cloud Firestore recién creado (vacío), el primer snapshot remoto sobrescribió la caché local del dispositivo con listas vacías (`[]`), ocultando registros previos antes de que el usuario pudiera subirlos. El objetivo es restaurar todos los registros guardados en el respaldo previo hacia Cloud Firestore y blindar la aplicación para que nunca sobrescriba datos locales previos o heredados (`chris_app_v1` / `chris_cache_v1`) con snapshots vacíos, rescatándolos y fusionándolos automáticamente.

## 2. Usuarios y Roles
- **Mamá (`mariamaguiar23@gmail.com`)** y **Papá / Marvin (`mcardenasing@gmail.com`)**: conservan intactos sus registros históricos y locales al cambiar o actualizar de dispositivo.

## 3. Historias de Usuario
- **HU-1**: Como Mamá, quiero recuperar en FireDB todas las actividades, boletas, categorías e incidencias cifradas respaldadas previamente sin perder ningún registro.
- **HU-2**: Como Mamá o Marvin, quiero que si mi dispositivo tiene datos locales anteriores (incluyendo la versión inicial de la app) que aún no están en FireDB, la app haga una copia de seguridad local y los rescate automáticamente en lugar de borrarlos con una nube vacía.

## 4. Requisitos Funcionales (EARS)
- **RF-52**: CUANDO la aplicación inicia con datos locales previos (en caché actual o en el formato heredado `chris_app_v1`) y todavía no existe copia de respaldo previa a FireDB, EL SISTEMA guarda una copia inmutable en el dispositivo que no puede ser sobrescrita por snapshots remotos vacíos.
- **RF-53**: CUANDO se recibe el primer snapshot de actividades o boletas desde FireDB y existen registros locales recuperables que no figuran en la nube, EL SISTEMA fusiona ambos conjuntos por identificador y marca de tiempo sin sobrescribir los registros locales y los sincroniza hacia FireDB según los permisos del rol activo.
- **RF-54**: CUANDO existen registros en el formato heredado (`chris_app_v1`, con listas `events` y `gastos`), EL SISTEMA los normaliza al esquema vigente (`events` y `expenses` con responsable y correo) para incorporarlos sin pérdida de datos.
- **RF-55**: MIENTRAS el modal de Configuración esté abierto, EL SISTEMA indica cuántos registros existen en el respaldo local recuperable del dispositivo y ofrece un botón dedicado para rescatarlos y subirlos a FireDB o descargarlos en JSON.

## 5. Requisitos No Funcionales
- **RNF-12**: Idempotencia en la recuperación: ejecutar el rescate múltiples veces no debe duplicar actividades ni boletas (fusión determinista por `id`).

## 6. Casos Límite y Manejo de Errores
- Nube vacía (`[]`) + dispositivo con 10 actividades y 5 boletas locales: el dispositivo conserva sus 15 registros y los sube a FireDB.
- Nube con 2 actividades + dispositivo con 3 actividades distintas: tras la fusión existen 5 actividades en ambos lados.
- Clave heredada `chris_app_v1` con campos `gastos` sin `createdByEmail` ni `updatedAt`: se normalizan automáticamente antes de migrar.

## 7. Fuera de Alcance
- Recuperación forense de datos borrados de Safari/iOS cuando el sistema operativo ya limpió por completo `localStorage` sin copia previa en nube ni respaldo JSON.

## 8. Criterios de Finalización (DoD)
- [x] Datos respaldados en `seguimiento-chris-datos` restaurados y verificados en Cloud Firestore (`seguimiento-chris-app`).
- [x] Requisitos RF-52 a RF-55 cubiertos por pruebas unitarias y de integridad pasando al 100% con `node --test tests/*.test.js` (`50/50`).
- [x] `memory.md` y `AGENTS.md` actualizados y parche publicado en GitHub Pages.
