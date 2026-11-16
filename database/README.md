# Base de datos — Linda Cosméticos

PostgreSQL alojado en Supabase (organización **linda**, proyecto `xnaxkqjwrcdzndzrtcvn`, región `us-east-1`).

## Archivos

| Archivo | Contenido |
| --- | --- |
| `01_schema.sql` | DDL completo: enums, 17 tablas, claves foráneas, índices, checks y triggers |
| `02_views.sql` | Vistas de consulta y reportes (inventario, bajo stock, por vencer, ventas, compras) |
| `03_seed.sql` | Datos de demostración (catálogo, compras, ventas de 30 días y kardex) |
| `04_reset.sql` | Elimina el modelo del esquema `public` para reiniciar |
| `05_restore.sql` | Procedimiento de restauración de un respaldo |
| `backup/` | Respaldos generados (`linda_cosmeticos_AAAA-MM-DD.sql`) |

## Configuración

Copiar `.env.example` a `.env` y completar **una** de las dos opciones:

```ini
# A) Conexión de la aplicación (Supabase → Project Settings → Database →
#    Connection string → Session pooler). Es la que usará Express.
DATABASE_URL=postgresql://postgres.xnaxkqjwrcdzndzrtcvn:TU_PASSWORD@aws-0-us-east-1.pooler.supabase.com:5432/postgres

# B) Token personal para los scripts (https://supabase.com/dashboard/account/tokens)
SUPABASE_ACCESS_TOKEN=sbp_...
SUPABASE_PROJECT_REF=xnaxkqjwrcdzndzrtcvn
```

El script usa `DATABASE_URL` si existe (ejecuta todo en una transacción); si no, usa
`SUPABASE_ACCESS_TOKEN` contra la Management API, que no necesita la contraseña de la base.
`.env` y `.agents/` están en `.gitignore`.

## Uso

```bash
npm install          # instala pg (solo lo usan los scripts)
npm run db:apply     # crea estructura + vistas + datos
npm run db:reset     # borra todo y vuelve a crear + datos
npm run db:backup    # genera database/backup/linda_cosmeticos_AAAA-MM-DD.sql
```

### Alternativa sin Node: SQL Editor de Supabase

1. Pegar y ejecutar `01_schema.sql`.
2. Pegar y ejecutar `02_views.sql`.
3. Pegar y ejecutar `03_seed.sql`.

## Usuarios de demostración

Todos con la contraseña `Linda2026*` (hash bcrypt generado con `pgcrypto`).

| Usuario | Rol | Acceso principal |
| --- | --- | --- |
| `linda` | Propietario | Todo el sistema, usuarios y permisos |
| `andrea` | Encargada | Productos, inventario, pedidos, reportes, devoluciones |
| `rocio` | Encargada de Inventario | Productos, inventario y compras |
| `carla` | Cajera | Ventas, facturación y solicitudes de devolución |
| `valeria` | Asesora | Consulta de productos y disponibilidad |

## Respaldo y restauración

`npm run db:backup` genera un archivo con la estructura y todos los datos como `INSERT`.
Para restaurar:

1. Ejecutar `04_reset.sql` (o `npm run db:reset`, que además vuelve a cargar el seed).
2. Ejecutar el archivo de respaldo completo.

Detalle en `05_restore.sql`. Los respaldos no incluyen los esquemas internos de Supabase
(`auth`, `storage`) ni la extensión `pgcrypto`, que Supabase ya trae creada.

## Equivalencia con el diccionario de datos

| Diccionario (documento) | Tabla / columna en la base |
| --- | --- |
| Usuario | `usuario` (`idUsuario`→`id`, `Nombre`→`nombre`, `Usuario`→`usuario`, `contrasena`→`contrasena`, `Rol`→`rol_id` + tabla `rol`) |
| Cliente | `cliente` (`Nit`→`nit`, `Active`→`activo`) |
| Proveedor | `proveedor` (`nombreEmpresa`→`nombre_empresa`) |
| Categoria | `categoria` |
| Producto | `producto` (`idCategoria`→`categoria_id`) |
| Inventario | `inventario` (`codigo`→`producto_id`, `stockActual`→`stock_actual`) |
| Compra | `compra` (`numero`→`numero`, `Estado`→`estado`, `idProveedor`→`proveedor_id`) |
| DetalleCompra | `detalle_compra` (`precioUnitario`→`precio_unitario`) |
| Venta | `venta` (`modalidad`→`modalidad`, `Nit`→`cliente_id`) |
| DetalleVenta | `detalle_venta` |
| Factura | `factura` (`numeroVenta`→`venta_id`) |
| Devolucion | `devolucion` (`numeroVenta`→`venta_id`, `Nit`→ vía `venta.cliente_id`, `codigo`→`producto_id`) |
| Reporte | `reporte` |
| — | `rol`, `rol_permiso`, `movimiento_inventario`, `parametro` (tablas nuevas) |

## Cambios y agregados respecto al diccionario

Necesarios para cumplir requerimientos que el diccionario no cubría:

- **producto**: se agregaron `marca` e `proveedor_id` (R2.4) y no se guarda `cantidad`, porque
  las existencias viven en `inventario` (evita duplicar el dato).
- **usuario**: se agregaron `email`, `telefono`, `estado`, `fecha_desactivacion` y
  `motivo_desactivacion` (R1.1.1, R1.4.2). Los permisos por módulo (R1.3.1) están en `rol_permiso`.
- **devolucion**: se agregaron `tipo_operacion` (reembolso/cambio), `producto_nuevo_id`,
  `resultado_evaluacion`, `motivo_rechazo`, `monto_reembolso`, `comprobante` y los usuarios
  que solicitan, evalúan y autorizan; referencia a `detalle_venta` en lugar de solo el código.
- **compra**: se agregaron los usuarios que solicitan/aprueban y las fechas de aprobación y recepción.
- **venta**: `fecha` es `timestamptz` (el reporte pide fecha **y hora**) y se agregaron
  `monto_pagado` y `cambio` (R5.2.3).
- **movimiento_inventario**: el enum `movimiento_origen` incluye `ingreso`, para distinguir la
  mercadería que carga el encargado de inventario (R3.1) de la que llega por una compra.
- **Nuevas tablas**: `movimiento_inventario` (kardex de entradas y salidas con saldo) y
  `parametro` (plazo de devolución y días de alerta de vencimiento, exigidos como configurables
  en R5.1.5c y R7.6.1).

## Seguridad

- El backend entra con el rol `postgres`, así que las reglas de acceso se aplican en Express
  (JWT + matriz `rol_permiso`).
- `01_schema.sql` y `02_views.sql` **revocan** los privilegios de `anon` y `authenticated`:
  aunque la clave pública del proyecto se filtre, las tablas no quedan expuestas por PostgREST.
- RLS se deja desactivado a propósito: PostgREST no se usa; la API de Express es la única puerta.
