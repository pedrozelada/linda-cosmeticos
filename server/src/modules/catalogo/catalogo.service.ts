import { consultar, consultarUno } from '../../db/pool.ts';
import { construirActualizacion } from '../../utils/actualizacion.ts';
import { ApiError } from '../../utils/errors.ts';

interface FilaCategoria {
  id: number;
  nombre: string;
  descripcion: string | null;
  productos: number;
}

export interface CategoriaDto {
  id: number;
  nombre: string;
  descripcion: string | null;
  productos: number;
}

interface FilaProveedor {
  id: number;
  nombre_empresa: string;
  nit: string;
  telefono: string | null;
  email: string | null;
  productos: number;
}

export interface ProveedorDto {
  id: number;
  nombreEmpresa: string;
  nit: string;
  telefono: string | null;
  email: string | null;
  productos: number;
}

// ---------------- Categorías ----------------

export async function listarCategorias(q?: string): Promise<CategoriaDto[]> {
  return consultar<FilaCategoria>(
    `select c.id, c.nombre, c.descripcion,
            (select count(*) from producto p where p.categoria_id = c.id)::int as productos
       from categoria c
      where ($1::text is null or c.nombre ilike $1)
      order by c.nombre`,
    [q ? `%${q}%` : null]
  );
}

export async function crearCategoria(datos: { nombre: string; descripcion?: string }): Promise<CategoriaDto> {
  const existe = await consultarUno<{ id: number }>(
    'select id from categoria where lower(nombre) = lower($1)',
    [datos.nombre]
  );

  if (existe) {
    throw new ApiError(409, 'CATEGORIA_DUPLICADA', 'Ya existe una categoría con ese nombre');
  }

  const fila = await consultarUno<FilaCategoria>(
    `insert into categoria (nombre, descripcion) values ($1, $2)
     returning id, nombre, descripcion, 0 as productos`,
    [datos.nombre.trim(), datos.descripcion?.trim() || null]
  );

  return fila as CategoriaDto;
}

export async function actualizarCategoria(
  id: number,
  cambios: { nombre?: string; descripcion?: string }
): Promise<CategoriaDto> {
  const actual = await consultarUno<{ id: number }>('select id from categoria where id = $1', [id]);

  if (!actual) {
    throw new ApiError(404, 'CATEGORIA_NO_ENCONTRADA', 'La categoría no existe');
  }

  const { asignaciones, parametros } = construirActualizacion({
    nombre: cambios.nombre?.trim(),
    descripcion: cambios.descripcion === undefined ? undefined : cambios.descripcion.trim() || null,
  });

  if (asignaciones.length === 0) {
    throw new ApiError(400, 'SIN_CAMBIOS', 'No indicaste ningún dato para actualizar');
  }

  parametros.push(id);
  await consultar(`update categoria set ${asignaciones.join(', ')} where id = $${parametros.length}`, parametros);

  const fila = await consultarUno<FilaCategoria>(
    `select c.id, c.nombre, c.descripcion,
            (select count(*) from producto p where p.categoria_id = c.id)::int as productos
       from categoria c where c.id = $1`,
    [id]
  );

  return fila as CategoriaDto;
}

// ---------------- Proveedores ----------------

export async function listarProveedores(q?: string): Promise<ProveedorDto[]> {
  const filas = await consultar<FilaProveedor>(
    `select pr.id, pr.nombre_empresa, pr.nit, pr.telefono, pr.email,
            (select count(*) from producto p where p.proveedor_id = pr.id)::int as productos
       from proveedor pr
      where ($1::text is null or pr.nombre_empresa ilike $1 or pr.nit ilike $1)
      order by pr.nombre_empresa`,
    [q ? `%${q}%` : null]
  );

  return filas.map(aProveedor);
}

function aProveedor(fila: FilaProveedor): ProveedorDto {
  return {
    id: fila.id,
    nombreEmpresa: fila.nombre_empresa,
    nit: fila.nit,
    telefono: fila.telefono,
    email: fila.email,
    productos: fila.productos,
  };
}

export async function crearProveedor(datos: {
  nombre_empresa: string;
  nit: string;
  telefono?: string;
  email?: string;
}): Promise<ProveedorDto> {
  const existe = await consultarUno<{ id: number }>('select id from proveedor where nit = $1', [datos.nit]);

  if (existe) {
    throw new ApiError(409, 'PROVEEDOR_DUPLICADO', 'Ya existe un proveedor con ese NIT');
  }

  const fila = await consultarUno<FilaProveedor>(
    `insert into proveedor (nombre_empresa, nit, telefono, email)
     values ($1, $2, $3, $4)
     returning id, nombre_empresa, nit, telefono, email, 0 as productos`,
    [
      datos.nombre_empresa.trim(),
      datos.nit.trim(),
      datos.telefono?.trim() || null,
      datos.email?.trim() || null,
    ]
  );

  return aProveedor(fila as FilaProveedor);
}

export async function actualizarProveedor(
  id: number,
  cambios: { nombre_empresa?: string; nit?: string; telefono?: string; email?: string }
): Promise<ProveedorDto> {
  const actual = await consultarUno<{ id: number }>('select id from proveedor where id = $1', [id]);

  if (!actual) {
    throw new ApiError(404, 'PROVEEDOR_NO_ENCONTRADO', 'El proveedor no existe');
  }

  const { asignaciones, parametros } = construirActualizacion({
    nombre_empresa: cambios.nombre_empresa?.trim(),
    nit: cambios.nit?.trim(),
    telefono: cambios.telefono === undefined ? undefined : cambios.telefono.trim() || null,
    email: cambios.email === undefined ? undefined : cambios.email.trim() || null,
  });

  if (asignaciones.length === 0) {
    throw new ApiError(400, 'SIN_CAMBIOS', 'No indicaste ningún dato para actualizar');
  }

  parametros.push(id);
  await consultar(`update proveedor set ${asignaciones.join(', ')} where id = $${parametros.length}`, parametros);

  const fila = await consultarUno<FilaProveedor>(
    `select pr.id, pr.nombre_empresa, pr.nit, pr.telefono, pr.email,
            (select count(*) from producto p where p.proveedor_id = pr.id)::int as productos
       from proveedor pr where pr.id = $1`,
    [id]
  );

  return aProveedor(fila as FilaProveedor);
}
