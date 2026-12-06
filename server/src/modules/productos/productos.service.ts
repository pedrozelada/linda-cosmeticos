/**
 * Servicio de productos: catálogo con su inventario asociado.
 *
 * Producto e inventario se tratan como una sola cosa de cara a la interfaz: la
 * consulta base los une y el alta crea las dos filas juntas. El producto guarda
 * los datos comerciales; el inventario, las existencias y el stock mínimo.
 */
import { consultar, consultarUno, transaccion } from '../../db/pool.ts';
import { construirActualizacion } from '../../utils/actualizacion.ts';
import { ApiError } from '../../utils/errors.ts';

/** Producto con los datos de su inventario, tal como lo devuelve `SELECCION`. */
interface FilaProducto {
  id: number;
  codigo: string;
  nombre: string;
  marca: string;
  descripcion: string | null;
  categoria_id: number;
  categoria: string;
  proveedor_id: number | null;
  proveedor: string | null;
  precio_compra: number;
  precio_venta: number;
  fecha_vencimiento: string | null;
  activo: boolean;
  creado_en: Date;
  stock_actual: number;
  stock_minimo: number;
  ubicacion: string | null;
  bajo_stock: boolean;
}

/** Producto expuesto a la interfaz, con categoría, proveedor e inventario anidados. */
export interface ProductoDto {
  id: number;
  codigo: string;
  nombre: string;
  marca: string;
  descripcion: string | null;
  categoria: { id: number; nombre: string };
  proveedor: { id: number; nombre: string } | null;
  precioCompra: number;
  precioVenta: number;
  fechaVencimiento: string | null;
  activo: boolean;
  creadoEn: Date;
  inventario: {
    stockActual: number;
    stockMinimo: number;
    ubicacion: string | null;
    bajoStock: boolean;
  };
}

/** Filtros del listado de productos. */
export interface FiltrosProductos {
  q?: string;
  categoriaId?: number;
  proveedorId?: number;
  activo?: boolean;
  bajoStock?: boolean;
  pagina: number;
  limite: number;
}

/** Datos de entrada para crear un producto (incluye stock inicial). */
export interface DatosProducto {
  codigo: string;
  nombre: string;
  marca: string;
  descripcion?: string | null;
  categoria_id: number;
  proveedor_id?: number | null;
  precio_compra: number;
  precio_venta: number;
  fecha_vencimiento?: string | null;
  stock_inicial?: number;
  stock_minimo?: number;
  ubicacion?: string | null;
}

/** Consulta base de producto + inventario; los filtros agregan el `where`. */
const SELECCION = `
  select p.id, p.codigo, p.nombre, p.marca, p.descripcion,
         p.categoria_id, c.nombre as categoria,
         p.proveedor_id, pr.nombre_empresa as proveedor,
         p.precio_compra::float8 as precio_compra,
         p.precio_venta::float8  as precio_venta,
         to_char(p.fecha_vencimiento, 'YYYY-MM-DD') as fecha_vencimiento,
         p.activo, p.creado_en,
         i.stock_actual, i.stock_minimo, i.ubicacion,
         (i.stock_actual <= i.stock_minimo) as bajo_stock
    from producto p
    join categoria c        on c.id  = p.categoria_id
    left join proveedor pr  on pr.id = p.proveedor_id
    join inventario i       on i.producto_id = p.id`;

/** Convierte la fila plana al DTO con objetos anidados. */
function aProducto(fila: FilaProducto): ProductoDto {
  return {
    id: fila.id,
    codigo: fila.codigo,
    nombre: fila.nombre,
    marca: fila.marca,
    descripcion: fila.descripcion,
    categoria: { id: fila.categoria_id, nombre: fila.categoria },
    proveedor: fila.proveedor_id ? { id: fila.proveedor_id, nombre: fila.proveedor ?? '' } : null,
    precioCompra: fila.precio_compra,
    precioVenta: fila.precio_venta,
    fechaVencimiento: fila.fecha_vencimiento,
    activo: fila.activo,
    creadoEn: fila.creado_en,
    inventario: {
      stockActual: fila.stock_actual,
      stockMinimo: fila.stock_minimo,
      ubicacion: fila.ubicacion,
      bajoStock: fila.bajo_stock,
    },
  };
}

