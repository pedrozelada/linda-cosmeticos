/**
 * Tipos compartidos con la API: reflejan las respuestas del backend para que
 * las páginas trabajen con datos tipados.
 *
 * No generan código ni se validan en tiempo de ejecución: son un contrato
 * escrito a mano. Si el backend cambia un campo, el compilador avisa en las
 * páginas que lo usan, pero la API no se consulta para verificarlo.
 *
 * Los DTO de productos, clientes y usuarios vienen en camelCase (el servicio
 * los convierte); los listados de inventario, kardex y reportes conservan
 * snake_case porque el backend devuelve las filas de la vista tal cual.
 */
/** Módulos del sistema (mismas claves que `rol_permiso`). */
export type Modulo =
  | 'dashboard'
  | 'productos'
  | 'inventario'
  | 'compras'
  | 'ventas'
  | 'devoluciones'
  | 'reportes'
  | 'usuarios';

/** Acciones de la matriz de permisos. */
export type Accion = 'ver' | 'crear' | 'editar' | 'eliminar';

/** Permisos del usuario por módulo y acción. */
export type Permisos = Record<Modulo, Record<Accion, boolean>>;

/** Sesión que devuelven `/auth/me` y `/auth/login`. */
export interface UsuarioSesion {
  id: number;
  nombre: string;
  usuario: string;
  rol: { id: number; codigo: string; nombre: string };
  permisos: Permisos;
}

/**
 * Envoltura estándar de los listados paginados.
 * `meta` trae el total sin filtrar por página, que es lo que necesita el
 * paginador para calcular cuántas páginas hay.
 */
export interface Paginado<T> {
  datos: T[];
  meta: { pagina: number; limite: number; total: number; totalPaginas: number };
}

/** Resumen valorizado del inventario (panel y reportes). */
export interface ResumenInventario {
  resumen: {
    productos: number;
    unidades: number;
    valor_costo: number;
    valor_venta: number;
    bajo_stock: number;
    por_vencer: number;
  };
  porCategoria: Array<{ categoria: string; productos: number; unidades: number; valor_venta: number }>;
}

/** Una fila del reporte de ventas agrupadas por día. */
export interface VentasDelDia {
  dia: string;
  cantidad_ventas: number;
  total: number;
  ticket_promedio: number;
}

/** Producto con su categoría, proveedor e inventario. */
export interface Producto {
  id: number;
  codigo: string;
  nombre: string;
  marca: string;
  descripcion: string | null;
  categoria: { id: number; nombre: string };
  proveedor: { id: number; nombre: string } | null;
  precioCompra: number;
  precioVenta: number;
  fechaVencimiento: string | null;
  activo: boolean;
  creadoEn: string;
  inventario: {
    stockActual: number;
    stockMinimo: number;
    ubicacion: string | null;
    bajoStock: boolean;
  };
}

/** Categoría con su cantidad de productos. */
export interface Categoria {
  id: number;
  nombre: string;
  descripcion: string | null;
  productos: number;
}

/** Proveedor con su cantidad de productos. */
export interface Proveedor {
  id: number;
  nombreEmpresa: string;
  nit: string;
  telefono: string | null;
  email: string | null;
  productos: number;
}

/** Fila del listado de existencias. */
export interface ItemInventario {
  producto_id: number;
  codigo: string;
  nombre: string;
  marca: string;
  categoria: string;
  stock_actual: number;
  stock_minimo: number;
  ubicacion: string | null;
  precio_venta: number;
  fecha_vencimiento: string | null;
  proveedor: string | null;
  bajo_stock: boolean;
}

/** Movimiento del kardex con su saldo y usuario. */
export interface MovimientoKardex {
  id: number;
  fecha: string;
  tipo: 'entrada' | 'salida' | 'ajuste' | 'devolucion_entrada' | 'devolucion_salida';
  cantidad: number;
  saldo: number | null;
  origen: string;
  referencia_id: number | null;
  observacion: string | null;
  producto_id: number;
  codigo: string;
  producto: string;
  usuario: string;
}

/** Cliente usado en ventas. */
export interface Cliente {
  id: number;
  nit: string;
  nombre: string;
  apellido: string;
  direccion: string | null;
  telefono: string | null;
  activo: boolean;
}

