// Portal público del cliente: muestra el avance sin datos personales (requiere folio y código de consulta).
// El enlace que envía el taller trae los datos después de # (portal#f=OS-001&c=AB12CD34): esa parte nunca llega al servidor.
import { api } from './api.js';
import { esc, fechaHora, badge, mostrarErrores, limpiarErrores, enviando, valores } from './ui.js';
import { ponerNombreTaller } from './taller.js';

ponerNombreTaller();

const ETAPAS = [['Recibida', 'Recepción'], ['Espera de autorización', 'Diagnóstico y presupuesto'], ['En reparación', 'En reparación'], ['Esperando piezas', 'Esperando piezas'], ['Terminada', 'Terminado']];
const f = document.getElementById('f');
const res = document.getElementById('res');

f.addEventListener('submit', async e => {
  e.preventDefault(); limpiarErrores(f); res.innerHTML = '';
  await enviando(f.querySelector('[type=submit]'), 'Consultando…', async () => {
    try {
      const v = valores(f);
      const o = await api(`/portal?folio=${encodeURIComponent(v.folio)}&codigo=${encodeURIComponent(v.codigo)}`);
      const k = ETAPAS.findIndex(([e]) => e === o.estado);
      res.innerHTML = `<section class="result" aria-labelledby="r-t">
        <h2 id="r-t">${esc(o.vehiculo)} · Orden ${esc(o.folio)}</h2>
        <p>${o.placas ? 'Placas ' + esc(o.placas) : 'Sin placas'} · Estado: ${badge(o.estado)}</p>
        <ol class="steps" aria-label="Avance de la reparación">${ETAPAS.map(([, t], i) =>
          `<li class="${i < k ? 'done' : ''}" ${i === k ? 'aria-current="step"' : ''}>${t}${i < k ? '<span class="sr-only"> (completado)</span>' : i === k ? '<span class="sr-only"> (etapa actual)</span>' : ''}</li>`).join('')}</ol>
        <p><b>Última actualización:</b> ${fechaHora(o.actualizado)}</p>
        <p><b>Información del taller:</b> ${esc(o.mensaje)}</p>
      </section>`;
      res.querySelector('h2').tabIndex = -1; res.querySelector('h2').focus();
    } catch (err) {
      if (err.status === 404) {
        res.innerHTML = `<div class="err-summary" role="alert"><h2>No se encontró la orden</h2><p>${esc(err.message)}</p></div>`;
      } else mostrarErrores(f, err.message, err.campos);
    }
  });
});

// Enlace directo desde el comprobante o WhatsApp: llena el formulario, consulta y limpia la dirección.
const enlace = new URLSearchParams(location.hash.slice(1));
if (enlace.get('f') && enlace.get('c')) {
  f.folio.value = enlace.get('f').slice(0, 12);
  f.codigo.value = enlace.get('c').slice(0, 9);
  history.replaceState(null, '', location.pathname);
  f.requestSubmit();
}
