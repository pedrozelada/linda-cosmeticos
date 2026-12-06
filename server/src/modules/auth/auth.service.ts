/**
 * Servicio de autenticación: valida usuario y contraseña con bcrypt y emite el
 * JWT de la sesión (R1.5).
 *
 * No conoce cookies ni HTTP: recibe credenciales y devuelve sesión + token. La
 * ruta se encarga de guardar el token en la cookie `lc_token`.
 */
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.ts';
import { consultarUno } from '../../db/pool.ts';
import { cargarSesion, type UsuarioSesion } from '../../middlewares/auth.ts';
import { ApiError } from '../../utils/errors.ts';

/** Credenciales almacenadas del usuario, con su estado. */
interface FilaCredenciales {
  id: number;
  contrasena: string;
  estado: string;
}

/**
 * Comprueba las credenciales y arma la sesión.
 *
 * Recibe: `nombreUsuario` (se compara sin distinguir mayúsculas) y
 * `contrasena` en texto plano (solo se compara con el hash, nunca se guarda).
 * Devuelve: `{ sesion, token }`, con la sesión completa (rol y permisos) y el
 * JWT firmado con `sub = id` y la duración configurada.
 * Lanza: 401 `CREDENCIALES_INVALIDAS` si el usuario no existe o la contraseña
 * no coincide (mismo mensaje en ambos casos, para no revelar cuáles existen) y
 * 403 `USUARIO_INACTIVO` si la cuenta está desactivada.
 *
 * El orden importa: primero se valida la contraseña y recién después el estado,
 * así una cuenta desactivada tampoco se puede sondear sin la clave correcta.
 */
export async function iniciarSesion(
  nombreUsuario: string,
  contrasena: string
): Promise<{ sesion: UsuarioSesion; token: string }> {
  const fila = await consultarUno<FilaCredenciales>(
    'select id, contrasena, estado from usuario where lower(usuario) = lower($1)',
    [nombreUsuario.trim()]
  );

  // R1.5.1: se valida la credencial sin revelar si el usuario existe.
  if (!fila) {
    throw new ApiError(401, 'CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos');
  }

  const coincide = await bcrypt.compare(contrasena, fila.contrasena);

  if (!coincide) {
    throw new ApiError(401, 'CREDENCIALES_INVALIDAS', 'Usuario o contraseña incorrectos');
  }

  if (fila.estado !== 'activo') {
    throw new ApiError(403, 'USUARIO_INACTIVO', 'Tu usuario está desactivado, contacta a la propietaria');
  }

  const sesion = await cargarSesion(fila.id);

  // R1.5.2: acceso concedido; el token viaja en una cookie httpOnly.
  const token = jwt.sign({ sub: String(sesion.id) }, env.jwtSecret, {
    expiresIn: env.jwtDuracionSegundos,
  });

  return { sesion, token };
}