/** Línea de detalle de una venta. */
export interface LineaVenta {
  id: number;
  producto_id: number;
  codigo: string;
  producto: string;
  marca: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

/** Fila del historial de ventas. */
export interface VentaResumen {
  id: number;
  numero: number;
  fecha: string;
  modalidad: 'mostrador' | 'linea';
  estado: 'registrada' | 'anulada';
  cliente: string | null;
  total: number;
  monto_pagado: number;
  cambio: number;
  vendedor: string;
  factura_numero: number | null;
  factura_estado: string | null;
  items: number;
}

/** Venta completa con sus líneas y datos de factura. */
export interface VentaDetalle extends Omit<VentaResumen, 'items'> {
  cliente_id: number | null;
  nit: string | null;
  factura_id: number | null;
  factura_nit: string | null;
  factura_razon_social: string | null;
  items: LineaVenta[];
}

/** Línea de detalle de una compra. */
export interface LineaCompra {
  id: number;
  producto_id: number;
  codigo: string;
  producto: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

/** Fila del historial de compras. */
export interface CompraResumen {
  id: number;
  numero: number;
  fecha: string;
  proveedor: string;
  estado: 'pendiente' | 'aprobada' | 'registrada' | 'anulada';
  total: number;
  items: number;
  solicitado_por: string;
  aprobado_por: string | null;
  fecha_aprobacion: string | null;
  fecha_recepcion: string | null;
}

/** Compra completa con sus líneas y observación. */
export interface CompraDetalle extends Omit<CompraResumen, 'items'> {
  proveedor_id: number;
  observacion: string | null;
  items: LineaCompra[];
}

/** Devolución con la venta, el producto y los usuarios intervinientes. */
export interface Devolucion {
  id: number;
  numero: number;
  fecha: string;
  estado: 'pendiente' | 'evaluada' | 'autorizada' | 'rechazada' | 'no_procede' | 'completada';
  motivo: string;
  cantidad: number;
  tipo_operacion: 'reembolso' | 'cambio' | null;
  cantidad_nueva: number | null;
  resultado_evaluacion: string | null;
  motivo_rechazo: string | null;
  monto_reembolso: number | null;
  comprobante: string | null;
  venta_id: number;
  venta_numero: number;
  cliente: string | null;
  nit: string | null;
  producto_id: number;
  codigo: string;
  producto: string;
  producto_nuevo_id: number | null;
  producto_nuevo: string | null;
  detalle_venta_id: number;
  precio_unitario: number;
  solicitado_por: string;
  evaluado_por: string | null;
  autorizado_por: string | null;
}

/** Cuenta de usuario con su rol. */
export interface Usuario {
  id: number;
  nombre: string;
  usuario: string;
  email: string | null;
  telefono: string | null;
  estado: 'activo' | 'inactivo';
  fechaDesactivacion: string | null;
  motivoDesactivacion: string | null;
  rol: { id: number; codigo: string; nombre: string };
}

/** Rol del sistema. */
export interface Rol {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
}

/** Parámetro configurable del sistema. */
export interface Parametro {
  clave: string;
  valor: string;
  descripcion: string | null;
}

/** Totales y conteos por estado del reporte de compras. */
export interface ResumenCompras {
  cantidad: number;
  total: number;
  pendientes: number;
  aprobadas: number;
  registradas: number;
  anuladas: number;
}

/** Fila del reporte de compras. */
export interface CompraReporte {
  id: number;
  numero: number;
  fecha: string;
  proveedor: string;
  estado: string;
  total: number;
  items: number;
  fecha_recepcion: string | null;
}

/** Fila del ranking de productos más vendidos. */
export interface ProductoMasVendido {
  producto_id: number;
  codigo: string;
  nombre: string;
  marca: string;
  categoria: string;
  cantidad_vendida: number;
  monto_total: number;
}

/** Fila de la alerta de bajo stock. */
export interface ProductoBajoStock {
  producto_id: number;
  codigo: string;
  nombre: string;
  marca: string;
  categoria: string;
  stock_actual: number;
  stock_minimo: number;
  faltante: number;
  proveedor: string | null;
}
