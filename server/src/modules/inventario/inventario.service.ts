import type pg from 'pg';
import { consultar, consultarUno } from '../../db/pool.ts';
import { construirActualizacion } from '../../utils/actualizacion.ts';
import { ApiError } from '../../utils/errors.ts';
import type { movimiento_origen, movimiento_tipo } from '../../tipos/bd.ts';

export interface FiltrosInventario {
  q?: string;
  categoria?: string;
  bajoStock?: boolean;
  pagina: number;
  limite: number;
}

export interface ItemIngreso {
  producto_id: number;
  cantidad: number;
  costo_unitario?: number;
}

export interface DatosIngreso {
  items: ItemIngreso[];
  observacion?: string;
  origen: movimiento_origen;
  referenciaId?: number;
  usuarioId: number;
}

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

export async function bajoStock() {
  return consultar(
    `select producto_id, codigo, nombre, marca, categoria, stock_actual, stock_minimo,
            faltante, proveedor
       from v_productos_bajo_stock`
  );
}

export async function porVencer() {
  return consultar(
    `select codigo, nombre, marca, categoria, stock_actual,
            to_char(fecha_vencimiento, 'YYYY-MM-DD') as fecha_vencimiento,
            dias_restantes
       from v_productos_por_vencer`
  );
}

export interface FiltrosMovimientos {
  productoId?: number;
  tipo?: movimiento_tipo;
  desde?: string;
  hasta?: string;
  pagina: number;
  limite: number;
}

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
 * Debe ejecutarse dentro de una transacción: bloquea el inventario,
 * suma existencias y deja el movimiento en el kardex con su saldo.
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
