# TallerTrack · PMV v3.1.0

Sistema web de gestión y seguimiento de órdenes para talleres mecánicos.
Proyecto Integradora · Bina 06 · Grupo B · UTHH.

El proyecto está separado en **tres partes independientes**:

| Carpeta | Qué contiene | Tecnología | Dónde vive publicado |
|---|---|---|---|
| [`database/`](database/LEEME.md) | Esquema y datos de demostración | PostgreSQL (scripts SQL) | Neon |
| [`backend/`](backend/LEEME.md) | API REST, reglas de negocio, seguridad | Node.js + Express + `pg` | Render |
| [`frontend/`](frontend/LEEME.md) | 8 vistas del taller, inicio de sesión, portal del cliente | HTML, CSS y JavaScript (sin framework) | Render (lo entrega el backend) |

> **Datos de demostración.** Todas las órdenes, clientes, placas y teléfonos son ficticios.
> No captures datos reales de clientes en la versión publicada.

---

## 1. Qué hace

| Vista | Qué permite | Quién |
|---|---|---|
| Inicio | Resumen por estado, órdenes recientes, accesos rápidos, datos del experimento | Todos (datos del experimento: encargado) |
| Órdenes | Buscar por folio, cliente, vehículo, placas o número de serie; filtrar por estado; aviso «No se encontró la orden» | Todos |
| Detalle de orden | Diagnóstico, presupuesto, autorización, estado con etapas, historial, datos del cliente y **código de consulta** para el portal | Todos (generar código nuevo: encargado) |
| Nueva orden | Registrar cliente, vehículo y motivo; el servidor genera el folio (OS-006, OS-007…) y el código de consulta. Acepta vehículos **sin placas** con número de serie (NIV) o permiso | Todos |
| Diagnóstico | Tipo de falla, prioridad, diagnóstico y comentarios | Todos |
| Presupuesto | Concepto, total, autorización del cliente y estado | Solo encargado |
| Refacciones | Existencias, precios, aviso de existencia baja, ajustar existencia, alta de piezas | Ajustar: todos · Alta: encargado |
| Clientes e historial | Lista con búsqueda, vehículos y reparaciones de cada cliente | Todos |
| Portal del cliente (`/portal`) | El cliente consulta el avance con **folio + código de consulta**; no muestra nombre ni teléfono | Público |

**Regla de negocio:** una orden no puede pasar a «En reparación», «Esperando piezas» o «Terminada»
si el cliente no ha autorizado el presupuesto. La valida el servidor.

**Vehículos sin placas** (en trámite, con permiso provisional o extranjeros): en Nueva orden se marca
«El vehículo no tiene placas» y se captura el número de serie (NIV) o del permiso, que pasa a ser obligatorio.
Si ese número ya existe, la orden se agrega al mismo vehículo.

## 2. Arquitectura

```
┌────────────── frontend/ ──────────────┐
│ HTML + CSS + JavaScript (módulos ES)  │   Navegador
└───────────────┬───────────────────────┘
                │ fetch("/api/...")  JSON + cookie de sesión
┌───────────────▼────── backend/ ───────┐
│ Node.js + Express 5                   │   Render (1 servicio web)
│ API REST, reglas, permisos, seguridad │   También entrega los archivos de frontend/
└───────────────┬───────────────────────┘
                │ SQL con parámetros ($1, $2…) · conexión cifrada
┌───────────────▼────── database/ ──────┐
│ PostgreSQL                            │   Neon (nube)
└───────────────────────────────────────┘
```

- **¿Por qué el backend entrega el frontend?** Así el navegador ve un solo sitio: la cookie de sesión funciona en todos
  los navegadores (Safari bloquea cookies entre dominios distintos), no hace falta abrir CORS y solo se usa un servicio gratuito.
  El código sigue separado: el frontend no depende de nada del backend salvo las rutas `/api`.
- La regla «sin autorización no hay reparación» se valida en el backend **y** en la base (restricción `CHECK`).
- **Sesiones:** contraseñas cifradas con scrypt, cookie `HttpOnly` y `SameSite=Strict`; caduca a las 8 horas.
- **Seguridad:** ver la sección 11.

