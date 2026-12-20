# Spec 003 — CRUD de Categorías en Calendario y Boletas/Gastos

Estado: implementada

## 1. Contexto y Objetivo
Permitir que **Mamá** administre libremente (crear, leer, editar y eliminar) las categorías de **Calendario** y de **Boletas y Gastos** directamente desde los formularios de creación/edición de actividades y boletas mediante clic derecho sobre el selector de categoría (y un acceso equivalente para dispositivos táctiles), manteniendo sincronización entre dispositivos y compatibilidad total con los registros existentes.

## 2. Usuarios y Roles
- **Mamá (`mariamaguiar23@gmail.com` en Modo Mamá)**: Puede abrir y utilizar el CRUD completo de categorías tanto en Calendario como en Boletas y Gastos.
- **Papá / Marvin (`mcardenasing@gmail.com` o Vista Papá)**: Visualiza y utiliza las categorías vigentes en los selectores y filtros, pero no puede crear, editar ni eliminar categorías.

## 3. Historias de Usuario
- **HU-1**: Como Mamá, quiero hacer clic derecho sobre el campo de Categoría al crear o editar una actividad en el Calendario para agregar, renombrar, cambiar color o eliminar categorías de actividades.
- **HU-2**: Como Mamá, quiero hacer clic derecho sobre el campo de Categoría al registrar o editar una boleta en Boletas y Gastos para administrar las categorías de gastos en CLP.
- **HU-3**: Como Mamá, quiero poder abrir el mismo gestor de categorías desde el celular (donde no existe botón derecho del mouse) mediante un botón auxiliar junto al selector.

## 4. Requisitos Funcionales (EARS)
- **RF-34**: MIENTRAS el perfil activo sea Mamá, CUANDO hace clic derecho sobre el selector de categoría (o pulsa el botón auxiliar de gestión) en el formulario de Actividad del Calendario, EL SISTEMA abre la ventana de gestión CRUD de categorías de Calendario sin mostrar el menú contextual genérico del navegador.
- **RF-35**: MIENTRAS el perfil activo sea Mamá, CUANDO hace clic derecho sobre el selector de categoría (o pulsa el botón auxiliar de gestión) en el formulario de Boleta/Gasto, EL SISTEMA abre la ventana de gestión CRUD de categorías de Boletas y Gastos sin mostrar el menú contextual genérico del navegador.
- **RF-36**: MIENTRAS la vista activa sea Papá (Marvin), EL SISTEMA oculta el botón auxiliar de gestión de categorías y bloquea cualquier operación de creación, edición o eliminación de categorías.
- **RF-37**: CUANDO Mamá crea una nueva categoría, EL SISTEMA valida que el nombre no esté vacío ni duplicado (sin distinguir mayúsculas ni tildes), la incorpora al catálogo correspondiente, actualiza todos los selectores y filtros en pantalla y la selecciona automáticamente en el formulario activo.
- **RF-38**: CUANDO Mamá edita el nombre (o el color en Calendario) de una categoría existente, EL SISTEMA valida ausencia de duplicados, actualiza el catálogo y propaga el cambio a todos los selectores, filtros, tarjetas y registros asociados (incluyendo exportación).
- **RF-39**: CUANDO Mamá solicita eliminar una categoría distinta de `Otro`, EL SISTEMA solicita confirmación indicando cuántos registros la utilizan actualmente y, al confirmar, elimina la categoría y reasigna automáticamente dichos registros a `Otro` sin pérdida de datos.
- **RF-40**: SI Mamá intenta eliminar la categoría de respaldo `Otro`, ENTONCES EL SISTEMA bloquea la eliminación e informa que debe mantenerse como categoría mínima de respaldo.
- **RF-41**: CUANDO se modifican las categorías de Calendario o Gastos, EL SISTEMA persiste los catálogos localmente y los sincroniza con el repositorio privado de datos para que ambos perfiles vean las categorías actualizadas en todos sus dispositivos.

## 5. Requisitos No Funcionales
- **RNF-7**: Compatibilidad retroactiva total con actividades y boletas creadas antes de esta mejora (si no existen categorías personalizadas almacenadas, se cargan los catálogos iniciales por defecto).
- **RNF-8**: Renderizado seguro anti-XSS para nombres de categorías con caracteres especiales, comillas o símbolos.

## 6. Casos Límite y Manejo de Errores
- Creación o edición con nombre duplicado variando solo acentos o mayúsculas (ej. `"alimentacion"` vs `"Alimentación"`).
- Eliminación de categoría actualmente seleccionada en el filtro principal o en el formulario abierto: el filtro vuelve a `"Todas"` o la selección pasa a `Otro`.
- Sincronización cuando el archivo de categorías todavía no existe en el repositorio privado: carga valores por defecto y lo crea automáticamente al guardar el primer cambio.
- Uso desde celular táctil sin botón derecho: el botón auxiliar cumple la misma función con objetivo táctil ≥ 44×44 px.

## 7. Fuera de Alcance
- Categorías personalizables para la sección de Incidencias (mantienen su tipología fija).
- Subcategorías jerárquicas multinivel.

## 8. Criterios de Finalización (DoD)
- [x] Requisitos RF-34 a RF-41 verificados con pruebas unitarias y de integridad pasando al 100% con `node --test tests/*.test.js` (`40/40`).
- [x] `AGENTS.md` y `memory.md` actualizados.
- [x] Código publicado en `main` (GitHub Pages) y `data/categories.json` inicializado en `seguimiento-chris-datos`.
