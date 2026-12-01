// Vista 1 · Inicio: resumen del taller, órdenes recientes y accesos rápidos.
import { api } from '../api.js';
import { esc, badge, fecha, plural, placasTxt } from '../ui.js';

const ETIQUETAS = {
  busqueda_ordenes: { con_resultados: 'Búsquedas con resultado', sin_resultados: 'Búsquedas sin resultado' },
  ver_orden: { null: 'Órdenes consultadas' },
  portal_consulta: { encontrada: 'Consultas del portal encontradas', no_encontrada: 'Consultas del portal no encontradas' },
  bloqueo_autorizacion: { '*': 'Intentos bloqueados por falta de autorización' },
  crear_orden: { null: 'Órdenes creadas' },
};

export async function render(el, _p, ctx) {
  const r = await api('/resumen');
  const pe = r.porEstado;
  const kpis = [
    ['Órdenes registradas', r.total, '#/ordenes'],
    ['En reparación', pe['En reparación'], '#/ordenes?estado=' + encodeURIComponent('En reparación')],
    ['Esperan autorización', pe['Espera de autorización'], '#/ordenes?estado=' + encodeURIComponent('Espera de autorización')],
    ['Terminadas', pe['Terminada'], '#/ordenes?estado=Terminada'],
  ];
  const esAdmin = ctx.usuario.rol === 'admin';
  el.innerHTML = `
    <div class="head"><div><h1>Bienvenido, ${esc(ctx.usuario.nombre)}</h1><p class="lead">Resumen del estado actual del taller.</p></div></div>
    ${r.total === 0 ? `<section class="card mb" aria-labelledby="ini-t">
      <h2 id="ini-t">Primeros pasos</h2>
      <ol class="pasos-inicio">
        <li><a href="#/cuenta">Cambia tu contraseña</a> por una que solo tú conozcas.</li>
        ${esAdmin ? '<li><a href="#/usuarios">Da de alta a tus mecánicos</a> para que cada uno entre con su propia cuenta.</li><li><a href="#/refacciones">Registra tus refacciones</a> y sus existencias (opcional).</li>' : ''}
        <li><a href="#/nueva">Registra la primera orden</a> cuando recibas un vehículo y entrégale al cliente su comprobante con el código de consulta.</li>
      </ol>
    </section>` : ''}
    <section aria-labelledby="kpi-t"><h2 id="kpi-t" class="sr-only">Resumen de órdenes</h2>
      <ul class="grid-kpi" role="list">
        ${kpis.map(([l, n, href]) => `<li><a class="card kpi" href="${href}"><span class="l">${l}</span><span class="n">${n}</span><span class="sr-only">. Ver lista</span></a></li>`).join('')}
      </ul>
    </section>
    <div class="cols">
      <section class="card" aria-labelledby="rec-t">
        <h2 id="rec-t">Órdenes recientes</h2>
        <div class="table-wrap"><table class="stack">
          <caption class="sr-only">Las cinco órdenes más recientes</caption>
          <thead><tr><th scope="col">Folio</th><th scope="col">Ingreso</th><th scope="col">Cliente</th><th scope="col">Vehículo</th><th scope="col">Estado</th></tr></thead>
          <tbody>${r.recientes.length ? '' : '<tr><td colspan="5" class="empty"><strong>Aún no hay órdenes</strong>Las órdenes nuevas aparecerán aquí.</td></tr>'}${r.recientes.map(o => `<tr>
            <td data-label="Folio" class="nowrap"><a href="#/orden/${esc(o.folio)}"><b>${esc(o.folio)}</b></a></td>
            <td data-label="Ingreso" class="nowrap">${fecha(o.fecha_ingreso)}</td>
            <td data-label="Cliente">${esc(o.cliente)}</td>
            <td data-label="Vehículo">${esc(o.vehiculo)}<small>${placasTxt(o.placas, o.identificacion)}</small></td>
            <td data-label="Estado">${badge(o.estado)}</td></tr>`).join('')}</tbody>
        </table></div>
        <div class="btn-row"><a class="btn secondary" href="#/ordenes">Ver todas las órdenes</a><a class="btn" href="#/nueva">Nueva orden</a></div>
      </section>
      <div class="stack">
        <section class="card" aria-labelledby="acc-t">
          <h2 id="acc-t">Accesos rápidos</h2>
          <div class="quick">
            <a class="btn" href="#/diagnostico">Capturar diagnóstico</a>
            <a class="btn" href="#/presupuesto">Crear presupuesto</a>
            <a class="btn" href="#/refacciones">Administrar refacciones</a>
            <a class="btn secondary" href="/portal" target="_blank" rel="noopener">Ver portal del cliente<span class="sr-only"> (se abre en una pestaña nueva)</span></a>
          </div>
          ${r.refaccionesBajas ? `<p class="note mt">Hay ${plural(r.refaccionesBajas, 'refacción', 'refacciones')} con existencia baja. <a href="#/refacciones">Revisar</a></p>` : ''}
        </section>
        ${esAdmin ? `<section class="card" aria-labelledby="exp-t" id="exp">
          <h2 id="exp-t">Registro de uso</h2>
          <p class="lead mb">Cuántas veces se usa cada función. No guarda nombres, teléfonos ni placas.</p>
          <div id="exp-tabla" class="loading">Cargando…</div>
          <div class="btn-row">
            <a class="btn secondary" href="/api/eventos.csv" download>Descargar registro (CSV)</a>
          </div>
        </section>` : ''}
      </div>
    </div>`;

  if (esAdmin) {
    const datos = await api('/eventos/resumen');
    const filas = [];
    for (const [tipo, map] of Object.entries(ETIQUETAS)) {
      for (const [res, label] of Object.entries(map)) {
        const n = datos.filter(d => d.tipo === tipo && (res === '*' || String(d.resultado) === res)).reduce((a, d) => a + d.n, 0);
        filas.push(`<tr><th scope="row">${label}</th><td class="num">${n}</td></tr>`);
      }
    }
    el.querySelector('#exp-tabla').outerHTML = `<div class="table-wrap"><table><caption class="sr-only">Conteo de eventos</caption><tbody>${filas.join('')}</tbody></table></div>`;
  }
}
