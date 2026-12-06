/**
 * Catálogo de productos: búsqueda, filtros, paginación, alta/edición y baja
 * lógica (no se borra: se cambia `activo`).
 *
 * Cada cambio de filtro vuelve a la primera página y cada acción que modifica
 * datos incrementa `recarga`, que dispara de nuevo la consulta del listado y
 * de las listas auxiliares.
 */
import { useEffect, useState } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Categoria, Paginado, Producto, Proveedor } from '../../api/tipos.ts';
import { Aviso, Paginacion, SinResultados } from '../../componentes/ui.tsx';
import { useSesion } from '../../sesion/contexto.tsx';
import { bs, numero } from '../../utils/formato.ts';
import FormularioProducto from './FormularioProducto.tsx';

/**
 * Filtro de estado.
 * `todos` no envía el parámetro `activo`, así el backend no filtra.
 */
type Estado = 'activos' | 'inactivos' | 'todos';

/**
 * Listado paginado de productos con sus acciones.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: filtros, tabla, paginador y el modal de alta/edición.
 *
 * Los botones de crear y editar se ocultan sin permiso; el listado en sí ya
 * lo garantiza la ruta (sin `productos/ver` no se llega a esta pantalla).
 */
export default function Catalogo() {
  const { puede } = useSesion();
  const [busqueda, setBusqueda] = useState('');
  const [q, setQ] = useState('');
  const [categoria, setCategoria] = useState('');
  const [estado, setEstado] = useState<Estado>('activos');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Paginado<Producto> | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [modal, setModal] = useState<{ producto: Producto | null } | null>(null);
  const [recarga, setRecarga] = useState(0);
  const [ocupado, setOcupado] = useState<number | null>(null);

  // Retrasa 350 ms la búsqueda: se pide la API cuando la persona deja de
  // escribir, no en cada tecla, y cualquier búsqueda nueva vuelve a la página 1.
  useEffect(() => {
    const temporizador = setTimeout(() => {
      setQ(busqueda.trim());
      setPagina(1);
    }, 350);

    return () => clearTimeout(temporizador);
  }, [busqueda]);

  // Categorías y proveedores alimentan los filtros y el formulario. Se releen
  // cuando cambia `recarga` porque el modal puede haber creado alguno.
  useEffect(() => {
    Promise.all([
      api.get<{ datos: Categoria[] }>('/categorias'),
      api.get<{ datos: Proveedor[] }>('/proveedores'),
    ])
      .then(([listaCategorias, listaProveedores]) => {
        setCategorias(listaCategorias.datos);
        setProveedores(listaProveedores.datos);
      })
      .catch(() => undefined);
  }, [recarga]);

  // Listado paginado: se rehace cuando cambian filtros, página o recarga.
  // La bandera `activo` descarta la respuesta de una petición vieja si los
  // filtros cambiaron mientras estaba en vuelo.
  useEffect(() => {
    let activo = true;
    setCargando(true);

    const parametros = new URLSearchParams();
    if (q) parametros.set('q', q);
    if (categoria) parametros.set('categoria_id', categoria);
    if (estado !== 'todos') parametros.set('activo', String(estado === 'activos'));
    parametros.set('pagina', String(pagina));
    parametros.set('limite', '10');

    api
      .get<Paginado<Producto>>(`/productos?${parametros.toString()}`)
      .then((respuesta) => {
        if (!activo) return;
        setDatos(respuesta);
        setError(null);
      })
      .catch((problema) => {
        if (!activo) return;
        setError(problema instanceof ErrorApi ? problema.message : 'No se pudo cargar el catálogo');
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [q, categoria, estado, pagina, recarga]);

  /**
   * Da de baja o reactiva el producto.
   *
   * Recibe: el producto de la fila.
   * Envía `{ activo }` al endpoint de estado (el servidor hace la baja lógica)
   * y, si sale bien, avisa y recarga el listado. `ocupado` deshabilita el botón
   * de esa fila mientras la petición está en curso.
   */
  async function alternarEstado(producto: Producto) {
    setOcupado(producto.id);
    setError(null);

    try {
      await api.patch(`/productos/${producto.id}/estado`, { activo: !producto.activo });
      setAviso(producto.activo ? `${producto.nombre} quedó dado de baja` : `${producto.nombre} se reactivó`);
      setRecarga((valor) => valor + 1);
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo cambiar el estado');
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="pila">
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      <article className="tarjeta">
        <div className="barra-herramientas">
          <div className="filtros">
            <input
              type="search"
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
              placeholder="Buscar por código, nombre o marca"
              aria-label="Buscar productos"
            />
            <select
              value={categoria}
              onChange={(evento) => {
                setCategoria(evento.target.value);
                setPagina(1);
              }}
              aria-label="Filtrar por categoría"
            >
              <option value="">Todas las categorías</option>
              {categorias.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre}
                </option>
              ))}
            </select>
            <select
              value={estado}
              onChange={(evento) => {
                setEstado(evento.target.value as Estado);
                setPagina(1);
              }}
              aria-label="Filtrar por estado"
            >
              <option value="activos">Solo activos</option>
              <option value="inactivos">Solo dados de baja</option>
              <option value="todos">Todos</option>
            </select>
          </div>

          {puede('productos', 'crear') && (
            <button type="button" className="boton" onClick={() => setModal({ producto: null })}>
              + Nuevo producto
            </button>
          )}
        </div>

        {cargando && !datos ? (
          <SinResultados>Cargando productos…</SinResultados>
        ) : !datos || datos.datos.length === 0 ? (
          <SinResultados>No encontramos productos con esos filtros.</SinResultados>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Producto</th>
                  <th>Categoría</th>
                  <th>Precios</th>
                  <th>Stock</th>
                  <th>Estado</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {datos.datos.map((producto) => (
                  <tr key={producto.id}>
                    <td className="tabla__codigo">{producto.codigo}</td>
                    <td>
                      <strong>{producto.nombre}</strong>
                      <span className="tabla__secundario">{producto.marca}</span>
                    </td>
                    <td>{producto.categoria.nombre}</td>
                    <td>
                      <span className="tabla__secundario">Compra {bs(producto.precioCompra)}</span>
                      <strong>{bs(producto.precioVenta)}</strong>
                    </td>
                    <td>
                      <strong>{numero(producto.inventario.stockActual)}</strong>
                      <span className="tabla__secundario">mín. {producto.inventario.stockMinimo}</span>
                    </td>
                    <td>
                      {!producto.activo ? (
                        <span className="etiqueta etiqueta--neutra">De baja</span>
                      ) : producto.inventario.bajoStock ? (
                        <span className="etiqueta etiqueta--alerta">Bajo stock</span>
                      ) : (
                        <span className="etiqueta etiqueta--exito">Activo</span>
                      )}
                    </td>
                    <td>
                      <div className="acciones-fila">
                        {puede('productos', 'editar') && (
                          <>
                            <button
                              type="button"
                              className="boton--texto"
                              onClick={() => setModal({ producto })}
                            >
                              Editar
                            </button>
                            <button
                              type="button"
                              className="boton--texto"
                              disabled={ocupado === producto.id}
                              onClick={() => void alternarEstado(producto)}
                            >
                              {producto.activo ? 'Dar de baja' : 'Reactivar'}
                            </button>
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

      {modal && (
        <FormularioProducto
          producto={modal.producto}
          categorias={categorias}
          proveedores={proveedores}
          onCerrar={() => setModal(null)}
          onGuardado={(mensaje) => {
            setModal(null);
            setAviso(mensaje);
            setRecarga((valor) => valor + 1);
          }}
        />
      )}
    </div>
  );
}
