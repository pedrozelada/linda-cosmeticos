/**
 * Rutas de roles: listado y edición de la matriz de permisos por módulo.
 * Viven bajo el permiso del módulo `usuarios`, porque administrar roles es
 * parte de administrar cuentas.
 */
import { Router } from 'express';
import { z } from 'zod';
import { MODULOS } from '../../dominio/modulos.ts';
import { autenticar, autorizar } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './roles.service.ts';

/** Valida el `:id` del rol como entero positivo. */
const esquemaId = z.object({ id: z.coerce.number().int().positive() });

/** Matriz completa: debe traer exactamente una fila por módulo del sistema. */
const esquemaMatriz = z.object({
  permisos: z
    .array(
      z.object({
        modulo: z.enum(MODULOS),
        ver: z.boolean(),
        crear: z.boolean(),
        editar: z.boolean(),
        eliminar: z.boolean(),
      })
    )
    .length(MODULOS.length, `La matriz debe incluir los ${MODULOS.length} módulos`),
});

export const rutasRoles = Router();

rutasRoles.use(autenticar);

// GET /api/roles — roles disponibles. Permiso: usuarios/ver.
// Respuesta: `{ datos: [{ id, codigo, nombre, descripcion }] }`.
rutasRoles.get(
  '/',
  autorizar('usuarios', 'ver'),
  manejar(async (_req, res) => {
    res.json({ datos: await servicio.listarRoles() });
  })
);

// GET /api/roles/:id/permisos — matriz completa del rol.
// Permiso: usuarios/ver. Respuesta: `{ datos: { rol, permisos } }`.
rutasRoles.get(
  '/:id/permisos',
  autorizar('usuarios', 'ver'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.permisosDe(id) });
  })
);

// PUT /api/roles/:id/permisos — reemplaza la matriz.
// Permiso: usuarios/editar.
// Cuerpo: `{ permisos: [{ modulo, ver, crear, editar, eliminar }] }`, con una
// fila por módulo. Respuesta: `{ datos: { rol, permisos } }`.
rutasRoles.put(
  '/:id/permisos',
  autorizar('usuarios', 'editar'),
  validar(esquemaMatriz),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const { permisos } = req.body as z.infer<typeof esquemaMatriz>;
    res.json({ datos: await servicio.actualizarPermisos(id, permisos) });
  })
);
