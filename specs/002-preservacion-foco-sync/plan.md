# Plan Técnico — Spec 002 (Preservación de Foco y Escritura Fluida)

## 1. Archivos Involucrados y Responsabilidades
- `assets/js/storage.js`: Añadir la función pura `reconcileAfterSync(currentLocal, syncedItems, deletedIds)` que reconcilia el resultado retornado por GitHub contra el estado local más reciente sin sobrescribir modificaciones hechas mientras el `PUT` viajaba, indicando si quedan cambios locales más nuevos (`hasNewerLocalChanges`).
- `assets/js/main.js`:
  - Eliminar el debounce por tecla en `handleDetailInput`: guardar solo localmente al teclear y marcar `dirtyDetailFields` para sincronizar únicamente en `blur` (y en `visibilitychange` al pasar a segundo plano).
  - Implementar cola serializada `syncQueue` (`inFlight`, `queued`) por colección (`events`, `expenses`) para evitar `PUT` simultáneos.
  - Omitir `renderAll()` en `syncCollectionQuiet` cuando `!res.merged`; cuando sí haya que re-renderizar (`pullFromGitHub` o `res.merged === true`), ejecutar `renderPreservingFocus(renderFn)` usando `data-focus-key` estable, restaurando `focus({ preventScroll: true })`, `selectionStart` y `selectionEnd`.
- `tests/storage.test.js`: Pruebas TDD para `reconcileAfterSync` (RF-32).
- `tests/ui-integrity.test.js`: Verificación estructural de `data-focus-key`, `renderPreservingFocus`, sincronización en `blur` y ausencia de re-render incondicional en `syncCollectionQuiet` (RF-29 a RF-33).

## 2. Lógica Pura
```javascript
function reconcileAfterSync(currentLocal, syncedItems, deletedIds = []) -> {
  items: Item[],
  hasNewerLocalChanges: boolean
}
```
- Usa `mergeByIdAndTimestamp(syncedItems, currentLocal, deletedIds)`.
- Detecta si algún elemento de `currentLocal` tiene `updatedAt` estrictamente mayor que su equivalente en `syncedItems` (o es un nuevo ID creado durante el vuelo), devolviendo `hasNewerLocalChanges: true` para que la cola programe un reenvío limpio.

## 3. Decisiones Técnicas y Alternativas Descartadas
- **Decisión 1 — Sincronización al salir del campo (`blur`) + respaldo inmediato en `localStorage` (Opción 1-B aprobada):**
  - *Alternativa descartada:* Debounce por tecla durante la escritura. Descartada por solicitud explícita del usuario para evitar tráfico o interrupciones mientras se redacta.
- **Decisión 2 — Cola serializada en memoria + reconciliación por timestamp:**
  - *Alternativa descartada:* Bloquear inputs con `disabled` durante la sincronización. Descartada porque interrumpe la escritura y genera reproceso.
