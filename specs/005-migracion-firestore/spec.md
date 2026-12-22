# Spec 005 — Migración de Persistencia a Cloud Firestore y Google Sign-In

Estado: implementada

## 1. Contexto y Objetivo
Migrar el almacenamiento compartido de **Seguimiento Chris** desde archivos JSON en GitHub hacia **Cloud Firestore (Firebase)** junto con **Firebase Authentication (Google Sign-In)**, eliminando la necesidad de gestionar tokens manuales en cada dispositivo, brindando sincronización en tiempo real entre Mamá y Papá (Marvin), y aplicando reglas de seguridad estrictas directamente en el servidor.

## 2. Usuarios y Roles
- **Mamá (`mariamaguiar23@gmail.com`)**: Inicia sesión con su cuenta Google real. Control total sobre actividades/horarios, rutinas, todas las boletas, categorías, bóveda privada cifrada de incidencias y cambio a Vista Papá.
- **Papá / Marvin (`mcardenasing@gmail.com`)**: Inicia sesión con su cuenta Google real. Visualiza horarios protegidos (solo lectura de agenda), actualiza rutinas y detalles de cuidado, gestiona únicamente sus propias boletas de gastos y tiene acceso denegado a nivel de servidor sobre incidencias y gestión de categorías.

## 3. Historias de Usuario
- **HU-1**: Como Mamá o Marvin, quiero iniciar sesión con 1 clic usando mi cuenta de Google (`mariamaguiar23@gmail.com` o `mcardenasing@gmail.com`) sin configurar tokens ni claves técnicas.
- **HU-2**: Como Mamá o Marvin, quiero que cualquier actividad, rutina, boleta o categoría que registre se sincronice en tiempo real en el teléfono del otro padre y funcione incluso sin conexión temporal.
- **HU-3**: Como Mamá, quiero que mis incidencias privadas estén doblemente protegidas: bloqueadas por el servidor para Marvin y además cifradas con mi clave privada AES-GCM.
- **HU-4**: Como usuario que ya tenía datos locales guardados antes de la migración, quiero poder migrarlos a la nube sin perder actividades, boletas ni categorías.

## 4. Requisitos Funcionales (EARS)
- **RF-46**: CUANDO el usuario pulsa "Iniciar sesión con Google", EL SISTEMA autentica la cuenta Google real y permite el ingreso únicamente si el correo verificado coincide con `mariamaguiar23@gmail.com` o `mcardenasing@gmail.com`; SI es cualquier otro correo, ENTONCES EL SISTEMA cierra la sesión inmediatamente y muestra un mensaje claro de acceso denegado.
- **RF-47**: CUANDO una sesión autorizada está activa, EL SISTEMA suscribe en tiempo real las colecciones compartidas de actividades, boletas y categorías desde la base de datos en la nube y actualiza la vista preservando el foco del cursor si el usuario está escribiendo (Spec 002).
- **RF-48**: CUANDO Mamá crea, edita o elimina actividades, categorías o cualquier boleta, EL SISTEMA persiste la operación atómicamente por documento en la base de datos en la nube y actualiza el respaldo local offline.
- **RF-49**: MIENTRAS la sesión pertenezca a Marvin (`mcardenasing@gmail.com`), EL SISTEMA (tanto en interfaz como en reglas de servidor) permite leer actividades, actualizar únicamente rutinas y detalles de cuidado en actividades existentes, leer categorías, leer boletas, y crear/editar/eliminar únicamente las boletas creadas por Marvin, denegando cualquier modificación de horarios, categorías o boletas ajenas.
- **RF-50**: MIENTRAS la sesión pertenezca a `mariamaguiar23@gmail.com` en Modo Mamá, EL SISTEMA permite leer y escribir la bóveda privada cifrada AES-GCM de incidencias en la nube; SI cualquier otro correo intenta acceder a dicha bóveda, ENTONCES el servidor rechaza la operación.
- **RF-51**: CUANDO el usuario elige migrar datos locales existentes o importar un respaldo JSON, EL SISTEMA carga las actividades, boletas y categorías permitidas por su rol hacia la nube sin duplicar registros existentes.

## 5. Requisitos No Funcionales
- **RNF-10**: Seguridad en servidor obligatoria (`deny by default`) validando `email` verificado y límites de tamaño/tipo de campos en cada operación.
- **RNF-11**: Cero compilación y cero secretos privados en el código fuente público de GitHub Pages.

## 6. Casos Límite y Manejo de Errores
- Pop-up bloqueado en navegadores móviles (fallback automático o guía clara si falla `signInWithPopup`).
- Fotografía de boleta que exceda el límite seguro de documento (900 KB): validación defensiva previa al guardado.
- Desconexión temporal de internet: persistencia local en caché y reintento transparente al recuperar red.
- Intento de acceso con una cuenta Google no autorizada (ej. correo personal distinto): cierre inmediato de sesión y pantalla de login limpia.

## 7. Fuera de Alcance
- Autenticación con múltiples proveedores sociales (Apple, Facebook, teléfono).
- Almacenamiento de archivos PDF o videos en Cloud Storage (las boletas son imágenes comprimidas dentro de Firestore).

## 8. Criterios de Finalización (DoD)
- [x] Proyecto Firebase `seguimiento-chris-app`, Web App, Cloud Firestore (Standard, `southamerica-west1`) y Google Sign-In creados y activos.
- [x] `firestore.rules` redactadas por el especialista `firestore-rules-author` y desplegadas en Firebase.
- [x] Suite completa `node --test tests/*.test.js` pasando al 100% en verde (`47/47`).
- [x] `docs/constitution.md`, `AGENTS.md`, `memory.md` y `README.md` actualizados y publicados en GitHub Pages.
