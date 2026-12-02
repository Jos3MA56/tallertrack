// API REST de TallerTrack (PostgreSQL). Todas las respuestas son JSON; los errores traen un mensaje en español.
import { Router } from 'express';
import { tx, todas, una } from './db.js';
import { createSession, destroySession, requireAuth, requireRole, verifyPassword, hashPassword } from './auth.js';
import { VERSION, IS_PROD, TALLER_NOMBRE, ESTADOS, REQUIEREN_AUTORIZACION, AUTORIZACION, FALLAS, PRIORIDADES, ROLES } from './config.js';
import { nuevoCodigo, normCodigo, formatoCodigo } from './codigos.js';

// ---------- utilidades ----------
class HttpError extends Error { constructor(status, msg, campos) { super(msg); this.status = status; this.campos = campos; } }
const fail = (msg, campos) => { throw new HttpError(400, msg, campos); };
const txt = (v, max = 200) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const normPlacas = v => txt(v, 15).toUpperCase().replace(/\s+/g, '-');
const normIdent = v => txt(v, 30).toUpperCase().replace(/\s+/g, '');
const normFolio = v => { const t = txt(v, 12).toUpperCase().replace(/\s+/g, ''); return /^\d+$/.test(t) ? 'OS-' + t.padStart(3, '0') : t; };
const conCampos = campos => { if (Object.keys(campos).length) fail('Revisa los campos marcados.', campos); };

// Limita intentos por IP (inicio de sesión y portal) para frenar búsquedas a ciegas.
function rateLimit(max, windowMs) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now(); const k = req.ip; const h = hits.get(k);
    if (!h || now - h.t > windowMs) hits.set(k, { n: 1, t: now });
    else if (++h.n > max) return res.status(429).json({ error: 'Demasiados intentos. Espera un minuto y vuelve a intentarlo.' });
    if (hits.size > 5000) hits.clear();
    next();
  };
}

// Inicios de sesión por minuto desde una misma IP (las pruebas automáticas lo suben).
const LIMITE_LOGIN = Number(process.env.LIMITE_LOGIN_MINUTO) || 10;

// Bloqueo por cuenta: 5 contraseñas incorrectas en 15 minutos bloquean esa cuenta 15 minutos.
const fallidos = new Map();
const MAX_FALLOS = 5, VENTANA = 15 * 60e3;
const cuentaBloqueada = correo => { const f = fallidos.get(correo); return f && f.n >= MAX_FALLOS && Date.now() - f.t < VENTANA; };
const registrarFallo = correo => { const f = fallidos.get(correo); if (!f || Date.now() - f.t > VENTANA) fallidos.set(correo, { n: 1, t: Date.now() }); else f.n++; };

function validarDatosOrden(b) {
  const d = { nombre: txt(b.nombre, 100), telefono: txt(b.telefono, 20), correo: txt(b.correo, 120).toLowerCase(), modelo: txt(b.modelo, 80),
    anio: txt(String(b.anio ?? ''), 4), sinPlacas: b.sin_placas === true || b.sin_placas === 'on' || b.sin_placas === 'true',
    placas: normPlacas(b.placas), identificacion: normIdent(b.identificacion), motivo: txt(b.motivo, 500) };
  if (d.sinPlacas) d.placas = '';
  const campos = {};
  if (!d.nombre) campos.nombre = 'Escribe el nombre del cliente.';
  if (!/^[\d\s()+-]{8,20}$/.test(d.telefono)) campos.telefono = 'Escribe un teléfono de 10 dígitos, por ejemplo 55 1234 5678.';
  if (d.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo)) campos.correo = 'El correo no tiene un formato válido.';
  if (!d.modelo) campos.modelo = 'Escribe la marca y el modelo.';
  if (d.anio && !(Number(d.anio) >= 1950 && Number(d.anio) <= new Date().getFullYear() + 1)) campos.anio = 'Escribe un año entre 1950 y el próximo año.';
  if (!d.sinPlacas && !/^[A-Z0-9-]{5,10}$/.test(d.placas)) campos.placas = 'Escribe las placas con letras, números y guiones, por ejemplo ABC-1234, o marca que el vehículo no tiene placas.';
  if (d.sinPlacas && !/^[A-Z0-9-]{5,30}$/.test(d.identificacion)) campos.identificacion = 'Sin placas, escribe el número de serie (NIV) o el número del permiso provisional.';
  if (!d.sinPlacas && d.identificacion && !/^[A-Z0-9-]{5,30}$/.test(d.identificacion)) campos.identificacion = 'El número de serie o permiso solo lleva letras, números y guiones.';
  if (!d.motivo) campos.motivo = 'Describe el problema reportado.';
  return { d, campos };
}

