# Spec 001 — Seguimiento Chris (Calendario, Rutinas, Gastos e Incidencias)

Estado: implementada

## 1. Contexto y Objetivo
Facilitar la coordinación de coparentalidad y el cuidado diario de **Chris** mediante una aplicación web compartida entre Mamá y Papá (Marvin), permitiendo gestionar actividades y visitas periódicas, registrar rutinas diarias de cuidado, llevar trazabilidad transparente de boletas y gastos en pesos chilenos (CLP), y mantener una bitácora estrictamente privada de incidencias exclusiva para Mamá, con respaldo y sincronización entre dispositivos.

## 2. Usuarios y Roles
- **Mamá (`mariamaguiar23@gmail.com`)**: Administradora principal con acceso total a Calendario (creación, edición, eliminación y exportación), Rutinas, Boletas y Gastos (gestión completa), Incidencias privadas cifradas, configuración de sincronización y facultad de alternar a **Vista Papá (Marvin)** para verificar o registrar desde esa perspectiva.
- **Papá / Marvin (`mcardenasing@gmail.com`)**: Acceso exclusivo a **Vista Papá (Marvin)**. Visualiza el calendario en modo protegido (solo lectura de horarios), marca rutinas de Chris y anota detalles de cuidado, registra boletas de gastos, edita o elimina únicamente las boletas que él mismo creó, y exporta gastos. No posee acceso ni visibilidad alguna sobre Incidencias ni sobre el perfil Mamá.

## 3. Historias de Usuario
- **HU-1**: Como Mamá, quiero acceder con mi correo autorizado y PIN personal para administrar el calendario, los gastos y las incidencias privadas de Chris con tranquilidad.
- **HU-2**: Como Mamá, quiero poder cambiar a la Vista Papá (Marvin) desde mi sesión para comprobar exactamente qué ve Marvin y qué información está protegida.
- **HU-3**: Como Papá (Marvin), quiero ingresar con mi correo autorizado y PIN personal para revisar los horarios de visitas, marcar las rutinas de Chris (comida, siesta, dientes, etc.) y subir mis boletas de gastos.
- **HU-4**: Como Mamá, quiero crear actividades únicas o periódicas (diaria, semanal con días específicos, quincenal o mensual) para planificar visitas, colegio, médico y talleres sin repetir carga manual.
- **HU-5**: Como Mamá o Marvin, quiero registrar boletas con foto, monto en CLP y categoría, ver el total general y el desglose por responsable, y exportar los gastos a planilla de cálculo.
- **HU-6**: Como Mamá, quiero registrar incidencias en una sección completamente privada y protegida, invisible e ilegible para Marvin, y poder exportarlas o imprimirlas cuando sea necesario.
- **HU-7**: Como Mamá o Marvin, quiero copiar un resumen claro de las actividades y rutinas para compartirlo rápidamente por WhatsApp, y que los cambios se sincronicen entre nuestros dispositivos.

## 4. Definiciones y Glosario
- **Correo autorizado**: Únicamente `mariamaguiar23@gmail.com` (perfil Mamá) y `mcardenasing@gmail.com` (perfil Papá / Marvin), evaluados sin distinguir mayúsculas ni espacios sobrantes.
- **Rutina diaria**: Conjunto de seis indicadores de cuidado por actividad: lavado de dientes, alimentación, siesta, baño, tareas escolares y medicamentos, más campos de texto para detalle de comida, detalle de siesta y notas generales.
- **Boleta propia de Marvin**: Registro de gasto cuyo creador es Marvin (`mcardenasing@gmail.com` o responsable `Marvin` creado desde su sesión).
- **Incidencia privada**: Registro sensible de retrasos, inasistencias, cambios de horario, salud/cuidado u otros eventos que solo puede existir y leerse bajo la sesión de Mamá.

## 5. Requisitos Funcionales (EARS)

