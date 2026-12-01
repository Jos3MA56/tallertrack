// Vista 7 · Clientes e historial: lista con búsqueda y detalle con vehículos y reparaciones.
import { api } from '../api.js';
import { esc, badge, fecha, debounce, campo, plural, placasTxt } from '../ui.js';

export async function render(el, { param }) {
  el.innerHTML = `
    <div class="head"><div><h1>Clientes e historial</h1><p class="lead">Consulta los datos de cada cliente y sus reparaciones.</p></div></div>
    <div class="cols-eq">
      <section class="card" aria-labelledby="lc-t">
        <h2 id="lc-t">Lista de clientes</h2>
        <div class="search-row">${campo({ id: 'q', label: 'Buscar cliente', type: 'search', hint: 'Nombre, teléfono, placas o número de serie', attrs: 'autocomplete="off"' })}</div>
        <p class="status-line" id="st" role="status" aria-live="polite"></p>
        <ul class="list" id="lista"></ul>
      </section>
      <section class="card" id="det" aria-live="polite"><p class="lead">Elige un cliente para ver su historial.</p></section>
    </div>`;
  const q = el.querySelector('#q'), lista = el.querySelector('#lista'), det = el.querySelector('#det'), st = el.querySelector('#st');
  let sel = Number(param) || null;

  async function cargar() {
    const rows = await api('/clientes?q=' + encodeURIComponent(q.value.trim()));
    if (!sel && rows.length) sel = rows[0].id;
    lista.innerHTML = rows.length ? rows.map(c => `<li><button type="button" data-id="${c.id}" aria-pressed="${c.id === sel}"><b>${esc(c.nombre)}</b><small>${esc(c.telefono)}${c.placas ? ' · ' + esc(c.placas) : ''}</small></button></li>`).join('')
      : q.value.trim() ? '<li class="empty"><strong>No se encontró el cliente</strong>Revisa el nombre, teléfono o placas.</li>'
      : '<li class="empty"><strong>Aún no hay clientes</strong>Se registran automáticamente al crear una orden.</li>';
    st.textContent = plural(rows.length, 'cliente', 'clientes') + '.';
    if (!rows.length && !q.value.trim()) det.innerHTML = '<p class="lead">Cuando registres la primera orden, aquí verás el historial de cada cliente.</p>';
  }

  async function detalle(id) {
    const c = await api('/clientes/' + id);
    det.innerHTML = `<h2>${esc(c.nombre)}</h2>
      <dl class="datos mb"><dt>Teléfono</dt><dd>${esc(c.telefono)}</dd><dt>Correo</dt><dd>${esc(c.correo || '—')}</dd>
      <dt>Vehículos</dt><dd>${c.vehiculos.map(v => `${esc(v.marca_modelo)}${v.anio ? ' ' + v.anio : ''} · ${v.placas ? 'Placas ' + esc(v.placas) : placasTxt(null, v.identificacion)}`).join('<br>') || '—'}</dd></dl>
      <h3>Historial de reparaciones</h3>
      <div class="table-wrap"><table class="stack"><caption class="sr-only">Reparaciones de ${esc(c.nombre)}</caption>
        <thead><tr><th scope="col">Ingreso</th><th scope="col">Folio</th><th scope="col">Servicio</th><th scope="col">Estado</th></tr></thead>
        <tbody>${c.ordenes.map(o => `<tr><td data-label="Ingreso" class="nowrap">${fecha(o.fecha_ingreso)}</td><td data-label="Folio"><a href="#/orden/${esc(o.folio)}">${esc(o.folio)}</a></td>
          <td data-label="Servicio">${esc(o.servicio)}</td><td data-label="Estado">${badge(o.estado)}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">Sin reparaciones.</td></tr>'}</tbody>
      </table></div>
      <div class="btn-row"><a class="btn" href="#/nueva">Nueva orden</a></div>`;
  }

  lista.addEventListener('click', async e => {
    const b = e.target.closest('button[data-id]'); if (!b) return;
    sel = Number(b.dataset.id);
    lista.querySelectorAll('button[data-id]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    await detalle(sel);
  });
  q.addEventListener('input', debounce(cargar, 300));
  await cargar();
  if (sel) await detalle(sel);
}
