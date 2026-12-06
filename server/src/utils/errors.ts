/**
 * Error controlado que se traduce directamente a una respuesta HTTP.
 *
 * Es la forma que tienen los servicios de cortar un flujo con un mensaje
 * pensado para la persona que usa el sistema, sin armar respuestas HTTP ellos
 * mismos. `manejarErrores` lo convierte en
 * `{ error: { codigo, mensaje, detalles? } }` con el status indicado.
 *
 * `codigo` es un identificador estable para el cliente (por ejemplo
 * `STOCK_INSUFICIENTE`); `mensaje` es el texto que se puede mostrar tal cual y
 * `detalles` es información extra opcional (campos inválidos, disponibles).
 */
export class ApiError extends Error {
  readonly status: number;
  readonly codigo: string;
  readonly detalles?: unknown;

  /**
   * Recibe: el status HTTP, el código estable, el mensaje para la persona y,
   * opcionalmente, detalles estructurados para el cliente.
   */
  constructor(status: number, codigo: string, mensaje: string, detalles?: unknown) {
    super(mensaje);
    this.name = 'ApiError';
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}
