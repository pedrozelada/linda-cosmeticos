/**
 * Servicio de reportes: consultas de agregación sobre ventas, compras e
 * inventario, y los parámetros configurables del sistema (R7).
 *
 * Son consultas de solo lectura: no modifican datos ni stock. Los importes se
 * convierten a `float8` para que lleguen como número y no como texto (PostgreSQL
 * devuelve `numeric` como cadena).
 */
import { consultar, consultarUno } from '../../db/pool.ts';
import { ApiError } from '../../utils/errors.ts';

/** Rango de fechas opcional compartido por los reportes. */
export interface Rango {
  desde?: string;
  hasta?: string;
}

/** Filtro de fechas exportado para reutilizar; las consultas de este archivo escriben el suyo. */
const FILTRO_FECHAS = `($1::date is null or fecha >= $1::date)
                   and ($2::date is null or fecha < ($2::date + 1))`;

/**
 * R7.2: ventas agrupadas por día.
 *
 * Recibe: `rango` con `desde` y `hasta` opcionales (ambos inclusive; `hasta`
 * se compara contra el día completo).
 * Devuelve: por cada día, cantidad de ventas, total vendido y ticket promedio.
 * Solo cuenta ventas `registrada`: las anuladas no son ingreso.
 */
export async function ventasPorDia(rango: Rango) {
  return consultar(
    `select to_char(v.fecha::date, 'YYYY-MM-DD') as dia,
            count(*)::int as cantidad_ventas,
            sum(v.total)::float8 as total,
            round(avg(v.total), 2)::float8 as ticket_promedio
       from venta v
      where v.estado = 'registrada'
        and ($1::date is null or v.fecha >= $1::date)
        and ($2::date is null or v.fecha < ($2::date + 1))
      group by 1
      order by 1 desc`,
    [rango.desde ?? null, rango.hasta ?? null]
  );
}

/**
 * R7.4: productos más vendidos en el período.
 *
 * Recibe: el rango de fechas y `limite` (cuántos productos devolver).
 * Devuelve: el ranking por cantidad vendida y, como desempate, por monto; cada
 * fila trae producto, marca, categoría, unidades y total.
 */
export async function productosMasVendidos(rango: Rango, limite: number) {
  return consultar(
    `select p.id as producto_id, p.codigo, p.nombre, p.marca, cat.nombre as categoria,
            sum(dv.cantidad)::int as cantidad_vendida,
            sum(dv.subtotal)::float8 as monto_total
       from detalle_venta dv
       join venta v     on v.id = dv.venta_id and v.estado = 'registrada'
       join producto p  on p.id = dv.producto_id
       join categoria cat on cat.id = p.categoria_id
      where ($1::date is null or v.fecha >= $1::date)
        and ($2::date is null or v.fecha < ($2::date + 1))
      group by p.id, p.codigo, p.nombre, p.marca, cat.nombre
      order by cantidad_vendida desc, monto_total desc
      limit $3`,
    [rango.desde ?? null, rango.hasta ?? null, limite]
  );
}

/**
 * R7.3: compras del período con su resumen.
 *
 * Recibe: el rango de fechas.
 * Devuelve: `{ resumen, datos }`; `resumen` trae cantidad, monto total y el
 * conteo por estado (pendientes, aprobadas, registradas, anuladas) y `datos` el
 * listado de compras con proveedor y conteo de líneas.
 */
export async function compras(rango: Rango) {
  const datos = await consultar(
    `select c.id, c.numero, c.fecha, pr.nombre_empresa as proveedor, c.estado,
            c.total::float8 as total,
            (select count(*)::int from detalle_compra d where d.compra_id = c.id) as items,
            c.fecha_recepcion
       from compra c
       join proveedor pr on pr.id = c.proveedor_id
      where ($1::date is null or c.fecha >= $1::date)
        and ($2::date is null or c.fecha < ($2::date + 1))
      order by c.fecha desc, c.numero desc`,
    [rango.desde ?? null, rango.hasta ?? null]
  );

  const resumen = await consultarUno<{
    cantidad: number;
    total: number;
    pendientes: number;
    aprobadas: number;
    registradas: number;
    anuladas: number;
  }>(
    `select count(*)::int as cantidad,
            coalesce(sum(total), 0)::float8 as total,
            count(*) filter (where estado = 'pendiente')::int as pendientes,
            count(*) filter (where estado = 'aprobada')::int as aprobadas,
            count(*) filter (where estado = 'registrada')::int as registradas,
            count(*) filter (where estado = 'anulada')::int as anuladas
       from compra
      where ($1::date is null or fecha >= $1::date)
        and ($2::date is null or fecha < ($2::date + 1))`,
    [rango.desde ?? null, rango.hasta ?? null]
  );

  return { resumen, datos };
}

