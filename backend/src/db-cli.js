// Tareas de base de datos desde la terminal:
//   npm run db:init   → crea las tablas (si no existen) y las cuentas de prueba
//   npm run db:demo   → borra y vuelve a cargar los datos de demostración
import { crearPool, crearEsquema } from './db.js';
import { seedDemo, ensureUsers } from './seed.js';

const tarea = process.argv[2];
const pool = crearPool();
try {
  await crearEsquema(pool);
  await ensureUsers(pool);
  if (tarea === 'demo') { await seedDemo(pool); console.log('Datos de demostración cargados.'); }
  else console.log('Tablas y cuentas listas.');
} catch (e) {
  console.error('Error:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
