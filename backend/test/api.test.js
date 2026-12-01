// Pruebas automáticas de la API. Ejecutar con: npm test
// Levantan un PostgreSQL temporal en memoria (PGlite): no necesitan internet ni tocan la base de Neon.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';

const PUERTO_PG = 55000 + Math.floor(Math.random() * 1000);
process.env.DATABASE_URL = `postgresql://postgres@127.0.0.1:${PUERTO_PG}/postgres?sslmode=disable`;
process.env.PG_POOL_MAX = '1'; // PGlite atiende una conexión a la vez
process.env.DEMO_ADMIN_PASSWORD = 'prueba-admin-123';
process.env.DEMO_MECANICO_PASSWORD = 'prueba-meca-123';
const pglite = await PGlite.create();
const pgServer = new PGLiteSocketServer({ db: pglite, port: PUERTO_PG, host: '127.0.0.1' });
await pgServer.start();

const { crearPool, crearEsquema } = await import('../src/db.js');
const { seedDemo, ensureUsers } = await import('../src/seed.js');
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
  await crearEsquema(pool); await ensureUsers(pool); await seedDemo(pool);
  server = createApp(pool).listen(0);
  base = `http://localhost:${server.address().port}`;
  await req('/api/auth/login', { method: 'POST', body: { correo: 'encargado@tallertrack.demo', password: 'prueba-admin-123' }, as: 'admin' });
  await req('/api/auth/login', { method: 'POST', body: { correo: 'mecanico@tallertrack.demo', password: 'prueba-meca-123' }, as: 'meca' });
});
after(async () => { server.close(); await pool.end(); await pgServer.stop(); await pglite.close(); });

test('rechaza contraseña incorrecta', async () => {
  const r = await req('/api/auth/login', { method: 'POST', body: { correo: 'encargado@tallertrack.demo', password: 'mal' } });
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
  for (let i = 0; i < 5; i++) await req('/api/auth/login', { method: 'POST', body: { correo: 'mecanico@tallertrack.demo', password: 'incorrecta' } });
  const r = await req('/api/auth/login', { method: 'POST', body: { correo: 'mecanico@tallertrack.demo', password: 'prueba-meca-123' } });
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

test('la base de datos también impide reparar sin autorización (CHECK)', async () => {
  // OS-006 se creó en una prueba anterior y sigue sin autorización
  await assert.rejects(pool.query("UPDATE ordenes SET estado = 'En reparación' WHERE folio = 'OS-006'"), /reparacion_requiere_autorizacion/);
  // PGlite (el PostgreSQL de pruebas) cierra la conexión después de este error; un PostgreSQL real no.
  // El pool la reemplaza en la siguiente consulta, así que la descartamos aquí.
  await pool.query('SELECT 1').catch(() => {});
});

test('restablecer datos de demostración vuelve a OS-001…OS-005 y el siguiente folio es OS-006', async () => {
  assert.equal((await req('/api/demo/reset', { method: 'POST', as: 'admin' })).status, 200);
  const lista = await req('/api/ordenes', { as: 'admin' });
  assert.equal(lista.data.length, 5);
  const r = await req('/api/ordenes', { method: 'POST', as: 'admin', body: { nombre: 'Otra Prueba', telefono: '55 9999 0000', modelo: 'VW Jetta', placas: 'JET-2024', motivo: 'Afinación' } });
  assert.equal(r.data.folio, 'OS-006');
});
