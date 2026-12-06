# Linda Cosméticos · Sistema de gestión de inventario

Aplicación web para el salón de belleza **Linda Cosméticos**: catálogo, inventario con kardex,
compras, ventas con facturación, devoluciones y reportes.

| Capa | Tecnología |
| --- | --- |
| Frontend | React 18 + Vite + TypeScript (`client/`) |
| Backend | Node.js + Express + TypeScript (`server/`) |
| Base de datos | PostgreSQL en Supabase (`database/`) |
| Autenticación | JWT en cookie httpOnly + matriz de permisos por rol |

## Puesta en marcha

1. **Dependencias** (en la raíz, en `server/` y en `client/`)
   ```bash
   npm install
   cd server && npm install
   cd ../client && npm install
   ```
2. **Variables de entorno**: copiar `.env.example` a `.env` y completar `DATABASE_URL`,
   `JWT_SECRET`, `API_PORT` y `CORS_ORIGIN`. Ver `database/README.md`.
3. **Base de datos**: `npm run db:apply` (o `npm run db:reset` para recrearla con datos de ejemplo).
4. **API**: `cd server && npm run dev` → `http://localhost:3000`.
5. **Interfaz**: `cd client && npm run dev` → `http://localhost:5173` (el proxy `/api` apunta a la API).

## Usuarios de demostración

Contraseña `Linda2026*` para todas las cuentas:

| Usuario | Rol |
| --- | --- |
| `linda` | Propietario (acceso total) |
| `andrea` | Encargada |
| `rocio` | Encargada de Inventario |
| `carla` | Cajera |
| `valeria` | Asesora |

## Módulos

- **Panel**: ventas del mes, productos activos, alertas de stock y vencimiento, valorización.
- **Productos**: catálogo con filtros, alta y baja lógica, categorías y proveedores.
- **Inventario**: existencias, kardex con saldos e ingreso de mercadería.
- **Compras**: solicitud, aprobación, recepción (suma stock) y anulación.
- **Ventas**: punto de venta con validación de stock, factura automática y anulación.
- **Devoluciones**: solicitud con plazo, evaluación, autorización (reembolso o cambio) y registro.
- **Reportes**: ventas por día, ranking de productos, compras, inventario valorizado y parámetros.
- **Usuarios**: cuentas, roles y matriz de permisos (8 módulos × 4 acciones).

## Estructura

```
client/     interfaz React (Vite)
server/     API Express (módulos por dominio)
database/   esquema, vistas, datos de ejemplo y respaldos
scripts/    utilidades de conexión, aplicación y respaldo
```

Cómo está armado el sistema (diagramas de capas, flujos y responsabilidad de cada carpeta):
`docs/ARQUITECTURA.md`.

Documentación de la base: `database/README.md`.
