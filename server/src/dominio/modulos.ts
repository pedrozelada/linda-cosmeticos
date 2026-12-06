/**
 * Definición de los módulos del sistema y de las acciones de la matriz de
 * permisos (R1.3).
 *
 * Esta lista es la fuente de verdad del backend: la usan el middleware de
 * autorización, el servicio de roles y los esquemas de zod. Debe coincidir con
 * el enum `modulo_sistema` de `database/01_schema.sql` y con la copia del
 * frontend; si se agrega un módulo hay que actualizar los tres lugares.
 */
export const MODULOS = [
  'dashboard',
  'productos',
  'inventario',
  'compras',
  'ventas',
  'devoluciones',
  'reportes',
  'usuarios',
] as const;

/** Código de uno de los módulos del sistema. */
export type Modulo = (typeof MODULOS)[number];

/** Acciones que se pueden conceder sobre cada módulo. */
export const ACCIONES = ['ver', 'crear', 'editar', 'eliminar'] as const;

/** Nombre de una acción de la matriz. */
export type Accion = (typeof ACCIONES)[number];

/** Permisos de un rol sobre un módulo concreto. */
export interface Permiso {
  ver: boolean;
  crear: boolean;
  editar: boolean;
  eliminar: boolean;
}

/** Matriz completa: un permiso por cada módulo. */
export type Permisos = Record<Modulo, Permiso>;

/**
 * Matriz con todo denegado.
 *
 * Devuelve: un objeto con los ocho módulos y las cuatro acciones en `false`.
 * Es el punto de partida al armar la sesión y la matriz de un rol: así un
 * módulo sin fila en `rol_permiso` queda denegado por omisión, nunca permitido.
 */
export function permisosVacios(): Permisos {
  const permisos = {} as Permisos;
  for (const modulo of MODULOS) {
    permisos[modulo] = { ver: false, crear: false, editar: false, eliminar: false };
  }
  return permisos;
}