/** Arma el `where` parametrizado y sus valores a partir de los filtros. */
function condiciones(filtros: FiltrosProductos) {
  return {
    where: `($1::text is null or p.codigo ilike $1 or p.nombre ilike $1 or p.marca ilike $1)
        and ($2::int is null or p.categoria_id = $2)
        and ($3::int is null or p.proveedor_id = $3)
        and ($4::boolean is null or p.activo = $4)
        and ($5::boolean is null or (i.stock_actual <= i.stock_minimo) = $5)`,
    parametros: [
      filtros.q ? `%${filtros.q}%` : null,
      filtros.categoriaId ?? null,
      filtros.proveedorId ?? null,
      filtros.activo ?? null,
      filtros.bajoStock ?? null,
    ] as unknown[],
  };
}

/**
 * Lista productos con filtros y paginación.
 *
 * Recibe: `filtros` con `q` (código, nombre o marca), categoría, proveedor,
 * `activo`, `bajoStock` y paginación; los ausentes no filtran.
 * Devuelve: `{ datos, meta }` con los productos ya convertidos a DTO (categoría
 * y proveedor anidados, más su bloque de inventario).
 */
export async function listar(filtros: FiltrosProductos) {
  const { where, parametros } = condiciones(filtros);
  const desplazamiento = (filtros.pagina - 1) * filtros.limite;

  const [totales] = await consultar<{ total: number }>(
    `select count(*)::int as total
       from producto p join inventario i on i.producto_id = p.id
      where ${where}`,
    parametros
  );

  const filas = await consultar<FilaProducto>(
    `${SELECCION} where ${where} order by p.nombre limit $6 offset $7`,
    [...parametros, filtros.limite, desplazamiento]
  );

  const total = totales?.total ?? 0;

  return {
    datos: filas.map(aProducto),
    meta: {
      pagina: filtros.pagina,
      limite: filtros.limite,
      total,
      totalPaginas: Math.max(1, Math.ceil(total / filtros.limite)),
    },
  };
}

/**
 * Devuelve un producto por id, con su inventario.
 *
 * Recibe: el id.
 * Devuelve: el producto convertido a DTO.
 * Lanza: 404 `PRODUCTO_NO_ENCONTRADO`. Es la comprobación que reutilizan la
 * edición y el cambio de estado.
 */
export async function obtener(id: number): Promise<ProductoDto> {
  const fila = await consultarUno<FilaProducto>(`${SELECCION} where p.id = $1`, [id]);

  if (!fila) {
    throw new ApiError(404, 'PRODUCTO_NO_ENCONTRADO', 'El producto no existe');
  }

  return aProducto(fila);
}

/**
 * Crea un producto con su inventario.
 *
 * Recibe: `datos` (código, nombre, marca, categoría, precios y opcionales) y el
 * `usuarioId` que lo da de alta, para firmar el movimiento inicial.
 * Devuelve: el producto creado, ya releído con su inventario.
 * Lanza: 409 `CODIGO_DUPLICADO` (la comparación ignora mayúsculas) y los errores
 * de categoría o proveedor inexistentes que traduce `manejarErrores`.
 *
 * En una transacción: inserta el producto, crea su fila de inventario con el
 * stock inicial y mínimo (el mínimo, si no llega, sale del parámetro
 * `stock_minimo_defecto`) y, si hay stock inicial, deja un movimiento `inicial`
 * en el kardex para que ese saldo tenga origen.
 */
