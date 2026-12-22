(function (root) {
  'use strict';

  // Configuración pública del Web App en Firebase (proyecto seguimiento-chris-app).
  // No contiene secretos privados; la seguridad real reside en Firebase Auth + firestore.rules.
  root.CHRIS_FIREBASE_CONFIG = Object.freeze({
    projectId: 'seguimiento-chris-app',
    appId: '1:247701096124:web:a37b5e1a73d5b00a82f2b9',
    storageBucket: 'seguimiento-chris-app.firebasestorage.app',
    apiKey: 'AIzaSyDOWPFN4H1tT6_G898IlsaPQMy64wEHakU',
    authDomain: 'seguimiento-chris-app.firebaseapp.com',
    messagingSenderId: '247701096124'
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
