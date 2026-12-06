/**
 * Construye la parte `set` de un UPDATE a partir de los campos definidos.
 *
 * Recibe: un objeto `columna → valor`. Los campos en `undefined` se omiten, lo
 * que permite enviar solo lo que cambió; `null` sí se incluye (sirve para
 * vaciar una columna opcional).
 *
 * Devuelve: `{ asignaciones, parametros }`, donde `asignaciones` son fragmentos
 * `columna = $n` y `parametros` los valores en ese mismo orden. El llamador
 * agrega el id al final y arma el `where`.
 *
 * Se usa para no concatenar valores en el SQL: todo viaja parametrizado.
 */
export function construirActualizacion(campos: Record<string, unknown>): {
  asignaciones: string[];
  parametros: unknown[];
} {
  const asignaciones: string[] = [];
  const parametros: unknown[] = [];

  for (const [columna, valor] of Object.entries(campos)) {
    if (valor === undefined) continue;

    parametros.push(valor);
    asignaciones.push(`${columna} = $${parametros.length}`);
  }

  return { asignaciones, parametros };
}
