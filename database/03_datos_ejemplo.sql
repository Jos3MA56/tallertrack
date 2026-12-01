-- =====================================================================
-- TallerTrack · Datos de ejemplo (FICTICIOS) para que el sistema no se vea vacío
--
-- Carga 9 clientes, 10 vehículos (una moto y un auto sin placas), 10 órdenes
-- en distintos estados (OS-001 a OS-010) con su historial, y 8 refacciones.
-- Nombres, teléfonos, placas y números de serie son inventados.
-- Las fechas son relativas a hoy (últimos 10 días).
--
-- Solo funciona con el sistema vacío: si ya hay órdenes, clientes o refacciones,
-- se detiene sin cambiar nada. Para empezar de cero, ejecuta antes 02_vaciar_datos.sql.
-- No crea ni modifica cuentas del personal.
-- Ejecutar en: consola SQL de Neon (SQL Editor) o psql.
-- =====================================================================
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM ordenes) OR EXISTS (SELECT 1 FROM clientes) OR EXISTS (SELECT 1 FROM refacciones) THEN
    RAISE EXCEPTION 'Ya hay datos capturados. Si quieres cargar los datos de ejemplo, ejecuta primero 02_vaciar_datos.sql.';
  END IF;
END $$;

INSERT INTO clientes (nombre, telefono) VALUES
  ('Jorge Hernández Cruz', '789 000 0101'),
  ('Rosa María Bautista', '789 000 0102'),
  ('Alejandro Santiago Reyes', '789 000 0103'),
  ('Guadalupe Martínez Olivares', '789 000 0104'),
  ('Fernando Castillo Ramírez', '789 000 0105'),
  ('Verónica Ortiz Lara', '789 000 0106'),
  ('Miguel Ángel Flores', '789 000 0107'),
  ('Patricia Zúñiga Mendoza', '789 000 0108'),
  ('Ricardo Téllez Vargas', '789 000 0109');

