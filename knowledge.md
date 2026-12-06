# knowledge.md — Contexto del proyecto para agentes

Documento de referencia para no reexplorar el repositorio en cada consulta. Si algo cambia,
actualizar aquí además del código.

---

## 1. Qué es

Sistema de gestión de inventario para **Linda Cosméticos**, un salón de belleza. Es el proyecto de
**Taller II / Ingeniería de Software** basado en `Iteracion_4_Taller_II - V3.pdf` (7 requerimientos
R1–R7, 5 roles, 13 tablas) y `DIS401-G2 Iteracion 5 SOFTWARE.pdf` (prototipo funcional).

Módulos: Panel, Productos, Inventario, Compras, Ventas, Devoluciones, Reportes y Usuarios.

**Estado:** completo y verificado (base + API + las 8 pantallas). Datos de demostración cargados.

## 2. Reglas del proyecto (no romper)

1. **Stack fijo:** React + Vite + TypeScript (`client/`), Node.js + Express + TypeScript (`server/`),
   PostgreSQL en Supabase (`database/`).
2. **Sin ORM:** SQL puro con `pg`. Sin Supabase Auth ni RLS: la autorización vive en Express
   (JWT + matriz `rol_permiso`) y `anon`/`authenticated` no tienen privilegios.
3. **TypeScript nativo de Node** (24). La API corre con `node src/server.ts`; los imports internos
   del backend llevan extensión `.ts`. **No** usar `tsx`/`ts-node` (esbuild da EPERM en esta máquina).
4. **Idioma:** todo en español (nombres de tablas/columnas en snake_case, DTOs en camelCase,
   mensajes, comentarios y UI). Los códigos de error de la API son `MAYUSCULAS_CON_GUION`.
5. **Baja lógica, nunca borrado:** `producto.activo`, `cliente.activo`, `usuario.estado`. No se
   eliminan productos ni catálogo para no perder historial.
6. **Todo movimiento de stock pasa por el kardex** (`movimiento_inventario`) con su `saldo`, dentro
   de una transacción, y con `select … for update` sobre `inventario`.
7. **Los importes se devuelven al frontend como número**, usando `::float8` en las consultas
   (`numeric` de Postgres sale como string si no).
8. **Contraste:** los botones usan `#A85C68` con texto blanco; `#B76E79` es la identidad (no se usa
   como fondo de botón por contraste).

## 3. Arquitectura

```
database/     01_schema.sql · 02_views.sql · 03_seed.sql · 04_reset.sql · 05_restore.sql · backup/
scripts/      db-apply.mjs (--reset) · db-backup.mjs · db-conexion.mjs
server/       src/server.ts · app.ts · config/env.ts · db/pool.ts · middlewares/ · modules/ · utils/ · dominio/
client/       src/main.tsx · App.tsx · api/ · sesion/ · componentes/ · dominio/ · estilos/ · paginas/
```

Documentación para personas (diagramas de contexto, capas, petición y stock; estructura de carpetas
con responsabilidades; mapa módulo → archivos): `docs/ARQUITECTURA.md`.

### Backend

- `src/app.ts` monta: `/api/auth`, `/api/usuarios`, `/api/roles`, `/api/productos`,
  `/api/categorias`, `/api/proveedores`, `/api/clientes`, `/api/inventario`, `/api/compras`,
  `/api/ventas`, `/api/devoluciones`, `/api/reportes`, `/api/parametros` y `GET /api/salud`.
- Cada módulo tiene `*.service.ts` (SQL y reglas) y `*.routes.ts` (validación zod + permisos).
- `db/pool.ts`: `consultar`, `consultarUno`, `transaccion(cliente => …)`, `verificarConexion`.
- `utils/http.ts`: `manejar` (async wrapper), `validar` (body zod → 400), `leerQuery` (query zod).
- `utils/errors.ts`: `ApiError(status, codigo, mensaje, detalles?)`; el middleware responde
  `{ error: { codigo, mensaje, detalles? } }`.
- `utils/actualizacion.ts`: `construirActualizacion({...})` → `{ asignaciones, parametros }` para
  armar `update` parciales.
