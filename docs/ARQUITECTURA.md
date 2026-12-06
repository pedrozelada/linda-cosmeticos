# Arquitectura — Linda Cosméticos

Este documento explica **cómo está armado** el sistema y **por qué** está armado así: qué hace cada
capa, qué pasa desde que alguien toca un botón hasta que cambia una fila en PostgreSQL, y qué
responsabilidad tiene cada carpeta. No reemplaza a los otros documentos, los complementa:

| Documento | Para qué sirve |
| --- | --- |
| `README.md` | Poner el sistema a andar (dependencias, `.env`, servidores, usuarios demo). |
| `docs/ARQUITECTURA.md` | Entender el diseño, ubicar el código y saber qué tocar para un cambio. |
| `database/README.md` | Modelo de datos, diccionario, respaldo y restauración. |
| `knowledge.md` | Contexto operativo para agentes: comandos, trampas del entorno, estado. |

---

## Cómo leer este documento

No hace falta leerlo entero. Según lo que necesites:

| Si querés… | Leé |
| --- | --- |
| Entender el sistema en diez minutos | §1 (vista general), §2 (capas), §3 (una petición), §4 (stock) |
| Modificar o agregar algo sin romper nada | §6 (carpetas), §7 (mapa de módulos), §9 (recetas) |
| Preparar una exposición o el informe | §1, §2, §4 y el diagrama `docs/arquitectura.svg` |
| Saber dónde vive un dato | §5 (modelo de datos) y `database/README.md` |

Los diagramas están en **Mermaid**: GitHub y la vista previa de VS Code los dibujan solos. La
versión para imprimir o pegar en el informe es `docs/arquitectura.svg`.

---

## 1. Vista general

Linda Cosméticos es una aplicación web de **una sola organización** para el salón de belleza del
mismo nombre. Cubre el ciclo completo del inventario: catálogo → compras → existencias → ventas con
factura → devoluciones → reportes, con usuarios, roles y una matriz de permisos de 8 módulos ×
4 acciones.

Son **tres piezas de software y un juego de scripts**:

| Capa | Tecnología | Carpeta | Puerto |
| --- | --- | --- | --- |
| Interfaz | React 18 + Vite + TypeScript | `client/` | 5173 |
| API | Node.js + Express + TypeScript (nativo) | `server/` | 3000 (`API_PORT`) |
| Base de datos | PostgreSQL 15 en Supabase | `database/` | 5432 (pooler) |
| Utilidades de base | Node ESM (`pg` / Management API) | `scripts/` | — |

Decisiones que definen el resto del documento:

- **No hay ORM.** Todo el SQL está escrito a mano en los servicios. Da control sobre transacciones,
  bloqueos (`select … for update`) y conversión de importes (`::float8`), a cambio de escribir las
  consultas una por una.
- **No se usa Supabase Auth ni RLS.** La API es la única puerta: entra con el rol `postgres` y
  aplica permisos en Express. El DDL revoca los privilegios de `anon` y `authenticated`, así que
  PostgREST no expone nada aunque se filtre la clave pública.
- **La sesión es una cookie httpOnly con JWT**, no un token en `localStorage`. El navegador no
  puede leerla desde JavaScript, y el servidor la revalida contra la base en cada petición.
- **Los permisos no viven en el token**: se recargan desde `rol_permiso` en cada request, de modo
  que quitarle un permiso a un rol surte efecto de inmediato.

### Roles del sistema

Los cinco roles del seed no están codificados en el código: son filas de `rol` y sus permisos son
filas de `rol_permiso`, editables desde la matriz de la pantalla **Usuarios**. El código solo
conoce los **códigos de módulo** (`dashboard`, `productos`, …) y las **acciones** (`ver`, `crear`,
`editar`, `eliminar`).

| Rol | Uso previsto |
| --- | --- |
| Propietario | Acceso total, incluida la matriz de permisos (nunca puede quedar incompleta). |
| Encargada | Catálogo, inventario, compras, reportes y devoluciones. |
| Encargada de Inventario | Productos, existencias, kardex y compras. |
| Cajera | Ventas, facturación y solicitudes de devolución. |
| Asesora | Consulta de productos y disponibilidad. |

### Diagrama de contexto

```mermaid
flowchart LR
  N["Navegador<br/>React 18 + Vite<br/>localhost:5173"]
  A["API Express<br/>server/ · localhost:3000"]
  D[("PostgreSQL<br/>Supabase · 17 tablas")]
  S["scripts/*.mjs<br/>aplicar y respaldar"]
  M["Supabase Management API"]

  N -->|"fetch /api (proxy de Vite)"| A
  A -->|"pg · SQL con parámetros"| D
  A -->|"Set-Cookie: lc_token"| N
  S -->|"DATABASE_URL"| D
  S -->|"sin contraseña de la base"| M
  M --> D
```

