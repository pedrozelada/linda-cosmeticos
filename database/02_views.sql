-- ============================================================
-- Linda Cosméticos — 02_views.sql
-- Vistas de consulta y de reportes (R7).
-- Se apoyan en las tablas de 01_schema.sql.
-- ============================================================

-- Inventario completo con datos del producto (R7.1)
create or replace view v_inventario_general as
select p.id                as producto_id,
       p.codigo,
       p.nombre,
       p.marca,
       cat.nombre          as categoria,
       i.stock_actual,
       i.stock_minimo,
       i.ubicacion,
       p.precio_venta,
       p.fecha_vencimiento,
       prov.nombre_empresa as proveedor,
       (i.stock_actual <= i.stock_minimo) as bajo_stock
from producto p
join inventario i   on i.producto_id  = p.id
join categoria cat  on cat.id         = p.categoria_id
left join proveedor prov on prov.id   = p.proveedor_id
where p.activo;

-- Productos con bajo stock y cantidad faltante (R3.4, R7.5)
create or replace view v_productos_bajo_stock as
select v.producto_id,
       v.codigo,
       v.nombre,
       v.marca,
       v.categoria,
       v.stock_actual,
       v.stock_minimo,
       (v.stock_minimo - v.stock_actual) as faltante,
       v.proveedor
from v_inventario_general v
where v.stock_actual <= v.stock_minimo
order by (v.stock_minimo - v.stock_actual) desc, v.nombre;

-- Productos próximos a vencer según el período de alerta configurado (R3.5, R7.6)
create or replace view v_productos_por_vencer as
select v.codigo,
       v.nombre,
       v.marca,
       v.categoria,
       v.stock_actual,
       v.fecha_vencimiento,
       (v.fecha_vencimiento - current_date) as dias_restantes
from v_inventario_general v
where v.fecha_vencimiento is not null
  and v.stock_actual > 0
  and (v.fecha_vencimiento - current_date) <= coalesce(
        (select valor::int from parametro where clave = 'dias_alerta_vencimiento'), 60)
order by v.fecha_vencimiento;

-- Detalle de ventas: base para el reporte de ventas por día y para el
-- ranking de productos más vendidos filtrado por período (R7.2, R7.4)
create or replace view v_ventas_detalle as
select v.id            as venta_id,
       v.numero        as numero_venta,
       v.fecha,
       v.modalidad,
       v.total         as total_venta,
       v.monto_pagado,
       v.cambio,
       u.nombre        as cajera,
       c.nit,
       (c.nombre || ' ' || c.apellido) as cliente,
       p.id            as producto_id,
       p.codigo,
       p.nombre        as producto,
       p.marca,
       dv.cantidad,
       dv.precio_unitario,
       dv.subtotal
from venta v
join detalle_venta dv on dv.venta_id   = v.id
join producto p       on p.id          = dv.producto_id
join usuario u        on u.id          = v.usuario_id
left join cliente c   on c.id          = v.cliente_id
where v.estado = 'registrada';

-- Ventas agrupadas por día (R7.2)
create or replace view v_ventas_por_dia as
select v.fecha::date            as dia,
       count(*)                 as cantidad_ventas,
       sum(v.total)             as total,
       round(avg(v.total), 2)   as ticket_promedio
from venta v
where v.estado = 'registrada'
group by 1
order by 1 desc;

-- Ranking histórico de productos más vendidos (R7.4)
create or replace view v_productos_mas_vendidos as
select p.id                    as producto_id,
       p.codigo,
       p.nombre,
       p.marca,
       cat.nombre              as categoria,
       sum(dv.cantidad)        as cantidad_vendida,
       sum(dv.subtotal)        as monto_total
from detalle_venta dv
join venta v        on v.id = dv.venta_id and v.estado = 'registrada'
join producto p     on p.id = dv.producto_id
join categoria cat  on cat.id = p.categoria_id
group by p.id, p.codigo, p.nombre, p.marca, cat.nombre
order by cantidad_vendida desc;

-- Compras con proveedor, estado y responsables (R7.3)
create or replace view v_compras_resumen as
select c.id,
       c.numero,
       c.fecha,
       pr.nombre_empresa                      as proveedor,
       c.estado,
       c.total,
       (select count(*) from detalle_compra d where d.compra_id = c.id) as items,
       us.nombre                              as solicitado_por,
       ua.nombre                              as aprobado_por
from compra c
join proveedor pr     on pr.id = c.proveedor_id
join usuario us       on us.id = c.usuario_solicita_id
left join usuario ua  on ua.id = c.usuario_aprueba_id
order by c.fecha desc;

-- Las vistas pertenecen al backend: sin acceso para anon/authenticated.
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
