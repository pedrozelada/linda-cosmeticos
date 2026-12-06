/**
 * Aplica la base de datos de Linda Cosméticos en Supabase.
 *
 *   npm run db:apply    → 01_schema.sql, 02_views.sql, 03_seed.sql
 *   npm run db:reset    → además 04_reset.sql al inicio (borra todo)
 *
 * Con DATABASE_URL todo se ejecuta en una sola transacción: si un archivo
 * falla, la base queda como estaba.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, conectar } from './db-conexion.mjs';

const DIRECTORIO = join(ROOT, 'database');
const PASOS = ['01_schema.sql', '02_views.sql', '03_seed.sql'];

const TABLAS = [
  'rol', 'rol_permiso', 'usuario', 'cliente', 'proveedor', 'categoria', 'producto',
  'inventario', 'compra', 'detalle_compra', 'venta', 'detalle_venta', 'factura',
  'devolucion', 'movimiento_inventario', 'parametro',
];

/** Imprime el conteo de filas por tabla y el resumen de las vistas. */
async function verificar(consultar) {
  const conteos = await consultar(
    TABLAS.map((tabla) => `select '${tabla}' as tabla, count(*)::int as filas from ${tabla}`).join(
      ' union all '
    )
  );

  console.log('\nFilas por tabla');
  for (const fila of conteos) {
    console.log(`  ${String(fila.tabla).padEnd(22)} ${String(fila.filas).padStart(5)}`);
  }

  const [resumen] = await consultar(`
    select (select count(*) from v_inventario_general)::int     as productos,
           (select count(*) from v_productos_bajo_stock)::int   as bajo_stock,
           (select count(*) from v_productos_por_vencer)::int   as por_vencer,
           (select coalesce(sum(total), 0) from venta where estado = 'registrada') as vendido`);

  console.log('\nVistas de reporte');
  console.log(`  productos activos        ${resumen.productos}`);
  console.log(`  productos con bajo stock ${resumen.bajo_stock}`);
  console.log(`  productos por vencer     ${resumen.por_vencer}`);
  console.log(`  total vendido (Bs)       ${resumen.vendido}`);
}

/** Aplica los archivos SQL (con --reset opcional) y verifica el resultado. */
async function principal() {
  const { consultar, cerrar, modo, transaccional } = await conectar();
  const reiniciar = process.argv.includes('--reset');
  const archivos = reiniciar ? ['04_reset.sql', ...PASOS] : PASOS;

  console.log(`Base de datos · ${modo}`);
  if (reiniciar) console.log('Modo --reset: se elimina el modelo actual antes de crearlo');

  try {
    if (transaccional) await consultar('begin');

    for (const archivo of archivos) {
      process.stdout.write(`  → ${archivo} ... `);
      await consultar(readFileSync(join(DIRECTORIO, archivo), 'utf8'));
      console.log('ok');
    }

    if (transaccional) await consultar('commit');
    await verificar(consultar);
  } catch (error) {
    if (transaccional) await consultar('rollback').catch(() => {});
    throw error;
  } finally {
    await cerrar();
  }
}

principal().catch((error) => {
  console.error(`\nError: ${error.message}`);
  process.exit(1);
});
