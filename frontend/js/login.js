// Inicio de sesión del personal del taller.
import { api } from './api.js';
import { mostrarErrores, limpiarErrores, enviando, valores } from './ui.js';
import { ponerNombreTaller } from './taller.js';

ponerNombreTaller();

const f = document.getElementById('f');
const aviso = document.getElementById('aviso');
if (new URLSearchParams(location.search).has('expirada')) {
  aviso.textContent = 'Tu sesión terminó. Vuelve a iniciar sesión para continuar.';
  aviso.hidden = false;
}
// Si ya hay sesión, entrar directo.
api('/auth/yo').then(r => { if (r.usuario) location.replace('/#/inicio'); }).catch(() => {});

document.getElementById('ver').addEventListener('change', e => {
  document.getElementById('password').type = e.target.checked ? 'text' : 'password';
});

f.addEventListener('submit', async e => {
  e.preventDefault(); limpiarErrores(f);
  await enviando(f.querySelector('[type=submit]'), 'Entrando…', async () => {
    try {
      await api('/auth/login', { method: 'POST', body: valores(f) });
      location.href = '/#/inicio';
    } catch (err) {
      mostrarErrores(f, err.message, err.campos);
    }
  });
});
document.getElementById('correo').focus();
