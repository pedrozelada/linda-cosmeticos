import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './ventas.service.ts';

const esquemaId = z.object({ id: z.coerce.number().int().positive() });

const esquemaFiltros = z.object({
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  modalidad: z.enum(['mostrador', 'linea']).optional(),
  estado: z.enum(['registrada', 'anulada']).optional(),
  cliente_id: z.coerce.number().int().positive().optional(),
  q: z.string().trim().max(60).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

const esquemaCrear = z.object({
  modalidad: z.enum(['mostrador', 'linea']).default('mostrador'),
  cliente_id: z.coerce.number().int().positive().nullable().optional(),
  nit_cliente: z.string().trim().max(15).optional(),
  razon_social: z.string().trim().max(60).optional(),
  monto_pagado: z.coerce.number().min(0).optional(),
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
      message: 'Hay productos repetidos en la venta',
    }),
});

export const rutasVentas = Router();

rutasVentas.use(autenticar);

rutasVentas.get(
  '/',
  autorizar('ventas', 'ver'),
  manejar(async (req, res) => {
    const filtros = leerQuery(esquemaFiltros, req.query);

    res.json(
      await servicio.listar({
        desde: filtros.desde,
        hasta: filtros.hasta,
        modalidad: filtros.modalidad,
        estado: filtros.estado,
        clienteId: filtros.cliente_id,
        q: filtros.q,
        pagina: filtros.pagina,
        limite: filtros.limite,
      })
    );
  })
);

rutasVentas.get(
  '/:id',
  autorizar('ventas', 'ver'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.obtener(id) });
  })
);

rutasVentas.post(
  '/',
  autorizar('ventas', 'crear'),
  validar(esquemaCrear),
  manejar(async (req, res) => {
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.status(201).json({ datos: await servicio.crear(req.body, usuarioId) });
  })
);

rutasVentas.patch(
  '/:id/anular',
  autorizar('ventas', 'eliminar'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.json({ datos: await servicio.anular(id, usuarioId) });
  })
);
