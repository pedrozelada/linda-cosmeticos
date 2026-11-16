import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.ts';
import { consultarUno } from '../../db/pool.ts';
import { cargarSesion, type UsuarioSesion } from '../../middlewares/auth.ts';
import { ApiError } from '../../utils/errors.ts';

interface FilaCredenciales {
  id: number;
  contrasena: string;
  estado: string;
}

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
