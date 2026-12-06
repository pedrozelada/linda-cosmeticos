/**
 * Genera un respaldo lógico de Linda Cosméticos:
 *
 *   npm run db:backup
 *
 * El archivo resultante (database/backup/linda_cosmeticos_AAAA-MM-DD.sql)
 * contiene la estructura (01 + 02) y todos los datos como INSERT, así que
 * se puede restaurar por sí solo. No necesita `pg_dump`.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, conectar } from './db-conexion.mjs';

const DIRECTORIO = join(ROOT, 'database');
const SALIDA = join(DIRECTORIO, 'backup');

// Orden que respeta las claves foráneas.
const TABLAS = [
  { tabla: 'parametro', orden: 'clave' },
  { tabla: 'rol', orden: 'id' },
  { tabla: 'rol_permiso', orden: 'id' },
  { tabla: 'usuario', orden: 'id' },
  { tabla: 'cliente', orden: 'id' },
  { tabla: 'proveedor', orden: 'id' },
  { tabla: 'categoria', orden: 'id' },
  { tabla: 'producto', orden: 'id' },
  { tabla: 'inventario', orden: 'id' },
  { tabla: 'compra', orden: 'id' },
  { tabla: 'detalle_compra', orden: 'id' },
  { tabla: 'venta', orden: 'id' },
  { tabla: 'detalle_venta', orden: 'id' },
  { tabla: 'factura', orden: 'id' },
  { tabla: 'devolucion', orden: 'id' },
  { tabla: 'movimiento_inventario', orden: 'id' },
  { tabla: 'reporte', orden: 'id' },
];

const SECUENCIAS = TABLAS.filter(({ tabla }) => tabla !== 'parametro').map(({ tabla }) => tabla);

/** Convierte un valor de la base a un literal SQL seguro (comillas escapadas). */
function literal(valor) {
  if (valor === null || valor === undefined) return 'null';
  if (typeof valor === 'boolean') return valor ? 'true' : 'false';
  const texto = valor instanceof Date ? valor.toISOString() : String(valor);
  return `'${texto.replace(/'/g, "''")}'`;
}

/** Recorre las tablas en orden de claves foráneas y escribe el respaldo. */
async function principal() {
  const { consultar, cerrar, modo } = await conectar();

  try {
    const lineas = [];
    let totalFilas = 0;

    for (const { tabla, orden } of TABLAS) {
      const columnas = (
        await consultar(
          `select column_name from information_schema.columns
            where table_schema = 'public' and table_name = '${tabla}'
            order by ordinal_position`
        )
      ).map((columna) => columna.column_name);

      const filas = await consultar(`select * from ${tabla} order by ${orden}`);
      if (filas.length === 0) {
        lineas.push(`-- ${tabla}: sin registros`, '');
        continue;
      }

      lineas.push(`-- ${tabla} (${filas.length} filas)`);
      for (const fila of filas) {
        const valores = columnas.map((columna) => literal(fila[columna])).join(', ');
        lineas.push(`insert into ${tabla} (${columnas.join(', ')}) values (${valores});`);
      }
      lineas.push('');
      totalFilas += filas.length;
    }

    lineas.push('-- Sincronizar secuencias con los datos restaurados');
    for (const tabla of SECUENCIAS) {
      lineas.push(
        `select setval(pg_get_serial_sequence('${tabla}', 'id'), coalesce((select max(id) from ${tabla}), 1));`
      );
    }
    for (const [secuencia, tabla] of [
      ['compra_numero_seq', 'compra'],
      ['venta_numero_seq', 'venta'],
      ['factura_numero_seq', 'factura'],
      ['devolucion_numero_seq', 'devolucion'],
    ]) {
      lineas.push(
        `select setval('${secuencia}', coalesce((select max(numero) from ${tabla}), 1000));`
      );
    }

    const fecha = new Date().toISOString().slice(0, 10);
    const contenido = [
      '-- ============================================================',
      '-- Linda Cosméticos — respaldo lógico de la base de datos',
      `-- Generado: ${new Date().toISOString()}`,
      `-- Origen:   ${modo}`,
      '--',
      '-- Contiene la estructura (01 + 02) y todos los datos.',
      '-- Restaurar: ejecutar 04_reset.sql y luego este archivo completo.',
      '-- ============================================================',
      '',
      '-- ==================== ESTRUCTURA ====================',
      readFileSync(join(DIRECTORIO, '01_schema.sql'), 'utf8'),
      readFileSync(join(DIRECTORIO, '02_views.sql'), 'utf8'),
      '',
      '-- ====================== DATOS =======================',
      'set search_path = public, extensions;',
      '',
      ...lineas,
    ].join('\n');

    mkdirSync(SALIDA, { recursive: true });
    const archivo = join(SALIDA, `linda_cosmeticos_${fecha}.sql`);
    writeFileSync(archivo, contenido, 'utf8');

    const kb = (statSync(archivo).size / 1024).toFixed(0);
    console.log(`Respaldo generado: ${archivo}`);
    console.log(`  ${totalFilas} filas · ${kb} KB · origen: ${modo}`);
  } finally {
    await cerrar();
  }
}

principal().catch((error) => {
  console.error(`\nError: ${error.message}`);
  process.exit(1);
});
