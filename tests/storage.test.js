const test = require('node:test');
const assert = require('node:assert/strict');
const storage = require('../assets/js/storage.js');

test('RF-24: codifica y decodifica Base64 UTF-8 preservando tildes, ñ y emojis', () => {
  const original = JSON.stringify({ title: 'Visita Papá · Niñera 🍽️✅', notes: 'Año 2026' });
  const b64 = storage.encodeBase64Utf8(original);
  const decoded = storage.decodeBase64Utf8(b64);
  assert.equal(decoded, original);
});

test('RF-24: fusiona colecciones por id y updatedAt respetando eliminaciones explícitas', () => {
  const remote = [
    { id: 1, title: 'Viejo', updatedAt: '2026-05-15T10:00:00.000Z' },
    { id: 2, title: 'Remoto más nuevo', updatedAt: '2026-05-15T12:00:00.000Z' },
    { id: 3, title: 'Para borrar', updatedAt: '2026-05-15T09:00:00.000Z' }
  ];
  const local = [
    { id: 1, title: 'Local más nuevo', updatedAt: '2026-05-15T11:00:00.000Z' },
    { id: 2, title: 'Local viejo', updatedAt: '2026-05-15T11:30:00.000Z' },
    { id: 4, title: 'Nuevo local', updatedAt: '2026-05-15T13:00:00.000Z' }
  ];

  const merged = storage.mergeByIdAndTimestamp(remote, local, [3]);
  assert.equal(merged.length, 3);
  assert.equal(merged.find((x) => x.id === 1).title, 'Local más nuevo');
  assert.equal(merged.find((x) => x.id === 2).title, 'Remoto más nuevo');
  assert.equal(merged.find((x) => x.id === 3), undefined);
  assert.equal(merged.find((x) => x.id === 4).title, 'Nuevo local');
});

test('RF-24: resuelve conflicto HTTP 409 releyendo remoto, fusionando y reintentando PUT', async () => {
  let putCalls = 0;
  const remoteData = [{ id: 10, title: 'Agregado por Marvin', updatedAt: '2026-05-15T14:00:00.000Z' }];
  const fakeFetch = async (_url, opts = {}) => {
    if (!opts.method || opts.method === 'GET') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          sha: 'sha-remoto-2',
          content: storage.encodeBase64Utf8(JSON.stringify(remoteData))
        })
      };
    }
    if (opts.method === 'PUT') {
      putCalls += 1;
      if (putCalls === 1) {
        return { ok: false, status: 409, json: async () => ({ message: 'Conflict' }) };
      }
      const parsedBody = JSON.parse(opts.body);
      const writtenItems = JSON.parse(storage.decodeBase64Utf8(parsedBody.content));
      assert.equal(writtenItems.length, 2);
      assert.equal(parsedBody.sha, 'sha-remoto-2');
      return {
        ok: true,
        status: 200,
        json: async () => ({ content: { sha: 'sha-final-3' } })
      };
    }
    throw new Error('Unexpected fetch call');
  };

  const result = await storage.syncCollectionWithRetry({
    config: { owner: 'AndresAguiarMarmol', repo: 'seguimiento-chris-datos', branch: 'main', token: 'ghp_test' },
    path: 'data/events.json',
    localItems: [{ id: 20, title: 'Agregado por Mamá', updatedAt: '2026-05-15T14:05:00.000Z' }],
    deletedIds: [],
    expectedSha: 'sha-viejo-1',
    message: 'sync events',
    fetchImpl: fakeFetch
  });

  assert.equal(putCalls, 2);
  assert.equal(result.merged, true);
  assert.equal(result.sha, 'sha-final-3');
  assert.equal(result.items.length, 2);
});

test('RF-25: detecta configuración incompleta para operar en modo offline sin lanzar excepción', () => {
  assert.equal(storage.isGitHubConfigReady({ owner: '', repo: '', token: '' }), false);
  assert.equal(
    storage.isGitHubConfigReady({ owner: 'AndresAguiarMarmol', repo: 'seguimiento-chris-datos', token: 'tok' }),
    true
  );
});

test('RF-24: limpia espacios, prefijos Bearer/token y comillas al pegar un PAT de GitHub', () => {
  assert.equal(storage.sanitizeToken('  Bearer "github_pat_abc 123\n" '), 'github_pat_abc123');
  assert.equal(storage.sanitizeToken('token ghp_XYZ987'), 'ghp_XYZ987');
  assert.equal(storage.detectTokenFormat('github_pat_11ABC'), 'fine-grained');
  assert.equal(storage.detectTokenFormat('ghp_123456'), 'classic');
  assert.equal(storage.detectTokenFormat('mi-clave-1234'), 'unknown');
});

test('RF-24: entrega diagnósticos claros ante HTTP 401, 403, 404 y 200 en testGitHubConnection', async () => {
  const cfg = { owner: 'AndresAguiarMarmol', repo: 'seguimiento-chris-datos', branch: 'main', token: 'github_pat_fake' };

  const res401 = await storage.testGitHubConnection(cfg, async () => ({
    ok: false, status: 401, json: async () => ({ message: 'Bad credentials' })
  }));
  assert.equal(res401.ok, false);
  assert.match(res401.message, /Token inválido|Bad credentials/i);

  const res403 = await storage.testGitHubConnection(cfg, async () => ({
    ok: false, status: 403, json: async () => ({ message: 'Resource not accessible by personal access token' })
  }));
  assert.equal(res403.ok, false);
  assert.match(res403.message, /Contents/i);

  const res404 = await storage.testGitHubConnection(cfg, async () => ({
    ok: false, status: 404, json: async () => ({ message: 'Not Found' })
  }));
  assert.equal(res404.ok, false);
  assert.match(res404.message, /seguimiento-chris-datos/i);

  const res200 = await storage.testGitHubConnection(cfg, async () => ({
    ok: true, status: 200, json: async () => ({ permissions: { push: true } })
  }));
  assert.equal(res200.ok, true);
});

test('RF-32: reconcileAfterSync preserva ediciones locales escritas durante un PUT en vuelo', () => {
  const syncedSnapshot = [
    { id: 1, foodDetail: 'Arroz', updatedAt: '2026-12-18T12:00:00.000Z' },
    { id: 2, foodDetail: 'Remoto nuevo', updatedAt: '2026-12-18T12:01:00.000Z' }
  ];
  const currentLocalWhileInFlight = [
    { id: 1, foodDetail: 'Arroz con pollo y ensalada', updatedAt: '2026-12-18T12:00:05.000Z' },
    { id: 3, foodDetail: 'Creado mientras viajaba PUT', updatedAt: '2026-12-18T12:00:06.000Z' }
  ];

  const reconciled = storage.reconcileAfterSync(currentLocalWhileInFlight, syncedSnapshot, []);
  assert.equal(reconciled.hasNewerLocalChanges, true);
  assert.equal(reconciled.items.find((x) => x.id === 1).foodDetail, 'Arroz con pollo y ensalada');
  assert.equal(reconciled.items.find((x) => x.id === 2).foodDetail, 'Remoto nuevo');
  assert.equal(reconciled.items.find((x) => x.id === 3).foodDetail, 'Creado mientras viajaba PUT');

  const noNewer = storage.reconcileAfterSync(syncedSnapshot, syncedSnapshot, []);
  assert.equal(noNewer.hasNewerLocalChanges, false);
});
