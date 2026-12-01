// Inicio de sesión: contraseñas con scrypt (node:crypto) y sesiones guardadas en la base de datos.
import crypto from 'node:crypto';
import { IS_PROD, SESSION_HOURS } from './config.js';
import { una } from './db.js';

const COOKIE = 'tt_sesion';

export function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password, hash, salt) {
  const calc = Buffer.from(hashPassword(password, salt).hash, 'hex');
  const real = Buffer.from(hash, 'hex');
  return calc.length === real.length && crypto.timingSafeEqual(calc, real);
}

const sha = t => crypto.createHash('sha256').update(t).digest('hex');

export async function createSession(db, usuarioId, res) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expira = new Date(Date.now() + SESSION_HOURS * 3600e3);
  await db.query('DELETE FROM sesiones WHERE expira < now()');
  await db.query('INSERT INTO sesiones (token_hash, usuario_id, expira) VALUES ($1, $2, $3)', [sha(token), usuarioId, expira]);
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: IS_PROD, expires: expira, path: '/' });
}

export async function destroySession(db, req, res) {
  const token = readCookie(req);
  if (token) await db.query('DELETE FROM sesiones WHERE token_hash = $1', [sha(token)]);
  res.clearCookie(COOKIE, { path: '/' });
}

function readCookie(req) {
  const raw = req.headers.cookie || '';
  for (const part of raw.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return decodeURIComponent(v.join('='));
  }
  return null;
}

// Middleware: agrega req.usuario si la sesión es válida.
export function loadUser(db) {
  return async (req, _res, next) => {
    const token = readCookie(req);
    if (token) {
      req.usuario = await una(db, `SELECT u.id, u.nombre, u.correo, u.rol FROM sesiones s JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.token_hash = $1 AND s.expira > now() AND u.activo`, [sha(token)]);
    }
    next();
  };
}

export function requireAuth(req, res, next) {
  if (!req.usuario) return res.status(401).json({ error: 'Tu sesión terminó. Vuelve a iniciar sesión.' });
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.usuario) return res.status(401).json({ error: 'Tu sesión terminó. Vuelve a iniciar sesión.' });
    if (!roles.includes(req.usuario.rol)) return res.status(403).json({ error: 'Tu cuenta no tiene permiso para esta acción.' });
    next();
  };
}
