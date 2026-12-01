// Configuración central. Lee variables de entorno (archivo .env opcional).
try { process.loadEnvFile(); } catch { /* sin .env: se usan valores por defecto */ }

export const VERSION = '3.2.0';
export const PORT = Number(process.env.PORT) || 3000;
export const IS_PROD = process.env.NODE_ENV === 'production';
// Cadena de conexión de PostgreSQL (Neon la muestra en "Connection string").
export const DATABASE_URL = process.env.DATABASE_URL || '';
export const PG_POOL_MAX = Number(process.env.PG_POOL_MAX) || 5;
export const SESSION_HOURS = 8;
// Nombre que se muestra en el menú, el portal y el comprobante (opcional).
export const TALLER_NOMBRE = (process.env.TALLER_NOMBRE || 'Taller mecánico').trim().slice(0, 60);

// Estados de una orden, en el orden del flujo del taller.
export const ESTADOS = ['Recibida', 'Espera de autorización', 'En reparación', 'Esperando piezas', 'Terminada'];
// Estados a los que no se puede pasar sin autorización del cliente (regla de negocio del informe).
export const REQUIEREN_AUTORIZACION = ['En reparación', 'Esperando piezas', 'Terminada'];
export const AUTORIZACION = { pendiente: 'Pendiente', autoriza: 'Sí, autoriza', no_autoriza: 'No autoriza' };
// Tipos de falla. Si se elige «Otro», el diagnóstico exige escribir cuál y se guarda como «Otro: …».
export const FALLAS = ['Motor', 'Frenos', 'Suspensión', 'Dirección', 'Sistema eléctrico', 'Transmisión', 'Enfriamiento', 'Escape', 'Aire acondicionado', 'Otro'];
export const PRIORIDADES = ['Normal', 'Alta', 'Urgente'];
export const ROLES = { admin: 'Encargado', mecanico: 'Mecánico' };
