import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env.ts';
import { autenticar, COOKIE_SESION, type PeticionAutenticada } from '../../middlewares/auth.ts';
import { manejar, validar } from '../../utils/http.ts';
import { iniciarSesion } from './auth.service.ts';

const esquemaLogin = z.object({
  usuario: z.string().trim().min(1, 'Ingresa tu usuario').max(30),
  contrasena: z.string().min(1, 'Ingresa tu contraseña').max(72),
});

export const rutasAuth = Router();

rutasAuth.post(
  '/login',
  validar(esquemaLogin),
  manejar(async (req, res) => {
    const { usuario, contrasena } = req.body as z.infer<typeof esquemaLogin>;
    const { sesion, token } = await iniciarSesion(usuario, contrasena);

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

rutasAuth.get(
  '/me',
  autenticar,
  manejar(async (req, res) => {
    res.json({ datos: (req as PeticionAutenticada).usuario });
  })
);

rutasAuth.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_SESION, { path: '/' });
  res.status(204).end();
});
