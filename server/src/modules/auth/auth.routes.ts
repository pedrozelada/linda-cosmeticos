/**
 * Rutas de autenticación: iniciar y cerrar sesión y consultar la sesión
 * actual. El token viaja en la cookie httpOnly `lc_token`, así el JavaScript
 * del frontend no puede leerlo.
 *
 * `/login` y `/logout` son las únicas rutas de la API que no exigen sesión;
 * `/me` sí pasa por `autenticar`.
 */
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.ts';
import { autenticar, COOKIE_SESION, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, validar } from '../../utils/http.ts';
import { iniciarSesion } from './auth.service.ts';

/** Credenciales aceptadas al iniciar sesión. */
const esquemaLogin = z.object({
  usuario: z.string().trim().min(1, 'Ingresa tu usuario').max(30),
  contrasena: z.string().min(1, 'Ingresa tu contraseña').max(72),
});

export const rutasAuth = Router();

// POST /api/auth/login — inicia sesión.
// Cuerpo: `{ usuario, contrasena }`.
// Respuesta: 200 `{ datos: sesión }` y la cookie `lc_token`; 401 o 403 si las
// credenciales son inválidas o la cuenta está desactivada.
rutasAuth.post(
  '/login',
  validar(esquemaLogin),
  manejar(async (req, res) => {
    const { usuario, contrasena } = req.body as z.infer<typeof esquemaLogin>;
    const { sesion, token } = await iniciarSesion(usuario, contrasena);

    // `httpOnly` evita que el JS lea el token, `sameSite: 'lax'` frena el envío
    // desde otros sitios y `secure` solo se activa en producción (en local se
    // usa http). `maxAge` queda alineado con la expiración del JWT.
    res.cookie(COOKIE_SESION, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.produccion,
      path: '/',
      maxAge: env.jwtDuracionSegundos * 1000,
    });

    res.json({ datos: sesion });
  })
);

// GET /api/auth/me — devuelve la sesión de la cookie (usuario, rol y matriz de
// permisos). El frontend la usa al recargar para saber qué mostrar.
// Respuesta: 200 `{ datos: sesión }`; 401 si no hay sesión válida.
rutasAuth.get(
  '/me',
  autenticar,
  manejar(async (req, res) => {
    res.json({ datos: (req as PeticionAutenticada).usuario });
  })
);

// POST /api/auth/logout — borra la cookie de sesión. No requiere sesión
// válida: cerrar sesión siempre debe funcionar.
// Respuesta: 204 sin cuerpo.
rutasAuth.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_SESION, { path: '/' });
  res.status(204).end();
});
