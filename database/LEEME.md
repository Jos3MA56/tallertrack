# Base de datos de TallerTrack (PostgreSQL)

Scripts para crear la base de datos de TallerTrack en **Neon** (PostgreSQL en la nube) o en cualquier PostgreSQL 14 o superior.

| Archivo | Qué hace | ¿Se puede repetir? |
|---|---|---|
| `01_esquema.sql` | Crea 8 tablas, 2 secuencias, restricciones, índices y comentarios (diccionario de datos) | Sí, no borra nada |
| `02_vaciar_datos.sql` | Borra órdenes, clientes, vehículos, refacciones y registro de uso; reinicia folios (siguiente: OS-001). **Conserva las cuentas** | Sí, pero borra todo lo capturado |

| `03_datos_ejemplo.sql` | Carga 10 órdenes **ficticias** (OS-001 a OS-010) en distintos estados, 9 clientes, 10 vehículos (una moto y un auto sin placas) y 8 refacciones. Al final muestra el folio y el código del portal de cada orden | Solo con el sistema vacío; si ya hay datos se detiene sin cambiar nada |

La base **empieza vacía**: el taller captura sus propios datos. Los datos ficticios para las pruebas automáticas
están en `backend/test/datos_prueba.sql` y nunca se cargan en la base publicada.

## Opción A: desde la consola de Neon

1. Entra a tu proyecto en [neon.com](https://neon.com) y abre **SQL Editor**.
2. Pega el contenido de `01_esquema.sql` y presiona **Run**.
3. Comprueba en **Tables** que existan las 8 tablas.

Para empezar de cero (por ejemplo, si la base tiene datos de una versión anterior o de pruebas), pega
`02_vaciar_datos.sql` y presiona **Run**. La última consulta debe mostrar `0` en las cuatro columnas.

Para que no se vea vacío (revisión, video o ensayo), pega después `03_datos_ejemplo.sql` y presiona **Run**.
La tabla final muestra las 10 órdenes con su código para probar el portal.

Las **cuentas del personal** las crea la aplicación al iniciar (variables `ADMIN_PASSWORD` y `MECANICO_PASSWORD`),
porque las contraseñas se guardan cifradas y no se pueden escribir en SQL a mano. Después se administran en **Usuarios**.

## Opción B: con psql

```bash
psql "postgresql://usuario:contraseña@servidor/neondb?sslmode=require" -f 01_esquema.sql
psql "postgresql://usuario:contraseña@servidor/neondb?sslmode=require" -f 02_vaciar_datos.sql   # solo para empezar de cero
```

## Opción C: que lo haga la aplicación

Con `DATABASE_URL` configurada en `backend/.env`, `npm start` (dentro de `backend/`) ejecuta `01_esquema.sql`
y crea las cuentas iniciales. `npm run db:vaciar` hace lo mismo que `02_vaciar_datos.sql`.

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
| `eventos` | Registro de uso del sistema (tipo, rol, folio, resultado), sin datos personales |

**Reglas que la propia base garantiza:** estados y prioridades válidos; una orden no puede estar en reparación,
esperando piezas o terminada sin autorización del cliente; existencias y precios no negativos; folios, placas
y códigos de consulta únicos; un vehículo siempre tiene placas o número de serie.

**Dinero:** se guarda en centavos (`162000` = $1,620.00) para evitar errores de redondeo.
**Fechas:** `timestamptz` (con zona horaria); la aplicación las muestra en hora de México.
