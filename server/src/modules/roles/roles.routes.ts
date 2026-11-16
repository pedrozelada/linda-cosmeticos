import { Router } from 'express';
import { z } from 'zod';
import { MODULOS } from '../../dominio/modulos.ts';
import { autenticar, autorizar } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './roles.service.ts';

const esquemaId = z.object({ id: z.coerce.number().int().positive() });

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

rutasRoles.get(
  '/',
  autorizar('usuarios', 'ver'),
  manejar(async (_req, res) => {
    res.json({ datos: await servicio.listarRoles() });
  })
);

rutasRoles.get(
  '/:id/permisos',
  autorizar('usuarios', 'ver'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.permisosDe(id) });
  })
);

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
