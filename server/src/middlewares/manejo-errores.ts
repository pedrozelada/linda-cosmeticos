/**
 * Middleware final de errores: traduce `ApiError` y los códigos de PostgreSQL
 * al formato `{ error: { codigo, mensaje, detalles? } }`.
 *
 * Es el único lugar donde se decide un status de error, así que el cliente
 * siempre recibe la misma forma de cuerpo. Traducciones de PostgreSQL:
 * - `23505` (unique) → 409 `REGISTRO_DUPLICADO`.
 * - `23503` (foreign key) → 400 `REFERENCIA_INVALIDA`.
 * - `23514` (check) → 400 `REGLA_INCUMPLIDA`.
 * Cualquier otra cosa se registra en consola y sale como 500 `ERROR_INTERNO`
 * sin filtrar detalles internos al cliente.
 */
import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/errors.ts';

/** Forma mínima de un error de PostgreSQL (código SQLSTATE y restricción). */
interface ErrorPostgres {
  code?: string;
  constraint?: string;
}

/** Discrimina si lo lanzado parece un error de PostgreSQL (trae `code`). */
function esErrorPostgres(error: unknown): error is ErrorPostgres {
  return typeof error === 'object' && error !== null && 'code' in error;
}

/**
 * Responde el error con el código HTTP y el cuerpo de error de la API.
 *
 * Recibe: lo lanzado (`unknown`), la petición, la respuesta y `next` (Express
 * exige los cuatro parámetros para reconocerlo como manejador de errores).
 * Devuelve: nada; escribe la respuesta.
 */
export function manejarErrores(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (error instanceof ApiError) {
    res.status(error.status).json({
      error: { codigo: error.codigo, mensaje: error.message, detalles: error.detalles },
    });
    return;
  }

  if (esErrorPostgres(error)) {
    if (error.code === '23505') {
      res.status(409).json({
        error: { codigo: 'REGISTRO_DUPLICADO', mensaje: 'Ya existe un registro con esos datos' },
      });
      return;
    }

    if (error.code === '23503') {
      res.status(400).json({
        error: { codigo: 'REFERENCIA_INVALIDA', mensaje: 'Alguno de los datos relacionados no existe' },
      });
      return;
    }

    if (error.code === '23514') {
      res.status(400).json({
        error: { codigo: 'REGLA_INCUMPLIDA', mensaje: 'Los datos no cumplen una regla del sistema' },
      });
      return;
    }
  }

  console.error('[api] error no controlado:', error);
  res.status(500).json({
    error: { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado, intenta nuevamente' },
  });
}
