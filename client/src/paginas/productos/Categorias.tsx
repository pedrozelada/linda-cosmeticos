/**
 * Pestaña de categorías: listado con la cantidad de productos de cada una y
 * alta/edición en un modal.
 *
 * No hay borrado: una categoría con productos no se puede eliminar sin dejar
 * productos huérfanos, así que la pantalla solo crea y renombra.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Categoria } from '../../api/tipos.ts';
import { Aviso, Modal, SinResultados } from '../../componentes/ui.tsx';
import { useSesion } from '../../sesion/contexto.tsx';
import { numero } from '../../utils/formato.ts';

/**
 * Datos del modal.
 * `id` en `null` significa alta; con un número, edición de esa categoría.
 * Los campos son texto porque así los edita el usuario.
 */
interface Formulario {
  id: number | null;
  nombre: string;
  descripcion: string;
}

/**
 * Pestaña de categorías.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: la tabla, el botón de alta y el modal de edición.
 */
export default function Categorias() {
  const { puede } = useSesion();
  const [datos, setDatos] = useState<Categoria[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [formulario, setFormulario] = useState<Formulario | null>(null);
  const [guardando, setGuardando] = useState(false);

  /**
   * Vuelve a pedir el listado completo de categorías.
   *
   * No pagina: el catálogo de categorías es chico y la pantalla muestra todas.
   * También se usa como `useEffect` inicial.
   */
  function cargar() {
    setCargando(true);
    api
      .get<{ datos: Categoria[] }>('/categorias')
      .then((respuesta) => setDatos(respuesta.datos))
      .catch((problema) => setError(problema instanceof ErrorApi ? problema.message : 'No se pudieron cargar las categorías'))
      .finally(() => setCargando(false));
  }

  useEffect(cargar, []);

  /**
   * Crea o actualiza la categoría.
   *
   * Recibe el evento del formulario y lo cancela.
   * Envía el nombre y la descripción (vacía se omite, para no borrar la
   * existente en una edición) y, al terminar, cierra el modal y recarga.
   * Los errores de la API (nombre repetido) se muestran en el aviso de la
   * pestaña sin cerrar el modal.
   */
  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (!formulario) return;

    setGuardando(true);
    setError(null);

    const cuerpo = {
      nombre: formulario.nombre.trim(),
      descripcion: formulario.descripcion.trim() || undefined,
    };

    try {
      if (formulario.id) {
        await api.put(`/categorias/${formulario.id}`, cuerpo);
        setAviso('Categoría actualizada');
      } else {
        await api.post('/categorias', cuerpo);
        setAviso('Categoría creada');
      }

      setFormulario(null);
      cargar();
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo guardar la categoría');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="pila">
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      <article className="tarjeta">
        <div className="barra-herramientas">
          <div>
            <h3>Catálogo de categorías</h3>
            <p className="texto-suave">Agrupan los productos y alimentan los reportes por rubro.</p>
          </div>

          {puede('productos', 'crear') && (
            <button
              type="button"
              className="boton"
              onClick={() => setFormulario({ id: null, nombre: '', descripcion: '' })}
            >
              + Nueva categoría
            </button>
          )}
        </div>

        {cargando ? (
          <SinResultados>Cargando categorías…</SinResultados>
        ) : datos.length === 0 ? (
          <SinResultados>Todavía no hay categorías registradas.</SinResultados>
        ) : (
          <table className="tabla">
            <thead>
              <tr>
                <th>Categoría</th>
                <th>Descripción</th>
                <th>Productos</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {datos.map((categoria) => (
                <tr key={categoria.id}>
                  <td>
                    <strong>{categoria.nombre}</strong>
                  </td>
                  <td>{categoria.descripcion ?? '—'}</td>
                  <td>{numero(categoria.productos)}</td>
                  <td>
                    <div className="acciones-fila">
                      {puede('productos', 'editar') && (
                        <button
                          type="button"
                          className="boton--texto"
                          onClick={() =>
                            setFormulario({
                              id: categoria.id,
                              nombre: categoria.nombre,
                              descripcion: categoria.descripcion ?? '',
                            })
                          }
                        >
                          Editar
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </article>

      {formulario && (
        <Modal
          titulo={formulario.id ? 'Editar categoría' : 'Nueva categoría'}
          descripcion="El nombre no puede repetirse."
          onCerrar={() => setFormulario(null)}
          pie={
            <>
              <button type="button" className="boton boton--fantasma" onClick={() => setFormulario(null)}>
                Cancelar
              </button>
              <button type="submit" form="form-categoria" className="boton" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </>
          }
        >
          <form id="form-categoria" className="formulario" onSubmit={guardar}>
            <label className="campo campo--ancho">
              <span>Nombre</span>
              <input
                value={formulario.nombre}
                onChange={(evento) => setFormulario({ ...formulario, nombre: evento.target.value })}
                placeholder="Ej. Cuidado capilar"
                maxLength={30}
                required
              />
            </label>

            <label className="campo campo--ancho">
              <span>Descripción</span>
              <textarea
                rows={2}
                value={formulario.descripcion}
                onChange={(evento) => setFormulario({ ...formulario, descripcion: evento.target.value })}
                maxLength={100}
                placeholder="Opcional"
              />
            </label>
          </form>
        </Modal>
      )}
    </div>
  );
}
