import { consultar, consultarUno, transaccion } from '../../db/pool.ts';
import { permisosVacios, MODULOS, type Modulo, type Permiso, type Permisos } from '../../dominio/modulos.ts';
import { ApiError } from '../../utils/errors.ts';

export interface RolDto {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
}

interface FilaRol {
  id: number;
  codigo: string;
  nombre: string;
  descripcion: string | null;
}

export type PermisoEntrada = Permiso & { modulo: Modulo };

export async function listarRoles(): Promise<RolDto[]> {
  return consultar<FilaRol>('select id, codigo, nombre, descripcion from rol order by id');
}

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
