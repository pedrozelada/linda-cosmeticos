import { Router } from 'express';
import { z } from 'zod';
import { transaccion } from '../../db/pool.ts';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './inventario.service.ts';

const esquemaProductoId = z.object({ productoId: z.coerce.number().int().positive() });

const esquemaFiltros = z.object({
  q: z.string().trim().max(60).optional(),
  categoria: z.string().trim().max(30).optional(),
  bajo_stock: z.enum(['true', 'false']).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

const esquemaMovimientos = z.object({
  producto_id: z.coerce.number().int().positive().optional(),
  tipo: z
    .enum(['entrada', 'salida', 'ajuste', 'devolucion_entrada', 'devolucion_salida'])
    .optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

const esquemaIngreso = z.object({
  observacion: z.string().trim().max(120).optional(),
  items: z
    .array(
      z.object({
        producto_id: z.coerce.number().int().positive(),
        cantidad: z.coerce.number().int().positive('La cantidad debe ser mayor a cero'),
        costo_unitario: z.coerce.number().min(0).optional(),
      })
    )
    .min(1, 'Agrega al menos un producto')
    .refine((items) => new Set(items.map((item) => item.producto_id)).size === items.length, {
      message: 'Hay productos repetidos en el ingreso',
    }),
});

const esquemaInventario = z.object({
  stock_minimo: z.coerce.number().int().min(0).optional(),
  ubicacion: z.string().trim().max(30).nullable().optional(),
});

export const rutasInventario = Router();

rutasInventario.use(autenticar);

rutasInventario.get(
  '/',
  autorizar('inventario', 'ver'),
  manejar(async (req, res) => {
    const filtros = leerQuery(esquemaFiltros, req.query);

    res.json(
      await servicio.listar({
        q: filtros.q,
        categoria: filtros.categoria,
        bajoStock: filtros.bajo_stock === undefined ? undefined : filtros.bajo_stock === 'true',
        pagina: filtros.pagina,
        limite: filtros.limite,
      })
    );
  })
);

rutasInventario.get(
  '/bajo-stock',
  autorizar('inventario', 'ver'),
  manejar(async (_req, res) => {
    res.json({ datos: await servicio.bajoStock() });
  })
);

rutasInventario.get(
  '/por-vencer',
  autorizar('inventario', 'ver'),
  manejar(async (_req, res) => {
    res.json({ datos: await servicio.porVencer() });
  })
);

rutasInventario.get(
  '/movimientos',
  autorizar('inventario', 'ver'),
  manejar(async (req, res) => {
    const filtros = leerQuery(esquemaMovimientos, req.query);

    res.json(
      await servicio.movimientos({
        productoId: filtros.producto_id,
        tipo: filtros.tipo,
        desde: filtros.desde,
        hasta: filtros.hasta,
        pagina: filtros.pagina,
        limite: filtros.limite,
      })
    );
  })
);

rutasInventario.post(
  '/ingresos',
  autorizar('inventario', 'crear'),
  validar(esquemaIngreso),
  manejar(async (req, res) => {
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    const { observacion, items } = req.body as z.infer<typeof esquemaIngreso>;

    const movimientos = await transaccion((cliente) =>
      servicio.registrarIngreso(cliente, {
        items,
        observacion,
        origen: 'ingreso',
        usuarioId,
      })
    );

    res.status(201).json({ datos: movimientos });
  })
);

rutasInventario.put(
  '/:productoId',
  autorizar('inventario', 'editar'),
  validar(esquemaInventario),
  manejar(async (req, res) => {
    const { productoId } = leerQuery(esquemaProductoId, req.params);
    const datos = await servicio.actualizarInventario(productoId, req.body);
    res.json({ datos });
  })
);
