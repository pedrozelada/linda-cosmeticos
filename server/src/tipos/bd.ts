/**
 * Espejo en TypeScript de los enums de `database/01_schema.sql`.
 *
 * Se escriben a mano para que el compilador avise si un servicio usa un estado
 * que no existe en la base. Al cambiar un enum en el SQL hay que actualizar el
 * tipo correspondiente acá.
 */
/** Tipo de movimiento del kardex: entradas, salidas y las dos caras de una devolución. */
export type movimiento_tipo = 'entrada' | 'salida' | 'ajuste' | 'devolucion_entrada' | 'devolucion_salida';

/** Documento o proceso que originó el movimiento (`inicial` es el stock de alta). */
export type movimiento_origen = 'compra' | 'venta' | 'devolucion' | 'ajuste' | 'inicial' | 'ingreso';

/** Estados del ciclo de vida de una compra. */
export type compra_estado = 'pendiente' | 'aprobada' | 'registrada' | 'anulada';

/** Canal por el que se hizo la venta. */
export type venta_modalidad = 'mostrador' | 'linea';

/** Estados de una venta. */
export type venta_estado = 'registrada' | 'anulada';

/** Estados del ciclo de vida de una devolución. */
export type devolucion_estado =
  | 'pendiente'
  | 'evaluada'
  | 'autorizada'
  | 'rechazada'
  | 'no_procede'
  | 'completada';

/** Resultado autorizado de la devolución. */
export type devolucion_tipo = 'reembolso' | 'cambio';
