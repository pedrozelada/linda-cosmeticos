/**
 * Rutas de inventario: existencias, alertas, kardex, ingresos de mercadería y
 * edición del stock mínimo/ubicación.
 *
 * Leer existencias y kardex pide `inventario/ver`; cargar mercadería pide
 * `crear`; cambiar mínimo y ubicación pide `editar`.
 */
import { Router } from 'express';
import { z } from 'zod';
import { transaccion } from '../../db/pool.ts';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './inventario.service.ts';

/** Valida el `:productoId` de la ruta como entero positivo. */
const esquemaProductoId = z.object({ productoId: z.coerce.number().int().positive() });

const esquemaFiltros = z.object({
  q: z.string().trim().max(60).optional(),
  categoria: z.string().trim().max(30).optional(),
  bajo_stock: z.enum(['true', 'false']).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

/** Filtros del kardex: producto, tipo de movimiento y rango de fechas. */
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

/** Ingreso de mercadería: varias líneas y sin productos repetidos. */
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

// GET /api/inventario — existencias paginadas. Permiso: inventario/ver.
// Query: `q`, `categoria`, `bajo_stock`, `pagina`, `limite`.
// Respuesta: `{ datos, meta }` desde la vista de inventario general.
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

// GET /api/inventario/bajo-stock — productos en o bajo el mínimo.
// Permiso: inventario/ver. Respuesta: `{ datos: [...] }` con el faltante.
rutasInventario.get(
  '/bajo-stock',
  autorizar('inventario', 'ver'),
  manejar(async (_req, res) => {
    res.json({ datos: await servicio.bajoStock() });
  })
);

// GET /api/inventario/por-vencer — próximos a vencer según el parámetro.
// Permiso: inventario/ver. Respuesta: `{ datos: [...] }` con días restantes.
rutasInventario.get(
  '/por-vencer',
  autorizar('inventario', 'ver'),
  manejar(async (_req, res) => {
    res.json({ datos: await servicio.porVencer() });
  })
);

// GET /api/inventario/movimientos — kardex paginado, del más nuevo al más
// viejo. Permiso: inventario/ver.
// Query: `producto_id`, `tipo`, `desde`, `hasta`, `pagina`, `limite`.
// Respuesta: `{ datos, meta }` con saldo, origen y usuario de cada movimiento.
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

// POST /api/inventario/ingresos — ingreso de mercadería sin compra asociada.
// Permiso: inventario/crear.
// Cuerpo: `{ observacion?, items: [{ producto_id, cantidad, costo_unitario? }] }`.
// Respuesta: 201 `{ datos: movimientos[] }` con el saldo de cada línea.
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

// PUT /api/inventario/:productoId — cambia stock mínimo y/o ubicación.
// Permiso: inventario/editar. Cuerpo: `{ stock_minimo?, ubicacion? }`.
// Respuesta: `{ datos: inventario }`; 404 si el producto no tiene inventario.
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