El proxy de Vite (`client/vite.config.ts`) manda `/api` a `http://localhost:3000`, así que el
navegador ve **un solo origen** y la cookie viaja sin problemas de CORS en desarrollo. En producción
el cliente es estático y la API se sirve aparte; por eso `CORS_ORIGIN` es configurable.

---

## 2. Capas

La API se organiza en capas con una regla simple: **cada capa solo habla con la de al lado**.

```mermaid
flowchart TB
  subgraph CL["Navegador — client/src"]
    PAG["paginas/ · una carpeta por módulo"] --> CLI["api/cliente.ts"]
    SES["sesion/contexto.tsx<br/>sesión y puede()"] --- PAG
  end

  subgraph API["API — server/src"]
    APP["app.ts<br/>cors · json · cookies · routers"]
    MW["middlewares/<br/>autenticar · autorizar · errores"]
    RUT["modules/*.routes.ts<br/>zod · permiso por ruta"]
    SRV["modules/*.service.ts<br/>reglas de negocio"]
    POOL["db/pool.ts<br/>consultar · transaccion"]
    APP --> MW --> RUT --> SRV --> POOL
  end

  DB[("PostgreSQL<br/>tablas · vistas · triggers")]

  CLI -->|"HTTP /api + cookie"| APP
  POOL -->|"pg"| DB
```

| Capa | Responsabilidad | Archivos | Lo que **no** hace |
| --- | --- | --- | --- |
| Pantallas | Estado de la vista, formularios, tablas, mensajes | `client/src/paginas/` | Reglas de negocio ni cálculos que importen (totales se recalculan en el servidor) |
| Cliente HTTP | `fetch`, cookies, parseo y errores tipados | `client/src/api/cliente.ts` | Conocer endpoints concretos (las rutas se escriben en cada página) |
| Sesión | Guardar la sesión, exponer `puede(modulo, accion)` | `client/src/sesion/contexto.tsx` | Autorizar de verdad: solo oculta botones |
| Enrutado HTTP | Declarar rutas, validar entrada, exigir permiso | `server/src/modules/*/*.routes.ts` | Escribir SQL |
| Autorización | Verificar JWT y reconstruir la sesión desde la base | `server/src/middlewares/auth.ts` | Decidir reglas del negocio |
| Servicios | Reglas del dominio, transacciones, SQL | `server/src/modules/*/*.service.ts` | Tocar `req`/`res` |
| Acceso a datos | Pool, helpers y transacciones | `server/src/db/pool.ts` | Reglas de negocio |
| Base | Integridad, enums, vistas, triggers, secuencias | `database/` | Autorización de usuarios (vive en Express) |

**No hay una capa de "repositorio" separada.** Con el tamaño del proyecto, el servicio es también
el repositorio: cada `*.service.ts` contiene sus consultas. Si el sistema creciera, el paso natural
sería mover el SQL a `*.repository.ts` y dejar el servicio solo con reglas; hoy sería una capa de
indirección sin beneficio.

**Por qué cada módulo se parte en `*.routes.ts` y `*.service.ts`.** Las rutas son la frontera de
confianza: validan con zod, exigen permiso y traducen a HTTP. Los servicios son el dominio: no
saben si los llamó un endpoint, un script o una prueba. Esa separación es la que permite que
`compras.service.ts` llame a la lógica de inventario sin pasar por HTTP.

---

## 3. Recorrido de una petición

### 3.1 Inicio de sesión — `POST /api/auth/login`

```mermaid
sequenceDiagram
  autonumber
  participant N as Navegador
  participant R as auth.routes.ts
  participant S as auth.service.ts
  participant B as PostgreSQL

  N->>R: POST /api/auth/login (usuario, contrasena)
  R->>R: zod valida el cuerpo
  R->>S: iniciar sesión con las credenciales
  S->>B: select usuario + rol where usuario = $1
  B-->>S: fila con hash bcrypt y estado
  alt usuario inexistente o contraseña incorrecta
    S-->>R: ApiError 401 CREDENCIALES_INVALIDAS
  else usuario inactivo
    S-->>R: ApiError 403 USUARIO_INACTIVO
  else credenciales válidas
    S->>S: bcrypt.compare + firma JWT (sub = id, 8 h)
    S-->>R: sesión + token
    R-->>N: Set-Cookie lc_token (httpOnly) + sesión con permisos
  end
```

Detalles que conviene tener presentes:

- La cookie se llama **`lc_token`**, es `httpOnly`, `sameSite=lax`, `path=/` y solo lleva `secure`
  en producción. Dura **8 horas** (`jwtDuracionSegundos` en `server/src/config/env.ts`); no hay
  refresh token: al vencer, el cliente recibe 401 y vuelve al login.