## 3. Crear la base de datos en Neon (gratis)

1. Entra a [neon.com](https://neon.com) y crea una cuenta (no pide tarjeta).
2. **New project** → nombre `tallertrack`, versión de PostgreSQL más reciente y la región más cercana (por ejemplo *US East*).
3. En el panel del proyecto, botón **Connect** → copia la **Connection string**. Se ve así:
   `postgresql://usuario:contraseña@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require`
4. (Opcional) Abre **SQL Editor** y ejecuta `database/01_esquema.sql` y luego `database/02_datos_demo.sql`.
   No es obligatorio: la aplicación crea las tablas y carga los datos de demostración sola la primera vez.

> La cadena de conexión incluye la contraseña de la base: trátala como secreto. Va en `.env` o en las
> variables de entorno de Render, **nunca** en el código, en GitHub ni en la memoria.

## 4. Ejecutar en tu computadora

Requisitos: [Node.js 22 LTS](https://nodejs.org) y VS Code (opcional). No necesitas instalar PostgreSQL: usas el de Neon.

```bash
cd backend
npm install            # instala Express y pg (crea node_modules; no lo subas ni lo entregues)
cp .env.example .env   # en Windows: copy .env.example .env
#   Edita backend/.env: pega DATABASE_URL de Neon y escribe las contraseñas de demostración
npm start              # abre http://localhost:3000  (sirve también el frontend)
```

- `npm run dev` reinicia el servidor solo cada vez que guardas un archivo del backend.
  Si cambias algo en `frontend/`, basta con recargar el navegador.
- `npm run db:init` crea las tablas y las cuentas de prueba sin iniciar el servidor.
- `npm run db:demo` borra y vuelve a cargar los datos de demostración.
- `npm test` ejecuta las 18 pruebas automáticas con un PostgreSQL temporal en memoria (PGlite): no necesita internet ni toca tu base de Neon.

## 5. Publicar la aplicación en Render (gratis)

1. Sube la carpeta completa (con `database/`, `backend/` y `frontend/`) a un repositorio de GitHub.
   El `.gitignore` ya excluye `node_modules` y `.env`.
2. En [render.com](https://render.com): **New › Blueprint** y elige el repositorio. Render lee `render.yaml`.
3. Cuando lo pida, escribe `DATABASE_URL` (la de Neon), `DEMO_ADMIN_PASSWORD` y `DEMO_MECANICO_PASSWORD`.
4. Espera a que termine el despliegue y abre la URL `https://tallertrack-xxxx.onrender.com`.
5. Comprueba desde una ventana de incógnito: `/portal` abre sin cuenta y `/login` acepta la cuenta de prueba.

**Sin Blueprint:** New › Web Service, Runtime *Node*, Build `npm install --prefix backend --omit=dev`, Start `npm start --prefix backend`,
y agrega las variables `NODE_ENV=production`, `DATABASE_URL`, `DEMO_ADMIN_PASSWORD` y `DEMO_MECANICO_PASSWORD`.

## 6. Cuentas de prueba

| Rol | Correo | Contraseña |
|---|---|---|
| Encargado | `encargado@tallertrack.demo` | La que definiste en `DEMO_ADMIN_PASSWORD` |
| Mecánico | `mecanico@tallertrack.demo` | La que definiste en `DEMO_MECANICO_PASSWORD` |

Las contraseñas **no** se escriben en la memoria ni en este repositorio: se envían al docente por el canal privado de revisión.
Si no defines las variables, el servidor genera contraseñas al azar y las muestra en la consola (en Render: pestaña *Logs*).
Las cuentas se guardan en la base de Neon: si después cambias la variable, la contraseña se actualiza al reiniciar.

## 7. Ruta de demostración (docente y video)

1. Abrir `/login` y entrar como **Encargado**.
2. **Inicio:** ver 5 órdenes, 3 en reparación, 1 en espera y 1 terminada.
3. **Órdenes:** escribir `ABC-1234` → aparece **OS-001**. Escribir `OS-009` → aviso «No se encontró la orden».
4. **Ver orden OS-001:** total **$1,620.00** (cambio de pastillas de freno), estado **En reparación**, etapas e historial.
5. **Nueva orden:** enviar vacío (se muestran los errores) y luego capturar datos ficticios → se crea **OS-006** en espera de autorización,
   con su código de consulta. (Opcional: marcar «El vehículo no tiene placas» y capturar un número de serie.)
6. En OS-006, intentar cambiar a «En reparación» → el sistema lo **bloquea** por falta de autorización.
7. **Presupuesto** de OS-006: concepto, total, «Sí, autoriza», estado «En reparación» → se guarda.
8. **Portal del cliente** (`/portal`, sin sesión): folio `OS-001` + código `K7M2-QP4X` → avance por etapas.
   Con un código incorrecto → «No se encontró una orden con ese folio y ese código».
   (Códigos de demostración: OS-002 `R8TN-3WZD`, OS-003 `H4PX-9CMV`, OS-004 `B6YQ-2KTR`, OS-005 `W3JF-7NHA`.
   Las órdenes nuevas reciben un código al azar que se ve en su detalle.)
9. **Inicio › Datos para el experimento:** ver los conteos y **Restablecer datos de demostración** al terminar.

## 8. Qué hace el software y qué se hace manualmente

| Lo hace el software | Lo hace el equipo (manual) |
|---|---|
| Guardar órdenes, clientes, vehículos, diagnósticos, presupuestos y estados | Reclutar participantes, explicar el propósito y obtener el consentimiento |
| Generar folios y aplicar la regla de autorización | Restablecer los datos de demostración antes de cada sesión de prueba |
| Mostrar el avance al cliente en el portal | Cronometrar las tareas y registrar ayudas en el formato de observación |
| Registrar eventos de uso sin datos personales (CSV) | Anonimizar, limpiar y analizar los datos; decidir |
| Validar campos y mostrar errores | Entregar al cliente su folio y código de consulta (en la prueba se usa el caso ficticio) |

## 9. Datos del experimento (`/api/eventos.csv`)

Solo el encargado puede descargarlo. No contiene nombres, teléfonos, correos ni placas.
También se puede consultar en Neon (SQL Editor): `SELECT tipo, resultado, COUNT(*) FROM eventos GROUP BY 1, 2;`

| Columna | Descripción |
|---|---|
| `id` | Consecutivo del evento |
| `fecha_utc` | Fecha y hora en UTC (México = UTC−6) |
| `tipo` | `login_ok`, `login_fallido`, `login_bloqueado`, `nuevo_codigo`, `busqueda_ordenes`, `ver_orden`, `crear_orden`, `guardar_diagnostico`, `guardar_presupuesto`, `cambio_estado`, `bloqueo_autorizacion`, `crear_refaccion`, `portal_consulta`, `demo_reset` |
| `rol` | `admin`, `mecanico` o `publico` (portal) |
| `folio` | Folio de la orden involucrada (si aplica) |
| `resultado` | `con_resultados` / `sin_resultados`, `encontrada` / `no_encontrada`, estado nuevo o autorización |

Los eventos **apoyan** la medición; el indicador principal (tareas completadas sin ayuda directa en ≤ 10 min)
se registra en el formato de observación de cada sesión.

## 10. Límites conocidos

- **Los datos sí se conservan:** viven en Neon, no en el servidor. Reiniciar o volver a desplegar en Render no los borra.
  Solo «Restablecer datos de demostración» (o `npm run db:demo`) los reemplaza.
- **Primer acceso lento:** Render gratuito «duerme» el servidor tras 15 min sin uso y Neon suspende la base tras 5 min;
  la primera petición puede tardar hasta un minuto en despertar ambos. Conviene abrir la URL antes de una sesión de prueba.
- **Plan gratuito de Neon:** 1 GB de almacenamiento y 100 horas de cómputo al mes por proyecto; sobra para el PMV.
- No hay recuperación de contraseña, gestión de usuarios desde la interfaz ni envío de notificaciones.
- El sistema no envía el folio ni el código al cliente (SMS o WhatsApp): el taller los entrega en el comprobante.
- El bloqueo de cuentas y los límites de intentos se guardan en la memoria del servidor: se reinician si el servidor se reinicia.

## 11. Seguridad y privacidad

| Riesgo | Medida aplicada |
|---|---|
| Adivinar contraseñas | Contraseñas cifradas con scrypt; 10 intentos por minuto por IP y **bloqueo de la cuenta 15 min tras 5 fallos** |
| Robo de sesión | Token al azar de 256 bits guardado como huella (SHA-256); cookie `HttpOnly`, `SameSite=Strict` y `Secure` en producción; caduca a las 8 h |
| Consultar el carro de otra persona en el portal | El portal pide **folio + código de consulta al azar** (31⁸ combinaciones) y limita a 20 intentos por minuto. Las placas no sirven porque están a la vista. El encargado puede **generar un código nuevo** si se filtró |
| Exponer datos personales en el portal | El portal no muestra nombre, teléfono ni correo |
| Acciones no autorizadas | Permisos por rol revisados en el servidor (no solo ocultando botones) |
| Falsificación de peticiones (CSRF) | Encabezado propio obligatorio, verificación de `Origin` y cookie `SameSite=Strict` |
| Inyección de código (XSS) | Todo dato se escapa antes de mostrarse y la política CSP solo permite scripts propios |
| Inyección SQL | Todas las consultas usan parámetros (`$1`, `$2`…); nunca se concatena texto del usuario en el SQL |
| Reglas violadas por error de programación | Restricciones en la base: `CHECK` de estados, autorización, existencias ≥ 0, placas o número de serie obligatorio, claves únicas |
| Conexión a la base interceptada | La conexión a Neon va cifrada (`sslmode=require`) |
| Datos en caché o sin cifrar | Respuestas de la API con `Cache-Control: no-store`; HTTPS forzado con HSTS en producción |
| Fórmulas maliciosas en el CSV | Las celdas que empiezan con `=`, `+`, `-` o `@` se neutralizan |
| Secretos en el código | `DATABASE_URL` y contraseñas solo en variables de entorno; `.env` excluido del repositorio |
| Datos personales en el experimento | Los eventos no guardan nombres, teléfonos, correos ni placas |

Incluye un **aviso de privacidad** en `/privacidad`. Comprobación: `npm audit` sin vulnerabilidades; 18 pruebas automáticas
cubren permisos, regla de autorización (servidor y base), portal, bloqueo de cuenta, CSRF, origen y restablecimiento de datos.

## 12. Accesibilidad

Probado con axe-core (WCAG 2.2 A/AA): sin incidencias en las 14 pantallas revisadas.
Incluye enlace «Saltar al contenido», foco en el título al cambiar de vista, etiquetas y mensajes de error
asociados a cada campo, resumen de errores con enlaces, anuncios para lectores de pantalla (`aria-live`),
contraste AA, objetivos de 44 px, uso completo con teclado, diseño para celular y respeto a «reducir movimiento».

## 13. Estructura

```
database/            ← BASE DE DATOS
  01_esquema.sql       tablas, restricciones, índices y diccionario de datos
  02_datos_demo.sql    datos ficticios OS-001 a OS-005
  LEEME.md
backend/             ← BACKEND (API)
  src/server.js        servidor, encabezados de seguridad y entrega de frontend/
  src/api.js           rutas de la API y reglas de negocio
  src/db.js            conexión a PostgreSQL (pool) y transacciones
  src/auth.js          contraseñas y sesiones
  src/seed.js          datos de demostración y cuentas
  src/codigos.js       códigos de consulta del portal
  src/config.js        versión, estados y catálogos
  src/db-cli.js        npm run db:init / db:demo
  test/api.test.js     pruebas automáticas
  .env.example         variables de entorno sin secretos
  LEEME.md
frontend/            ← FRONTEND (HTML, CSS, JS)
  index.html           aplicación del taller
  login.html · portal.html · privacidad.html · 404.html
  css/styles.css
  js/app.js            rutas (#/ordenes…), foco y menú
  js/api.js · js/ui.js utilidades compartidas
  js/views/            una vista por archivo
  LEEME.md
render.yaml          publicación en Render
```