- `utils/dinero.ts`: `redondear(valor)` a 2 decimales.
- `dominio/modulos.ts`: `MODULOS`, `ACCIONES`, `permisosVacios()`.
- `tipos/bd.ts`: tipos de los enums de PostgreSQL.
- `middlewares/auth.ts`: cookie `lc_token`, `autenticar` (reconstruye sesión desde la BD) y
  `autorizar(modulo, accion)`.

### Frontend

- `api/cliente.ts`: `api.get/post/put/patch`, `ErrorApi(estado, codigo, mensaje)`.
- `sesion/contexto.tsx`: `SesionProvider` + `useSesion()` → `{ sesion, cargando, iniciarSesion,
  cerrarSesion, puede(modulo, accion) }`. `/auth/me` al cargar.
- `App.tsx`: si no hay sesión muestra `Login`; si hay, `Routes` con `Layout` y una página por módulo.
  El mapa `PAGINAS` evita condicionales largos; toda ruta sin permiso redirige al primer módulo visible.
- `componentes/`: `Layout` (barra lateral vino + cabecera), `Icono` (SVG por nombre), `ui.tsx`
  (`Modal`, `Paginacion`, `Aviso`, `SinResultados`).
- `dominio/modulos.ts`: los 8 módulos con ruta, icono y descripción (fuente única de la navegación).
- `utils/formato.ts`: `bs`, `numero`, `fechaCorta`, `fechaLarga`, `fechaHora`, `isoHaceDias`.
- Páginas por módulo en `paginas/<modulo>/`; las pantallas grandes se parten en componentes
  (`Catalogo`, `FormularioProducto`, `NuevaVenta`, `DetalleVenta`, `MatrizPermisos`, …).
- Patrón de pantalla con pestañas: estado `pestana` + botones `.pestana` (`.pestana--activa`),
  y cada pestaña es un componente o bloque que carga sus datos con un `useEffect` + flag `activo`.
- Formularios en `Modal` con `<form id="…">` en el cuerpo y el botón de envío en `pie` usando
  `form="…"`, para que el submit funcione fuera del formulario.

## 4. Base de datos

- **Supabase**: organización `linda`, proyecto `xnaxkqjwrcdzndzrtcvn`, región `us-east-1`.
- **Conexión**: session pooler `postgres.xnaxkqjwrcdzndzrtcvn@aws-0-us-east-1.pooler.supabase.com:5432/postgres`
  (SSL con `rejectUnauthorized:false`). La conexión directa `db.<ref>.supabase.co` es IPv6 y falla
  con `ENOTFOUND` en esta red.
- **Scripts**: `npm run db:apply` | `db:reset` | `db:backup`; también `node scripts/db-apply.mjs --reset`.
  Usan `DATABASE_URL` o, si no está, `SUPABASE_ACCESS_TOKEN` (+ `.agents/mcp.json`) contra la
  Management API (`POST https://api.supabase.com/v1/projects/<ref>/database/query`).
- **17 tablas**: `rol`, `rol_permiso`, `usuario`, `cliente`, `proveedor`, `categoria`, `producto`,
  `inventario`, `compra`, `detalle_compra`, `venta`, `detalle_venta`, `factura`, `devolucion`,
  `movimiento_inventario`, `parametro`, `reporte`.
