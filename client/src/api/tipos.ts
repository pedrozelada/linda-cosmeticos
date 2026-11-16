export type Modulo =
  | 'dashboard'
  | 'productos'
  | 'inventario'
  | 'compras'
  | 'ventas'
  | 'devoluciones'
  | 'reportes'
  | 'usuarios';

export type Accion = 'ver' | 'crear' | 'editar' | 'eliminar';

export type Permisos = Record<Modulo, Record<Accion, boolean>>;

export interface UsuarioSesion {
  id: number;
  nombre: string;
  usuario: string;
  rol: { id: number; codigo: string; nombre: string };
  permisos: Permisos;
}

export interface Paginado<T> {
  datos: T[];
  meta: { pagina: number; limite: number; total: number; totalPaginas: number };
}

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

export interface VentasDelDia {
  dia: string;
  cantidad_ventas: number;
  total: number;
  ticket_promedio: number;
}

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

export interface Categoria {
  id: number;
  nombre: string;
  descripcion: string | null;
  productos: number;
}

export interface Proveedor {
  id: number;
  nombreEmpresa: string;
  nit: string;
  telefono: string | null;
  email: string | null;
  productos: number;
}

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

export interface Cliente {
  id: number;
  nit: string;
  nombre: string;
  apellido: string;
  direccion: string | null;
  telefono: string | null;
  activo: boolean;
}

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

export interface VentaDetalle extends Omit<VentaResumen, 'items'> {
  cliente_id: number | null;
  nit: string | null;
  factura_id: number | null;
  factura_nit: string | null;
  factura_razon_social: string | null;
  items: LineaVenta[];
}

export interface LineaCompra {
  id: number;
  producto_id: number;
  codigo: string;
  producto: string;
  cantidad: number;
  precio_unitario: number;
  subtotal: number;
}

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

export interface CompraDetalle extends Omit<CompraResumen, 'items'> {
  proveedor_id: number;
  observacion: string | null;
  items: LineaCompra[];
}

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

export interface Rol {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
}

export interface Parametro {
  clave: string;
  valor: string;
  descripcion: string | null;
}

export interface ResumenCompras {
  cantidad: number;
  total: number;
  pendientes: number;
  aprobadas: number;
  registradas: number;
  anuladas: number;
}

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

export interface ProductoMasVendido {
  producto_id: number;
  codigo: string;
  nombre: string;
  marca: string;
  categoria: string;
  cantidad_vendida: number;
  monto_total: number;
}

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
