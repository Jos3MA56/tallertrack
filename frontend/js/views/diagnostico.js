// Vista 4 · Diagnóstico: tipo de falla, prioridad, diagnóstico y comentarios de una orden.
import { api } from '../api.js';
import { esc, campo, mostrarErrores, limpiarErrores, enviando, valores, toast } from '../ui.js';
import { selectorOrden, resumenOrden } from './selector.js';

export async function render(el, { param }, ctx) {
  el.innerHTML = `
    <div class="head"><div><h1>Diagnóstico</h1><p class="lead">Registra las fallas encontradas y los trabajos recomendados.</p></div></div>
    <section class="card"><div id="sel"></div><div id="det"></div></section>`;
  const folio = await selectorOrden(el.querySelector('#sel'), param, 'diagnostico');
  if (!folio) { el.querySelector('#det').innerHTML = '<div class="empty"><strong>Aún no hay órdenes registradas</strong>Primero registra el vehículo en «Nueva orden».<br><a class="btn small mt" href="#/nueva">Nueva orden</a></div>'; el.querySelector('#sel').hidden = true; return; }
  const o = await api('/ordenes/' + encodeURIComponent(folio));
  const det = el.querySelector('#det');
  det.innerHTML = `${resumenOrden(o)}
    <form id="f" novalidate>
      <div class="form-grid">
        ${campo({ id: 'falla', label: 'Falla encontrada', options: ctx.catalogos.fallas, value: o.falla || ctx.catalogos.fallas[0] })}
        ${campo({ id: 'prioridad', label: 'Prioridad', options: ctx.catalogos.prioridades, value: o.prioridad })}
        ${campo({ id: 'diagnostico', label: 'Diagnóstico y trabajos necesarios', type: 'textarea', required: true, full: true, value: o.diagnostico || '', attrs: 'maxlength="1000"' })}
        ${campo({ id: 'comentarios', label: 'Comentarios adicionales', type: 'textarea', opcional: true, full: true, value: o.comentarios || '', attrs: 'maxlength="1000"' })}
      </div>
      <div class="btn-row"><a class="btn secondary" href="#/orden/${esc(o.folio)}">Ver orden completa</a><button class="btn" type="submit">Guardar diagnóstico</button></div>
    </form>`;
  const f = det.querySelector('#f');
  f.addEventListener('submit', async e => {
    e.preventDefault(); limpiarErrores(f);
    await enviando(f.querySelector('[type=submit]'), 'Guardando…', async () => {
      try {
        await api(`/ordenes/${encodeURIComponent(o.folio)}/diagnostico`, { method: 'PUT', body: valores(f) });
        toast(`Diagnóstico de ${o.folio} guardado.`);
      } catch (err) { mostrarErrores(f, err.message, err.campos); }
    });
  });
}
