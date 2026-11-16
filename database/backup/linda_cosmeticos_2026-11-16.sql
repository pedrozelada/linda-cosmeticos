-- ============================================================
-- Linda Cosméticos — respaldo lógico de la base de datos
-- Generado: 2026-11-16T01:26:00.637Z
-- Origen:   conexión directa (DATABASE_URL)
--
-- Contiene la estructura (01 + 02) y todos los datos.
-- Restaurar: ejecutar 04_reset.sql y luego este archivo completo.
-- ============================================================

-- ==================== ESTRUCTURA ====================
-- ============================================================
-- Linda Cosméticos — Sistema de gestión de inventario
-- 01_schema.sql · Estructura de la base de datos (PostgreSQL 15+)
--
-- Ejecutar en el SQL Editor de Supabase o con: npm run db:apply
-- Para reiniciar desde cero: 04_reset.sql y volver a ejecutar este archivo.
--
-- Convención: nombres en snake_case. La tabla de equivalencia con el
-- diccionario de datos del documento está en database/README.md
-- ============================================================

create extension if not exists pgcrypto with schema extensions;

-- ------------------------------------------------------------
-- Enumeraciones
-- ------------------------------------------------------------
create type modulo_sistema     as enum ('dashboard','productos','inventario','compras','ventas','devoluciones','reportes','usuarios');
create type usuario_estado     as enum ('activo','inactivo');
create type compra_estado      as enum ('pendiente','aprobada','registrada','anulada');
create type venta_modalidad    as enum ('mostrador','linea');
create type venta_estado       as enum ('registrada','anulada');
create type factura_estado     as enum ('emitida','anulada');
create type devolucion_estado  as enum ('pendiente','evaluada','autorizada','rechazada','no_procede','completada');
create type devolucion_tipo    as enum ('reembolso','cambio');
create type movimiento_tipo    as enum ('entrada','salida','ajuste','devolucion_entrada','devolucion_salida');
create type movimiento_origen  as enum ('compra','venta','devolucion','ajuste','inicial','ingreso');

-- ------------------------------------------------------------
-- Usuarios, roles y permisos (R1)
-- ------------------------------------------------------------
create table rol (
  id          smallserial primary key,
  codigo      varchar(30)  not null unique,
  nombre      varchar(50)  not null,
  descripcion varchar(150)
);

-- Matriz de permisos por rol y módulo (R1.3.1)
create table rol_permiso (
  id       serial primary key,
  rol_id   smallint        not null references rol(id) on delete cascade,
  modulo   modulo_sistema  not null,
  ver      boolean         not null default false,
  crear    boolean         not null default false,
  editar   boolean         not null default false,
  eliminar boolean         not null default false,
  unique (rol_id, modulo)
);

create table usuario (
  id                   serial primary key,
  nombre               varchar(50)  not null,
  usuario              varchar(30)  not null unique,
  contrasena           varchar(60)  not null,           -- hash bcrypt
  email                varchar(80),
  telefono             varchar(15),
  rol_id               smallint     not null references rol(id),
  estado               usuario_estado not null default 'activo',
  fecha_desactivacion  timestamptz,
  motivo_desactivacion varchar(150),
  creado_en            timestamptz  not null default now(),
  actualizado_en       timestamptz  not null default now(),
  constraint chk_usuario_desactivacion check (estado = 'activo' or motivo_desactivacion is not null)
);

-- ------------------------------------------------------------
-- Clientes y proveedores (actores secundarios)
-- ------------------------------------------------------------
create table cliente (
  id         serial primary key,
  nit        varchar(15) not null unique,               -- NIT o CI
  nombre     varchar(30) not null,
  apellido   varchar(30) not null,
  direccion  varchar(50),
  telefono   varchar(15),
  activo     boolean     not null default true,
  creado_en  timestamptz not null default now()
);