INSERT INTO vehiculos (cliente_id, marca_modelo, anio, placas, identificacion)
SELECT c.id, v.modelo, v.anio, v.placas, v.ident
FROM (VALUES
  ('Jorge Hernández Cruz', 'Toyota Corolla', 2019, 'HGO-1021', NULL),
  ('Rosa María Bautista', 'Nissan Tsuru', 2015, 'HGO-2234', NULL),
  ('Alejandro Santiago Reyes', 'Chevrolet Aveo', 2018, 'HGO-3348', NULL),
  ('Guadalupe Martínez Olivares', 'Ford Lobo', 2016, 'HGO-4410', NULL),
  ('Fernando Castillo Ramírez', 'Italika FT150', 2021, NULL, 'LBPKE0901M0045123'),
  ('Verónica Ortiz Lara', 'Volkswagen Jetta', 2017, 'HGO-5527', NULL),
  ('Miguel Ángel Flores', 'Nissan NP300', 2020, 'HGO-6639', NULL),
  ('Patricia Zúñiga Mendoza', 'Honda Civic', 2014, NULL, 'PERMISO-HGO-778812'),
  ('Jorge Hernández Cruz', 'Kia Rio', 2022, 'HGO-7745', NULL),
  ('Ricardo Téllez Vargas', 'Dodge Attitude', 2019, 'HGO-8852', NULL)
) AS v(cliente, modelo, anio, placas, ident)
JOIN clientes c ON c.nombre = v.cliente;

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios, concepto, total_centavos, autorizacion, codigo_consulta, actualizado)
  SELECT 'OS-001', v.id, now() - interval '13248 minutes', 'Servicio de mantenimiento de 60,000 km', 'Terminada', 'Motor', 'Normal', 'Cambio de aceite, filtros y bujías; niveles revisados.', '', 'Servicio mayor 60,000 km', 285000, 'autoriza', 'BVJSTXGZ', now() - interval '11520 minutes' FROM vehiculos v WHERE v.placas = 'HGO-1021';

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios, concepto, total_centavos, autorizacion, codigo_consulta, actualizado)
  SELECT 'OS-002', v.id, now() - interval '10224 minutes', 'Rechina al frenar', 'Terminada', 'Frenos', 'Normal', 'Pastillas delanteras desgastadas y discos rayados.', '', 'Cambio de pastillas y rectificado de discos', 165000, 'autoriza', 'CEZ4SFQX', now() - interval '8640 minutes' FROM vehiculos v WHERE v.placas = 'HGO-2234';

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios, concepto, total_centavos, autorizacion, codigo_consulta, actualizado)
  SELECT 'OS-003', v.id, now() - interval '7200 minutes', 'Se patina la transmisión al cambiar de velocidad', 'Esperando piezas', 'Transmisión', 'Urgente', 'Clutch desgastado; collarín con ruido.', '', 'Cambio de kit de clutch', 680000, 'autoriza', 'Q85SEP6Z', now() - interval '4320 minutes' FROM vehiculos v WHERE v.placas = 'HGO-4410';

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios, concepto, total_centavos, autorizacion, codigo_consulta, actualizado)
  SELECT 'OS-004', v.id, now() - interval '6192 minutes', 'Golpeteo en la suspensión delantera', 'En reparación', 'Suspensión', 'Alta', 'Amortiguadores delanteros con fuga y bujes dañados.', '', 'Cambio de amortiguadores y bujes delanteros', 420000, 'autoriza', '8FYYB994', now() - interval '5040 minutes' FROM vehiculos v WHERE v.placas = 'HGO-3348';

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios, concepto, total_centavos, autorizacion, codigo_consulta, actualizado)
  SELECT 'OS-005', v.id, now() - interval '4608 minutes', 'Ruido en el escape', 'Espera de autorización', 'Escape', 'Normal', 'Silenciador perforado.', '', 'Cambio de silenciador', 180000, 'no_autoriza', '3E4XGFN3', now() - interval '4320 minutes' FROM vehiculos v WHERE v.placas = 'HGO-8852';

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios, concepto, total_centavos, autorizacion, codigo_consulta, actualizado)
  SELECT 'OS-006', v.id, now() - interval '3168 minutes', 'La moto no enciende', 'En reparación', 'Sistema eléctrico', 'Normal', 'Batería descargada y regulador de voltaje dañado.', '', 'Cambio de batería y regulador', 110000, 'autoriza', 'JB78B7HX', now() - interval '2160 minutes' FROM vehiculos v WHERE v.identificacion = 'LBPKE0901M0045123';

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios, concepto, total_centavos, autorizacion, codigo_consulta, actualizado)
  SELECT 'OS-007', v.id, now() - interval '2592 minutes', 'Se calienta el motor', 'Espera de autorización', 'Motor', 'Alta', 'Termostato pegado y fuga en manguera superior del radiador.', '', 'Cambio de termostato y manguera de radiador', 235000, 'pendiente', 'EUFBXFRT', now() - interval '1728 minutes' FROM vehiculos v WHERE v.placas = 'HGO-5527';

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios, concepto, total_centavos, autorizacion, codigo_consulta, actualizado)
  SELECT 'OS-008', v.id, now() - interval '1584 minutes', 'Pedal de freno se va al fondo', 'Espera de autorización', 'Frenos', 'Urgente', 'Fuga en cilindro maestro.', '', 'Cambio de cilindro maestro y purga de frenos', 310000, 'pendiente', 'GYUA56C8', now() - interval '1152 minutes' FROM vehiculos v WHERE v.placas = 'HGO-6639';

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios, concepto, total_centavos, autorizacion, codigo_consulta, actualizado)
  SELECT 'OS-009', v.id, now() - interval '864 minutes', 'Revisión general antes de viaje', 'Recibida', NULL, 'Normal', NULL, '', NULL, NULL, 'pendiente', 'RQDHK7Z2', now() - interval '864 minutes' FROM vehiculos v WHERE v.identificacion = 'PERMISO-HGO-778812';

