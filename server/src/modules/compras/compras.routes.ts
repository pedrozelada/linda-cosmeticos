import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './compras.service.ts';

const esquemaId = z.object({ id: z.coerce.number().int().positive() });

const esquemaFiltros = z.object({
  estado: z.enum(['pendiente', 'aprobada', 'registrada', 'anulada']).optional(),
  proveedor_id: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(60).optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

const esquemaCrear = z.object({
  proveedor_id: z.coerce.number().int().positive(),
  observacion: z.string().trim().max(150).optional(),
  items: z
    .array(
      z.object({
        producto_id: z.coerce.number().int().positive(),
        cantidad: z.coerce.number().int().positive('La cantidad debe ser mayor a cero'),
        precio_unitario: z.coerce.number().min(0).optional(),
      })
    )
    .min(1, 'Agrega al menos un producto')
    .refine((items) => new Set(items.map((item) => item.producto_id)).size === items.length, {
      message: 'Hay productos repetidos en la compra',
    }),
});

export const rutasCompras = Router();

rutasCompras.use(autenticar);

rutasCompras.get(
  '/',
  autorizar('compras', 'ver'),
  manejar(async (req, res) => {
    const filtros = leerQuery(esquemaFiltros, req.query);

    res.json(
      await servicio.listar({
        estado: filtros.estado,
        proveedorId: filtros.proveedor_id,
        q: filtros.q,
        desde: filtros.desde,
        hasta: filtros.hasta,
        pagina: filtros.pagina,
        limite: filtros.limite,
      })
    );
  })
);

rutasCompras.get(
  '/:id',
  autorizar('compras', 'ver'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.obtener(id) });
  })
);

rutasCompras.post(
  '/',
  autorizar('compras', 'crear'),
  validar(esquemaCrear),
  manejar(async (req, res) => {
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.status(201).json({ datos: await servicio.crear(req.body, usuarioId) });
  })
);

rutasCompras.patch(
  '/:id/aprobar',
  autorizar('compras', 'editar'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.json({ datos: await servicio.aprobar(id, usuarioId) });
  })
);

rutasCompras.patch(
  '/:id/recepcion',
  autorizar('compras', 'editar'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.json({ datos: await servicio.recepcionar(id, usuarioId) });
  })
);

rutasCompras.patch(
  '/:id/anular',
  autorizar('compras', 'eliminar'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.anular(id) });
  })
);
