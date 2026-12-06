/**
 * Rutas de catálogo: categorías y proveedores. Se administran desde el módulo
 * Productos, por eso comparten sus permisos (`productos`) y no tienen un módulo
 * propio en la matriz.
 */
import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './catalogo.service.ts';

/** Valida el `:id` de la ruta como entero positivo (si no, 400). */
const esquemaId = z.object({ id: z.coerce.number().int().positive() });

/** Búsqueda opcional por nombre (o empresa/NIT en proveedores), máximo 60 caracteres. */
const esquemaFiltro = z.object({ q: z.string().trim().max(60).optional() });

// ---------------- Categorías ----------------

export const rutasCategorias = Router();

rutasCategorias.use(autenticar);

// GET /api/categorias — lista con conteo de productos. Permiso: productos/ver.
// Query: `q` (texto libre). Respuesta: `{ datos: CategoriaDto[] }`.
rutasCategorias.get(
  '/',
  autorizar('productos', 'ver'),
  manejar(async (req, res) => {
    const { q } = leerQuery(esquemaFiltro, req.query);
    res.json({ datos: await servicio.listarCategorias(q) });
  })
);

// POST /api/categorias — crea una categoría. Permiso: productos/crear.
// Cuerpo: `{ nombre, descripcion? }`.
// Respuesta: 201 `{ datos: CategoriaDto }`; 409 si el nombre se repite.
rutasCategorias.post(
  '/',
  autorizar('productos', 'crear'),
  validar(
    z.object({
      nombre: z.string().trim().min(2, 'El nombre es obligatorio').max(30),
      descripcion: z.string().trim().max(100).optional(),
    })
  ),
  manejar(async (req, res) => {
    const datos = await servicio.crearCategoria(req.body);
    res.status(201).json({ datos });
  })
);

// PUT /api/categorias/:id — edita parcialmente. Permiso: productos/editar.
// Cuerpo: `{ nombre?, descripcion? }`. Respuesta: `{ datos: CategoriaDto }`.
rutasCategorias.put(
  '/:id',
  autorizar('productos', 'editar'),
  validar(
    z.object({
      nombre: z.string().trim().min(2).max(30).optional(),
      descripcion: z.string().trim().max(100).optional(),
    })
  ),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.actualizarCategoria(id, req.body) });
  })
);

// ---------------- Proveedores ----------------

export const rutasProveedores = Router();

rutasProveedores.use(autenticar);

// GET /api/proveedores — lista con conteo de productos. Permiso: productos/ver.
// Query: `q` (empresa o NIT). Respuesta: `{ datos: ProveedorDto[] }`.
rutasProveedores.get(
  '/',
  autorizar('productos', 'ver'),
  manejar(async (req, res) => {
    const { q } = leerQuery(esquemaFiltro, req.query);
    res.json({ datos: await servicio.listarProveedores(q) });
  })
);

// POST /api/proveedores — registra un proveedor. Permiso: productos/crear.
// Cuerpo: `{ nombre_empresa, nit, telefono?, email? }`.
// Respuesta: 201 `{ datos: ProveedorDto }`; 409 si el NIT se repite.
rutasProveedores.post(
  '/',
  autorizar('productos', 'crear'),
  validar(
    z.object({
      nombre_empresa: z.string().trim().min(3, 'El nombre es obligatorio').max(50),
      nit: z.string().trim().min(5, 'El NIT es obligatorio').max(12),
      telefono: z.string().trim().max(15).optional(),
      email: z.string().trim().email('El correo no es válido').max(80).optional(),
    })
  ),
  manejar(async (req, res) => {
    const datos = await servicio.crearProveedor(req.body);
    res.status(201).json({ datos });
  })
);

// PUT /api/proveedores/:id — edita parcialmente. Permiso: productos/editar.
// Cuerpo: los mismos campos, todos opcionales.
// Respuesta: `{ datos: ProveedorDto }`.
rutasProveedores.put(
  '/:id',
  autorizar('productos', 'editar'),
  validar(
    z.object({
      nombre_empresa: z.string().trim().min(3).max(50).optional(),
      nit: z.string().trim().min(5).max(12).optional(),
      telefono: z.string().trim().max(15).optional(),
      email: z.string().trim().email('El correo no es válido').max(80).optional(),
    })
  ),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.actualizarProveedor(id, req.body) });
  })
);
