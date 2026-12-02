// Pruebas automáticas de la API. Ejecutar con: npm test
// Levantan un PostgreSQL temporal en memoria (PGlite): no necesitan internet ni tocan la base de Neon.
import { test, before, after } from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const PUERTO_PG = 55000 + Math.floor(Math.random() * 1000);
process.env.DATABASE_URL = `postgresql://postgres@127.0.0.1:${PUERTO_PG}/postgres?sslmode=disable`;
process.env.PG_POOL_MAX = '1'; // PGlite atiende una conexión a la vez
process.env.LIMITE_LOGIN_MINUTO = '100'; // las pruebas inician sesión muchas veces seguidas
process.env.ADMIN_PASSWORD = 'prueba-admin-123';
process.env.MECANICO_PASSWORD = 'prueba-meca-123';
delete process.env.ADMIN_EMAIL; delete process.env.MECANICO_EMAIL; delete process.env.RESTABLECER_CONTRASENA;
const ADMIN = 'encargado@tallertrack.local', MECA = 'mecanico@tallertrack.local';
const pglite = await PGlite.create();
const pgServer = new PGLiteSocketServer({ db: pglite, port: PUERTO_PG, host: '127.0.0.1' });
await pgServer.start();

const { crearPool, crearEsquema, leerSql } = await import('../src/db.js');
const { ensureUsers } = await import('../src/seed.js');
const { hashPassword } = await import('../src/auth.js');
// Datos ficticios solo para las pruebas (la aplicación publicada empieza vacía).
const cargarDatosPrueba = () => pool.query(fs.readFileSync(new URL('./datos_prueba.sql', import.meta.url), 'utf8'));
const { createApp } = await import('../src/server.js');
let pool;

let server, base;
const cookies = {};

async function req(path, { method = 'GET', body, as } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'X-Requested-With': 'fetch', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(as && cookies[as] ? { Cookie: cookies[as] } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const set = res.headers.get('set-cookie');
  if (set && as) cookies[as] = set.split(';')[0];
  const data = res.headers.get('content-type')?.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data };
}

before(async () => {
  pool = crearPool();
  await crearEsquema(pool);
  // Simula una base de la versión 3.1 con la cuenta antigua "@tallertrack.demo": ensureUsers debe renombrarla.
  const { hash, salt } = hashPassword('prueba-admin-123');
  await pool.query("INSERT INTO usuarios (nombre, correo, rol, hash, salt) VALUES ('Encargado (demo)', 'encargado@tallertrack.demo', 'admin', $1, $2)", [hash, salt]);
  await ensureUsers(pool); await cargarDatosPrueba();
  server = createApp(pool).listen(0);
  base = `http://localhost:${server.address().port}`;
  await req('/api/auth/login', { method: 'POST', body: { correo: ADMIN, password: 'prueba-admin-123' }, as: 'admin' });
  await req('/api/auth/login', { method: 'POST', body: { correo: MECA, password: 'prueba-meca-123' }, as: 'meca' });
});
after(async () => { server.close(); await pool.end(); await pgServer.stop(); await pglite.close(); });

test('rechaza contraseña incorrecta', async () => {
  const r = await req('/api/auth/login', { method: 'POST', body: { correo: ADMIN, password: 'mal' } });
  assert.equal(r.status, 401);
});

test('sin sesión no se pueden ver órdenes', async () => {
  assert.equal((await req('/api/ordenes')).status, 401);
});

test('recorrido central: localizar OS-001, ver presupuesto y estado', async () => {
  const lista = await req('/api/ordenes?q=ABC-1234', { as: 'admin' });
  assert.equal(lista.data.length, 1);
  assert.equal(lista.data[0].folio, 'OS-001');
  const o = await req('/api/ordenes/OS-001', { as: 'admin' });
  assert.equal(o.data.total_centavos, 162000);
  assert.equal(o.data.estado, 'En reparación');
});

test('búsqueda sin resultados devuelve lista vacía', async () => {
  assert.deepEqual((await req('/api/ordenes?q=OS-999', { as: 'admin' })).data, []);
});

test('nueva orden valida campos obligatorios', async () => {
  const r = await req('/api/ordenes', { method: 'POST', body: {}, as: 'meca' });
  assert.equal(r.status, 400);
  assert.ok(r.data.campos.nombre && r.data.campos.placas && r.data.campos.motivo);
});

