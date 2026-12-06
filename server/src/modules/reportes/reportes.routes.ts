/**
 * Rutas de reportes y parámetros. Cada reporte se registra en la tabla
 * `reporte` para dejar trazabilidad de quién lo consultó.
 *
 * Consultar exige `reportes/ver`; cambiar un parámetro, `reportes/editar`. El
 * registro de trazabilidad se escribe después de calcular el reporte y antes de
 * responder: si falla, la petición falla con el middleware común.
 */
import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './reportes.service.ts';

/** Fecha en formato AAAA-MM-DD usada por los rangos de los reportes. */
const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Rango de fechas opcional compartido por los reportes. */
const esquemaRango = z.object({
  desde: fecha.optional(),
  hasta: fecha.optional(),
});

/** Rango + cantidad de productos a devolver en el ranking. */
const esquemaRanking = esquemaRango.extend({
  limite: z.coerce.number().int().min(1).max(50).default(10),
});

/** Clave del parámetro en la ruta; el valor llega en el cuerpo. */
const esquemaClave = z.object({ clave: z.string().trim().min(1).max(40) });
const esquemaValor = z.object({ valor: z.string().trim().min(1).max(60) });

export const rutasReportes = Router();

rutasReportes.use(autenticar);

// GET /api/reportes/ventas-por-dia — ventas agrupadas por día.
// Permiso: reportes/ver. Query: `desde`, `hasta`.
// Respuesta: `{ datos: [{ dia, cantidad_ventas, total, ticket_promedio }] }`.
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

// GET /api/reportes/productos-mas-vendidos — ranking del período.
// Permiso: reportes/ver. Query: `desde`, `hasta`, `limite` (1 a 50).
// Respuesta: `{ datos: [{ producto, cantidad_vendida, monto_total, … }] }`.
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

// GET /api/reportes/compras — compras del período con resumen por estado.
// Permiso: reportes/ver. Query: `desde`, `hasta`.
// Respuesta: `{ resumen: { cantidad, total, pendientes, … }, datos: [...] }`.
// Ojo: este endpoint devuelve el objeto sin envolver en `datos`.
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

// GET /api/reportes/inventario — valorización del inventario activo.
// Permiso: reportes/ver. Sin parámetros.
// Respuesta: `{ resumen: {...}, porCategoria: [...] }` (también sin envolver).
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

// GET /api/parametros — parámetros del sistema. Permiso: reportes/ver.
// Respuesta: `{ datos: [{ clave, valor, descripcion }] }`.
rutasParametros.get(
  '/',
  autorizar('reportes', 'ver'),
  manejar(async (_req, res) => {
    res.json({ datos: await servicio.listarParametros() });
  })
);

// PUT /api/parametros/:clave — cambia el valor de un parámetro.
// Permiso: reportes/editar. Cuerpo: `{ valor }` (texto de hasta 60 caracteres).
// Respuesta: `{ datos: { clave, valor, descripcion } }`; 400 si es numérico y
// el valor no es entero.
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
