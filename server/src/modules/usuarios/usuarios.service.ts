/**
 * Servicio de usuarios: cuentas con contraseña cifrada (bcrypt), rol y baja
 * lógica mediante la columna `estado`.
 *
 * La contraseña nunca sale de este archivo: se cifra al crear o cambiar y el
 * DTO solo expone los datos de la cuenta. Desactivar no borra: guarda fecha y
 * motivo, y `cargarSesion` corta el acceso en la siguiente petición.
 */
import bcrypt from 'bcryptjs';
import { consultar, consultarUno } from '../../db/pool.ts';
import { ApiError } from '../../utils/errors.ts';

/** Rondas de bcrypt usadas al cifrar contraseñas. */
const COSTO_BCRYPT = 10;

/** Usuario con los datos de su rol, tal como sale de `SELECCION`. */
interface FilaUsuario {
  id: number;
  nombre: string;
  usuario: string;
  email: string | null;
  telefono: string | null;
  estado: string;
  fecha_desactivacion: Date | null;
  motivo_desactivacion: string | null;
  creado_en: Date;
  actualizado_en: Date;
  rol_id: number;
  rol_codigo: string;
  rol_nombre: string;
}

/** Usuario expuesto a la interfaz (sin contraseña). */
export interface UsuarioDto {
  id: number;
  nombre: string;
  usuario: string;
  email: string | null;
  telefono: string | null;
  estado: 'activo' | 'inactivo';
  fechaDesactivacion: Date | null;
  motivoDesactivacion: string | null;
  creadoEn: Date;
  actualizadoEn: Date;
  rol: { id: number; codigo: string; nombre: string };
}

/** Filtros del listado de usuarios. */
export interface FiltrosUsuarios {
  q?: string;
  rolId?: number;
  estado?: 'activo' | 'inactivo';
  pagina: number;
  limite: number;
}

/** Datos de entrada para crear un usuario. */
export interface DatosUsuario {
  nombre: string;
  usuario: string;
  contrasena: string;
  email?: string;
  telefono?: string;
  rol_id: number;
}

/** Forma mínima de un error de PostgreSQL para detectar una FK inválida. */
interface ErrorConCodigo {
  code?: string;
}

/** Consulta base de usuario + rol; los filtros agregan el `where`. */
const SELECCION = `
  select u.id, u.nombre, u.usuario, u.email, u.telefono, u.estado,
         u.fecha_desactivacion, u.motivo_desactivacion, u.creado_en, u.actualizado_en,
         r.id as rol_id, r.codigo as rol_codigo, r.nombre as rol_nombre
    from usuario u
    join rol r on r.id = u.rol_id`;

/** Convierte la fila al DTO y normaliza el estado a activo/inactivo. */
function aUsuario(fila: FilaUsuario): UsuarioDto {
  return {
    id: fila.id,
    nombre: fila.nombre,
    usuario: fila.usuario,
    email: fila.email,
    telefono: fila.telefono,
    estado: fila.estado === 'activo' ? 'activo' : 'inactivo',
    fechaDesactivacion: fila.fecha_desactivacion,
    motivoDesactivacion: fila.motivo_desactivacion,
    creadoEn: fila.creado_en,
    actualizadoEn: fila.actualizado_en,
    rol: { id: fila.rol_id, codigo: fila.rol_codigo, nombre: fila.rol_nombre },
  };
}

/** Arma el `where` parametrizado del listado. */
function condicionesDeFiltro(filtros: FiltrosUsuarios) {
  return {
    where: `($1::text is null or u.nombre ilike $1 or u.usuario ilike $1 or coalesce(u.email, '') ilike $1)
        and ($2::int is null or u.rol_id = $2)
        and ($3::usuario_estado is null or u.estado = $3)`,
    parametros: [
      filtros.q ? `%${filtros.q}%` : null,
      filtros.rolId ?? null,
      filtros.estado ?? null,
    ] as unknown[],
  };
}

/**
 * Lista usuarios con los activos primero.
 *
 * Recibe: `filtros` con `q` (nombre, usuario o email), rol, estado y paginación.
 * Devuelve: `{ datos, meta }` con los usuarios ya convertidos a DTO. El orden
 * pone primero a los activos para que los inactivos no tapen la lista.
 */
export async function listar(filtros: FiltrosUsuarios) {
  const { where, parametros } = condicionesDeFiltro(filtros);
  const desplazamiento = (filtros.pagina - 1) * filtros.limite;

  const [totales] = await consultar<{ total: number }>(
    `select count(*)::int as total from usuario u where ${where}`,
    parametros
  );

  const filas = await consultar<FilaUsuario>(
    `${SELECCION} where ${where}
      order by case when u.estado = 'activo' then 0 else 1 end, u.nombre
      limit $4 offset $5`,
    [...parametros, filtros.limite, desplazamiento]
  );

  const total = totales?.total ?? 0;

  return {
    datos: filas.map(aUsuario),
    meta: {
      pagina: filtros.pagina,
      limite: filtros.limite,
      total,
      totalPaginas: Math.max(1, Math.ceil(total / filtros.limite)),
    },
  };
}

/**
 * Devuelve un usuario con su rol.
 *
 * Recibe: el id.
 * Devuelve: el usuario convertido a DTO (sin contraseña).
 * Lanza: 404 `USUARIO_NO_ENCONTRADO`.
 */
export async function obtener(id: number): Promise<UsuarioDto> {
  const fila = await consultarUno<FilaUsuario>(`${SELECCION} where u.id = $1`, [id]);

  if (!fila) {
    throw new ApiError(404, 'USUARIO_NO_ENCONTRADO', 'El usuario no existe');
  }

  return aUsuario(fila);
}

