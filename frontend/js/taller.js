// Nombre del taller (variable TALLER_NOMBRE del servidor) para las páginas públicas.
// Cualquier elemento con la clase "taller-nombre" o el id "taller-nombre" lo recibe;
// data-sufijo agrega texto después del nombre (por ejemplo " · Portal del cliente").
export async function ponerNombreTaller() {
  try {
    const r = await fetch('/api/version', { headers: { Accept: 'application/json' } });
    const { taller } = await r.json();
    if (!taller) return null;
    document.querySelectorAll('.taller-nombre, #taller-nombre').forEach(e => { e.textContent = taller + (e.dataset.sufijo || ''); });
    return taller;
  } catch { return null; }
}
