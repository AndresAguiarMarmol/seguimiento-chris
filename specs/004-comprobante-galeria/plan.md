# Plan Técnico — Spec 004 (Comprobante desde Cámara o Galería)

## 1. Archivos Involucrados y Responsabilidades
- `assets/js/expenses.js`: Añadir constantes `MAX_RECEIPT_FILE_BYTES` (15 MB) y función pura `validateReceiptFile(fileMeta)` que verifica tipo MIME `image/*` (o extensión de imagen conocida si el navegador omite MIME) y límite de peso.
- `index.html`: Sustituir `<input id="gas-file">` único por dos controles accesibles en `#dialog-expense`:
  - `<label>` / botón táctil **Tomar foto** (`#btn-gas-camera`) vinculado a `<input id="gas-file-camera" type="file" accept="image/*" capture="environment" class="visually-hidden">`.
  - `<label>` / botón táctil **Elegir del dispositivo** (`#btn-gas-gallery`) vinculado a `<input id="gas-file-gallery" type="file" accept="image/*" class="visually-hidden">` (sin atributo `capture`).
  - Etiqueta `#gas-preview-name` junto a la miniatura en `#gas-preview-wrap`.
- `assets/js/main.js`: Conectar ambos inputs a `handleReceiptFileChange`, validar con `Expenses.validateReceiptFile`, manejar `reader.onerror` e `img.onerror`, limpiar ambos inputs al abrir modal o quitar foto, y mostrar el nombre del comprobante en la vista previa.
- `tests/expenses.test.js` y `tests/ui-integrity.test.js`: Pruebas TDD para `validateReceiptFile`, presencia de `#gas-file-camera` (con `capture="environment"`) y `#gas-file-gallery` (sin `capture`).

## 2. Lógica Pura (`assets/js/expenses.js`)
```javascript
const MAX_RECEIPT_FILE_BYTES = 15 * 1024 * 1024;
function validateReceiptFile(file) -> { valid: boolean, error?: string }
```

## 3. Decisiones Técnicas y Alternativas Descartadas
- **Decisión 1 — Dos `<input type="file">` dedicados (uno con `capture="environment"` y otro sin `capture`):**
  - *Alternativa descartada:* Eliminar `capture="environment"` de un solo `<input>`. Descartada porque en varios navegadores Android/iOS requiere un toque extra en el menú del sistema; tener ambos botones da acceso directo en 1 toque tanto a la cámara como a la galería/memoria.
- **Decisión 2 — Solo imágenes comprimidas en Canvas (Opción 1-A aprobada):**
  - *Alternativa descartada:* Almacenar PDFs en Base64 dentro de `data/expenses.json`. Descartada para mantener el archivo JSON ágil y preservar la vista previa + lightbox nativo.
