// Mi cuenta: datos de la sesión y cambio de contraseña (para cualquier rol).
import { api } from '../api.js';
import { esc, campo, mostrarErrores, limpiarErrores, enviando, valores, toast } from '../ui.js';

export async function render(el, _p, ctx) {
  const u = ctx.usuario;
  el.innerHTML = `
    <div class="head"><div><h1>Mi cuenta</h1><p class="lead">Tus datos de acceso al sistema.</p></div></div>
    <div class="cols-eq">
      <section class="card" aria-labelledby="dat-t">
        <h2 id="dat-t">Datos de la cuenta</h2>
        <dl class="datos">
          <dt>Nombre</dt><dd>${esc(u.nombre)}</dd>
          <dt>Correo</dt><dd>${esc(u.correo)}</dd>
          <dt>Rol</dt><dd>${esc(u.rolNombre)}</dd>
        </dl>
        <p class="lead mt">${u.rol === 'admin' ? 'Para cambiar el nombre, el correo o el rol de otras personas, usa <a href="#/usuarios">Usuarios</a>.' : 'Si necesitas cambiar tu nombre o correo, pídeselo al encargado del taller.'}</p>
      </section>
      <form class="card" id="f" novalidate aria-labelledby="pw-t">
        <h2 id="pw-t">Cambiar contraseña</h2>
        <div class="stack">
          ${campo({ id: 'actual', label: 'Contraseña actual', type: 'password', required: true, attrs: 'autocomplete="current-password" maxlength="128"' })}
          ${campo({ id: 'nueva', label: 'Contraseña nueva', type: 'password', required: true, hint: 'Al menos 8 caracteres. Usa una que no uses en otros sitios.', attrs: 'autocomplete="new-password" maxlength="128"' })}
          ${campo({ id: 'confirmar', label: 'Repite la contraseña nueva', type: 'password', required: true, attrs: 'autocomplete="new-password" maxlength="128"' })}
          <label class="check"><input type="checkbox" id="ver"> Mostrar contraseñas</label>
        </div>
        <p class="lead mt">Al cambiarla se cierra tu sesión en los demás dispositivos.</p>
        <div class="btn-row"><button class="btn" type="submit">Guardar contraseña</button></div>
      </form>
    </div>`;
  const f = el.querySelector('#f');
  el.querySelector('#ver').addEventListener('change', e => {
    f.querySelectorAll('input[type=password], input[data-pw]').forEach(i => { i.dataset.pw = '1'; i.type = e.target.checked ? 'text' : 'password'; });
  });
  f.addEventListener('submit', async e => {
    e.preventDefault(); limpiarErrores(f);
    await enviando(f.querySelector('[type=submit]'), 'Guardando…', async () => {
      try {
        await api('/cuenta/password', { method: 'POST', body: valores(f) });
        f.reset(); f.querySelectorAll('input[data-pw]').forEach(i => { i.type = 'password'; });
        toast('Contraseña actualizada.');
      } catch (err) { mostrarErrores(f, err.message, err.campos); }
    });
  });
}
