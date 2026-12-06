/**
 * Rutas de usuarios: cuentas, edición y cambio de estado. Desactivar exige
 * motivo y no se permite desactivar la propia cuenta.
 *
 * Leer pide `usuarios/ver`; crear, `usuarios/crear`; editar y cambiar estado,
 * `usuarios/editar`. La contraseña se valida solo por longitud: no se guarda ni
 * se devuelve nunca en claro.
 */
import { Router } from 'express';
import { z } from 'zod';
import { autenticar, autorizar, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, leerQuery, validar } from '../../utils/http.ts';
import * as servicio from './usuarios.service.ts';

/** Valida el `:id` de la ruta como entero positivo. */
const esquemaId = z.object({ id: z.coerce.number().int().positive() });

/** Filtros del listado de usuarios. */
const esquemaFiltros = z.object({
  q: z.string().trim().max(60).optional(),
  rol_id: z.coerce.number().int().positive().optional(),
  estado: z.enum(['activo', 'inactivo']).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

const esquemaCrear = z.object({
  nombre: z.string().trim().min(3, 'El nombre debe tener al menos 3 caracteres').max(50),
  usuario: z
    .string()
    .trim()
    .min(3, 'El usuario debe tener al menos 3 caracteres')
    .max(30)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Solo se permiten letras, números, punto, guion y guion bajo'),
  contrasena: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres').max(72),
  email: z.string().trim().email('El correo no es válido').max(80).optional(),
  telefono: z.string().trim().max(15).optional(),
  rol_id: z.coerce.number().int().positive('Selecciona un rol'),
});

const esquemaActualizar = z.object({
  nombre: z.string().trim().min(3, 'El nombre debe tener al menos 3 caracteres').max(50).optional(),
  contrasena: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres').max(72).optional(),
  email: z.string().trim().email('El correo no es válido').max(80).optional(),
  telefono: z.string().trim().max(15).optional(),
  rol_id: z.coerce.number().int().positive().optional(),
});

/** Cambio de estado; `inactivo` obliga a indicar el motivo. */
const esquemaEstado = z
  .object({
    estado: z.enum(['activo', 'inactivo']),
    motivo: z.string().trim().min(5, 'Describe el motivo (mínimo 5 caracteres)').max(150).optional(),
  })
  .refine((datos) => datos.estado === 'activo' || Boolean(datos.motivo), {
    message: 'Indica el motivo de la desactivación',
    path: ['motivo'],
  });

export const rutasUsuarios = Router();

rutasUsuarios.use(autenticar);

// GET /api/usuarios — listado paginado, activos primero.
// Permiso: usuarios/ver. Query: `q`, `rol_id`, `estado`, `pagina`, `limite`.
// Respuesta: `{ datos: UsuarioDto[], meta: {...} }`.
rutasUsuarios.get(
  '/',
  autorizar('usuarios', 'ver'),
  manejar(async (req, res) => {
    const filtros = leerQuery(esquemaFiltros, req.query);

    res.json(
      await servicio.listar({
        q: filtros.q,
        rolId: filtros.rol_id,
        estado: filtros.estado,
        pagina: filtros.pagina,
        limite: filtros.limite,
      })
    );
  })
);

// GET /api/usuarios/:id — ficha con su rol. Permiso: usuarios/ver.
// Respuesta: `{ datos: UsuarioDto }`; 404 si no existe.
rutasUsuarios.get(
  '/:id',
  autorizar('usuarios', 'ver'),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    res.json({ datos: await servicio.obtener(id) });
  })
);

// POST /api/usuarios — alta de cuenta. Permiso: usuarios/crear.
// Cuerpo: `{ nombre, usuario, contrasena, email?, telefono?, rol_id }`.
// Respuesta: 201 `{ datos: UsuarioDto }`; 409 si el usuario se repite.
rutasUsuarios.post(
  '/',
  autorizar('usuarios', 'crear'),
  validar(esquemaCrear),
  manejar(async (req, res) => {
    const datos = await servicio.crear(req.body as z.infer<typeof esquemaCrear>);
    res.status(201).json({ datos });
  })
);

// PUT /api/usuarios/:id — edición parcial (incluye contraseña si llega).
// Permiso: usuarios/editar. Cuerpo: `{ nombre?, contrasena?, email?,
// telefono?, rol_id? }`. Respuesta: `{ datos: UsuarioDto }`.
rutasUsuarios.put(
  '/:id',
  autorizar('usuarios', 'editar'),
  validar(esquemaActualizar),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const datos = await servicio.actualizar(id, req.body as z.infer<typeof esquemaActualizar>);
    res.json({ datos });
  })
);

// PATCH /api/usuarios/:id/estado — activa o desactiva la cuenta.
// Permiso: usuarios/editar. Cuerpo: `{ estado, motivo? }` (motivo obligatorio
// al desactivar). Respuesta: `{ datos: UsuarioDto }`; 400 si se desactiva a sí
// mismo o falta el motivo.
rutasUsuarios.patch(
  '/:id/estado',
  autorizar('usuarios', 'editar'),
  validar(esquemaEstado),
  manejar(async (req, res) => {
    const { id } = leerQuery(esquemaId, req.params);
    const { estado, motivo } = req.body as z.infer<typeof esquemaEstado>;
    const sesion = (req as PeticionAutenticada).usuario!;
    const datos = await servicio.cambiarEstado(id, estado, motivo, sesion.id);
    res.json({ datos });
  })
);
