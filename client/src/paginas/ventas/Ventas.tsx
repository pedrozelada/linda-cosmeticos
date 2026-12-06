/**
 * Módulo Ventas: historial con filtros y pestaña de nueva venta.
 *
 * La anulación se confirma en un modal porque es irreversible desde la
 * interfaz: el servidor devuelve el stock al inventario y anula la factura.
 * La venta no se borra; queda en estado `anulada`.
 */
import { useEffect, useState } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Paginado, VentaResumen } from '../../api/tipos.ts';
import { Aviso, Modal, Paginacion, SinResultados } from '../../componentes/ui.tsx';
import { useSesion } from '../../sesion/contexto.tsx';
import { bs, fechaHora } from '../../utils/formato.ts';
import DetalleVenta from './DetalleVenta.tsx';
import NuevaVenta from './NuevaVenta.tsx';

/** Claves de las dos pestañas del módulo. */
type Pestana = 'historial' | 'nueva';

/**
 * Historial de ventas y acceso al punto de venta.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: pestañas, filtros, tabla con paginador, el detalle en modal y la
 * confirmación de anulación.
 *
 * La pestaña "Nueva venta" y el botón de anular se ocultan sin permiso; el
 * backend igual rechaza la operación si se intenta por otro camino.
 */
export default function Ventas() {
  const { puede } = useSesion();
  const [pestana, setPestana] = useState<Pestana>('historial');
  const [busqueda, setBusqueda] = useState('');
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('');
  const [modalidad, setModalidad] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Paginado<VentaResumen> | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ver, setVer] = useState<number | null>(null);
  const [anular, setAnular] = useState<VentaResumen | null>(null);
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

  // Historial paginado: se rehace al cambiar filtros, página o recarga.
  // La bandera `activo` descarta respuestas viejas si los filtros cambiaron.
  useEffect(() => {
    let activo = true;
    setCargando(true);

    const parametros = new URLSearchParams();
    if (q) parametros.set('q', q);
    if (estado) parametros.set('estado', estado);
    if (modalidad) parametros.set('modalidad', modalidad);
    if (desde) parametros.set('desde', desde);
    if (hasta) parametros.set('hasta', hasta);
    parametros.set('pagina', String(pagina));
    parametros.set('limite', '12');

    api
      .get<Paginado<VentaResumen>>(`/ventas?${parametros.toString()}`)
      .then((respuesta) => {
        if (!activo) return;
        setDatos(respuesta);
        setError(null);
      })
      .catch((problema) => {
        if (activo) setError(problema instanceof ErrorApi ? problema.message : 'No se pudo cargar el historial');
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [q, estado, modalidad, desde, hasta, pagina, recarga]);

  /**
   * Anula la venta confirmada en el modal.
   *
   * Envía el PATCH sin cuerpo; el servidor decide si se puede anular (solo
   * ventas `registrada`), reintegra el stock y anula la factura. Después del
   * aviso se recarga el historial para ver el estado nuevo.
   */
  async function confirmarAnulacion() {
    if (!anular) return;

    setProcesando(true);
    setError(null);

    try {
      await api.patch(`/ventas/${anular.id}/anular`);
      setAviso(`Venta N.º ${anular.numero} anulada: el stock volvió al inventario y la factura quedó anulada`);
      setAnular(null);
      setRecarga((valor) => valor + 1);
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo anular la venta');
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
          aria-selected={pestana === 'historial'}
          className={`pestana${pestana === 'historial' ? ' pestana--activa' : ''}`}
          onClick={() => setPestana('historial')}
        >
          Historial
        </button>
        {puede('ventas', 'crear') && (
          <button
            type="button"
            role="tab"
            aria-selected={pestana === 'nueva'}
            className={`pestana${pestana === 'nueva' ? ' pestana--activa' : ''}`}
            onClick={() => setPestana('nueva')}
          >
            Nueva venta
          </button>
        )}
      </div>

      {pestana === 'nueva' && puede('ventas', 'crear') ? (
        <NuevaVenta />
      ) : (
        <article className="tarjeta">
          <div className="barra-herramientas">
            <div className="filtros">
              <input
                type="search"
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
                placeholder="Buscar por N.º, cliente o NIT"
                aria-label="Buscar ventas"
              />
              <select value={estado} onChange={(evento) => { setEstado(evento.target.value); setPagina(1); }} aria-label="Estado">
                <option value="">Todas</option>
                <option value="registrada">Registradas</option>
                <option value="anulada">Anuladas</option>
              </select>
              <select value={modalidad} onChange={(evento) => { setModalidad(evento.target.value); setPagina(1); }} aria-label="Modalidad">
                <option value="">Toda modalidad</option>
                <option value="mostrador">Mostrador</option>
                <option value="linea">Pedido en línea</option>
              </select>
              <input type="date" value={desde} onChange={(evento) => { setDesde(evento.target.value); setPagina(1); }} aria-label="Desde" />
              <input type="date" value={hasta} onChange={(evento) => { setHasta(evento.target.value); setPagina(1); }} aria-label="Hasta" />
            </div>

            {puede('ventas', 'crear') && (
              <button type="button" className="boton" onClick={() => setPestana('nueva')}>
                + Nueva venta
              </button>
            )}
          </div>

          {cargando && !datos ? (
            <SinResultados>Cargando ventas…</SinResultados>
          ) : !datos || datos.datos.length === 0 ? (
            <SinResultados>No hay ventas con esos filtros.</SinResultados>
          ) : (
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>N.º</th>
                    <th>Fecha</th>
                    <th>Cliente</th>
                    <th>Atendió</th>
                    <th>Total</th>
                    <th>Factura</th>
                    <th>Estado</th>
                    <th aria-label="Acciones" />
                  </tr>
                </thead>
                <tbody>
                  {datos.datos.map((venta) => (
                    <tr key={venta.id}>
                      <td className="tabla__codigo">{venta.numero}</td>
                      <td className="tabla__fecha">{fechaHora(venta.fecha)}</td>
                      <td>{venta.cliente ?? 'Consumidor final'}</td>
                      <td>{venta.vendedor}</td>
                      <td>
                        <strong>{bs(venta.total)}</strong>
                        <span className="tabla__secundario">{venta.items} ítem(s)</span>
                      </td>
                      <td>
                        N.º {venta.factura_numero ?? '—'}
                        <span className="tabla__secundario">{venta.factura_estado ?? ''}</span>
                      </td>
                      <td>
                        <span className={`etiqueta ${venta.estado === 'anulada' ? 'etiqueta--alerta' : 'etiqueta--exito'}`}>
                          {venta.estado === 'anulada' ? 'Anulada' : 'Registrada'}
                        </span>
                      </td>
                      <td>
                        <div className="acciones-fila">
                          <button type="button" className="boton--texto" onClick={() => setVer(venta.id)}>
                            Ver
                          </button>
                          {puede('ventas', 'eliminar') && venta.estado === 'registrada' && (
                            <button type="button" className="boton--texto" onClick={() => setAnular(venta)}>
                              Anular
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
      )}

      {ver !== null && <DetalleVenta ventaId={ver} onCerrar={() => setVer(null)} />}

      {anular && (
        <Modal
          titulo={`Anular la venta N.º ${anular.numero}`}
          descripcion="Se devuelven las unidades al inventario y la factura queda anulada. Esta acción no se puede deshacer."
          onCerrar={() => setAnular(null)}
          pie={
            <>
              <button type="button" className="boton boton--fantasma" onClick={() => setAnular(null)}>
                Cancelar
              </button>
              <button type="button" className="boton" onClick={confirmarAnulacion} disabled={procesando}>
                {procesando ? 'Anulando…' : 'Anular venta'}
              </button>
            </>
          }
        >
          <p className="texto-suave">
            Total de la venta: <strong>{bs(anular.total)}</strong> · {anular.items} ítem(s)
          </p>
        </Modal>
      )}
    </div>
  );
}
