// Código de consulta para el portal del cliente.
// 8 caracteres al azar (sin 0/O ni 1/I/L para evitar confusiones): 31^8 ≈ 850 mil millones de combinaciones.
import crypto from 'node:crypto';

const ALFABETO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function nuevoCodigo() {
  let c = '';
  for (let i = 0; i < 8; i++) c += ALFABETO[crypto.randomInt(ALFABETO.length)];
  return c;
}

// Acepta "k7m2-qp4x", "K7M2 QP4X", etc.
export const normCodigo = v => (typeof v === 'string' ? v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) : '');

// Para mostrarlo al cliente: K7M2-QP4X
export const formatoCodigo = c => (c ? `${c.slice(0, 4)}-${c.slice(4)}` : '');
