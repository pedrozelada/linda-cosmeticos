/**
 * Rutas de productos: catálogo, alta/edición y baja lógica. La query y el
 * cuerpo se validan con zod y el servicio arma el SQL.
 *
 * Leer pide `productos/ver`; crear, `productos/crear`; editar y cambiar estado,
 * `productos/editar`.
 */
import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './productos.service.ts';

/** Valida el `:id` de la ruta como entero positivo. */
const esquemaId = z.object({ id: z.coerce.number().int().positive() });

/** Fecha opcional en formato AAAA-MM-DD (o null). */
const fecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD')
  .nullable();

/** Campos de producto compartidos por la creación y la edición. */
const camposProducto = {
  codigo: z.string().trim().min(1, 'El código es obligatorio').max(20),
  nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(50),
  marca: z.string().trim().min(1, 'La marca es obligatoria').max(40),
  descripcion: z.string().trim().max(150).nullable().optional(),
  categoria_id: z.coerce.number().int().positive('Selecciona una categoría'),
  proveedor_id: z.coerce.number().int().positive().nullable().optional(),
  precio_compra: z.coerce.number().min(0, 'El precio no puede ser negativo'),
  precio_venta: z.coerce.number().min(0, 'El precio no puede ser negativo'),
  fecha_vencimiento: fecha.optional(),
};

const esquemaCrear = z.object({
  ...camposProducto,
  stock_inicial: z.coerce.number().int().min(0).default(0),
  stock_minimo: z.coerce.number().int().min(0).optional(),
  ubicacion: z.string().trim().max(30).nullable().optional(),
});

const esquemaActualizar = z.object(camposProducto).partial();

const esquemaEstado = z.object({ activo: z.boolean() });

const esquemaFiltros = z.object({
  q: z.string().trim().max(60).optional(),
  categoria_id: z.coerce.number().int().positive().optional(),
  proveedor_id: z.coerce.number().int().positive().optional(),
  activo: z.enum(['true', 'false']).optional(),
  bajo_stock: z.enum(['true', 'false']).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

/** Convierte `'true'`/`'false'` de la query al booleano que espera el servicio. */
const aBooleano = (valor?: 'true' | 'false') => (valor === undefined ? undefined : valor === 'true');

export const rutasProductos = Router();

rutasProductos.use(autenticar);

// GET /api/productos — catálogo paginado. Permiso: productos/ver.
// Query: `q`, `categoria_id`, `proveedor_id`, `activo`, `bajo_stock`,
// `pagina`, `limite`. Respuesta: `{ datos, meta }` con inventario anidado.
rutasProductos.get(
  '/',
  autorizar('productos', 'ver'),
  manejar(async (req, res) => {
    const filtros = leerQuery(esquemaFiltros, req.query);

    res.json(
      await servicio.listar({
        q: filtros.q,
        categoriaId: filtros.categoria_id,
        proveedorId: filtros.proveedor_id,
        activo: aBooleano(filtros.activo),
        bajoStock: aBooleano(filtros.bajo_stock),
        pagina: filtros.pagina,
        limite: filtros.limite,
      })
    );
  })
);

// GET /api/productos/:id — ficha con inventario. Permiso: productos/ver.
// Respuesta: `{ datos: ProductoDto }`; 404 si no existe.
rutasProductos.get(
  '/:id',
  autorizar('productos', 'ver'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.obtener(id) });
  })
);

// POST /api/productos — alta con inventario y stock inicial.
// Permiso: productos/crear.
// Cuerpo: datos del producto más `stock_inicial`, `stock_minimo`, `ubicacion`.
// Respuesta: 201 `{ datos: ProductoDto }`; 409 si el código se repite.
rutasProductos.post(
  '/',
  autorizar('productos', 'crear'),
  validar(esquemaCrear),
  manejar(async (req, res) => {
    const idUsuario = (req as PeticionAutenticada).usuario!.id;
    const datos = await servicio.crear(req.body as z.infer<typeof esquemaCrear>, idUsuario);
    res.status(201).json({ datos });
  })
);

// PUT /api/productos/:id — edición parcial de los datos comerciales.
// Permiso: productos/editar. Cuerpo: los campos del producto, opcionales.
// Respuesta: `{ datos: ProductoDto }`.
rutasProductos.put(
  '/:id',
  autorizar('productos', 'editar'),
  validar(esquemaActualizar),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const datos = await servicio.actualizar(id, req.body as z.infer<typeof esquemaActualizar>);
    res.json({ datos });
  })
);

// PATCH /api/productos/:id/estado — alta o baja lógica.
// Permiso: productos/editar. Cuerpo: `{ activo: boolean }`.
// Respuesta: `{ datos: ProductoDto }`.
rutasProductos.patch(
  '/:id/estado',
  autorizar('productos', 'editar'),
  validar(esquemaEstado),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const { activo } = req.body as z.infer<typeof esquemaEstado>;
    res.json({ datos: await servicio.cambiarEstado(id, activo) });
  })
);
