const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const rootDir = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const mainJs = fs.readFileSync(path.join(rootDir, 'assets/js/main.js'), 'utf8');
const css = fs.readFileSync(path.join(rootDir, 'assets/css/custom.css'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));

test('HTML5 semántico, firma oficial y PWA manifest válidos (RF-28)', () => {
  assert.match(html, /<header[\s>]/);
  assert.match(html, /<nav[\s>]/);
  assert.match(html, /<main[\s>]/);
  assert.match(html, /<section[\s>]/);
  assert.match(html, /<footer[\s>]/);
  assert.ok(html.includes('Análisis/Diseño de Andrés Aguiar | Santiago de Chile'));
  assert.equal(manifest.lang, 'es-CL');
  assert.equal(manifest.display, 'standalone');
});

test('Todos los IDs usados en main.js existen en index.html', () => {
  const idRegex = /getElementById\(['"]([a-zA-Z0-9_-]+)['"]\)/g;
  const missing = [];
  let match;
  while ((match = idRegex.exec(mainJs)) !== null) {
    const id = match[1];
    if (!html.includes(`id="${id}"`) && !html.includes(`id='${id}'`)) {
      missing.push(id);
    }
  }
  assert.deepEqual(missing, [], `IDs faltantes en index.html: ${missing.join(', ')}`);
});

test('Seguridad anti-XSS: main.js no usa innerHTML ni eval ni inline onclick', () => {
  const mainNoComments = mainJs.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  const htmlNoComments = html.replace(/<!--[\s\S]*?-->/g, '');
  assert.equal(/\binnerHTML\b/.test(mainNoComments), false, 'No se permite innerHTML en main.js');
  assert.equal(/\beval\s*\(/.test(mainNoComments), false, 'No se permite eval en main.js');
  assert.equal(/\bonclick\s*=/.test(htmlNoComments), false, 'No se permite onclick inline en index.html');
});

test('Modales <dialog> nativos, overscroll-behavior, tema y @media print (RF-27, RNF-1)', () => {
  const htmlNoComments = html.replace(/<!--[\s\S]*?-->/g, '');
  assert.equal(/role="dialog"/.test(htmlNoComments), false, 'No añadir role="dialog" redundante en <dialog> nativo');
  assert.equal(/aria-modal="true"/.test(htmlNoComments), false, 'No añadir aria-modal redundante en <dialog> nativo');
  assert.match(css, /dialog:modal\s*\{[^}]*overscroll-behavior:\s*contain/);
  assert.match(css, /dialog::backdrop\s*\{[^}]*overflow:\s*hidden/);
  assert.match(css, /@media\s+print\s*\{/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  assert.match(html, /<meta name="color-scheme" content="light dark">/);
});

test('Spec 002 (RF-29 a RF-33): preservación de foco, sync en blur, cola serializada y reconciliación en main.js', () => {
  assert.match(mainJs, /data-focus-key/);
  assert.match(mainJs, /function\s+renderPreservingFocus\s*\(/);
  assert.match(mainJs, /addEventListener\(['"]blur['"]/);
  assert.match(mainJs, /Storage\.reconcileAfterSync\s*\(/);
  assert.match(mainJs, /syncQueues/);
  assert.equal(/detailDebounceTimer/.test(mainJs), false, 'No debe existir debounce que dispare sync mientras el usuario escribe');
});

test('Spec 003 (RF-34 a RF-41): modal CRUD de categorías, clic derecho (contextmenu) y carga de categories.js', () => {
  assert.match(html, /<script src="assets\/js\/categories\.js(\?v=[^"]+)?"><\/script>/);
  assert.ok(html.includes('id="dialog-categories"'));
  assert.ok(html.includes('id="btn-manage-ev-cats"'));
  assert.ok(html.includes('id="btn-manage-gas-cats"'));
  assert.match(mainJs, /addEventListener\(['"]contextmenu['"]/);
  assert.match(mainJs, /persistCategoriesToFireDB/);
});

test('Spec 004 (RF-42 a RF-45): comprobante soporta cámara (capture) y memoria del dispositivo (sin capture)', () => {
  assert.match(html, /id="gas-file-camera"[^>]*capture="environment"/);
  const galleryTagMatch = html.match(/<input[^>]*id="gas-file-gallery"[^>]*>/);
  assert.ok(galleryTagMatch, 'Debe existir input #gas-file-gallery');
  assert.equal(/capture=/.test(galleryTagMatch[0]), false, '#gas-file-gallery NO debe tener atributo capture');
  assert.match(mainJs, /Expenses\.validateReceiptFile\s*\(/);
});

test('Spec 005 (RF-46 a RF-51): carga de FireDB (firebase-config/firebase-store), Google Sign-In y firestore.rules', () => {
  assert.match(html, /<script src="assets\/js\/firebase-config\.js(\?v=[^"]+)?"><\/script>/);
  assert.match(html, /<script src="assets\/js\/firebase-store\.js(\?v=[^"]+)?"><\/script>/);
  assert.ok(html.includes('id="btn-google-signin"'));
  assert.ok(fs.existsSync(path.join(rootDir, 'firestore.rules')));
  assert.ok(fs.existsSync(path.join(rootDir, 'firebase.json')));
  const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert.ok(rules.includes('mariamaguiar23@gmail.com'));
  assert.ok(rules.includes('mcardenasing@gmail.com'));
  assert.ok(rules.includes('private_vault'));
});

test('Spec 006 (RF-52 a RF-55): respaldo inmutable previo a FireDB, lectura legacy chris_app_v1 y rescate en UI', () => {
  assert.ok(html.includes('id="btn-recover-local"'));
  assert.ok(html.includes('id="fb-recovery-summary"'));
  assert.match(mainJs, /chris_pre_firedb_backup_v1/);
  assert.match(mainJs, /chris_app_v1/);
  assert.match(mainJs, /extractRecoverableLocalData/);
  assert.match(mainJs, /mergeRemoteWithLocalRecovery/);
});

test('Spec 007 (RF-56 a RF-60): incidencias soporta foto con cámara (capture) y lectura de imagen/PDF desde dispositivo (sin capture) cifrados solo para Mamá', () => {
  assert.match(html, /id="inc-file-camera"[^>]*capture="environment"/);
  const incGalleryMatch = html.match(/<input[^>]*id="inc-file-gallery"[^>]*>/);
  assert.ok(incGalleryMatch, 'Debe existir input #inc-file-gallery');
  assert.equal(/capture=/.test(incGalleryMatch[0]), false, '#inc-file-gallery NO debe tener atributo capture');
  assert.match(incGalleryMatch[0], /application\/pdf/);
  assert.match(mainJs, /Incidents\.validateDocumentFile\s*\(/);
  assert.match(mainJs, /Incidents\.encryptAttachment\s*\(/);
  assert.match(mainJs, /FirebaseStore\.saveIncidentAttachment\s*\(/);
  assert.match(mainJs, /decryptedAttachmentCache\.clear\s*\(/);
  const rules = fs.readFileSync(path.join(rootDir, 'firestore.rules'), 'utf8');
  assert.match(rules, /match\s+\/attachments\/\{attachmentId\}/);
});

test('Spec 007 Hotfix (RF-61): botones Guardar y Cancelar en Incidencias tienen delegación, limpieza, guardado no bloqueante y cache-busting', () => {
  assert.ok(html.includes('id="btn-cancel-inc"'));
  assert.ok(html.includes('id="btn-save-inc"'));
  assert.match(html, /id="inc-file-camera"[^>]*class="[^"]*file-input-hidden/);
  assert.match(html, /id="inc-file-gallery"[^>]*class="[^"]*file-input-hidden/);
  assert.match(html, /<script src="assets\/js\/incidents\.js\?v=[^"]+"><\/script>/);
  assert.match(html, /<script src="assets\/js\/main\.js\?v=[^"]+"><\/script>/);
  assert.match(css, /\.file-input-hidden\s*\{/);
  assert.match(css, /\.dialog-actions-sticky\s*\{/);
  assert.match(mainJs, /closest\(['"]\[data-close-dialog\]['"]\)/);
  assert.match(mainJs, /function\s+setIncidentSaveBusy\s*\(/);
  assert.match(mainJs, /onById\(['"]btn-cancel-inc['"]/);
});
