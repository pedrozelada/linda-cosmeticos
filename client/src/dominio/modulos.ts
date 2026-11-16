import type { Modulo } from '../api/tipos.ts';

export type NombreIcono =
  | 'panel'
  | 'productos'
  | 'inventario'
  | 'compras'
  | 'ventas'
  | 'devoluciones'
  | 'reportes'
  | 'usuarios'
  | 'salir'
  | 'alerta'
  | 'reloj'
  | 'dinero';

export interface DefinicionModulo {
  clave: Modulo;
  nombre: string;
  ruta: string;
  icono: NombreIcono;
  descripcion: string;
}

export const MODULOS: DefinicionModulo[] = [
  {
    clave: 'dashboard',
    nombre: 'Panel',
    ruta: '/panel',
    icono: 'panel',
    descripcion: 'Indicadores generales del negocio',
  },
  {
    clave: 'productos',
    nombre: 'Productos',
    ruta: '/productos',
    icono: 'productos',
    descripcion: 'Catálogo, categorías y proveedores',
  },
  {
    clave: 'inventario',
    nombre: 'Inventario',
    ruta: '/inventario',
    icono: 'inventario',
    descripcion: 'Existencias, kardex y alertas',
  },
  {
    clave: 'compras',
    nombre: 'Compras',
    ruta: '/compras',
    icono: 'compras',
    descripcion: 'Solicitudes, aprobación y recepción',
  },
  {
    clave: 'ventas',
    nombre: 'Ventas',
    ruta: '/ventas',
    icono: 'ventas',
    descripcion: 'Registro de ventas y facturación',
  },
  {
    clave: 'devoluciones',
    nombre: 'Devoluciones',
    ruta: '/devoluciones',
    icono: 'devoluciones',
    descripcion: 'Reembolsos y cambios de productos',
  },
  {
    clave: 'reportes',
    nombre: 'Reportes',
    ruta: '/reportes',
    icono: 'reportes',
    descripcion: 'Indicadores, rankings y configuración',
  },
  {
    clave: 'usuarios',
    nombre: 'Usuarios',
    ruta: '/usuarios',
    icono: 'usuarios',
    descripcion: 'Cuentas, roles y permisos',
  },
];
