# Backend de TallerTrack (API REST)

Node.js 20.12+ · Express 5 · PostgreSQL con `pg`. Atiende las rutas `/api/...` y entrega los archivos de `../frontend/`.

## Arrancar

```bash
npm install
cp .env.example .env      # pega DATABASE_URL (Neon) y las contraseñas de demostración
npm start                 # http://localhost:3000
```

| Comando | Qué hace |
|---|---|
| `npm start` | Inicia el servidor (crea tablas y datos de demostración si la base está vacía) |
| `npm run dev` | Igual, pero se reinicia solo al guardar cambios |
| `npm run db:init` | Crea tablas y cuentas de prueba |
| `npm run db:demo` | Borra y vuelve a cargar los datos de demostración |
| `npm test` | 18 pruebas automáticas con un PostgreSQL temporal (PGlite) |

## Variables de entorno (`.env`)

| Variable | Para qué | Ejemplo |
|---|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL (secreto) | `postgresql://usuario:clave@ep-xxx.neon.tech/neondb?sslmode=require` |
| `DEMO_ADMIN_PASSWORD` | Contraseña de `encargado@tallertrack.demo` (secreto, 8+ caracteres) | — |
| `DEMO_MECANICO_PASSWORD` | Contraseña de `mecanico@tallertrack.demo` (secreto, 8+ caracteres) | — |
| `NODE_ENV` | `production` activa cookies seguras y HSTS | `development` |
| `PORT` | Puerto local | `3000` |
| `PG_POOL_MAX` | Conexiones simultáneas a la base | `5` |

## Rutas de la API

Todas responden JSON. Las que modifican datos exigen el encabezado `X-Requested-With: fetch`.

| Método | Ruta | Acceso | Qué hace |
|---|---|---|---|
| GET | `/api/version` | Público | Versión del sistema |
| GET | `/api/catalogos` | Público | Estados, fallas, prioridades y opciones de autorización |
| POST | `/api/auth/login` | Público | Inicia sesión (correo, password) |
| POST | `/api/auth/logout` | Público | Cierra sesión |
| GET | `/api/auth/yo` | Público | Usuario de la sesión actual o `null` |
| GET | `/api/portal?folio=&codigo=` | Público | Avance de una orden para el cliente (sin datos personales) |
| GET | `/api/resumen` | Sesión | Conteos por estado, órdenes recientes, refacciones bajas |
| GET | `/api/ordenes?q=&estado=` | Sesión | Buscar órdenes |
| GET | `/api/ordenes/:folio` | Sesión | Detalle completo con historial |
| POST | `/api/ordenes` | Sesión | Crear orden (con o sin placas) |
| PUT | `/api/ordenes/:folio/diagnostico` | Sesión | Guardar diagnóstico |
| PUT | `/api/ordenes/:folio/presupuesto` | Encargado | Presupuesto, autorización y estado |
| PUT | `/api/ordenes/:folio/estado` | Sesión | Cambiar estado (respeta la regla de autorización) |
| POST | `/api/ordenes/:folio/codigo` | Encargado | Generar un código de consulta nuevo |
| GET | `/api/clientes?q=` · `/api/clientes/:id` | Sesión | Lista y detalle con vehículos e historial |
| GET | `/api/refacciones?q=` | Sesión | Inventario |
| POST | `/api/refacciones` | Encargado | Agregar refacción |
| PATCH | `/api/refacciones/:codigo/existencia` | Sesión | Sumar o restar una pieza (`{"delta": 1}` o `-1`) |
| GET | `/api/eventos/resumen` · `/api/eventos.csv` | Encargado | Datos del experimento |
| POST | `/api/demo/reset` | Encargado | Restablecer datos de demostración |

Errores: `400` validación (con `campos` por campo), `401` sin sesión, `403` sin permiso, `404` no encontrado,
`409` registro duplicado, `429` demasiados intentos, `503` sin conexión a la base.

## Archivos

| Archivo | Responsabilidad |
|---|---|
| `src/server.js` | Arranque, encabezados de seguridad, verificación de origen y entrega de `frontend/` |
| `src/api.js` | Rutas, validaciones, permisos y reglas de negocio |
| `src/db.js` | Pool de conexiones, consultas y transacciones; lee los scripts de `../database/` |
| `src/auth.js` | scrypt, sesiones en la base y middlewares de permisos |
| `src/seed.js` | Datos de demostración y cuentas de prueba |
| `src/codigos.js` | Códigos de consulta del portal |
| `src/config.js` | Versión, estados, catálogos y variables de entorno |
