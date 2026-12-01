// Configuración central. Lee variables de entorno (archivo .env opcional).
try { process.loadEnvFile(); } catch { /* sin .env: se usan valores por defecto */ }

export const VERSION = '3.1.0';
export const PORT = Number(process.env.PORT) || 3000;
export const IS_PROD = process.env.NODE_ENV === 'production';
// Cadena de conexión de PostgreSQL (Neon la muestra en "Connection string").
export const DATABASE_URL = process.env.DATABASE_URL || '';
export const PG_POOL_MAX = Number(process.env.PG_POOL_MAX) || 5;
export const SESSION_HOURS = 8;

// Estados de una orden, en el orden del flujo del taller.
export const ESTADOS = ['Recibida', 'Espera de autorización', 'En reparación', 'Esperando piezas', 'Terminada'];
// Estados a los que no se puede pasar sin autorización del cliente (regla de negocio del informe).
export const REQUIEREN_AUTORIZACION = ['En reparación', 'Esperando piezas', 'Terminada'];
export const AUTORIZACION = { pendiente: 'Pendiente', autoriza: 'Sí, autoriza', no_autoriza: 'No autoriza' };
export const FALLAS = ['Motor', 'Frenos', 'Suspensión', 'Sistema eléctrico', 'Transmisión', 'Otro'];
export const PRIORIDADES = ['Normal', 'Alta', 'Urgente'];
export const ROLES = { admin: 'Encargado', mecanico: 'Mecánico' };
