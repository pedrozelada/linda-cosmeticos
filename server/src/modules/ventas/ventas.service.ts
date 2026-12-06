/**
 * Servicio de ventas: registro con descuento de stock y factura, anulación con
 * reintegro, y consultas del historial.
 *
 * Es el módulo con más reglas propias: el precio puede venir del cliente o
 * tomarse del catálogo, el pago debe cubrir el total y la factura se emite en
 * el mismo acto. Nada de eso se parte: la venta, el kardex, el detalle y la
 * factura se escriben en una sola transacción.
 */
import type pg from 'pg';
import { consultar, consultarUno, transaccion } from '../../db/pool.ts';
import { redondear } from '../../utils/dinero.ts';
import { ApiError } from '../../utils/errors.ts';
import type { venta_estado, venta_modalidad } from '../../tipos/bd.ts';

/** Filtros del historial de ventas. */
export interface FiltrosVentas {
  desde?: string;
  hasta?: string;
  modalidad?: venta_modalidad;
  estado?: venta_estado;
  clienteId?: number;
  q?: string;
  pagina: number;
  limite: number;
}

/** Una línea del carrito: producto, cantidad y precio opcional. */
export interface ItemVenta {
  producto_id: number;
  cantidad: number;
  precio_unitario?: number;
}

/** Datos de entrada para registrar una venta y su factura. */
export interface DatosVenta {
  modalidad: venta_modalidad;
  cliente_id?: number | null;
  nit_cliente?: string;
  razon_social?: string;
  monto_pagado?: number;
  items: ItemVenta[];
}

/** Cabecera de venta con cliente, vendedor y factura, tal como sale de `CABECERA`. */
interface FilaVenta {
  id: number;
  numero: number;
  fecha: Date;
  modalidad: venta_modalidad;
  estado: venta_estado;
  cliente_id: number | null;
  cliente: string | null;
  nit: string | null;
  total: number;
  monto_pagado: number;
  cambio: number;
  vendedor: string;
  factura_id: number | null;
  factura_numero: number | null;
  factura_estado: string | null;
  factura_nit: string | null;
  factura_razon_social: string | null;
}

