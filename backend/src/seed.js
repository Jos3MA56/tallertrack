// Cuentas iniciales del personal.
//
// Al arrancar, si todavía no existe ningún Encargado (o ningún Mecánico), se crea uno con el correo y la
// contraseña de las variables de entorno. Después, cada quien cambia su contraseña en "Mi cuenta" y el
// Encargado da de alta al resto del personal en "Usuarios". Las variables ya no sobrescriben contraseñas,
// salvo que se pida explícitamente con RESTABLECER_CONTRASENA=si (para recuperar el acceso).
import crypto from 'node:crypto';
import { una } from './db.js';
import { hashPassword } from './auth.js';

const env = (...nombres) => nombres.map(n => process.env[n]).find(v => v && v.trim())?.trim();

export function cuentasIniciales() {
  return [
    { rol: 'admin', nombre: 'Encargado', correo: (env('ADMIN_EMAIL') || 'encargado@tallertrack.local').toLowerCase(),
      anterior: 'encargado@tallertrack.demo', pass: env('ADMIN_PASSWORD', 'DEMO_ADMIN_PASSWORD'), variable: 'ADMIN_PASSWORD' },
    { rol: 'mecanico', nombre: 'Mecánico', correo: (env('MECANICO_EMAIL') || 'mecanico@tallertrack.local').toLowerCase(),
      anterior: 'mecanico@tallertrack.demo', pass: env('MECANICO_PASSWORD', 'DEMO_MECANICO_PASSWORD'), variable: 'MECANICO_PASSWORD' },
  ];
}

export async function ensureUsers(pool) {
  const restablecer = /^(si|sí|1|true)$/i.test(process.env.RESTABLECER_CONTRASENA || '');
  for (const c of cuentasIniciales()) {
    let u = await una(pool, 'SELECT id, nombre FROM usuarios WHERE correo = $1', [c.correo]);

    // Versiones anteriores (3.1 o menos) usaban cuentas "@tallertrack.demo": se renombran una sola vez.
    if (!u && c.anterior !== c.correo) {
      const viejo = await una(pool, 'SELECT id, nombre FROM usuarios WHERE correo = $1', [c.anterior]);
      if (viejo) {
        await pool.query('UPDATE usuarios SET correo = $1, nombre = $2 WHERE id = $3', [c.correo, viejo.nombre.replace(/\s*\(demo\)\s*/i, '').trim() || c.nombre, viejo.id]);
        console.log(`[cuentas] ${c.anterior} ahora es ${c.correo}`);
        u = viejo;
      }
    }

    if (u) {
      if (restablecer && c.pass && c.pass.length >= 8) {
        const { hash, salt } = hashPassword(c.pass);
        await pool.query('UPDATE usuarios SET hash = $1, salt = $2, activo = true WHERE id = $3', [hash, salt, u.id]);
        await pool.query('DELETE FROM sesiones WHERE usuario_id = $1', [u.id]);
        console.log(`[cuentas] Contraseña de ${c.correo} restablecida desde ${c.variable}. Quita RESTABLECER_CONTRASENA cuando entres.`);
      }
      continue;
    }

    // Solo se crea la cuenta inicial si todavía no hay nadie con ese rol.
    const hay = await una(pool, 'SELECT COUNT(*)::int AS n FROM usuarios WHERE rol = $1', [c.rol]);
    if (hay.n > 0) continue;
    let pass = c.pass && c.pass.length >= 8 ? c.pass : null;
    if (!pass) {
      pass = crypto.randomBytes(9).toString('base64url');
      console.log(`[cuentas] ${c.correo} → contraseña generada: ${pass}  (define ${c.variable} para elegirla)`);
    }
    const { hash, salt } = hashPassword(pass);
    await pool.query('INSERT INTO usuarios (nombre, correo, rol, hash, salt) VALUES ($1, $2, $3, $4, $5)', [c.nombre, c.correo, c.rol, hash, salt]);
    console.log(`[cuentas] Cuenta inicial creada: ${c.correo}`);
  }
}
