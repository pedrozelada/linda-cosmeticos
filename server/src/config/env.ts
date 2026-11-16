/**
 * Configuración del servidor, validada al arrancar.
 * Las variables se leen del .env de la raíz del proyecto (el mismo que
 * usan los scripts de base de datos) sin sobrescribir el entorno.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const archivoEnv = fileURLToPath(new URL('../../../.env', import.meta.url));

if (existsSync(archivoEnv)) {
  for (const linea of readFileSync(archivoEnv, 'utf8').split(/\r?\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith('#')) continue;

    const partes = limpia.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!partes) continue;

    // Un valor vacío en el entorno se considera ausente y se toma del .env.
    if (process.env[partes[1]] === undefined || process.env[partes[1]] === '') {
      process.env[partes[1]] = partes[2].trim().replace(/^["'](.*)["']$/, '$1');
    }
  }
}

const enteroPositivo = (porDefecto: number) =>
  z.preprocess(
    (valor) => (valor === '' || valor === undefined || valor === null ? undefined : valor),
    z.coerce.number().int().positive().max(65535).default(porDefecto)
  );

const esquema = z.object({
  // Nombre propio para no chocar con el PORT que inyectan otras herramientas.
  API_PORT: enteroPositivo(4000),
  DATABASE_URL: z.string().min(1, 'falta DATABASE_URL en .env'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  CORS_ORIGIN: z.string().default('http://localhost:5173,http://localhost:4173'),
  NODE_ENV: z.string().default('development'),
});

const configuracion = esquema.safeParse(process.env);

if (!configuracion.success) {
  const detalle = configuracion.error.issues.map((problema) => ` · ${problema.path.join('.')}: ${problema.message}`);
  console.error(`Configuración inválida:\n${detalle.join('\n')}`);
  process.exit(1);
}

const datos = configuracion.data;

export const env = {
  puerto: datos.API_PORT,
  databaseUrl: datos.DATABASE_URL,
  jwtSecret: datos.JWT_SECRET,
  jwtDuracionSegundos: 8 * 60 * 60,
  corsOrigenes: datos.CORS_ORIGIN.split(',').map((origen) => origen.trim()).filter(Boolean),
  produccion: datos.NODE_ENV === 'production',
};
