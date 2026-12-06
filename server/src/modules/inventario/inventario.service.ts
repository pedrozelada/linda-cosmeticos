/**
 * Servicio de inventario: consultas de existencias y kardex, y el ingreso de
 * mercadería que suma stock dentro de una transacción.
 *
 * El stock nunca se edita a mano: desde la interfaz solo se cambian `stock_minimo`
 * y `ubicacion`. Las unidades se mueven únicamente por movimientos de kardex
 * (`movimiento_inventario`), que dejan el rastro de cada cambio de saldo;
 * `inventario.stock_actual` es el contador vigente que se muestra.
 */
import type pg from 'pg';
import { consultar, consultarUno } from '../../db/pool.ts';
import { construirActualizacion } from '../../utils/actualizacion.ts';
import { ApiError } from '../../utils/errors.ts';
import type { movimiento_origen, movimiento_tipo } from '../../tipos/bd.ts';

/** Filtros del listado de existencias. */
export interface FiltrosInventario {
  q?: string;
  categoria?: string;
  bajoStock?: boolean;
  pagina: number;
  limite: number;
}

/** Una línea de ingreso: producto, cantidad y costo opcional. */
export interface ItemIngreso {
  producto_id: number;
  cantidad: number;
  costo_unitario?: number;
}

/** Datos completos de un ingreso de mercadería. */
export interface DatosIngreso {
  items: ItemIngreso[];
  observacion?: string;
  origen: movimiento_origen;
  referenciaId?: number;
  usuarioId: number;
}

/**
 * Lista las existencias desde la vista `v_inventario_general`.
 *
 * Recibe: `filtros` con `q` (código, nombre o marca), categoría, `bajoStock` y
 * paginación.
 * Devuelve: `{ datos, meta }` con stock actual y mínimo, ubicación, precio de
 * venta, vencimiento, proveedor y la marca `bajo_stock` que calcula la vista.
 */
export async function listar(filtros: FiltrosInventario) {
  const where = `($1::text is null or v.codigo ilike $1 or v.nombre ilike $1 or v.marca ilike $1)
             and ($2::text is null or v.categoria = $2)
             and ($3::boolean is null or v.bajo_stock = $3)`;
  const parametros = [
    filtros.q ? `%${filtros.q}%` : null,
    filtros.categoria ?? null,
    filtros.bajoStock ?? null,
  ] as unknown[];

  const [totales] = await consultar<{ total: number }>(
    `select count(*)::int as total from v_inventario_general v where ${where}`,
    parametros
  );

  const filas = await consultar(
    `select v.producto_id, v.codigo, v.nombre, v.marca, v.categoria,
            v.stock_actual, v.stock_minimo, v.ubicacion,
            v.precio_venta::float8 as precio_venta,
            to_char(v.fecha_vencimiento, 'YYYY-MM-DD') as fecha_vencimiento,
            v.proveedor, v.bajo_stock
       from v_inventario_general v
      where ${where}
      order by v.nombre
      limit $4 offset $5`,
    [...parametros, filtros.limite, (filtros.pagina - 1) * filtros.limite]
  );

  const total = totales?.total ?? 0;

  return {
    datos: filas,
    meta: {
      pagina: filtros.pagina,
      limite: filtros.limite,
      total,
      totalPaginas: Math.max(1, Math.ceil(total / filtros.limite)),
    },
  };
}

/**
 * Productos en o por debajo del stock mínimo (vista SQL).
 *
 * Devuelve: la lista con el faltante ya calculado y el proveedor al que
 * conviene pedirle. Es la fuente de la alerta del panel.
 */
export async function bajoStock() {
  return consultar(
    `select producto_id, codigo, nombre, marca, categoria, stock_actual, stock_minimo,
            faltante, proveedor
       from v_productos_bajo_stock`
  );
}

/**
 * Productos próximos a vencer según `dias_alerta_vencimiento` (vista SQL).
 *
 * Devuelve: código, nombre, marca, categoría, stock, fecha de vencimiento y
 * días restantes. El umbral se configura en `parametro`, no está fijo en el
 * código.
 */
export async function porVencer() {
  return consultar(
    `select codigo, nombre, marca, categoria, stock_actual,
            to_char(fecha_vencimiento, 'YYYY-MM-DD') as fecha_vencimiento,
            dias_restantes
       from v_productos_por_vencer`
  );
}

/** Filtros del kardex. */
export interface FiltrosMovimientos {
  productoId?: number;
  tipo?: movimiento_tipo;
  desde?: string;
  hasta?: string;
  pagina: number;
  limite: number;
}

/**
 * Kardex paginado.
 *
 * Recibe: `filtros` con producto, tipo de movimiento, rango de fechas y
 * paginación.
 * Devuelve: `{ datos, meta }`; cada movimiento trae tipo, cantidad, saldo
 * resultante, origen (`compra`, `venta`, `devolucion`, …), la referencia al
 * documento y el usuario que lo hizo.
 *
 * Se ordena del más reciente al más antiguo, que es como se lee un kardex en
 * pantalla.
 */
