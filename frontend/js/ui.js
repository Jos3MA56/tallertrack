// Utilidades de interfaz compartidas por todas las vistas.

// Escapa texto antes de insertarlo como HTML (evita inyección de código).
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Fechas: el servidor las envía en formato ISO con zona horaria (2026-11-28T15:30:00.000Z); se muestran en hora local.
const toDate = s => (/[TZ+]/.test(String(s)) ? new Date(s) : new Date(String(s).replace(' ', 'T') + 'Z'));
export const fecha = s => (s ? toDate(s).toLocaleDateString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—');
export const fechaHora = s => (s ? toDate(s).toLocaleString('es-MX', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
export const dinero = c => (c == null ? '—' : (c / 100).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' }));

const CLASES = { 'Recibida': 'b-rec', 'Espera de autorización': 'b-esp', 'En reparación': 'b-rep', 'Esperando piezas': 'b-pie', 'Terminada': 'b-ter' };
export const badge = e => `<span class="badge ${CLASES[e] || 'b-rec'}">${esc(e)}</span>`;
// Placas o, si el vehículo no tiene, la leyenda «Sin placas» con su número de serie o permiso.
export const placasTxt = (placas, ident) => (placas ? esc(placas) : `Sin placas${ident ? ' · ' + esc(ident) : ''}`);
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Avisos breves (se leen en lectores de pantalla gracias a aria-live).
export function toast(msg, { error = false } = {}) {
  const box = document.getElementById('toasts');
  const t = document.createElement('div');
  t.className = 'toast' + (error ? ' err' : '');
  t.textContent = msg;
  box.append(t);
  setTimeout(() => t.remove(), error ? 7000 : 4500);
}

// Diálogo de confirmación accesible (usa <dialog>, que atrapa el foco y se cierra con Esc).
export function confirmar(titulo, texto, ok = 'Confirmar') {
  const d = document.getElementById('confirm');
  d.querySelector('#confirm-t').textContent = titulo;
  d.querySelector('#confirm-d').textContent = texto;
  d.querySelector('#confirm-si').textContent = ok;
  return new Promise(resolve => {
    const fin = v => { d.close(); resolve(v); };
    d.querySelector('#confirm-si').onclick = () => fin(true);
    d.querySelector('#confirm-no').onclick = () => fin(false);
    d.oncancel = () => resolve(false);
    d.showModal();
    d.querySelector('#confirm-no').focus();
  });
}

// Genera el HTML de un campo de formulario con etiqueta, ayuda y espacio para el error.
export function campo({ id, label, type = 'text', required = false, hint = '', value = '', options = null, full = false, attrs = '', cls = '', opcional = false }) {
  const desc = hint ? `${id}-hint` : '';
  const req = required ? ' <span class="req">(obligatorio)</span>' : opcional ? ' <span class="req">(opcional)</span>' : '';
  const common = `id="${id}" name="${id}" ${required ? 'aria-required="true"' : ''} ${desc ? `aria-describedby="${desc}"` : ''} ${attrs}`;
  let control;
  if (options) control = `<select ${common}>${options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${String(v) === String(value) ? ' selected' : ''}>${esc(t)}</option>`; }).join('')}</select>`;
  else if (type === 'textarea') control = `<textarea ${common}>${esc(value)}</textarea>`;
  else control = `<input type="${type}" value="${esc(value)}" ${common}>`;
  return `<div class="field${full ? ' full' : ''}${cls ? ' ' + cls : ''}"><label for="${id}">${esc(label)}${req}</label>${hint ? `<span class="hint" id="${desc}">${esc(hint)}</span>` : ''}${control}</div>`;
}

// Muestra errores de validación: resumen arriba con enlaces y mensaje junto a cada campo.
export function mostrarErrores(form, mensaje, campos = {}) {
  limpiarErrores(form);
  const lista = Object.entries(campos).filter(([k]) => form.querySelector(`#${k}`));
  const box = document.createElement('div');
  box.className = 'err-summary'; box.setAttribute('role', 'alert'); box.tabIndex = -1;
  box.innerHTML = `<h2>${esc(mensaje)}</h2>${lista.length ? `<ul>${lista.map(([k, m]) => `<li><a href="#${k}" data-campo="${k}">${esc(m)}</a></li>`).join('')}</ul>` : ''}`;
  form.prepend(box);
  for (const [k, m] of lista) {
    const input = form.querySelector(`#${k}`);
    input.setAttribute('aria-invalid', 'true');
    const p = document.createElement('p'); p.className = 'err-msg'; p.id = `${k}-err`; p.textContent = m;
    input.after(p);
    input.setAttribute('aria-describedby', [input.getAttribute('aria-describedby'), p.id].filter(Boolean).join(' '));
  }
  box.addEventListener('click', e => { const a = e.target.closest('[data-campo]'); if (a) { e.preventDefault(); form.querySelector('#' + a.dataset.campo).focus(); } });
  box.focus();
}

export function limpiarErrores(form) {
  form.querySelectorAll('.err-summary, .err-msg').forEach(n => n.remove());
  form.querySelectorAll('[aria-invalid]').forEach(i => {
    i.removeAttribute('aria-invalid');
    const d = (i.getAttribute('aria-describedby') || '').split(' ').filter(x => x && !x.endsWith('-err')).join(' ');
    d ? i.setAttribute('aria-describedby', d) : i.removeAttribute('aria-describedby');
  });
}

// Bloquea el botón mientras se guarda, para evitar envíos dobles.
export async function enviando(boton, texto, fn) {
  const original = boton.textContent;
  boton.disabled = true; boton.textContent = texto;
  try { return await fn(); } finally { boton.disabled = false; boton.textContent = original; }
}

export const valores = form => Object.fromEntries(new FormData(form).entries());
export const debounce = (fn, ms = 300) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
