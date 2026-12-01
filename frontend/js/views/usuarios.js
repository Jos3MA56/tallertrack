// Usuarios del taller (solo encargado): dar de alta al personal, activar o desactivar cuentas,
// cambiar el rol y asignar una contraseña temporal si alguien la olvidó.
import { api } from '../api.js';
import { esc, campo, mostrarErrores, limpiarErrores, enviando, valores, toast, confirmar, fecha, plural } from '../ui.js';

// 10 caracteres al azar, sin letras que se confunden (0/O, 1/l/I).
const ALFABETO = 'abcdefghjkmnpqrstuvwxyz23456789';
const contrasenaTemporal = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), n => ALFABETO[n % ALFABETO.length]).join('');

export async function render(el, _p, ctx) {
  el.innerHTML = `
    <div class="head"><div><h1>Usuarios del taller</h1><p class="lead">Cada persona entra con su propia cuenta. El encargado autoriza presupuestos; el mecánico registra diagnósticos y estados.</p></div>
      <button class="btn" id="toggle" aria-expanded="false" aria-controls="f-nuevo">Agregar usuario</button></div>
    <form class="card mb" id="f-nuevo" hidden novalidate aria-labelledby="fn-t">
      <h2 id="fn-t">Nuevo usuario</h2>
      <div class="form-grid">
        ${campo({ id: 'nombre', label: 'Nombre', required: true, attrs: 'maxlength="80" autocomplete="off"' })}
        ${campo({ id: 'correo', label: 'Correo para iniciar sesión', type: 'email', required: true, hint: 'Puede ser cualquier correo que la persona recuerde.', attrs: 'maxlength="120" autocomplete="off"' })}
        ${campo({ id: 'rol', label: 'Rol', required: true, options: [['mecanico', 'Mecánico'], ['admin', 'Encargado']] })}
        ${campo({ id: 'password', label: 'Contraseña temporal', type: 'text', required: true, hint: 'Al menos 8 caracteres. Entrégasela en persona; podrá cambiarla en "Mi cuenta".', attrs: 'maxlength="128" autocomplete="off" spellcheck="false"' })}
      </div>
      <div class="btn-row"><button type="button" class="btn secondary" id="cancelar">Cancelar</button><button class="btn" type="submit">Crear usuario</button></div>
    </form>
    <section class="card">
      <p class="status-line" id="st" role="status" aria-live="polite"></p>
      <div class="table-wrap"><table class="stack">
        <caption class="sr-only">Cuentas del personal</caption>
        <thead><tr><th scope="col">Nombre</th><th scope="col">Correo</th><th scope="col">Rol</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr></thead>
        <tbody id="tb"></tbody>
      </table></div>
    </section>`;
  const tb = el.querySelector('#tb'), st = el.querySelector('#st');

  const fila = u => {
    const yo = u.id === ctx.usuario.id;
    return `<tr data-id="${u.id}">
      <td data-label="Nombre"><b>${esc(u.nombre)}</b>${yo ? ' <small>(tú)</small>' : ''}<small>Alta: ${fecha(u.creado)}</small></td>
      <td data-label="Correo">${esc(u.correo)}</td>
      <td data-label="Rol">${esc(u.rolNombre)}</td>
      <td data-label="Estado">${u.activo ? '<span class="badge b-ok">Activo</span>' : '<span class="badge b-off">Desactivado</span>'}</td>
      <td data-label="Acciones">${yo ? '<a href="#/cuenta">Cambiar mi contraseña</a>' : `<span class="acciones">
        <button class="btn secondary small" data-acc="password" aria-label="Nueva contraseña para ${esc(u.nombre)}">Nueva contraseña</button>
        <button class="btn secondary small" data-acc="rol" aria-label="Hacer ${u.rol === 'admin' ? 'mecánico' : 'encargado'} a ${esc(u.nombre)}">Hacer ${u.rol === 'admin' ? 'mecánico' : 'encargado'}</button>
        <button class="btn ${u.activo ? 'danger' : 'secondary'} small" data-acc="activo" aria-label="${u.activo ? 'Desactivar' : 'Activar'} a ${esc(u.nombre)}">${u.activo ? 'Desactivar' : 'Activar'}</button></span>`}</td></tr>`;
  };

  let usuarios = [];
  async function cargar() {
    usuarios = await api('/usuarios');
    tb.innerHTML = usuarios.map(fila).join('');
    st.textContent = `${plural(usuarios.filter(u => u.activo).length, 'cuenta activa', 'cuentas activas')}.`;
  }

  tb.addEventListener('click', async e => {
    const b = e.target.closest('button[data-acc]'); if (!b) return;
    const u = usuarios.find(x => x.id === Number(b.closest('tr').dataset.id)); if (!u) return;
    try {
      if (b.dataset.acc === 'activo') {
        if (u.activo && !await confirmar(`¿Desactivar a ${u.nombre}?`, 'Ya no podrá iniciar sesión y se cerrarán sus sesiones abiertas. Su historial se conserva y puedes volver a activarla.', 'Sí, desactivar')) return;
        await api(`/usuarios/${u.id}`, { method: 'PATCH', body: { activo: !u.activo } });
        toast(u.activo ? `Cuenta de ${u.nombre} desactivada.` : `Cuenta de ${u.nombre} activada.`);
      } else if (b.dataset.acc === 'rol') {
        const nuevo = u.rol === 'admin' ? 'mecanico' : 'admin';
        if (!await confirmar(`¿Cambiar el rol de ${u.nombre}?`, nuevo === 'admin' ? 'Podrá autorizar presupuestos, administrar refacciones y usuarios.' : 'Dejará de autorizar presupuestos y de administrar usuarios.', 'Sí, cambiar')) return;
        await api(`/usuarios/${u.id}`, { method: 'PATCH', body: { rol: nuevo } });
        toast(`${u.nombre} ahora es ${nuevo === 'admin' ? 'encargado' : 'mecánico'}.`);
      } else if (b.dataset.acc === 'password') {
        const temporal = contrasenaTemporal();
        if (!await confirmar(`¿Asignar una contraseña nueva a ${u.nombre}?`, `La contraseña temporal será: ${temporal}  · Anótala y entrégasela en persona. Se cerrarán sus sesiones abiertas.`, 'Sí, asignar')) return;
        await api(`/usuarios/${u.id}`, { method: 'PATCH', body: { password: temporal } });
        toast(`Contraseña temporal de ${u.nombre}: ${temporal}`);
      }
      await cargar();
      tb.querySelector(`tr[data-id="${u.id}"] button[data-acc="${b.dataset.acc}"]`)?.focus();
    } catch (err) { toast(err.message, { error: true }); }
  });

  const f = el.querySelector('#f-nuevo'), t = el.querySelector('#toggle');
  const abrir = v => { f.hidden = !v; t.setAttribute('aria-expanded', String(v)); if (v) f.querySelector('input').focus(); else { f.reset(); limpiarErrores(f); t.focus(); } };
  t.addEventListener('click', () => abrir(f.hidden));
  el.querySelector('#cancelar').addEventListener('click', () => abrir(false));
  f.addEventListener('submit', async e => {
    e.preventDefault(); limpiarErrores(f);
    await enviando(f.querySelector('[type=submit]'), 'Creando…', async () => {
      try {
        const u = await api('/usuarios', { method: 'POST', body: valores(f) });
        toast(`Usuario ${u.nombre} creado. Entra con ${u.correo}.`); abrir(false); await cargar();
      } catch (err) { mostrarErrores(f, err.message, err.campos); }
    });
  });
  await cargar();
}
