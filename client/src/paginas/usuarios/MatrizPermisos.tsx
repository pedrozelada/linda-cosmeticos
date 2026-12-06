/**
 * Matriz de permisos rol × módulo: muestra los 8 módulos con sus 4 acciones y
 * guarda la matriz completa del rol elegido.
 *
 * Las casillas se marcan en memoria; nada se envía hasta "Guardar matriz". El
 * servidor valida la coherencia (sin "Ver" no puede haber acciones y el rol
 * Propietario conserva todos los módulos), por eso el guardado puede fallar
 * aunque la interfaz no lo impida.
 */
import { useEffect, useState } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Accion, Modulo, Permisos, Rol } from '../../api/tipos.ts';
import { Aviso, SinResultados } from '../../componentes/ui.tsx';
import { MODULOS } from '../../dominio/modulos.ts';
import { useSesion } from '../../sesion/contexto.tsx';

/** Columnas de la matriz. */
const ACCIONES: Array<{ clave: Accion; nombre: string }> = [
  { clave: 'ver', nombre: 'Ver' },
  { clave: 'crear', nombre: 'Crear' },
  { clave: 'editar', nombre: 'Editar' },
  { clave: 'eliminar', nombre: 'Eliminar' },
];

/** Props: los roles que se pueden configurar, ya cargados por la pantalla. */
interface Props {
  roles: Rol[];
}

/**
 * Matriz de permisos.
 *
 * Recibe los roles en `roles` y toma el primero como selección inicial.
 * Renderiza: selector de rol, botón de guardar y la tabla de casillas; sin
 * `usuarios/editar` las casillas quedan deshabilitadas y el botón no aparece.
 */
export default function MatrizPermisos({ roles }: Props) {
  const { puede } = useSesion();
  const editable = puede('usuarios', 'editar');
  const [rolId, setRolId] = useState(roles[0] ? String(roles[0].id) : '');
  const [permisos, setPermisos] = useState<Permisos | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Al cambiar de rol se vuelven a pedir sus permisos y se limpian el aviso y
  // el error anteriores, que eran de otro rol.
  useEffect(() => {
    if (!rolId) return;

    setCargando(true);
    setError(null);
    setAviso(null);

    api
      .get<{ datos: { rol: Rol; permisos: Permisos } }>(`/roles/${rolId}/permisos`)
      .then((respuesta) => setPermisos(respuesta.datos.permisos))
      .catch((problema) => setError(problema instanceof ErrorApi ? problema.message : 'No se pudieron cargar los permisos'))
      .finally(() => setCargando(false));
  }, [rolId]);

  /**
   * Marca o desmarca una casilla.
   * Solo cambia el estado local: la matriz se envía completa recién al guardar.
   */
  function alternar(modulo: Modulo, accion: Accion, valor: boolean) {
    if (!permisos) return;

    setPermisos({
      ...permisos,
      [modulo]: { ...permisos[modulo], [accion]: valor },
    });
    setAviso(null);
  }

  /**
   * Envía la matriz completa del rol.
   *
   * Recorre `MODULOS` en lugar de los permisos cargados para garantizar que
   * viajen los ocho módulos, que es lo que exige el esquema del backend. La
   * respuesta se usa para reflejar lo que quedó guardado.
   */
  async function guardar() {
    if (!permisos) return;

    setGuardando(true);
    setError(null);

    try {
      const respuesta = await api.put<{ datos: { rol: Rol; permisos: Permisos } }>(`/roles/${rolId}/permisos`, {
        permisos: MODULOS.map((modulo) => ({
          modulo: modulo.clave,
          ...permisos[modulo.clave],
        })),
      });

      setPermisos(respuesta.datos.permisos);
      setAviso('Matriz de permisos actualizada. Los usuarios del rol verán los cambios al recargar.');
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudieron guardar los permisos');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <article className="tarjeta">
      <div className="barra-herramientas">
        <div className="filtros">
          <select value={rolId} onChange={(evento) => setRolId(evento.target.value)} aria-label="Rol">
            {roles.map((rol) => (
              <option key={rol.id} value={rol.id}>
                {rol.nombre}
              </option>
            ))}
          </select>
        </div>

        {editable && (
          <button type="button" className="boton" onClick={guardar} disabled={guardando || !permisos}>
            {guardando ? 'Guardando…' : 'Guardar matriz'}
          </button>
        )}
      </div>

      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      {cargando || !permisos ? (
        <SinResultados>Cargando permisos…</SinResultados>
      ) : (
        <div className="tabla-contenedor">
          <table className="tabla matriz">
            <thead>
              <tr>
                <th>Módulo</th>
                {ACCIONES.map((accion) => (
                  <th key={accion.clave} className="matriz__accion">
                    {accion.nombre}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {MODULOS.map((modulo) => (
                <tr key={modulo.clave}>
                  <td>
                    <strong>{modulo.nombre}</strong>
                  </td>
                  {ACCIONES.map((accion) => (
                    <td key={accion.clave} className="matriz__accion">
                      <input
                        type="checkbox"
                        checked={permisos[modulo.clave][accion.clave]}
                        onChange={(evento) => alternar(modulo.clave, accion.clave, evento.target.checked)}
                        disabled={!editable}
                        aria-label={`${accion.nombre} en ${modulo.nombre}`}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="texto-suave matriz__nota">
        Un módulo sin “Ver” no puede tener acciones. El rol Propietario debe conservar acceso a todos
        los módulos.
      </p>
    </article>
  );
}