export async function crear(datos: DatosProducto, usuarioId: number): Promise<ProductoDto> {
  // R2.5: el código del producto no puede repetirse.
  const existe = await consultarUno<{ id: number }>(
    'select id from producto where upper(codigo) = upper($1)',
    [datos.codigo]
  );

  if (existe) {
    throw new ApiError(409, 'CODIGO_DUPLICADO', 'Ya existe un producto con ese código');
  }

  const minimoPorDefecto = await consultarUno<{ valor: string }>(
    "select valor from parametro where clave = 'stock_minimo_defecto'"
  );
  const stockMinimo = datos.stock_minimo ?? Number(minimoPorDefecto?.valor ?? 0);
  const stockInicial = datos.stock_inicial ?? 0;

  const id = await transaccion(async (cliente) => {
    const { rows } = await cliente.query<{ id: number }>(
      `insert into producto (codigo, nombre, marca, descripcion, categoria_id, proveedor_id,
                             precio_compra, precio_venta, fecha_vencimiento)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       returning id`,
      [
        datos.codigo.trim().toUpperCase(),
        datos.nombre.trim(),
        datos.marca.trim(),
        datos.descripcion?.trim() || null,
        datos.categoria_id,
        datos.proveedor_id ?? null,
        datos.precio_compra,
        datos.precio_venta,
        datos.fecha_vencimiento ?? null,
      ]
    );

    const idProducto = rows[0]!.id;

    await cliente.query(
      `insert into inventario (producto_id, stock_actual, stock_minimo, ubicacion)
       values ($1, $2, $3, $4)`,
      [idProducto, stockInicial, stockMinimo, datos.ubicacion?.trim() || null]
    );

    if (stockInicial > 0) {
      await cliente.query(
        `insert into movimiento_inventario (producto_id, tipo, cantidad, saldo, origen, usuario_id, observacion)
         values ($1, 'entrada', $2, $2, 'inicial', $3, $4)`,
        [idProducto, stockInicial, usuarioId, 'Stock inicial del producto']
      );
    }

    return idProducto;
  });

  return obtener(id);
}

/**
 * Actualiza los datos comerciales del producto.
 *
 * Recibe: el id y un objeto parcial sin `stock_inicial`, `stock_minimo` ni
 * `ubicacion` (esos se editan desde Inventario).
 * Devuelve: el producto releído con su inventario.
 * Lanza: 404 si no existe, 400 `SIN_CAMBIOS` si no vino nada y 409
 * `CODIGO_DUPLICADO` si el código nuevo ya lo usa otro producto.
 * El código se guarda en mayúsculas, igual que en el alta.
 */
export async function actualizar(
  id: number,
  cambios: Partial<Omit<DatosProducto, 'stock_inicial' | 'stock_minimo' | 'ubicacion'>>
): Promise<ProductoDto> {
  await obtener(id);

  const { asignaciones, parametros } = construirActualizacion({
    codigo: cambios.codigo?.trim().toUpperCase(),
    nombre: cambios.nombre?.trim(),
    marca: cambios.marca?.trim(),
    descripcion: cambios.descripcion === undefined ? undefined : cambios.descripcion?.trim() || null,
    categoria_id: cambios.categoria_id,
    proveedor_id: cambios.proveedor_id,
    precio_compra: cambios.precio_compra,
    precio_venta: cambios.precio_venta,
    fecha_vencimiento: cambios.fecha_vencimiento,
  });

  if (asignaciones.length === 0) {
    throw new ApiError(400, 'SIN_CAMBIOS', 'No indicaste ningún dato para actualizar');
  }

  if (cambios.codigo) {
    const duplicado = await consultarUno<{ id: number }>(
      'select id from producto where upper(codigo) = upper($1) and id <> $2',
      [cambios.codigo.trim().toUpperCase(), id]
    );

    if (duplicado) {
      throw new ApiError(409, 'CODIGO_DUPLICADO', 'Ya existe otro producto con ese código');
    }
  }

  parametros.push(id);

  await consultar(
    `update producto set ${asignaciones.join(', ')} where id = $${parametros.length}`,
    parametros
  );

  return obtener(id);
}

/**
 * Baja o reactivación lógica del producto.
 *
 * Recibe: el id y `activo`.
 * Devuelve: el producto con el estado nuevo.
 * No se borra: ventas, compras y kardex lo referencian, y un producto inactivo
 * simplemente deja de ofrecerse y de aceptarse en operaciones nuevas.
 */
export async function cambiarEstado(id: number, activo: boolean): Promise<ProductoDto> {
  await obtener(id);
  await consultar('update producto set activo = $1 where id = $2', [activo, id]);
  return obtener(id);
}
