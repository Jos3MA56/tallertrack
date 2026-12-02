import { api } from '../api.js';
import { esc, plural, toast } from '../ui.js';

export function configurarImportacion(el, actualizar) {
  const abrir = el.querySelector('#abrir-importacion');
  const dialogo = el.querySelector('#importar-ordenes');
  const archivo = dialogo.querySelector('#archivo-ordenes');
  const mensaje = dialogo.querySelector('#importacion-mensaje');
  const lista = dialogo.querySelector('#importacion-filas');
  const confirmar = dialogo.querySelector('#confirmar-importacion');
  const cerrar = dialogo.querySelector('#cerrar-importacion');
  let ordenes = null;
  let ocupado = false;

  function mostrar(filas) {
    const nuevas = filas.filter(fila => !fila.folio && !fila.errores.length).length;
    const duplicadas = filas.filter(fila => fila.folio).length;
    const conErrores = filas.filter(fila => fila.errores.length).length;
    mensaje.textContent = `${nuevas} por importar, ${duplicadas} ya importadas y ${conErrores} con errores.`;
    lista.innerHTML = filas.map(fila => {
      const detalle = fila.errores.join(' ') || (fila.folio ? `Ya importada como ${fila.folio}.` : [fila.cliente, fila.vehiculo, fila.estado, fila.tipoDato].filter(Boolean).join(' · '));
      return `<li><strong>Fila ${fila.fila}${fila.idOrigen ? ' · ' + esc(fila.idOrigen) : ''}</strong><br>${esc(detalle)}</li>`;
    }).join('');
    confirmar.disabled = conErrores > 0 || nuevas === 0;
  }

  function bloquear(valor) {
    ocupado = valor;
    archivo.disabled = valor;
    cerrar.disabled = valor;
    confirmar.disabled = true;
  }

  abrir.addEventListener('click', () => {
    archivo.value = '';
    mensaje.textContent = '';
    lista.replaceChildren();
    confirmar.disabled = true;
    ordenes = null;
    dialogo.showModal();
  });
  cerrar.addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('cancel', e => { if (ocupado) e.preventDefault(); });

  archivo.addEventListener('change', async () => {
    ordenes = null;
    lista.replaceChildren();
    confirmar.disabled = true;
    const file = archivo.files[0];
    if (!file) {
      mensaje.textContent = '';
      return;
    }
    bloquear(true);
    mensaje.textContent = 'Revisando el archivo…';
    try {
      if (file.size > 128 * 1024) throw new Error('El archivo debe pesar como máximo 128 KB.');
      const contenido = JSON.parse(await file.text());
      const lote = Array.isArray(contenido) ? contenido : contenido?.ordenes;
      if (!Array.isArray(lote)) throw new Error('El archivo debe incluir un arreglo de órdenes. Consulta la plantilla.');
      const { filas } = await api('/ordenes/importar', { method: 'POST', body: { ordenes: lote } });
      ordenes = lote;
      mostrar(filas);
    } catch (err) {
      mensaje.textContent = err instanceof SyntaxError ? 'El archivo no contiene JSON válido.' : err.message;
    } finally {
      ocupado = false;
      archivo.disabled = false;
      cerrar.disabled = false;
    }
  });

  confirmar.addEventListener('click', async () => {
    bloquear(true);
    mensaje.textContent = 'Guardando las órdenes…';
    try {
      const resultado = await api('/ordenes/importar', { method: 'POST', body: { ordenes, confirmar: true } });
      dialogo.close();
      toast(`${plural(resultado.importadas, 'orden importada', 'órdenes importadas')}.`);
    } catch (err) {
      if (err.campos?.filas) mostrar(err.campos.filas);
      else {
        mensaje.textContent = err.message;
        // El mismo archivo se puede volver a revisar o enviar si falló la conexión.
        confirmar.disabled = false;
      }
      return;
    } finally {
      ocupado = false;
      archivo.disabled = false;
      cerrar.disabled = false;
    }
    await actualizar().catch(err => toast(err.message, { error: true }));
  });
}
