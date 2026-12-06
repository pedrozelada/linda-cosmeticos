-- ============================================================
-- Linda Cosméticos — 03_seed.sql
-- Datos de demostración: catálogo, compras y ventas de los
-- últimos 30 días, con el kardex de inventario cuadrado.
--
-- Usuarios de prueba (todos con la contraseña: Linda2026*):
--   1 linda    Propietario
--   2 andrea   Encargada
--   3 rocio    Encargada de Inventario
--   4 carla    Cajera
--   5 valeria  Asesora
-- ============================================================

set search_path = public, extensions;

-- ------------------------------------------------------------
-- Roles y matriz de permisos (R1.3)
-- ------------------------------------------------------------
insert into rol (codigo, nombre, descripcion) values
  ('PROPIETARIO',          'Propietario',             'Administración general, compras, reportes y usuarios'),
  ('ENCARGADA',            'Encargada',               'Supervisión, productos, pedidos, reportes y devoluciones'),
  ('ENCARGADA_INVENTARIO', 'Encargada de Inventario', 'Registro de mercadería, productos y existencias'),
  ('CAJERA',               'Cajera',                  'Registro de ventas, facturación y solicitudes de devolución'),
  ('ASESORA',              'Asesora',                 'Consulta de disponibilidad y atención al cliente');

with matriz (codigo, modulo, ver, crear, editar, eliminar) as (
  values
    -- Propietario: acceso total
    ('PROPIETARIO','dashboard',true,true,true,true),
    ('PROPIETARIO','productos',true,true,true,true),
    ('PROPIETARIO','inventario',true,true,true,true),
    ('PROPIETARIO','compras',true,true,true,true),
    ('PROPIETARIO','ventas',true,true,true,true),
    ('PROPIETARIO','devoluciones',true,true,true,true),
    ('PROPIETARIO','reportes',true,true,true,true),
    ('PROPIETARIO','usuarios',true,true,true,true),
    -- Encargada
    ('ENCARGADA','dashboard',true,false,false,false),
    ('ENCARGADA','productos',true,true,true,false),
    ('ENCARGADA','inventario',true,true,true,false),
    ('ENCARGADA','compras',true,true,false,false),
    ('ENCARGADA','ventas',true,false,false,false),
    ('ENCARGADA','devoluciones',true,false,true,false),
    ('ENCARGADA','reportes',true,false,false,false),
    ('ENCARGADA','usuarios',true,false,false,false),
    -- Encargada de Inventario
    ('ENCARGADA_INVENTARIO','dashboard',true,false,false,false),
    ('ENCARGADA_INVENTARIO','productos',true,true,true,false),
    ('ENCARGADA_INVENTARIO','inventario',true,true,true,false),
    ('ENCARGADA_INVENTARIO','compras',true,true,true,false),
    ('ENCARGADA_INVENTARIO','ventas',true,false,false,false),
    ('ENCARGADA_INVENTARIO','devoluciones',true,false,false,false),
    ('ENCARGADA_INVENTARIO','reportes',true,false,false,false),
    ('ENCARGADA_INVENTARIO','usuarios',false,false,false,false),
    -- Cajera
    ('CAJERA','dashboard',true,false,false,false),
    ('CAJERA','productos',true,false,false,false),
    ('CAJERA','inventario',true,false,false,false),
    ('CAJERA','compras',false,false,false,false),
    ('CAJERA','ventas',true,true,false,false),
    ('CAJERA','devoluciones',true,true,true,false),
    ('CAJERA','reportes',false,false,false,false),
    ('CAJERA','usuarios',false,false,false,false),
    -- Asesora
    ('ASESORA','dashboard',true,false,false,false),
    ('ASESORA','productos',true,false,false,false),
    ('ASESORA','inventario',true,false,false,false),
    ('ASESORA','compras',false,false,false,false),
    ('ASESORA','ventas',true,false,false,false),
    ('ASESORA','devoluciones',false,false,false,false),
    ('ASESORA','reportes',false,false,false,false),
    ('ASESORA','usuarios',false,false,false,false)
)
insert into rol_permiso (rol_id, modulo, ver, crear, editar, eliminar)
select r.id, m.modulo::modulo_sistema, m.ver, m.crear, m.editar, m.eliminar
from matriz m
join rol r on r.codigo = m.codigo;

