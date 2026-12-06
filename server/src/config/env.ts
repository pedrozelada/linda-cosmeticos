/**
 * Configuración del servidor, leída y validada una sola vez al arrancar.
 *
 * Las variables salen del `.env` de la raíz del proyecto (el mismo que usan
 * los scripts de base de datos). La precedencia es: entorno real primero y
 * `.env` como relleno, de modo que un valor exportado en la terminal o en el
 * host de despliegue siempre gana. Si falta algo obligatorio o tiene un
 * formato inválido, el proceso termina con código 1 y un detalle por consola:
 * así el resto del backend puede usar `env` sin comprobar nada.
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

/** Ruta del `.env` compartido que está en la raíz del proyecto. */
const archivoEnv = fileURLToPath(new URL('../../../.env', import.meta.url));

if (existsSync(archivoEnv)) {
  for (const linea of readFileSync(archivoEnv, 'utf8').split(/\r?\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith('#')) continue;

    const partes = limpia.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!partes) continue;

    // Un valor vacío en el entorno se considera ausente y se toma del .env;
    // las comillas simples o dobles que envuelven el valor se descartan.
    if (process.env[partes[1]] === undefined || process.env[partes[1]] === '') {
      process.env[partes[1]] = partes[2].trim().replace(/^["'](.*)["']$/, '$1');
    }
  }
}

/**
 * Esquema de un puerto o entero de configuración.
 *
 * Recibe: el número por defecto que se usa cuando la variable no está.
 * Devuelve: un esquema de zod que convierte el texto a entero, exige que sea
 * positivo y lo acota a 65535 (rango válido de puertos). Un valor vacío se
 * trata como ausente para no romper con `API_PORT=` en el `.env`.
 */
const enteroPositivo = (porDefecto: number) =>
  z.preprocess(
    (valor) => (valor === '' || valor === undefined || valor === null ? undefined : valor),
    z.coerce.number().int().positive().max(65535).default(porDefecto)
  );

/**
 * Variables de entorno que consume la API.
 *
 * `DATABASE_URL` y `JWT_SECRET` son obligatorias (el secreto exige 32
 * caracteres para que la firma no sea adivinable); el resto tiene valores por
 * defecto razonables para desarrollo local.
 */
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

/**
 * Configuración ya validada que consume el resto del backend.
 *
 * - `puerto`: puerto HTTP (`API_PORT`).
 * - `databaseUrl`: cadena de conexión a PostgreSQL.
 * - `jwtSecret`: clave con la que se firman y verifican los tokens.
 * - `jwtDuracionSegundos`: vida del token; coincide con el `maxAge` de la cookie.
 * - `corsOrigenes`: lista de orígenes permitidos, ya separada por comas.
 * - `produccion`: activa la cookie `secure` y otras decisiones de entorno.
 */
export const env = {
  puerto: datos.API_PORT,
  databaseUrl: datos.DATABASE_URL,
  jwtSecret: datos.JWT_SECRET,
  jwtDuracionSegundos: 8 * 60 * 60,
  corsOrigenes: datos.CORS_ORIGIN.split(',').map((origen) => origen.trim()).filter(Boolean),
  produccion: datos.NODE_ENV === 'production',
};
