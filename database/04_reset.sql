-- ============================================================
-- Linda Cosméticos — 04_reset.sql
-- Elimina todo el modelo del sistema en el esquema public.
-- No toca los esquemas internos de Supabase (auth, storage...).
-- Uso: npm run db:reset  (ejecuta este archivo y vuelve a crear todo)
-- ============================================================

drop view if exists v_compras_resumen;
drop view if exists v_productos_mas_vendidos;
drop view if exists v_ventas_por_dia;
drop view if exists v_ventas_detalle;
drop view if exists v_productos_por_vencer;
drop view if exists v_productos_bajo_stock;
drop view if exists v_inventario_general;

drop table if exists devolucion cascade;
drop table if exists movimiento_inventario cascade;
drop table if exists factura cascade;
drop table if exists detalle_venta cascade;
drop table if exists venta cascade;
drop table if exists detalle_compra cascade;
drop table if exists compra cascade;
drop table if exists inventario cascade;
drop table if exists producto cascade;
drop table if exists categoria cascade;
drop table if exists proveedor cascade;
drop table if exists cliente cascade;
drop table if exists usuario cascade;
drop table if exists rol_permiso cascade;
drop table if exists rol cascade;
drop table if exists parametro cascade;
drop table if exists reporte cascade;

drop sequence if exists devolucion_numero_seq;
drop sequence if exists factura_numero_seq;
drop sequence if exists venta_numero_seq;
drop sequence if exists compra_numero_seq;

drop function if exists fn_actualizado_en() cascade;

drop type if exists movimiento_origen;
drop type if exists movimiento_tipo;
drop type if exists devolucion_tipo;
drop type if exists devolucion_estado;
drop type if exists factura_estado;
drop type if exists venta_estado;
drop type if exists venta_modalidad;
drop type if exists compra_estado;
drop type if exists usuario_estado;
drop type if exists modulo_sistema;
