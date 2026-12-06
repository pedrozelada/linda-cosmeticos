/**
 * Rutas de devoluciones: solicitud, evaluación, autorización, registro final
 * y rechazo. Cada paso es un PATCH sobre la misma devolución: las lecturas piden
 * `ver`, la solicitud `crear` y los pasos de gestión `editar`.
 *
 * La ruta solo valida la forma del cuerpo; que el paso sea válido para el
 * estado actual lo decide el servicio.
 */
import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './devoluciones.service.ts';

/** Valida el `:id` de la ruta como entero positivo. */
const esquemaId = z.object({ id: z.coerce.number().int().positive() });

/** Filtros del listado: estado, fechas y venta de origen. */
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

/** Solicitud de devolución de una línea concreta de la venta. */
const esquemaCrear = z.object({
  venta_id: z.coerce.number().int().positive(),
  detalle_venta_id: z.coerce.number().int().positive(),
  cantidad: z.coerce.number().int().positive('La cantidad debe ser mayor a cero'),
  motivo: z.string().trim().min(5, 'Describí el motivo de la devolución').max(100),
});

/** Resultado de la evaluación: si procede y, si no, el motivo. */
const esquemaEvaluacion = z.object({
  resultado_evaluacion: z.string().trim().min(3, 'Describí el resultado de la evaluación').max(100),
  procede: z.boolean(),
  motivo_rechazo: z.string().trim().max(100).optional(),
});

/** Autorización: reembolso o cambio (con el producto nuevo y su cantidad). */
const esquemaAutorizacion = z.object({
  tipo_operacion: z.enum(['reembolso', 'cambio']),
  producto_nuevo_id: z.coerce.number().int().positive().optional(),
  cantidad_nueva: z.coerce.number().int().positive().optional(),
});

/** Rechazo con el motivo obligatorio. */
const esquemaRechazo = z.object({
  motivo_rechazo: z.string().trim().min(5, 'Indicá el motivo del rechazo').max(100),
});

export const rutasDevoluciones = Router();

rutasDevoluciones.use(autenticar);

// GET /api/devoluciones — listado paginado. Permiso: devoluciones/ver.
// Query: `estado`, `desde`, `hasta`, `venta_id`, `pagina`, `limite`.
// Respuesta: `{ datos, meta }` con la venta, el cliente y los productos.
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

// GET /api/devoluciones/:id — detalle con todas sus relaciones.
// Permiso: devoluciones/ver. Respuesta: `{ datos: devolucion }`.
rutasDevoluciones.get(
  '/:id',
  autorizar('devoluciones', 'ver'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.obtener(id) });
  })
);

// POST /api/devoluciones — solicitud sobre una línea de la venta.
// Permiso: devoluciones/crear.
// Cuerpo: `{ venta_id, detalle_venta_id, cantidad, motivo }`.
// Respuesta: 201 `{ datos: devolucion }` en estado `pendiente`.
rutasDevoluciones.post(
  '/',
  autorizar('devoluciones', 'crear'),
  validar(esquemaCrear),
  manejar(async (req, res) => {
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.status(201).json({ datos: await servicio.crear(req.body, usuarioId) });
  })
);

// PATCH /api/devoluciones/:id/evaluar — decide si procede.
// Permiso: devoluciones/editar.
// Cuerpo: `{ resultado_evaluacion, procede, motivo_rechazo? }`.
// Respuesta: `{ datos: devolucion }` en `evaluada` o `rechazada`.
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

// PATCH /api/devoluciones/:id/autorizar — reembolso o cambio.
// Permiso: devoluciones/editar.
// Cuerpo: `{ tipo_operacion, producto_nuevo_id?, cantidad_nueva? }`.
// Respuesta: `{ datos: devolucion }` en `autorizada`, con el monto calculado.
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

// PATCH /api/devoluciones/:id/completar — reingresa el producto y entrega el
// cambio. Permiso: devoluciones/editar. Sin cuerpo.
// Respuesta: `{ datos: devolucion }` en `completada` con su comprobante.
rutasDevoluciones.patch(
  '/:id/completar',
  autorizar('devoluciones', 'editar'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    res.json({ datos: await servicio.completar(id, usuarioId) });
  })
);

// PATCH /api/devoluciones/:id/rechazar — rechazo directo con motivo.
// Permiso: devoluciones/editar. Cuerpo: `{ motivo_rechazo }`.
// Respuesta: `{ datos: devolucion }` en `rechazada`.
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
