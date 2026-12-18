# Spec 002 — Preservación de Foco y Escritura Fluida durante Sincronización

Estado: implementada

## 1. Contexto y Objetivo
Al redactar información en los campos de texto de **Seguimiento Chris** (como qué comió Chris, horario de siesta, notas de visita o buscadores), la sincronización automática interrumpía la escritura, hacía perder el apuntador/cursor (cerrando el teclado en dispositivos móviles) y podía sobrescribir caracteres recién escritos con una versión anterior. El objetivo es garantizar una escritura continua sin interrupciones, sincronizando al salir del campo y conservando siempre el foco y los datos más recientes.

## 2. Usuarios y Roles
- **Mamá (`mariamaguiar23@gmail.com`)** y **Papá / Marvin (`mcardenasing@gmail.com`)**: ambos editan rutinas y campos de texto de cuidado diariamente desde celular y escritorio.

## 3. Historias de Usuario
- **HU-1**: Como Mamá o Marvin, quiero escribir libremente en los campos de comida, siesta y notas sin que el cursor se pierda ni se cierre el teclado mientras escribo.
- **HU-2**: Como Mamá o Marvin, quiero que al terminar de escribir y salir del campo mis cambios se sincronicen automáticamente sin borrar nada que haya editado después.

## 4. Requisitos Funcionales (EARS)
- **RF-29**: MIENTRAS el usuario escribe dentro de un campo de detalle de actividad (comida, siesta o notas), EL SISTEMA guarda los cambios de forma inmediata localmente sin disparar sincronización remota ni reconstruir los campos en pantalla.
- **RF-30**: CUANDO el usuario sale de un campo de detalle modificado (`blur`) o minimiza/cambia de pestaña con cambios locales pendientes, EL SISTEMA inicia la sincronización remota en segundo plano sin quitar el foco del nuevo campo que el usuario haya seleccionado.
- **RF-31**: CUANDO una sincronización remota finaliza sin cambios fusionados provenientes del otro dispositivo, EL SISTEMA actualiza únicamente el estado de sincronización sin destruir ni recrear los elementos interactivos actuales.
- **RF-32**: SI durante una sincronización en curso el usuario realiza nuevas modificaciones locales, ENTONCES EL SISTEMA conserva siempre la versión local más reciente y encola automáticamente una sincronización adicional al concluir la actual, evitando envíos simultáneos superpuestos.
- **RF-33**: CUANDO una descarga inicial o una fusión remota requiera actualizar la vista en pantalla mientras un campo de texto tiene el foco activo, EL SISTEMA preserva el foco en el mismo campo, la posición exacta del cursor y el texto en curso del usuario.

## 5. Requisitos No Funcionales
- **RNF-6**: Cero pérdida de caracteres ni pérdida de foco en entradas de texto durante operaciones de sincronización en segundo plano.

## 6. Casos Límite y Manejo de Errores
- Escritura inmediata tras abrir la aplicación mientras finaliza la descarga inicial desde el repositorio privado.
- Edición de un segundo campo mientras la sincronización del primer campo aún está en tránsito.
- Conflicto de edición simultánea entre Mamá y Marvin (fusión de cambios remotos mientras uno de los dos está escribiendo).
- Bloqueo de pantalla del celular tras escribir sin pulsar otro campo: respaldo inmediato en almacenamiento local e intento de envío en `visibilitychange`.

## 7. Fuera de Alcance
- Edición colaborativa carácter por carácter en tiempo real (CRDT / WebSockets).

## 8. Criterios de Finalización (DoD)
- [x] Requisitos RF-29 a RF-33 cubiertos por pruebas unitarias y de integridad pasando al 100% con `node --test tests/*.test.js` (`32/32`).
- [x] `memory.md` y `AGENTS.md` actualizados.
- [x] Cambios publicados en `main` y desplegados en GitHub Pages.
