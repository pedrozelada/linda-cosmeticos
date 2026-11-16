-- ============================================================
-- Linda Cosméticos — 05_restore.sql
-- Procedimiento de restauración de un respaldo.
--
-- El respaldo (database/backup/linda_cosmeticos_AAAA-MM-DD.sql)
-- ya incluye la estructura (01 + 02) y los datos. Dos formas de usarlo:
--
-- OPCIÓN A — Base limpia (recomendada)
--   1. Ejecutar 04_reset.sql
--   2. Ejecutar el archivo de respaldo completo
--   3. Verificar:  select * from v_inventario_general limit 5;
--
-- OPCIÓN B — Con las tablas ya creadas y vacías
--   1. Ejecutar el bloque TRUNCATE de abajo
--   2. Ejecutar solo la sección de DATOS del respaldo
--      (desde el comentario "-- ==== DATOS ====" hasta el final)
--
-- Desde la carpeta del proyecto también se puede usar:
--   npm run db:reset        (borra todo y vuelve a crear + seed)
--   npm run db:backup       (genera un respaldo nuevo)
--
-- Nota: los respaldos NO incluyen los objetos de los esquemas
-- internos de Supabase (auth, storage) ni la extensión pgcrypto,
-- que Supabase ya trae creada.
-- ============================================================

-- Limpia las tablas conservando su estructura y reiniciando contadores.
truncate table
  devolucion,
  movimiento_inventario,
  factura,
  detalle_venta,
  venta,
  detalle_compra,
  compra,
  inventario,
  producto,
  categoria,
  proveedor,
  cliente,
  usuario,
  rol_permiso,
  rol,
  parametro,
  reporte
restart identity cascade;

-- Después de truncar, ejecutar la sección de DATOS del respaldo.
