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
-- Compras (R4) y numeración de comprobantes
-- ------------------------------------------------------------
-- Compras, ventas, facturas y devoluciones se numeran desde 1001.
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
-- Trigger compartido: pone actualizado_en = now() en cada update.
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