create table proveedor (
  id             serial primary key,
  nombre_empresa varchar(50) not null,
  nit            varchar(12) not null unique,
  telefono       varchar(15),
  email          varchar(80),
  creado_en      timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Catálogo de productos e inventario (R2 y R3)
-- ------------------------------------------------------------
create table categoria (
  id          serial primary key,
  nombre      varchar(30) not null unique,
  descripcion varchar(100)
);

create table producto (
  id                serial primary key,
  codigo            varchar(20)   not null unique,
  nombre            varchar(50)   not null,
  marca             varchar(40)   not null,
  descripcion       varchar(150),
  categoria_id      integer       not null references categoria(id),
  proveedor_id      integer       references proveedor(id),
  precio_compra     numeric(10,2) not null check (precio_compra >= 0),
  precio_venta      numeric(10,2) not null check (precio_venta >= 0),
  fecha_vencimiento date,
  activo            boolean       not null default true,
  creado_en         timestamptz   not null default now(),
  actualizado_en    timestamptz   not null default now()
);

create table inventario (
  id             serial primary key,
  producto_id    integer     not null unique references producto(id) on delete cascade,
  stock_actual   integer     not null default 0 check (stock_actual >= 0),
  stock_minimo   integer     not null default 0 check (stock_minimo >= 0),
  ubicacion      varchar(30),
  actualizado_en timestamptz not null default now()
);

-- ------------------------------------------------------------
-- Compras (R4)
-- ------------------------------------------------------------
create sequence compra_numero_seq     start 1001;
create sequence venta_numero_seq      start 1001;
create sequence factura_numero_seq    start 1001;
create sequence devolucion_numero_seq start 1001;

create table compra (
  id                 serial primary key,
  numero             integer       not null unique default nextval('compra_numero_seq'),
  fecha              timestamptz   not null default now(),
  proveedor_id       integer       not null references proveedor(id),
  estado             compra_estado not null default 'pendiente',
  total              numeric(10,2) not null default 0 check (total >= 0),
  usuario_solicita_id integer      not null references usuario(id),
  usuario_aprueba_id  integer      references usuario(id),
  fecha_aprobacion   timestamptz,
  fecha_recepcion    timestamptz,
  observacion        varchar(150)
);

create table detalle_compra (
  id              serial primary key,
  compra_id       integer       not null references compra(id) on delete cascade,
  producto_id     integer       not null references producto(id),
  cantidad        integer       not null check (cantidad > 0),
  precio_unitario numeric(10,2) not null check (precio_unitario >= 0),
  subtotal        numeric(10,2) not null check (subtotal >= 0),
  unique (compra_id, producto_id)
);

-- ------------------------------------------------------------
-- Ventas y facturación (R5)
-- ------------------------------------------------------------
create table venta (
  id           serial primary key,
  numero       integer         not null unique default nextval('venta_numero_seq'),
  fecha        timestamptz     not null default now(),
  modalidad    venta_modalidad not null default 'mostrador',
  cliente_id   integer         references cliente(id),
  usuario_id   integer         not null references usuario(id),
  estado       venta_estado    not null default 'registrada',
  total        numeric(10,2)   not null default 0 check (total >= 0),
  monto_pagado numeric(10,2)   not null default 0 check (monto_pagado >= 0),
  cambio       numeric(10,2)   not null default 0 check (cambio >= 0),
  creado_en    timestamptz     not null default now()
);

create table detalle_venta (
  id              serial primary key,
  venta_id        integer       not null references venta(id) on delete cascade,
  producto_id     integer       not null references producto(id),
  cantidad        integer       not null check (cantidad > 0),
  precio_unitario numeric(10,2) not null check (precio_unitario >= 0),
  subtotal        numeric(10,2) not null check (subtotal >= 0),
  unique (venta_id, producto_id)
);

create table factura (
  id           serial primary key,
  numero       integer        not null unique default nextval('factura_numero_seq'),
  fecha        timestamptz    not null default now(),
  monto        numeric(10,2)  not null check (monto >= 0),
  venta_id     integer        not null unique references venta(id),
  nit_cliente  varchar(15),
  razon_social varchar(60),
  estado       factura_estado not null default 'emitida'
);

-- ------------------------------------------------------------
-- Devoluciones y cambios (R6)
-- ------------------------------------------------------------
create table devolucion (
  id                    serial primary key,
  numero                integer           not null unique default nextval('devolucion_numero_seq'),
  fecha                 timestamptz       not null default now(),
  venta_id              integer           not null references venta(id),
  detalle_venta_id      integer           not null references detalle_venta(id),
  producto_id           integer           not null references producto(id),
  cantidad              integer           not null check (cantidad > 0),
  motivo                varchar(100)      not null,
  estado                devolucion_estado not null default 'pendiente',
  tipo_operacion        devolucion_tipo,
  producto_nuevo_id     integer           references producto(id),
  cantidad_nueva        integer           check (cantidad_nueva > 0),
  resultado_evaluacion  varchar(100),
  motivo_rechazo        varchar(100),
  monto_reembolso       numeric(10,2)     check (monto_reembolso >= 0),
  comprobante           varchar(20),
  usuario_solicita_id   integer           not null references usuario(id),
  usuario_evalua_id     integer           references usuario(id),
  usuario_autoriza_id   integer           references usuario(id),
  fecha_evaluacion      timestamptz,
  fecha_autorizacion    timestamptz,
  fecha_registro        timestamptz,
  creado_en             timestamptz       not null default now(),
  constraint chk_devolucion_cambio check (tipo_operacion <> 'cambio' or producto_nuevo_id is not null)
);

-- ------------------------------------------------------------
-- Kardex de inventario (R3.2, R3.6) y parámetros del sistema
-- ------------------------------------------------------------
create table movimiento_inventario (
  id             bigserial primary key,
  producto_id    integer          not null references producto(id),
  tipo           movimiento_tipo  not null,
  cantidad       integer          not null check (cantidad > 0),
  saldo          integer,
  origen         movimiento_origen not null,
  referencia_id  integer,
  usuario_id     integer          not null references usuario(id),
  fecha          timestamptz      not null default now(),
  observacion    varchar(120)
);

create table parametro (
  clave       varchar(40) primary key,
  valor       varchar(60) not null,
  descripcion varchar(120)
);

-- Trazabilidad de reportes generados (R7)
create table reporte (
  id                serial primary key,
  tipo              varchar(30) not null,
  fecha_generacion  timestamptz not null default now(),
  usuario_id        integer     not null references usuario(id)
);

-- ------------------------------------------------------------
-- Índices
-- ------------------------------------------------------------
create index idx_producto_categoria   on producto (categoria_id);
create index idx_producto_proveedor   on producto (proveedor_id);
create index idx_producto_nombre      on producto (nombre);
create index idx_inventario_stock     on inventario (stock_actual);
create index idx_compra_estado        on compra (estado);
create index idx_compra_fecha         on compra (fecha);
create index idx_detalle_compra_prod  on detalle_compra (producto_id);
create index idx_venta_fecha          on venta (fecha);
create index idx_venta_cliente        on venta (cliente_id);
create index idx_detalle_venta_prod   on detalle_venta (producto_id);
create index idx_devolucion_estado    on devolucion (estado);
create index idx_movimiento_producto  on movimiento_inventario (producto_id, fecha);

-- ------------------------------------------------------------
-- Fecha de actualización automática
-- ------------------------------------------------------------
create or replace function fn_actualizado_en() returns trigger
language plpgsql as $$
begin
  new.actualizado_en = now();
  return new;
end;
$$;

create trigger trg_usuario_actualizado    before update on usuario    for each row execute function fn_actualizado_en();
create trigger trg_producto_actualizado   before update on producto   for each row execute function fn_actualizado_en();
create trigger trg_inventario_actualizado before update on inventario for each row execute function fn_actualizado_en();

-- ------------------------------------------------------------
-- Seguridad: el sistema se usa solo a través de la API de Express.
-- Se revoca el acceso de los roles de PostgREST (anon/authenticated)
-- para que las tablas no queden expuestas con la clave pública.
-- ------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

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


-- ====================== DATOS =======================
set search_path = public, extensions;

-- parametro (3 filas)
insert into parametro (clave, valor, descripcion) values ('dias_alerta_vencimiento', '60', 'Días de anticipación para la alerta de vencimiento');
insert into parametro (clave, valor, descripcion) values ('plazo_devolucion_dias', '7', 'Días máximos desde la venta para aceptar una devolución');
insert into parametro (clave, valor, descripcion) values ('stock_minimo_defecto', '8', 'Stock mínimo sugerido al registrar un producto');

-- rol (5 filas)
insert into rol (id, codigo, nombre, descripcion) values ('1', 'PROPIETARIO', 'Propietario', 'Administración general, compras, reportes y usuarios');
insert into rol (id, codigo, nombre, descripcion) values ('2', 'ENCARGADA', 'Encargada', 'Supervisión, productos, pedidos, reportes y devoluciones');
insert into rol (id, codigo, nombre, descripcion) values ('3', 'ENCARGADA_INVENTARIO', 'Encargada de Inventario', 'Registro de mercadería, productos y existencias');
insert into rol (id, codigo, nombre, descripcion) values ('4', 'CAJERA', 'Cajera', 'Registro de ventas, facturación y solicitudes de devolución');
insert into rol (id, codigo, nombre, descripcion) values ('5', 'ASESORA', 'Asesora', 'Consulta de disponibilidad y atención al cliente');

-- rol_permiso (40 filas)
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('1', '1', 'usuarios', true, true, true, true);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('2', '1', 'reportes', true, true, true, true);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('3', '1', 'devoluciones', true, true, true, true);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('4', '1', 'ventas', true, true, true, true);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('5', '1', 'compras', true, true, true, true);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('6', '1', 'inventario', true, true, true, true);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('7', '1', 'productos', true, true, true, true);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('8', '1', 'dashboard', true, true, true, true);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('9', '2', 'usuarios', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('10', '2', 'reportes', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('11', '2', 'devoluciones', true, false, true, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('12', '2', 'ventas', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('13', '2', 'compras', true, true, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('14', '2', 'inventario', true, true, true, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('15', '2', 'productos', true, true, true, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('16', '2', 'dashboard', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('17', '3', 'usuarios', false, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('18', '3', 'reportes', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('19', '3', 'devoluciones', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('20', '3', 'ventas', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('21', '3', 'compras', true, true, true, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('22', '3', 'inventario', true, true, true, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('23', '3', 'productos', true, true, true, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('24', '3', 'dashboard', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('25', '4', 'usuarios', false, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('26', '4', 'reportes', false, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('27', '4', 'devoluciones', true, true, true, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('28', '4', 'ventas', true, true, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('29', '4', 'compras', false, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('30', '4', 'inventario', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('31', '4', 'productos', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('32', '4', 'dashboard', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('33', '5', 'usuarios', false, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('34', '5', 'reportes', false, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('35', '5', 'devoluciones', false, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('36', '5', 'ventas', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('37', '5', 'compras', false, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('38', '5', 'inventario', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('39', '5', 'productos', true, false, false, false);
insert into rol_permiso (id, rol_id, modulo, ver, crear, editar, eliminar) values ('40', '5', 'dashboard', true, false, false, false);

-- usuario (5 filas)
insert into usuario (id, nombre, usuario, contrasena, email, telefono, rol_id, estado, fecha_desactivacion, motivo_desactivacion, creado_en, actualizado_en) values ('1', 'Linda Colque Vargas', 'linda', '$2a$10$cO0ygKhfUziW6F4V9d5lquMzhEQ9xlC2DOh.g6.rnl0WrJGzw7/N.', 'linda@lindacosmeticos.bo', '70123456', '1', 'activo', null, null, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into usuario (id, nombre, usuario, contrasena, email, telefono, rol_id, estado, fecha_desactivacion, motivo_desactivacion, creado_en, actualizado_en) values ('2', 'Andrea Salazar Rojas', 'andrea', '$2a$10$JWc/bAA3MYRUylgKX.TnrudOTIKqlIiHaS/cZtjKOr.vScqQCMqX6', 'andrea@lindacosmeticos.bo', '71234567', '2', 'activo', null, null, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into usuario (id, nombre, usuario, contrasena, email, telefono, rol_id, estado, fecha_desactivacion, motivo_desactivacion, creado_en, actualizado_en) values ('3', 'Rocío Méndez Céspedes', 'rocio', '$2a$10$codi1Hgh8tNctAt0o54gBuueXuFM7x/iZmgFu8oS.PhzbUxiZ.6rq', 'rocio@lindacosmeticos.bo', '72345678', '3', 'activo', null, null, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into usuario (id, nombre, usuario, contrasena, email, telefono, rol_id, estado, fecha_desactivacion, motivo_desactivacion, creado_en, actualizado_en) values ('4', 'Carla Jiménez Torrez', 'carla', '$2a$10$D7jFusHRQ/qUO8gKs3iz.uKYAvEuUBNCDT/LY7ClYDmSx82lqP.nm', 'carla@lindacosmeticos.bo', '73456789', '4', 'activo', null, null, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into usuario (id, nombre, usuario, contrasena, email, telefono, rol_id, estado, fecha_desactivacion, motivo_desactivacion, creado_en, actualizado_en) values ('5', 'Valeria Ríos Aguilar', 'valeria', '$2a$10$.f.vaPowE/cUrwKVs9I6g.Y38emVyZP5mImhfVr1spO0NmfI865s2', 'valeria@lindacosmeticos.bo', '74567890', '5', 'activo', null, null, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');

-- cliente (15 filas)
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('1', '5123456', 'María', 'Fernández', 'Av. Belgrano 245', '71234501', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('2', '5234567', 'Ana', 'Gutiérrez', 'Calle Sucre 112', '71234502', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('3', '5345678', 'Silvia', 'Romero', 'Av. Las Américas 890', '71234503', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('4', '5456789', 'Daniela', 'Vargas', 'Calle Bolívar 45', '71234504', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('5', '5567890', 'Lucía', 'Torrez', 'Av. Panamericana 1300', '71234505', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('6', '5678901', 'Carla', 'Mendoza', 'Calle Junín 78', '71234506', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('7', '5789012', 'Rocío', 'Aguilar', 'Av. Circunvalación 56', '71234507', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('8', '5890123', 'Paola', 'Céspedes', 'Calle Ingavi 231', '71234508', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('9', '5901234', 'Verónica', 'Rojas', 'Av. Froilán Tejerina 12', '71234509', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('10', '6012345', 'Gabriela', 'Quispe', 'Calle Colón 320', '71234510', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('11', '6123456', 'Marisol', 'Chávez', 'Av. Ejército 410', '71234511', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('12', '6234567', 'Nadia', 'Tejerina', 'Calle 15 de Abril 90', '71234512', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('13', '6345678', 'Andrea', 'Villarroel', 'Av. Rojas 765', '71234513', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('14', '6456789', 'Sonia', 'Baldivieso', 'Calle Oruro 145', '71234514', true, '2026-11-16T00:44:43.246Z');
insert into cliente (id, nit, nombre, apellido, direccion, telefono, activo, creado_en) values ('15', '6567890', 'Camila', 'Arce', 'Av. Moto Méndez 500', '71234515', true, '2026-11-16T00:44:43.246Z');

-- proveedor (5 filas)
insert into proveedor (id, nombre_empresa, nit, telefono, email, creado_en) values ('1', 'Distribuidora Andina de Belleza', '1020304050', '66445577', 'ventas@andinabelleza.bo', '2026-11-16T00:44:43.246Z');
insert into proveedor (id, nombre_empresa, nit, telefono, email, creado_en) values ('2', 'Importadora Cosmética del Sur', '2030405060', '66334455', 'compras@cosmeticadelsur.bo', '2026-11-16T00:44:43.246Z');
insert into proveedor (id, nombre_empresa, nit, telefono, email, creado_en) values ('3', 'Mayorista Glam Bolivia', '3040506070', '66223344', 'info@glambolivia.bo', '2026-11-16T00:44:43.246Z');
insert into proveedor (id, nombre_empresa, nit, telefono, email, creado_en) values ('4', 'Distribuidora Tarija Beauty', '4050607080', '66112233', 'pedidos@tarijabeauty.bo', '2026-11-16T00:44:43.246Z');
insert into proveedor (id, nombre_empresa, nit, telefono, email, creado_en) values ('5', 'Nova Cosmetics SRL', '5060708090', '66001122', 'contacto@novacosmetics.bo', '2026-11-16T00:44:43.246Z');

-- categoria (8 filas)
insert into categoria (id, nombre, descripcion) values ('1', 'Maquillaje', 'Bases, labiales, sombras y productos de color');
insert into categoria (id, nombre, descripcion) values ('2', 'Cuidado de la piel', 'Cremas, sérums, protectores y limpiadores faciales');
insert into categoria (id, nombre, descripcion) values ('3', 'Perfumes', 'Fragancias femeninas y body splash');
insert into categoria (id, nombre, descripcion) values ('4', 'Cuidado capilar', 'Shampoo, acondicionador, mascarillas y tintes');
insert into categoria (id, nombre, descripcion) values ('5', 'Cuidado personal', 'Cremas corporales, desodorantes e higiene');
insert into categoria (id, nombre, descripcion) values ('6', 'Accesorios de belleza', 'Brochas, esponjas y organizadores');
insert into categoria (id, nombre, descripcion) values ('7', 'Uñas', 'Esmaltes y tratamientos para uñas');
insert into categoria (id, nombre, descripcion) values ('8', 'Joyería', 'Aretes, collares y pulseras');

-- producto (40 filas)
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('1', 'MAQ-001', 'Base líquida matte 30 ml', 'Maybelline', null, '1', '1', '45.00', '79.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('2', 'MAQ-002', 'Labial mate larga duración', 'Maybelline', null, '1', '1', '28.00', '49.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('3', 'MAQ-003', 'Máscara de pestañas volumen', 'Rimmel', null, '1', '1', '32.00', '59.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('4', 'MAQ-004', 'Paleta de sombras 12 tonos', 'Revlon', null, '1', '2', '68.00', '119.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('5', 'MAQ-005', 'Rubor en polvo rosé', 'L''Oréal Paris', null, '1', '2', '38.00', '69.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('6', 'MAQ-006', 'Delineador de ojos negro', 'Maybelline', null, '1', '1', '22.00', '39.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('7', 'MAQ-007', 'Corrector de ojeras', 'Vogue', null, '1', '3', '26.00', '45.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('8', 'MAQ-008', 'Polvo compacto natural', 'Rimmel', null, '1', '1', '30.00', '55.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('9', 'PIE-001', 'Crema hidratante facial 50 ml', 'Nivea', null, '2', '2', '42.00', '72.00', '2026-12-11T04:00:00.000Z', true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('10', 'PIE-002', 'Sérum vitamina C 30 ml', 'CeraVe', null, '2', '4', '85.00', '145.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('11', 'PIE-003', 'Protector solar FPS 50', 'Eucerin', null, '2', '4', '78.00', '135.00', '2027-01-07T04:00:00.000Z', true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('12', 'PIE-004', 'Agua micelar 400 ml', 'Garnier', null, '2', '5', '35.00', '62.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('13', 'PIE-005', 'Crema antiarrugas de noche', 'L''Oréal Paris', null, '2', '2', '92.00', '158.00', '2026-12-24T04:00:00.000Z', true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('14', 'PIE-006', 'Gel limpiador facial', 'CeraVe', null, '2', '4', '55.00', '95.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('15', 'PER-001', 'Perfume floral 50 ml', 'Esika', null, '3', '3', '95.00', '165.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('16', 'PER-002', 'Eau de toilette cítrico', 'Cyzone', null, '3', '3', '78.00', '139.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('17', 'PER-003', 'Perfume amaderado 100 ml', 'Natura', null, '3', '5', '130.00', '219.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('18', 'PER-004', 'Body splash frutal 200 ml', 'Cyzone', null, '3', '3', '45.00', '79.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('19', 'CAP-001', 'Shampoo reparador 400 ml', 'Sedal', null, '4', '1', '28.00', '49.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('20', 'CAP-002', 'Acondicionador hidratante', 'Dove', null, '4', '1', '30.00', '55.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('21', 'CAP-003', 'Mascarilla capilar keratina', 'Pantene', null, '4', '2', '38.00', '68.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('22', 'CAP-004', 'Aceite capilar 100 ml', 'Natura', null, '4', '5', '48.00', '85.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('23', 'CAP-005', 'Tinte permanente castaño', 'Garnier', null, '4', '5', '32.00', '58.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('24', 'CPE-001', 'Jabón líquido íntimo', 'Nosotras', null, '5', '1', '18.00', '32.00', '2026-12-04T04:00:00.000Z', true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('25', 'CPE-002', 'Crema corporal karité 250 ml', 'Nivea', null, '5', '2', '40.00', '68.00', '2026-12-31T04:00:00.000Z', true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('26', 'CPE-003', 'Exfoliante corporal azúcar', 'Unique', null, '5', '3', '34.00', '59.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('27', 'CPE-004', 'Desodorante roll-on', 'Rexona', null, '5', '1', '16.00', '29.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('28', 'ACC-001', 'Brocha difuminadora', 'Unique', null, '6', '3', '20.00', '38.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('29', 'ACC-002', 'Set de esponjas de maquillaje', 'Yanbal', null, '6', '3', '15.00', '28.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('30', 'ACC-003', 'Rizador de pestañas', 'Unique', null, '6', '4', '18.00', '32.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('31', 'ACC-004', 'Neceser organizador', 'Vogue', null, '6', '4', '35.00', '65.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('32', 'UNA-001', 'Esmalte gel rojo', 'Vogue', null, '7', '1', '14.00', '26.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('33', 'UNA-002', 'Esmalte nude larga duración', 'Unique', null, '7', '3', '14.00', '26.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('34', 'UNA-003', 'Kit de limpieza de uñas', 'Unique', null, '7', '3', '22.00', '39.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('35', 'UNA-004', 'Base fortalecedora', 'Vogue', null, '7', '1', '16.00', '29.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('36', 'JOY-001', 'Aretes dorados con flor', 'Ámbar', null, '8', '2', '25.00', '45.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('37', 'JOY-002', 'Collar cadena fina', 'Ámbar', null, '8', '2', '30.00', '55.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('38', 'JOY-003', 'Pulsera ajustable', 'Ámbar', null, '8', '2', '22.00', '42.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('39', 'PER-005', 'Perfume mini 15 ml', 'Esika', null, '3', '3', '35.00', '62.00', null, true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');
insert into producto (id, codigo, nombre, marca, descripcion, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento, activo, creado_en, actualizado_en) values ('40', 'PIE-007', 'Contorno de ojos', 'Nivea', null, '2', '2', '48.00', '85.00', '2026-12-16T04:00:00.000Z', true, '2026-11-16T00:44:43.246Z', '2026-11-16T00:44:43.246Z');

-- inventario (40 filas)
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('1', '1', '38', '10', 'Estante B', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('2', '2', '47', '12', 'Vitrina', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('3', '3', '59', '15', 'Depósito', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('4', '4', '68', '17', 'Estante A', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('5', '5', '27', '28', 'Estante B', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('6', '6', '39', '10', 'Vitrina', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('7', '7', '48', '54', 'Depósito', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('8', '8', '57', '14', 'Estante A', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('9', '9', '69', '17', 'Estante B', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('10', '10', '28', '29', 'Vitrina', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('11', '11', '37', '9', 'Depósito', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('12', '12', '49', '12', 'Estante A', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('13', '13', '58', '15', 'Estante B', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('14', '14', '67', '73', 'Vitrina', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('15', '15', '29', '30', 'Depósito', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('16', '16', '36', '9', 'Estante A', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('17', '17', '46', '12', 'Estante B', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('18', '18', '57', '14', 'Vitrina', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('19', '19', '67', '17', 'Depósito', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('20', '20', '25', '26', 'Estante A', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('21', '21', '38', '44', 'Estante B', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('22', '22', '46', '12', 'Vitrina', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('23', '23', '56', '14', 'Depósito', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('24', '24', '67', '17', 'Estante A', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('25', '25', '27', '28', 'Estante B', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('26', '26', '38', '10', 'Vitrina', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('27', '27', '49', '12', 'Depósito', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('28', '28', '58', '64', 'Estante A', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('29', '29', '69', '17', 'Estante B', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('30', '30', '28', '29', 'Vitrina', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('31', '31', '39', '10', 'Depósito', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('32', '32', '48', '12', 'Estante A', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('33', '33', '59', '15', 'Estante B', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('34', '34', '68', '17', 'Vitrina', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('35', '35', '29', '35', 'Depósito', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('36', '36', '38', '10', 'Estante A', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('37', '37', '49', '12', 'Estante B', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('38', '38', '58', '15', 'Vitrina', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('39', '39', '69', '17', 'Depósito', '2026-11-16T00:44:43.246Z');
insert into inventario (id, producto_id, stock_actual, stock_minimo, ubicacion, actualizado_en) values ('40', '40', '28', '29', 'Estante A', '2026-11-16T00:44:43.246Z');

-- compra (6 filas)
insert into compra (id, numero, fecha, proveedor_id, estado, total, usuario_solicita_id, usuario_aprueba_id, fecha_aprobacion, fecha_recepcion, observacion) values ('1', '1001', '2026-10-15T00:44:43.246Z', '1', 'registrada', '20490.00', '3', '1', '2026-10-16T00:44:43.246Z', '2026-10-17T00:44:43.246Z', 'Reposición de maquillaje');
insert into compra (id, numero, fecha, proveedor_id, estado, total, usuario_solicita_id, usuario_aprueba_id, fecha_aprobacion, fecha_recepcion, observacion) values ('2', '1002', '2026-10-19T00:44:43.246Z', '2', 'registrada', '32270.00', '3', '1', '2026-10-20T00:44:43.246Z', '2026-10-21T00:44:43.246Z', 'Reposición de cuidado de la piel');
insert into compra (id, numero, fecha, proveedor_id, estado, total, usuario_solicita_id, usuario_aprueba_id, fecha_aprobacion, fecha_recepcion, observacion) values ('3', '1003', '2026-10-23T00:44:43.246Z', '3', 'registrada', '13250.00', '3', '1', '2026-10-24T00:44:43.246Z', '2026-10-25T00:44:43.246Z', 'Reposición de perfumes y cuidado capilar');
insert into compra (id, numero, fecha, proveedor_id, estado, total, usuario_solicita_id, usuario_aprueba_id, fecha_aprobacion, fecha_recepcion, observacion) values ('4', '1004', '2026-10-27T00:44:43.246Z', '4', 'registrada', '12670.00', '3', '1', '2026-10-28T00:44:43.246Z', '2026-10-29T00:44:43.246Z', 'Reposición de cuidado personal, accesorios y uñas');
insert into compra (id, numero, fecha, proveedor_id, estado, total, usuario_solicita_id, usuario_aprueba_id, fecha_aprobacion, fecha_recepcion, observacion) values ('5', '1005', '2026-11-13T00:44:43.246Z', '5', 'pendiente', '7425.00', '2', null, null, null, 'Pedido de reposición de productos con bajo stock');
insert into compra (id, numero, fecha, proveedor_id, estado, total, usuario_solicita_id, usuario_aprueba_id, fecha_aprobacion, fecha_recepcion, observacion) values ('6', '1006', '2026-11-15T00:44:43.246Z', '1', 'aprobada', '2960.00', '3', '1', '2026-11-15T00:44:43.246Z', null, 'Pedido aprobado pendiente de recepción');

-- detalle_compra (50 filas)
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('1', '1', '1', '40', '45.00', '1800.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('2', '1', '2', '50', '28.00', '1400.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('3', '1', '3', '60', '32.00', '1920.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('4', '1', '4', '70', '68.00', '4760.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('5', '1', '5', '30', '38.00', '1140.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('6', '1', '6', '40', '22.00', '880.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('7', '1', '7', '50', '26.00', '1300.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('8', '1', '8', '60', '30.00', '1800.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('9', '1', '9', '70', '42.00', '2940.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('10', '1', '10', '30', '85.00', '2550.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('11', '2', '11', '40', '78.00', '3120.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('12', '2', '12', '50', '35.00', '1750.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('13', '2', '13', '60', '92.00', '5520.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('14', '2', '14', '70', '55.00', '3850.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('15', '2', '15', '30', '95.00', '2850.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('16', '2', '16', '40', '78.00', '3120.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('17', '2', '17', '50', '130.00', '6500.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('18', '2', '18', '60', '45.00', '2700.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('19', '2', '19', '70', '28.00', '1960.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('20', '2', '20', '30', '30.00', '900.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('21', '3', '21', '40', '38.00', '1520.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('22', '3', '22', '50', '48.00', '2400.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('23', '3', '23', '60', '32.00', '1920.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('24', '3', '24', '70', '18.00', '1260.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('25', '3', '25', '30', '40.00', '1200.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('26', '3', '26', '40', '34.00', '1360.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('27', '3', '27', '50', '16.00', '800.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('28', '3', '28', '60', '20.00', '1200.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('29', '3', '29', '70', '15.00', '1050.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('30', '3', '30', '30', '18.00', '540.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('31', '4', '31', '40', '35.00', '1400.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('32', '4', '32', '50', '14.00', '700.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('33', '4', '33', '60', '14.00', '840.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('34', '4', '34', '70', '22.00', '1540.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('35', '4', '35', '30', '16.00', '480.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('36', '4', '36', '40', '25.00', '1000.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('37', '4', '37', '50', '30.00', '1500.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('38', '4', '38', '60', '22.00', '1320.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('39', '4', '39', '70', '35.00', '2450.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('40', '4', '40', '30', '48.00', '1440.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('41', '5', '2', '25', '28.00', '700.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('42', '5', '10', '25', '85.00', '2125.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('43', '5', '17', '25', '130.00', '3250.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('44', '5', '25', '25', '40.00', '1000.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('45', '5', '33', '25', '14.00', '350.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('46', '6', '5', '20', '38.00', '760.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('47', '6', '12', '20', '35.00', '700.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('48', '6', '20', '20', '30.00', '600.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('49', '6', '28', '20', '20.00', '400.00');
insert into detalle_compra (id, compra_id, producto_id, cantidad, precio_unitario, subtotal) values ('50', '6', '36', '20', '25.00', '500.00');

-- venta (25 filas)
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('1', '1001', '2026-11-15T00:07:43.246Z', 'mostrador', '2', '4', 'registrada', '436.00', '440.00', '4.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('2', '1002', '2026-11-13T23:30:43.246Z', 'mostrador', '3', '4', 'registrada', '366.00', '370.00', '4.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('3', '1003', '2026-11-12T22:53:43.246Z', 'linea', '4', '4', 'registrada', '217.00', '220.00', '3.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('4', '1004', '2026-11-11T22:16:43.246Z', 'mostrador', '5', '4', 'registrada', '287.00', '290.00', '3.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('5', '1005', '2026-11-10T21:39:43.246Z', 'mostrador', '6', '4', 'registrada', '317.00', '320.00', '3.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('6', '1006', '2026-11-09T21:02:43.246Z', 'linea', '7', '4', 'registrada', '107.00', '110.00', '3.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('7', '1007', '2026-11-08T20:25:43.246Z', 'mostrador', '8', '4', 'registrada', '260.00', '260.00', '0.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('8', '1008', '2026-11-07T19:48:43.246Z', 'mostrador', '9', '4', 'registrada', '223.00', '230.00', '7.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('9', '1009', '2026-11-06T19:11:43.246Z', 'linea', '10', '4', 'registrada', '136.00', '140.00', '4.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('10', '1010', '2026-11-05T18:34:43.246Z', 'mostrador', '11', '4', 'registrada', '358.00', '360.00', '2.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('11', '1011', '2026-11-04T17:57:43.246Z', 'mostrador', '12', '4', 'registrada', '523.00', '530.00', '7.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('12', '1012', '2026-11-03T17:20:43.246Z', 'linea', '13', '4', 'registrada', '91.00', '100.00', '9.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('13', '1013', '2026-11-02T16:43:43.246Z', 'mostrador', '14', '4', 'registrada', '392.00', '400.00', '8.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('14', '1014', '2026-11-01T16:06:43.246Z', 'mostrador', '15', '4', 'registrada', '313.00', '320.00', '7.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('15', '1015', '2026-11-15T15:29:43.246Z', 'linea', '1', '4', 'registrada', '229.00', '230.00', '1.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('16', '1016', '2026-11-14T14:52:43.246Z', 'mostrador', '2', '4', 'registrada', '343.00', '350.00', '7.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('17', '1017', '2026-11-14T00:15:43.246Z', 'mostrador', '3', '4', 'registrada', '709.00', '710.00', '1.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('18', '1018', '2026-11-12T23:38:43.246Z', 'linea', '4', '4', 'registrada', '105.00', '110.00', '5.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('19', '1019', '2026-11-11T23:01:43.246Z', 'mostrador', '5', '4', 'registrada', '176.00', '180.00', '4.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('20', '1020', '2026-11-10T22:24:43.246Z', 'mostrador', '6', '4', 'registrada', '194.00', '200.00', '6.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('21', '1021', '2026-11-09T21:47:43.246Z', 'linea', '7', '4', 'registrada', '158.00', '160.00', '2.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('22', '1022', '2026-11-08T21:10:43.246Z', 'mostrador', '8', '4', 'registrada', '225.00', '230.00', '5.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('23', '1023', '2026-11-07T20:33:43.246Z', 'mostrador', '9', '4', 'registrada', '258.00', '260.00', '2.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('24', '1024', '2026-11-06T19:56:43.246Z', 'linea', '10', '4', 'registrada', '94.00', '100.00', '6.00', '2026-11-16T00:44:43.246Z');
insert into venta (id, numero, fecha, modalidad, cliente_id, usuario_id, estado, total, monto_pagado, cambio, creado_en) values ('25', '1025', '2026-11-05T19:19:43.246Z', 'mostrador', '11', '4', 'registrada', '306.00', '310.00', '4.00', '2026-11-16T00:44:43.246Z');

-- detalle_venta (50 filas)
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('1', '1', '1', '2', '79.00', '158.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('2', '1', '16', '2', '139.00', '278.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('3', '2', '2', '3', '49.00', '147.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('4', '2', '17', '1', '219.00', '219.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('5', '3', '3', '1', '59.00', '59.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('6', '3', '18', '2', '79.00', '158.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('7', '4', '4', '2', '119.00', '238.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('8', '4', '19', '1', '49.00', '49.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('9', '5', '5', '3', '69.00', '207.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('10', '5', '20', '2', '55.00', '110.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('11', '6', '6', '1', '39.00', '39.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('12', '6', '21', '1', '68.00', '68.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('13', '7', '7', '2', '45.00', '90.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('14', '7', '22', '2', '85.00', '170.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('15', '8', '8', '3', '55.00', '165.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('16', '8', '23', '1', '58.00', '58.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('17', '9', '9', '1', '72.00', '72.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('18', '9', '24', '2', '32.00', '64.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('19', '10', '10', '2', '145.00', '290.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('20', '10', '25', '1', '68.00', '68.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('21', '11', '11', '3', '135.00', '405.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('22', '11', '26', '2', '59.00', '118.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('23', '12', '12', '1', '62.00', '62.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('24', '12', '27', '1', '29.00', '29.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('25', '13', '13', '2', '158.00', '316.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('26', '13', '28', '2', '38.00', '76.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('27', '14', '14', '3', '95.00', '285.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('28', '14', '29', '1', '28.00', '28.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('29', '15', '15', '1', '165.00', '165.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('30', '15', '30', '2', '32.00', '64.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('31', '16', '16', '2', '139.00', '278.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('32', '16', '31', '1', '65.00', '65.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('33', '17', '17', '3', '219.00', '657.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('34', '17', '32', '2', '26.00', '52.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('35', '18', '18', '1', '79.00', '79.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('36', '18', '33', '1', '26.00', '26.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('37', '19', '19', '2', '49.00', '98.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('38', '19', '34', '2', '39.00', '78.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('39', '20', '20', '3', '55.00', '165.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('40', '20', '35', '1', '29.00', '29.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('41', '21', '21', '1', '68.00', '68.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('42', '21', '36', '2', '45.00', '90.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('43', '22', '22', '2', '85.00', '170.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('44', '22', '37', '1', '55.00', '55.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('45', '23', '23', '3', '58.00', '174.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('46', '23', '38', '2', '42.00', '84.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('47', '24', '24', '1', '32.00', '32.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('48', '24', '39', '1', '62.00', '62.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('49', '25', '25', '2', '68.00', '136.00');
insert into detalle_venta (id, venta_id, producto_id, cantidad, precio_unitario, subtotal) values ('50', '25', '40', '2', '85.00', '170.00');

-- factura (25 filas)
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('1', '1001', '2026-11-15T00:07:43.246Z', '436.00', '1', '5234567', 'Ana Gutiérrez', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('2', '1002', '2026-11-13T23:30:43.246Z', '366.00', '2', '5345678', 'Silvia Romero', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('3', '1003', '2026-11-12T22:53:43.246Z', '217.00', '3', '5456789', 'Daniela Vargas', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('4', '1004', '2026-11-11T22:16:43.246Z', '287.00', '4', '5567890', 'Lucía Torrez', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('5', '1005', '2026-11-10T21:39:43.246Z', '317.00', '5', '5678901', 'Carla Mendoza', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('6', '1006', '2026-11-09T21:02:43.246Z', '107.00', '6', '5789012', 'Rocío Aguilar', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('7', '1007', '2026-11-08T20:25:43.246Z', '260.00', '7', '5890123', 'Paola Céspedes', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('8', '1008', '2026-11-07T19:48:43.246Z', '223.00', '8', '5901234', 'Verónica Rojas', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('9', '1009', '2026-11-06T19:11:43.246Z', '136.00', '9', '6012345', 'Gabriela Quispe', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('10', '1010', '2026-11-05T18:34:43.246Z', '358.00', '10', '6123456', 'Marisol Chávez', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('11', '1011', '2026-11-04T17:57:43.246Z', '523.00', '11', '6234567', 'Nadia Tejerina', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('12', '1012', '2026-11-03T17:20:43.246Z', '91.00', '12', '6345678', 'Andrea Villarroel', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('13', '1013', '2026-11-02T16:43:43.246Z', '392.00', '13', '6456789', 'Sonia Baldivieso', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('14', '1014', '2026-11-01T16:06:43.246Z', '313.00', '14', '6567890', 'Camila Arce', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('15', '1015', '2026-11-15T15:29:43.246Z', '229.00', '15', '5123456', 'María Fernández', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('16', '1016', '2026-11-14T14:52:43.246Z', '343.00', '16', '5234567', 'Ana Gutiérrez', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('17', '1017', '2026-11-14T00:15:43.246Z', '709.00', '17', '5345678', 'Silvia Romero', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('18', '1018', '2026-11-12T23:38:43.246Z', '105.00', '18', '5456789', 'Daniela Vargas', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('19', '1019', '2026-11-11T23:01:43.246Z', '176.00', '19', '5567890', 'Lucía Torrez', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('20', '1020', '2026-11-10T22:24:43.246Z', '194.00', '20', '5678901', 'Carla Mendoza', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('21', '1021', '2026-11-09T21:47:43.246Z', '158.00', '21', '5789012', 'Rocío Aguilar', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('22', '1022', '2026-11-08T21:10:43.246Z', '225.00', '22', '5890123', 'Paola Céspedes', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('23', '1023', '2026-11-07T20:33:43.246Z', '258.00', '23', '5901234', 'Verónica Rojas', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('24', '1024', '2026-11-06T19:56:43.246Z', '94.00', '24', '6012345', 'Gabriela Quispe', 'emitida');
insert into factura (id, numero, fecha, monto, venta_id, nit_cliente, razon_social, estado) values ('25', '1025', '2026-11-05T19:19:43.246Z', '306.00', '25', '6123456', 'Marisol Chávez', 'emitida');

-- devolucion: sin registros

-- movimiento_inventario (90 filas)
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('1', '1', 'entrada', '40', '40', 'compra', '1', '3', '2026-10-17T00:44:43.246Z', 'Ingreso por compra 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('2', '2', 'entrada', '50', '50', 'compra', '1', '3', '2026-10-17T00:44:43.246Z', 'Ingreso por compra 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('3', '3', 'entrada', '60', '60', 'compra', '1', '3', '2026-10-17T00:44:43.246Z', 'Ingreso por compra 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('4', '4', 'entrada', '70', '70', 'compra', '1', '3', '2026-10-17T00:44:43.246Z', 'Ingreso por compra 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('5', '5', 'entrada', '30', '30', 'compra', '1', '3', '2026-10-17T00:44:43.246Z', 'Ingreso por compra 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('6', '6', 'entrada', '40', '40', 'compra', '1', '3', '2026-10-17T00:44:43.246Z', 'Ingreso por compra 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('7', '7', 'entrada', '50', '50', 'compra', '1', '3', '2026-10-17T00:44:43.246Z', 'Ingreso por compra 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('8', '8', 'entrada', '60', '60', 'compra', '1', '3', '2026-10-17T00:44:43.246Z', 'Ingreso por compra 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('9', '9', 'entrada', '70', '70', 'compra', '1', '3', '2026-10-17T00:44:43.246Z', 'Ingreso por compra 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('10', '10', 'entrada', '30', '30', 'compra', '1', '3', '2026-10-17T00:44:43.246Z', 'Ingreso por compra 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('11', '11', 'entrada', '40', '40', 'compra', '2', '3', '2026-10-21T00:44:43.246Z', 'Ingreso por compra 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('12', '12', 'entrada', '50', '50', 'compra', '2', '3', '2026-10-21T00:44:43.246Z', 'Ingreso por compra 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('13', '13', 'entrada', '60', '60', 'compra', '2', '3', '2026-10-21T00:44:43.246Z', 'Ingreso por compra 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('14', '14', 'entrada', '70', '70', 'compra', '2', '3', '2026-10-21T00:44:43.246Z', 'Ingreso por compra 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('15', '15', 'entrada', '30', '30', 'compra', '2', '3', '2026-10-21T00:44:43.246Z', 'Ingreso por compra 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('16', '16', 'entrada', '40', '40', 'compra', '2', '3', '2026-10-21T00:44:43.246Z', 'Ingreso por compra 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('17', '17', 'entrada', '50', '50', 'compra', '2', '3', '2026-10-21T00:44:43.246Z', 'Ingreso por compra 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('18', '18', 'entrada', '60', '60', 'compra', '2', '3', '2026-10-21T00:44:43.246Z', 'Ingreso por compra 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('19', '19', 'entrada', '70', '70', 'compra', '2', '3', '2026-10-21T00:44:43.246Z', 'Ingreso por compra 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('20', '20', 'entrada', '30', '30', 'compra', '2', '3', '2026-10-21T00:44:43.246Z', 'Ingreso por compra 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('21', '21', 'entrada', '40', '40', 'compra', '3', '3', '2026-10-25T00:44:43.246Z', 'Ingreso por compra 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('22', '22', 'entrada', '50', '50', 'compra', '3', '3', '2026-10-25T00:44:43.246Z', 'Ingreso por compra 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('23', '23', 'entrada', '60', '60', 'compra', '3', '3', '2026-10-25T00:44:43.246Z', 'Ingreso por compra 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('24', '24', 'entrada', '70', '70', 'compra', '3', '3', '2026-10-25T00:44:43.246Z', 'Ingreso por compra 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('25', '25', 'entrada', '30', '30', 'compra', '3', '3', '2026-10-25T00:44:43.246Z', 'Ingreso por compra 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('26', '26', 'entrada', '40', '40', 'compra', '3', '3', '2026-10-25T00:44:43.246Z', 'Ingreso por compra 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('27', '27', 'entrada', '50', '50', 'compra', '3', '3', '2026-10-25T00:44:43.246Z', 'Ingreso por compra 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('28', '28', 'entrada', '60', '60', 'compra', '3', '3', '2026-10-25T00:44:43.246Z', 'Ingreso por compra 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('29', '29', 'entrada', '70', '70', 'compra', '3', '3', '2026-10-25T00:44:43.246Z', 'Ingreso por compra 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('30', '30', 'entrada', '30', '30', 'compra', '3', '3', '2026-10-25T00:44:43.246Z', 'Ingreso por compra 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('31', '31', 'entrada', '40', '40', 'compra', '4', '3', '2026-10-29T00:44:43.246Z', 'Ingreso por compra 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('32', '32', 'entrada', '50', '50', 'compra', '4', '3', '2026-10-29T00:44:43.246Z', 'Ingreso por compra 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('33', '33', 'entrada', '60', '60', 'compra', '4', '3', '2026-10-29T00:44:43.246Z', 'Ingreso por compra 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('34', '34', 'entrada', '70', '70', 'compra', '4', '3', '2026-10-29T00:44:43.246Z', 'Ingreso por compra 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('35', '35', 'entrada', '30', '30', 'compra', '4', '3', '2026-10-29T00:44:43.246Z', 'Ingreso por compra 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('36', '36', 'entrada', '40', '40', 'compra', '4', '3', '2026-10-29T00:44:43.246Z', 'Ingreso por compra 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('37', '37', 'entrada', '50', '50', 'compra', '4', '3', '2026-10-29T00:44:43.246Z', 'Ingreso por compra 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('38', '38', 'entrada', '60', '60', 'compra', '4', '3', '2026-10-29T00:44:43.246Z', 'Ingreso por compra 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('39', '39', 'entrada', '70', '70', 'compra', '4', '3', '2026-10-29T00:44:43.246Z', 'Ingreso por compra 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('40', '40', 'entrada', '30', '30', 'compra', '4', '3', '2026-10-29T00:44:43.246Z', 'Ingreso por compra 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('41', '1', 'salida', '2', '38', 'venta', '1', '4', '2026-11-15T00:07:43.246Z', 'Salida por venta 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('42', '16', 'salida', '2', '36', 'venta', '1', '4', '2026-11-15T00:07:43.246Z', 'Salida por venta 1001');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('43', '2', 'salida', '3', '47', 'venta', '2', '4', '2026-11-13T23:30:43.246Z', 'Salida por venta 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('44', '17', 'salida', '1', '49', 'venta', '2', '4', '2026-11-13T23:30:43.246Z', 'Salida por venta 1002');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('45', '3', 'salida', '1', '59', 'venta', '3', '4', '2026-11-12T22:53:43.246Z', 'Salida por venta 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('46', '18', 'salida', '2', '58', 'venta', '3', '4', '2026-11-12T22:53:43.246Z', 'Salida por venta 1003');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('47', '4', 'salida', '2', '68', 'venta', '4', '4', '2026-11-11T22:16:43.246Z', 'Salida por venta 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('48', '19', 'salida', '1', '69', 'venta', '4', '4', '2026-11-11T22:16:43.246Z', 'Salida por venta 1004');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('49', '5', 'salida', '3', '27', 'venta', '5', '4', '2026-11-10T21:39:43.246Z', 'Salida por venta 1005');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('50', '20', 'salida', '2', '28', 'venta', '5', '4', '2026-11-10T21:39:43.246Z', 'Salida por venta 1005');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('51', '6', 'salida', '1', '39', 'venta', '6', '4', '2026-11-09T21:02:43.246Z', 'Salida por venta 1006');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('52', '21', 'salida', '1', '39', 'venta', '6', '4', '2026-11-09T21:02:43.246Z', 'Salida por venta 1006');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('53', '7', 'salida', '2', '48', 'venta', '7', '4', '2026-11-08T20:25:43.246Z', 'Salida por venta 1007');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('54', '22', 'salida', '2', '48', 'venta', '7', '4', '2026-11-08T20:25:43.246Z', 'Salida por venta 1007');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('55', '8', 'salida', '3', '57', 'venta', '8', '4', '2026-11-07T19:48:43.246Z', 'Salida por venta 1008');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('56', '23', 'salida', '1', '59', 'venta', '8', '4', '2026-11-07T19:48:43.246Z', 'Salida por venta 1008');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('57', '9', 'salida', '1', '69', 'venta', '9', '4', '2026-11-06T19:11:43.246Z', 'Salida por venta 1009');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('58', '24', 'salida', '2', '68', 'venta', '9', '4', '2026-11-06T19:11:43.246Z', 'Salida por venta 1009');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('59', '10', 'salida', '2', '28', 'venta', '10', '4', '2026-11-05T18:34:43.246Z', 'Salida por venta 1010');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('60', '25', 'salida', '1', '29', 'venta', '10', '4', '2026-11-05T18:34:43.246Z', 'Salida por venta 1010');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('61', '11', 'salida', '3', '37', 'venta', '11', '4', '2026-11-04T17:57:43.246Z', 'Salida por venta 1011');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('62', '26', 'salida', '2', '38', 'venta', '11', '4', '2026-11-04T17:57:43.246Z', 'Salida por venta 1011');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('63', '12', 'salida', '1', '49', 'venta', '12', '4', '2026-11-03T17:20:43.246Z', 'Salida por venta 1012');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('64', '27', 'salida', '1', '49', 'venta', '12', '4', '2026-11-03T17:20:43.246Z', 'Salida por venta 1012');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('65', '13', 'salida', '2', '58', 'venta', '13', '4', '2026-11-02T16:43:43.246Z', 'Salida por venta 1013');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('66', '28', 'salida', '2', '58', 'venta', '13', '4', '2026-11-02T16:43:43.246Z', 'Salida por venta 1013');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('67', '14', 'salida', '3', '67', 'venta', '14', '4', '2026-11-01T16:06:43.246Z', 'Salida por venta 1014');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('68', '29', 'salida', '1', '69', 'venta', '14', '4', '2026-11-01T16:06:43.246Z', 'Salida por venta 1014');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('69', '15', 'salida', '1', '29', 'venta', '15', '4', '2026-11-15T15:29:43.246Z', 'Salida por venta 1015');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('70', '30', 'salida', '2', '28', 'venta', '15', '4', '2026-11-15T15:29:43.246Z', 'Salida por venta 1015');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('71', '16', 'salida', '2', '38', 'venta', '16', '4', '2026-11-14T14:52:43.246Z', 'Salida por venta 1016');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('72', '31', 'salida', '1', '39', 'venta', '16', '4', '2026-11-14T14:52:43.246Z', 'Salida por venta 1016');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('73', '17', 'salida', '3', '46', 'venta', '17', '4', '2026-11-14T00:15:43.246Z', 'Salida por venta 1017');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('74', '32', 'salida', '2', '48', 'venta', '17', '4', '2026-11-14T00:15:43.246Z', 'Salida por venta 1017');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('75', '18', 'salida', '1', '57', 'venta', '18', '4', '2026-11-12T23:38:43.246Z', 'Salida por venta 1018');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('76', '33', 'salida', '1', '59', 'venta', '18', '4', '2026-11-12T23:38:43.246Z', 'Salida por venta 1018');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('77', '19', 'salida', '2', '67', 'venta', '19', '4', '2026-11-11T23:01:43.246Z', 'Salida por venta 1019');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('78', '34', 'salida', '2', '68', 'venta', '19', '4', '2026-11-11T23:01:43.246Z', 'Salida por venta 1019');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('79', '20', 'salida', '3', '25', 'venta', '20', '4', '2026-11-10T22:24:43.246Z', 'Salida por venta 1020');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('80', '35', 'salida', '1', '29', 'venta', '20', '4', '2026-11-10T22:24:43.246Z', 'Salida por venta 1020');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('81', '21', 'salida', '1', '38', 'venta', '21', '4', '2026-11-09T21:47:43.246Z', 'Salida por venta 1021');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('82', '36', 'salida', '2', '38', 'venta', '21', '4', '2026-11-09T21:47:43.246Z', 'Salida por venta 1021');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('83', '22', 'salida', '2', '46', 'venta', '22', '4', '2026-11-08T21:10:43.246Z', 'Salida por venta 1022');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('84', '37', 'salida', '1', '49', 'venta', '22', '4', '2026-11-08T21:10:43.246Z', 'Salida por venta 1022');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('85', '23', 'salida', '3', '56', 'venta', '23', '4', '2026-11-07T20:33:43.246Z', 'Salida por venta 1023');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('86', '38', 'salida', '2', '58', 'venta', '23', '4', '2026-11-07T20:33:43.246Z', 'Salida por venta 1023');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('87', '24', 'salida', '1', '67', 'venta', '24', '4', '2026-11-06T19:56:43.246Z', 'Salida por venta 1024');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('88', '39', 'salida', '1', '69', 'venta', '24', '4', '2026-11-06T19:56:43.246Z', 'Salida por venta 1024');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('89', '25', 'salida', '2', '27', 'venta', '25', '4', '2026-11-05T19:19:43.246Z', 'Salida por venta 1025');
insert into movimiento_inventario (id, producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, fecha, observacion) values ('90', '40', 'salida', '2', '28', 'venta', '25', '4', '2026-11-05T19:19:43.246Z', 'Salida por venta 1025');

-- reporte: sin registros

-- Sincronizar secuencias con los datos restaurados
select setval(pg_get_serial_sequence('rol', 'id'), coalesce((select max(id) from rol), 1));
select setval(pg_get_serial_sequence('rol_permiso', 'id'), coalesce((select max(id) from rol_permiso), 1));
select setval(pg_get_serial_sequence('usuario', 'id'), coalesce((select max(id) from usuario), 1));
select setval(pg_get_serial_sequence('cliente', 'id'), coalesce((select max(id) from cliente), 1));
select setval(pg_get_serial_sequence('proveedor', 'id'), coalesce((select max(id) from proveedor), 1));
select setval(pg_get_serial_sequence('categoria', 'id'), coalesce((select max(id) from categoria), 1));
select setval(pg_get_serial_sequence('producto', 'id'), coalesce((select max(id) from producto), 1));
select setval(pg_get_serial_sequence('inventario', 'id'), coalesce((select max(id) from inventario), 1));
select setval(pg_get_serial_sequence('compra', 'id'), coalesce((select max(id) from compra), 1));
select setval(pg_get_serial_sequence('detalle_compra', 'id'), coalesce((select max(id) from detalle_compra), 1));
select setval(pg_get_serial_sequence('venta', 'id'), coalesce((select max(id) from venta), 1));
select setval(pg_get_serial_sequence('detalle_venta', 'id'), coalesce((select max(id) from detalle_venta), 1));
select setval(pg_get_serial_sequence('factura', 'id'), coalesce((select max(id) from factura), 1));
select setval(pg_get_serial_sequence('devolucion', 'id'), coalesce((select max(id) from devolucion), 1));
select setval(pg_get_serial_sequence('movimiento_inventario', 'id'), coalesce((select max(id) from movimiento_inventario), 1));
select setval(pg_get_serial_sequence('reporte', 'id'), coalesce((select max(id) from reporte), 1));
select setval('compra_numero_seq', coalesce((select max(numero) from compra), 1000));
select setval('venta_numero_seq', coalesce((select max(numero) from venta), 1000));
select setval('factura_numero_seq', coalesce((select max(numero) from factura), 1000));
select setval('devolucion_numero_seq', coalesce((select max(numero) from devolucion), 1000));