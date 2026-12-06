/**
 * Servicio de roles: lee y actualiza la matriz `rol_permiso` con sus reglas de
 * coherencia (R1.3).
 *
 * La matriz es la que consulta `cargarSesion`, así que un cambio acá se aplica
 * en la siguiente petición del usuario afectado: no hace falta que vuelva a
 * iniciar sesión.
 */
import { consultar, consultarUno, transaccion } from '../../db/pool.ts';
import { permisosVacios, MODULOS, type Modulo, type Permiso, type Permisos } from '../../dominio/modulos.ts';
import { ApiError } from '../../utils/errors.ts';

/** Rol del sistema expuesto a la interfaz. */
export interface RolDto {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
}

/** Fila de la tabla `rol`. */
interface FilaRol {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
}

/** Permiso de un módulo tal como llega en el cuerpo del PUT. */
export type PermisoEntrada = Permiso & { modulo: Modulo };

/**
 * Lista los roles disponibles.
 *
 * Devuelve: todos los roles ordenados por id, con código, nombre y descripción.
 * Se usan para asignar un rol a un usuario y para elegir qué matriz editar.
 */
export async function listarRoles(): Promise<RolDto[]> {
  return consultar<FilaRol>('select id, codigo, nombre, descripcion from rol order by id');
}

/**
 * Busca un rol por id.
 *
 * Recibe: el id del rol.
 * Devuelve: el rol.
 * Lanza: 404 `ROL_NO_ENCONTRADO`; lo usan tanto la lectura como la escritura de
 * permisos.
 */
async function obtenerRol(rolId: number): Promise<RolDto> {
  const fila = await consultarUno<FilaRol>(
    'select id, codigo, nombre, descripcion from rol where id = $1',
    [rolId]
  );

  if (!fila) {
    throw new ApiError(404, 'ROL_NO_ENCONTRADO', 'El rol no existe');
  }

  return fila;
}

/**
 * Devuelve la matriz de permisos de un rol.
 *
 * Recibe: el id del rol.
 * Devuelve: `{ rol, permisos }` con los ocho módulos; los que no tienen fila en
 * `rol_permiso` quedan con las cuatro acciones en `false` (denegado por
 * omisión).
 */
export async function permisosDe(rolId: number): Promise<{ rol: RolDto; permisos: Permisos }> {
  const rol = await obtenerRol(rolId);
  const permisos = permisosVacios();

  const filas = await consultar<{ modulo: Modulo } & Permiso>(
    'select modulo, ver, crear, editar, eliminar from rol_permiso where rol_id = $1',
    [rolId]
  );

  for (const fila of filas) {
    permisos[fila.modulo] = {
      ver: fila.ver,
      crear: fila.crear,
      editar: fila.editar,
      eliminar: fila.eliminar,
    };
  }

  return { rol, permisos };
}

/**
 * Reemplaza la matriz de permisos de un rol.
 *
 * Recibe: el id del rol y `entrada`, una fila por módulo con las cuatro
 * acciones.
 * Devuelve: `{ rol, permisos }` releídos de la base, ya con lo guardado.
 * Lanza: 404 si el rol no existe, 400 `MATRIZ_INCOMPLETA` si no vienen los
 * ocho módulos, y `PERMISOS_INCOHERENTES` si un módulo tiene acciones sin
 * `ver` o si el rol Propietario pierde acceso a algún módulo (R1.3.2).
 *
 * Se guarda con `insert ... on conflict do update` módulo por módulo dentro de
 * una transacción: cada fila se pisa con lo enviado y no queda una matriz a
 * medio actualizar.
 */
export async function actualizarPermisos(
  rolId: number,
  entrada: PermisoEntrada[]
): Promise<{ rol: RolDto; permisos: Permisos }> {
  const rol = await obtenerRol(rolId);

  const modulosRecibidos = new Set(entrada.map((permiso) => permiso.modulo));

  if (modulosRecibidos.size !== MODULOS.length) {
    throw new ApiError(
      400,
      'MATRIZ_INCOMPLETA',
      `La matriz debe incluir los ${MODULOS.length} módulos del sistema`
    );
  }

  // R1.3.2: coherencia entre los permisos y el rol.
  for (const permiso of entrada) {
    if (!permiso.ver && (permiso.crear || permiso.editar || permiso.eliminar)) {
      throw new ApiError(
        400,
        'PERMISOS_INCOHERENTES',
        `El módulo ${permiso.modulo} no puede tener acciones sin permiso de consulta`
      );
    }
  }

  if (rol.codigo === 'PROPIETARIO') {
    const sinAcceso = entrada.filter((permiso) => !permiso.ver);

    if (sinAcceso.length > 0) {
      throw new ApiError(
        400,
        'PERMISOS_INCOHERENTES',
        `El rol Propietario debe conservar acceso a todos los módulos (falta ${sinAcceso
          .map((permiso) => permiso.modulo)
          .join(', ')})`
      );
    }
  }

  await transaccion(async (cliente) => {
    for (const permiso of entrada) {
      await cliente.query(
        `insert into rol_permiso (rol_id, modulo, ver, crear, editar, eliminar)
         values ($1, $2::modulo_sistema, $3, $4, $5, $6)
         on conflict (rol_id, modulo) do update
            set ver = excluded.ver,
                crear = excluded.crear,
                editar = excluded.editar,
                eliminar = excluded.eliminar`,
        [
          rolId,
          permiso.modulo,
          permiso.ver,
          permiso.crear,
          permiso.editar,
          permiso.eliminar,
        ]
      );
    }
  });

  return permisosDe(rolId);
}
