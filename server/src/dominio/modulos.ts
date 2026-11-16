/** Módulos del sistema y acciones de la matriz de permisos (R1.3). */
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

export type Modulo = (typeof MODULOS)[number];

export const ACCIONES = ['ver', 'crear', 'editar', 'eliminar'] as const;

export type Accion = (typeof ACCIONES)[number];

export interface Permiso {
  ver: boolean;
  crear: boolean;
  editar: boolean;
  eliminar: boolean;
}

export type Permisos = Record<Modulo, Permiso>;

export function permisosVacios(): Permisos {
  const permisos = {} as Permisos;
  for (const modulo of MODULOS) {
    permisos[modulo] = { ver: false, crear: false, editar: false, eliminar: false };
  }
  return permisos;
}