- El JWT solo lleva el identificador (`sub`). **No** lleva rol ni permisos: esos se leen de la base.
- La respuesta del login y de `/auth/me` tiene la misma forma (`id`, `nombre`, `usuario`, `rol`,
  `permisos`), así que el contexto del cliente usa un único tipo.

### 3.2 Petición autenticada — `GET /api/inventario`

```mermaid
sequenceDiagram
  autonumber
  participant N as Navegador
  participant MW as middlewares/auth.ts
  participant R as inventario.routes.ts
  participant S as inventario.service.ts
  participant B as PostgreSQL

  N->>MW: GET /api/inventario + cookie lc_token
  MW->>MW: jwt.verify y extracción de sub
  MW->>B: select usuario + rol + rol_permiso
  B-->>MW: estado y matriz de permisos
  MW->>R: req.usuario listo (o 401/403)
  R->>R: autorizar('inventario','ver') + leerQuery(zod)
  R->>S: servicio.listar(filtros)
  S->>B: select sobre tablas y vistas
  B-->>S: filas
  S-->>R: DTOs con importes como número
  R-->>N: 200 { datos, meta }
```

**Recargar la sesión en cada petición es deliberado.** Cuesta dos consultas, pero garantiza que un
usuario desactivado pierda el acceso al instante y que un cambio en la matriz de permisos se aplique
sin esperar a que caduque el token.

### 3.3 Cuando algo falla

Toda la API habla un único idioma de errores:

```json
{ "error": { "codigo": "STOCK_INSUFICIENTE", "mensaje": "…", "detalles": { "…": "…" } } }
```

1. El servicio lanza `new ApiError(status, codigo, mensaje, detalles?)` (`server/src/utils/errors.ts`).
2. `manejar()` envuelve los handlers async para que el error llegue al middleware.
3. `manejar-errores.ts` responde con el JSON de arriba; los errores no previstos terminan en 500
   genérico, sin filtrar detalles internos.
4. En el cliente, `client/src/api/cliente.ts` convierte la respuesta en `ErrorApi(estado, codigo, mensaje)` y
   la página muestra el `mensaje` en su aviso.

Los códigos son `MAYUSCULAS_CON_GUION` y estables (`STOCK_INSUFICIENTE`, `SIN_PERMISO`,
`FUERA_DE_PLAZO`, …): el frontend puede ramificar por código sin mirar el texto. El catálogo
completo está en `knowledge.md` §5.

---

## 4. Flujo del stock (el corazón del sistema)

Todo el inventario se apoya en dos ideas:

1. **`movimiento_inventario` (el kardex) es la historia.** Cada entrada, salida o ajuste es una fila
   con su tipo, su origen, la cantidad y el **saldo resultante**. Es la fuente auditable.
2. **`inventario.stock_actual` es el saldo vigente.** Se actualiza en la misma transacción que
   inserta el movimiento, tomando el bloqueo antes de leer para que dos operaciones simultáneas no
   se pisen.

```mermaid
flowchart LR
  subgraph OPS["Operaciones que mueven stock"]
    P["Alta de producto<br/>con stock inicial"]
    I["Ingreso de mercadería"]
    C["Recepción de compra"]
    V["Venta"]
    A["Anulación de venta"]
    DV["Devolución completada"]
  end

  OPS --> T["transaccion()<br/>select … for update sobre inventario"]
  T --> M["movimiento_inventario<br/>tipo · origen · cantidad · saldo"]
  T --> S["inventario.stock_actual"]
  M -.-> K["Kardex: historial que se consulta<br/>en la pantalla Inventario"]
```

| Operación | `tipo` | `origen` | Archivo |
| --- | --- | --- | --- |
| Alta de producto con stock inicial | `entrada` | `inicial` | `server/src/modules/productos/productos.service.ts` |
| Ingreso de mercadería | `entrada` | `ingreso` | `server/src/modules/inventario/inventario.service.ts` |
| Recepción de compra | `entrada` | `compra` | `server/src/modules/compras/compras.service.ts` |
| Venta | `salida` | `venta` | `server/src/modules/ventas/ventas.service.ts` |
| Anulación de venta | `entrada` | `ajuste` | `server/src/modules/ventas/ventas.service.ts` |
| Devolución completada (reembolso) | `devolucion_entrada` | `devolucion` | `server/src/modules/devoluciones/devoluciones.service.ts` |
| Devolución completada (cambio) | `devolucion_entrada` + `devolucion_salida` | `devolucion` | `server/src/modules/devoluciones/devoluciones.service.ts` |

Reglas que no se rompen:

- **Ningún `update` de stock sin movimiento.** Si una operación cambia existencias y no deja fila en
  el kardex, el saldo deja de ser explicable y los reportes mienten.
- **Bloquear antes de leer.** `select … for update` sobre la fila de `inventario` dentro de la
  transacción; el saldo se calcula en el servidor, nunca se confía en el número que manda el cliente.
