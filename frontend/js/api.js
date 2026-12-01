// Cliente de la API: agrega encabezados, convierte JSON y transforma errores en excepciones con mensaje.
export class ApiError extends Error {
  constructor(status, message, campos) { super(message); this.status = status; this.campos = campos || {}; }
}

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch('/api' + path, {
      method,
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'fetch', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/') && !location.pathname.startsWith('/login')) {
      location.href = '/login?expirada=1';
    }
    throw new ApiError(res.status, data.error || 'Ocurrió un error inesperado.', data.campos);
  }
  return data;
}
