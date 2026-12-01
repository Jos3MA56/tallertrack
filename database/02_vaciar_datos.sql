-- =====================================================================
-- TallerTrack · Vaciar los datos capturados para empezar a usarlo
--
-- Borra TODAS las órdenes, clientes, vehículos, refacciones y el registro
-- de uso, y reinicia los folios (la siguiente orden será OS-001 y la
-- siguiente refacción RF-001).
--
-- NO borra las cuentas del personal (tabla usuarios).
--
-- Úsalo UNA sola vez, antes de empezar a registrar órdenes reales o antes
-- de la prueba con participantes. No se puede deshacer.
-- Ejecutar en: consola SQL de Neon (SQL Editor) o psql.
-- =====================================================================
BEGIN;

TRUNCATE historial_estados, ordenes, vehiculos, clientes, refacciones, eventos RESTART IDENTITY CASCADE;

SELECT setval('folio_seq', 1, false);
SELECT setval('refaccion_seq', 1, false);

COMMIT;

-- Comprobación: las cuatro cuentas deben dar 0
SELECT
  (SELECT COUNT(*) FROM ordenes)     AS ordenes,
  (SELECT COUNT(*) FROM clientes)    AS clientes,
  (SELECT COUNT(*) FROM refacciones) AS refacciones,
  (SELECT COUNT(*) FROM eventos)     AS eventos;