- **Todo o nada.** La venta valida stock de cada línea mientras bloquea; si una falla, se revierte
  completa y responde 409 con lo disponible y lo solicitado.
- **Anular no borra.** La venta queda `anulada`, la factura también, y el stock vuelve con un
  movimiento de `ajuste` (no de `venta`) para distinguir el motivo en el kardex.
- **La devolución tiene plazo y tope.** Solo sobre ventas registradas, dentro de
  `plazo_devolucion_dias`, y la cantidad no puede superar lo vendido menos lo ya devuelto
  (pendiente, evaluada, autorizada o completada).

---

## 5. Modelo de datos por bloques

Las 17 tablas se entienden mejor en cuatro bloques que como un diagrama con 25 flechas.

```mermaid
flowchart LR
  subgraph SEG["Seguridad"]
    ROL["rol"] --- RP["rol_permiso"]
    ROL --- USU["usuario"]
  end

  subgraph CAT["Catálogo"]
    CATG["categoria"] --- PROD["producto"]
    PROV["proveedor"] --- PROD
    PROD --- INV["inventario"]
  end

  subgraph OPER["Operaciones"]
    COMP["compra"] --- DC["detalle_compra"]
    VENT["venta"] --- DV["detalle_venta"]
    VENT --- FACT["factura"]
    DEVO["devolucion"] --- DV
  end

  subgraph SOP["Soporte"]
    MOV["movimiento_inventario"]
    PAR["parametro"]
    REP["reporte"]
  end

  USU --- COMP
  USU --- VENT
  USU --- MOV
  PROD --- DC
  PROD --- DV
  PROD --- MOV
```

| Bloque | Tablas | Para qué |
| --- | --- | --- |
| Seguridad | `rol`, `rol_permiso`, `usuario` | Quién entra y qué puede hacer. `rol_permiso` es la matriz 8 × 4. |
| Catálogo | `categoria`, `proveedor`, `producto`, `inventario` | Qué se vende y cuánto hay. |
| Operaciones | `compra`, `detalle_compra`, `venta`, `detalle_venta`, `factura`, `devolucion` | Los documentos del negocio y sus líneas. |
| Soporte | `movimiento_inventario`, `parametro`, `reporte` | Kardex, reglas configurables y trazabilidad de reportes. |

Relaciones que explican el diseño:

- **`producto` 1—1 `inventario`.** El producto es catálogo (código, precios, marca); las
  existencias son estado operativo (stock, mínimo, ubicación). Separarlos evita que un `update` de
  precio toque la fila que se bloquea en cada venta.
- **`venta` 1—1 `factura`.** La factura no repite importes: cuelga de la venta y comparte su número.
- **`devolucion` → `detalle_venta`.** Se devuelve una línea concreta, no un producto suelto: así se
  controla cuánto de esa línea ya volvió.
- **`movimiento_inventario` → `producto` + `usuario`.** Cada movimiento dice qué producto y quién lo
  provocó.

Complementos del modelo:

- **10 enums** (`modulo_sistema`, `usuario_estado`, `compra_estado`, `venta_modalidad`, `venta_estado`,
  `factura_estado`, `devolucion_estado`, `devolucion_tipo`, `movimiento_tipo`, `movimiento_origen`)
  documentados como tipos en `server/src/tipos/bd.ts`.
- **7 vistas** (`v_inventario_general`, `v_productos_bajo_stock`, `v_productos_por_vencer`,
  `v_ventas_detalle`, `v_ventas_por_dia`, `v_productos_mas_vendidos`, `v_compras_resumen`): el
  cálculo pesado vive en la base y el servicio solo filtra.
- **Secuencias** de comprobantes desde 1001 (`compra_numero_seq`, `venta_numero_seq`,
  `factura_numero_seq`, `devolucion_numero_seq`).
- **Trigger `fn_actualizado_en()`** en `usuario`, `producto` e `inventario`.
- **`parametro`** guarda las tres reglas configurables: días de alerta de vencimiento, plazo de
  devolución y stock mínimo por defecto.

---

## 6. Estructura de carpetas explicada

Un árbol de carpetas no explica nada por sí solo: lo que sigue es **qué responsabilidad tiene cada
carpeta** y, sobre todo, **qué no debe ponerse ahí**. Esa segunda columna es la que evita que el
diseño se degrade con el tiempo.

### 6.1 Árbol anotado

