-- =====================================================================
-- TallerTrack · Esquema de la base de datos (PostgreSQL 14 o superior)
-- Proyecto Integradora · Bina 06
--
-- Se puede ejecutar varias veces sin borrar datos (usa IF NOT EXISTS).
-- Ejecutar en: consola SQL de Neon, psql o cualquier cliente de PostgreSQL.
-- La aplicación también lo ejecuta sola al iniciar.
-- =====================================================================

-- Personal del taller que inicia sesión
CREATE TABLE IF NOT EXISTS usuarios (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre      text        NOT NULL,
  correo      text        NOT NULL UNIQUE,
  rol         text        NOT NULL CHECK (rol IN ('admin', 'mecanico')),
  hash        text        NOT NULL,
  salt        text        NOT NULL,
  activo      boolean     NOT NULL DEFAULT true,
  creado      timestamptz NOT NULL DEFAULT now()
);

-- Sesiones abiertas (se guarda la huella SHA-256 del token, nunca el token)
CREATE TABLE IF NOT EXISTS sesiones (
  token_hash  text        PRIMARY KEY,
  usuario_id  integer     NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  expira      timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS clientes (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre      text        NOT NULL,
  telefono    text        NOT NULL,
  correo      text,
  creado      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS vehiculos (
  id              integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cliente_id      integer NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
  marca_modelo    text    NOT NULL,
  anio            integer CHECK (anio BETWEEN 1950 AND 2100),
  placas          text    UNIQUE,      -- vacío si el vehículo no tiene placas
  identificacion  text,                -- número de serie (NIV) o permiso provisional
  CHECK (placas IS NOT NULL OR identificacion IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS ordenes (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  folio            text        NOT NULL UNIQUE,
  vehiculo_id      integer     NOT NULL REFERENCES vehiculos(id) ON DELETE CASCADE,
  fecha_ingreso    timestamptz NOT NULL DEFAULT now(),
  motivo           text        NOT NULL,
  estado           text        NOT NULL CHECK (estado IN ('Recibida', 'Espera de autorización', 'En reparación', 'Esperando piezas', 'Terminada')),
  falla            text,
  prioridad        text        NOT NULL DEFAULT 'Normal' CHECK (prioridad IN ('Normal', 'Alta', 'Urgente')),
  diagnostico      text,
  comentarios      text,
  concepto         text,
  total_centavos   integer     CHECK (total_centavos >= 0),
  autorizacion     text        NOT NULL DEFAULT 'pendiente' CHECK (autorizacion IN ('pendiente', 'autoriza', 'no_autoriza')),
  codigo_consulta  text        NOT NULL UNIQUE,
  actualizado      timestamptz NOT NULL DEFAULT now(),
  -- Regla de negocio también en la base: sin autorización no hay reparación
  CONSTRAINT reparacion_requiere_autorizacion
    CHECK (estado NOT IN ('En reparación', 'Esperando piezas', 'Terminada') OR autorizacion = 'autoriza')
);

-- Columnas opcionales para órdenes importadas; también se agregan a bases existentes.
ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS referencia_importacion text;
ALTER TABLE ordenes ADD COLUMN IF NOT EXISTS tipo_dato text CHECK (tipo_dato IN ('REAL', 'SIMULACION'));
CREATE UNIQUE INDEX IF NOT EXISTS idx_ordenes_referencia_importacion ON ordenes (referencia_importacion);

CREATE TABLE IF NOT EXISTS historial_estados (
  id          integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  orden_id    integer     NOT NULL REFERENCES ordenes(id) ON DELETE CASCADE,
  estado      text        NOT NULL,
  nota        text,
  usuario_id  integer     REFERENCES usuarios(id) ON DELETE SET NULL,
  fecha       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS refacciones (
  id               integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo           text    NOT NULL UNIQUE,
  descripcion      text    NOT NULL,
  existencia       integer NOT NULL DEFAULT 0 CHECK (existencia >= 0),
  minimo           integer NOT NULL DEFAULT 5 CHECK (minimo >= 0),
  precio_centavos  integer NOT NULL CHECK (precio_centavos >= 0)
);

-- Eventos de uso para medir el experimento. NO guarda nombres, teléfonos, correos ni placas.
CREATE TABLE IF NOT EXISTS eventos (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  fecha      timestamptz NOT NULL DEFAULT now(),
  tipo       text        NOT NULL,
  rol        text,
  folio      text,
  resultado  text
);

-- Consecutivos para folios (OS-001…) y códigos de refacción (RF-001…)
CREATE SEQUENCE IF NOT EXISTS folio_seq;
CREATE SEQUENCE IF NOT EXISTS refaccion_seq;

-- Índices para las búsquedas más frecuentes
CREATE INDEX IF NOT EXISTS idx_ordenes_estado      ON ordenes (estado);
CREATE INDEX IF NOT EXISTS idx_ordenes_ingreso     ON ordenes (fecha_ingreso DESC);
CREATE INDEX IF NOT EXISTS idx_ordenes_vehiculo    ON ordenes (vehiculo_id);
CREATE INDEX IF NOT EXISTS idx_vehiculos_cliente   ON vehiculos (cliente_id);
CREATE INDEX IF NOT EXISTS idx_vehiculos_ident     ON vehiculos (identificacion);
CREATE INDEX IF NOT EXISTS idx_historial_orden     ON historial_estados (orden_id, fecha);
CREATE INDEX IF NOT EXISTS idx_sesiones_expira     ON sesiones (expira);
CREATE INDEX IF NOT EXISTS idx_eventos_tipo        ON eventos (tipo);

-- Diccionario de datos (se puede consultar con \d+ en psql)
COMMENT ON TABLE ordenes IS 'Órdenes de servicio del taller';
COMMENT ON COLUMN ordenes.folio IS 'Identificador visible para el taller y el cliente (OS-001)';
COMMENT ON COLUMN ordenes.total_centavos IS 'Total estimado en centavos de peso (162000 = $1,620.00)';
COMMENT ON COLUMN ordenes.codigo_consulta IS 'Código al azar de 8 caracteres para el portal del cliente';
COMMENT ON COLUMN ordenes.autorizacion IS 'Respuesta del cliente al presupuesto: pendiente, autoriza o no_autoriza';
COMMENT ON TABLE eventos IS 'Eventos de uso sin datos personales, para el experimento';
COMMENT ON COLUMN vehiculos.identificacion IS 'Número de serie (NIV) o permiso provisional; obligatorio si no hay placas';
