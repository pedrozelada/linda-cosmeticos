import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './devoluciones.service.ts';

const esquemaId = z.object({ id: z.coerce.number().int().positive() });

const esquemaFiltros = z.object({
  estado: z
    .enum(['pendiente', 'evaluada', 'autorizada', 'rechazada', 'no_procede', 'completada'])
    .optional(),
  desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  venta_id: z.coerce.number().int().positive().optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

const esquemaCrear = z.object({
  venta_id: z.coerce.number().int().positive(),
  detalle_venta_id: z.coerce.number().int().positive(),
  cantidad: z.coerce.number().int().positive('La cantidad debe ser mayor a cero'),
  motivo: z.string().trim().min(5, 'Describí el motivo de la devolución').max(100),
});

const esquemaEvaluacion = z.object({
  resultado_evaluacion: z.string().trim().min(3, 'Describí el resultado de la evaluación').max(100),
  procede: z.boolean(),
  motivo_rechazo: z.string().trim().max(100).optional(),
});

const esquemaAutorizacion = z.object({
  tipo_operacion: z.enum(['reembolso', 'cambio']),
  producto_nuevo_id: z.coerce.number().int().positive().optional(),
  cantidad_nueva: z.coerce.number().int().positive().optional(),
});

const esquemaRechazo = z.object({
  motivo_rechazo: z.string().trim().min(5, 'Indicá el motivo del rechazo').max(100),
});

export const rutasDevoluciones = Router();

rutasDevoluciones.use(autenticar);

rutasDevoluciones.get(
  '/',
  autorizar('devoluciones', 'ver'),
  manejar(async (req, res) => {
    const filtros = leerQuery(esquemaFiltros, req.query);

    res.json(
      await servicio.listar({
        estado: filtros.estado,
        desde: filtros.desde,
        hasta: filtros.hasta,
        ventaId: filtros.venta_id,
        pagina: filtros.pagina,
        limite: filtros.limite,
      })
    );
  })
);

rutasDevoluciones.get(
  '/:id',
  autorizar('devoluciones', 'ver'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.obtener(id) });
  })
);

rutasDevoluciones.post(
  '/',
  autorizar('devoluciones', 'crear'),
  validar(esquemaCrear),
  manejar(async (req, res) => {
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.status(201).json({ datos: await servicio.crear(req.body, usuarioId) });
  })
);

rutasDevoluciones.patch(
  '/:id/evaluar',
  autorizar('devoluciones', 'editar'),
  validar(esquemaEvaluacion),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.json({ datos: await servicio.evaluar(id, req.body, usuarioId) });
  })
);

rutasDevoluciones.patch(
  '/:id/autorizar',
  autorizar('devoluciones', 'editar'),
  validar(esquemaAutorizacion),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.json({ datos: await servicio.autorizar(id, req.body, usuarioId) });
  })
);

rutasDevoluciones.patch(
  '/:id/completar',
  autorizar('devoluciones', 'editar'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.json({ datos: await servicio.completar(id, usuarioId) });
  })
);

rutasDevoluciones.patch(
  '/:id/rechazar',
  autorizar('devoluciones', 'editar'),
  validar(esquemaRechazo),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    const { motivo_rechazo } = req.body as z.infer<typeof esquemaRechazo>;
    res.json({ datos: await servicio.rechazar(id, motivo_rechazo, usuarioId) });
  })
);
