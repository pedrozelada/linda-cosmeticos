/**
 * Definición de los módulos del sistema: nombre, ruta e icono. Es la fuente
 * única de la navegación: de acá salen la barra lateral y las rutas de `App`.
 *
 * Las claves deben coincidir con las del backend (`dominio/modulos.ts` y el
 * enum `modulo_sistema` del SQL); el nombre y el icono son solo presentación.
 */
import type { Modulo } from '../api/tipos.ts';

/** Iconos disponibles en `componentes/Icono.tsx`. */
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

/**
 * Datos de un módulo para pintar el menú y su ruta.
 * `clave` es la del permiso, `ruta` la URL y `icono` el nombre del trazo que
 * dibuja `Icono`; `descripcion` se usa en el menú y en `EnConstruccion`.
 */
export interface DefinicionModulo {
  clave: Modulo;
  nombre: string;
  ruta: string;
  icono: NombreIcono;
  descripcion: string;
}

/** Los 8 módulos, en el mismo orden en que aparecen en la barra lateral. */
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
