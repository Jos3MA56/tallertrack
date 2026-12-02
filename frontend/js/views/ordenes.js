// Vista 3 · Órdenes de servicio: búsqueda por folio, cliente, vehículo o placas y filtro por estado.
import { api } from '../api.js';
import { configurarImportacion } from './importar-ordenes.js';
import { esc, badge, fecha, plural, debounce, campo, placasTxt } from '../ui.js';

export async function render(el, { query }, ctx) {
  const esAdmin = ctx.usuario.rol === 'admin';
  const estadoIni = query.get('estado') || '';
  el.innerHTML = `
    <div class="head"><div><h1>Órdenes de servicio</h1><p class="lead">Consulta las órdenes y revisa su estado.</p></div>
      <div class="btn-row">
        ${esAdmin ? '<button type="button" class="btn secondary" id="abrir-importacion" aria-haspopup="dialog">Importar JSON</button>' : ''}
        <a class="btn" href="#/nueva">Nueva orden</a>
      </div>
    </div>
    ${esAdmin ? `<dialog id="importar-ordenes" aria-labelledby="importar-titulo">
      <h2 id="importar-titulo">Importar órdenes desde JSON</h2>
      ${campo({ id: 'archivo-ordenes', label: 'Archivo JSON', type: 'file', hint: 'Hasta 50 órdenes y 128 KB por archivo.', attrs: 'accept=".json,application/json" autofocus' })}
      <p class="note mt"><a href="/plantilla-ordenes.json" download>Descargar plantilla JSON</a></p>
      <p class="status-line" id="importacion-mensaje" role="status"></p>
      <ol id="importacion-filas"></ol>
      <div class="btn-row">
        <button type="button" class="btn secondary" id="cerrar-importacion">Cerrar</button>
        <button type="button" class="btn" id="confirmar-importacion" disabled>Confirmar importación</button>
      </div>
    </dialog>` : ''}
    <section class="card">
      <form class="search-row" role="search" aria-label="Buscar órdenes" id="f">
        ${campo({ id: 'q', label: 'Buscar orden', type: 'search', hint: 'Escribe folio, cliente, vehículo, placas o número de serie. Ejemplo: OS-014 o ABC-1234', attrs: 'autocomplete="off"' })}
        ${campo({ id: 'estado', label: 'Estado', options: [['', 'Todos los estados'], ...ctx.catalogos.estados], value: estadoIni, cls: 'narrow' })}
      </form>
      <p class="status-line" id="st" role="status" aria-live="polite"></p>
      <div class="table-wrap"><table class="stack">
        <caption class="sr-only">Lista de órdenes de servicio</caption>
        <thead><tr><th scope="col">Folio</th><th scope="col">Ingreso</th><th scope="col">Cliente</th><th scope="col">Vehículo</th><th scope="col">Estado</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead>
        <tbody id="tb"></tbody>
      </table></div>
    </section>`;
  const q = el.querySelector('#q'), estado = el.querySelector('#estado'), tb = el.querySelector('#tb'), st = el.querySelector('#st');
  el.querySelector('#f').addEventListener('submit', e => { e.preventDefault(); cargar(); });

  async function cargar() {
    const params = new URLSearchParams({ q: q.value.trim(), estado: estado.value });
    const rows = await api('/ordenes?' + params);
    if (!rows.length && !q.value.trim() && !estado.value) {
      tb.innerHTML = `<tr><td colspan="6" class="empty"><strong>Aún no hay órdenes registradas</strong>Cuando recibas un vehículo, regístralo para darle seguimiento.<br>
        <a class="btn small mt" href="#/nueva">Registrar la primera orden</a></td></tr>`;
      st.textContent = 'Aún no hay órdenes registradas.';
      return;
    }
    if (!rows.length) {
      const texto = q.value.trim() ? `No se encontró la orden «${esc(q.value.trim())}»` : 'No hay órdenes con ese estado';
      tb.innerHTML = `<tr><td colspan="6" class="empty"><strong>${texto}</strong>Revisa que el folio o las placas estén bien escritos, o quita el filtro de estado.<br>
        <button type="button" class="btn secondary small mt" id="limpiar">Limpiar búsqueda</button></td></tr>`;
      tb.querySelector('#limpiar').addEventListener('click', () => { q.value = ''; estado.value = ''; cargar(); q.focus(); });
      st.textContent = q.value.trim() ? `No se encontró la orden ${q.value.trim()}.` : 'No hay órdenes con ese estado.';
      return;
    }
    tb.innerHTML = rows.map(o => `<tr>
      <td data-label="Folio" class="nowrap"><b>${esc(o.folio)}</b></td>
      <td data-label="Ingreso" class="nowrap">${fecha(o.fecha_ingreso)}</td>
      <td data-label="Cliente">${esc(o.cliente)}</td>
      <td data-label="Vehículo">${esc(o.vehiculo)}<small>${placasTxt(o.placas, o.identificacion)}</small></td>
      <td data-label="Estado">${badge(o.estado)}</td>
      <td data-label="Acción"><a class="btn secondary small" href="#/orden/${esc(o.folio)}">Ver orden<span class="sr-only"> ${esc(o.folio)}</span></a></td></tr>`).join('');
    st.textContent = `${plural(rows.length, 'orden encontrada', 'órdenes encontradas')}.`;
  }
  q.addEventListener('input', debounce(cargar, 350));
  estado.addEventListener('change', cargar);
  if (esAdmin) configurarImportacion(el, async () => {
    q.value = '';
    estado.value = '';
    await cargar();
  });
  await cargar();
}
