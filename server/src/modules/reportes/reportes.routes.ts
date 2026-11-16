import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './reportes.service.ts';

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const esquemaRango = z.object({
  desde: fecha.optional(),
  hasta: fecha.optional(),
});

const esquemaRanking = esquemaRango.extend({
  limite: z.coerce.number().int().min(1).max(50).default(10),
});

const esquemaClave = z.object({ clave: z.string().trim().min(1).max(40) });
const esquemaValor = z.object({ valor: z.string().trim().min(1).max(60) });

export const rutasReportes = Router();

rutasReportes.use(autenticar);

rutasReportes.get(
  '/ventas-por-dia',
  autorizar('reportes', 'ver'),
  manejar(async (req, res) => {
    const rango = leerQuery(esquemaRango, req.query);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    const datos = await servicio.ventasPorDia(rango);
    await servicio.registrar('ventas_por_dia', usuarioId);
    res.json({ datos });
  })
);

rutasReportes.get(
  '/productos-mas-vendidos',
  autorizar('reportes', 'ver'),
  manejar(async (req, res) => {
    const { limite, ...rango } = leerQuery(esquemaRanking, req.query);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    const datos = await servicio.productosMasVendidos(rango, limite);
    await servicio.registrar('productos_mas_vendidos', usuarioId);
    res.json({ datos });
  })
);

rutasReportes.get(
  '/compras',
  autorizar('reportes', 'ver'),
  manejar(async (req, res) => {
    const rango = leerQuery(esquemaRango, req.query);
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    const datos = await servicio.compras(rango);
    await servicio.registrar('compras', usuarioId);
    res.json(datos);
  })
);

rutasReportes.get(
  '/inventario',
  autorizar('reportes', 'ver'),
  manejar(async (req, res) => {
    const usuarioId = (req as PeticionAutenticada).usuario!.id;
    const datos = await servicio.inventario();
    await servicio.registrar('inventario', usuarioId);
    res.json(datos);
  })
);

export const rutasParametros = Router();

rutasParametros.use(autenticar);

rutasParametros.get(
  '/',
  autorizar('reportes', 'ver'),
  manejar(async (_req, res) => {
    res.json({ datos: await servicio.listarParametros() });
  })
);

rutasParametros.put(
  '/:clave',
  autorizar('reportes', 'editar'),
  validar(esquemaValor),
  manejar(async (req, res) => {
    const { clave } = leerQuery(esquemaClave, req.params);
    const { valor } = req.body as z.infer<typeof esquemaValor>;
    res.json({ datos: await servicio.actualizarParametro(clave, valor) });
  })
);