### Control de Acceso y Sesiones
- **RF-1**: CUANDO un usuario intenta iniciar sesión con un correo electrónico, EL SISTEMA normaliza el correo (minúsculas y sin espacios extremos) y permite el acceso únicamente si coincide con `mariamaguiar23@gmail.com` o `mcardenasing@gmail.com`.
- **RF-2**: SI un usuario intenta iniciar sesión con un correo no autorizado o un PIN incorrecto, ENTONCES EL SISTEMA rechaza el ingreso, muestra un mensaje descriptivo sin revelar credenciales válidas y mantiene ocultos todos los módulos de datos.
- **RF-3**: CUANDO un usuario autorizado ingresa por primera vez sin PIN configurado, EL SISTEMA solicita definir un PIN numérico de al menos 4 dígitos con confirmación y lo almacena protegido (nunca en texto plano); además, MIENTRAS la sesión sea Mamá, EL SISTEMA permite restablecer el PIN de cualquiera de los dos perfiles autorizados.
- **RF-4**: MIENTRAS la sesión activa pertenezca a `mariamaguiar23@gmail.com`, EL SISTEMA habilita el perfil Mamá con control total y ofrece un selector visible para alternar entre "Modo Mamá" y "Vista Papá (Marvin)".
- **RF-5**: MIENTRAS la sesión activa pertenezca a `mcardenasing@gmail.com`, EL SISTEMA bloquea el acceso exclusivamente en "Vista Papá (Marvin)", oculta el selector de cambio a Modo Mamá e impide cualquier acción administrativa o de incidencias.
- **RF-6**: CUANDO el usuario selecciona "Cerrar sesión", EL SISTEMA finaliza la sesión activa, limpia las claves en memoria y retorna a la pantalla de acceso.

### Calendario y Actividades Periódicas
- **RF-7**: MIENTRAS el perfil activo sea Mamá, EL SISTEMA permite crear, editar y eliminar actividades con título, categoría (Visita Papá, Colegio/Jardín, Médico/Salud, Deporte/Taller, Otro), fecha, hora de inicio y hora de término.
- **RF-8**: CUANDO Mamá crea una actividad con periodicidad (diaria, semanal con selección de días de la semana, quincenal o mensual) y cantidad de repeticiones entre 2 y 52, EL SISTEMA genera todas las fechas correspondientes respetando la fecha calendario local y ajustando fin de mes cuando corresponda (por ejemplo, día 31 en meses más cortos).
- **RF-9**: SI al guardar una actividad faltan el título o la fecha, o la hora de término es igual o anterior a la hora de inicio, ENTONCES EL SISTEMA impide el guardado e indica exactamente el campo a corregir.
- **RF-10**: MIENTRAS la vista activa sea Papá (Marvin), EL SISTEMA muestra un aviso de horarios protegidos, impide crear, editar horarios o eliminar actividades, y oculta la exportación del calendario.
- **RF-11**: EL SISTEMA muestra las actividades ordenadas cronológicamente, permite filtrar por categoría y buscar por texto libre (título, fecha o notas), e indica un estado vacío claro cuando no existan coincidencias.

### Rutinas de Cuidado y Resumen
- **RF-12**: CUANDO Mamá o Marvin activa o desactiva una rutina (dientes, comida, siesta, baño, tareas, remedios) o modifica el detalle de comida, siesta o notas de una actividad, EL SISTEMA guarda el cambio automáticamente y registra quién realizó la última actualización junto con la hora local.
- **RF-13**: EL SISTEMA muestra en cada actividad un indicador visual del avance de rutinas completadas sobre el total de seis rutinas.
- **RF-14**: CUANDO Mamá o Marvin selecciona "Copiar resumen", EL SISTEMA genera un resumen legible de las actividades y rutinas visibles listo para pegar en WhatsApp y muestra confirmación no bloqueante.