```text
linda-cosmeticos/
├── server/                        API Express (TypeScript nativo, sin build)
│   ├── src/
│   │   ├── server.ts              arranque: verifica la base, escucha y cierra ordenado
│   │   ├── app.ts                 middlewares globales + 13 routers bajo /api
│   │   ├── config/env.ts          lee el .env de la raíz y lo valida con zod
│   │   ├── db/pool.ts             pool de pg: consultar, consultarUno, transaccion
│   │   ├── middlewares/
│   │   │   ├── auth.ts            cookie lc_token, autenticar, autorizar
│   │   │   └── manejo-errores.ts  ApiError → respuesta JSON uniforme
│   │   ├── dominio/modulos.ts     MODULOS, ACCIONES y permisosVacios()
│   │   ├── tipos/bd.ts            tipos de los enums de PostgreSQL
│   │   ├── utils/                 http, errors, dinero, actualizacion
│   │   └── modules/<dominio>/     *.routes.ts (HTTP + zod) y *.service.ts (reglas + SQL)
│   └── tsconfig.json
├── client/                        interfaz React + Vite
│   └── src/
│       ├── main.tsx               punto de entrada: monta <App/>
│       ├── App.tsx                login o aplicación, y una ruta por módulo
│       ├── api/                   cliente.ts (transporte) y tipos.ts (contratos)
│       ├── sesion/contexto.tsx    sesión, iniciar/cerrar y puede()
│       ├── componentes/           Layout, Icono y ui.tsx (Modal, Paginacion, Aviso)
│       ├── dominio/modulos.ts     nombre, ruta e icono de cada módulo
│       ├── estilos/global.css     sistema de diseño completo
│       ├── utils/formato.ts       bs, numero y fechas
│       └── paginas/               Login, Panel, EnConstruccion y una carpeta por módulo
├── database/                      modelo, vistas, datos y respaldos
│   ├── 01_schema.sql              enums, 17 tablas, índices, checks y triggers
│   ├── 02_views.sql               7 vistas de consulta y reportes
│   ├── 03_seed.sql                datos de demostración
│   ├── 04_reset.sql               borra el modelo del esquema public
│   ├── 05_restore.sql             procedimiento para restaurar un respaldo
│   └── backup/                    respaldos fechados linda_cosmeticos_AAAA-MM-DD.sql
├── scripts/                       db-apply.mjs, db-backup.mjs, db-conexion.mjs
├── docs/                          esta documentación y el diagrama para el informe
└── package.json · .env.example    scripts de base y plantilla de configuración
```

### 6.2 Raíz

| Ruta | Responsabilidad | Qué NO va ahí | Archivos clave |
| --- | --- | --- | --- |
| `server/` | Toda la API y sus dependencias | Código de interfaz, SQL de creación de tablas | `package.json`, `tsconfig.json`, `src/` |
| `client/` | Toda la interfaz y su build | Consultas SQL, reglas de negocio | `package.json`, `vite.config.ts`, `index.html`, `src/` |
| `database/` | Modelo, vistas, seed y respaldos | Lógica de la aplicación | `01_schema.sql` … `05_restore.sql` |
| `scripts/` | Automatizar la base desde Node | Reglas del dominio | `db-apply.mjs`, `db-backup.mjs`, `db-conexion.mjs` |
| `docs/` | Documentación de diseño | Código, datos, secretos | `ARQUITECTURA.md`, `arquitectura.svg` |
| `.agents/` | Configuración local de herramientas (MCP, credenciales de trabajo). Está en `.gitignore` | Nada del sistema | — |
| `.freebuff/` | Marcador del entorno de trabajo | Nada del sistema | — |
| `package.json` (raíz) | Solo los scripts `db:apply`, `db:reset` y `db:backup` y la dependencia `pg` | Dependencias del cliente o del servidor | `package.json` |
| `.env.example` | Plantilla de configuración compartida por API y scripts | Valores reales (el `.env` está ignorado) | `.env.example` |

### 6.3 `server/src` — la API por dentro

| Ruta | Responsabilidad | Qué NO va ahí | Archivos clave |
| --- | --- | --- | --- |
| `server/` (raíz de la API) | `server.ts` | Comprobar la base al arrancar, escuchar y cerrar el pool con `SIGINT`/`SIGTERM` | Rutas o reglas de negocio |
| | `app.ts` | Armar Express: CORS, JSON, cookies, montar los 13 routers, 404 y manejador de errores | Consultas ni reglas |
| `config/` | Leer el `.env` **de la raíz** y validarlo; fallar al arrancar si falta algo | Secretos escritos en código | `env.ts` |
| `db/` | Pool único de `pg` y los tres helpers (`consultar`, `consultarUno`, `transaccion`) | SQL de un módulo concreto | `pool.ts` |
| `middlewares/` | Sesión (JWT + recarga desde la base), permisos y formato de errores | Reglas del dominio | `auth.ts`, `manejo-errores.ts` |
| `dominio/` | Vocabulario compartido: módulos, acciones, matriz vacía | Permisos de un rol (viven en la base) | `modulos.ts` |
| `tipos/` | Tipos de los enums de PostgreSQL | DTOs de respuesta | `bd.ts` |
| `utils/` | Piezas pequeñas y sin dominio: `manejar`, `validar`, `leerQuery`, `ApiError`, `redondear`, `construirActualizacion` | Lógica de negocio | `http.ts`, `errors.ts`, `dinero.ts`, `actualizacion.ts` |
| `modules/<dominio>/` | Un dominio por carpeta, siempre con el par `*.routes.ts` + `*.service.ts` | Código de otro dominio (se importa su servicio) | 11 carpetas, 22 archivos |
| `modules/*/*.routes.ts` | Declarar endpoints, validar con zod, exigir permiso y responder HTTP | SQL, transacciones | `ventas.routes.ts`, `inventario.routes.ts`, … |
| `modules/*/*.service.ts` | Reglas de negocio, transacciones y SQL con parámetros | `req`, `res`, códigos HTTP | `ventas.service.ts`, `compras.service.ts`, … |