- **Enums**: `modulo_sistema`, `usuario_estado`, `compra_estado` (pendiente/aprobada/registrada/
  anulada), `venta_modalidad` (mostrador/linea), `venta_estado`, `factura_estado`,
  `devolucion_estado` (pendiente/evaluada/autorizada/rechazada/no_procede/completada),
  `devolucion_tipo` (reembolso/cambio), `movimiento_tipo` (entrada/salida/ajuste/
  devolucion_entrada/devolucion_salida), `movimiento_origen`
  (compra/venta/devolucion/ajuste/inicial/**ingreso**).
- **Vistas** (`02_views.sql`): `v_inventario_general`, `v_productos_bajo_stock`,
  `v_productos_por_vencer`, `v_ventas_detalle`, `v_ventas_por_dia`, `v_productos_mas_vendidos`,
  `v_compras_resumen`.
- **Secuencias**: `compra_numero_seq`, `venta_numero_seq`, `factura_numero_seq`,
  `devolucion_numero_seq`, todas desde 1001 (factura usa el mismo número que su venta en la práctica).
- **Triggers**: `fn_actualizado_en()` en `usuario`, `producto` e `inventario`.
- **Parámetros**: `dias_alerta_vencimiento` (60), `plazo_devolucion_dias` (7),
  `stock_minimo_defecto` (8). Los tres son enteros y se validan al editarlos.
- **Seed**: 5 roles, 40 permisos, 5 usuarios, 15 clientes, 5 proveedores, 8 categorías,
  40 productos, 40 inventarios, 6 compras, 50 detalles de compra, 25 ventas, 50 detalles de venta,
  25 facturas, 0 devoluciones, 90 movimientos. Resultado: 12 bajo stock, 6 por vencer y
  Bs 6.823 vendidos. El seed usa valores aleatorios, así que los importes cambian tras un `--reset`.
- **Usuarios demo** (contraseña `Linda2026*`): `linda` (Propietario), `andrea` (Encargada),
  `rocio` (Encargada de Inventario), `carla` (Cajera), `valeria` (Asesora).
- **Seguridad**: el DDL revoca privilegios de `anon`/`authenticated` sobre tablas, secuencias y
  funciones. RLS desactivado a propósito.
- **Respaldo**: `database/backup/linda_cosmeticos_AAAA-MM-DD.sql` (estructura + INSERTs). Restaurar
  con `04_reset.sql` y luego el archivo.

## 5. API

### Arranque y configuración

- `cd server && node src/server.ts` (o `npm run dev` = `node --watch`); typecheck `npm run typecheck`.
- `config/env.ts` lee el `.env` de **la raíz** (sin sobrescribir variables ya presentes) y valida con
  zod; si falla, imprime el detalle y sale con código 1.
- Variables: `API_PORT` (nombre propio porque el entorno inyecta `PORT=0`; en `.env` es 3000),
  `DATABASE_URL`, `JWT_SECRET` (≥32 caracteres), `CORS_ORIGIN`
  (por defecto `http://localhost:5173,http://localhost:4173`), `NODE_ENV`.
- Sesión: JWT HS256 de **8 horas** en cookie `lc_token` (`httpOnly`, `sameSite=lax`,
  `secure` solo en producción, `path=/`). Sin refresh token.
- La sesión que devuelve `/auth/me` y `/auth/login`:
  `{ datos: { id, nombre, usuario, rol: {id,codigo,nombre}, permisos: { modulo: {ver,crear,editar,eliminar} } } }`.
- Paginación estándar: `{ datos: [...], meta: { pagina, limite, total, totalPaginas } }`
  (`limite` por defecto 20, máximo 100).

### Endpoints (permiso indicado como módulo.acción)

| Método y ruta | Permiso | Notas |
| --- | --- | --- |
| `POST /api/auth/login` | público | body `{usuario, contrasena}`; 401 credenciales, 403 inactivo |
| `GET /api/auth/me` | sesión | devuelve la sesión |
| `POST /api/auth/logout` | sesión | 204 |
| `GET/POST/PUT /api/usuarios`, `PATCH /:id/estado` | usuarios.ver/crear/editar | estado `inactivo` exige `motivo`; no se puede desactivar la propia cuenta |
| `GET /api/roles`, `GET/PUT /api/roles/:id/permisos` | usuarios.ver / usuarios.editar | PUT recibe los 8 módulos; valida coherencia y Propietario completo |
| `GET/POST /api/productos`, `GET/PUT /:id`, `PATCH /:id/estado` | productos.* | filtros `q`, `categoria_id`, `proveedor_id`, `activo`, `bajo_stock`; código único (409) |
| `GET/POST /api/categorias`, `PUT /:id` | productos.ver/crear/editar | nombre único (409) |
| `GET/POST /api/proveedores`, `PUT /:id` | productos.ver/crear/editar | NIT único (409) |
| `GET/POST /api/clientes`, `GET/PUT /:id`, `PATCH /:id/estado` | ventas.ver/crear/editar | NIT único (409) |
| `GET /api/inventario` | inventario.ver | filtros `q`, `categoria` (nombre), `bajo_stock` |
| `GET /api/inventario/bajo-stock`, `/por-vencer` | inventario.ver | vistas SQL |
| `GET /api/inventario/movimientos` | inventario.ver | kardex; filtros `producto_id`, `tipo`, `desde`, `hasta` |
| `POST /api/inventario/ingresos` | inventario.crear | body `{observacion?, items:[{producto_id, cantidad, costo_unitario?}]}` |
| `PUT /api/inventario/:productoId` | inventario.editar | solo `stock_minimo` y `ubicacion` |
| `GET/POST /api/compras`, `GET /:id` | compras.ver/crear | estado inicial `pendiente` |
| `PATCH /api/compras/:id/aprobar` | compras.editar | solo desde `pendiente` |
| `PATCH /api/compras/:id/recepcion` | compras.editar | solo desde `aprobada`; suma stock + kardex |
| `PATCH /api/compras/:id/anular` | compras.eliminar | 409 si ya fue recibida |
| `GET/POST /api/ventas`, `GET /:id` | ventas.ver/crear | `POST` valida stock y emite factura en la misma transacción |
| `PATCH /api/ventas/:id/anular` | ventas.eliminar | devuelve stock (origen `ajuste`) y anula la factura |
| `GET/POST /api/devoluciones`, `GET /:id` | devoluciones.ver/crear | valida plazo y unidades disponibles |
| `PATCH /api/devoluciones/:id/evaluar` | devoluciones.editar | body `{resultado_evaluacion, procede, motivo_rechazo?}` |
| `PATCH /api/devoluciones/:id/autorizar` | devoluciones.editar | `{tipo_operacion:'reembolso'\|'cambio', producto_nuevo_id?, cantidad_nueva?}` |
| `PATCH /api/devoluciones/:id/completar` | devoluciones.editar | reingresa stock (y descuenta el cambio) |
| `PATCH /api/devoluciones/:id/rechazar` | devoluciones.editar | `{motivo_rechazo}` |
| `GET /api/reportes/ventas-por-dia` | reportes.ver | `desde`, `hasta`; `dia` en `YYYY-MM-DD` |
| `GET /api/reportes/productos-mas-vendidos` | reportes.ver | `desde`, `hasta`, `limite` (1–50) |
| `GET /api/reportes/compras` | reportes.ver | `{resumen, datos}` |
| `GET /api/reportes/inventario` | reportes.ver | `{resumen, porCategoria}` |
| `GET /api/parametros`, `PUT /:clave` | reportes.ver/editar | valores numéricos validados |
| `GET /api/salud` | público | `{ok:true, servicio}` |

Cada `GET` de reportes inserta una fila en `reporte (tipo, usuario_id)` como trazabilidad.

### Códigos de error usados

`CREDENCIALES_INVALIDAS`, `USUARIO_INACTIVO`, `NO_AUTENTICADO`, `TOKEN_INVALIDO`, `SESION_INVALIDA`,
`SIN_PERMISO`, `DATOS_INVALIDOS`, `PARAMETROS_INVALIDOS`, `SIN_CAMBIOS`, `RUTA_NO_ENCONTRADA`,
`CODIGO_DUPLICADO`, `USUARIO_DUPLICADO`, `CATEGORIA_DUPLICADA`, `PROVEEDOR_DUPLICADO`,
`CLIENTE_DUPLICADO`, `PRODUCTO_INEXISTENTE`, `PRODUCTO_INACTIVO`, `PRODUCTO_SIN_INVENTARIO`,
`PRODUCTO_INVALIDO`, `PRODUCTO_REQUERIDO`, `PROVEEDOR_INEXISTENTE`, `CLIENTE_INEXISTENTE`,
`CLIENTE_INACTIVO`, `STOCK_INSUFICIENTE`, `PAGO_INSUFICIENTE`, `ESTADO_INVALIDO`, `VENTA_ANULADA`,
`DETALLE_INVALIDO`, `FUERA_DE_PLAZO`, `CANTIDAD_EXCEDIDA`, `MOTIVO_REQUERIDO`,
`OPERACION_NO_PERMITIDA`, `ROL_INVALIDO`, `MATRIZ_INCOMPLETA`, `PERMISOS_INCOHERENTES`,
`PARAMETRO_NO_ENCONTRADO`, `VALOR_INVALIDO`, y los `*_NO_ENCONTRADO` de cada entidad.

### Reglas de negocio clave

- **Alta de producto**: crea `producto` + `inventario` (+ movimiento `entrada`/`inicial` si hay stock
  inicial) y toma `stock_minimo_defecto` si no se indica.
- **Ingreso de mercadería**: bloquea inventario, suma, actualiza `producto.precio_compra` si viene
  costo y registra `entrada`/`ingreso` con saldo. Rechaza productos repetidos en la misma carga.
- **Compra**: `pendiente → aprobada → registrada`; anular permitido solo antes de recibir. La
  recepción registra `entrada`/`compra` y deja el último costo como `precio_compra`.
- **Venta**: inserta la venta, bloquea cada producto (`for update`), descuenta y registra
  `salida`/`venta`, guarda detalles y emite la factura; si falta stock se revierte todo (409 con
  disponible y solicitado). `monto_pagado` por defecto = total; `cambio = pagado − total`.
- **Anulación de venta**: devuelve unidades con `entrada`/`ajuste`, marca la venta `anulada` y la
  factura `anulada`.
- **Devolución**: solo sobre ventas registradas y dentro de `plazo_devolucion_dias`; la cantidad no
  puede exceder lo vendido menos lo ya devuelto (suma pendiente/evaluada/autorizada/completada).
  Al completar: `devolucion_entrada` y, si es cambio, `devolucion_salida` verificando stock;
  `comprobante = 'DEV-<numero>'`.
- **Parámetros**: `stock_minimo_defecto`, `dias_alerta_vencimiento` y `plazo_devolucion_dias` exigen
  entero positivo.

## 6. Frontend

- `cd client && npm run dev` → `http://localhost:5173` (proxy `/api` → `http://localhost:3000`;
  `strictPort: true`). Build: `npm run build` = `tsc --noEmit && vite build`.
- Dependencias: react, react-dom, react-router-dom v6; vite + @vitejs/plugin-react.
- Rutas: `/panel`, `/productos`, `/inventario`, `/compras`, `/ventas`, `/devoluciones`, `/reportes`,
  `/usuarios`. El sidebar solo muestra módulos con `permisos[m].ver`.
- Diseño: paleta en variables CSS (`--rosa #B76E79`, `--vino #6D3B46`, `--vino-oscuro #4E2A32`,
  `--boton #A85C68`, `--crema #FBF6F5`), Poppins para títulos/botones e Inter para texto (Google
  Fonts en `index.html`). Clases reutilizables: `.tarjeta`, `.kpi`, `.tabla`, `.etiqueta`,
  `.boton(.--fantasma/--chico/--texto)`, `.campo`, `.pestanas/.pestana`, `.modal`, `.paginacion`,
  `.filtros`, `.formulario`, `.linea-ingreso`, `.totales`, `.datos-grid`, `.grafico`, `.matriz`.
- Formato: `bs()` → `Bs 1.234,56` (Intl es-BO/BOB), `fechaCorta` (`15-nov`), `fechaHora`.
- Cada listado maneja: `cargando`, `error`, `aviso` (éxito), `Paginacion` y modales de confirmación.
- Los botones de acción se condicionan con `puede(modulo, accion)`; la UI nunca asume permisos.
- Ventas: el carrito vive en `NuevaVenta` (producto + cantidad + precio), el total y el cambio se
  calculan en el cliente solo para mostrar; el servidor es la fuente de verdad.
- Se carga `GET /productos?limite=100&activo=true` y `/clientes?limite=100&activo=true` para selectores.

## 7. Flujo de trabajo del agente en esta máquina

### Comandos que funcionan

- `npm` directo **falla** (`node.exe: Permission denied`). Usar:
  `node /c/nvm4w/nodejs/node_modules/npm/bin/npm-cli.js <comando>` (desde `client/` o la raíz).
- Instalar dependencias del cliente con `--ignore-scripts` (el postinstall de esbuild da EPERM);
  el binario igual funciona.
- API: `node server/src/server.ts > .api.log 2>&1` en BACKGROUND; comprobar `.api.log`.
- Typecheck: `node server/node_modules/typescript/bin/tsc --noEmit -p server/tsconfig.json`.
- Vite directo: `node node_modules/vite/bin/vite.js` (así el PID registrado es el del servidor).
- Base: `node scripts/db-apply.mjs` (+ `--reset`) y `node scripts/db-backup.mjs`.

### Trampas del entorno (Windows, shell por Git Bash)

- El shell pierde stdout, cuelga o devuelve **exit 5** (EPERM al lanzar bash) en comandos con
  tuberías o comillas complejas. Evitar `|`, `head`, `grep` largos; usar scripts `.mjs` temporales y
  leer su salida con `read_files`.
- El patrón que mejor funciona es `ls <archivo>; node <script>; echo "EXIT=$?"`.
- Si un comando "se cuelga", lanzarlo en BACKGROUND con `> archivo.log 2>&1` y leer el log.
- Las rutas tienen espacios (`RYZEN 7.. SERIE 7000`); citar siempre.
- `PORT=0` viene inyectado: por eso la API usa `API_PORT`.

### Verificación mínima por tipo de cambio

- Backend: typecheck + arrancar API + probar los endpoints tocados con un script `fetch` temporal
  (login `linda`/`Linda2026*`, luego el caso feliz y los 400/401/403/409 relevantes). **Borrar los
  datos de prueba** o, si se ensució el demo, `node scripts/db-apply.mjs --reset`.
- Frontend: `npm run build`; con el dev server arriba, registrar la vista previa y comprobar que la
  pantalla carga datos reales (`preview_evaluate` con selectores) y que la consola no tiene errores
  propios (los avisos de React Router son normales).
- No se prueban escrituras desde la UI para no alterar los datos de demostración.

## 8. Estado actual

- Todo implementado y verificado: 21 comprobaciones de auth/usuarios, 20 de productos/inventario,
  32 de compras/ventas/devoluciones/reportes, más revisión visual de las 8 pantallas.
- Servidores de desarrollo: API en `:3000` y Vite en `:5173` (se detienen con el equipo; reiniciar
  con los comandos de arriba).
- La base quedó restaurada al seed (0 devoluciones) después de las pruebas; las secuencias de
  comprobantes siguen avanzadas.

## 9. Ideas para siguientes iteraciones (no implementadas)

- Recuperación/gestión de contraseñas y bloqueo por intentos fallidos.
- Filtros de cliente en el kardex y exportación de reportes a PDF/CSV.
- Devoluciones con evidencia fotográfica y facturación con impresión térmica.
- Tests automatizados y despliegue (la API necesita un host con Node; el cliente es estático).

## 10. Mapa requisito → implementación

| Requisito (documento) | Dónde está |
| --- | --- |
| R1 usuarios, roles y permisos | `usuarios` + `roles` (API), `Usuarios` y `MatrizPermisos` (UI) |
| R2 gestión de productos | `productos` + `catalogo` (categorías/proveedores), pestañas de `Productos` |
| R3 control de inventario y kardex | `inventario` (existencias, kardex, ingresos, alertas) |
| R4 compras a proveedores | `compras` (solicitud, aprobación, recepción, anulación) |
| R5 ventas y facturación | `ventas` + `factura`, `NuevaVenta`/`DetalleVenta` |
| R6 devoluciones y cambios | `devoluciones` (plazo, evaluación, autorización, registro) |
| R7 reportes y parámetros | `reportes` (4 reportes + parámetros), `Panel` con indicadores |
