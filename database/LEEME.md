# Base de datos de TallerTrack (PostgreSQL)

Scripts para crear la base de datos del PMV en **Neon** (PostgreSQL en la nube) o en cualquier PostgreSQL 14 o superior.

| Archivo | Qué hace | ¿Se puede repetir? |
|---|---|---|
| `01_esquema.sql` | Crea 8 tablas, 2 secuencias, restricciones, índices y comentarios (diccionario de datos) | Sí, no borra nada |
| `02_datos_demo.sql` | Borra órdenes, clientes, vehículos y refacciones, y carga los datos ficticios OS-001 a OS-005 | Sí, siempre deja los mismos datos |

## Opción A: desde la consola de Neon

1. Entra a tu proyecto en [neon.com](https://neon.com) y abre **SQL Editor**.
2. Pega el contenido de `01_esquema.sql` y presiona **Run**.
3. Pega el contenido de `02_datos_demo.sql` y presiona **Run**.
4. Comprueba: `SELECT folio, estado, total_centavos FROM ordenes ORDER BY folio;` debe mostrar 5 órdenes.

Las **cuentas de prueba** (encargado y mecánico) las crea la aplicación al iniciar, con las contraseñas de las
variables `DEMO_ADMIN_PASSWORD` y `DEMO_MECANICO_PASSWORD`, porque se guardan cifradas y no se pueden escribir en SQL a mano.

## Opción B: con psql

```bash
psql "postgresql://usuario:contraseña@servidor/neondb?sslmode=require" -f 01_esquema.sql
psql "postgresql://usuario:contraseña@servidor/neondb?sslmode=require" -f 02_datos_demo.sql
```

## Opción C: que lo haga la aplicación

Con `DATABASE_URL` configurada en `backend/.env`, `npm start` (dentro de `backend/`) ejecuta `01_esquema.sql` y, si no hay órdenes, `02_datos_demo.sql`.

## Modelo de datos

```
usuarios 1 ─── * sesiones
usuarios 1 ─── * historial_estados (quién hizo el cambio)
clientes 1 ─── * vehiculos 1 ─── * ordenes 1 ─── * historial_estados
refacciones (independiente)      eventos (independiente, sin datos personales)
```

| Tabla | Para qué |
|---|---|
| `usuarios` | Personal del taller con rol `admin` (encargado) o `mecanico` |
| `sesiones` | Sesiones abiertas; guarda la huella SHA-256 del token, no el token |
| `clientes` | Nombre, teléfono y correo |
| `vehiculos` | Marca y modelo, año, placas (opcional) y número de serie o permiso (obligatorio si no hay placas) |
| `ordenes` | Folio, motivo, estado, diagnóstico, presupuesto en centavos, autorización y código de consulta |
| `historial_estados` | Cada cambio de estado con fecha, usuario y nota |
| `refacciones` | Código, descripción, existencia, mínimo y precio en centavos |
| `eventos` | Uso del sistema para el experimento (tipo, rol, folio, resultado) |

**Reglas que la propia base garantiza:** estados y prioridades válidos; una orden no puede estar en reparación,
esperando piezas o terminada sin autorización del cliente; existencias y precios no negativos; folios, placas
y códigos de consulta únicos; un vehículo siempre tiene placas o número de serie.

**Dinero:** se guarda en centavos (`162000` = $1,620.00) para evitar errores de redondeo.
**Fechas:** `timestamptz` (con zona horaria); la aplicación las muestra en hora de México.