/**
 * R7.1: inventario general con valorización.
 *
 * Devuelve: `{ resumen, porCategoria }`. `resumen` trae productos activos,
 * unidades, valor a costo, valor a venta, cuántos están bajo el mínimo y cuántos
 * por vencer; `porCategoria` abre esos totales por categoría.
 * Solo considera productos activos: lo dado de baja no es inventario vendible.
 */
export async function inventario() {
  const resumen = await consultarUno(
    `select count(*)::int as productos,
            coalesce(sum(i.stock_actual), 0)::int as unidades,
            coalesce(sum(i.stock_actual * p.precio_compra), 0)::float8 as valor_costo,
            coalesce(sum(i.stock_actual * p.precio_venta), 0)::float8 as valor_venta,
            count(*) filter (where i.stock_actual <= i.stock_minimo)::int as bajo_stock
       from producto p
       join inventario i on i.producto_id = p.id
      where p.activo`
  );

  const porCategoria = await consultar(
    `select cat.nombre as categoria,
            count(*)::int as productos,
            coalesce(sum(i.stock_actual), 0)::int as unidades,
            coalesce(sum(i.stock_actual * p.precio_venta), 0)::float8 as valor_venta
       from producto p
       join inventario i  on i.producto_id = p.id
       join categoria cat on cat.id = p.categoria_id
      where p.activo
      group by cat.nombre
      order by valor_venta desc`
  );

  const porVencer = await consultar<{ total: number }>(
    'select count(*)::int as total from v_productos_por_vencer'
  );

  return { resumen: { ...resumen, por_vencer: porVencer[0]?.total ?? 0 }, porCategoria };
}

/**
 * Deja constancia de que alguien consultó un reporte (tabla `reporte`).
 *
 * Recibe: el `tipo` del reporte (`ventas_por_dia`, `compras`, …) y el usuario.
 * No devuelve nada: es un registro de trazabilidad, no un dato del reporte.
 */
export async function registrar(tipo: string, usuarioId: number) {
  await consultar('insert into reporte (tipo, usuario_id) values ($1, $2)', [tipo, usuarioId]);
}

/**
 * Lista los parámetros configurables del sistema.
 *
 * Devuelve: `clave`, `valor` y `descripcion` de cada uno, ordenados por clave.
 * Los usa la pantalla de configuración y varios servicios para leer umbrales.
 */
export async function listarParametros() {
  return consultar(
    'select clave, valor, descripcion from parametro order by clave'
  );
}

const CLAVES_NUMERICAS = ['stock_minimo_defecto', 'dias_alerta_vencimiento', 'plazo_devolucion_dias'];

/**
 * R7.6: actualiza un parámetro del sistema.
 *
 * Recibe: la `clave` y el `valor` nuevo en texto.
 * Devuelve: el parámetro actualizado.
 * Lanza: 404 si la clave no existe y 400 `VALOR_INVALIDO` si es un parámetro
 * numérico y el valor no es un entero (evita dejar, por ejemplo, un plazo de
 * devolución que después no se pueda interpretar).
 */
export async function actualizarParametro(clave: string, valor: string) {
  const parametro = await consultarUno<{ clave: string }>(
    'select clave from parametro where clave = $1',
    [clave]
  );

  if (!parametro) {
    throw new ApiError(404, 'PARAMETRO_NO_ENCONTRADO', 'El parámetro no existe');
  }

  const limpio = valor.trim();

  if (CLAVES_NUMERICAS.includes(clave) && !/^\d+$/.test(limpio)) {
    throw new ApiError(400, 'VALOR_INVALIDO', 'Este parámetro debe ser un número entero');
  }

  await consultar('update parametro set valor = $1 where clave = $2', [limpio, clave]);

  return consultarUno('select clave, valor, descripcion from parametro where clave = $1', [clave]);
}

export { FILTRO_FECHAS };
