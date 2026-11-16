/** Valores de los enums definidos en database/01_schema.sql. */
export type movimiento_tipo = 'entrada' | 'salida' | 'ajuste' | 'devolucion_entrada' | 'devolucion_salida';

export type movimiento_origen = 'compra' | 'venta' | 'devolucion' | 'ajuste' | 'inicial' | 'ingreso';

export type compra_estado = 'pendiente' | 'aprobada' | 'registrada' | 'anulada';

export type venta_modalidad = 'mostrador' | 'linea';

export type venta_estado = 'registrada' | 'anulada';

export type devolucion_estado =
  | 'pendiente'
  | 'evaluada'
  | 'autorizada'
  | 'rechazada'
  | 'no_procede'
  | 'completada';

export type devolucion_tipo = 'reembolso' | 'cambio';