### Boletas y Gastos (CLP)
- **RF-15**: EL SISTEMA calcula y muestra en tiempo real los totales en pesos chilenos (CLP) formateados con separador de miles: Total General, Total Mamá, Total Marvin y la diferencia/balance entre ambos.
- **RF-16**: CUANDO Mamá o Marvin registra un gasto, EL SISTEMA permite adjuntar opcionalmente una fotografía del comprobante (optimizada automáticamente para reducir peso), ingresar monto positivo en CLP, fecha local, comercio/descripción, responsable y categoría (Alimentación, Salud/Farmacia, Ropa/Calzado, Colegio/Útiles, Recreación/Paseos, Otro).
- **RF-17**: MIENTRAS la sesión activa sea Marvin, EL SISTEMA preselecciona y fija al responsable del nuevo gasto como "Marvin", permite editar o eliminar únicamente las boletas creadas por Marvin, e impide editar o eliminar las boletas registradas por Mamá.
- **RF-18**: MIENTRAS el perfil activo sea Mamá, EL SISTEMA permite registrar gastos a nombre de Mamá o Marvin, y editar o eliminar cualquier boleta registrada.
- **RF-19**: EL SISTEMA permite filtrar los gastos por responsable, por categoría, por mes y por búsqueda de texto, y visualizar la fotografía adjunta en un visor ampliado con opción de descarga y cierre accesible.
- **RF-20**: CUANDO Mamá o Marvin selecciona "Exportar Gastos", EL SISTEMA descarga una planilla compatible con Excel con los registros de gastos en CLP.

### Incidencias Privadas (Exclusivo Mamá)
- **RF-21**: MIENTRAS la sesión pertenezca a `mcardenasing@gmail.com` o la vista activa sea "Vista Papá (Marvin)", EL SISTEMA oculta completamente la pestaña de Incidencias y bloquea cualquier intento de lectura, creación, edición, eliminación o exportación de incidencias.
- **RF-22**: MIENTRAS la sesión pertenezca a `mariamaguiar23@gmail.com` y la vista activa sea "Modo Mamá", EL SISTEMA permite crear, editar, eliminar, filtrar por tipo y exportar incidencias (fecha, tipo: Retraso, Inasistencia, Cambio de horario, Salud/Cuidado, Otro; título y notas detalladas).
- **RF-23**: EL SISTEMA almacena el registro de incidencias protegido mediante cifrado con clave privada exclusiva de Mamá, de modo que su contenido no sea legible sin dicha clave ni siquiera accediendo directamente a los datos almacenados.

### Sincronización, Respaldo, Exportación y Experiencia de Usuario
- **RF-24**: CUANDO existe conexión configurada al repositorio privado de datos, EL SISTEMA sincroniza automáticamente los cambios de calendario, rutinas, gastos e incidencias cifradas, mostrando el estado de sincronización y resolviendo conflictos de edición concurrente sin sobrescribir datos recientes de la otra persona.
- **RF-25**: SI falla la conexión a internet o el repositorio no está disponible temporalmente, ENTONCES EL SISTEMA conserva los cambios localmente, informa el estado "Pendiente de sincronización" y permite reintentar cuando vuelva la conexión.
- **RF-26**: CUANDO el usuario exporta cualquier módulo a planilla de cálculo (Calendario, Gastos o Incidencias según permisos), EL SISTEMA neutraliza celdas potencialmente interpretables como fórmulas para prevenir ejecución no deseada al abrir el archivo.
- **RF-27**: CUANDO el usuario solicita imprimir o guardar en PDF, EL SISTEMA adapta la presentación ocultando controles de navegación, botones y fondos oscuros para producir un documento legible en papel o PDF.
- **RF-28**: EL SISTEMA ofrece alternancia entre modo Claro y modo Oscuro con persistencia por dispositivo, mensajes de confirmación no bloqueantes (sin ventanas emergentes nativas intrusivas) y pie de página institucional con la firma `Análisis/Diseño de Andrés Aguiar | Santiago de Chile`.

