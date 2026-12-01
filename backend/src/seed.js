// Datos de demostración FICTICIOS y cuentas de prueba.
import crypto from 'node:crypto';
import { leerSql, una } from './db.js';
import { hashPassword } from './auth.js';

// Vuelve a cargar OS-001 a OS-005 (ejecuta database/02_datos_demo.sql).
export async function seedDemo(pool) {
  await pool.query(leerSql('02_datos_demo.sql'));
}

// Crea las dos cuentas de demostración si no existen. Las contraseñas salen de variables de entorno;
// si faltan, se generan al azar y se muestran una sola vez en la consola del servidor.
export async function ensureUsers(pool) {
  const cuentas = [
    ['Encargado (demo)', 'encargado@tallertrack.demo', 'admin', process.env.DEMO_ADMIN_PASSWORD],
    ['Mecánico (demo)', 'mecanico@tallertrack.demo', 'mecanico', process.env.DEMO_MECANICO_PASSWORD],
  ];
  for (const [nombre, correo, rol, envPass] of cuentas) {
    const existe = await una(pool, 'SELECT id FROM usuarios WHERE correo = $1', [correo]);
    let pass = envPass && envPass.length >= 8 ? envPass : null;
    if (existe && !pass) continue;
    if (!pass) {
      pass = crypto.randomBytes(9).toString('base64url');
      console.log(`[cuentas] ${correo} → contraseña generada: ${pass}  (define DEMO_${rol === 'admin' ? 'ADMIN' : 'MECANICO'}_PASSWORD para fijarla)`);
    }
    const { hash, salt } = hashPassword(pass);
    if (existe) await pool.query('UPDATE usuarios SET hash = $1, salt = $2, nombre = $3, rol = $4 WHERE id = $5', [hash, salt, nombre, rol, existe.id]);
    else await pool.query('INSERT INTO usuarios (nombre, correo, rol, hash, salt) VALUES ($1, $2, $3, $4, $5)', [nombre, correo, rol, hash, salt]);
  }
}
