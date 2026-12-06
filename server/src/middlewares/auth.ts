/**
 * Autenticación y autorización de la API.
 *
 * Dos pasos separados a propósito:
 * - `autenticar` responde "¿quién sos?": valida el JWT y recarga desde la base
 *   el usuario, su rol y su matriz de permisos (si el rol cambió, vale lo que
 *   dice la base, no lo que decía el token).
 * - `autorizar` responde "¿podés hacer esto?": exige una acción concreta sobre
 *   un módulo (R1.3).
 *
 * Los servicios no vuelven a comprobar permisos: si la ruta se ejecutó, el
 * permiso ya se verificó.
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { consultar, consultarUno } from '../db/pool.ts';
import { permisosVacios, type Accion, type Modulo, type Permisos } from '../dominio/modulos.ts';
import { ApiError } from '../utils/errors.ts';
import { manejar } from '../utils/http.ts';

/** Nombre de la cookie httpOnly donde viaja el JWT de la sesión. */
export const COOKIE_SESION = 'lc_token';

/** Sesión que se adjunta a `req` y se devuelve al cliente. */
export interface UsuarioSesion {
  id: number;
  nombre: string;
  usuario: string;
  rol: { id: number; codigo: string; nombre: string };
  permisos: Permisos;
}

/** Petición que ya pasó por el middleware de autenticación. */
export type PeticionAutenticada = Request & { usuario?: UsuarioSesion };

/** Fila del usuario con su rol, tal como la devuelve la consulta de sesión. */
interface FilaSesion {
  id: number;
  nombre: string;
  usuario: string;
  estado: string;
  rol_id: number;
  rol_codigo: string;
  rol_nombre: string;
}

/** Fila de `rol_permiso` usada para armar la matriz de permisos. */
interface FilaPermiso {
  modulo: Modulo;
  ver: boolean;
  crear: boolean;
  editar: boolean;
  eliminar: boolean;
}

/**
 * Reconstruye la sesión desde la base, con rol y permisos incluidos.
 *
 * Recibe: el id del usuario que viene en el token.
 * Devuelve: `UsuarioSesion` con los datos públicos, su rol y la matriz de
 * permisos completa (los módulos sin fila quedan denegados).
 * Lanza: 401 `SESION_INVALIDA` si el usuario ya no existe y 403
 * `USUARIO_INACTIVO` si fue desactivado, de modo que una baja corta el acceso
 * aunque el token siga vigente.
 */
export async function cargarSesion(idUsuario: number): Promise<UsuarioSesion> {
  const fila = await consultarUno<FilaSesion>(
    `select u.id, u.nombre, u.usuario, u.estado,
            r.id as rol_id, r.codigo as rol_codigo, r.nombre as rol_nombre
       from usuario u
       join rol r on r.id = u.rol_id
      where u.id = $1`,
    [idUsuario]
  );

  if (!fila) {
    throw new ApiError(401, 'SESION_INVALIDA', 'La sesión no es válida, vuelve a iniciar sesión');
  }

  if (fila.estado !== 'activo') {
    throw new ApiError(403, 'USUARIO_INACTIVO', 'Tu usuario está desactivado');
  }

  const permisos = permisosVacios();
  const filas = await consultar<FilaPermiso>(
    'select modulo, ver, crear, editar, eliminar from rol_permiso where rol_id = $1',
    [fila.rol_id]
  );

  for (const permiso of filas) {
    permisos[permiso.modulo] = {
      ver: permiso.ver,
      crear: permiso.crear,
      editar: permiso.editar,
      eliminar: permiso.eliminar,
    };
  }

  return {
    id: fila.id,
    nombre: fila.nombre,
    usuario: fila.usuario,
    rol: { id: fila.rol_id, codigo: fila.rol_codigo, nombre: fila.rol_nombre },
    permisos,
  };
}

/**
 * Busca el token en la petición.
 *
 * Orden: primero la cookie `lc_token` (el navegador la envía sola) y, como
 * alternativa para pruebas o integraciones, `Authorization: Bearer <token>`.
 * Devuelve el token o `null` si no vino por ninguno de los dos caminos.
 */
function tokenDeLaPeticion(req: Request): string | null {
  const cookie = (req.cookies as Record<string, string> | undefined)?.[COOKIE_SESION];
  if (cookie) return cookie;

  const autorizacion = req.headers.authorization;
  if (autorizacion?.startsWith('Bearer ')) return autorizacion.slice(7).trim();

  return null;
}

/**
 * Middleware de sesión: valida el JWT y recarga usuario y permisos desde la BD.
 *
 * Recibe: cualquier petición que llegue a una ruta protegida.
 * Efecto: deja la sesión en `req.usuario` (ver `PeticionAutenticada`) y llama
 * a `next()`. Si no hay token, está vencido o el usuario no sirve, corta con
 * 401/403 antes de llegar al handler.
 */
export const autenticar: RequestHandler = manejar(async (req, _res: Response, next: NextFunction) => {
  const token = tokenDeLaPeticion(req);

  if (!token) {
    throw new ApiError(401, 'NO_AUTENTICADO', 'Debes iniciar sesión');
  }

  let contenido: jwt.JwtPayload;

  try {
    const verificado = jwt.verify(token, env.jwtSecret);
    contenido = typeof verificado === 'string' ? {} : verificado;
  } catch {
    throw new ApiError(401, 'TOKEN_INVALIDO', 'La sesión expiró, vuelve a iniciar sesión');
  }

  const idUsuario = Number(contenido.sub);

  if (!Number.isInteger(idUsuario) || idUsuario <= 0) {
    throw new ApiError(401, 'TOKEN_INVALIDO', 'La sesión expiró, vuelve a iniciar sesión');
  }

  (req as PeticionAutenticada).usuario = await cargarSesion(idUsuario);
  next();
});

/**
 * Exige un permiso concreto de la matriz rol × módulo (R1.3).
 *
 * Recibe: el módulo (`productos`, `ventas`, …) y la acción (`ver`, `crear`,
 * `editar`, `eliminar`).
 * Devuelve: un middleware para colgar en la ruta. Responde 401 si no hay
 * sesión y 403 `SIN_PERMISO` si el rol no tiene esa acción; en ese caso el
 * handler no se ejecuta.
 */
export function autorizar(modulo: Modulo, accion: Accion): RequestHandler {
  return (req, _res, next) => {
    const sesion = (req as PeticionAutenticada).usuario;

    if (!sesion) {
      return next(new ApiError(401, 'NO_AUTENTICADO', 'Debes iniciar sesión'));
    }

    if (!sesion.permisos[modulo][accion]) {
      return next(
        new ApiError(403, 'SIN_PERMISO', `Tu rol no tiene permiso para ${accion} en el módulo ${modulo}`)
      );
    }

    next();
  };
}