async function buscarVehiculo(db, d) {
  return una(db, `SELECT v.id, c.nombre, c.telefono FROM vehiculos v JOIN clientes c ON c.id = v.cliente_id
    WHERE ${d.placas ? 'v.placas' : 'v.identificacion'} = $1`, [d.placas || d.identificacion]);
}

async function crearVehiculo(db, d) {
  const cli = await una(db, 'INSERT INTO clientes (nombre, telefono, correo) VALUES ($1, $2, $3) RETURNING id', [d.nombre, d.telefono, d.correo || null]);
  return una(db, 'INSERT INTO vehiculos (cliente_id, marca_modelo, anio, placas, identificacion) VALUES ($1, $2, $3, $4, $5) RETURNING id',
    [cli.id, d.modelo, d.anio ? Number(d.anio) : null, d.placas || null, d.identificacion || null]);
}

async function siguienteFolio(db) {
  const { n } = await una(db, "SELECT nextval('folio_seq')::int AS n");
  return 'OS-' + String(n).padStart(3, '0');
}

const coincideCliente = (a, b) => a.nombre.toLowerCase() === b.nombre.toLowerCase()
  && a.telefono.replace(/\D/g, '') === b.telefono.replace(/\D/g, '');

function leerOrdenImportada(b, fila) {
  if (!b || typeof b !== 'object' || Array.isArray(b)) {
    return { fila, errores: ['Se esperaba un objeto con los datos de la orden.'] };
  }
  const anioValido = b.anio == null || b.anio === '' || /^\d{4}$/.test(typeof b.anio === 'number' || typeof b.anio === 'string' ? b.anio : '');
  const { d, campos } = validarDatosOrden({ ...b, anio: anioValido ? b.anio : null });
  if (!anioValido) campos.anio = 'Escribe el año con cuatro dígitos.';
  const limitesTexto = { nombre: 100, telefono: 20, correo: 120, modelo: 80, placas: 10, identificacion: 30, motivo: 500, concepto: 500 };
  for (const [campo, maximo] of Object.entries(limitesTexto)) {
    const valor = b[campo];
    if (valor != null && (typeof valor !== 'string' || valor.trim().length > maximo || valor.includes('\0'))) {
      campos[campo] = `El campo ${campo} debe ser texto de hasta ${maximo} caracteres.`;
    }
  }
  const referencia = typeof b.idOrigen === 'string' ? b.idOrigen.trim() : '';
  if (!/^[A-Za-z0-9._-]{1,80}$/.test(referencia)) campos.idOrigen = 'Incluye un idOrigen único de hasta 80 caracteres (letras, números, puntos, guiones o guiones bajos).';
  const estado = b.estado ?? 'Espera de autorización';
  if (!ESTADOS.includes(estado)) campos.estado = 'El estado de la orden no es válido.';
  const autorizacion = b.autorizacion ?? 'pendiente';
  if (typeof autorizacion !== 'string' || !Object.hasOwn(AUTORIZACION, autorizacion)) campos.autorizacion = 'Usa pendiente, autoriza o no_autoriza.';
  if (REQUIEREN_AUTORIZACION.includes(estado) && autorizacion !== 'autoriza') campos.autorizacion = 'Ese estado requiere autorización del cliente.';
  if (b.tipoDato != null && !['REAL', 'SIMULACION'].includes(b.tipoDato)) campos.tipoDato = 'Usa REAL o SIMULACION.';
  if (b.total_centavos != null && (!Number.isInteger(b.total_centavos) || b.total_centavos < 0 || b.total_centavos > 2147483647)) {
    campos.total_centavos = 'El total en centavos debe ser un entero válido mayor o igual a cero.';
  }
  const fecha = b.fecha_ingreso ?? null;
  if (fecha !== null) {
    const formato = typeof fecha === 'string' && /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(fecha);
    const dia = formato ? new Date(fecha.slice(0, 10) + 'T00:00:00Z') : null;
    if (!dia || !Number.isFinite(Date.parse(fecha)) || dia.toISOString().slice(0, 10) !== fecha.slice(0, 10) || fecha.startsWith('0000')) {
      campos.fecha_ingreso = 'Usa AAAA-MM-DD o una fecha ISO con zona horaria.';
    }
  }
  return { fila, referencia, d, estado, autorizacion, fecha, tipoDato: b.tipoDato ?? null,
    total: b.total_centavos ?? null, concepto: txt(b.concepto, 500) || null, errores: Object.values(campos) };
}

async function revisarOrdenesImportadas(db, ordenes) {
  const revisadas = ordenes.map((b, i) => leerOrdenImportada(b, i + 1));
  const referencias = new Set();
  const vehiculos = new Map();
  for (const orden of revisadas) {
    if (orden.errores.length) continue;
    if (referencias.has(orden.referencia)) {
      orden.errores.push('El idOrigen está repetido en el archivo.');
      continue;
    }
    referencias.add(orden.referencia);
    const existente = await una(db, 'SELECT folio FROM ordenes WHERE referencia_importacion = $1', [orden.referencia]);
    if (existente) {
      orden.folio = existente.folio;
      continue;
    }
    const { d } = orden;
    const clave = d.placas ? 'placa:' + d.placas : 'identificacion:' + d.identificacion;
    const cliente = vehiculos.get(clave) ?? await buscarVehiculo(db, d);
    if (cliente && !coincideCliente(cliente, d)) orden.errores.push('El vehículo está asociado a otro cliente.');
    vehiculos.set(clave, cliente ?? d);
  }
  return revisadas;
}

