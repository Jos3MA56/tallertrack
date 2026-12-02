# TallerTrack v3.2.0

Sistema web de gestión y seguimiento de órdenes para talleres mecánicos.
Proyecto Integradora · Bina 06 · Grupo B · UTHH.

El proyecto está separado en **tres partes independientes**:

| Carpeta | Qué contiene | Tecnología | Dónde vive publicado |
|---|---|---|---|
| [`database/`](database/LEEME.md) | Esquema, script para vaciar datos y datos de ejemplo ficticios | PostgreSQL (scripts SQL) | Neon |
| [`backend/`](backend/LEEME.md) | API REST, reglas de negocio, seguridad | Node.js + Express + `pg` | Render |
| [`frontend/`](frontend/LEEME.md) | Vistas del taller, usuarios, comprobante, inicio de sesión y portal del cliente | HTML, CSS y JavaScript (sin framework) | Render (lo entrega el backend) |

> **Listo para usarse.** El sistema arranca vacío: el taller registra sus propias órdenes, refacciones y personal.
> Las pruebas automáticas usan datos ficticios que viven solo en `backend/test/` y nunca se cargan en la base publicada.

---

## 1. Qué hace

| Vista | Qué permite | Quién |
|---|---|---|
| Inicio | Resumen por estado, órdenes recientes, accesos rápidos y registro de uso | Todos (registro de uso: encargado) |
| Órdenes | Buscar por folio, cliente, vehículo, placas o número de serie; filtrar por estado; aviso «No se encontró la orden» | Todos |
| Detalle de orden | Diagnóstico, presupuesto, autorización, estado con etapas, historial, datos del cliente y **código de consulta** para el portal | Todos (generar código nuevo: encargado) |
| Comprobante para el cliente | Comprobante imprimible con folio, código y dirección del portal; **enviar por WhatsApp** o copiar el mensaje con enlace directo | Todos |
| Nueva orden | Registrar cliente, vehículo y motivo; el servidor genera el folio (OS-001, OS-002…) y el código de consulta. Acepta vehículos **sin placas** con número de serie (NIV) o permiso | Todos |
| Diagnóstico | Tipo de falla (motor, frenos, suspensión, dirección, eléctrico, transmisión, enfriamiento, escape, aire acondicionado u **otro, escribiendo cuál**), prioridad, diagnóstico y comentarios | Todos |
| Presupuesto | Concepto, total, autorización del cliente y estado | Solo encargado |
| Refacciones | Existencias, precios, aviso de existencia baja, ajustar existencia, alta de piezas | Ajustar: todos · Alta: encargado |
| Clientes e historial | Lista con búsqueda, vehículos y reparaciones de cada cliente | Todos |
| Usuarios | Dar de alta al personal, activar o desactivar cuentas, cambiar el rol y asignar una contraseña temporal | Solo encargado |
| Mi cuenta | Ver los datos de la cuenta y **cambiar la contraseña** | Todos |
| Portal del cliente (`/portal`) | El cliente consulta el avance con **folio + código de consulta** (o con el enlace del mensaje); no muestra nombre ni teléfono | Público |

**Regla de negocio:** una orden no puede pasar a «En reparación», «Esperando piezas» o «Terminada»
si el cliente no ha autorizado el presupuesto. La valida el servidor y también la base de datos.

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
4. (Opcional) Abre **SQL Editor** y ejecuta `database/01_esquema.sql`.
   No es obligatorio: la aplicación crea las tablas sola la primera vez. La base empieza vacía.

> La cadena de conexión incluye la contraseña de la base: trátala como secreto. Va en `.env` o en las
> variables de entorno de Render, **nunca** en el código, en GitHub ni en la memoria.

## 4. Ejecutar en tu computadora