test('nueva orden genera folio consecutivo en espera de autorización', async () => {
  const r = await req('/api/ordenes', { method: 'POST', as: 'meca', body: { nombre: 'Cliente Prueba', telefono: '55 0000 1111', modelo: 'Kia Rio', placas: 'tst 001', motivo: 'Prueba' } });
  assert.equal(r.status, 201);
  assert.equal(r.data.folio, 'OS-006');
  const o = await req('/api/ordenes/OS-006', { as: 'admin' });
  assert.equal(o.data.estado, 'Espera de autorización');
  assert.equal(o.data.placas, 'TST-001');
});

test('regla: sin autorización no se pasa a reparación', async () => {
  const r = await req('/api/ordenes/OS-002/estado', { method: 'PUT', as: 'meca', body: { estado: 'En reparación' } });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /autorización/);
});

test('el mecánico no puede registrar presupuestos', async () => {
  const r = await req('/api/ordenes/OS-002/presupuesto', { method: 'PUT', as: 'meca', body: { concepto: 'x', total: 1, autorizacion: 'autoriza' } });
  assert.equal(r.status, 403);
});

test('con autorización el encargado sí pasa a reparación', async () => {
  const r = await req('/api/ordenes/OS-002/presupuesto', { method: 'PUT', as: 'admin', body: { concepto: 'Cambio de batería', total: '2350', autorizacion: 'autoriza', estado: 'En reparación' } });
  assert.equal(r.status, 200);
  assert.equal(r.data.estado, 'En reparación');
});

test('portal exige folio y código de consulta; las placas no bastan', async () => {
  assert.equal((await req('/api/portal?folio=OS-001&placas=ABC-1234')).status, 400);
  assert.equal((await req('/api/portal?folio=OS-001&codigo=AAAAAAAA')).status, 404);
  const r = await req('/api/portal?folio=os-001&codigo=k7m2-qp4x');
  assert.equal(r.status, 200);
  assert.equal(r.data.estado, 'En reparación');
  assert.equal(r.data.cliente, undefined);
  assert.equal(r.data.telefono, undefined);
});