function resumenImportacion(revisadas) {
  return revisadas.map(({ fila, referencia, d, estado, tipoDato, errores, folio }) => ({
    fila, idOrigen: referencia, cliente: d?.nombre, vehiculo: d?.modelo, estado, tipoDato, errores, folio,
  }));
}

// Consulta base para listas de órdenes
const SQL_LISTA = `SELECT o.folio, o.fecha_ingreso, o.estado, o.prioridad, o.actualizado, c.nombre AS cliente,
    v.marca_modelo AS vehiculo, v.placas, v.identificacion
  FROM ordenes o JOIN vehiculos v ON v.id = o.vehiculo_id JOIN clientes c ON c.id = v.cliente_id`;

const SQL_EVENTOS = `SELECT id, to_char(fecha AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS') AS fecha_utc,
  tipo, rol, folio, resultado FROM eventos ORDER BY id`;

export function buildApi(pool) {
  const r = Router();
  // "db" puede ser el pool o el cliente de una transacción
  const evento = (req, tipo, folio = null, resultado = null, db = pool) =>
    db.query('INSERT INTO eventos (tipo, rol, folio, resultado) VALUES ($1, $2, $3, $4)', [tipo, req.usuario?.rol ?? 'publico', folio, resultado]);

  // Protección CSRF: toda petición que modifica datos debe venir de nuestro frontend (encabezado propio).
  r.use((req, res, next) => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && req.get('X-Requested-With') !== 'fetch')
      return res.status(403).json({ error: 'Petición no permitida.' });
    next();
  });

  // ---------- públicas ----------
  r.get('/version', (_req, res) => res.json({ version: VERSION, taller: TALLER_NOMBRE }));
  r.get('/catalogos', (_req, res) => res.json({ estados: ESTADOS, requierenAutorizacion: REQUIEREN_AUTORIZACION, autorizacion: AUTORIZACION, fallas: FALLAS, prioridades: PRIORIDADES }));

  r.post('/auth/login', rateLimit(LIMITE_LOGIN, 60e3), async (req, res) => {
    const correo = txt(req.body?.correo, 120).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const campos = {};
    if (!correo) campos.correo = 'Escribe tu correo.';
    if (!password) campos.password = 'Escribe tu contraseña.';
    conCampos(campos);
    if (cuentaBloqueada(correo)) { await evento(req, 'login_bloqueado'); throw new HttpError(429, 'Demasiados intentos fallidos con esta cuenta. Espera 15 minutos o avisa al encargado.'); }
    const u = await una(pool, 'SELECT * FROM usuarios WHERE correo = $1 AND activo', [correo]);
    if (!u || !verifyPassword(password, u.hash, u.salt)) { registrarFallo(correo); await evento(req, 'login_fallido'); throw new HttpError(401, 'El correo o la contraseña no son correctos.'); }
    fallidos.delete(correo);
    await createSession(pool, u.id, res);
    req.usuario = u; await evento(req, 'login_ok');
    res.json({ usuario: { nombre: u.nombre, correo: u.correo, rol: u.rol, rolNombre: ROLES[u.rol] } });
  });
  r.post('/auth/logout', async (req, res) => { await destroySession(pool, req, res); res.json({ ok: true }); });
  r.get('/auth/yo', (req, res) => res.json({ usuario: req.usuario ? { ...req.usuario, rolNombre: ROLES[req.usuario.rol] } : null }));

  // Portal del cliente: requiere el folio Y el código de consulta que el taller entrega al cliente.
  // Las placas no sirven como contraseña porque están a la vista de cualquiera.
  r.get('/portal', rateLimit(20, 60e3), async (req, res) => {
    const folio = normFolio(req.query.folio); const codigo = normCodigo(req.query.codigo);
    const campos = {};
    if (!folio) campos.folio = 'Escribe el folio de tu orden, por ejemplo OS-001.';
    if (codigo.length !== 8) campos.codigo = 'Escribe el código de consulta de 8 caracteres que aparece en tu comprobante.';
    if (Object.keys(campos).length) fail('Revisa los datos para consultar.', campos);
    const o = await una(pool, `SELECT o.id, o.folio, o.estado, o.diagnostico, o.actualizado, v.marca_modelo, v.placas
      FROM ordenes o JOIN vehiculos v ON v.id = o.vehiculo_id WHERE o.folio = $1 AND o.codigo_consulta = $2`, [folio, codigo]);
    await evento(req, 'portal_consulta', o ? o.folio : null, o ? 'encontrada' : 'no_encontrada');
    if (!o) throw new HttpError(404, 'No se encontró una orden con ese folio y ese código. Revisa que estén escritos igual que en tu comprobante.');
    const historial = await todas(pool, 'SELECT estado, fecha FROM historial_estados WHERE orden_id = $1 ORDER BY fecha, id', [o.id]);
    res.json({ folio: o.folio, vehiculo: o.marca_modelo, placas: o.placas, estado: o.estado, actualizado: o.actualizado,
      mensaje: o.diagnostico || 'Orden recibida; pendiente de diagnóstico.', historial });
  });

  // ---------- requieren sesión ----------
  r.use(requireAuth);

  r.get('/resumen', async (_req, res) => {
    const porEstado = Object.fromEntries(ESTADOS.map(e => [e, 0]));
    for (const row of await todas(pool, 'SELECT estado, COUNT(*)::int AS n FROM ordenes GROUP BY estado')) porEstado[row.estado] = row.n;
    const total = Object.values(porEstado).reduce((a, b) => a + b, 0);
    const recientes = await todas(pool, `${SQL_LISTA} ORDER BY o.fecha_ingreso DESC, o.id ASC LIMIT 5`);
    const { n: bajas } = await una(pool, 'SELECT COUNT(*)::int AS n FROM refacciones WHERE existencia <= minimo');
    res.json({ total, porEstado, recientes, refaccionesBajas: bajas });
  });

  // Órdenes
  r.get('/ordenes', async (req, res) => {
    const q = txt(req.query.q, 60); const estado = txt(req.query.estado, 40);
    const where = []; const params = [];
    if (q) {
      params.push(`%${q}%`, `%${q.replace(/-/g, '')}%`);
      where.push(`(o.folio ILIKE $1 OR c.nombre ILIKE $1 OR v.marca_modelo ILIKE $1 OR v.identificacion ILIKE $1 OR REPLACE(v.placas, '-', '') ILIKE $2)`);
    }
    if (estado) { if (!ESTADOS.includes(estado)) fail('Estado no válido.'); params.push(estado); where.push(`o.estado = $${params.length}`); }
    const rows = await todas(pool, `${SQL_LISTA} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.fecha_ingreso DESC, o.id ASC`, params);
    if (q) await evento(req, 'busqueda_ordenes', null, rows.length ? 'con_resultados' : 'sin_resultados');
    res.json(rows);
  });

  const getOrden = async (folio, db = pool) => {
    const o = await una(db, `SELECT o.*, c.id AS cliente_id, c.nombre AS cliente, c.telefono, c.correo, v.marca_modelo AS vehiculo, v.anio, v.placas, v.identificacion
      FROM ordenes o JOIN vehiculos v ON v.id = o.vehiculo_id JOIN clientes c ON c.id = v.cliente_id WHERE o.folio = $1`, [normFolio(folio)]);
    if (!o) throw new HttpError(404, `No se encontró la orden ${normFolio(folio)}.`);
    o.codigo_consulta = formatoCodigo(o.codigo_consulta);
    o.historial = await todas(db, `SELECT h.estado, h.nota, h.fecha, u.nombre AS usuario FROM historial_estados h LEFT JOIN usuarios u ON u.id = h.usuario_id
      WHERE h.orden_id = $1 ORDER BY h.fecha, h.id`, [o.id]);
    return o;
  };
  r.get('/ordenes/:folio', async (req, res) => { const o = await getOrden(req.params.folio); await evento(req, 'ver_orden', o.folio); res.json(o); });

  r.post('/ordenes', async (req, res) => {
    const { d, campos } = validarDatosOrden(req.body || {});
    conCampos(campos);
    const out = await tx(pool, async c => {
      const existente = await buscarVehiculo(c, d);
      const v = existente ?? await crearVehiculo(c, d);
      const reutilizado = Boolean(existente);
      const folio = await siguienteFolio(c);
      const o = await una(c, `INSERT INTO ordenes (folio, vehiculo_id, motivo, estado, codigo_consulta) VALUES ($1, $2, $3, 'Espera de autorización', $4) RETURNING id`,
        [folio, v.id, d.motivo, nuevoCodigo()]);
      await c.query(`INSERT INTO historial_estados (orden_id, estado, nota, usuario_id) VALUES ($1, 'Recibida', 'Ingreso del vehículo', $2), ($1, 'Espera de autorización', NULL, $2)`, [o.id, req.usuario.id]);
      await evento(req, 'crear_orden', folio, null, c);
      return { folio, reutilizado };
    });
    res.status(201).json(out);
  });

  r.post('/ordenes/importar', requireRole('admin'), async (req, res) => {
    const { ordenes, confirmar } = req.body || {};
    if (!Array.isArray(ordenes) || ordenes.length < 1 || ordenes.length > 50) {
      fail('El JSON debe contener un arreglo ordenes de 1 a 50 registros.');
    }
    if (confirmar !== true) {
      const revisadas = await revisarOrdenesImportadas(pool, ordenes);
      return res.json({ filas: resumenImportacion(revisadas) });
    }
    const resultado = await tx(pool, async c => {
      const revisadas = await revisarOrdenesImportadas(c, ordenes);
      if (revisadas.some(orden => orden.errores.length)) return { filas: resumenImportacion(revisadas) };
      let importadas = 0;
      for (const orden of revisadas) {
        if (orden.folio) continue;
        const { d } = orden;
        const existente = await buscarVehiculo(c, d);
        if (existente && !coincideCliente(existente, d)) throw new HttpError(409, 'El cliente del vehículo cambió. Revisa el archivo nuevamente.');
        const v = existente ?? await crearVehiculo(c, d);
        const folio = await siguienteFolio(c);
        const o = await una(c, `INSERT INTO ordenes (folio, vehiculo_id, motivo, estado, codigo_consulta, fecha_ingreso,
          autorizacion, total_centavos, concepto, referencia_importacion, tipo_dato)
          VALUES ($1, $2, $3, $4, $5, CASE WHEN length($6::text) = 10
            THEN ($6::text::date::timestamp AT TIME ZONE 'America/Mexico_City')
            ELSE COALESCE($6::text::timestamptz, now()) END, $7, $8, $9, $10, $11) RETURNING id, fecha_ingreso`,
          [folio, v.id, d.motivo, orden.estado, nuevoCodigo(), orden.fecha, orden.autorizacion, orden.total, orden.concepto, orden.referencia, orden.tipoDato]);
        await c.query('INSERT INTO historial_estados (orden_id, estado, nota, usuario_id, fecha) VALUES ($1, $2, $3, $4, $5)',
          [o.id, orden.estado, 'Importación desde JSON', req.usuario.id, o.fecha_ingreso]);
        await evento(req, 'importar_orden', folio, orden.tipoDato, c);
        importadas += 1;
      }
      return { importadas, omitidas: revisadas.length - importadas };
    });
    res.status(resultado.filas ? 422 : 200).json(resultado.filas
      ? { ...resultado, error: 'Revisa los datos del archivo.', campos: { filas: resultado.filas } }
      : resultado);
  });

  // Genera un código de consulta nuevo (si el cliente lo perdió o se compartió por error). El anterior deja de servir.
  r.post('/ordenes/:folio/codigo', requireRole('admin'), async (req, res) => {
    const o = await getOrden(req.params.folio);
    await pool.query('UPDATE ordenes SET codigo_consulta = $1 WHERE id = $2', [nuevoCodigo(), o.id]);
    await evento(req, 'nuevo_codigo', o.folio);
    res.json(await getOrden(o.folio));
  });

  r.put('/ordenes/:folio/diagnostico', async (req, res) => {
    const o = await getOrden(req.params.folio); const b = req.body || {};
    const falla = txt(b.falla, 40), prioridad = txt(b.prioridad, 20), diagnostico = txt(b.diagnostico, 1000), comentarios = txt(b.comentarios, 1000);
    const campos = {};
    const otra = txt(b.falla_otro, 60);
    if (!FALLAS.includes(falla)) campos.falla = 'Elige el tipo de falla.';
    else if (falla === 'Otro' && otra.length < 2) campos.falla_otro = 'Escribe qué falla encontraste (por ejemplo: carrocería, cerraduras, vidrios).';
    if (!PRIORIDADES.includes(prioridad)) campos.prioridad = 'Elige la prioridad.';
    if (!diagnostico) campos.diagnostico = 'Escribe el diagnóstico o los trabajos necesarios.';
    conCampos(campos);
    await pool.query('UPDATE ordenes SET falla = $1, prioridad = $2, diagnostico = $3, comentarios = $4, actualizado = now() WHERE id = $5',
      [falla === 'Otro' ? `Otro: ${otra}` : falla, prioridad, diagnostico, comentarios, o.id]);
    await evento(req, 'guardar_diagnostico', o.folio);
    res.json(await getOrden(o.folio));
  });

  // Regla de negocio: sin autorización del cliente no se pasa a reparación. Se valida ANTES de la transacción
  // para que el evento de bloqueo quede registrado. (La base de datos también la impide con un CHECK.)
  const validarEstado = async (o, estado, autorizacion, req) => {
    if (!ESTADOS.includes(estado)) fail('Elige un estado válido.', { estado: 'Elige un estado válido.' });
    if (REQUIEREN_AUTORIZACION.includes(estado) && autorizacion !== 'autoriza') {
      await evento(req, 'bloqueo_autorizacion', o.folio, estado);
      fail('No se puede pasar a reparación sin autorización del cliente.', { estado: 'Primero registra que el cliente autoriza el presupuesto.' });
    }
  };
  const registrarEstado = async (c, o, estado, req, nota) => {
    if (estado === o.estado) return;
    await c.query('INSERT INTO historial_estados (orden_id, estado, nota, usuario_id) VALUES ($1, $2, $3, $4)', [o.id, estado, nota || null, req.usuario.id]);
    await evento(req, 'cambio_estado', o.folio, estado, c);
  };

  r.put('/ordenes/:folio/presupuesto', requireRole('admin'), async (req, res) => {
    const o = await getOrden(req.params.folio); const b = req.body || {};
    const concepto = txt(b.concepto, 200); const totalTxt = txt(String(b.total ?? ''), 15).replace(/[$,\s]/g, '');
    const autorizacion = txt(b.autorizacion, 20); const estado = txt(b.estado, 40) || o.estado;
    const campos = {};
    if (!concepto) campos.concepto = 'Escribe el concepto de reparación.';
    const total = Number(totalTxt);
    if (!totalTxt || !Number.isFinite(total) || total < 0 || total > 1e7) campos.total = 'Escribe un total en pesos, por ejemplo 1620.';
    if (!AUTORIZACION[autorizacion]) campos.autorizacion = 'Elige la respuesta del cliente.';
    conCampos(campos);
    await validarEstado(o, estado, autorizacion, req);
    await tx(pool, async c => {
      await registrarEstado(c, o, estado, req, 'Presupuesto actualizado');
      await c.query('UPDATE ordenes SET concepto = $1, total_centavos = $2, autorizacion = $3, estado = $4, actualizado = now() WHERE id = $5',
        [concepto, Math.round(total * 100), autorizacion, estado, o.id]);
      await evento(req, 'guardar_presupuesto', o.folio, autorizacion, c);
    });
    res.json(await getOrden(o.folio));
  });

  r.put('/ordenes/:folio/estado', async (req, res) => {
    const o = await getOrden(req.params.folio);
    const estado = txt(req.body?.estado, 40); const nota = txt(req.body?.nota, 300);
    await validarEstado(o, estado, o.autorizacion, req);
    await tx(pool, async c => {
      await registrarEstado(c, o, estado, req, nota);
      await c.query('UPDATE ordenes SET estado = $1, actualizado = now() WHERE id = $2', [estado, o.id]);
    });
    res.json(await getOrden(o.folio));
  });

  // Clientes e historial
  r.get('/clientes', async (req, res) => {
    const q = txt(req.query.q, 60);
    const rows = await todas(pool, `SELECT c.id, c.nombre, c.telefono, string_agg(v.placas, ', ') AS placas
      FROM clientes c LEFT JOIN vehiculos v ON v.cliente_id = c.id
      GROUP BY c.id
      HAVING $1 = '' OR c.nombre ILIKE $2 OR c.telefono ILIKE $2 OR string_agg(v.placas, ',') ILIKE $2 OR string_agg(v.identificacion, ',') ILIKE $2
      ORDER BY c.nombre`, [q, `%${q}%`]);
    res.json(rows);
  });
  r.get('/clientes/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new HttpError(404, 'No se encontró el cliente.');
    const c = await una(pool, 'SELECT id, nombre, telefono, correo FROM clientes WHERE id = $1', [id]);
    if (!c) throw new HttpError(404, 'No se encontró el cliente.');
    c.vehiculos = await todas(pool, 'SELECT marca_modelo, anio, placas, identificacion FROM vehiculos WHERE cliente_id = $1 ORDER BY id', [c.id]);
    c.ordenes = await todas(pool, `SELECT o.folio, o.fecha_ingreso, o.estado, COALESCE(NULLIF(o.concepto, ''), o.motivo) AS servicio, v.placas
      FROM ordenes o JOIN vehiculos v ON v.id = o.vehiculo_id WHERE v.cliente_id = $1 ORDER BY o.fecha_ingreso DESC`, [c.id]);
    res.json(c);
  });

  // Refacciones
  r.get('/refacciones', async (req, res) => {
    const q = txt(req.query.q, 60);
    res.json(await todas(pool, `SELECT codigo, descripcion, existencia, minimo, precio_centavos FROM refacciones
      WHERE $1 = '' OR codigo ILIKE $2 OR descripcion ILIKE $2 ORDER BY codigo`, [q, `%${q}%`]));
  });
  r.post('/refacciones', requireRole('admin'), async (req, res) => {
    const b = req.body || {};
    const descripcion = txt(b.descripcion, 100); const precio = Number(String(b.precio ?? '').replace(/[$,\s]/g, '')); const existencia = Number(b.existencia);
    const campos = {};
    if (!descripcion) campos.descripcion = 'Escribe la descripción de la pieza.';
    if (!(precio >= 0 && precio <= 1e6) || String(b.precio ?? '').trim() === '') campos.precio = 'Escribe un precio en pesos, por ejemplo 350.';
    if (!Number.isInteger(existencia) || existencia < 0) campos.existencia = 'Escribe una existencia en números enteros, 0 o más.';
    conCampos(campos);
    const { codigo } = await una(pool, `INSERT INTO refacciones (codigo, descripcion, existencia, minimo, precio_centavos)
      VALUES ('RF-' || LPAD(nextval('refaccion_seq')::text, 3, '0'), $1, $2, 5, $3) RETURNING codigo`, [descripcion, existencia, Math.round(precio * 100)]);
    await evento(req, 'crear_refaccion', null, codigo);
    res.status(201).json({ codigo });
  });
  r.patch('/refacciones/:codigo/existencia', async (req, res) => {
    const delta = Number(req.body?.delta);
    if (![1, -1].includes(delta)) fail('Ajuste no válido.');
    // Actualización atómica: no permite bajar de cero aunque dos personas ajusten al mismo tiempo.
    const r2 = await una(pool, `UPDATE refacciones SET existencia = existencia + $1 WHERE codigo = $2 AND existencia + $1 >= 0
      RETURNING codigo, existencia`, [delta, txt(req.params.codigo, 10).toUpperCase()]);
    if (!r2) {
      const existe = await una(pool, 'SELECT 1 FROM refacciones WHERE codigo = $1', [txt(req.params.codigo, 10).toUpperCase()]);
      if (!existe) throw new HttpError(404, 'No se encontró la refacción.');
      fail('La existencia no puede ser menor que cero.');
    }
    res.json(r2);
  });

  // Registro de uso para el experimento (solo encargado)
  r.get('/eventos/resumen', requireRole('admin'), async (_req, res) => {
    res.json(await todas(pool, 'SELECT tipo, resultado, COUNT(*)::int AS n FROM eventos GROUP BY tipo, resultado ORDER BY tipo'));
  });
  r.get('/eventos.json', requireRole('admin'), async (_req, res) => {
    const eventos = await todas(pool, SQL_EVENTOS);
    res.attachment('eventos_tallertrack.json').json({ isProduction: IS_PROD, eventos });
  });
  r.get('/eventos.csv', requireRole('admin'), async (_req, res) => {
    const rows = await todas(pool, SQL_EVENTOS);
    // Evita que Excel interprete una celda como fórmula (=, +, -, @) y escapa comillas.
    const cell = v => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const csv = ['id,fecha_utc,tipo,rol,folio,resultado', ...rows.map(x => [x.id, x.fecha_utc, x.tipo, x.rol, x.folio, x.resultado].map(cell).join(','))].join('\n');
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="eventos_tallertrack.csv"').send('﻿' + csv);
  });

  // ---------- cuentas del personal ----------
  const CORREO_OK = /^[^\s@]{1,64}@[^\s@]{1,100}$/;
  const passTxt = v => (typeof v === 'string' ? v : '');
  const validarPass = (pass, campo, campos) => {
    if (pass.length < 8) campos[campo] = 'La contraseña debe tener al menos 8 caracteres.';
    else if (pass.length > 128) campos[campo] = 'La contraseña es demasiado larga (máximo 128 caracteres).';
  };
  const publicoUsuario = u => ({ id: u.id, nombre: u.nombre, correo: u.correo, rol: u.rol, rolNombre: ROLES[u.rol], activo: u.activo, creado: u.creado });

  // Mi cuenta: cualquier usuario cambia su propia contraseña. Se cierran sus otras sesiones.
  r.post('/cuenta/password', requireAuth, async (req, res) => {
    const actual = passTxt(req.body?.actual), nueva = passTxt(req.body?.nueva), confirmar = passTxt(req.body?.confirmar);
    const campos = {};
    if (!actual) campos.actual = 'Escribe tu contraseña actual.';
    validarPass(nueva, 'nueva', campos);
    if (!campos.nueva && nueva === actual) campos.nueva = 'La contraseña nueva debe ser distinta de la actual.';
    if (!campos.nueva && confirmar !== nueva) campos.confirmar = 'La confirmación no coincide con la contraseña nueva.';
    conCampos(campos);
    const u = await una(pool, 'SELECT id, hash, salt FROM usuarios WHERE id = $1', [req.usuario.id]);
    if (!verifyPassword(actual, u.hash, u.salt)) fail('Revisa los campos marcados.', { actual: 'La contraseña actual no es correcta.' });
    const { hash, salt } = hashPassword(nueva);
    await pool.query('UPDATE usuarios SET hash = $1, salt = $2 WHERE id = $3', [hash, salt, u.id]);
    await pool.query('DELETE FROM sesiones WHERE usuario_id = $1', [u.id]);
    await createSession(pool, u.id, res);
    res.json({ ok: true });
  });

  // Usuarios (solo encargado): alta del personal, activar o desactivar, cambiar rol y asignar contraseña temporal.
  r.get('/usuarios', requireRole('admin'), async (_req, res) => {
    res.json((await todas(pool, 'SELECT id, nombre, correo, rol, activo, creado FROM usuarios ORDER BY activo DESC, rol, nombre')).map(publicoUsuario));
  });

  r.post('/usuarios', requireRole('admin'), async (req, res) => {
    const nombre = txt(req.body?.nombre, 80), correo = txt(req.body?.correo, 120).toLowerCase(), rol = txt(req.body?.rol, 20);
    const password = passTxt(req.body?.password);
    const campos = {};
    if (nombre.length < 2) campos.nombre = 'Escribe el nombre de la persona.';
    if (!CORREO_OK.test(correo)) campos.correo = 'Escribe un correo válido, por ejemplo juan@taller.com.';
    if (!ROLES[rol]) campos.rol = 'Elige el rol.';
    validarPass(password, 'password', campos);
    if (!campos.correo && await una(pool, 'SELECT 1 FROM usuarios WHERE correo = $1', [correo])) campos.correo = 'Ya existe una cuenta con ese correo.';
    conCampos(campos);
    const { hash, salt } = hashPassword(password);
    const u = await una(pool, 'INSERT INTO usuarios (nombre, correo, rol, hash, salt) VALUES ($1, $2, $3, $4, $5) RETURNING id, nombre, correo, rol, activo, creado', [nombre, correo, rol, hash, salt]);
    res.status(201).json(publicoUsuario(u));
  });

  r.patch('/usuarios/:id', requireRole('admin'), async (req, res) => {
    const id = Number(req.params.id);
    const u = Number.isInteger(id) ? await una(pool, 'SELECT id, nombre, correo, rol, activo, creado FROM usuarios WHERE id = $1', [id]) : null;
    if (!u) throw new HttpError(404, 'No se encontró la cuenta.');
    const b = req.body || {};
    const cambios = {};
    if (typeof b.activo === 'boolean') cambios.activo = b.activo;
    if (b.rol !== undefined) { if (!ROLES[b.rol]) fail('Elige un rol válido.'); cambios.rol = b.rol; }
    if (b.password !== undefined) { const campos = {}; validarPass(passTxt(b.password), 'password', campos); conCampos(campos); }
    if (u.id === req.usuario.id && (cambios.activo === false || (cambios.rol && cambios.rol !== u.rol)))
      fail('No puedes desactivar tu propia cuenta ni quitarte el rol de encargado.');
    if (u.id === req.usuario.id && b.password !== undefined) fail('Para cambiar tu propia contraseña usa "Mi cuenta".');
    const dejaDeSerAdmin = u.rol === 'admin' && u.activo && (cambios.activo === false || (cambios.rol && cambios.rol !== 'admin'));
    if (dejaDeSerAdmin && (await una(pool, 'SELECT COUNT(*)::int AS n FROM usuarios WHERE rol = $1 AND activo AND id <> $2', ['admin', u.id])).n === 0)
      fail('Debe quedar al menos un encargado activo.');
    const fin = await tx(pool, async c => {
      if (cambios.activo !== undefined) await c.query('UPDATE usuarios SET activo = $1 WHERE id = $2', [cambios.activo, u.id]);
      if (cambios.rol) await c.query('UPDATE usuarios SET rol = $1 WHERE id = $2', [cambios.rol, u.id]);
      if (b.password !== undefined) { const { hash, salt } = hashPassword(b.password); await c.query('UPDATE usuarios SET hash = $1, salt = $2 WHERE id = $3', [hash, salt, u.id]); }
      // Si se desactiva, cambia de rol o se le asigna otra contraseña, se cierran sus sesiones abiertas.
      if (cambios.activo === false || cambios.rol || b.password !== undefined) await c.query('DELETE FROM sesiones WHERE usuario_id = $1', [u.id]);
      return una(c, 'SELECT id, nombre, correo, rol, activo, creado FROM usuarios WHERE id = $1', [u.id]);
    });
    res.json(publicoUsuario(fin));
  });

  // Errores
  r.use((err, _req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message, campos: err.campos });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'La información enviada no es válida.' });
    if (err.code === '23505') return res.status(409).json({ error: 'Ya existe un registro con esos datos (por ejemplo, las mismas placas).' });
    if (err.code === '23514') return res.status(400).json({ error: 'La base de datos rechazó el cambio porque no cumple una regla del taller.' });
    if (['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '57P01'].includes(err.code)) {
      console.error('[bd]', err.message);
      return res.status(503).json({ error: 'No hay conexión con la base de datos. Intenta de nuevo en unos segundos.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Ocurrió un error en el servidor. Intenta de nuevo; si continúa, avisa al equipo.' });
  });
  return r;
}