## 6. Requisitos No Funcionales
- **RNF-1 (Accesibilidad)**: Contraste mínimo 4.5:1 (WCAG AA) en modo Claro y modo Oscuro, navegación completa por teclado, foco visible y objetivos táctiles de al menos 44×44 px en dispositivos móviles.
- **RNF-2 (Responsividad)**: Adaptación fluida desde 360 px de ancho (móviles) hasta escritorio sin desbordamiento horizontal.
- **RNF-3 (Seguridad de presentación)**: Todo texto ingresado por usuarios debe mostrarse de forma segura evitando interpretación como código ejecutable o ruptura de campos al usar comillas o símbolos especiales.
- **RNF-4 (Precisión de fechas)**: Todas las fechas por defecto y marcas horarias utilizan la hora local del dispositivo, sin desplazamientos erróneos por horario UTC.
- **RNF-5 (Rendimiento de imágenes)**: Las fotografías de boletas se comprimen antes de guardarse para mantener cargas rápidas y consumo reducido de almacenamiento.

## 7. Casos Límite y Manejo de Errores
- **Correo con espacios o mayúsculas**: `  MariaMAguiar23@GMAIL.com ` debe reconocerse como `mariamaguiar23@gmail.com`.
- **Recurrencia mensual en día 31**: Si se crea una actividad el 31 de enero con repetición mensual, febrero debe generarse el 28 (o 29 en año bisiesto) y marzo volver a respetar el día 31 o secuencia consistente sin saltar meses.
- **Recurrencia semanal sin días seleccionados**: Se debe mantener al menos un día seleccionado (por defecto el día de la fecha inicial).
- **Montos inválidos**: Montos en cero, negativos o no numéricos en gastos deben rechazarse con mensaje claro.
- **Texto con caracteres especiales**: Títulos o notas con `"`, `'`, `<script>` o `;` no deben romper la interfaz ni las columnas del archivo exportado.
- **Conflicto concurrente**: Si Mamá y Marvin guardan cambios casi al mismo tiempo, se debe fusionar por identificador y marca de tiempo antes de persistir.
- **Sin conexión / dispositivo sin configurar**: La aplicación debe seguir siendo 100% utilizable en modo local y mostrar una guía clara para conectar el repositorio privado de sincronización.

## 8. Fuera de Alcance
- Notificaciones push automáticas del sistema operativo (requiere servidor backend dedicado).
- Reconocimiento óptico automático (OCR) de montos desde fotos de boletas.
- Chat en tiempo real integrado dentro de la aplicación (se resuelve mediante "Copiar resumen" para WhatsApp).
- Registro abierto de nuevos usuarios fuera de los dos correos autorizados.

## 9. Criterios de Finalización (DoD)
- [x] Todos los Requisitos Funcionales (RF-1 a RF-28) verificados mediante pruebas automatizadas o inspección de integridad.
- [x] Suite de pruebas pasando al 100% en verde (`28/28` con `node --test tests/*.test.js`).
- [x] Verificación de permisos cruzados con ambos correos (`mariamaguiar23@gmail.com` y `mcardenasing@gmail.com`) y rechazo de correo no autorizado.
- [ ] Verificación visual interactiva en navegador (pendiente de habilitar depuración remota Chrome o prueba manual del usuario en `index.html`).
- [x] Reglas de impresión PDF (`@media print`) y exportación CSV anti-inyección verificadas.
- [x] Código publicado en repositorio público `seguimiento-chris` (GitHub Pages activo en `https://andresaguiarmarmol.github.io/seguimiento-chris/`) y respaldo de datos creado e inicializado en repositorio privado `seguimiento-chris-datos`.

## 10. Dudas Abiertas
- Ninguna pendiente de arquitectura principal; solo confirmar si deseas aprobar esta especificación para pasar a Fase 3 (Plan Técnico) y Fase 4 (Tareas).
