# Seguimiento Chris — Calendario, Rutinas, Gastos e Incidencias

Aplicación web de coparentalidad y seguimiento infantil para **Chris**, desarrollada bajo metodología **Spec-Driven Development (SDD)** con HTML5 semántico, Tailwind CSS (CDN), JavaScript Vanilla ES6+ modular (sin compilación) y sincronización híbrida en GitHub.

## Control de acceso y roles

| Perfil | Correos autorizados | Capacidades |
| :--- | :--- | :--- |
| **Mamá** | `mariamaguiar23@gmail.com` (exclusivo) | Calendario (crear/editar/eliminar + recurrencias + exportar Excel), Rutinas diarias, Boletas y Gastos en CLP (gestión total + exportar Excel), **Incidencias privadas cifradas (AES-GCM)**, gestión/reseteo de PIN y selector para alternar a **Vista Papá (Marvin)**. |
| **Papá (Marvin)** | `mcardenasing@gmail.com` y `mariamaguiar23@gmail.com` (modo vista Papá) | Calendario en modo protegido (solo lectura de horarios, sin exportar calendario), marcar rutinas y completar detalles/notas, copiar resumen WhatsApp, registrar boletas de gastos, editar/eliminar **únicamente sus propias boletas** y exportar Excel de Gastos. **Sin acceso ni visibilidad de Incidencias.** |

Cualquier otro correo electrónico es rechazado en la pantalla de acceso. En el primer ingreso cada perfil autorizado define su propio PIN numérico (almacenado con hash criptográfico PBKDF2-SHA256 con sal, nunca en texto plano).

## Arquitectura de repositorios en GitHub

1. **`seguimiento-chris` (público — GitHub Pages):** Contiene únicamente el código de la aplicación, especificaciones SDD (`specs/001-seguimiento-chris/`), documentación y suite de pruebas unitarias. No almacena datos personales ni tokens.
2. **`seguimiento-chris-datos` (privado):** Repositorio dedicado para persistir los datos sincronizados vía GitHub Contents API:
   - `data/events.json` — Actividades, horarios y rutinas diarias.
   - `data/expenses.json` — Boletas y gastos en CLP.
   - `data/incidents.enc.json` — Bóveda de incidencias cifrada con **AES-GCM 256-bit** (descifrable únicamente por Mamá).
   - `data/config.json` — Hashes PBKDF2 de PIN por perfil (sin texto plano).

### Cómo conectar un celular o PC a los datos en GitHub
1. Crea un **Fine-Grained Personal Access Token** en GitHub con permiso `Contents: Read and write` limitado **exclusivamente** al repositorio privado `seguimiento-chris-datos`.
2. Abre la app → botón **Configuración (⚙️)** → ingresa `AndresAguiarMarmol`, `seguimiento-chris-datos`, rama `main` y el token.
3. El token se guarda únicamente en `localStorage` del dispositivo y permite sincronización automática entre dispositivos con resolución de conflictos `sha` y respaldo offline.

## Pruebas automatizadas

```powershell
node --test tests/*.test.js
```

## Estructura del proyecto

```text
├── index.html
├── manifest.json
├── assets/
│   ├── css/custom.css
│   ├── img/icon-chris.svg
│   └── js/
│       ├── auth.js
│       ├── events.js
│       ├── expenses.js
│       ├── incidents.js
│       ├── export.js
│       ├── storage.js
│       └── main.js
├── docs/constitution.md
├── specs/001-seguimiento-chris/{spec,plan,tasks}.md
├── tests/*.test.js
├── AGENTS.md
└── memory.md
```

---
*Análisis/Diseño de Andrés Aguiar | Santiago de Chile*