test('vehículo sin placas: exige número de serie y se puede buscar', async () => {
  const sinDatos = await req('/api/ordenes', { method: 'POST', as: 'meca', body: { nombre: 'Sin Placas', telefono: '55 2222 3333', modelo: 'Nissan March', sin_placas: true, motivo: 'Revisión' } });
  assert.equal(sinDatos.status, 400);
  assert.ok(sinDatos.data.campos.identificacion);
  const ok = await req('/api/ordenes', { method: 'POST', as: 'meca', body: { nombre: 'Sin Placas', telefono: '55 2222 3333', modelo: 'Nissan March', sin_placas: true, identificacion: '3n1ck3cd5zl123456', motivo: 'Revisión' } });
  assert.equal(ok.status, 201);
  const o = await req('/api/ordenes/' + ok.data.folio, { as: 'admin' });
  assert.equal(o.data.placas, null);
  assert.equal(o.data.identificacion, '3N1CK3CD5ZL123456');
  assert.match(o.data.codigo_consulta, /^[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  const busq = await req('/api/ordenes?q=3N1CK3', { as: 'admin' });
  assert.equal(busq.data[0].folio, ok.data.folio);
});

test('generar código nuevo invalida el anterior (solo encargado)', async () => {
  assert.equal((await req('/api/ordenes/OS-003/codigo', { method: 'POST', as: 'meca' })).status, 403);
  const r = await req('/api/ordenes/OS-003/codigo', { method: 'POST', as: 'admin' });
  assert.notEqual(r.data.codigo_consulta, 'H4PX-9CMV');
  assert.equal((await req('/api/portal?folio=OS-003&codigo=H4PX9CMV')).status, 404);
});

test('bloqueo de cuenta tras 5 contraseñas incorrectas', async () => {
  for (let i = 0; i < 5; i++) await req('/api/auth/login', { method: 'POST', body: { correo: MECA, password: 'incorrecta' } });
  const r = await req('/api/auth/login', { method: 'POST', body: { correo: MECA, password: 'prueba-meca-123' } });
  assert.equal(r.status, 429);
});

test('origen distinto se rechaza y la API no se guarda en caché', async () => {
  const r = await fetch(base + '/api/auth/logout', { method: 'POST', headers: { 'X-Requested-With': 'fetch', Origin: 'https://sitio-malicioso.example' } });
  assert.equal(r.status, 403);
  const v = await fetch(base + '/api/version');
  assert.equal(v.headers.get('cache-control'), 'no-store');
});

test('peticiones sin encabezado propio se rechazan (CSRF)', async () => {
  const r = await fetch(base + '/api/auth/logout', { method: 'POST' });
  assert.equal(r.status, 403);
});

test('eventos del experimento: CSV solo para el encargado', async () => {
  assert.equal((await req('/api/eventos.csv', { as: 'meca' })).status, 403);
  const r = await req('/api/eventos.csv', { as: 'admin' });
  assert.equal(r.status, 200);
  assert.match(r.data, /busqueda_ordenes,admin,,sin_resultados/);
  assert.match(r.data, /bloqueo_autorizacion/);
});

test('eventos del experimento: JSON solo para el encargado con el entorno de exportación', async () => {
  const ruta = '/api/eventos.json';
  assert.equal((await req(ruta)).status, 401);
  assert.equal((await req(ruta, { as: 'meca' })).status, 403);

  const r = await fetch(base + ruta, { headers: { Cookie: cookies.admin } });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-disposition'), /attachment; filename="?eventos_tallertrack\.json"?/);
  const registro = await r.json();
  assert.equal(registro.isProduction, process.env.NODE_ENV === 'production');
  const evento = registro.eventos.find(e => e.tipo === 'busqueda_ordenes' && e.resultado === 'sin_resultados');
  assert.ok(evento);
  assert.deepEqual(Object.keys(evento).sort(), ['fecha_utc', 'folio', 'id', 'resultado', 'rol', 'tipo']);
});

test('la base de datos también impide reparar sin autorización (CHECK)', async () => {
  // OS-006 se creó en una prueba anterior y sigue sin autorización
  await assert.rejects(pool.query("UPDATE ordenes SET estado = 'En reparación' WHERE folio = 'OS-006'"), /reparacion_requiere_autorizacion/);
  // PGlite (el PostgreSQL de pruebas) cierra la conexión después de este error; un PostgreSQL real no.
  // El pool la reemplaza en la siguiente consulta, así que la descartamos aquí.
  await pool.query('SELECT 1').catch(() => {});
});

test('diagnóstico: si la falla es «Otro» hay que escribir cuál', async () => {
  const base = { prioridad: 'Normal', diagnostico: 'Revisión de carrocería' };
  const sin = await req('/api/ordenes/OS-002/diagnostico', { method: 'PUT', as: 'meca', body: { ...base, falla: 'Otro' } });
  assert.equal(sin.status, 400); assert.ok(sin.data.campos.falla_otro);
  const ok = await req('/api/ordenes/OS-002/diagnostico', { method: 'PUT', as: 'meca', body: { ...base, falla: 'Otro', falla_otro: 'Cerradura de puerta' } });
  assert.equal(ok.data.falla, 'Otro: Cerradura de puerta');
  const normal = await req('/api/ordenes/OS-002/diagnostico', { method: 'PUT', as: 'meca', body: { ...base, falla: 'Escape', falla_otro: 'se ignora' } });
  assert.equal(normal.data.falla, 'Escape');
});

test('importar JSON valida permisos y filas, guarda la orden en el tablero y evita duplicar idOrigen', async () => {
  const ruta = '/api/ordenes/importar';
  const orden = {
    idOrigen: 'TALLER-149', tipoDato: 'REAL', nombre: 'Cliente de prueba', telefono: '771 222 2222',
    modelo: 'Honda Fit', placas: 'HFT-149', motivo: 'Servicio de frenos', fecha_ingreso: '2026-11-30',
    estado: 'En reparación', autorizacion: 'autoriza', total_centavos: 145000,
  };
  const enviar = (body, as = 'admin') => req(ruta, { method: 'POST', as, body });
  const resumen = () => req('/api/resumen', { as: 'admin' });
  const antes = (await resumen()).data;
  const body = { ordenes: [orden] };
  assert.equal((await enviar(body, 'meca')).status, 403);
  assert.equal((await enviar(body, 'sinSesion')).status, 401);
  assert.equal((await enviar({ eventos: [] })).status, 400);

  const previa = await enviar(body);
  assert.deepEqual(previa.data.filas[0].errores, []);
  assert.equal((await resumen()).data.total, antes.total);
  const invalida = { ...orden, idOrigen: 'TALLER-150', autorizacion: 'pendiente' };
  const invalidaFecha = { ...orden, idOrigen: 'TALLER-151', fecha_ingreso: '2026-02-30' };
  const fallo = await enviar({ ordenes: [orden, invalida, invalidaFecha], confirmar: true });
  assert.equal(fallo.status, 422);
  assert.match(fallo.data.filas[1].errores.join(' '), /requiere autorización/);
  assert.match(fallo.data.filas[2].errores.join(' '), /fecha ISO/);
  assert.equal((await resumen()).data.total, antes.total);

  const conflicto = await enviar({ ordenes: [{ ...orden, placas: 'ABC-1234' }] });
  assert.match(conflicto.data.filas[0].errores.join(' '), /asociado a otro cliente/);
  const guardada = await enviar({ ...body, confirmar: true });
  assert.deepEqual(guardada.data, { importadas: 1, omitidas: 0 });
  const despues = (await resumen()).data;
  assert.equal(despues.total, antes.total + 1);
  assert.equal(despues.porEstado['En reparación'], antes.porEstado['En reparación'] + 1);

  const repetida = await enviar(body);
  const folio = repetida.data.filas[0].folio;
  assert.match(folio, /^OS-/);
  const detalle = (await req('/api/ordenes/' + folio, { as: 'admin' })).data;
  assert.equal(detalle.fecha_ingreso, '2026-11-30T06:00:00.000Z');
  assert.equal(detalle.estado, orden.estado);
  assert.equal(detalle.tipo_dato, orden.tipoDato);
  assert.equal(detalle.total_centavos, orden.total_centavos);
  assert.deepEqual((await enviar({ ...body, confirmar: true })).data, { importadas: 0, omitidas: 1 });
});

test('cuentas iniciales: la cuenta antigua se renombra y el nombre del taller se publica', async () => {
  const u = await pool.query("SELECT correo, nombre FROM usuarios WHERE rol = 'admin'");
  assert.deepEqual(u.rows, [{ correo: ADMIN, nombre: 'Encargado' }]);
  const v = await req('/api/version');
  assert.equal(v.data.version, '3.2.0');
  assert.equal(v.data.taller, 'Taller mecánico');
});

test('ya no existe la ruta de datos de demostración', async () => {
  assert.equal((await req('/api/demo/reset', { method: 'POST', as: 'admin' })).status, 404);
});

test('usuarios: solo el encargado administra cuentas y valida los datos', async () => {
  assert.equal((await req('/api/usuarios', { as: 'meca' })).status, 403);
  const mal = await req('/api/usuarios', { method: 'POST', as: 'admin', body: { nombre: 'J', correo: 'sin-arroba', rol: 'jefe', password: '123' } });
  assert.equal(mal.status, 400);
  assert.ok(mal.data.campos.nombre && mal.data.campos.correo && mal.data.campos.rol && mal.data.campos.password);
  const ok = await req('/api/usuarios', { method: 'POST', as: 'admin', body: { nombre: 'Juan Pérez', correo: 'Juan@Taller.mx', rol: 'mecanico', password: 'temporal-123' } });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.correo, 'juan@taller.mx');
  assert.equal(ok.data.hash, undefined);
  const dup = await req('/api/usuarios', { method: 'POST', as: 'admin', body: { nombre: 'Otro', correo: 'juan@taller.mx', rol: 'mecanico', password: 'temporal-123' } });
  assert.ok(dup.data.campos.correo);
  assert.equal((await req('/api/auth/login', { method: 'POST', body: { correo: 'juan@taller.mx', password: 'temporal-123' }, as: 'juan' })).status, 200);
  assert.equal((await req('/api/ordenes', { as: 'juan' })).status, 200);
  // Desactivar: pierde la sesión y ya no puede entrar
  assert.equal((await req('/api/usuarios/' + ok.data.id, { method: 'PATCH', as: 'admin', body: { activo: false } })).status, 200);
  assert.equal((await req('/api/ordenes', { as: 'juan' })).status, 401);
  assert.equal((await req('/api/auth/login', { method: 'POST', body: { correo: 'juan@taller.mx', password: 'temporal-123' } })).status, 401);
  // Reactivar con contraseña temporal nueva
  await req('/api/usuarios/' + ok.data.id, { method: 'PATCH', as: 'admin', body: { activo: true, password: 'otra-temporal-9' } });
  assert.equal((await req('/api/auth/login', { method: 'POST', body: { correo: 'juan@taller.mx', password: 'otra-temporal-9' } })).status, 200);
});

test('usuarios: el encargado no puede desactivarse ni quitarse el rol', async () => {
  const yo = (await req('/api/usuarios', { as: 'admin' })).data.find(u => u.correo === ADMIN);
  assert.equal((await req('/api/usuarios/' + yo.id, { method: 'PATCH', as: 'admin', body: { activo: false } })).status, 400);
  assert.equal((await req('/api/usuarios/' + yo.id, { method: 'PATCH', as: 'admin', body: { rol: 'mecanico' } })).status, 400);
});

test('Mi cuenta: cambiar contraseña valida, cierra otras sesiones y deja entrar con la nueva', async () => {
  await req('/api/auth/login', { method: 'POST', body: { correo: ADMIN, password: 'prueba-admin-123' }, as: 'admin2' });
  const mal = await req('/api/cuenta/password', { method: 'POST', as: 'admin', body: { actual: 'equivocada', nueva: 'nueva-clave-456', confirmar: 'nueva-clave-456' } });
  assert.equal(mal.status, 400); assert.ok(mal.data.campos.actual);
  const corta = await req('/api/cuenta/password', { method: 'POST', as: 'admin', body: { actual: 'prueba-admin-123', nueva: 'corta', confirmar: 'corta' } });
  assert.ok(corta.data.campos.nueva);
  const distinta = await req('/api/cuenta/password', { method: 'POST', as: 'admin', body: { actual: 'prueba-admin-123', nueva: 'nueva-clave-456', confirmar: 'otra-cosa-789' } });
  assert.ok(distinta.data.campos.confirmar);
  const ok = await req('/api/cuenta/password', { method: 'POST', as: 'admin', body: { actual: 'prueba-admin-123', nueva: 'nueva-clave-456', confirmar: 'nueva-clave-456' } });
  assert.equal(ok.status, 200);
  assert.equal((await req('/api/ordenes', { as: 'admin' })).status, 200);   // esta sesión sigue (cookie nueva)
  assert.equal((await req('/api/ordenes', { as: 'admin2' })).status, 401);  // la otra se cerró
});

test('reiniciar el servidor no sobrescribe la contraseña cambiada; RESTABLECER_CONTRASENA=si sí', async () => {
  await ensureUsers(pool);
  assert.equal((await req('/api/auth/login', { method: 'POST', body: { correo: ADMIN, password: 'nueva-clave-456' } })).status, 200);
  process.env.RESTABLECER_CONTRASENA = 'si';
  await ensureUsers(pool);
  delete process.env.RESTABLECER_CONTRASENA;
  assert.equal((await req('/api/auth/login', { method: 'POST', body: { correo: ADMIN, password: 'prueba-admin-123' }, as: 'admin' })).status, 200);
});

test('vaciar datos (02_vaciar_datos.sql) deja el sistema en blanco, conserva las cuentas y reinicia folios', async () => {
  await pool.query(leerSql('02_vaciar_datos.sql'));
  assert.deepEqual((await req('/api/ordenes', { as: 'admin' })).data, []);
  assert.deepEqual((await req('/api/refacciones', { as: 'admin' })).data, []);
  const r = await req('/api/ordenes', { method: 'POST', as: 'admin', body: { nombre: 'Primer Cliente', telefono: '771 123 4567', modelo: 'VW Jetta', placas: 'JET-2024', motivo: 'Afinación' } });
  assert.equal(r.data.folio, 'OS-001');
  const ref = await req('/api/refacciones', { method: 'POST', as: 'admin', body: { descripcion: 'Filtro de aceite', precio: '120', existencia: 4 } });
  assert.equal(ref.data.codigo, 'RF-001');
  assert.ok((await pool.query('SELECT COUNT(*)::int AS n FROM usuarios')).rows[0].n >= 3);
});
