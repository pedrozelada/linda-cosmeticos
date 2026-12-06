/**
 * Construye la aplicación Express y la devuelve lista para escuchar.
 *
 * El orden de los `use` importa: primero los middlewares que preparan la
 * petición (CORS, cuerpo JSON y cookies), después un router por módulo y, al
 * final, el 404 y el manejador de errores. Esos dos últimos solo se alcanzan
 * si ninguna ruta respondió antes, por eso van al cierre.
 *
 * Acá no hay lógica de negocio: solo se conectan piezas. Las reglas viven en
 * los servicios de cada módulo y los permisos en `middlewares/auth.ts`.
 */
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import { env } from './config/env.ts';
import { manejarErrores } from './middlewares/manejo-errores.ts';
import { rutasAuth } from './modules/auth/auth.routes.ts';
import { rutasCategorias, rutasProveedores } from './modules/catalogo/catalogo.routes.ts';
import { rutasClientes } from './modules/clientes/clientes.routes.ts';
import { rutasCompras } from './modules/compras/compras.routes.ts';
import { rutasDevoluciones } from './modules/devoluciones/devoluciones.routes.ts';
import { rutasInventario } from './modules/inventario/inventario.routes.ts';
import { rutasProductos } from './modules/productos/productos.routes.ts';
import { rutasParametros, rutasReportes } from './modules/reportes/reportes.routes.ts';
import { rutasRoles } from './modules/roles/roles.routes.ts';
import { rutasUsuarios } from './modules/usuarios/usuarios.routes.ts';
import { rutasVentas } from './modules/ventas/ventas.routes.ts';

/**
 * Arma la app completa: middlewares globales, routers y cierre de errores.
 *
 * Devuelve: la instancia de Express (no la pone a escuchar; eso lo hace
 * `server.ts`). Recibe la configuración ya validada de `config/env.ts`.
 */
export function crearApp() {
  const app = express();

  app.disable('x-powered-by');

  // CORS con la lista blanca de `CORS_ORIGIN` y `credentials: true`: sin las
  // credenciales el navegador no envía la cookie `lc_token` en las peticiones
  // que hace el frontend desde otro puerto.
  app.use(cors({ origin: env.corsOrigenes, credentials: true }));

  // 1 MB alcanza para el cuerpo más grande de la API (una venta o compra con
  // muchas líneas); un límite mayor solo abre la puerta a peticiones pesadas.
  app.use(express.json({ limit: '1mb' }));

  // Lee la cookie `lc_token` y la deja en `req.cookies` para `autenticar`.
  app.use(cookieParser());

  // Sonda de vida: no consulta la base ni pide sesión. Sirve para saber si el
  // proceso está arriba (scripts de arranque y monitoreo).
  app.get('/api/salud', (_req, res) => {
    res.json({ ok: true, servicio: 'linda-cosmeticos-api' });
  });

  // Un router por módulo, todos bajo el prefijo /api. Cada router aplica su
  // propio `autenticar` y sus `autorizar`, así que el orden de montaje no
  // cambia los permisos: solo decide qué router revisa la ruta primero.
  app.use('/api/auth', rutasAuth);
  app.use('/api/usuarios', rutasUsuarios);
  app.use('/api/roles', rutasRoles);
  app.use('/api/productos', rutasProductos);
  app.use('/api/categorias', rutasCategorias);
  app.use('/api/proveedores', rutasProveedores);
  app.use('/api/clientes', rutasClientes);
  app.use('/api/inventario', rutasInventario);
  app.use('/api/compras', rutasCompras);
  app.use('/api/ventas', rutasVentas);
  app.use('/api/devoluciones', rutasDevoluciones);
  app.use('/api/reportes', rutasReportes);
  app.use('/api/parametros', rutasParametros);

  // Todo lo que llegó hasta acá es una ruta inexistente. Se responde con el
  // mismo formato de error que el resto de la API para que el cliente lo
  // procese sin casos especiales.
  app.use((_req, res) => {
    res.status(404).json({
      error: { codigo: 'RUTA_NO_ENCONTRADA', mensaje: 'La ruta solicitada no existe' },
    });
  });

  // Último eslabón: traduce `ApiError` y los errores de PostgreSQL al cuerpo
  // `{ error: { codigo, mensaje, detalles? } }`.
  app.use(manejarErrores);

  return app;
}
