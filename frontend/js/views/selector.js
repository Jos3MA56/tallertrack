// Selector de orden compartido por Diagnóstico y Presupuesto.
import { api } from '../api.js';
import { esc, badge, placasTxt } from '../ui.js';

export async function selectorOrden(el, folioActual, ruta) {
  const lista = await api('/ordenes');
  const folio = lista.some(o => o.folio === folioActual) ? folioActual : (lista[0]?.folio || '');
  el.innerHTML = `<div class="field"><label for="sel-orden">Orden</label>
    <select id="sel-orden">${lista.map(o => `<option value="${esc(o.folio)}"${o.folio === folio ? ' selected' : ''}>${esc(o.folio)} · ${esc(o.cliente)} · ${esc(o.vehiculo)} (${esc(o.estado)})</option>`).join('')}</select></div>`;
  el.querySelector('#sel-orden').addEventListener('change', e => { location.hash = `#/${ruta}/${e.target.value}`; });
  return folio;
}

export const resumenOrden = o => `<p class="note mt mb">Orden <b>${esc(o.folio)}</b> · ${esc(o.cliente)} · ${esc(o.vehiculo)} · ${placasTxt(o.placas, o.identificacion)} · ${badge(o.estado)}</p>`;