INSERT INTO ordenes (folio, vehiculo_id, fecha_ingreso, motivo, estado, falla, prioridad, diagnostico, comentarios, concepto, total_centavos, autorizacion, codigo_consulta, actualizado)
  SELECT 'OS-010', v.id, now() - interval '360 minutes', 'Luz de check engine encendida', 'Recibida', 'Motor', 'Normal', NULL, '', NULL, NULL, 'pendiente', 'AP4GNYD2', now() - interval '360 minutes' FROM vehiculos v WHERE v.placas = 'HGO-7745';

INSERT INTO historial_estados (orden_id, estado, nota, fecha)
SELECT o.id, h.estado, h.nota, now() - make_interval(mins => h.minutos)
FROM (VALUES
  ('OS-001', 'Recibida', 'Ingreso del vehículo', 13248),
  ('OS-001', 'Espera de autorización', NULL, 12960),
  ('OS-001', 'En reparación', 'Cliente autorizó por teléfono', 12672),
  ('OS-001', 'Terminada', 'Entregado al cliente', 11520),
  ('OS-002', 'Recibida', 'Ingreso del vehículo', 10224),
  ('OS-002', 'Espera de autorización', NULL, 10080),
  ('OS-002', 'En reparación', NULL, 9792),
  ('OS-002', 'Terminada', NULL, 8640),
  ('OS-003', 'Recibida', 'Ingreso del vehículo', 7200),
  ('OS-003', 'Espera de autorización', NULL, 6912),
  ('OS-003', 'En reparación', NULL, 6480),
  ('OS-003', 'Esperando piezas', 'Kit de clutch pedido al proveedor, llega en 2 días', 4320),
  ('OS-004', 'Recibida', 'Ingreso del vehículo', 6192),
  ('OS-004', 'Espera de autorización', NULL, 5760),
  ('OS-004', 'En reparación', 'Cliente autorizó en el taller', 5040),
  ('OS-005', 'Recibida', 'Ingreso del vehículo', 4608),
  ('OS-005', 'Espera de autorización', 'El cliente no autorizó; recogerá el vehículo', 4320),
  ('OS-006', 'Recibida', 'Moto sin placas, se registró con su NIV', 3168),
  ('OS-006', 'Espera de autorización', NULL, 2880),
  ('OS-006', 'En reparación', NULL, 2160),
  ('OS-007', 'Recibida', 'Ingreso del vehículo', 2592),
  ('OS-007', 'Espera de autorización', 'Presupuesto enviado por WhatsApp', 1728),
  ('OS-008', 'Recibida', 'Ingreso del vehículo', 1584),
  ('OS-008', 'Espera de autorización', NULL, 1152),
  ('OS-009', 'Recibida', 'Vehículo con permiso provisional (sin placas)', 864),
  ('OS-010', 'Recibida', 'Ingreso del vehículo', 360)
) AS h(folio, estado, nota, minutos)
JOIN ordenes o ON o.folio = h.folio;

INSERT INTO refacciones (codigo, descripcion, existencia, minimo, precio_centavos) VALUES
  ('RF-001', 'Aceite de motor 5W-30 (litro)', 24, 8, 16500),
  ('RF-002', 'Filtro de aceite', 12, 5, 12000),
  ('RF-003', 'Pastillas de freno delanteras', 6, 4, 65000),
  ('RF-004', 'Bujía de iridio', 16, 8, 14500),
  ('RF-005', 'Amortiguador delantero', 2, 2, 135000),
  ('RF-006', 'Kit de clutch', 0, 1, 320000),
  ('RF-007', 'Batería 12 V para moto', 3, 2, 68000),
  ('RF-008', 'Anticongelante (galón)', 9, 4, 21000);

-- Las siguientes serán OS-011 y RF-009
SELECT setval('folio_seq', 10);
SELECT setval('refaccion_seq', 8);

COMMIT;

-- Comprobación
SELECT o.folio, c.nombre AS cliente, v.marca_modelo AS vehiculo, COALESCE(v.placas, 'Sin placas') AS placas, o.estado,
       left(o.codigo_consulta, 4) || '-' || right(o.codigo_consulta, 4) AS codigo_portal
FROM ordenes o JOIN vehiculos v ON v.id = o.vehiculo_id JOIN clientes c ON c.id = v.cliente_id
ORDER BY o.folio;