-- ------------------------------------------------------------
-- Usuarios (contraseña: Linda2026*)
-- ------------------------------------------------------------
insert into usuario (nombre, usuario, contrasena, email, telefono, rol_id) values
  ('Linda Colque Vargas', 'linda',   crypt('Linda2026*', gen_salt('bf', 10)), 'linda@lindacosmeticos.bo',   '70123456', (select id from rol where codigo = 'PROPIETARIO')),
  ('Andrea Salazar Rojas', 'andrea', crypt('Linda2026*', gen_salt('bf', 10)), 'andrea@lindacosmeticos.bo',  '71234567', (select id from rol where codigo = 'ENCARGADA')),
  ('Rocío Méndez Céspedes','rocio',  crypt('Linda2026*', gen_salt('bf', 10)), 'rocio@lindacosmeticos.bo',   '72345678', (select id from rol where codigo = 'ENCARGADA_INVENTARIO')),
  ('Carla Jiménez Torrez', 'carla',  crypt('Linda2026*', gen_salt('bf', 10)), 'carla@lindacosmeticos.bo',   '73456789', (select id from rol where codigo = 'CAJERA')),
  ('Valeria Ríos Aguilar', 'valeria',crypt('Linda2026*', gen_salt('bf', 10)), 'valeria@lindacosmeticos.bo', '74567890', (select id from rol where codigo = 'ASESORA'));

-- ------------------------------------------------------------
-- Categorías, proveedores y clientes
-- ------------------------------------------------------------
insert into categoria (nombre, descripcion) values
  ('Maquillaje',            'Bases, labiales, sombras y productos de color'),
  ('Cuidado de la piel',    'Cremas, sérums, protectores y limpiadores faciales'),
  ('Perfumes',              'Fragancias femeninas y body splash'),
  ('Cuidado capilar',       'Shampoo, acondicionador, mascarillas y tintes'),
  ('Cuidado personal',      'Cremas corporales, desodorantes e higiene'),
  ('Accesorios de belleza', 'Brochas, esponjas y organizadores'),
  ('Uñas',                  'Esmaltes y tratamientos para uñas'),
  ('Joyería',               'Aretes, collares y pulseras');

insert into proveedor (nombre_empresa, nit, telefono, email) values
  ('Distribuidora Andina de Belleza', '1020304050',  '66445577', 'ventas@andinabelleza.bo'),
  ('Importadora Cosmética del Sur',   '2030405060',  '66334455', 'compras@cosmeticadelsur.bo'),
  ('Mayorista Glam Bolivia',          '3040506070',  '66223344', 'info@glambolivia.bo'),
  ('Distribuidora Tarija Beauty',     '4050607080',  '66112233', 'pedidos@tarijabeauty.bo'),
  ('Nova Cosmetics SRL',              '5060708090',  '66001122', 'contacto@novacosmetics.bo');

insert into cliente (nit, nombre, apellido, direccion, telefono) values
  ('5123456','María',    'Fernández',  'Av. Belgrano 245',      '71234501'),
  ('5234567','Ana',      'Gutiérrez',  'Calle Sucre 112',       '71234502'),
  ('5345678','Silvia',   'Romero',     'Av. Las Américas 890',  '71234503'),
  ('5456789','Daniela',  'Vargas',     'Calle Bolívar 45',      '71234504'),
  ('5567890','Lucía',    'Torrez',     'Av. Panamericana 1300', '71234505'),
  ('5678901','Carla',    'Mendoza',    'Calle Junín 78',        '71234506'),
  ('5789012','Rocío',    'Aguilar',    'Av. Circunvalación 56', '71234507'),
  ('5890123','Paola',    'Céspedes',   'Calle Ingavi 231',      '71234508'),
  ('5901234','Verónica', 'Rojas',      'Av. Froilán Tejerina 12','71234509'),
  ('6012345','Gabriela', 'Quispe',     'Calle Colón 320',       '71234510'),
  ('6123456','Marisol',  'Chávez',     'Av. Ejército 410',      '71234511'),
  ('6234567','Nadia',    'Tejerina',   'Calle 15 de Abril 90',  '71234512'),
  ('6345678','Andrea',   'Villarroel', 'Av. Rojas 765',         '71234513'),
  ('6456789','Sonia',    'Baldivieso', 'Calle Oruro 145',       '71234514'),
  ('6567890','Camila',   'Arce',       'Av. Moto Méndez 500',   '71234515');

