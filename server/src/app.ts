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

export function crearApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(cors({ origin: env.corsOrigenes, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.get('/api/salud', (_req, res) => {
    res.json({ ok: true, servicio: 'linda-cosmeticos-api' });
  });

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

  app.use((_req, res) => {
    res.status(404).json({
      error: { codigo: 'RUTA_NO_ENCONTRADA', mensaje: 'La ruta solicitada no existe' },
    });
  });

  app.use(manejarErrores);

  return app;
}
