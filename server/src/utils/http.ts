import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { ApiError } from './errors.ts';

/** Envuelve un handler async para que sus errores lleguen al middleware de errores. */
export function manejar(
  accion: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    accion(req, res, next).catch(next);
  };
}

/** Valida el cuerpo de la petición y reemplaza req.body por los datos normalizados. */
export function validar(esquema: ZodTypeAny): RequestHandler {
  return (req, _res, next) => {
    const resultado = esquema.safeParse(req.body);

    if (!resultado.success) {
      return next(
        new ApiError(
          400,
          'DATOS_INVALIDOS',
          'Revisa los datos enviados',
          resultado.error.issues.map((problema) => ({
            campo: problema.path.join('.') || '(cuerpo)',
            mensaje: problema.message,
          }))
        )
      );
    }

    req.body = resultado.data;
    next();
  };
}

/** Valida la query string y devuelve los valores ya convertidos. */
export function leerQuery<T extends ZodTypeAny>(esquema: T, query: unknown): ReturnType<T['parse']> {
  const resultado = esquema.safeParse(query);

  if (!resultado.success) {
    throw new ApiError(
      400,
      'PARAMETROS_INVALIDOS',
      'Revisa los parámetros de la consulta',
      resultado.error.issues.map((problema) => ({
        campo: problema.path.join('.') || '(query)',
        mensaje: problema.message,
      }))
    );
  }

  return resultado.data;
}
