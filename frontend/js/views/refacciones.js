// Vista 6 · Refacciones: existencias, precios, aviso de existencia baja y alta de piezas (encargado).
import { api } from '../api.js';
import { esc, dinero, campo, mostrarErrores, limpiarErrores, enviando, valores, toast, debounce, plural } from '../ui.js';

export async function render(el, _p, ctx) {
  const esAdmin = ctx.usuario.rol === 'admin';
  el.innerHTML = `
    <div class="head"><div><h1>Refacciones</h1><p class="lead">Controla las piezas y sus existencias.</p></div>
      ${esAdmin ? '<button class="btn" id="toggle" aria-expanded="false" aria-controls="f-nueva">Agregar refacción</button>' : ''}</div>
    ${esAdmin ? `<form class="card mb" id="f-nueva" hidden novalidate aria-labelledby="fn-t">
      <h2 id="fn-t">Nueva refacción</h2>
      <div class="form-grid">
        ${campo({ id: 'descripcion', label: 'Descripción', required: true, hint: 'Ejemplo: Amortiguador delantero', attrs: 'maxlength="100"' })}
        ${campo({ id: 'precio', label: 'Precio en pesos (MXN)', required: true, attrs: 'inputmode="decimal" maxlength="10"' })}
        ${campo({ id: 'existencia', label: 'Existencia inicial', required: true, attrs: 'inputmode="numeric" maxlength="5"' })}
      </div>
      <div class="btn-row"><button type="button" class="btn secondary" id="cancelar">Cancelar</button><button class="btn" type="submit">Guardar refacción</button></div>
    </form>` : ''}
    <section class="card">
      <div class="search-row">${campo({ id: 'q', label: 'Buscar refacción', type: 'search', hint: 'Código o descripción', attrs: 'autocomplete="off"' })}</div>
      <p class="status-line" id="st" role="status" aria-live="polite"></p>
      <div class="table-wrap"><table class="stack">
        <caption class="sr-only">Inventario de refacciones</caption>
        <thead><tr><th scope="col">Código</th><th scope="col">Descripción</th><th scope="col">Existencia</th><th scope="col" class="num">Precio</th><th scope="col">Ajustar existencia</th></tr></thead>
        <tbody id="tb"></tbody>
      </table></div>
    </section>`;
  const tb = el.querySelector('#tb'), q = el.querySelector('#q'), st = el.querySelector('#st');

  const fila = r => `<tr data-cod="${esc(r.codigo)}">
    <td data-label="Código">${esc(r.codigo)}</td>
    <td data-label="Descripción">${esc(r.descripcion)}</td>
    <td data-label="Existencia" class="ex">${r.existencia <= r.minimo ? `<span class="badge b-low">${r.existencia} · baja</span>` : r.existencia}</td>
    <td data-label="Precio" class="num">${dinero(r.precio_centavos)}</td>
    <td data-label="Ajustar"><span class="stock">
      <button class="btn secondary small icon-btn" data-d="-1" aria-label="Restar una pieza de ${esc(r.descripcion)}" ${r.existencia === 0 ? 'disabled' : ''}>−</button>
      <button class="btn secondary small icon-btn" data-d="1" aria-label="Sumar una pieza de ${esc(r.descripcion)}">+</button></span></td></tr>`;

  async function cargar() {
    const rows = await api('/refacciones?q=' + encodeURIComponent(q.value.trim()));
    const vacio = !rows.length && !q.value.trim();
    tb.innerHTML = rows.length ? rows.map(fila).join('')
      : vacio ? `<tr><td colspan="5" class="empty"><strong>Aún no hay refacciones registradas</strong>${esAdmin ? 'Usa «Agregar refacción» para registrar las piezas que tienes en el taller.' : 'El encargado las registra.'}</td></tr>`
      : `<tr><td colspan="5" class="empty"><strong>No se encontró la refacción</strong>Revisa el código o la descripción.</td></tr>`;
    st.textContent = rows.length ? `${plural(rows.length, 'refacción', 'refacciones')}. ${rows.filter(r => r.existencia <= r.minimo).length} con existencia baja.` : vacio ? 'Aún no hay refacciones registradas.' : 'No se encontró la refacción.';
  }
  q.addEventListener('input', debounce(cargar, 300));

  tb.addEventListener('click', async e => {
    const b = e.target.closest('button[data-d]'); if (!b) return;
    const tr = b.closest('tr'); const cod = tr.dataset.cod;
    try {
      const r = await api(`/refacciones/${cod}/existencia`, { method: 'PATCH', body: { delta: Number(b.dataset.d) } });
      const desc = tr.children[1].textContent;
      await cargar();
      st.textContent = `${desc}: ${plural(r.existencia, 'pieza', 'piezas')} en existencia.`;
      tb.querySelector(`tr[data-cod="${cod}"] button[data-d="${b.dataset.d}"]`)?.focus();
    } catch (err) { toast(err.message, { error: true }); }
  });

  if (esAdmin) {
    const f = el.querySelector('#f-nueva'), t = el.querySelector('#toggle');
    const abrir = v => { f.hidden = !v; t.setAttribute('aria-expanded', String(v)); if (v) f.querySelector('input').focus(); else { f.reset(); limpiarErrores(f); t.focus(); } };
    t.addEventListener('click', () => abrir(f.hidden));
    el.querySelector('#cancelar').addEventListener('click', () => abrir(false));
    f.addEventListener('submit', async e => {
      e.preventDefault(); limpiarErrores(f);
      await enviando(f.querySelector('[type=submit]'), 'Guardando…', async () => {
        try {
          const v = valores(f);
          const r = await api('/refacciones', { method: 'POST', body: { ...v, existencia: v.existencia === '' ? NaN : Number(v.existencia) } });
          toast(`Refacción ${r.codigo} agregada.`); abrir(false); await cargar();
        } catch (err) { mostrarErrores(f, err.message, err.campos); }
      });
    });
  }
  await cargar();
}
