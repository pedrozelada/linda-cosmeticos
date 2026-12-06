/**
 * Punto de entrada de la API. Es el único archivo que escucha en un puerto.
 *
 * Secuencia de arranque: verificar PostgreSQL → crear la app → escuchar en
 * `API_PORT` → registrar el apagado ordenado para SIGINT (Ctrl+C) y SIGTERM
 * (contenedores y gestores de procesos).
 */
import { crearApp } from './app.ts';
import { env } from './config/env.ts';
import { pool, verificarConexion } from './db/pool.ts';

/**
 * Levanta la API y deja el proceso vivo hasta que lo detengan.
 *
 * Si la base no responde se termina con código 1: es preferible fallar al
 * arrancar y verlo en la consola antes que quedar como un servidor "arriba"
 * que falla en cada petición.
 *
 * Devuelve: nada; mantiene el proceso escuchando.
 */
async function iniciar(): Promise<void> {
  try {
    await verificarConexion();
    console.log('[api] conexión a PostgreSQL verificada');
  } catch (error) {
    console.error(`[api] no se pudo conectar a la base: ${(error as Error).message}`);
    process.exit(1);
  }

  const app = crearApp();

  const servidor = app.listen(env.puerto, () => {
    console.log(`[api] escuchando en http://localhost:${env.puerto}`);
  });

  // Primero deja de aceptar conexiones (`servidor.close` espera a que terminen
  // las peticiones en curso) y recién después cierra el pool, para no cortar
  // una consulta a mitad de camino.
  const cerrar = (senal: string) => {
    console.log(`[api] ${senal}: cerrando servidor`);
    servidor.close(() => {
      void pool.end().then(() => process.exit(0));
    });
  };

  process.on('SIGINT', () => cerrar('SIGINT'));
  process.on('SIGTERM', () => cerrar('SIGTERM'));
}

void iniciar();
