import type { NextFunction, Request, Response } from 'express';
import { ApiError } from '../utils/errors.ts';

interface ErrorPostgres {
  code?: string;
  constraint?: string;
}

function esErrorPostgres(error: unknown): error is ErrorPostgres {
  return typeof error === 'object' && error !== null && 'code' in error;
}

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
