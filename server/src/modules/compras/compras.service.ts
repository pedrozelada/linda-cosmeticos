/**
 * Servicio de compras: ciclo pendiente → aprobada → registrada, con la
 * anulación como salida lateral.
 *
 * La solicitud y la aprobación no tocan el inventario: todavía es una promesa
 * del proveedor. La recepción es el único paso que suma stock, actualiza el
 * último costo y escribe en el kardex, y lo hace en una transacción para que no
 * pueda quedar media compra ingresada.
 */
import { consultar, consultarUno, transaccion } from '../../db/pool.ts';
import { redondear } from '../../utils/dinero.ts';
import { ApiError } from '../../utils/errors.ts';
import type { compra_estado } from '../../tipos/bd.ts';

/** Filtros del listado de compras. */
export interface FiltrosCompras {
  estado?: compra_estado;
  proveedorId?: number;
  q?: string;
  desde?: string;
  hasta?: string;
  pagina: number;
  limite: number;
}

/** Una línea solicitada: producto, cantidad y precio ofertado. */
export interface ItemCompra {
  producto_id: number;
  cantidad: number;
  precio_unitario?: number;
}

/** Datos de entrada para solicitar una compra. */
export interface DatosCompra {
  proveedor_id: number;
  observacion?: string;
  items: ItemCompra[];
}

/** Cabecera de compra con proveedor y usuarios de solicitud/aprobación. */
interface FilaCompra {
  id: number;
  numero: number;
  fecha: Date;
  proveedor_id: number;
  proveedor: string;
  estado: compra_estado;
  total: number;
  observacion: string | null;
  usuario_solicita_id: number;
  solicitado_por: string;
  usuario_aprueba_id: number | null;
  aprobado_por: string | null;
  fecha_aprobacion: Date | null;
  fecha_recepcion: Date | null;
}

