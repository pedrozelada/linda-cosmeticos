import { consultar, consultarUno } from '../../db/pool.ts';
import { construirActualizacion } from '../../utils/actualizacion.ts';
import { ApiError } from '../../utils/errors.ts';

interface FilaCliente {
  id: number;
  nit: string;
  nombre: string;
  apellido: string;
  direccion: string | null;
  telefono: string | null;
  activo: boolean;
  creado_en: Date;
}

export interface ClienteDto {
  id: number;
  nit: string;
  nombre: string;
  apellido: string;
  direccion: string | null;
  telefono: string | null;
  activo: boolean;
  creadoEn: Date;
}

export interface FiltrosClientes {
  q?: string;
  activo?: boolean;
  pagina: number;
  limite: number;
}

export interface DatosCliente {
  nit: string;
  nombre: string;
  apellido: string;
  direccion?: string;
  telefono?: string;
}

function aCliente(fila: FilaCliente): ClienteDto {
  return {
    id: fila.id,
    nit: fila.nit,
    nombre: fila.nombre,
    apellido: fila.apellido,
    direccion: fila.direccion,
    telefono: fila.telefono,
    activo: fila.activo,
    creadoEn: fila.creado_en,
  };
}

export async function listar(filtros: FiltrosClientes) {
  const where = `($1::text is null or c.nit ilike $1 or c.nombre ilike $1
                  or c.apellido ilike $1 or coalesce(c.telefono, '') ilike $1)
             and ($2::boolean is null or c.activo = $2)`;
  const parametros = [
    filtros.q ? `%${filtros.q}%` : null,
    filtros.activo ?? null,
  ] as unknown[];

  const [totales] = await consultar<{ total: number }>(
    `select count(*)::int as total from cliente c where ${where}`,
    parametros
  );

  const filas = await consultar<FilaCliente>(
    `select c.id, c.nit, c.nombre, c.apellido, c.direccion, c.telefono, c.activo, c.creado_en
       from cliente c
      where ${where}
      order by c.apellido, c.nombre
      limit $3 offset $4`,
    [...parametros, filtros.limite, (filtros.pagina - 1) * filtros.limite]
  );

  const total = totales?.total ?? 0;

  return {
    datos: filas.map(aCliente),
    meta: {
      pagina: filtros.pagina,
      limite: filtros.limite,
      total,
      totalPaginas: Math.max(1, Math.ceil(total / filtros.limite)),
    },
  };
}

export async function obtener(id: number): Promise<ClienteDto> {
  const fila = await consultarUno<FilaCliente>(
    `select c.id, c.nit, c.nombre, c.apellido, c.direccion, c.telefono, c.activo, c.creado_en
       from cliente c where c.id = $1`,
    [id]
  );

  if (!fila) {
    throw new ApiError(404, 'CLIENTE_NO_ENCONTRADO', 'El cliente no existe');
  }

  return aCliente(fila);
}

export async function crear(datos: DatosCliente): Promise<ClienteDto> {
  const existe = await consultarUno<{ id: number }>('select id from cliente where nit = $1', [
    datos.nit.trim(),
  ]);

  if (existe) {
    throw new ApiError(409, 'CLIENTE_DUPLICADO', 'Ya existe un cliente con ese NIT/CI');
  }

  const fila = await consultarUno<FilaCliente>(
    `insert into cliente (nit, nombre, apellido, direccion, telefono)
     values ($1, $2, $3, $4, $5)
     returning id, nit, nombre, apellido, direccion, telefono, activo, creado_en`,
    [
      datos.nit.trim(),
      datos.nombre.trim(),
      datos.apellido.trim(),
      datos.direccion?.trim() || null,
      datos.telefono?.trim() || null,
    ]
  );

  return aCliente(fila as FilaCliente);
}

export async function actualizar(
  id: number,
  cambios: Partial<DatosCliente>
): Promise<ClienteDto> {
  await obtener(id);

  const { asignaciones, parametros } = construirActualizacion({
    nit: cambios.nit?.trim(),
    nombre: cambios.nombre?.trim(),
    apellido: cambios.apellido?.trim(),
    direccion: cambios.direccion === undefined ? undefined : cambios.direccion.trim() || null,
    telefono: cambios.telefono === undefined ? undefined : cambios.telefono.trim() || null,
  });

  if (asignaciones.length === 0) {
    throw new ApiError(400, 'SIN_CAMBIOS', 'No indicaste ningún dato para actualizar');
  }

  if (cambios.nit) {
    const duplicado = await consultarUno<{ id: number }>(
      'select id from cliente where nit = $1 and id <> $2',
      [cambios.nit.trim(), id]
    );

    if (duplicado) {
      throw new ApiError(409, 'CLIENTE_DUPLICADO', 'Ya existe otro cliente con ese NIT/CI');
    }
  }

  parametros.push(id);
  await consultar(`update cliente set ${asignaciones.join(', ')} where id = $${parametros.length}`, parametros);

  return obtener(id);
}

export async function cambiarEstado(id: number, activo: boolean): Promise<ClienteDto> {
  await obtener(id);
  await consultar('update cliente set activo = $1 where id = $2', [activo, id]);
  return obtener(id);
}
