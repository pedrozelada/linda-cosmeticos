/**
 * Módulo Usuarios: cuentas con filtros y pestaña de roles/permisos.
 *
 * La desactivación exige motivo (mínimo 5 caracteres) y no se ofrece sobre la
 * propia cuenta; el servidor también la rechaza. La cuenta desactivada no se
 * borra: conserva su historial y puede reactivarse.
 */
import { useEffect, useState } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Paginado, Rol, Usuario } from '../../api/tipos.ts';
import { Aviso, Modal, Paginacion, SinResultados } from '../../componentes/ui.tsx';
import { useSesion } from '../../sesion/contexto.tsx';
import { fechaCorta } from '../../utils/formato.ts';
import FormularioUsuario from './FormularioUsuario.tsx';
import MatrizPermisos from './MatrizPermisos.tsx';

/** Claves de las dos pestañas del módulo. */
type Pestana = 'cuentas' | 'permisos';

/**
 * Pantalla de usuarios.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: cuentas con sus acciones o la matriz de permisos, más los modales
 * de alta/edición y de desactivación.
 */
export default function Usuarios() {
  const { sesion, puede } = useSesion();
  const [pestana, setPestana] = useState<Pestana>('cuentas');
  const [busqueda, setBusqueda] = useState('');
  const [q, setQ] = useState('');
  const [rolFiltro, setRolFiltro] = useState('');
  const [estado, setEstado] = useState('');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Paginado<Usuario> | null>(null);
  const [roles, setRoles] = useState<Rol[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [formulario, setFormulario] = useState<{ usuario: Usuario | null } | null>(null);
  const [baja, setBaja] = useState<{ usuario: Usuario; motivo: string } | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [recarga, setRecarga] = useState(0);

  // Retrasa 350 ms la búsqueda y vuelve a la página 1 al cambiarla.
  useEffect(() => {
    const temporizador = setTimeout(() => {
      setQ(busqueda.trim());
      setPagina(1);
    }, 350);

    return () => clearTimeout(temporizador);
  }, [busqueda]);

  // Roles para el filtro, el formulario y la pestaña de permisos. Si falla la
  // consulta, la lista de cuentas sigue funcionando sin filtro por rol.
  useEffect(() => {
    api
      .get<{ datos: Rol[] }>('/roles')
      .then((respuesta) => setRoles(respuesta.datos))
      .catch(() => undefined);
  }, []);

  // Listado paginado: se rehace al cambiar filtros, página o recarga.
  // La bandera `activo` descarta respuestas viejas.
  useEffect(() => {
    let activo = true;
    setCargando(true);

    const parametros = new URLSearchParams();
    if (q) parametros.set('q', q);
    if (rolFiltro) parametros.set('rol_id', rolFiltro);
    if (estado) parametros.set('estado', estado);
    parametros.set('pagina', String(pagina));
    parametros.set('limite', '12');

    api
      .get<Paginado<Usuario>>(`/usuarios?${parametros.toString()}`)
      .then((respuesta) => {
        if (!activo) return;
        setDatos(respuesta);
        setError(null);
      })
      .catch((problema) => {
        if (activo) setError(problema instanceof ErrorApi ? problema.message : 'No se pudieron cargar los usuarios');
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [q, rolFiltro, estado, pagina, recarga]);

  /**
   * Activa o desactiva una cuenta.
   *
   * Recibe el usuario, el estado nuevo y, al desactivar, el motivo.
   * El PATCH manda `motivo` solo cuando corresponde; un error del servidor
   * (por ejemplo, intentar desactivarse a sí mismo) se muestra y no se
   * recarga la lista.
   */
  async function cambiarEstado(usuario: Usuario, nuevo: 'activo' | 'inactivo', motivo?: string) {
    setProcesando(true);
    setError(null);

    try {
      await api.patch(`/usuarios/${usuario.id}/estado`, {
        estado: nuevo,
        ...(nuevo === 'inactivo' ? { motivo } : {}),
      });
      setAviso(
        nuevo === 'activo'
          ? `Se reactivó el acceso de ${usuario.nombre}`
          : `Se desactivó el usuario ${usuario.nombre}`
      );
      setBaja(null);
      setRecarga((valor) => valor + 1);
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo cambiar el estado');
    } finally {
      setProcesando(false);
    }
  }

  return (
    <div className="pila">
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      <div className="pestanas" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'cuentas'}
          className={`pestana${pestana === 'cuentas' ? ' pestana--activa' : ''}`}
          onClick={() => setPestana('cuentas')}
        >
          Cuentas
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={pestana === 'permisos'}
          className={`pestana${pestana === 'permisos' ? ' pestana--activa' : ''}`}
          onClick={() => setPestana('permisos')}
        >
          Roles y permisos
        </button>
      </div>

      {pestana === 'cuentas' ? (
        <article className="tarjeta">
          <div className="barra-herramientas">
            <div className="filtros">
              <input
                type="search"
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
                placeholder="Buscar por nombre, usuario o correo"
                aria-label="Buscar usuarios"
              />
              <select value={rolFiltro} onChange={(evento) => { setRolFiltro(evento.target.value); setPagina(1); }} aria-label="Rol">
                <option value="">Todos los roles</option>
                {roles.map((rol) => (
                  <option key={rol.id} value={rol.id}>
                    {rol.nombre}
                  </option>
                ))}
              </select>
              <select value={estado} onChange={(evento) => { setEstado(evento.target.value); setPagina(1); }} aria-label="Estado">
                <option value="">Todos</option>
                <option value="activo">Activos</option>
                <option value="inactivo">Inactivos</option>
              </select>
            </div>

            {puede('usuarios', 'crear') && (
              <button type="button" className="boton" onClick={() => setFormulario({ usuario: null })}>
                + Nuevo usuario
              </button>
            )}
          </div>

          {cargando && !datos ? (
            <SinResultados>Cargando usuarios…</SinResultados>
          ) : !datos || datos.datos.length === 0 ? (
            <SinResultados>No hay usuarios con esos filtros.</SinResultados>
          ) : (
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Usuario</th>
                    <th>Rol</th>
                    <th>Contacto</th>
                    <th>Estado</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {datos.datos.map((usuario) => (
                    <tr key={usuario.id}>
                      <td>
                        <strong>{usuario.nombre}</strong>
                        {usuario.id === sesion?.id && <span className="tabla__secundario">Tu cuenta</span>}
                      </td>
                      <td className="tabla__codigo">{usuario.usuario}</td>
                      <td>{usuario.rol.nombre}</td>
                      <td>
                        {usuario.email ?? '—'}
                        <span className="tabla__secundario">{usuario.telefono ?? 'Sin teléfono'}</span>
                      </td>
                      <td>
                        <span
                          className={`etiqueta ${usuario.estado === 'activo' ? 'etiqueta--exito' : 'etiqueta--neutra'}`}
                        >
                          {usuario.estado === 'activo' ? 'Activo' : 'Inactivo'}
                        </span>
                        {usuario.estado === 'inactivo' && usuario.fechaDesactivacion && (
                          <span className="tabla__secundario">
                            desde {fechaCorta(usuario.fechaDesactivacion)}
                          </span>
                        )}
                      </td>
                      <td>
                        <div className="acciones-fila">
                          {puede('usuarios', 'editar') && (
                            <>
                              <button
                                type="button"
                                className="boton--texto"
                                onClick={() => setFormulario({ usuario })}
                              >
                                Editar
                              </button>
                              {usuario.id !== sesion?.id &&
                                (usuario.estado === 'activo' ? (
                                  <button
                                    type="button"
                                    className="boton--texto"
                                    onClick={() => setBaja({ usuario, motivo: '' })}
                                  >
                                    Desactivar
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="boton--texto"
                                    onClick={() => void cambiarEstado(usuario, 'activo')}
                                  >
                                    Reactivar
                                  </button>
                                ))}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {datos && (
            <Paginacion
              pagina={datos.meta.pagina}
              totalPaginas={datos.meta.totalPaginas}
              total={datos.meta.total}
              alCambiar={setPagina}
            />
          )}
        </article>
      ) : (
        <MatrizPermisos roles={roles} />
      )}

      {formulario && (
        <FormularioUsuario
          usuario={formulario.usuario}
          roles={roles}
          onCerrar={() => setFormulario(null)}
          onGuardado={(mensaje) => {
            setFormulario(null);
            setAviso(mensaje);
            setRecarga((valor) => valor + 1);
          }}
        />
      )}

      {baja && (
        <Modal
          titulo={`Desactivar a ${baja.usuario.nombre}`}
          descripcion="El usuario pierde el acceso de inmediato; la cuenta y su historial se conservan."
          onCerrar={() => setBaja(null)}
          pie={
            <>
              <button type="button" className="boton boton--fantasma" onClick={() => setBaja(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="boton"
                onClick={() => void cambiarEstado(baja.usuario, 'inactivo', baja.motivo)}
                disabled={procesando || baja.motivo.trim().length < 5}
              >
                {procesando ? 'Desactivando…' : 'Desactivar usuario'}
              </button>
            </>
          }
        >
          <label className="campo">
            <span>Motivo de la desactivación</span>
            <input
              value={baja.motivo}
              onChange={(evento) => setBaja({ ...baja, motivo: evento.target.value })}
              placeholder="Ej. Retiro del personal"
              maxLength={150}
              required
            />
          </label>
        </Modal>
      )}
    </div>
  );
}
