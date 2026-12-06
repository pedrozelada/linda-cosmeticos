/**
 * Conexión a la base de datos de Linda Cosméticos.
 *
 * Se resuelve en dos modos, en este orden:
 *   1. DATABASE_URL  → conexión directa con `pg` (pooler de Supabase).
 *   2. SUPABASE_ACCESS_TOKEN → Management API (no necesita la contraseña
 *      de la base). Si no está en .env, se lee de .agents/mcp.json.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const REF_POR_DEFECTO = 'xnaxkqjwrcdzndzrtcvn';

/** Carga .env sin sobrescribir variables ya definidas en el entorno. */
export function cargarEnv() {
  const ruta = join(ROOT, '.env');
  if (!existsSync(ruta)) return;

  for (const linea of readFileSync(ruta, 'utf8').split(/\r?\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith('#')) continue;

    const partes = limpia.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!partes) continue;

    const valor = partes[2].trim().replace(/^["'](.*)["']$/, '$1');
    if ((process.env[partes[1]] === undefined || process.env[partes[1]] === '') && valor !== '') {
      process.env[partes[1]] = valor;
    }
  }
}

/** Lee el access token de Supabase desde .agents/mcp.json (config del servidor MCP). */
function tokenDeAgentes() {
  const ruta = join(ROOT, '.agents', 'mcp.json');
  if (!existsSync(ruta)) return null;

  try {
    const config = JSON.parse(readFileSync(ruta, 'utf8'));
    const args = config?.mcpServers?.supabase?.args ?? [];
    const indice = args.indexOf('--access-token');
    return indice >= 0 ? args[indice + 1] : null;
  } catch {
    return null;
  }
}

/** Conexión directa con `pg` usando DATABASE_URL (pooler de sesión). */
async function conectarPg() {
  const cadena = process.env.DATABASE_URL;

  // La conexión directa de Supabase (db.<ref>.supabase.co) solo resuelve por IPv6
  // y deja los scripts esperando: hay que usar el pooler de sesión.
  if (/@db\.[a-z0-9]+\.supabase\.co/i.test(cadena)) {
    throw new Error(
      'DATABASE_URL usa la conexión directa de Supabase (db.<ref>.supabase.co), que solo funciona por IPv6.\n' +
        '  Usa la cadena del "Session pooler":\n' +
        '  postgresql://postgres.<ref>:CLAVE@aws-0-<region>.pooler.supabase.com:5432/postgres'
    );
  }

  const paquete = await import('pg');
  const Cliente = (paquete.default ?? paquete).Client;
  const cliente = new Cliente({
    connectionString: cadena,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10000,
    statement_timeout: 120000,
  });

  try {
    await cliente.connect();
  } catch (error) {
    throw new Error(
      `No se pudo conectar a la base (${error.code ?? error.message}).\n` +
        '  Revisa DATABASE_URL: debe ser el "Session pooler" con el usuario postgres.<ref> y el puerto 5432.'
    );
  }

  return {
    modo: 'conexión directa (DATABASE_URL)',
    transaccional: true,
    consultar: async (sql) => (await cliente.query(sql)).rows,
    cerrar: () => cliente.end(),
  };
}

/** Conexión por la Management API de Supabase con un access token. */
function conectarApi() {
  const token = process.env.SUPABASE_ACCESS_TOKEN || tokenDeAgentes();
  if (!token) {
    throw new Error(
      'No hay conexión a la base.\n' +
        '  · Agrega DATABASE_URL en .env (Supabase → Project Settings → Database → Session pooler), o\n' +
        '  · agrega SUPABASE_ACCESS_TOKEN en .env (https://supabase.com/dashboard/account/tokens).'
    );
  }

  const ref = process.env.SUPABASE_PROJECT_REF || REF_POR_DEFECTO;

  return {
    modo: `Management API (proyecto ${ref})`,
    transaccional: false,
    consultar: async (sql) => {
      const respuesta = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: sql }),
      });
      const texto = await respuesta.text();

      if (!respuesta.ok) {
        throw new Error(`Management API ${respuesta.status}: ${texto.slice(0, 500)}`);
      }
      try {
        return JSON.parse(texto);
      } catch {
        return [];
      }
    },
    cerrar: async () => {},
  };
}

/** Elige el modo de conexión según las variables disponibles. */
export async function conectar() {
  cargarEnv();
  return process.env.DATABASE_URL ? conectarPg() : conectarApi();
}
