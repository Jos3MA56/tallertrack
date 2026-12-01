// Vista 2 · Nueva orden: registra cliente, vehículo y motivo de ingreso; el servidor genera el folio.
import { api } from '../api.js';
import { campo, mostrarErrores, limpiarErrores, enviando, valores, toast } from '../ui.js';

export async function render(el, _p, ctx) {
  el.innerHTML = `
    <div class="head"><div><h1>Nueva orden de servicio</h1><p class="lead">Registra los datos del cliente, el vehículo y el motivo de ingreso.</p></div></div>
    <form class="card" id="f" novalidate>
      <p class="note mb">Usa solo datos ficticios en esta versión de demostración.</p>
      <fieldset class="plain"><legend><h2>Cliente</h2></legend>
        <div class="form-grid">
          ${campo({ id: 'nombre', label: 'Nombre completo', required: true, attrs: 'autocomplete="name" maxlength="100"' })}
          ${campo({ id: 'telefono', label: 'Teléfono', required: true, type: 'tel', hint: 'Ejemplo: 55 1234 5678', attrs: 'autocomplete="tel" inputmode="tel" maxlength="20"' })}
          ${campo({ id: 'correo', label: 'Correo electrónico', type: 'email', opcional: true, attrs: 'autocomplete="email" maxlength="120"' })}
        </div>
      </fieldset>
      <fieldset class="plain"><legend><h2>Vehículo</h2></legend>
        <div class="form-grid">
          ${campo({ id: 'modelo', label: 'Marca y modelo', required: true, hint: 'Ejemplo: Toyota Corolla', attrs: 'maxlength="80"' })}
          ${campo({ id: 'anio', label: 'Año', opcional: true, attrs: 'inputmode="numeric" maxlength="4"' })}
          <div class="field">
            ${campo({ id: 'placas', label: 'Placas', required: true, hint: 'Ejemplo: ABC-1234. Si ya están registradas, la orden se agrega a ese vehículo.', attrs: 'maxlength="10" autocapitalize="characters"' }).replace(/^<div class="field">|<\/div>$/g, '')}
            <label class="check"><input type="checkbox" id="sin_placas" name="sin_placas" aria-controls="placas identificacion"> El vehículo no tiene placas</label>
          </div>
          ${campo({ id: 'identificacion', label: 'Número de serie (NIV) o permiso provisional', opcional: true, hint: 'Obligatorio si el vehículo no tiene placas (en trámite, con permiso o extranjero).', attrs: 'maxlength="30" autocapitalize="characters"' })}
          ${campo({ id: 'motivo', label: 'Motivo de ingreso', required: true, type: 'textarea', full: true, hint: 'Describe el problema que reporta el cliente.', attrs: 'maxlength="500"' })}
        </div>
      </fieldset>
      <div class="btn-row"><a class="btn secondary" href="#/ordenes">Cancelar</a><button class="btn" type="submit">Guardar orden</button></div>
    </form>`;
  const f = el.querySelector('#f');
  // Sin placas: se desactiva el campo de placas y el número de serie pasa a ser obligatorio.
  const sin = f.querySelector('#sin_placas'), placas = f.querySelector('#placas'), ident = f.querySelector('#identificacion');
  const reqPlacas = f.querySelector('label[for="placas"] .req'), reqIdent = f.querySelector('label[for="identificacion"] .req');
  sin.addEventListener('change', () => {
    placas.disabled = sin.checked;
    if (sin.checked) placas.value = '';
    placas.setAttribute('aria-required', String(!sin.checked));
    ident.setAttribute('aria-required', String(sin.checked));
    reqPlacas.textContent = sin.checked ? '(no aplica)' : '(obligatorio)';
    reqIdent.textContent = sin.checked ? '(obligatorio)' : '(opcional)';
  });
  f.addEventListener('submit', async e => {
    e.preventDefault(); limpiarErrores(f);
    await enviando(f.querySelector('[type=submit]'), 'Guardando…', async () => {
      try {
        const r = await api('/ordenes', { method: 'POST', body: { ...valores(f), sin_placas: sin.checked } });
        toast(r.reutilizado ? `Orden ${r.folio} creada para un vehículo ya registrado.` : `Orden ${r.folio} creada. Queda en espera de autorización.`);
        ctx.ir('#/orden/' + r.folio);
      } catch (err) { mostrarErrores(f, err.message, err.campos); }
    });
  });
}