Los 11 dominios de `modules/` son: `auth`, `usuarios`, `roles`, `productos`, `catalogo`
(categorías y proveedores), `clientes`, `inventario`, `compras`, `ventas`, `devoluciones` y
`reportes` (reportes y parámetros). En total, `server/src` tiene **34 archivos**.

### 6.4 `client/src` — la interfaz por dentro

| Ruta | Responsabilidad | Qué NO va ahí | Archivos clave |
| --- | --- | --- | --- |
| `main.tsx` | Montar React sobre `#root` y envolver con `SesionProvider` y `BrowserRouter` | Lógica de pantallas | `main.tsx` |
| `App.tsx` | Decidir login vs. aplicación; mapa `PAGINAS` y una ruta por módulo con su permiso | `fetch` directo | `App.tsx` |
| `api/` | Transporte (`fetch` con cookies, `ErrorApi`) y contratos de datos | Estado de la vista | `cliente.ts`, `tipos.ts` |
| `sesion/` | Contexto de sesión: cargar `/auth/me`, iniciar, cerrar y `puede()` | Autorización real (es solo cosmética) | `contexto.tsx` |
| `componentes/` | Piezas reutilizables sin dominio: `Layout`, `Icono`, `Modal`, `Paginacion`, `Aviso`, `SinResultados` | Llamadas a la API de un módulo | `Layout.tsx`, `Icono.tsx`, `ui.tsx` |
| `dominio/` | Fuente única de la navegación: clave, nombre, ruta, icono y descripción de cada módulo | Componentes | `modulos.ts` |
| `estilos/` | Sistema de diseño: variables, base, y clases de tarjeta, tabla, botón, modal, pestañas… | Estilos sueltos por pantalla | `global.css` |
| `utils/` | Formato puro: `bs`, `numero`, `fechaCorta`, `fechaLarga`, `fechaHora`, `isoHaceDias` | Reglas de negocio | `formato.ts` |
| `paginas/` | Una carpeta por módulo, con su pantalla y sus componentes internos | Componentes que use más de un módulo | 8 carpetas + `Login.tsx`, `Panel.tsx`, `EnConstruccion.tsx` |

En total, `client/src` tiene **36 archivos**. Las pantallas grandes se parten dentro de su propia
carpeta (`client/src/paginas/ventas/NuevaVenta.tsx`, `DetalleVenta.tsx`); lo que se reutiliza entre módulos
sube a `componentes/`.

### 6.5 `database` — el modelo

| Archivo | Responsabilidad | Qué NO va ahí |
| --- | --- | --- |
| `01_schema.sql` | Enums, 17 tablas, claves, índices, checks, triggers y revocación de privilegios | Datos de ejemplo |
| `02_views.sql` | Las 7 vistas de consulta y reportes, y los `grant`/`revoke` que las acompañan | Lógica de aplicación |
| `03_seed.sql` | Datos de demostración reproducibles (5 roles, 40 permisos, 5 usuarios, 40 productos…) | Datos reales del negocio |
| `04_reset.sql` | Borrar el modelo del esquema `public` para volver a empezar | Respaldo |
| `05_restore.sql` | Procedimiento documentado de restauración | Datos |
| `backup/` | Respaldos generados por `db:backup` | Archivos editados a mano |

El orden 01 → 05 no es casual: esquema, vistas, datos, y las dos herramientas de mantenimiento al
final. `db-apply.mjs` respeta ese orden y todo corre en una transacción, de modo que un error deja
la base como estaba.

### 6.6 `scripts` — automatización de la base

| Archivo | Responsabilidad | Qué NO va ahí |
| --- | --- | --- |
| `db-conexion.mjs` | Resolver la conexión: `DATABASE_URL` (con `pg`) o `SUPABASE_ACCESS_TOKEN` contra la Management API, y partir el SQL en sentencias | Reglas de negocio |
| `db-apply.mjs` | Aplicar `01`, `02` y `03`; con `--reset` ejecuta antes `04` | Consultas de la API |
| `db-backup.mjs` | Generar un archivo `linda_cosmeticos_AAAA-MM-DD.sql` en `database/backup/` con estructura y datos | Restaurar (eso es `05_restore.sql`) |

