const formatoDinero = new Intl.NumberFormat('es-BO', {
  style: 'currency',
  currency: 'BOB',
  minimumFractionDigits: 2,
});

const formatoNumero = new Intl.NumberFormat('es-BO');

const formatoFechaCorta = new Intl.DateTimeFormat('es-BO', { day: '2-digit', month: 'short' });
const formatoFechaLarga = new Intl.DateTimeFormat('es-BO', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export const bs = (valor: number) => formatoDinero.format(valor);
export const numero = (valor: number) => formatoNumero.format(valor);

/** Convierte 'YYYY-MM-DD' en un Date local (sin desfase de zona horaria). */
export function aFecha(iso: string): Date {
  return new Date(`${iso.slice(0, 10)}T00:00:00`);
}

export const fechaCorta = (iso: string) => formatoFechaCorta.format(aFecha(iso));
export const fechaLarga = (valor: Date) => formatoFechaLarga.format(valor);

const formatoFechaHora = new Intl.DateTimeFormat('es-BO', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export const fechaHora = (iso: string) => formatoFechaHora.format(new Date(iso));

export function isoHaceDias(dias: number): string {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return fecha.toISOString().slice(0, 10);
}