-- ------------------------------------------------------------
-- Productos (40) e inventario
-- ------------------------------------------------------------
insert into producto (codigo, nombre, marca, categoria_id, proveedor_id, precio_compra, precio_venta, fecha_vencimiento) values
  ('MAQ-001','Base líquida matte 30 ml',        'Maybelline',    1,1, 45.00,  79.00, null),
  ('MAQ-002','Labial mate larga duración',      'Maybelline',    1,1, 28.00,  49.00, null),
  ('MAQ-003','Máscara de pestañas volumen',     'Rimmel',        1,1, 32.00,  59.00, null),
  ('MAQ-004','Paleta de sombras 12 tonos',      'Revlon',        1,2, 68.00, 119.00, null),
  ('MAQ-005','Rubor en polvo rosé',             'L''Oréal Paris',1,2, 38.00,  69.00, null),
  ('MAQ-006','Delineador de ojos negro',        'Maybelline',    1,1, 22.00,  39.00, null),
  ('MAQ-007','Corrector de ojeras',             'Vogue',         1,3, 26.00,  45.00, null),
  ('MAQ-008','Polvo compacto natural',          'Rimmel',        1,1, 30.00,  55.00, null),
  ('PIE-001','Crema hidratante facial 50 ml',   'Nivea',         2,2, 42.00,  72.00, current_date + 25),
  ('PIE-002','Sérum vitamina C 30 ml',          'CeraVe',        2,4, 85.00, 145.00, null),
  ('PIE-003','Protector solar FPS 50',          'Eucerin',       2,4, 78.00, 135.00, current_date + 52),
  ('PIE-004','Agua micelar 400 ml',             'Garnier',       2,5, 35.00,  62.00, null),
  ('PIE-005','Crema antiarrugas de noche',      'L''Oréal Paris',2,2, 92.00, 158.00, current_date + 38),
  ('PIE-006','Gel limpiador facial',            'CeraVe',        2,4, 55.00,  95.00, null),
  ('PER-001','Perfume floral 50 ml',            'Esika',         3,3, 95.00, 165.00, null),
  ('PER-002','Eau de toilette cítrico',         'Cyzone',        3,3, 78.00, 139.00, null),
  ('PER-003','Perfume amaderado 100 ml',        'Natura',        3,5,130.00, 219.00, null),
  ('PER-004','Body splash frutal 200 ml',       'Cyzone',        3,3, 45.00,  79.00, null),
  ('CAP-001','Shampoo reparador 400 ml',        'Sedal',         4,1, 28.00,  49.00, null),
  ('CAP-002','Acondicionador hidratante',       'Dove',          4,1, 30.00,  55.00, null),
  ('CAP-003','Mascarilla capilar keratina',     'Pantene',       4,2, 38.00,  68.00, null),
  ('CAP-004','Aceite capilar 100 ml',           'Natura',        4,5, 48.00,  85.00, null),
  ('CAP-005','Tinte permanente castaño',        'Garnier',       4,5, 32.00,  58.00, null),
  ('CPE-001','Jabón líquido íntimo',            'Nosotras',      5,1, 18.00,  32.00, current_date + 18),
  ('CPE-002','Crema corporal karité 250 ml',    'Nivea',         5,2, 40.00,  68.00, current_date + 45),
  ('CPE-003','Exfoliante corporal azúcar',      'Unique',        5,3, 34.00,  59.00, null),
  ('CPE-004','Desodorante roll-on',             'Rexona',        5,1, 16.00,  29.00, null),
  ('ACC-001','Brocha difuminadora',             'Unique',        6,3, 20.00,  38.00, null),
  ('ACC-002','Set de esponjas de maquillaje',   'Yanbal',        6,3, 15.00,  28.00, null),
  ('ACC-003','Rizador de pestañas',             'Unique',        6,4, 18.00,  32.00, null),
  ('ACC-004','Neceser organizador',             'Vogue',         6,4, 35.00,  65.00, null),
  ('UNA-001','Esmalte gel rojo',                'Vogue',         7,1, 14.00,  26.00, null),
  ('UNA-002','Esmalte nude larga duración',     'Unique',        7,3, 14.00,  26.00, null),
  ('UNA-003','Kit de limpieza de uñas',         'Unique',        7,3, 22.00,  39.00, null),
  ('UNA-004','Base fortalecedora',              'Vogue',         7,1, 16.00,  29.00, null),
  ('JOY-001','Aretes dorados con flor',         'Ámbar',         8,2, 25.00,  45.00, null),
  ('JOY-002','Collar cadena fina',              'Ámbar',         8,2, 30.00,  55.00, null),
  ('JOY-003','Pulsera ajustable',               'Ámbar',         8,2, 22.00,  42.00, null),
  ('PER-005','Perfume mini 15 ml',              'Esika',         3,3, 35.00,  62.00, null),
  ('PIE-007','Contorno de ojos',                'Nivea',         2,2, 48.00,  85.00, current_date + 30);