### 6.7 Reglas de ubicación

1. **El SQL vive en el servicio.** Una ruta nunca escribe `select`.
2. **La ruta no conoce el dominio del otro módulo**: si necesita algo de inventario, importa su
   servicio, no copia la consulta.
3. **La interfaz no arma URLs sueltas para otra cosa que no sea `api.get/post/...`**, y nunca
   decide permisos: pregunta con `puede()` y el backend vuelve a verificar.
4. **Un componente que usa un solo módulo vive en su carpeta**; si lo usan dos, sube a
   `componentes/`.
5. **Nada de lógica de negocio en `utils/`**: son funciones puras y pequeñas.
6. **Los documentos nuevos de diseño van a `docs/`**, no a la raíz.

---

## 7. Mapa módulo → archivos

Ocho módulos, cada uno con su permiso, su API y sus pantallas. Esta tabla es el atajo para ubicar
cualquier cambio.

| Módulo | Permiso | API | Pantalla | Componentes internos |
| --- | --- | --- | --- | --- |
| Panel | `dashboard.ver` | `/api/reportes/*` y `/api/inventario/*` | `client/src/paginas/Panel.tsx` | — |
| Productos | `productos.*` | `productos`, `categorias`, `proveedores` | `client/src/paginas/productos/Productos.tsx` | `Catalogo`, `Categorias`, `Proveedores`, `FormularioProducto` |
| Inventario | `inventario.*` | `inventario` (existencias, kardex, ingresos, alertas) | `client/src/paginas/inventario/Inventario.tsx` | `Existencias`, `Kardex`, `IngresoMercaderia` |
| Compras | `compras.*` | `compras` (solicitud, aprobación, recepción, anulación) | `client/src/paginas/compras/Compras.tsx` | `NuevaCompra`, `DetalleCompra` |
| Ventas | `ventas.*` | `ventas` (+ `clientes` para el punto de venta) | `client/src/paginas/ventas/Ventas.tsx` | `NuevaVenta`, `DetalleVenta` |
| Devoluciones | `devoluciones.*` | `devoluciones` (plazo, evaluación, autorización, registro) | `client/src/paginas/devoluciones/Devoluciones.tsx` | `NuevaDevolucion`, `GestionDevolucion` |
| Reportes | `reportes.ver` / `reportes.editar` | `reportes` y `parametros` | `client/src/paginas/reportes/Reportes.tsx` | — |
| Usuarios | `usuarios.*` | `usuarios` y `roles` | `client/src/paginas/usuarios/Usuarios.tsx` | `FormularioUsuario`, `MatrizPermisos` |

Cada módulo del backend es un par de archivos:

```text
server/src/modules/ventas/ventas.routes.ts    endpoints + zod + permisos
server/src/modules/ventas/ventas.service.ts   reglas + transacciones + SQL
```

---

## 8. Convenciones que cruzan todo el código

- **Idioma.** Nombres de tablas y columnas en `snake_case`, DTOs y variables en `camelCase`,
  mensajes y comentarios en español. Los códigos de error son `MAYUSCULAS_CON_GUION`.
- **Dinero.** `numeric` de PostgreSQL se convierte con `::float8` en la consulta para que llegue como
  número, y se redondea con `redondear()` antes de guardar. El formateo (`Bs 1.234,56`) es del
  cliente.
- **Baja lógica.** `producto.activo`, `cliente.activo`, `usuario.estado`. No se borran filas: se
  pierde el historial.
- **Transacciones.** Toda operación que toca más de una tabla usa `transaccion()`; si algo falla se
  revierte completa. Los movimientos de stock, además, bloquean la fila.
- **Permisos en cuatro capas.** Menú lateral (`Layout`), ruta (`App` redirige al primer módulo
  visible), botón (`puede()`), y **backend** (`autorizar(modulo, accion)`), que es la única capa que
  autoriza de verdad.
- **Validación doble.** El formulario ayuda con `required`/tipos; el backend valida con zod y
  responde 400 `DATOS_INVALIDOS` con el detalle por campo.
- **Paginación estándar.** `{ datos, meta: { pagina, limite, total, totalPaginas } }`, `limite` por
  defecto 20 y máximo 100.
- **Comentarios.** Cada archivo abre con un JSDoc que dice para qué existe; las funciones, interfaces
  y constantes de dominio llevan una línea con su responsabilidad y, cuando aplica, el requisito
  (R1–R7) que cumplen.

---

## 9. Recetas: quiero hacer X

### 9.1 Agregar un campo a producto

1. `database/01_schema.sql`: agregar la columna (con `check` o `default` si hace falta) y aplicarla
   con `npm run db:apply` (o `db:reset` si es un entorno de prueba).