Requisitos: [Node.js 22 LTS](https://nodejs.org) y VS Code (opcional). No necesitas instalar PostgreSQL: usas el de Neon.

```bash
cd backend
npm install            # instala Express y pg (crea node_modules; no lo subas ni lo entregues)
cp .env.example .env   # en Windows: copy .env.example .env
#   Edita backend/.env: pega DATABASE_URL de Neon, el nombre del taller y las contraseñas iniciales
npm start              # abre http://localhost:3000  (sirve también el frontend)
```

- `npm run dev` reinicia el servidor solo cada vez que guardas un archivo del backend.
  Si cambias algo en `frontend/`, basta con recargar el navegador.
- `npm run db:init` crea las tablas y las cuentas iniciales sin iniciar el servidor.
- `npm run db:vaciar` borra órdenes, clientes, refacciones y registro de uso (conserva las cuentas). Equivale a `database/02_vaciar_datos.sql`.
- `npm test` ejecuta las 25 pruebas automáticas con un PostgreSQL temporal en memoria (PGlite): no necesita internet ni toca tu base de Neon.

## 5. Publicar la aplicación en Render (gratis)

1. Sube la carpeta completa (con `database/`, `backend/` y `frontend/`) a un repositorio de GitHub.
   El `.gitignore` ya excluye `node_modules` y `.env`.
2. En [render.com](https://render.com): **New › Blueprint** y elige el repositorio. Render lee `render.yaml`.
3. Cuando lo pida, escribe `DATABASE_URL` (la de Neon), `ADMIN_PASSWORD`, `MECANICO_PASSWORD` y `TALLER_NOMBRE`.
4. Espera a que termine el despliegue y abre la URL `https://tallertrack-xxxx.onrender.com`.
5. Comprueba desde una ventana de incógnito: `/portal` abre sin cuenta y `/login` acepta la cuenta del encargado.

**Sin Blueprint:** New › Web Service, Runtime *Node*, Build `npm install --prefix backend --omit=dev`, Start `npm start --prefix backend`,
y agrega las variables `NODE_ENV=production`, `DATABASE_URL`, `ADMIN_PASSWORD`, `MECANICO_PASSWORD` y `TALLER_NOMBRE`.

### Actualizar desde la versión 3.1 (con datos de demostración)

1. Sube los archivos nuevos al repositorio y borra `database/02_datos_demo.sql`. Render vuelve a publicar solo.
2. Al arrancar, las cuentas `encargado@tallertrack.demo` y `mecanico@tallertrack.demo` se renombran a
   `encargado@tallertrack.local` y `mecanico@tallertrack.local`, **con la misma contraseña** de antes.
3. En Neon › SQL Editor ejecuta `database/02_vaciar_datos.sql` **una sola vez** para borrar las órdenes de demostración.
   La siguiente orden será OS-001. Las cuentas no se borran.
4. (Opcional) Ejecuta `database/03_datos_ejemplo.sql` para cargar 10 órdenes ficticias de ejemplo.

## 6. Cuentas del personal

La primera vez que arranca, si no hay ningún Encargado (o Mecánico), el servidor crea una cuenta inicial:

| Rol | Correo (variable para cambiarlo) | Contraseña inicial |
|---|---|---|
| Encargado | `encargado@tallertrack.local` (`ADMIN_EMAIL`) | La de `ADMIN_PASSWORD` |
| Mecánico | `mecanico@tallertrack.local` (`MECANICO_EMAIL`) | La de `MECANICO_PASSWORD` |

- Después del primer inicio de sesión, cada quien cambia su contraseña en **Mi cuenta**.
- El encargado da de alta al resto del personal en **Usuarios** (cada mecánico con su propia cuenta) y puede
  desactivar cuentas o asignar una contraseña temporal si alguien la olvida.
- Las variables **ya no sobrescriben** contraseñas al reiniciar. Si el encargado pierde el acceso: en Render pon
  `RESTABLECER_CONTRASENA=si`, guarda, entra con la contraseña de `ADMIN_PASSWORD` y después borra esa variable.
- Si no defines las contraseñas, el servidor genera unas al azar y las muestra una vez en la consola (Render: pestaña *Logs*).
- Las contraseñas **no** se escriben en la memoria ni en el repositorio.

## 7. Primer uso y ruta de demostración

1. Abrir `/login` y entrar como **Encargado**. Inicio muestra 0 órdenes.
2. **Mi cuenta:** cambiar la contraseña inicial.
3. **Usuarios › Agregar usuario:** dar de alta a un mecánico con contraseña temporal.
4. **Refacciones › Agregar refacción** (opcional): se crea RF-001.
5. **Nueva orden:** enviar vacío (se muestran los errores) y luego capturar cliente, vehículo y motivo → se crea **OS-001**
   en espera de autorización, con su código de consulta. (Para una moto o auto sin placas: marcar «El vehículo no tiene placas» y capturar el NIV.)
6. En OS-001, intentar cambiar a «En reparación» → el sistema lo **bloquea** por falta de autorización.
7. **Comprobante para el cliente:** imprimirlo o **Enviar por WhatsApp**; el mensaje trae un enlace directo al portal.
8. **Presupuesto** de OS-001: concepto, total, «Sí, autoriza», estado «En reparación» → se guarda y queda en el historial.
9. **Portal del cliente** (`/portal`, sin sesión): abrir el enlace del mensaje, o escribir folio + código → avance por etapas.
   Con un código incorrecto → «No se encontró una orden con ese folio y ese código».
10. Entrar con la cuenta del mecánico: registra diagnósticos y estados, pero no ve Usuarios ni puede autorizar presupuestos.

## 8. Qué hace el software y qué se hace manualmente

| Lo hace el software | Lo hace el equipo (manual) |
|---|---|
| Guardar órdenes, clientes, vehículos, diagnósticos, presupuestos y estados | Reclutar participantes, explicar el propósito y obtener el consentimiento |
| Generar folios y códigos, y aplicar la regla de autorización | Vaciar los datos antes de empezar (`02_vaciar_datos.sql`, una vez) |
| Mostrar el avance al cliente en el portal | Cronometrar las tareas y registrar ayudas en el formato de observación |
| Preparar el comprobante y el mensaje de WhatsApp con el enlace al portal | Entregar el comprobante impreso o tocar «Enviar» en WhatsApp |
| Registrar eventos de uso sin datos personales (CSV y JSON) | Anonimizar, limpiar y analizar los datos; decidir |
| Validar campos y mostrar errores; administrar cuentas | Dar de alta al personal y entregar contraseñas temporales en persona |

## 9. Registro de uso

En **Inicio → Registro de uso**, el encargado puede descargar CSV (`/api/eventos.csv`) o JSON (`/api/eventos.json`).
Ambos formatos excluyen nombres, teléfonos, correos y placas.

El JSON incluye el arreglo `eventos` y el booleano `isProduction`. El valor es `true` si el servidor
que genera el archivo tiene `NODE_ENV=production` y `false` en los demás entornos. El campo describe
el entorno de exportación para todo el archivo.
También se puede consultar en Neon (SQL Editor): `SELECT tipo, resultado, COUNT(*) FROM eventos GROUP BY 1, 2;`

| Columna | Descripción |
|---|---|
| `id` | Consecutivo del evento |
| `fecha_utc` | Fecha y hora en UTC (México = UTC−6) |
| `tipo` | `login_ok`, `login_fallido`, `login_bloqueado`, `nuevo_codigo`, `busqueda_ordenes`, `ver_orden`, `crear_orden`, `guardar_diagnostico`, `guardar_presupuesto`, `cambio_estado`, `bloqueo_autorizacion`, `crear_refaccion`, `portal_consulta` |
| `rol` | `admin`, `mecanico` o `publico` (portal) |
| `folio` | Folio de la orden involucrada (si aplica) |
| `resultado` | `con_resultados` / `sin_resultados`, `encontrada` / `no_encontrada`, estado nuevo o autorización |

Los eventos **apoyan** la medición; el indicador principal (tareas completadas sin ayuda directa en ≤ 10 min)
se registra en el formato de observación de cada sesión.

### Importar órdenes desde JSON

Con una cuenta de encargado, abre **Órdenes → Importar JSON**. Descarga la plantilla desde el cuadro de
importación, reemplaza sus datos ficticios y selecciona tu archivo. La vista previa indica qué órdenes
se guardarán, cuáles ya se importaron y qué datos necesitan corrección. Después de confirmar, las órdenes
guardadas se cuentan en Inicio y aparecen en el listado de Órdenes.

- Cada archivo admite hasta 50 órdenes y 128 KB. Puedes usar un arreglo JSON o un objeto con la clave `ordenes`.
- Cada orden requiere `idOrigen` (una referencia estable y única de tu fuente), `nombre`, `telefono`, `modelo`,
  `motivo` y `placas`. Para vehículos sin placas, usa `sin_placas: true` e `identificacion` con el NIV o permiso.
- Conserva el mismo `idOrigen` al volver a cargar una orden ya importada. TallerTrack le asigna su propio folio.
- Usa `tipoDato: "REAL"` para datos reales o `"SIMULACION"` para ficticios. El campo es opcional.
- `fecha_ingreso` acepta `AAAA-MM-DD` (hora de Ciudad de México) o fecha y hora ISO con zona horaria.
  Si se omite, se usa la fecha de importación. Si omites `estado`, la orden queda en espera de autorización.
- Para estados En reparación, Esperando piezas y Terminada, incluye `autorizacion: "autoriza"`.
  Puedes incluir `concepto` y `total_centavos` para conservar el presupuesto. También acepta `correo` y `anio`.
- Si una fila tiene errores, el lote se conserva sin cambios hasta que corrijas el archivo. Las órdenes que
  ya estaban en el sistema se conservan, incluidas las de demostración.

## 10. Límites conocidos

- **Los datos sí se conservan:** viven en Neon, no en el servidor. Reiniciar o volver a desplegar en Render no los borra.
  Solo `02_vaciar_datos.sql` (o `npm run db:vaciar`) los borra.
- **Primer acceso lento:** Render gratuito «duerme» el servidor tras 15 min sin uso y Neon suspende la base tras 5 min;
  la primera petición puede tardar hasta un minuto en despertar ambos. Conviene abrir la URL antes de una sesión de prueba.
- **Plan gratuito de Neon:** 1 GB de almacenamiento y 100 horas de cómputo al mes por proyecto; sobra para el PMV.
- No hay recuperación de contraseña por correo: el encargado asigna una contraseña temporal en Usuarios.
- El sistema no envía mensajes por su cuenta: prepara el mensaje de WhatsApp y el personal lo envía.
- No hay respaldos automáticos propios: dependen de Neon (en el plan gratuito, historial de cambios limitado). Conviene descargar respaldos periódicos.
- No registra pagos ni emite facturas.
- El bloqueo de cuentas y los límites de intentos se guardan en la memoria del servidor: se reinician si el servidor se reinicia.

## 11. Seguridad y privacidad

| Riesgo | Medida aplicada |
|---|---|
| Adivinar contraseñas | Contraseñas cifradas con scrypt (mínimo 8 caracteres); 10 intentos por minuto por IP y **bloqueo de la cuenta 15 min tras 5 fallos** |
| Cuentas compartidas o de personal que ya no trabaja | Una cuenta por persona; el encargado las desactiva y se cierran sus sesiones; siempre queda al menos un encargado activo |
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

Incluye un **aviso de privacidad** en `/privacidad` con el nombre del taller (`TALLER_NOMBRE`). Comprobación: `npm audit` sin vulnerabilidades;
25 pruebas automáticas cubren permisos, regla de autorización (servidor y base), portal, bloqueo de cuenta, CSRF, origen, falla «Otro»,
usuarios, cambio de contraseña, cuentas iniciales y vaciado de datos.

## 12. Accesibilidad

Probado con axe-core (WCAG 2.2 A/AA): sin incidencias en las pantallas revisadas (inicio de sesión, inicio, usuarios, detalle, comprobante, portal, Mi cuenta, aviso de privacidad y celular).
Incluye enlace «Saltar al contenido», foco en el título al cambiar de vista, etiquetas y mensajes de error
asociados a cada campo, resumen de errores con enlaces, anuncios para lectores de pantalla (`aria-live`),
contraste AA, objetivos de 44 px, uso completo con teclado, diseño para celular y respeto a «reducir movimiento».

## 13. Estructura

```
database/            ← BASE DE DATOS
  01_esquema.sql       tablas, restricciones, índices y diccionario de datos
  02_vaciar_datos.sql  borra los datos capturados y reinicia folios (conserva cuentas)
  03_datos_ejemplo.sql 10 órdenes ficticias de ejemplo (solo con el sistema vacío)
  LEEME.md
backend/             ← BACKEND (API)
  src/server.js        servidor, encabezados de seguridad y entrega de frontend/
  src/api.js           rutas de la API y reglas de negocio
  src/db.js            conexión a PostgreSQL (pool) y transacciones
  src/auth.js          contraseñas y sesiones
  src/seed.js          cuentas iniciales del personal
  src/codigos.js       códigos de consulta del portal
  src/config.js        versión, estados y catálogos
  src/db-cli.js        npm run db:init / db:vaciar
  test/api.test.js     pruebas automáticas
  test/datos_prueba.sql datos ficticios solo para las pruebas
  .env.example         variables de entorno sin secretos
  LEEME.md
frontend/            ← FRONTEND (HTML, CSS, JS)
  index.html           aplicación del taller
  login.html · portal.html · privacidad.html · 404.html
  css/styles.css
  js/app.js            rutas (#/ordenes…), foco y menú
  js/api.js · js/ui.js utilidades compartidas
  js/taller.js         nombre del taller en páginas públicas
  js/views/            una vista por archivo (incluye usuarios, cuenta y comprobante)
  LEEME.md
render.yaml          publicación en Render
```
