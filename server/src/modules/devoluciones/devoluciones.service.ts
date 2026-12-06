/**
 * Servicio de devoluciones: valida el plazo y las unidades, y al completar
 * reingresa el producto (y descuenta el cambio) dentro de una transacción.
 *
 * Es el flujo más largo del sistema porque mezcla política (el plazo sale de
 * `parametro`), control de cantidades (nunca se devuelve más de lo vendido) y
 * dos movimientos de stock opuestos: entra lo devuelto y, si hay cambio, sale
 * el producto nuevo.
 */
import { consultar, consultarUno, transaccion } from '../../db/pool.ts';
import { redondear } from '../../utils/dinero.ts';
import { ApiError } from '../../utils/errors.ts';
import type { devolucion_estado, devolucion_tipo } from '../../tipos/bd.ts';

/** Filtros del listado de devoluciones. */
export interface FiltrosDevoluciones {
  estado?: devolucion_estado;
  desde?: string;
  hasta?: string;
  ventaId?: number;
  pagina: number;
  limite: number;
}

/** Datos de entrada para solicitar una devolución. */
export interface DatosDevolucion {
  venta_id: number;
  detalle_venta_id: number;
  cantidad: number;
  motivo: string;
}

/** Resultado de evaluar la solicitud. */
export interface Evaluacion {
  resultado_evaluacion: string;
  procede: boolean;
  motivo_rechazo?: string;
}

/** Forma de resolver la devolución: reembolso o cambio. */
export interface Autorizacion {
  tipo_operacion: devolucion_tipo;
  producto_nuevo_id?: number;
  cantidad_nueva?: number;
}

/** Consulta base con la venta, el producto, el cambio y los usuarios intervinientes. */
const CABECERA = `
  select d.id, d.numero, d.fecha, d.estado, d.motivo, d.cantidad,
         d.tipo_operacion, d.cantidad_nueva, d.resultado_evaluacion, d.motivo_rechazo,
         d.monto_reembolso::float8 as monto_reembolso, d.comprobante,
         d.fecha_evaluacion, d.fecha_autorizacion, d.fecha_registro,
         v.id as venta_id, v.numero as venta_numero, v.fecha as venta_fecha,
         case when c.id is null then null else c.nombre || ' ' || c.apellido end as cliente,
         c.nit,
         p.id as producto_id, p.codigo, p.nombre as producto,
         pn.id as producto_nuevo_id, pn.codigo as producto_nuevo_codigo, pn.nombre as producto_nuevo,
         dv.id as detalle_venta_id, dv.precio_unitario::float8 as precio_unitario,
         us.nombre as solicitado_por, ue.nombre as evaluado_por, ua.nombre as autorizado_por
    from devolucion d
    join venta v             on v.id = d.venta_id
    join detalle_venta dv    on dv.id = d.detalle_venta_id
    join producto p          on p.id = d.producto_id
    left join producto pn    on pn.id = d.producto_nuevo_id
    left join cliente c      on c.id = v.cliente_id
    join usuario us          on us.id = d.usuario_solicita_id
    left join usuario ue     on ue.id = d.usuario_evalua_id
    left join usuario ua     on ua.id = d.usuario_autoriza_id`;

/**
 * Lista devoluciones con filtros y paginación.
 *
 * Recibe: `filtros` con estado, rango de fechas, venta de origen y paginación.
 * Devuelve: `{ datos, meta }`; cada fila trae la venta, el cliente, el producto
 * devuelto, el producto del cambio si lo hay, los importes y los usuarios que
 * intervinieron en cada paso.
 */