2. `server/src/modules/productos/productos.service.ts`: agregar el campo a `FilaProducto`, a
   `ProductoDto`, a `SELECCION`, al `insert` de `crear` y al mapeo de `actualizar`.
3. `server/src/modules/productos/productos.routes.ts`: agregar el campo a `camposProducto` con su
   regla zod (así lo heredan crear y editar).
4. `client/src/api/tipos.ts`: agregar el campo a `Producto`.
5. `client/src/paginas/productos/FormularioProducto.tsx`: input y valor inicial.
6. `client/src/paginas/productos/Catalogo.tsx`: columna o detalle, si debe verse.
7. `node server/node_modules/typescript/bin/tsc --noEmit -p server/tsconfig.json` y
   `node client/node_modules/typescript/bin/tsc --noEmit -p client/tsconfig.json`.

### 9.2 Agregar un endpoint

1. `server/src/modules/<dominio>/<dominio>.service.ts`: la función con su consulta (y transacción si
   escribe).
2. `server/src/modules/<dominio>/<dominio>.routes.ts`: `autorizar(modulo, accion)`, esquema zod en
   body/query/params, `manejar(...)` y la respuesta (`201` al crear).
3. Si es un dominio nuevo: crear la carpeta y montarla en `server/src/app.ts`.
4. `client/src/api/tipos.ts`: el tipo de la respuesta.
5. En la página: `api.get`/`api.post` dentro del `useEffect` o del submit, con sus estados
   `cargando`/`error`.

### 9.3 Agregar un módulo nuevo

1. `database/01_schema.sql`: agregar el valor al enum `modulo_sistema`; `database/03_seed.sql`:
   filas de `rol_permiso` para los roles que deban verlo.
2. `server/src/dominio/modulos.ts`: agregar la clave a `MODULOS`.
3. `server/src/modules/<nuevo>/`: `*.routes.ts` + `*.service.ts`, y el `app.use('/api/<nuevo>', …)`
   en `server/src/app.ts`.
4. `client/src/api/tipos.ts`: agregar la clave al tipo `Modulo`.
5. `client/src/dominio/modulos.ts`: nombre, ruta, icono y descripción.
6. `client/src/componentes/Icono.tsx`: el icono si es nuevo.
7. `client/src/paginas/<nuevo>/`: la pantalla; registrarla en `PAGINAS` de `client/src/App.tsx`.
8. `client/src/paginas/usuarios/MatrizPermisos.tsx` se adapta solo: recorre los módulos de la API.

### 9.4 Cambiar una regla de stock

1. Ubicar el archivo en la tabla de §4 (venta, compra, ingreso, devolución o alta de producto).
2. Si la regla es un límite configurable, usar `parametro` en vez de una constante.
3. Cualquier cambio debe seguir: transacción + `for update` + fila en `movimiento_inventario` con
   saldo. Si el cambio no puede expresarse así, la regla está mal planteada.
4. Verificar con un caso feliz y un caso de rechazo (409) y revisar el kardex del producto tocado.

### 9.5 Cambiar una pantalla

1. La pantalla está en `client/src/paginas/<módulo>/`; si el cambio es visual y transversal, va a
   `client/src/estilos/global.css`.
2. Los datos vienen de `client/src/api/cliente.ts`; si falta un campo, primero se agrega en la API.
3. Los permisos se consultan con `puede()` del contexto, nunca con el rol a mano.
4. `node client/node_modules/vite/bin/vite.js build client` para comprobar tipos y build.

---

## 10. Mantenimiento de este documento

Se actualiza cuando cambia **la estructura**, no cuando cambia el contenido de una pantalla:

| Si cambia… | Actualizar |
| --- | --- |
| Una carpeta o archivo de `server/src` o `client/src` | §6 (tablas de responsabilidades) |
| Un módulo, su ruta o sus pantallas | §7 y, si aplica, §6.4 |
| Un flujo (login, stock) | §3 o §4 y su diagrama |
| Una tabla o vista | §5 y `database/README.md` |
| El diagrama de capas | `docs/arquitectura.svg` |

`knowledge.md` sigue siendo la referencia operativa para agentes (comandos, trampas del entorno,
estado del proyecto); este documento es la explicación del diseño para personas.

---

## Glosario

| Término | Significado en este sistema |
| --- | --- |
| Kardex | Historial de movimientos de stock (`movimiento_inventario`) con el saldo después de cada uno. |
| Comprobante | Número correlativo del documento: `COMP-…`, `VEN-…`, `FAC-…`, `DEV-…`. |
| Matriz de permisos | Tabla `rol_permiso`: 8 módulos × 4 acciones por rol. |
| Baja lógica | Marcar `activo = false` en vez de borrar la fila. |
| DTO | Objeto con la forma exacta que devuelve la API a la interfaz (`ProductoDto`, `VentaDto`, …). |
| R1–R7 | Los siete requerimientos del documento de la cátedra; se citan en los comentarios del código. |
