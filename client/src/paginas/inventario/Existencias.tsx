/**
 * Existencias: listado paginado del inventario con filtros y ajuste de stock
 * mínimo/ubicación.
 *
 * Las unidades no se editan desde acá: el modal solo cambia el mínimo y la
 * ubicación, y remite a Ingreso de mercadería para sumar stock con su
 * movimiento de kardex.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Categoria, ItemInventario, Paginado } from '../../api/tipos.ts';
import { Aviso, Modal, Paginacion, SinResultados } from '../../componentes/ui.tsx';
import { useSesion } from '../../sesion/contexto.tsx';
import { bs, fechaCorta, numero } from '../../utils/formato.ts';

/**
 * Estado del modal de ajuste.
 * - `item`: la fila tal como vino de la API (incluye stock actual y precio).
 * - `stockMinimo` y `ubicacion`: valores en texto mientras se editan.
 */
interface Ajuste {
  item: ItemInventario;
  stockMinimo: string;
  ubicacion: string;
}

/**
 * Pestaña de existencias.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: filtros, tabla con el estado de stock y el modal de ajuste.
 */
export default function Existencias() {
  const { puede } = useSesion();
  const [busqueda, setBusqueda] = useState('');
  const [q, setQ] = useState('');
  const [categoria, setCategoria] = useState('');
  const [soloBajoStock, setSoloBajoStock] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Paginado<ItemInventario> | null>(null);
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ajuste, setAjuste] = useState<Ajuste | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [recarga, setRecarga] = useState(0);

  // Retrasa 350 ms la búsqueda y vuelve a la página 1 al cambiarla.
  useEffect(() => {
    const temporizador = setTimeout(() => {
      setQ(busqueda.trim());
      setPagina(1);
    }, 350);

    return () => clearTimeout(temporizador);
  }, [busqueda]);

  // Categorías para el filtro. Si falla, el listado sigue andando sin filtro.
  useEffect(() => {
    api
      .get<{ datos: Categoria[] }>('/categorias')
      .then((respuesta) => setCategorias(respuesta.datos))
      .catch(() => undefined);
  }, []);

  // Listado paginado: se rehace al cambiar filtros, página o recarga.
  // La bandera `activo` descarta respuestas viejas.
  useEffect(() => {
    let activo = true;
    setCargando(true);

    const parametros = new URLSearchParams();
    if (q) parametros.set('q', q);
    if (categoria) parametros.set('categoria', categoria);
    if (soloBajoStock) parametros.set('bajo_stock', 'true');
    parametros.set('pagina', String(pagina));
    parametros.set('limite', '12');

    api
      .get<Paginado<ItemInventario>>(`/inventario?${parametros.toString()}`)
      .then((respuesta) => {
        if (!activo) return;
        setDatos(respuesta);
        setError(null);
      })
      .catch((problema) => {
        if (activo) setError(problema instanceof ErrorApi ? problema.message : 'No se pudo cargar el inventario');
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [q, categoria, soloBajoStock, pagina, recarga]);

  /**
   * Guarda el ajuste del modal.
   *
   * Envía solo `stock_minimo` y `ubicacion` (vacía se manda como `null`). El
   * stock actual no viaja: el servidor lo rechazaría o lo ignoraría porque
   * las unidades solo cambian por kardex.
   */
  async function guardarAjuste(evento: FormEvent) {
    evento.preventDefault();
    if (!ajuste) return;

    setGuardando(true);
    setError(null);

    try {
      await api.put(`/inventario/${ajuste.item.producto_id}`, {
        stock_minimo: Number(ajuste.stockMinimo),
        ubicacion: ajuste.ubicacion.trim() || null,
      });
      setAviso(`Se actualizó ${ajuste.item.nombre}`);
      setAjuste(null);
      setRecarga((valor) => valor + 1);
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo actualizar el inventario');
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
          <div className="filtros">
            <input
              type="search"
              value={busqueda}
              onChange={(evento) => setBusqueda(evento.target.value)}
              placeholder="Buscar por código, nombre o marca"
              aria-label="Buscar en el inventario"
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
                <option key={item.id} value={item.nombre}>
                  {item.nombre}
                </option>
              ))}
            </select>
            <label className="casilla">
              <input
                type="checkbox"
                checked={soloBajoStock}
                onChange={(evento) => {
                  setSoloBajoStock(evento.target.checked);
                  setPagina(1);
                }}
              />
              Solo bajo stock
            </label>
          </div>
        </div>

        {cargando && !datos ? (
          <SinResultados>Cargando existencias…</SinResultados>
        ) : !datos || datos.datos.length === 0 ? (
          <SinResultados>No hay productos que coincidan con los filtros.</SinResultados>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Categoría</th>
                  <th>Existencias</th>
                  <th>Ubicación</th>
                  <th>Vence</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {datos.datos.map((item) => (
                  <tr key={item.producto_id}>
                    <td>
                      <strong>{item.nombre}</strong>
                      <span className="tabla__secundario">
                        {item.codigo} · {item.marca}
                      </span>
                    </td>
                    <td>{item.categoria}</td>
                    <td>
                      <strong>{numero(item.stock_actual)}</strong>
                      <span className="tabla__secundario">mín. {item.stock_minimo}</span>
                    </td>
                    <td>{item.ubicacion ?? '—'}</td>
                    <td>
                      {item.fecha_vencimiento ? (
                        <span className={item.fecha_vencimiento ? '' : 'texto-suave'}>
                          {fechaCorta(item.fecha_vencimiento)}
                        </span>
                      ) : (
                        <span className="texto-suave">—</span>
                      )}
                    </td>
                    <td>
                      <div className="acciones-fila">
                        {item.bajo_stock && <span className="etiqueta etiqueta--alerta">Reponer</span>}
                        {puede('inventario', 'editar') && (
                          <button
                            type="button"
                            className="boton--texto"
                            onClick={() =>
                              setAjuste({
                                item,
                                stockMinimo: String(item.stock_minimo),
                                ubicacion: item.ubicacion ?? '',
                              })
                            }
                          >
                            Ajustar
                          </button>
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

      {ajuste && (
        <Modal
          titulo={`Ajustar ${ajuste.item.nombre}`}
          descripcion={`Existencias actuales: ${ajuste.item.stock_actual} u. · Precio de venta ${bs(ajuste.item.precio_venta)}`}
          onCerrar={() => setAjuste(null)}
          pie={
            <>
              <button type="button" className="boton boton--fantasma" onClick={() => setAjuste(null)}>
                Cancelar
              </button>
              <button type="submit" form="form-ajuste" className="boton" disabled={guardando}>
                {guardando ? 'Guardando…' : 'Guardar'}
              </button>
            </>
          }
        >
          <form id="form-ajuste" className="formulario" onSubmit={guardarAjuste}>
            <label className="campo">
              <span>Stock mínimo</span>
              <input
                type="number"
                min="0"
                value={ajuste.stockMinimo}
                onChange={(evento) => setAjuste({ ...ajuste, stockMinimo: evento.target.value })}
                required
              />
            </label>

            <label className="campo">
              <span>Ubicación</span>
              <input
                value={ajuste.ubicacion}
                onChange={(evento) => setAjuste({ ...ajuste, ubicacion: evento.target.value })}
                placeholder="Ej. Estante 3"
                maxLength={30}
              />
            </label>

            <p className="texto-suave campo--ancho">
              Para sumar unidades usá la pestaña <strong>Ingreso de mercadería</strong>: así queda el
              movimiento registrado en el kardex.
            </p>
          </form>
        </Modal>
      )}
    </div>
  );
}
