-- =====================================================================
-- TallerTrack · Datos FICTICIOS que usan solo las pruebas automáticas (npm test)
-- Borra órdenes, clientes, vehículos y refacciones, y vuelve a cargar OS-001 a OS-005.
-- Conserva usuarios, sesiones y la bitácora de eventos del experimento.
-- Las fechas son relativas a hoy, para que la demostración siempre se vea actual.
-- =====================================================================
BEGIN;

TRUNCATE historial_estados, ordenes, vehiculos, clientes, refacciones RESTART IDENTITY CASCADE;

INSERT INTO clientes (nombre, telefono, correo) VALUES
  ('Carlos López',   '55 1234 5678', 'carlos@ejemplo.com'),
  ('Ana Torres',     '55 2345 6789', 'ana@ejemplo.com'),
  ('Luis Herrera',   '55 3456 7890', 'luis@ejemplo.com'),
  ('María González', '55 4567 8901', 'maria@ejemplo.com'),
  ('Roberto Díaz',   '55 5678 9012', 'roberto@ejemplo.com');

INSERT INTO vehiculos (cliente_id, marca_modelo, anio, placas) VALUES
  (1, 'Toyota Corolla', 2020, 'ABC-1234'),
  (2, 'Nissan Sentra',  2018, 'DEF-5678'),
  (3, 'Ford Ranger',    2019, 'GHI-9012'),
  (4, 'Chevrolet Aveo', 2017, 'JKL-3456'),
  (5, 'Honda Civic',    2021, 'MNO-7890');

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios,
                     concepto, total_centavos, autorizacion, codigo_consulta, actualizado) VALUES
  ('OS-001', 1, now() - interval '2 days 4 hours', 'Ruido al frenar', 'En reparación', 'Frenos', 'Normal',
   'Revisión de frenos: pastillas delanteras desgastadas.', '', 'Cambio de pastillas de freno', 162000, 'autoriza', 'K7M2QP4X', now() - interval '1 day'),
  ('OS-002', 2, now() - interval '2 days 4 hours', 'Falla en el encendido', 'Espera de autorización', 'Sistema eléctrico', 'Normal',
   'Batería sin carga; se recomienda reemplazo.', '', 'Cambio de batería', 235000, 'pendiente', 'R8TN3WZD', now() - interval '1 day 12 hours'),
  ('OS-003', 3, now() - interval '3 days 4 hours', 'Golpeteo en la suspensión', 'En reparación', 'Suspensión', 'Alta',
   'Amortiguadores delanteros con fuga.', '', 'Cambio de amortiguadores delanteros', 380000, 'autoriza', 'H4PX9CMV', now() - interval '2 days'),
  ('OS-004', 4, now() - interval '3 days 4 hours', 'Servicio de mantenimiento', 'Terminada', 'Motor', 'Normal',
   'Cambio de aceite y filtro.', '', 'Servicio de aceite y filtro', 95000, 'autoriza', 'B6YQ2KTR', now() - interval '1 day 12 hours'),
  ('OS-005', 5, now() - interval '5 days 4 hours', 'Vibración al acelerar', 'En reparación', 'Transmisión', 'Normal',
   'Soportes de motor dañados.', '', 'Cambio de soportes de motor', 210000, 'autoriza', 'W3JF7NHA', now() - interval '4 days');

INSERT INTO historial_estados (orden_id, estado, nota, fecha) VALUES
  (1, 'Recibida', 'Ingreso del vehículo', now() - interval '2 days 4 hours'),
  (1, 'Espera de autorización', NULL,      now() - interval '1 day 12 hours'),
  (1, 'En reparación', NULL,               now() - interval '1 day'),
  (2, 'Recibida', 'Ingreso del vehículo', now() - interval '2 days 4 hours'),
  (2, 'Espera de autorización', NULL,      now() - interval '1 day 12 hours'),
  (3, 'Recibida', 'Ingreso del vehículo', now() - interval '3 days 4 hours'),
  (3, 'Espera de autorización', NULL,      now() - interval '2 days 12 hours'),
  (3, 'En reparación', NULL,               now() - interval '2 days'),
  (4, 'Recibida', 'Ingreso del vehículo', now() - interval '3 days 4 hours'),
  (4, 'Espera de autorización', NULL,      now() - interval '2 days 12 hours'),
  (4, 'En reparación', NULL,               now() - interval '2 days'),
  (4, 'Terminada', NULL,                   now() - interval '1 day 12 hours'),
  (5, 'Recibida', 'Ingreso del vehículo', now() - interval '5 days 4 hours'),
  (5, 'Espera de autorización', NULL,      now() - interval '4 days 12 hours'),
  (5, 'En reparación', NULL,               now() - interval '4 days');

INSERT INTO refacciones (codigo, descripcion, existencia, minimo, precio_centavos) VALUES
  ('RF-001', 'Filtro de aceite',      15, 5, 12000),
  ('RF-002', 'Pastillas de freno',     8, 5, 45000),
  ('RF-003', 'Bujía',                 20, 5,  8000),
  ('RF-004', 'Aceite de motor',       10, 5, 15000),
  ('RF-005', 'Banda de distribución',  5, 5, 60000);

-- Los siguientes folios serán OS-006 y RF-006
SELECT setval('folio_seq', 5);
SELECT setval('refaccion_seq', 5);

COMMIT;
