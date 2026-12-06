import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { ApiError } from './errors.ts';

/**
 * Utilidades comunes de las rutas: envolver handlers async y validar la
 * entrada. Ninguna toca la base ni conoce módulos concretos.
 */

/**
 * Envuelve un handler `async` para que sus rechazos lleguen a `manejarErrores`.
 *
 * Express 4 no espera promesas: si un handler async lanza, la petición queda
 * sin respuesta. `manejar` captura el rechazo y lo pasa a `next(error)`.
 *
 * Recibe: la función async `(req, res, next)` de la ruta.
 * Devuelve: un `RequestHandler` equivalente, ya "seguro" ante errores.
 */
export function manejar(
  accion: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
): RequestHandler {
  return (req, res, next) => {
    accion(req, res, next).catch(next);
  };
}

/**
 * Valida el cuerpo de la petición con un esquema de zod.
 *
 * Recibe: el esquema que describe el cuerpo esperado.
 * Devuelve: un middleware que, si todo está bien, reemplaza `req.body` por los
 * datos ya normalizados (`trim`, conversión a número, valores por defecto) y
 * sigue; si algo falla, responde 400 `DATOS_INVALIDOS` con un detalle por
 * campo (`{ campo, mensaje }`) y no llega al handler.
 */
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

/**
 * Valida la query string (o los parámetros de ruta) y devuelve los valores
 * ya convertidos.
 *
 * Recibe: el esquema de zod y el objeto crudo (`req.query` o `req.params`).
 * Devuelve: los datos tipados según el esquema; los `'true'/'false'` y los
 * números llegan como boolean y number, listos para el servicio.
 * Lanza: `ApiError` 400 `PARAMETROS_INVALIDOS` con el detalle por campo.
 */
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
