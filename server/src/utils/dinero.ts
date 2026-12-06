/**
 * Redondeo monetario a dos decimales.
 *
 * Recibe: cualquier número (precio, subtotal, total, vuelto).
 * Devuelve: el valor redondeado a dos decimales.
 *
 * Se suma `Number.EPSILON` antes de multiplicar porque en coma flotante
 * `1.005 * 100` da `100.49999999999999`: sin ese ajuste, un total legítimo se
 * redondearía hacia abajo. Los importes se guardan en `numeric` y se leen como
 * `float8`, por eso el redondeo se aplica en el servidor y no en el cliente.
 */
export function redondear(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}
