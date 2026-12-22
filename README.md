# Seguimiento Chris — Calendario, Rutinas, Gastos e Incidencias

Aplicación web de coparentalidad y seguimiento infantil para **Chris**, desarrollada bajo metodología **Spec-Driven Development (SDD)** con HTML5 semántico, Tailwind CSS (CDN), JavaScript Vanilla ES6+ modular (sin compilación), **Firebase Authentication (Google Sign-In)** y persistencia en tiempo real en **Cloud Firestore (FireDB)**.

## Control de acceso y roles (verificado en servidor por `firestore.rules`)

| Perfil | Correos autorizados (Google Sign-In) | Capacidades |
| :--- | :--- | :--- |
| **Mamá (Mariam)** | `mariamaguiar23@gmail.com` (exclusivo) | Calendario (crear/editar/eliminar + recurrencias + exportar Excel), Rutinas diarias, CRUD de Categorías (clic derecho o ⚙️), Boletas y Gastos en CLP (gestión total + cámara/galería + exportar Excel), **Incidencias privadas cifradas (AES-GCM)** y selector para alternar a **Vista Papá (Marvin)**. |
| **Papá (Marvin)** | `mcardenasing@gmail.com` y `mariamaguiar23@gmail.com` (modo vista Papá) | Calendario en modo protegido (solo lectura de horarios, sin exportar calendario), marcar rutinas y completar detalles/notas, copiar resumen WhatsApp, registrar boletas de gastos (cámara o galería), editar/eliminar **únicamente sus propias boletas** y exportar Excel de Gastos. **Sin acceso ni visibilidad de Incidencias ni de CRUD de categorías.** |

Cualquier otra cuenta Google es desconectada automáticamente y bloqueada a nivel de servidor por `firestore.rules`.

## Arquitectura

- **Frontend (público — GitHub Pages):** https://andresaguiarmarmol.github.io/seguimiento-chris/ (código en `AndresAguiarMarmol/seguimiento-chris`, sin secretos ni datos personales).
- **Base de datos en tiempo real (Cloud Firestore · `seguimiento-chris-app`, región `southamerica-west1` Santiago de Chile):**
  - `events/{eventId}` — Actividades, horarios y rutinas diarias.
  - `expenses/{expenseId}` — Boletas y gastos en CLP (con foto comprimida).
  - `meta/categories` — Catálogos dinámicos de categorías de Calendario y Gastos.
  - `private_vault/incidents` — Bóveda de incidencias protegida por servidor (solo Mamá) y cifrada con **AES-GCM 256-bit**.

### Configuración inicial de dominio autorizado en Firebase Auth
Para permitir **Iniciar sesión con Google** desde GitHub Pages, verifica en Firebase Console (**Authentication → Settings → Authorized domains**) que esté agregado el dominio `andresaguiarmarmol.github.io` (junto a `localhost`).

## Pruebas automatizadas y despliegue de reglas

```powershell
# Ejecutar suite completa (47 pruebas)
node --test tests/*.test.js

# Desplegar reglas e índices de Firestore
npx -y firebase-tools@latest deploy --only firestore --project seguimiento-chris-app
```

---
*Análisis/Diseño de Andrés Aguiar | Santiago de Chile*