export async function movimientos(filtros: FiltrosMovimientos) {
  const where = `($1::int is null or m.producto_id = $1)
             and ($2::movimiento_tipo is null or m.tipo = $2)
             and ($3::date is null or m.fecha >= $3::date)
             and ($4::date is null or m.fecha < ($4::date + 1))`;
  const parametros = [
    filtros.productoId ?? null,
    filtros.tipo ?? null,
    filtros.desde ?? null,
    filtros.hasta ?? null,
  ] as unknown[];

  const [totales] = await consultar<{ total: number }>(
    `select count(*)::int as total from movimiento_inventario m where ${where}`,
    parametros
  );

  const filas = await consultar(
    `select m.id, m.fecha, m.tipo, m.cantidad, m.saldo, m.origen, m.referencia_id, m.observacion,
            p.id as producto_id, p.codigo, p.nombre as producto,
            u.nombre as usuario
       from movimiento_inventario m
       join producto p on p.id = m.producto_id
       join usuario u  on u.id = m.usuario_id
      where ${where}
      order by m.fecha desc, m.id desc
      limit $5 offset $6`,
    [...parametros, filtros.limite, (filtros.pagina - 1) * filtros.limite]
  );

  const total = totales?.total ?? 0;

  return {
    datos: filas,
    meta: {
      pagina: filtros.pagina,
      limite: filtros.limite,
      total,
      totalPaginas: Math.max(1, Math.ceil(total / filtros.limite)),
    },
  };
}

/**
 * Actualiza los datos editables del inventario.
 *
 * Recibe: el id del producto y un objeto parcial con `stock_minimo` y/o
 * `ubicacion` (una ubicación vacía se guarda como `null`).
 * Devuelve: la fila de inventario resultante.
 * Lanza: 404 si el producto no tiene registro de inventario y 400
 * `SIN_CAMBIOS` si no vino nada.
 *
 * El stock actual no se toca acá a propósito: cambia solo con movimientos de
 * kardex, para que el saldo siempre tenga un documento detrás.
 */
export async function actualizarInventario(
  productoId: number,
  cambios: { stock_minimo?: number; ubicacion?: string | null }
) {
  const actual = await consultarUno<{ id: number }>(
    'select id from inventario where producto_id = $1',
    [productoId]
  );

  if (!actual) {
    throw new ApiError(404, 'INVENTARIO_NO_ENCONTRADO', 'El producto no tiene registro de inventario');
  }

  const { asignaciones, parametros } = construirActualizacion({
    stock_minimo: cambios.stock_minimo,
    ubicacion: cambios.ubicacion === undefined ? undefined : cambios.ubicacion?.trim() || null,
  });

  if (asignaciones.length === 0) {
    throw new ApiError(400, 'SIN_CAMBIOS', 'No indicaste ningún dato para actualizar');
  }

  parametros.push(productoId);
  await consultar(
    `update inventario set ${asignaciones.join(', ')} where producto_id = $${parametros.length}`,
    parametros
  );

  return consultarUno(
    `select producto_id, stock_actual, stock_minimo, ubicacion
       from inventario where producto_id = $1`,
    [productoId]
  );
}

/**
 * Registra un ingreso de mercadería (R3.1 y R3.2).
 *
 * Recibe: el cliente de una transacción abierta y `datos` (items con producto,
 * cantidad y costo opcional, más observación, origen, referencia y usuario).
 * Devuelve: los movimientos de kardex creados (id, producto, cantidad y saldo).
 * Lanza: 404 si algún producto no tiene fila de inventario.
 *
 * Debe ejecutarse dentro de una transacción: por cada item bloquea el
 * inventario con `for update`, suma existencias, actualiza el último costo si
 * vino y escribe el movimiento con el saldo resultante. Así dos ingresos
 * simultáneos no pisan el mismo stock. El `origen` llega en `datos`; la ruta de
 * ingresos lo llama con `ingreso`.
 */
export async function registrarIngreso(cliente: pg.PoolClient, datos: DatosIngreso) {
  const movimientos: Array<{ id: number; producto_id: number; cantidad: number; saldo: number }> = [];

  for (const item of datos.items) {
    const { rows } = await cliente.query<{ stock_actual: number }>(
      'select stock_actual from inventario where producto_id = $1 for update',
      [item.producto_id]
    );

    if (!rows[0]) {
      throw new ApiError(
        404,
        'PRODUCTO_SIN_INVENTARIO',
        `El producto ${item.producto_id} no tiene registro de inventario`
      );
    }

    const saldo = rows[0].stock_actual + item.cantidad;

    await cliente.query('update inventario set stock_actual = $1 where producto_id = $2', [
      saldo,
      item.producto_id,
    ]);

    if (item.costo_unitario !== undefined) {
      await cliente.query('update producto set precio_compra = $1 where id = $2', [
        item.costo_unitario,
        item.producto_id,
      ]);
    }

    const movimiento = await cliente.query<{
      id: number;
      producto_id: number;
      cantidad: number;
      saldo: number;
    }>(
      `insert into movimiento_inventario
         (producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, observacion)
       values ($1, 'entrada', $2, $3, $4::movimiento_origen, $5, $6, $7)
       returning id, producto_id, cantidad, saldo`,
      [
        item.producto_id,
        item.cantidad,
        saldo,
        datos.origen,
        datos.referenciaId ?? null,
        datos.usuarioId,
        datos.observacion?.trim() || null,
      ]
    );

    movimientos.push(movimiento.rows[0]!);
  }

  return movimientos;
}
