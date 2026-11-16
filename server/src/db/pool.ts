import pg from 'pg';
import { env } from '../config/env.ts';

/**
 * Conexión de la API a PostgreSQL (Supabase, pooler de sesión).
 * La API entra con el rol postgres: los permisos se aplican en Express.
 */
export const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  ssl: { rejectUnauthorized: false },
  max: 10,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});

export async function consultar<T = Record<string, unknown>>(
  sql: string,
  parametros: unknown[] = []
): Promise<T[]> {
  const resultado = await pool.query(sql, parametros);
  return resultado.rows as T[];
}

export async function consultarUno<T = Record<string, unknown>>(
  sql: string,
  parametros: unknown[] = []
): Promise<T | undefined> {
  const filas = await consultar<T>(sql, parametros);
  return filas[0];
}

/** Ejecuta varias operaciones en una sola transacción. */
export async function transaccion<T>(accion: (cliente: pg.PoolClient) => Promise<T>): Promise<T> {
  const cliente = await pool.connect();

  try {
    await cliente.query('begin');
    const resultado = await accion(cliente);
    await cliente.query('commit');
    return resultado;
  } catch (error) {
    await cliente.query('rollback').catch(() => undefined);
    throw error;
  } finally {
    cliente.release();
  }
}

export async function verificarConexion(): Promise<void> {
  await pool.query('select 1');
}