-- El stock arranca en 0: lo define el kardex que se carga más abajo.
insert into inventario (producto_id, stock_actual, stock_minimo, ubicacion)
select p.id, 0, 0,
       case (p.id % 4) when 0 then 'Estante A' when 1 then 'Estante B' when 2 then 'Vitrina' else 'Depósito' end
from producto p;

-- ------------------------------------------------------------
-- Compras: 4 registradas (generan ingreso) + 1 pendiente + 1 aprobada
-- ------------------------------------------------------------
insert into compra (fecha, proveedor_id, estado, usuario_solicita_id, usuario_aprueba_id, fecha_aprobacion, fecha_recepcion, observacion) values
  (now() - interval '32 days', 1, 'registrada', 3, 1, now() - interval '31 days', now() - interval '30 days', 'Reposición de maquillaje'),
  (now() - interval '28 days', 2, 'registrada', 3, 1, now() - interval '27 days', now() - interval '26 days', 'Reposición de cuidado de la piel'),
  (now() - interval '24 days', 3, 'registrada', 3, 1, now() - interval '23 days', now() - interval '22 days', 'Reposición de perfumes y cuidado capilar'),
  (now() - interval '20 days', 4, 'registrada', 3, 1, now() - interval '19 days', now() - interval '18 days', 'Reposición de cuidado personal, accesorios y uñas'),
  (now() - interval '3 days',  5, 'pendiente', 2, null, null, null, 'Pedido de reposición de productos con bajo stock'),
  (now() - interval '1 day',   1, 'aprobada',  3, 1, now() - interval '1 day', null, 'Pedido aprobado pendiente de recepción');

-- Líneas de las compras registradas: 10 productos por compra
insert into detalle_compra (compra_id, producto_id, cantidad, precio_unitario, subtotal)
select c.id, p.id, 30 + (p.id % 5) * 10, p.precio_compra, (30 + (p.id % 5) * 10) * p.precio_compra
from compra c
join producto p on p.id > (c.id - 1) * 10 and p.id <= c.id * 10
where c.id <= 4;

-- Líneas de los pedidos pendiente/aprobado
insert into detalle_compra (compra_id, producto_id, cantidad, precio_unitario, subtotal)
select 5, p.id, 25, p.precio_compra, 25 * p.precio_compra
from producto p where p.id in (2, 10, 17, 25, 33);

insert into detalle_compra (compra_id, producto_id, cantidad, precio_unitario, subtotal)
select 6, p.id, 20, p.precio_compra, 20 * p.precio_compra
from producto p where p.id in (5, 12, 20, 28, 36);

update compra c
set total = coalesce((select sum(d.subtotal) from detalle_compra d where d.compra_id = c.id), 0);

-- ------------------------------------------------------------
-- Ventas de los últimos 15 días (2 productos por venta) + facturas
-- ------------------------------------------------------------
insert into venta (fecha, modalidad, cliente_id, usuario_id, estado)
select now()
         - ((v % 15) || ' days')::interval
         - ((v * 37 % 600) || ' minutes')::interval,
       (case when v % 3 = 0 then 'linea' else 'mostrador' end)::venta_modalidad,
       (v % 15) + 1,
       4,
       'registrada'
from generate_series(1, 25) as v;

insert into detalle_venta (venta_id, producto_id, cantidad, precio_unitario, subtotal)
select v.id, p.id, l.cantidad, p.precio_venta, round(l.cantidad * p.precio_venta, 2)
from venta v
cross join lateral (values
  (v.id,                               1 + (v.id % 3)),
  ((((v.id + 14) % 40) + 1)::int,      1 + (v.id % 2))
) as l(prod_id, cantidad)
join producto p on p.id = l.prod_id;

update venta v
set total = coalesce((select sum(d.subtotal) from detalle_venta d where d.venta_id = v.id), 0);

update venta
set monto_pagado = ceil(total / 10) * 10,
    cambio       = ceil(total / 10) * 10 - total;

insert into factura (fecha, monto, venta_id, nit_cliente, razon_social, estado)
select v.fecha, v.total, v.id, c.nit, c.nombre || ' ' || c.apellido, 'emitida'
from venta v
join cliente c on c.id = v.cliente_id;

