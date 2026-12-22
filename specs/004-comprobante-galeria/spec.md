# Spec 004 — Comprobante de Boleta desde Cámara o Memoria del Dispositivo

Estado: implementada

## 1. Contexto y Objetivo
Al registrar o editar una boleta/gasto en **Seguimiento Chris**, el selector actual forzaba la apertura directa de la cámara en teléfonos móviles, impidiendo adjuntar imágenes o capturas de comprobantes ya guardados en la galería o memoria del dispositivo. El objetivo es ofrecer ambas opciones de forma clara y cómoda tanto para Mamá como para Marvin.

## 2. Usuarios y Roles
- **Mamá (`mariamaguiar23@gmail.com`)** y **Papá / Marvin (`mcardenasing@gmail.com`)**: ambos pueden adjuntar comprobantes de boletas desde cámara o desde la memoria del dispositivo en las boletas que tienen permiso para crear o editar.

## 3. Historias de Usuario
- **HU-1**: Como Mamá o Marvin, quiero poder elegir si tomo una foto nueva con la cámara o selecciono una imagen ya guardada en mi celular/PC al registrar o editar una boleta.
- **HU-2**: Como Mamá o Marvin, quiero recibir un mensaje claro si el archivo elegido no es una imagen válida o supera el límite permitido, sin perder los demás datos ingresados en el formulario.

## 4. Requisitos Funcionales (EARS)
- **RF-42**: MIENTRAS el formulario de "Registrar / Editar boleta / gasto" esté abierto, EL SISTEMA presenta dos acciones claramente diferenciadas para adjuntar el comprobante: "Tomar foto" (cámara del dispositivo) y "Elegir del dispositivo" (galería / almacenamiento local).
- **RF-43**: CUANDO el usuario selecciona una imagen mediante "Tomar foto" o "Elegir del dispositivo", EL SISTEMA valida que sea una imagen admitida con tamaño previo máximo de 15 MB, la comprime automáticamente y muestra la vista previa junto al nombre del archivo y la opción "Quitar foto".
- **RF-44**: SI el archivo seleccionado no es una imagen válida, supera los 15 MB o no puede decodificarse, ENTONCES EL SISTEMA rechaza el archivo, muestra un aviso claro al usuario y preserva intactos el comprobante previo y el resto de los campos del formulario.
- **RF-45**: CUANDO el usuario pulsa "Quitar foto" o abre nuevamente el formulario de boleta, EL SISTEMA limpia ambos selectores de archivo para permitir volver a elegir incluso el mismo archivo en un intento posterior.

## 5. Requisitos No Funcionales
- **RNF-9**: Ambos botones ("Tomar foto" y "Elegir del dispositivo") cumplen con objetivos táctiles accesibles (≥ 44 px) y funcionan con teclado y lector de pantalla.

## 6. Casos Límite y Manejo de Errores
- Elección repetida del mismo archivo tras pulsar "Quitar foto".
- Selección de un archivo no imagen (por ejemplo `.txt`, `.pdf` o `.docx`) en equipos de escritorio donde el usuario cambie el filtro del explorador.
- Imagen dañada o formato no decodificable por el navegador.
- Foto de alta resolución (> 8 MB) que se optimiza antes de guardarse.

## 7. Fuera de Alcance
- Adjuntar comprobantes en formato PDF o múltiples imágenes por una sola boleta.

## 8. Criterios de Finalización (DoD)
- [x] Requisitos RF-42 a RF-45 cubiertos por pruebas unitarias y de integridad pasando al 100% con `node --test tests/*.test.js` (`42/42`).
- [x] `AGENTS.md` y `memory.md` actualizados.
- [x] Cambios publicados en `main` y desplegados en GitHub Pages.
