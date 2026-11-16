import type { NextFunction, Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.ts';
import { consultar, consultarUno } from '../db/pool.ts';
import { permisosVacios, type Accion, type Modulo, type Permisos } from '../dominio/modulos.ts';
import { ApiError } from '../utils/errors.ts';
import { manejar } from '../utils/http.ts';

export const COOKIE_SESION = 'lc_token';

export interface UsuarioSesion {
  id: number;
  nombre: string;
  usuario: string;
  rol: { id: number; codigo: string; nombre: string };
  permisos: Permisos;
}

/** Petición que ya pasó por el middleware de autenticación. */
export type PeticionAutenticada = Request & { usuario?: UsuarioSesion };

interface FilaSesion {
  id: number;
  nombre: string;
  usuario: string;
  estado: string;
  rol_id: number;
  rol_codigo: string;
  rol_nombre: string;
}

interface FilaPermiso {
  modulo: Modulo;
  ver: boolean;
  crear: boolean;
  editar: boolean;
  eliminar: boolean;
}

/** Reconstruye la sesión desde la base (rol y permisos incluidos). */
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

function tokenDeLaPeticion(req: Request): string | null {
  const cookie = (req.cookies as Record<string, string> | undefined)?.[COOKIE_SESION];
  if (cookie) return cookie;

  const autorizacion = req.headers.authorization;
  if (autorizacion?.startsWith('Bearer ')) return autorizacion.slice(7).trim();

  return null;
}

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

/** Exige un permiso concreto de la matriz rol × módulo (R1.3). */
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
