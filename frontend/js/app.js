// Aplicación del taller: verifica la sesión, navega entre vistas (rutas con #) y maneja el foco.
import { api } from './api.js';
import { toast, esc } from './ui.js';
import * as inicio from './views/inicio.js';
import * as ordenes from './views/ordenes.js';
import * as orden from './views/orden.js';
import * as nueva from './views/nueva.js';
import * as diagnostico from './views/diagnostico.js';
import * as presupuesto from './views/presupuesto.js';
import * as refacciones from './views/refacciones.js';
import * as clientes from './views/clientes.js';
import * as comprobante from './views/comprobante.js';
import * as cuenta from './views/cuenta.js';
import * as usuarios from './views/usuarios.js';

// ruta → [módulo, título, elemento del menú que se marca]
const RUTAS = {
  inicio: [inicio, 'Inicio', 'inicio'],
  ordenes: [ordenes, 'Órdenes de servicio', 'ordenes'],
  orden: [orden, 'Detalle de la orden', 'ordenes'],
  nueva: [nueva, 'Nueva orden de servicio', 'nueva'],
  diagnostico: [diagnostico, 'Diagnóstico', 'diagnostico'],
  presupuesto: [presupuesto, 'Presupuesto y autorización', 'presupuesto'],
  refacciones: [refacciones, 'Refacciones', 'refacciones'],
  clientes: [clientes, 'Clientes e historial', 'clientes'],
  comprobante: [comprobante, 'Comprobante para el cliente', 'ordenes'],
  cuenta: [cuenta, 'Mi cuenta', null],
  usuarios: [usuarios, 'Usuarios del taller', 'usuarios'],
};

const main = document.getElementById('contenido');
const ctx = { usuario: null, catalogos: null, taller: 'Taller mecánico', ir: h => { location.hash = h; } };
let primeraCarga = true;

// "#/orden/OS-001?x=1" → { nombre: 'orden', param: 'OS-001', query: URLSearchParams }
function leerRuta() {
  const [ruta, qs = ''] = location.hash.replace(/^#\/?/, '').split('?');
  const [nombre, ...resto] = ruta.split('/');
  return { nombre: RUTAS[nombre] ? nombre : 'inicio', param: decodeURIComponent(resto.join('/') || ''), query: new URLSearchParams(qs) };
}

async function mostrar() {
  const { nombre, param, query } = leerRuta();
  const [vista, titulo, menu] = RUTAS[nombre];
  if (nombre === 'usuarios' && ctx.usuario.rol !== 'admin') { location.replace('#/inicio'); return; }
  document.querySelectorAll('#nav a[data-route]').forEach(a => {
    a.dataset.route === menu ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  });
  cerrarMenu();
  document.title = `${titulo} · TallerTrack`;
  const mc = document.getElementById('mi-cuenta'); nombre === 'cuenta' ? mc.setAttribute('aria-current', 'page') : mc.removeAttribute('aria-current');
  document.getElementById('crumb').innerHTML = `<strong>${esc(titulo)}</strong>Sistema de gestión y seguimiento`;
  main.innerHTML = '<p class="loading">Cargando…</p>';
  try {
    await vista.render(main, { param, query }, ctx);
  } catch (e) {
    main.innerHTML = `<h1 tabindex="-1">No se pudo cargar</h1><p class="lead">${esc(e.message)}</p><p><a class="btn" href="#/inicio">Volver al inicio</a></p>`;
  }
  // Mover el foco al título de la vista para que lectores de pantalla y teclado empiecen ahí.
  const h1 = main.querySelector('h1');
  if (h1 && !primeraCarga) { h1.tabIndex = -1; h1.focus(); }
  if (!primeraCarga) window.scrollTo(0, 0);
  primeraCarga = false;
}

// Menú en celular
const menuBtn = document.getElementById('menu-btn');
const nav = document.getElementById('nav');
function cerrarMenu() { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }
menuBtn.addEventListener('click', () => {
  const abierto = nav.classList.toggle('open');
  menuBtn.setAttribute('aria-expanded', String(abierto));
  if (abierto) nav.querySelector('a').focus();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { cerrarMenu(); menuBtn.focus(); } });

document.getElementById('logout').addEventListener('click', async () => {
  await api('/auth/logout', { method: 'POST' }).catch(() => {});
  location.href = '/login';
});

// Inicio: comprobar sesión y cargar catálogos
(async () => {
  try {
    const [{ usuario }, catalogos, { version, taller }] = await Promise.all([api('/auth/yo'), api('/catalogos'), api('/version')]);
    if (!usuario) { location.replace('/login'); return; }
    Object.assign(ctx, { usuario, catalogos, taller: taller || ctx.taller });
    document.getElementById('taller-nombre').textContent = ctx.taller;
    // Opciones solo para el encargado
    if (usuario.rol === 'admin') document.querySelectorAll('[data-admin]').forEach(e => { e.hidden = false; });
    const who = document.getElementById('who');
    who.textContent = usuario.nombre;
    const rol = document.createElement('span'); rol.textContent = usuario.rolNombre; who.append(rol);
    document.getElementById('version').textContent = `TallerTrack v${version}`;
    window.addEventListener('hashchange', mostrar);
    mostrar();
  } catch (e) {
    main.innerHTML = `<h1>Sin conexión</h1><p class="lead">${esc(e.message)}</p>`;
    toast(e.message, { error: true });
  }
})();
