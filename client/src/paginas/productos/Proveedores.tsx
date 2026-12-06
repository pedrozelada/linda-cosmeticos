/**
 * Pestaña de proveedores: listado con la cantidad de productos que abastece
 * cada uno y alta/edición en un modal.
 *
 * El NIT es la identidad del proveedor: la API rechaza duplicados y el modal
 * lo recuerda en su descripción.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Proveedor } from '../../api/tipos.ts';
import { Aviso, Modal, SinResultados } from '../../componentes/ui.tsx';
import { useSesion } from '../../sesion/contexto.tsx';
import { numero } from '../../utils/formato.ts';

/**
 * Datos del modal.
 * `id` en `null` significa alta; con un número, edición de ese proveedor.
 * Los campos son texto porque así los edita el usuario.
 */
interface Formulario {
  id: number | null;
  nombreEmpresa: string;
  nit: string;
  telefono: string;
  email: string;
}

/**
 * Pestaña de proveedores.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: la tabla, el botón de alta y el modal de edición.
 */
export default function Proveedores() {
  const { puede } = useSesion();
  const [datos, setDatos] = useState<Proveedor[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [formulario, setFormulario] = useState<Formulario | null>(null);
  const [guardando, setGuardando] = useState(false);

  /**
   * Vuelve a pedir el listado completo de proveedores.
   *
   * Sin paginación por la misma razón que las categorías: son pocos y se
   * necesitan todos en el selector de compras.
   */
  function cargar() {
    setCargando(true);
    api
      .get<{ datos: Proveedor[] }>('/proveedores')
      .then((respuesta) => setDatos(respuesta.datos))
      .catch((problema) => setError(problema instanceof ErrorApi ? problema.message : 'No se pudieron cargar los proveedores'))
      .finally(() => setCargando(false));
  }

  useEffect(cargar, []);

  /**
   * Crea o actualiza el proveedor.
   *
   * Recibe el evento del formulario y lo cancela.
   * Envía los datos con los contactos vacíos omitidos y, si la API acepta,
   * cierra el modal y recarga. Un NIT repetido vuelve como 409 y se muestra
   * en el aviso sin perder lo escrito.
   */
  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (!formulario) return;

    setGuardando(true);
    setError(null);

    const cuerpo = {
      nombre_empresa: formulario.nombreEmpresa.trim(),
      nit: formulario.nit.trim(),
      telefono: formulario.telefono.trim() || undefined,
      email: formulario.email.trim() || undefined,
    };

    try {
      if (formulario.id) {
        await api.put(`/proveedores/${formulario.id}`, cuerpo);
        setAviso('Proveedor actualizado');
      } else {
        await api.post('/proveedores', cuerpo);
        setAviso('Proveedor registrado');
      }

      setFormulario(null);
      cargar();
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo guardar el proveedor');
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
            <h3>Proveedores</h3>
            <p className="texto-suave">A quién se le solicita la mercadería que entra al inventario.</p>
          </div>

          {puede('productos', 'crear') && (
            <button
              type="button"
              className="boton"
              onClick={() =>
                setFormulario({ id: null, nombreEmpresa: '', nit: '', telefono: '', email: '' })
              }
            >
              + Nuevo proveedor
            </button>
          )}
        </div>

        {cargando ? (
          <SinResultados>Cargando proveedores…</SinResultados>
        ) : datos.length === 0 ? (
          <SinResultados>Todavía no hay proveedores registrados.</SinResultados>
        ) : (
          <table className="tabla">
            <thead>
              <tr>
                <th>Empresa</th>
                <th>NIT</th>
                <th>Contacto</th>
                <th>Productos</th>
                <th aria-label="Acciones" />
              </tr>
            </thead>
            <tbody>
              {datos.map((proveedor) => (
                <tr key={proveedor.id}>
                  <td>
                    <strong>{proveedor.nombreEmpresa}</strong>
                  </td>
                  <td className="tabla__codigo">{proveedor.nit}</td>
                  <td>
                    <span>{proveedor.telefono ?? '—'}</span>
                    <span className="tabla__secundario">{proveedor.email ?? 'Sin correo'}</span>
                  </td>
                  <td>{numero(proveedor.productos)}</td>
                  <td>
                    <div className="acciones-fila">
                      {puede('productos', 'editar') && (
                        <button
                          type="button"
                          className="boton--texto"
                          onClick={() =>
                            setFormulario({
                              id: proveedor.id,
                              nombreEmpresa: proveedor.nombreEmpresa,
                              nit: proveedor.nit,
                              telefono: proveedor.telefono ?? '',
                              email: proveedor.email ?? '',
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
          titulo={formulario.id ? 'Editar proveedor' : 'Nuevo proveedor'}
          descripcion="El NIT identifica al proveedor y no puede repetirse."
          onCerrar={() => setFormulario(null)}
          pie={
            <>
              <button type="button" className="boton boton--fantasma" onClick={() => setFormulario(null)}>
                Cancelar
              </button>
              <button type="submit" form="form-proveedor" className="boton" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </>
          }
        >
          <form id="form-proveedor" className="formulario" onSubmit={guardar}>
            <label className="campo campo--ancho">
              <span>Nombre de la empresa</span>
              <input
                value={formulario.nombreEmpresa}
                onChange={(evento) => setFormulario({ ...formulario, nombreEmpresa: evento.target.value })}
                placeholder="Ej. Distribuidora Belleza SRL"
                maxLength={50}
                required
              />
            </label>

            <label className="campo">
              <span>NIT</span>
              <input
                value={formulario.nit}
                onChange={(evento) => setFormulario({ ...formulario, nit: evento.target.value })}
                maxLength={12}
                required
              />
            </label>

            <label className="campo">
              <span>Teléfono</span>
              <input
                value={formulario.telefono}
                onChange={(evento) => setFormulario({ ...formulario, telefono: evento.target.value })}
                maxLength={15}
              />
            </label>

            <label className="campo campo--ancho">
              <span>Correo</span>
              <input
                type="email"
                value={formulario.email}
                onChange={(evento) => setFormulario({ ...formulario, email: evento.target.value })}
                placeholder="contacto@empresa.com"
                maxLength={80}
              />
            </label>
          </form>
        </Modal>
      )}
    </div>
  );
}