export async function listar(filtros: FiltrosDevoluciones) {
  const where = `($1::devolucion_estado is null or d.estado = $1)
             and ($2::date is null or d.fecha >= $2::date)
             and ($3::date is null or d.fecha < ($3::date + 1))
             and ($4::int is null or d.venta_id = $4)`;
  const parametros = [
    filtros.estado ?? null,
    filtros.desde ?? null,
    filtros.hasta ?? null,
    filtros.ventaId ?? null,
  ] as unknown[];

  const [totales] = await consultar<{ total: number }>(
    `select count(*)::int as total from devolucion d where ${where}`,
    parametros
  );

  const filas = await consultar(
    `${CABECERA} where ${where} order by d.fecha desc, d.numero desc limit $5 offset $6`,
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
 * Devuelve una devolución con todas sus relaciones.
 *
 * Recibe: el id.
 * Devuelve: la fila de `CABECERA` (venta, cliente, producto, cambio, usuarios y
 * fechas de cada paso).
 * Lanza: 404 `DEVOLUCION_NO_ENCONTRADA`. Los pasos siguientes lo usan para leer
 * el estado y los datos ya calculados.
 */
export async function obtener(id: number) {
  const fila = await consultarUno(`${CABECERA} where d.id = $1`, [id]);

  if (!fila) {
    throw new ApiError(404, 'DEVOLUCION_NO_ENCONTRADA', 'La devolución no existe');
  }

  return fila;
}

/**
 * R6.1: registra la solicitud de devolución.
 *
 * Recibe: `datos` (venta, línea, cantidad y motivo) y el `usuarioId` que la
 * pide.
 * Devuelve: la devolución creada en estado `pendiente`.
 * Lanza: 404 si la venta no existe, 409 si está anulada, 400 `DETALLE_INVALIDO`
 * si la línea no pertenece a esa venta, `FUERA_DE_PLAZO` si pasó el plazo de
 * `plazo_devolucion_dias` y `CANTIDAD_EXCEDIDA` si pide más unidades de las que
 * quedan sin devolver (se descuentan las devoluciones vigentes).
 *
 * El plazo se calcula en la base (`now()` contra la fecha de la venta) para no
 * depender del reloj del servidor de aplicación.
 */
export async function crear(datos: DatosDevolucion, usuarioId: number) {
  const venta = await consultarUno<{ id: number; numero: number; fecha: Date; estado: string }>(
    'select id, numero, fecha, estado from venta where id = $1',
    [datos.venta_id]
  );

  if (!venta) {
    throw new ApiError(404, 'VENTA_NO_ENCONTRADA', 'La venta no existe');
  }

  if (venta.estado !== 'registrada') {
    throw new ApiError(409, 'VENTA_ANULADA', 'La venta está anulada: no admite devoluciones');
  }

  const detalle = await consultarUno<{
    id: number;
    venta_id: number;
    producto_id: number;
    cantidad: number;
  }>('select id, venta_id, producto_id, cantidad from detalle_venta where id = $1', [
    datos.detalle_venta_id,
  ]);

  if (!detalle || detalle.venta_id !== datos.venta_id) {
    throw new ApiError(
      400,
      'DETALLE_INVALIDO',
      'El producto indicado no pertenece a esa venta'
    );
  }

  const plazo = await consultarUno<{ valor: string }>(
    "select valor from parametro where clave = 'plazo_devolucion_dias'"
  );
  const dias = Number(plazo?.valor ?? 15);

  const { en_plazo } = (await consultarUno<{ en_plazo: boolean }>(
    'select (now() - $1::timestamptz) <= ($2 || ' + "' days')::interval as en_plazo",
    [venta.fecha, String(dias)]
  ))!;

  if (!en_plazo) {
    throw new ApiError(
      400,
      'FUERA_DE_PLAZO',
      `El plazo para devolver es de ${dias} días desde la venta (venta N.º ${venta.numero})`
    );
  }

  const yaDevuelto = await consultarUno<{ devuelto: number }>(
    `select coalesce(sum(cantidad), 0)::int as devuelto
       from devolucion
      where detalle_venta_id = $1
        and estado in ('pendiente', 'evaluada', 'autorizada', 'completada')`,
    [detalle.id]
  );

  const disponible = detalle.cantidad - (yaDevuelto?.devuelto ?? 0);

  if (datos.cantidad > disponible) {
    throw new ApiError(
      400,
      'CANTIDAD_EXCEDIDA',
      `Solo se pueden devolver ${disponible} unidad(es) de ese producto`
    );
  }

  const fila = await consultarUno<{ id: number }>(
    `insert into devolucion
       (venta_id, detalle_venta_id, producto_id, cantidad, motivo, usuario_solicita_id)
     values ($1, $2, $3, $4, $5, $6)
     returning id`,
    [datos.venta_id, detalle.id, detalle.producto_id, datos.cantidad, datos.motivo.trim(), usuarioId]
  );

  return obtener(fila!.id);
}

/**
 * R6.2: evalúa la solicitud.
 *
 * Recibe: el id, `{ resultado_evaluacion, procede, motivo_rechazo? }` y el
 * `usuarioId` que evalúa.
 * Devuelve: la devolución en `evaluada` si procede o en `rechazada` si no.
 * Lanza: 409 si no estaba `pendiente` y 400 `MOTIVO_REQUERIDO` si no procede y
 * no se explicó el motivo.
 */
export async function evaluar(id: number, datos: Evaluacion, usuarioId: number) {
  const devolucion = (await obtener(id)) as { estado: devolucion_estado };

  if (devolucion.estado !== 'pendiente') {
    throw new ApiError(
      409,
      'ESTADO_INVALIDO',
      `Solo se evalúan solicitudes pendientes (estado actual: ${devolucion.estado})`
    );
  }

  if (!datos.procede && !datos.motivo_rechazo) {
    throw new ApiError(400, 'MOTIVO_REQUERIDO', 'Indicá el motivo del rechazo');
  }

  await consultar(
    `update devolucion
        set estado = $1, resultado_evaluacion = $2, motivo_rechazo = $3,
            usuario_evalua_id = $4, fecha_evaluacion = now()
      where id = $5`,
    [
      datos.procede ? 'evaluada' : 'rechazada',
      datos.resultado_evaluacion.trim(),
      datos.procede ? null : datos.motivo_rechazo!.trim(),
      usuarioId,
      id,
    ]
  );

  return obtener(id);
}

/**
 * R6.3: autoriza cómo se resuelve la devolución.
 *
 * Recibe: el id, `{ tipo_operacion, producto_nuevo_id?, cantidad_nueva? }` y el
 * `usuarioId` que autoriza.
 * Devuelve: la devolución en `autorizada`, con el tipo de operación, el producto
 * del cambio y el monto de reembolso ya calculado.
 * Lanza: 409 si no estaba `evaluada`, 400 si el cambio no indica producto o el
 * producto no existe o está dado de baja.
 *
 * El monto del reembolso se calcula con el precio unitario de la venta original
 * por la cantidad devuelta; si es un cambio no se mueve dinero, solo quedan
 * registradas las unidades nuevas (por defecto, las mismas que se devuelven).
 */
export async function autorizar(id: number, datos: Autorizacion, usuarioId: number) {
  const devolucion = (await obtener(id)) as {
    estado: devolucion_estado;
    cantidad: number;
    precio_unitario: number;
  };

  if (devolucion.estado !== 'evaluada') {
    throw new ApiError(
      409,
      'ESTADO_INVALIDO',
      `Solo se autorizan devoluciones evaluadas (estado actual: ${devolucion.estado})`
    );
  }

  let cantidadNueva: number | null = null;

  if (datos.tipo_operacion === 'cambio') {
    if (!datos.producto_nuevo_id) {
      throw new ApiError(400, 'PRODUCTO_REQUERIDO', 'Indicá el producto por el que se hace el cambio');
    }

    const producto = await consultarUno<{ id: number; activo: boolean }>(
      'select id, activo from producto where id = $1',
      [datos.producto_nuevo_id]
    );

    if (!producto || !producto.activo) {
      throw new ApiError(400, 'PRODUCTO_INVALIDO', 'El producto del cambio no existe o está dado de baja');
    }

    cantidadNueva = datos.cantidad_nueva ?? devolucion.cantidad;
  }

  const monto =
    datos.tipo_operacion === 'reembolso'
      ? redondear(devolucion.precio_unitario * devolucion.cantidad)
      : null;

  await consultar(
    `update devolucion
        set estado = 'autorizada', tipo_operacion = $1, producto_nuevo_id = $2,
            cantidad_nueva = $3, monto_reembolso = $4,
            usuario_autoriza_id = $5, fecha_autorizacion = now()
      where id = $6`,
    [
      datos.tipo_operacion,
      datos.tipo_operacion === 'cambio' ? datos.producto_nuevo_id : null,
      cantidadNueva,
      monto,
      usuarioId,
      id,
    ]
  );

  return obtener(id);
}

/**
 * R6.4: cierra la devolución y ajusta el inventario.
 *
 * Recibe: el id y el `usuarioId` que registra.
 * Devuelve: la devolución en `completada`, con fecha de registro y comprobante
 * `DEV-<número>`.
 * Lanza: 409 si no estaba `autorizada` o si no hay stock del producto del
 * cambio; en ese caso la transacción revierte también el reingreso.
 *
 * En una sola transacción: suma las unidades devueltas al producto original
 * (`devolucion_entrada`) y, si es cambio, bloquea y descuenta el producto nuevo
 * (`devolucion_salida`). Ambos movimientos quedan en el kardex con el saldo
 * resultante.
 */
export async function completar(id: number, usuarioId: number) {
  const devolucion = (await obtener(id)) as {
    numero: number;
    estado: devolucion_estado;
    producto_id: number;
    cantidad: number;
    tipo_operacion: devolucion_tipo | null;
    producto_nuevo_id: number | null;
    cantidad_nueva: number | null;
  };

  if (devolucion.estado !== 'autorizada') {
    throw new ApiError(
      409,
      'ESTADO_INVALIDO',
      `Solo se completan devoluciones autorizadas (estado actual: ${devolucion.estado})`
    );
  }

  await transaccion(async (cliente) => {
    const { rows } = await cliente.query<{ stock_actual: number }>(
      'select stock_actual from inventario where producto_id = $1 for update',
      [devolucion.producto_id]
    );

    const saldoEntrada = (rows[0]?.stock_actual ?? 0) + devolucion.cantidad;

    await cliente.query('update inventario set stock_actual = $1 where producto_id = $2', [
      saldoEntrada,
      devolucion.producto_id,
    ]);

    await cliente.query(
      `insert into movimiento_inventario
         (producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, observacion)
       values ($1, 'devolucion_entrada', $2, $3, 'devolucion', $4, $5, $6)`,
      [
        devolucion.producto_id,
        devolucion.cantidad,
        saldoEntrada,
        id,
        usuarioId,
        `Devolución ${devolucion.numero}`,
      ]
    );

    if (devolucion.tipo_operacion === 'cambio' && devolucion.producto_nuevo_id) {
      const cantidadNueva = devolucion.cantidad_nueva ?? devolucion.cantidad;

      const { rows: inventarioNuevo } = await cliente.query<{ stock_actual: number }>(
        'select stock_actual from inventario where producto_id = $1 for update',
        [devolucion.producto_nuevo_id]
      );

      const disponible = inventarioNuevo[0]?.stock_actual ?? 0;

      if (disponible < cantidadNueva) {
        throw new ApiError(
          409,
          'STOCK_INSUFICIENTE',
          `No hay stock del producto del cambio: disponible ${disponible}, necesario ${cantidadNueva}`
        );
      }

      const saldoSalida = disponible - cantidadNueva;

      await cliente.query('update inventario set stock_actual = $1 where producto_id = $2', [
        saldoSalida,
        devolucion.producto_nuevo_id,
      ]);

      await cliente.query(
        `insert into movimiento_inventario
           (producto_id, tipo, cantidad, saldo, origen, referencia_id, usuario_id, observacion)
         values ($1, 'devolucion_salida', $2, $3, 'devolucion', $4, $5, $6)`,
        [
          devolucion.producto_nuevo_id,
          cantidadNueva,
          saldoSalida,
          id,
          usuarioId,
          `Cambio de la devolución ${devolucion.numero}`,
        ]
      );
    }

    await cliente.query(
      `update devolucion
          set estado = 'completada', fecha_registro = now(), comprobante = $1
        where id = $2`,
      [`DEV-${devolucion.numero}`, id]
    );
  });

  return obtener(id);
}

/**
 * Rechazo directo de una solicitud (camino alternativo a la evaluación).
 *
 * Recibe: el id, el motivo (obligatorio) y el `usuarioId` que rechaza.
 * Devuelve: la devolución en `rechazada`, con motivo y fecha de evaluación.
 * Lanza: 409 si el estado ya no admite rechazo (solo `pendiente` o `evaluada`).
 */
export async function rechazar(id: number, motivo: string, usuarioId: number) {
  const devolucion = (await obtener(id)) as { estado: devolucion_estado };

  if (!['pendiente', 'evaluada'].includes(devolucion.estado)) {
    throw new ApiError(
      409,
      'ESTADO_INVALIDO',
      `No se puede rechazar una devolución en estado ${devolucion.estado}`
    );
  }

  await consultar(
    `update devolucion
        set estado = 'rechazada', motivo_rechazo = $1, usuario_evalua_id = $2,
            fecha_evaluacion = now()
      where id = $3`,
    [motivo.trim(), usuarioId, id]
  );

  return obtener(id);
}
