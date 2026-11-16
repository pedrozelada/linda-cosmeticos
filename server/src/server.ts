import { crearApp } from './app.ts';
import { env } from './config/env.ts';
import { pool, verificarConexion } from './db/pool.ts';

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
