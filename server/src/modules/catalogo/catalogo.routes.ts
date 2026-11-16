import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './catalogo.service.ts';

const esquemaId = z.object({ id: z.coerce.number().int().positive() });

const esquemaFiltro = z.object({ q: z.string().trim().max(60).optional() });

// ---------------- Categorías ----------------

export const rutasCategorias = Router();

rutasCategorias.use(autenticar);

rutasCategorias.get(
  '/',
  autorizar('productos', 'ver'),
  manejar(async (req, res) => {
    const { q } = leerQuery(esquemaFiltro, req.query);
    res.json({ datos: await servicio.listarCategorias(q) });
  })
);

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

rutasProveedores.get(
  '/',
  autorizar('productos', 'ver'),
  manejar(async (req, res) => {
    const { q } = leerQuery(esquemaFiltro, req.query);
    res.json({ datos: await servicio.listarProveedores(q) });
  })
);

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
