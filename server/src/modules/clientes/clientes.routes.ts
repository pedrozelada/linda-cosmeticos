/**
 * Rutas de clientes. Se usan en Ventas (elegir cliente, alta rápida), por eso
 * el permiso es del módulo `ventas` y no hay un módulo `clientes`.
 */
import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './clientes.service.ts';

/** Valida el `:id` de la ruta como entero positivo. */
const esquemaId = z.object({ id: z.coerce.number().int().positive() });

/** Campos editables de un cliente; se reutilizan para crear y actualizar. */
const camposCliente = {
  nit: z.string().trim().min(4, 'El NIT/CI es obligatorio').max(15),
  nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(30),
  apellido: z.string().trim().min(2, 'El apellido es obligatorio').max(30),
  direccion: z.string().trim().max(50).optional(),
  telefono: z.string().trim().max(15).optional(),
};

const esquemaCrear = z.object(camposCliente);
const esquemaActualizar = z.object(camposCliente).partial();
const esquemaEstado = z.object({ activo: z.boolean() });

/** Filtros del listado: texto libre, estado y paginación. */
const esquemaFiltros = z.object({
  q: z.string().trim().max(60).optional(),
  activo: z.enum(['true', 'false']).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

export const rutasClientes = Router();

rutasClientes.use(autenticar);

// GET /api/clientes — listado paginado. Permiso: ventas/ver.
// Query: `q`, `activo` (true/false), `pagina`, `limite`.
// Respuesta: `{ datos: ClienteDto[], meta: { pagina, limite, total, totalPaginas } }`.
rutasClientes.get(
  '/',
  autorizar('ventas', 'ver'),
  manejar(async (req, res) => {
    const filtros = leerQuery(esquemaFiltros, req.query);

    res.json(
      await servicio.listar({
        q: filtros.q,
        activo: filtros.activo === undefined ? undefined : filtros.activo === 'true',
        pagina: filtros.pagina,
        limite: filtros.limite,
      })
    );
  })
);

// GET /api/clientes/:id — ficha de un cliente. Permiso: ventas/ver.
// Respuesta: `{ datos: ClienteDto }`; 404 si no existe.
rutasClientes.get(
  '/:id',
  autorizar('ventas', 'ver'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.obtener(id) });
  })
);

// POST /api/clientes — alta (también se usa desde el punto de venta).
// Permiso: ventas/crear. Cuerpo: `{ nit, nombre, apellido, direccion?, telefono? }`.
// Respuesta: 201 `{ datos: ClienteDto }`; 409 si el NIT/CI se repite.
rutasClientes.post(
  '/',
  autorizar('ventas', 'crear'),
  validar(esquemaCrear),
  manejar(async (req, res) => {
    res.status(201).json({ datos: await servicio.crear(req.body) });
  })
);

// PUT /api/clientes/:id — edición parcial. Permiso: ventas/editar.
// Cuerpo: los mismos campos, todos opcionales.
// Respuesta: `{ datos: ClienteDto }`.
rutasClientes.put(
  '/:id',
  autorizar('ventas', 'editar'),
  validar(esquemaActualizar),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.actualizar(id, req.body) });
  })
);

// PATCH /api/clientes/:id/estado — alta o baja lógica. Permiso: ventas/editar.
// Cuerpo: `{ activo: boolean }`. Respuesta: `{ datos: ClienteDto }`.
rutasClientes.patch(
  '/:id/estado',
  autorizar('ventas', 'editar'),
  validar(esquemaEstado),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const { activo } = req.body as z.infer<typeof esquemaEstado>;
    res.json({ datos: await servicio.cambiarEstado(id, activo) });
  })
);
