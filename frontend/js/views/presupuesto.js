// Vista 5 · Presupuesto y autorización. Solo el encargado puede guardar.
// Regla: sin autorización del cliente no se puede pasar a reparación (la valida el servidor).
import { api } from '../api.js';
import { esc, campo, mostrarErrores, limpiarErrores, enviando, valores, toast } from '../ui.js';
import { selectorOrden, resumenOrden } from './selector.js';

export async function render(el, { param }, ctx) {
  const esAdmin = ctx.usuario.rol === 'admin';
  el.innerHTML = `
    <div class="head"><div><h1>Presupuesto y autorización</h1><p class="lead">Registra el costo y la respuesta del cliente.</p></div></div>
    <section class="card"><div id="sel"></div><div id="det"></div></section>`;
  const folio = await selectorOrden(el.querySelector('#sel'), param, 'presupuesto');
  if (!folio) { el.querySelector('#det').innerHTML = '<div class="empty"><strong>Aún no hay órdenes registradas</strong>Primero registra el vehículo en «Nueva orden».<br><a class="btn small mt" href="#/nueva">Nueva orden</a></div>'; el.querySelector('#sel').hidden = true; return; }
  const o = await api('/ordenes/' + encodeURIComponent(folio));
  const aut = Object.entries(ctx.catalogos.autorizacion);
  const det = el.querySelector('#det');
  det.innerHTML = `${resumenOrden(o)}
    ${esAdmin ? '' : '<p class="lock">Solo el encargado puede registrar presupuestos y autorizaciones. Puedes consultarlos aquí.</p>'}
    <form id="f" novalidate>
      <fieldset class="plain" ${esAdmin ? '' : 'disabled'}><legend class="sr-only">Datos del presupuesto</legend>
        <div class="form-grid">
          ${campo({ id: 'concepto', label: 'Concepto de reparación', required: true, value: o.concepto || '', attrs: 'maxlength="200"' })}
          ${campo({ id: 'total', label: 'Total estimado en pesos (MXN)', required: true, hint: 'Solo números, por ejemplo 1620', value: o.total_centavos != null ? o.total_centavos / 100 : '', attrs: 'inputmode="decimal" maxlength="12"' })}
          ${campo({ id: 'autorizacion', label: '¿El cliente autoriza?', options: aut, value: o.autorizacion })}
          ${campo({ id: 'estado', label: 'Estado de la orden', options: ctx.catalogos.estados, value: o.estado })}
        </div>
      </fieldset>
      <p class="note mt">El trabajo no debe comenzar sin la autorización del cliente. El sistema no permite pasar a «En reparación» si la respuesta no es «Sí, autoriza».</p>
      <div class="btn-row"><a class="btn secondary" href="#/orden/${esc(o.folio)}">Ver orden completa</a>${esAdmin ? '<button class="btn" type="submit">Guardar presupuesto</button>' : ''}</div>
    </form>`;
  const f = det.querySelector('#f');
  f.addEventListener('submit', async e => {
    e.preventDefault(); limpiarErrores(f);
    await enviando(f.querySelector('[type=submit]'), 'Guardando…', async () => {
      try {
        await api(`/ordenes/${encodeURIComponent(o.folio)}/presupuesto`, { method: 'PUT', body: valores(f) });
        toast(`Presupuesto de ${o.folio} guardado.`);
      } catch (err) { mostrarErrores(f, err.message, err.campos); }
    });
  });
}
