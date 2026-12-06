import pg from 'pg';
import { env } from '../config/env.ts';

/**
 * Acceso a PostgreSQL. Todo el backend pasa por estas cuatro funciones: no hay
 * consultas sueltas contra `pg` fuera de este archivo y de las transacciones
 * que reciben el cliente.
 *
 * El pool es único por proceso y `server.ts` lo cierra al apagar.
 */

/**
 * Pool de conexiones de la API (Supabase, pooler de sesión).
 *
 * `max: 10` acota las conexiones simultáneas para no agotar el límite del
 * pooler; los timeouts evitan que una petición quede colgada si la base no
 * responde. La API entra con el rol `postgres`: los permisos por rol del
 * sistema se aplican en Express, no en la base.
 */
export const pool = new pg.Pool({
  connectionString: env.databaseUrl,
  ssl: { rejectUnauthorized: false },
  max: 10,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});

/**
 * Ejecuta una consulta y devuelve todas sus filas.
 *
 * Recibe: el SQL (siempre con placeholders `$1`, `$2`…) y el arreglo de
 * parámetros en el mismo orden.
 * Devuelve: las filas ya tipadas con `T` (por defecto un objeto genérico).
 * Los errores de PostgreSQL suben tal cual para que `manejarErrores` los
 * traduzca a un código HTTP.
 */
export async function consultar<T = Record<string, unknown>>(
  sql: string,
  parametros: unknown[] = []
): Promise<T[]> {
  const resultado = await pool.query(sql, parametros);
  return resultado.rows as T[];
}

/**
 * Igual que `consultar`, pero devuelve solo la primera fila.
 *
 * Recibe: el SQL y sus parámetros.
 * Devuelve: la primera fila tipada, o `undefined` si la consulta no trajo
 * nada. Es el atajo para buscar por id y para los `insert ... returning`.
 */
export async function consultarUno<T = Record<string, unknown>>(
  sql: string,
  parametros: unknown[] = []
): Promise<T | undefined> {
  const filas = await consultar<T>(sql, parametros);
  return filas[0];
}

/**
 * Ejecuta un bloque de operaciones como una sola transacción.
 *
 * Recibe: `accion`, una función que recibe el cliente de la transacción y hace
 * las consultas con `cliente.query` (no con `consultar`, que usa otra conexión
 * del pool y quedaría fuera de la transacción).
 * Devuelve: lo que devuelva `accion`.
 * Si `accion` lanza, se hace `rollback` y el error se propaga: nada de lo
 * escrito queda a medias. El cliente se libera siempre en el `finally`.
 */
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

/**
 * Comprobación de arranque: falla si la base no responde.
 *
 * Hace la consulta más barata posible (`select 1`) para validar credenciales,
 * red y disponibilidad antes de abrir el puerto. Devuelve nada y lanza el
 * error de conexión si algo falla.
 */
export async function verificarConexion(): Promise<void> {
  await pool.query('select 1');
}
