import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './productos.service.ts';

const esquemaId = z.object({ id: z.coerce.number().int().positive() });

const fecha = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Usa el formato AAAA-MM-DD')
  .nullable();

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

const aBooleano = (valor?: 'true' | 'false') => (valor === undefined ? undefined : valor === 'true');

export const rutasProductos = Router();

rutasProductos.use(autenticar);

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

rutasProductos.get(
  '/:id',
  autorizar('productos', 'ver'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.obtener(id) });
  })
);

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