/**
 * Crea un usuario.
 *
 * Recibe: nombre, usuario, contraseña en texto plano, contactos opcionales y el
 * rol.
 * Devuelve: el usuario creado, ya releído con su rol.
 * Lanza: 409 `USUARIO_DUPLICADO` si el nombre de usuario ya existe (sin
 * distinguir mayúsculas) y 400 `ROL_INVALIDO` si la foránea del rol no existe.
 * La contraseña se cifra con bcrypt antes de guardarla.
 */
export async function crear(datos: DatosUsuario): Promise<UsuarioDto> {
  const existe = await consultarUno<{ id: number }>(
    'select id from usuario where lower(usuario) = lower($1)',
    [datos.usuario]
  );

  // R1.1.2: el nombre de usuario no puede repetirse.
  if (existe) {
    throw new ApiError(409, 'USUARIO_DUPLICADO', 'El nombre de usuario ya está registrado');
  }

  const hash = await bcrypt.hash(datos.contrasena, COSTO_BCRYPT);

  try {
    const fila = await consultarUno<{ id: number }>(
      `insert into usuario (nombre, usuario, contrasena, email, telefono, rol_id, estado)
       values ($1, $2, $3, $4, $5, $6, 'activo')
       returning id`,
      [
        datos.nombre.trim(),
        datos.usuario.trim(),
        hash,
        datos.email?.trim() || null,
        datos.telefono?.trim() || null,
        datos.rol_id,
      ]
    );

    return await obtener(fila?.id as number);
  } catch (error) {
    if ((error as ErrorConCodigo).code === '23503') {
      throw new ApiError(400, 'ROL_INVALIDO', 'El rol indicado no existe');
    }
    throw error;
  }
}

/**
 * Actualiza los datos de un usuario.
 *
 * Recibe: el id y un objeto parcial; la contraseña solo se recifra si llega.
 * Devuelve: el usuario releído.
 * Lanza: 404 si no existe, 400 `SIN_CAMBIOS` si no vino nada y 400
 * `ROL_INVALIDO` si el rol indicado no existe.
 *
 * El nombre de usuario no se puede cambiar por esta vía: el esquema de la ruta
 * lo excluye para no romper la identidad con la que la persona inicia sesión.
 */
export async function actualizar(
  id: number,
  cambios: Partial<Omit<DatosUsuario, 'usuario'>> & { usuario?: string }
): Promise<UsuarioDto> {
  await obtener(id);

  const asignaciones: string[] = [];
  const parametros: unknown[] = [];

  const agregar = (columna: string, valor: unknown) => {
    parametros.push(valor);
    asignaciones.push(`${columna} = $${parametros.length}`);
  };

  if (cambios.nombre !== undefined) agregar('nombre', cambios.nombre.trim());
  if (cambios.email !== undefined) agregar('email', cambios.email?.trim() || null);
  if (cambios.telefono !== undefined) agregar('telefono', cambios.telefono?.trim() || null);
  if (cambios.rol_id !== undefined) agregar('rol_id', cambios.rol_id);

  if (cambios.contrasena !== undefined) {
    agregar('contrasena', await bcrypt.hash(cambios.contrasena, COSTO_BCRYPT));
  }

  if (asignaciones.length === 0) {
    throw new ApiError(400, 'SIN_CAMBIOS', 'No indicaste ningún dato para actualizar');
  }

  parametros.push(id);

  try {
    await consultar(
      `update usuario set ${asignaciones.join(', ')} where id = $${parametros.length}`,
      parametros
    );
  } catch (error) {
    if ((error as ErrorConCodigo).code === '23503') {
      throw new ApiError(400, 'ROL_INVALIDO', 'El rol indicado no existe');
    }
    throw error;
  }

  return obtener(id);
}

/**
 * Activa o desactiva una cuenta.
 *
 * Recibe: el id, el estado nuevo, el motivo (obligatorio al desactivar) y el id
 * de la sesión que hace el cambio.
 * Devuelve: el usuario con el estado nuevo.
 * Lanza: 400 `OPERACION_NO_PERMITIDA` si intenta desactivar su propia cuenta
 * (cortaría la sesión con la que está trabajando), 400 `MOTIVO_REQUERIDO` si
 * falta el motivo
 * y 404 si el usuario no existe.
 *
 * R1.4.1 y R1.4.2: la fecha y el motivo quedan guardados, y al reactivar se
 * limpian. El acceso se corta en la siguiente petición porque `cargarSesion`
 * revisa el estado.
 */
export async function cambiarEstado(
  id: number,
  estado: 'activo' | 'inactivo',
  motivo: string | undefined,
  idSesion: number
): Promise<UsuarioDto> {
  if (id === idSesion) {
    throw new ApiError(400, 'OPERACION_NO_PERMITIDA', 'No puedes desactivar tu propio usuario');
  }

  await obtener(id);

  if (estado === 'inactivo' && !motivo) {
    throw new ApiError(400, 'MOTIVO_REQUERIDO', 'Indica el motivo de la desactivación');
  }

  // R1.4.1 y R1.4.2: se guarda la fecha y el motivo, y se revoca el acceso.
  await consultar(
    `update usuario
        set estado = $1::usuario_estado,
            fecha_desactivacion = case when $1 = 'inactivo' then now() else null end,
            motivo_desactivacion = case when $1 = 'inactivo' then $2 else null end
      where id = $3`,
    [estado, estado === 'inactivo' ? motivo?.trim() : null, id]
  );

  return obtener(id);
}