/** Línea de detalle de compra con el producto ya resuelto. */
interface FilaItemCompra {
  id: number;
  producto_id: number;
  codigo: string;
  producto: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

/** Consulta base de la cabecera de compra; `obtener` le agrega el filtro por id. */
const CABECERA = `
  select c.id, c.numero, c.fecha, c.proveedor_id, pr.nombre_empresa as proveedor,
         c.estado, c.total::float8 as total, c.observacion,
         c.usuario_solicita_id, us.nombre as solicitado_por,
         c.usuario_aprueba_id, ua.nombre as aprobado_por,
         c.fecha_aprobacion, c.fecha_recepcion
    from compra c
    join proveedor pr    on pr.id = c.proveedor_id
    join usuario us      on us.id = c.usuario_solicita_id
    left join usuario ua on ua.id = c.usuario_aprueba_id`;

/**
 * Lista compras con filtros y paginación.
 *
 * Recibe: `filtros` con estado, proveedor, texto (empresa o número de compra),
 * rango de fechas y paginación; un campo ausente no filtra.
 * Devuelve: `{ datos, meta }`; cada fila trae proveedor, total, conteo de
 * líneas, quién solicitó y quién aprobó, y las fechas de aprobación y
 * recepción.
 */
export async function listar(filtros: FiltrosCompras) {
  const where = `($1::compra_estado is null or c.estado = $1)
             and ($2::int is null or c.proveedor_id = $2)
             and ($3::text is null or pr.nombre_empresa ilike $3 or c.numero::text ilike $3)
             and ($4::date is null or c.fecha >= $4::date)
             and ($5::date is null or c.fecha < ($5::date + 1))`;
  const parametros = [
    filtros.estado ?? null,
    filtros.proveedorId ?? null,
    filtros.q ? `%${filtros.q}%` : null,
    filtros.desde ?? null,
    filtros.hasta ?? null,
  ] as unknown[];

  const [totales] = await consultar<{ total: number }>(
    `select count(*)::int as total
       from compra c join proveedor pr on pr.id = c.proveedor_id
      where ${where}`,
    parametros
  );

  const filas = await consultar(
    `select c.id, c.numero, c.fecha, pr.nombre_empresa as proveedor, c.estado,
            c.total::float8 as total,
            (select count(*)::int from detalle_compra d where d.compra_id = c.id) as items,
            us.nombre as solicitado_por, ua.nombre as aprobado_por,
            c.fecha_aprobacion, c.fecha_recepcion
       from compra c
       join proveedor pr    on pr.id = c.proveedor_id
       join usuario us      on us.id = c.usuario_solicita_id
       left join usuario ua on ua.id = c.usuario_aprueba_id
      where ${where}
      order by c.fecha desc, c.numero desc
      limit $6 offset $7`,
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
 * Devuelve una compra con su cabecera y sus líneas.
 *
 * Recibe: el id de la compra.
 * Devuelve: la cabecera (proveedor, estado, totales, usuarios) más `items` con
 * producto, cantidad, precio unitario y subtotal.
 * Lanza: 404 `COMPRA_NO_ENCONTRADA`. Las transiciones de estado lo usan para
 * leer el estado actual antes de decidir.
 */
export async function obtener(id: number): Promise<FilaCompra & { items: FilaItemCompra[] }> {
  const cabecera = await consultarUno<FilaCompra>(`${CABECERA} where c.id = $1`, [id]);

  if (!cabecera) {
    throw new ApiError(404, 'COMPRA_NO_ENCONTRADA', 'La compra no existe');
  }

  const items = await consultar<FilaItemCompra>(
    `select d.id, d.producto_id, p.codigo, p.nombre as producto, d.cantidad,
            d.precio_unitario::float8 as precio_unitario, d.subtotal::float8 as subtotal
       from detalle_compra d
       join producto p on p.id = d.producto_id
      where d.compra_id = $1
      order by d.id`,
    [id]
  );

  return { ...cabecera, items };
}

/**
 * R4.1: registra una solicitud de compra.
 *
 * Recibe: `datos` (proveedor, observación e items con producto, cantidad y
 * precio opcional) y el `usuarioId` que solicita.
 * Devuelve: la compra creada, ya releída con sus líneas y en estado
 * `pendiente`.
 * Lanza: 400 si el proveedor no existe, si un producto no existe o está dado de
 * baja. Si el item no trae precio se usa el `precio_compra` actual del
 * producto; los subtotales y el total se redondean a dos decimales.
 *
 * La cabecera y las líneas se insertan en una transacción: una compra sin
 * detalle no tendría sentido ni se podría recepcionar.
 */
export async function crear(datos: DatosCompra, usuarioId: number) {
  const proveedor = await consultarUno<{ id: number }>('select id from proveedor where id = $1', [
    datos.proveedor_id,
  ]);

  if (!proveedor) {
    throw new ApiError(400, 'PROVEEDOR_INEXISTENTE', 'El proveedor indicado no existe');
  }

  const productos = await consultar<{
    id: number;
    codigo: string;
    precio_compra: number;
    activo: boolean;
  }>(
    `select id, codigo, precio_compra::float8 as precio_compra, activo
       from producto where id = any($1::int[])`,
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

    const precio = item.precio_unitario ?? producto.precio_compra;

    return {
      producto_id: producto.id,
      cantidad: item.cantidad,
      precio_unitario: redondear(precio),
      subtotal: redondear(precio * item.cantidad),
    };
  });

  const total = redondear(lineas.reduce((suma, linea) => suma + linea.subtotal, 0));

  const id = await transaccion(async (cliente) => {
    const { rows } = await cliente.query<{ id: number }>(
      `insert into compra (proveedor_id, usuario_solicita_id, total, observacion)
       values ($1, $2, $3, $4)
       returning id`,
      [datos.proveedor_id, usuarioId, total, datos.observacion?.trim() || null]
    );

    const idCompra = rows[0]!.id;

    for (const linea of lineas) {
      await cliente.query(
        `insert into detalle_compra (compra_id, producto_id, cantidad, precio_unitario, subtotal)
         values ($1, $2, $3, $4, $5)`,
        [idCompra, linea.producto_id, linea.cantidad, linea.precio_unitario, linea.subtotal]
      );
    }

    return idCompra;
  });

  return obtener(id);
}

/**
 * R4.2: aprueba una compra pendiente.
 *
 * Recibe: el id de la compra y el `usuarioId` que aprueba (se guarda junto con
 * la fecha de aprobación).
 * Devuelve: la compra en estado `aprobada`.
 * Lanza: 409 `ESTADO_INVALIDO` si la compra ya no está pendiente. La transición
 * es de una sola vía: una compra aprobada no se vuelve a aprobar.
 */
export async function aprobar(id: number, usuarioId: number) {
  const compra = await obtener(id);

  if (compra.estado !== 'pendiente') {
    throw new ApiError(
      409,
      'ESTADO_INVALIDO',
      `Solo se aprueban compras pendientes (estado actual: ${compra.estado})`
    );
  }

  await consultar(
    `update compra
        set estado = 'aprobada', usuario_aprueba_id = $1, fecha_aprobacion = now()
      where id = $2`,
    [usuarioId, id]
  );

  return obtener(id);
}

/**
 * R4.3: recepciona la mercadería de una compra aprobada.
 *
 * Recibe: el id de la compra y el `usuarioId` que recibe.
 * Devuelve: la compra con estado `registrada` y la fecha de recepción.
 * Lanza: 409 si el estado no es `aprobada`, 400 si algún producto no tiene
 * fila de inventario.
 *
 * Dentro de la transacción, por cada línea: bloquea el inventario con
 * `for update` (dos recepciones simultáneas no pueden leer el mismo saldo),
 * suma la cantidad, deja el último costo recibido como `precio_compra` y
 * escribe el movimiento de kardex con el saldo resultante. Al final cambia el
 * estado de la compra; si algo falla, no se aplica ninguna línea.
 */
export async function recepcionar(id: number, usuarioId: number) {
  const compra = await obtener(id);

  if (compra.estado !== 'aprobada') {
    throw new ApiError(
      409,
      'ESTADO_INVALIDO',
      `Solo se reciben compras aprobadas (estado actual: ${compra.estado})`
    );
  }

  await transaccion(async (cliente) => {
    for (const item of compra.items) {
      const { rows } = await cliente.query<{ stock_actual: number }>(
        'select stock_actual from inventario where producto_id = $1 for update',
        [item.producto_id]
      );

      if (!rows[0]) {
        throw new ApiError(
          400,
          'PRODUCTO_SIN_INVENTARIO',
          `El producto ${item.producto_id} no tiene registro de inventario`
        );
      }

      const saldo = rows[0].stock_actual + item.cantidad;

      await cliente.query('update inventario set stock_actual = $1 where producto_id = $2', [
        saldo,
        item.producto_id,
      ]);

      // El último costo recibido pasa a ser el costo del producto.
      await cliente.query('update producto set precio_compra = $1 where id = $2', [
        item.precio_unitario,
        item.producto_id,
      ]);

      await cliente.query(
        `insert into movimiento_inventario
           (producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, observacion)
         values ($1, 'entrada', $2, $3, 'compra', $4, $5, $6)`,
        [item.producto_id, item.cantidad, saldo, id, usuarioId, `Recepción de la compra ${compra.numero}`]
      );
    }

    await cliente.query(
      "update compra set estado = 'registrada', fecha_recepcion = now() where id = $1",
      [id]
    );
  });

  return obtener(id);
}

/**
 * R4.4: anula una compra que todavía no ingresó mercadería.
 *
 * Recibe: el id de la compra.
 * Devuelve: la compra en estado `anulada`.
 * Lanza: 409 si ya está `registrada` (el stock ya cambió y anular dejaría el
 * inventario sin respaldo) o si ya estaba `anulada`.
 *
 * No borra la compra: el estado conserva el historial y la numeración.
 */
export async function anular(id: number) {
  const compra = await obtener(id);

  if (compra.estado === 'registrada') {
    throw new ApiError(
      409,
      'ESTADO_INVALIDO',
      'La compra ya fue recibida: no se puede anular ni modificar el inventario'
    );
  }

  if (compra.estado === 'anulada') {
    throw new ApiError(409, 'ESTADO_INVALIDO', 'La compra ya está anulada');
  }

  await consultar("update compra set estado = 'anulada' where id = $1", [id]);

  return obtener(id);
}
