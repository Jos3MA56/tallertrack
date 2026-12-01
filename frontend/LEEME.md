# Frontend de TallerTrack

HTML, CSS y JavaScript **sin frameworks ni compilación**. Se comunica con el backend solo por las rutas `/api/...`.

## Cómo verlo

El frontend necesita la API, así que se abre a través del backend:

```bash
cd ../backend
npm start          # http://localhost:3000
```

Cualquier cambio en esta carpeta se ve al **recargar el navegador** (no hay que reiniciar nada).
No lo abras con doble clic en `index.html`: sin el backend no hay datos ni inicio de sesión.

## Páginas

| Archivo | Dirección | Qué es |
|---|---|---|
| `login.html` | `/login` | Inicio de sesión del personal |
| `index.html` | `/` | Aplicación del taller (vistas con rutas `#/inicio`, `#/ordenes`, `#/orden/OS-001`, `#/comprobante/OS-001`, `#/usuarios`, `#/cuenta`…) |
| `portal.html` | `/portal` | Portal público del cliente (folio + código de consulta) |
| `privacidad.html` | `/privacidad` | Aviso de privacidad |
| `404.html` | cualquier otra | Página no encontrada |

## JavaScript

| Archivo | Responsabilidad |
|---|---|
| `js/app.js` | Verifica la sesión, cambia de vista según la ruta `#/…`, marca el menú y mueve el foco al título |
| `js/api.js` | `api(ruta, {method, body})`: llamadas a la API y manejo de errores |
| `js/ui.js` | Escape de texto, fechas, dinero, etiquetas de estado, campos de formulario, errores, avisos y diálogo |
| `js/views/*.js` | Una vista por archivo; cada una exporta `render(elemento, {param, query}, ctx)` |
| `js/login.js`, `js/portal.js` | Lógica de las páginas de inicio de sesión y del portal |

**Para agregar una vista:** crea `js/views/nombre.js` con su función `render`, regístrala en `RUTAS` dentro de `js/app.js`
y agrega el enlace en el menú de `index.html`.

## Accesibilidad aplicada

- Enlace «Saltar al contenido principal» y regiones (`header`, `nav`, `main`, `footer`).
- Al cambiar de vista se actualiza el título de la pestaña y el foco pasa al `<h1>`.
- Cada campo tiene `<label>`, ayuda (`aria-describedby`) y, si hay error, mensaje propio y `aria-invalid`.
- Al enviar con errores aparece un resumen con enlaces a cada campo.
- Resultados de búsqueda y avisos se anuncian con `aria-live`.
- Contraste AA, objetivos táctiles de 44 px, foco siempre visible y uso completo con teclado.
- Diseño para celular: menú desplegable y tablas convertidas en tarjetas.

## Seguridad en el frontend

- Todo texto que viene del servidor pasa por `esc()` antes de insertarse como HTML.
- No hay scripts ni estilos en línea: la política CSP del backend solo permite archivos propios.
- La sesión vive en una cookie `HttpOnly` que JavaScript no puede leer.