/** Línea de detalle de venta con el producto ya resuelto. */
interface FilaItemVenta {
  id: number;
  producto_id: number;
  codigo: string;
  producto: string;
  marca: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

/** Consulta base de la cabecera de venta; `obtener` le agrega el filtro por id. */
const CABECERA = `
  select v.id, v.numero, v.fecha, v.modalidad, v.estado, v.cliente_id,
         case when c.id is null then null else c.nombre || ' ' || c.apellido end as cliente,
         c.nit,
         v.total::float8 as total, v.monto_pagado::float8 as monto_pagado, v.cambio::float8 as cambio,
         u.nombre as vendedor,
         f.id as factura_id, f.numero as factura_numero, f.estado as factura_estado,
         f.nit_cliente as factura_nit, f.razon_social as factura_razon_social
    from venta v
    join usuario u       on u.id = v.usuario_id
    left join cliente c  on c.id = v.cliente_id
    left join factura f  on f.venta_id = v.id`;

/**
 * Lista ventas con filtros y paginación.
 *
 * Recibe: `filtros` con rango de fechas, modalidad, estado, cliente, texto
 * (número de venta, NIT o nombre) y paginación.
 * Devuelve: `{ datos, meta }`; cada fila trae cliente, vendedor, totales,
 * número y estado de la factura, y el conteo de líneas.
 */
export async function listar(filtros: FiltrosVentas) {
  const where = `($1::date is null or v.fecha >= $1::date)
             and ($2::date is null or v.fecha < ($2::date + 1))
             and ($3::venta_modalidad is null or v.modalidad = $3)
             and ($4::venta_estado is null or v.estado = $4)
             and ($5::int is null or v.cliente_id = $5)
             and ($6::text is null or v.numero::text ilike $6
                  or c.nit ilike $6 or c.nombre ilike $6 or c.apellido ilike $6)`;
  const parametros = [
    filtros.desde ?? null,
    filtros.hasta ?? null,
    filtros.modalidad ?? null,
    filtros.estado ?? null,
    filtros.clienteId ?? null,
    filtros.q ? `%${filtros.q}%` : null,
  ] as unknown[];

  const [totales] = await consultar<{ total: number }>(
    `select count(*)::int as total
       from venta v left join cliente c on c.id = v.cliente_id
      where ${where}`,
    parametros
  );

  const filas = await consultar(
    `select v.id, v.numero, v.fecha, v.modalidad, v.estado,
            case when c.id is null then null else c.nombre || ' ' || c.apellido end as cliente,
            v.total::float8 as total, v.monto_pagado::float8 as monto_pagado, v.cambio::float8 as cambio,
            u.nombre as vendedor,
            f.numero as factura_numero, f.estado as factura_estado,
            (select count(*)::int from detalle_venta dv where dv.venta_id = v.id) as items
       from venta v
       join usuario u      on u.id = v.usuario_id
       left join cliente c on c.id = v.cliente_id
       left join factura f on f.venta_id = v.id
      where ${where}
      order by v.fecha desc, v.numero desc
      limit $7 offset $8`,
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
 * Devuelve una venta con su detalle.
 *
 * Recibe: el id.
 * Devuelve: la cabecera (cliente, vendedor, totales y factura) más `items` con
 * producto, cantidad, precio unitario y subtotal.
 * Lanza: 404 `VENTA_NO_ENCONTRADA`.
 */
export async function obtener(id: number): Promise<FilaVenta & { items: FilaItemVenta[] }> {
  const fila = await consultarUno<FilaVenta>(CABECERA + ' where v.id = $1', [id]);

  if (!fila) {
    throw new ApiError(404, 'VENTA_NO_ENCONTRADA', 'La venta no existe');
  }

  const items = await consultar<FilaItemVenta>(
    `select dv.id, dv.producto_id, p.codigo, p.nombre as producto, p.marca,
            dv.cantidad, dv.precio_unitario::float8 as precio_unitario,
            dv.subtotal::float8 as subtotal
       from detalle_venta dv
       join producto p on p.id = dv.producto_id
      where dv.venta_id = $1
      order by dv.id`,
    [id]
  );

  return { ...fila, items };
}

/**
 * R5.2: registra una venta con su detalle, su kardex y su factura.
 *
 * Recibe: `datos` (modalidad, cliente o datos de factura, monto pagado e items)
 * y el `usuarioId` que vende.
 * Devuelve: la venta creada, ya releída con sus líneas y su factura.
 * Lanza: 400 si un producto no existe o está dado de baja, si el cliente no
 * existe o está inactivo, o si el pago no cubre el total; 409
 * `STOCK_INSUFICIENTE` con el disponible por producto si alguna línea no alcanza.
 *
 * Antes de abrir la transacción se resuelven precios y totales: el precio de
 * cada línea, si no viene, sale del catálogo, y los importes se redondean a dos
 * decimales. Si no se indica pago, se asume pago exacto.
 *
 * Dentro de la transacción, y en este orden: inserta la venta, descuenta stock
 * con `for update` por línea y su salida de kardex (R5.2.1), guarda el detalle y
 * emite la factura. Si el stock falla en la última línea, se revierte toda la
 * venta: nunca queda una venta sin factura ni un stock tocado sin respaldo.
 */
export async function crear(datos: DatosVenta, usuarioId: number) {
  const productos = await consultar<{
    id: number;
    codigo: string;
    nombre: string;
    precio_venta: number;
    activo: boolean;
  }>(
    `select p.id, p.codigo, p.nombre, p.precio_venta::float8 as precio_venta, p.activo
       from producto p where p.id = any($1::int[])`,
    [datos.items.map((item) => item.producto_id)]
  );

  const porId = new Map(productos.map((producto) => [producto.id, producto]));

  const lineas = datos.items.map((item) => {
    const producto = porId.get(item.producto_id);

    if (!producto) {
      throw new ApiError(400, 'PRODUCTO_INEXISTENTE', `El producto ${item.producto_id} no existe`);
    }

    if (!producto.activo) {
      throw new ApiError(400, 'PRODUCTO_INACTIVO', `El producto ${producto.codigo} está dado de baja`);
    }

    const precio = item.precio_unitario ?? producto.precio_venta;

    return {
      producto_id: producto.id,
      codigo: producto.codigo,
      nombre: producto.nombre,
      cantidad: item.cantidad,
      precio_unitario: redondear(precio),
      subtotal: redondear(precio * item.cantidad),
    };
  });

  const total = redondear(lineas.reduce((suma, linea) => suma + linea.subtotal, 0));

  let cliente: { nit: string; nombre: string; apellido: string; activo: boolean } | undefined;

  if (datos.cliente_id) {
    cliente = await consultarUno(
      'select nit, nombre, apellido, activo from cliente where id = $1',
      [datos.cliente_id]
    );

    if (!cliente) {
      throw new ApiError(400, 'CLIENTE_INEXISTENTE', 'El cliente indicado no existe');
    }

    if (!cliente.activo) {
      throw new ApiError(400, 'CLIENTE_INACTIVO', 'El cliente está dado de baja');
    }
  }

  const montoPagado = datos.monto_pagado ?? total;

  if (montoPagado < total) {
    throw new ApiError(
      400,
      'PAGO_INSUFICIENTE',
      `El monto pagado (Bs ${montoPagado.toFixed(2)}) no cubre el total (Bs ${total.toFixed(2)})`
    );
  }

  const cambio = redondear(montoPagado - total);
  const nitCliente = datos.nit_cliente?.trim() || cliente?.nit || null;
  const razonSocial =
    datos.razon_social?.trim() || (cliente ? `${cliente.nombre} ${cliente.apellido}` : null);

  const id = await transaccion(async (clienteBd: pg.PoolClient) => {
    const { rows } = await clienteBd.query<{ id: number; numero: number }>(
      `insert into venta (modalidad, cliente_id, usuario_id, total, monto_pagado, cambio)
       values ($1, $2, $3, $4, $5, $6)
       returning id, numero`,
      [datos.modalidad, datos.cliente_id ?? null, usuarioId, total, montoPagado, cambio]
    );

    const venta = rows[0]!;

    // R5.2.1: sin stock suficiente la venta completa se revierte.
    for (const linea of lineas) {
      const { rows: inventario } = await clienteBd.query<{ stock_actual: number }>(
        'select stock_actual from inventario where producto_id = $1 for update',
        [linea.producto_id]
      );

      const disponible = inventario[0]?.stock_actual ?? 0;

      if (disponible < linea.cantidad) {
        throw new ApiError(
          409,
          'STOCK_INSUFICIENTE',
          `Stock insuficiente de ${linea.codigo} — ${linea.nombre}: disponible ${disponible}, solicitado ${linea.cantidad}`,
          [{ campo: `items.${linea.producto_id}`, mensaje: `Disponible ${disponible}` }]
        );
      }

      const saldo = disponible - linea.cantidad;

      await clienteBd.query('update inventario set stock_actual = $1 where producto_id = $2', [
        saldo,
        linea.producto_id,
      ]);

      await clienteBd.query(
        `insert into movimiento_inventario
           (producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id)
         values ($1, 'salida', $2, $3, 'venta', $4, $5)`,
        [linea.producto_id, linea.cantidad, saldo, venta.id, usuarioId]
      );
    }

    for (const linea of lineas) {
      await clienteBd.query(
        `insert into detalle_venta (venta_id, producto_id, cantidad, precio_unitario, subtotal)
         values ($1, $2, $3, $4, $5)`,
        [venta.id, linea.producto_id, linea.cantidad, linea.precio_unitario, linea.subtotal]
      );
    }

    await clienteBd.query(
      `insert into factura (monto, venta_id, nit_cliente, razon_social)
       values ($1, $2, $3, $4)`,
      [total, venta.id, nitCliente, razonSocial]
    );

    return venta.id;
  });

  return obtener(id);
}

/**
 * R5.4: anula una venta registrada.
 *
 * Recibe: el id de la venta y el `usuarioId` que anula.
 * Devuelve: la venta en estado `anulada`.
 * Lanza: 409 `ESTADO_INVALIDO` si ya estaba anulada.
 *
 * En una transacción: por cada línea devuelve las unidades al inventario con su
 * movimiento de kardex (origen `ajuste`, para distinguirlo de una devolución
 * del cliente), anula la venta y anula su factura. El detalle no se borra: el
 * historial debe seguir mostrando qué se vendió.
 */
export async function anular(id: number, usuarioId: number) {
  const venta = await obtener(id);

  if (venta.estado !== 'registrada') {
    throw new ApiError(409, 'ESTADO_INVALIDO', 'La venta ya está anulada');
  }

  const items = venta.items;

  await transaccion(async (clienteBd) => {
    for (const item of items) {
      const { rows } = await clienteBd.query<{ stock_actual: number }>(
        'select stock_actual from inventario where producto_id = $1 for update',
        [item.producto_id]
      );

      const saldo = (rows[0]?.stock_actual ?? 0) + item.cantidad;

      await clienteBd.query('update inventario set stock_actual = $1 where producto_id = $2', [
        saldo,
        item.producto_id,
      ]);

      await clienteBd.query(
        `insert into movimiento_inventario
           (producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, observacion)
         values ($1, 'entrada', $2, $3, 'ajuste', $4, $5, $6)`,
        [item.producto_id, item.cantidad, saldo, id, usuarioId, `Anulación de la venta ${venta.numero}`]
      );
    }

    await clienteBd.query("update venta set estado = 'anulada' where id = $1", [id]);
    await clienteBd.query("update factura set estado = 'anulada' where venta_id = $1", [id]);
  });

  return obtener(id);
}
