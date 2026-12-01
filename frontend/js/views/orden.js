// Detalle de una orden: reúne cliente, vehículo, diagnóstico, presupuesto, estado e historial.
// Es la pantalla central del flujo del taller (localizar orden → presupuesto → estado).
import { api } from '../api.js';
import { esc, badge, fecha, fechaHora, dinero, campo, mostrarErrores, limpiarErrores, enviando, toast, confirmar, placasTxt } from '../ui.js';

const ETAPAS = ['Recibida', 'Espera de autorización', 'En reparación', 'Esperando piezas', 'Terminada'];

export function etapas(estado) {
  const k = ETAPAS.indexOf(estado);
  return `<ol class="steps" aria-label="Avance de la reparación">${ETAPAS.map((e, i) =>
    `<li class="${i < k ? 'done' : ''}" ${i === k ? 'aria-current="step"' : ''}>${esc(e)}${i < k ? '<span class="sr-only"> (completado)</span>' : i === k ? '<span class="sr-only"> (etapa actual)</span>' : ''}</li>`).join('')}</ol>`;
}

export async function render(el, { param }, ctx) {
  const o = await api('/ordenes/' + encodeURIComponent(param));
  const esAdmin = ctx.usuario.rol === 'admin';
  const aut = ctx.catalogos.autorizacion[o.autorizacion];
  el.innerHTML = `
    <p><a href="#/ordenes">← Volver a órdenes</a></p>
    <div class="head"><div><h1>Orden ${esc(o.folio)} ${badge(o.estado)}</h1>
      <p class="lead">${esc(o.cliente)} · ${esc(o.vehiculo)} · <span class="nowrap">${o.placas ? 'Placas ' + esc(o.placas) : 'Sin placas'}</span></p></div></div>
    <div class="cols">
      <div class="stack">
        <section class="card" aria-labelledby="pres-t">
          <h2 id="pres-t">Diagnóstico y presupuesto</h2>
          <dl class="datos">
            <dt>Falla</dt><dd>${esc(o.falla || 'Sin registrar')}</dd>
            <dt>Prioridad</dt><dd>${esc(o.prioridad)}</dd>
            <dt>Diagnóstico</dt><dd>${esc(o.diagnostico || 'Pendiente de diagnóstico')}</dd>
            <dt>Concepto</dt><dd>${esc(o.concepto || 'Sin presupuesto')}</dd>
            <dt>Total estimado</dt><dd><span class="big-money">${dinero(o.total_centavos)}</span></dd>
            <dt>Autorización</dt><dd>${esc(aut)}</dd>
          </dl>
          <div class="btn-row">
            <a class="btn secondary" href="#/diagnostico/${esc(o.folio)}">Editar diagnóstico</a>
            ${esAdmin ? `<a class="btn secondary" href="#/presupuesto/${esc(o.folio)}">Editar presupuesto</a>` : ''}
          </div>
        </section>
        <section class="card" aria-labelledby="est-t">
          <h2 id="est-t">Estado de la reparación</h2>
          <p>Estado actual: ${badge(o.estado)} · Última actualización: ${fechaHora(o.actualizado)}</p>
          ${etapas(o.estado)}
          <form id="f-estado" novalidate>
            <div class="form-grid">
              ${campo({ id: 'estado', label: 'Cambiar estado a', options: ctx.catalogos.estados, value: o.estado })}
              ${campo({ id: 'nota', label: 'Nota para el historial', opcional: true, attrs: 'maxlength="300"' })}
            </div>
            ${o.autorizacion !== 'autoriza' ? '<p class="note mt">Esta orden aún no tiene autorización del cliente: no puede pasar a reparación.</p>' : ''}
            <div class="btn-row"><button class="btn" type="submit">Guardar estado</button></div>
          </form>
        </section>
      </div>
      <div class="stack">
        <section class="card" aria-labelledby="cli-t">
          <h2 id="cli-t">Cliente y vehículo</h2>
          <dl class="datos">
            <dt>Cliente</dt><dd>${esc(o.cliente)}</dd>
            <dt>Teléfono</dt><dd>${esc(o.telefono)}</dd>
            <dt>Correo</dt><dd>${esc(o.correo || '—')}</dd>
            <dt>Vehículo</dt><dd>${esc(o.vehiculo)}${o.anio ? ' ' + esc(o.anio) : ''}</dd>
            <dt>Placas</dt><dd>${o.placas ? esc(o.placas) : 'Sin placas'}</dd>
            ${o.identificacion ? `<dt>No. de serie o permiso</dt><dd>${esc(o.identificacion)}</dd>` : ''}
            <dt>Ingreso</dt><dd>${fecha(o.fecha_ingreso)}</dd>
            <dt>Motivo</dt><dd>${esc(o.motivo)}</dd>
          </dl>
          <p class="mt"><a href="#/clientes/${o.cliente_id}">Ver historial del cliente</a></p>
        </section>
        <section class="card" aria-labelledby="cod-t">
          <h2 id="cod-t">Código de consulta para el cliente</h2>
          <p class="codigo" id="codigo">${esc(o.codigo_consulta)}</p>
          <p class="lead">Entrégalo al cliente junto con el folio <b>${esc(o.folio)}</b> para que consulte el avance en el portal. No lo compartas con otras personas.</p>
          <div class="btn-row"><a class="btn" href="#/comprobante/${esc(o.folio)}">Comprobante para el cliente</a>${esAdmin ? '<button class="btn secondary small" id="nuevo-codigo">Generar código nuevo</button>' : ''}</div>
        </section>
        <section class="card" aria-labelledby="his-t">
          <h2 id="his-t">Historial de estados</h2>
          <ol class="timeline">${o.historial.map(h => `<li><b>${esc(h.estado)}</b><small>${fechaHora(h.fecha)}${h.usuario ? ' · ' + esc(h.usuario) : ''}${h.nota ? ' · ' + esc(h.nota) : ''}</small></li>`).join('')}</ol>
        </section>
      </div>
    </div>`;

  el.querySelector('#nuevo-codigo')?.addEventListener('click', async () => {
    const ok = await confirmar('¿Generar un código nuevo?', 'El código actual dejará de funcionar en el portal. Úsalo si el cliente lo perdió o se compartió por error.', 'Sí, generar');
    if (!ok) return;
    try {
      const r = await api(`/ordenes/${encodeURIComponent(o.folio)}/codigo`, { method: 'POST' });
      el.querySelector('#codigo').textContent = r.codigo_consulta;
      toast(`Nuevo código de consulta para ${o.folio}: ${r.codigo_consulta}`);
      el.querySelector('#nuevo-codigo').focus();
    } catch (err) { toast(err.message, { error: true }); }
  });

  const f = el.querySelector('#f-estado');
  f.addEventListener('submit', async e => {
    e.preventDefault(); limpiarErrores(f);
    await enviando(f.querySelector('[type=submit]'), 'Guardando…', async () => {
      try {
        await api(`/ordenes/${encodeURIComponent(o.folio)}/estado`, { method: 'PUT', body: { estado: f.estado.value, nota: f.nota.value } });
        toast(`Estado de ${o.folio} actualizado a «${f.estado.value}».`);
        await render(el, { param: o.folio }, ctx);
        el.querySelector('h1').focus();
      } catch (err) { mostrarErrores(f, err.message, err.campos); }
    });
  });
}
