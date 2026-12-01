// Conexión a PostgreSQL (por ejemplo, Neon en la nube) mediante un grupo de conexiones (pool).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { DATABASE_URL, PG_POOL_MAX } from './config.js';

// Los scripts SQL viven en la carpeta database/ del proyecto (hermana de backend/).
const DIR_SQL = process.env.SQL_DIR || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'database');
export const leerSql = nombre => fs.readFileSync(path.join(DIR_SQL, nombre), 'utf8');

// COUNT() y bigint llegan como texto; los convertimos a número.
pg.types.setTypeParser(20, v => Number(v));

export function crearPool(url = DATABASE_URL) {
  if (!url) {
    console.error('Falta DATABASE_URL. Copia .env.example como .env y pega la cadena de conexión de tu base PostgreSQL (Neon).');
    process.exit(1);
  }
  const pool = new pg.Pool({ connectionString: url, max: PG_POOL_MAX, idleTimeoutMillis: 30000, connectionTimeoutMillis: 15000 });
  pool.on('error', err => console.error('[bd] Error en una conexión inactiva:', err.message));
  return pool;
}

// Ayudantes de consulta. "db" puede ser el pool o un cliente dentro de una transacción.
export const todas = async (db, sql, params = []) => (await db.query(sql, params)).rows;
export const una = async (db, sql, params = []) => (await db.query(sql, params)).rows[0] || null;

// Ejecuta fn(cliente) dentro de una transacción: todo o nada.
export async function tx(pool, fn) {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

// Crea las tablas si no existen (el script es seguro de repetir).
export async function crearEsquema(pool) {
  await pool.query(leerSql('01_esquema.sql'));
}
