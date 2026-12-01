// Comprobante para el cliente: se imprime o se envía por WhatsApp al recibir el vehículo.
// Lleva el folio, el código de consulta y el enlace directo al portal.
import { api } from '../api.js';
import { esc, fecha, toast } from '../ui.js';

// Teléfono mexicano de 10 dígitos → 52XXXXXXXXXX para wa.me; si no se reconoce, solo se ofrece copiar.
const telWhatsApp = t => { const d = String(t || '').replace(/\D/g, ''); return d.length === 10 ? '52' + d : (d.length === 12 && d.startsWith('52') ? d : null); };

export async function render(el, { param }, ctx) {
  const o = await api('/ordenes/' + encodeURIComponent(param));
  const portal = `${location.origin}/portal`;
  const enlace = `${portal}#f=${encodeURIComponent(o.folio)}&c=${encodeURIComponent(o.codigo_consulta.replace(/-/g, ''))}`;
  const ident = o.placas ? `Placas ${o.placas}` : `Sin placas${o.identificacion ? ' · Serie/permiso ' + o.identificacion : ''}`;
  const mensaje = `Hola ${o.cliente}, recibimos tu ${o.vehiculo} en ${ctx.taller}.\n`
    + `Folio: ${o.folio}\nCódigo de consulta: ${o.codigo_consulta}\n`
    + `Consulta el avance aquí: ${enlace}\n`
    + `Por seguridad, no compartas este código.`;
  const tel = telWhatsApp(o.telefono);

  el.innerHTML = `
    <p class="no-print"><a href="#/orden/${esc(o.folio)}">← Volver a la orden ${esc(o.folio)}</a></p>
    <div class="head no-print"><div><h1>Comprobante para el cliente</h1>
      <p class="lead">Imprímelo o envíaselo por WhatsApp. Con el folio y el código, el cliente consulta el avance sin llamar al taller.</p></div></div>
    <div class="btn-row no-print mb">
      <button class="btn" id="imprimir">Imprimir comprobante</button>
      ${tel ? `<a class="btn secondary" id="wa" href="https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}" target="_blank" rel="noopener">Enviar por WhatsApp<span class="sr-only"> (se abre WhatsApp)</span></a>` : ''}
      <button class="btn secondary" id="copiar">Copiar mensaje</button>
    </div>
    <article class="card comprobante" aria-labelledby="cmp-t">
      <div class="enc">
        <div><h2 id="cmp-t">${esc(ctx.taller)}</h2><p class="lead">Comprobante de recepción del vehículo</p></div>
        <div class="folio">${esc(o.folio)}</div>
      </div>
      <dl class="datos">
        <dt>Fecha de ingreso</dt><dd>${fecha(o.fecha_ingreso)}</dd>
        <dt>Cliente</dt><dd>${esc(o.cliente)}</dd>
        <dt>Vehículo</dt><dd>${esc(o.vehiculo)}${o.anio ? ' ' + esc(o.anio) : ''}</dd>
        <dt>Identificación</dt><dd>${esc(ident)}</dd>
        <dt>Motivo de ingreso</dt><dd>${esc(o.motivo)}</dd>
      </dl>
      <div class="acceso">
        <p><b>Consulta el avance de tu reparación</b></p>
        <p class="url">${esc(portal)}</p>
        <p>Folio: <b>${esc(o.folio)}</b> · Código de consulta:</p>
        <p class="codigo">${esc(o.codigo_consulta)}</p>
        <p class="lead">Guarda este comprobante. No compartas el código: con él se puede ver el avance de tu vehículo.</p>
      </div>
      <p class="lead mt">El taller no iniciará la reparación sin tu autorización del presupuesto. Aviso de privacidad: ${esc(location.origin)}/privacidad</p>
    </article>
    <section class="card no-print mt" aria-labelledby="msg-t">
      <h2 id="msg-t">Mensaje para el cliente</h2>
      <label for="mensaje" class="sr-only">Mensaje para el cliente</label>
      <textarea id="mensaje" class="mensaje-wa" readonly>${esc(mensaje)}</textarea>
      ${tel ? '' : '<p class="note mt">El teléfono del cliente no tiene 10 dígitos, así que no se puede abrir WhatsApp directamente. Copia el mensaje y envíalo tú.</p>'}
    </section>`;

  el.querySelector('#imprimir').addEventListener('click', () => window.print());
  el.querySelector('#copiar').addEventListener('click', async () => {
    const ta = el.querySelector('#mensaje');
    try { await navigator.clipboard.writeText(mensaje); toast('Mensaje copiado. Pégalo en WhatsApp o SMS.'); }
    catch { ta.focus(); ta.select(); toast('Selecciona el texto y cópialo con Ctrl + C.'); }
  });
}
