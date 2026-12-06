/**
 * Formatos de presentación: moneda en bolivianos, números y fechas con la
 * configuración regional es-BO.
 *
 * Los formateadores de `Intl` se crean una sola vez, al cargar el módulo: son
 * costosos de construir y las pantallas los usan en cada fila.
 */
/** Formato de moneda BOB (`Bs 1.234,56`). */
const formatoDinero = new Intl.NumberFormat('es-BO', {
  style: 'currency',
  currency: 'BOB',
  minimumFractionDigits: 2,
});

/** Formato de números con separador de miles. */
const formatoNumero = new Intl.NumberFormat('es-BO');

/** Fecha corta para listados (`15-nov`). */
const formatoFechaCorta = new Intl.DateTimeFormat('es-BO', { day: '2-digit', month: 'short' });
/** Fecha larga con día de la semana, para cabeceras. */
const formatoFechaLarga = new Intl.DateTimeFormat('es-BO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/**
 * Moneda y número listos para mostrar.
 *
 * Reciben: el valor numérico que devuelve la API (importes ya redondeados).
 * Devuelven: el texto formateado, por ejemplo `Bs 1.234,56` o `1.234`.
 */
export const bs = (valor: number) => formatoDinero.format(valor);
export const numero = (valor: number) => formatoNumero.format(valor);

/**
 * Convierte `YYYY-MM-DD` en un `Date` local.
 *
 * Recibe: la fecha en texto que devuelve la API.
 * Devuelve: un `Date` a medianoche local.
 * Se agrega `T00:00:00` a propósito: `new Date('2026-11-15')` se interpreta
 * como UTC y en Bolivia (UTC−4) mostraría el día anterior.
 */
export function aFecha(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00`);
}

/**
 * Atajos de fecha corta (`15-nov`) y larga (`sábado, 15 de noviembre de 2026`).
 * La corta recibe el texto de la API; la larga, un `Date` ya construido.
 */
export const fechaCorta = (iso: string) => formatoFechaCorta.format(aFecha(iso));
export const fechaLarga = (valor: Date) => formatoFechaLarga.format(valor);

/** Fecha y hora para comprobantes (`15/11/2026, 14:30`). */
const formatoFechaHora = new Intl.DateTimeFormat('es-BO', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/**
 * Fecha y hora a partir de un ISO del backend.
 *
 * Recibe: el `timestamptz` serializado (con hora y zona), a diferencia de
 * `fechaCorta`, que espera solo el día. Devuelve el texto ya formateado.
 */
export const fechaHora = (iso: string) => formatoFechaHora.format(new Date(iso));

/**
 * Fecha de hace N días en formato `AAAA-MM-DD`.
 *
 * Recibe: la cantidad de días hacia atrás.
 * Devuelve: la fecha en texto, que es el formato que aceptan los filtros de
 * la API. Se usa para los rangos por defecto de reportes y del panel.
 */
export function isoHaceDias(dias: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return fecha.toISOString().slice(0, 10);
}
