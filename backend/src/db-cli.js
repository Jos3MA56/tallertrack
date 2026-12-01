// Tareas de base de datos desde la terminal:
//   npm run db:init     → crea las tablas (si no existen) y las cuentas iniciales
//   npm run db:vaciar   → borra órdenes, clientes, refacciones y registro de uso (conserva las cuentas)
import { crearPool, crearEsquema, leerSql } from './db.js';
import { ensureUsers } from './seed.js';

const tarea = process.argv[2];
const pool = crearPool();
try {
  await crearEsquema(pool);
  await ensureUsers(pool);
  if (tarea === 'vaciar') { await pool.query(leerSql('02_vaciar_datos.sql')); console.log('Datos vaciados. La siguiente orden será OS-001.'); }
  else console.log('Tablas y cuentas listas.');
} catch (e) {
  console.error('Error:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