-- ------------------------------------------------------------
-- Kardex: entradas por compras registradas y salidas por ventas
-- ------------------------------------------------------------
insert into movimiento_inventario (producto_id, tipo, cantidad, origen, referencia_id, usuario_id, fecha, observacion)
select d.producto_id, 'entrada', d.cantidad, 'compra', d.compra_id, 3, c.fecha_recepcion,
       'Ingreso por compra ' || c.numero
from detalle_compra d
join compra c on c.id = d.compra_id
where c.estado = 'registrada';

insert into movimiento_inventario (producto_id, tipo, cantidad, origen, referencia_id, usuario_id, fecha, observacion)
select d.producto_id, 'salida', d.cantidad, 'venta', d.venta_id, 4, v.fecha,
       'Salida por venta ' || v.numero
from detalle_venta d
join venta v on v.id = d.venta_id;

-- Saldo corrido por producto
with calc as (
  select id,
         sum(case when tipo in ('entrada','devolucion_entrada') then cantidad else -cantidad end)
           over (partition by producto_id order by fecha, id
                 rows between unbounded preceding and current row) as saldo
  from movimiento_inventario
)
update movimiento_inventario m
set saldo = calc.saldo
from calc
where calc.id = m.id;

-- Existencias finales = último saldo del kardex
update inventario i
set stock_actual = coalesce((
      select m.saldo from movimiento_inventario m
      where m.producto_id = i.producto_id
      order by m.fecha desc, m.id desc
      limit 1), 0);

-- Stocks mínimos: algunos productos quedan en alerta para la demostración
update inventario
set stock_minimo = case
      when producto_id % 7 = 0 then stock_actual + 6   -- bajo stock
      when producto_id % 5 = 0 then stock_actual + 1   -- por agotarse
      else greatest(8, round(stock_actual * 0.25)::int)
    end;

-- ------------------------------------------------------------
-- Parámetros del sistema (R5.1.5c, R7.6.1)
-- ------------------------------------------------------------
insert into parametro (clave, valor, descripcion) values
  ('plazo_devolucion_dias',  '7',  'Días máximos desde la venta para aceptar una devolución'),
  ('dias_alerta_vencimiento','60', 'Días de anticipación para la alerta de vencimiento'),
  ('stock_minimo_defecto',   '8',  'Stock mínimo sugerido al registrar un producto');

-- ------------------------------------------------------------
-- Sincronizar secuencias con los datos cargados
-- ------------------------------------------------------------
select setval(pg_get_serial_sequence('rol','id'),                  coalesce((select max(id) from rol), 1));
select setval(pg_get_serial_sequence('rol_permiso','id'),          coalesce((select max(id) from rol_permiso), 1));
select setval(pg_get_serial_sequence('usuario','id'),              coalesce((select max(id) from usuario), 1));
select setval(pg_get_serial_sequence('cliente','id'),              coalesce((select max(id) from cliente), 1));
select setval(pg_get_serial_sequence('proveedor','id'),            coalesce((select max(id) from proveedor), 1));
select setval(pg_get_serial_sequence('categoria','id'),            coalesce((select max(id) from categoria), 1));
select setval(pg_get_serial_sequence('producto','id'),             coalesce((select max(id) from producto), 1));
select setval(pg_get_serial_sequence('inventario','id'),           coalesce((select max(id) from inventario), 1));
select setval(pg_get_serial_sequence('compra','id'),               coalesce((select max(id) from compra), 1));
select setval(pg_get_serial_sequence('detalle_compra','id'),       coalesce((select max(id) from detalle_compra), 1));
select setval(pg_get_serial_sequence('venta','id'),                coalesce((select max(id) from venta), 1));
select setval(pg_get_serial_sequence('detalle_venta','id'),        coalesce((select max(id) from detalle_venta), 1));
select setval(pg_get_serial_sequence('factura','id'),              coalesce((select max(id) from factura), 1));
select setval(pg_get_serial_sequence('devolucion','id'),           coalesce((select max(id) from devolucion), 1));
select setval(pg_get_serial_sequence('movimiento_inventario','id'),coalesce((select max(id) from movimiento_inventario), 1));
select setval(pg_get_serial_sequence('reporte','id'),              coalesce((select max(id) from reporte), 1));

select setval('compra_numero_seq',     (select max(numero) from compra));
select setval('venta_numero_seq',      (select max(numero) from venta));
select setval('factura_numero_seq',    (select max(numero) from factura));
