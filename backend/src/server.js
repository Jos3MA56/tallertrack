// Punto de entrada del backend: API REST en /api y entrega de los archivos del frontend (carpeta frontend/).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { crearPool, crearEsquema } from './db.js';
import { ensureUsers } from './seed.js';
import { loadUser } from './auth.js';
import { buildApi } from './api.js';
import { PORT, IS_PROD, VERSION } from './config.js';

// Carpeta del frontend (HTML, CSS y JavaScript). Es hermana de backend/ y se entrega tal cual, sin compilar.
const FRONTEND_DIR = path.resolve(process.env.FRONTEND_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'frontend'));

export function createApp(pool) {
  const app = express();
  app.disable('x-powered-by');
  if (IS_PROD) app.set('trust proxy', 1); // Render y otros servicios usan un proxy HTTPS

  // Encabezados de seguridad básicos.
  app.use((_req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Cross-Origin-Opener-Policy': 'same-origin',
    });
    // HTTPS obligatorio en producción (el navegador recuerda usar HTTPS durante 6 meses).
    if (IS_PROD) res.set('Strict-Transport-Security', 'max-age=15552000');
    next();
  });
  // Las respuestas de la API contienen datos de clientes: no se guardan en caché.
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  // Defensa adicional contra CSRF: si el navegador indica el origen, debe ser este mismo sitio.
  app.use('/api', (req, res, next) => {
    const origin = req.get('Origin');
    if (origin && req.method !== 'GET') {
      let host = null;
      try { host = new URL(origin).host; } catch { /* origen inválido, p. ej. "null" */ }
      if (host !== req.get('Host')) return res.status(403).json({ error: 'Petición no permitida.' });
    }
    next();
  });
  app.use('/api/ordenes/importar', express.json({ limit: '132kb' }), (err, _req, res, next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'El archivo excede el tamaño permitido.' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'El archivo no contiene JSON válido.' });
    next(err);
  });
  app.use(express.json({ limit: '20kb' }));
  app.use(loadUser(pool));
  app.use('/api', buildApi(pool));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
  if (fs.existsSync(path.join(FRONTEND_DIR, 'index.html'))) {
    // /login → login.html, /portal → portal.html, etc. Los .html no se guardan en caché para ver siempre la última versión.
    app.use(express.static(FRONTEND_DIR, {
      extensions: ['html'],
      setHeaders: (res, file) => { if (file.endsWith('.html')) res.set('Cache-Control', 'no-cache'); },
    }));
    app.use((_req, res) => res.status(404).sendFile(path.join(FRONTEND_DIR, '404.html')));
  } else {
    app.get('/', (_req, res) => res.json({ api: 'TallerTrack', version: VERSION, nota: 'No se encontró la carpeta frontend/.' }));
    app.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));
  }
  return app;
}

// Inicia solo si se ejecuta directamente (no cuando lo importan las pruebas).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pool = crearPool();
  try {
    await crearEsquema(pool);
    await ensureUsers(pool);
  } catch (e) {
    console.error('[bd] No se pudo preparar la base de datos:', e.message);
    console.error('     Revisa DATABASE_URL en tu archivo .env (o en las variables de entorno de Render).');
    process.exit(1);
  }
  const { host } = new URL(process.env.DATABASE_URL);
  createApp(pool).listen(PORT, () => {
    console.log(`TallerTrack v${VERSION} escuchando en http://localhost:${PORT}  (PostgreSQL en ${host})`);
  });
}
