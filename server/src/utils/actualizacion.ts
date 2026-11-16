/**
 * Construye la parte `set` de un UPDATE a partir de los campos definidos.
 * Devuelve las asignaciones parametrizadas y los valores en orden.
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
