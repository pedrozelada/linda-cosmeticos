/**
 * Módulo Compras: listado con filtros y las transiciones de estado (aprobar,
 * recibir y anular), cada una con su confirmación.
 *
 * Qué acciones se ofrecen depende del estado de la compra y del permiso: la
 * interfaz no deja llegar a un paso inválido, pero la validación real (y el
 * mensaje de error) vienen del servidor.
 */
import { useEffect, useState } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { CompraDetalle, CompraResumen, Paginado, Proveedor } from '../../api/tipos.ts';
import { Aviso, Modal, Paginacion, SinResultados } from '../../componentes/ui.tsx';
import { useSesion } from '../../sesion/contexto.tsx';
import { bs, fechaCorta } from '../../utils/formato.ts';
import DetalleCompra from './DetalleCompra.tsx';
import NuevaCompra from './NuevaCompra.tsx';

/**
 * Nombre y color de cada estado de compra.
 * El estado `registrada` de la API se muestra como "Recibida", que es lo que
 * significa para quien usa el sistema.
 */
const ESTADOS: Array<{ valor: string; nombre: string; estilo: string }> = [
  { valor: 'pendiente', nombre: 'Pendiente', estilo: 'etiqueta--aviso' },
  { valor: 'aprobada', nombre: 'Aprobada', estilo: 'etiqueta--neutra' },
  { valor: 'registrada', nombre: 'Recibida', estilo: 'etiqueta--exito' },
  { valor: 'anulada', nombre: 'Anulada', estilo: 'etiqueta--alerta' },
];

/** Acción pendiente de confirmar sobre una compra, con la fila que la originó. */
type Accion = { tipo: 'aprobar' | 'recepcion' | 'anular'; compra: CompraResumen };

/**
 * Listado y gestión de compras.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: filtros, tabla con acciones, el detalle en modal, el alta de
 * solicitud y la confirmación de la transición elegida.
 */
export default function Compras() {
  const { puede } = useSesion();
  const [estado, setEstado] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [pagina, setPagina] = useState(1);
  const [datos, setDatos] = useState<Paginado<CompraResumen> | null>(null);
  const [proveedores, setProveedores] = useState<Proveedor[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ver, setVer] = useState<number | null>(null);
  const [nueva, setNueva] = useState(false);
  const [accion, setAccion] = useState<Accion | null>(null);
  const [procesando, setProcesando] = useState(false);
  const [recarga, setRecarga] = useState(0);

  // Proveedores para el filtro del listado y para el modal de alta. Si la
  // consulta falla, el listado sigue funcionando sin ese filtro.
  useEffect(() => {
    api
      .get<{ datos: Proveedor[] }>('/proveedores')
      .then((respuesta) => setProveedores(respuesta.datos))
      .catch(() => undefined);
  }, []);

  // Listado paginado: se rehace al cambiar filtros, página o recarga.
  // La bandera `activo` descarta la respuesta de una petición vieja.
  useEffect(() => {
    let activo = true;
    setCargando(true);

    const parametros = new URLSearchParams();
    if (estado) parametros.set('estado', estado);
    if (proveedor) parametros.set('proveedor_id', proveedor);
    if (desde) parametros.set('desde', desde);
    if (hasta) parametros.set('hasta', hasta);
    parametros.set('pagina', String(pagina));
    parametros.set('limite', '12');

    api
      .get<Paginado<CompraResumen>>(`/compras?${parametros.toString()}`)
      .then((respuesta) => {
        if (!activo) return;
        setDatos(respuesta);
        setError(null);
      })
      .catch((problema) => {
        if (activo) setError(problema instanceof ErrorApi ? problema.message : 'No se pudieron cargar las compras');
      })
      .finally(() => {
        if (activo) setCargando(false);
      });

    return () => {
      activo = false;
    };
  }, [estado, proveedor, desde, hasta, pagina, recarga]);

  /**
   * Ejecuta la transición confirmada en el modal.
   *
   * Arma la ruta según el tipo (aprobar, recepcion, anular) y hace el PATCH
   * sin cuerpo. El mensaje de éxito describe el efecto real: la recepción suma
   * stock y kardex; la anulación solo cambia el estado. Si el servidor rechaza
   * el paso, se muestra su mensaje y la compra queda como estaba.
   */
  async function ejecutar() {
    if (!accion) return;

    const rutas = {
      aprobar: `/compras/${accion.compra.id}/aprobar`,
      recepcion: `/compras/${accion.compra.id}/recepcion`,
      anular: `/compras/${accion.compra.id}/anular`,
    };

    const mensajes = {
      aprobar: `Compra N.º ${accion.compra.numero} aprobada`,
      recepcion: `Mercadería de la compra N.º ${accion.compra.numero} recibida: el stock y el kardex quedaron actualizados`,
      anular: `Compra N.º ${accion.compra.numero} anulada`,
    };

    setProcesando(true);
    setError(null);

    try {
      await api.patch(rutas[accion.tipo]);
      setAviso(mensajes[accion.tipo]);
      setAccion(null);
      setRecarga((valor) => valor + 1);
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo completar la acción');
    } finally {
      setProcesando(false);
    }
  }

  /** Estilo y nombre del estado para la tabla, con respaldo si llega uno nuevo. */
  const estiloEstado = (valor: string) => ESTADOS.find((item) => item.valor === valor)?.estilo ?? 'etiqueta--neutra';
  const nombreEstado = (valor: string) => ESTADOS.find((item) => item.valor === valor)?.nombre ?? valor;

  return (
    <div className="pila">
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      <article className="tarjeta">
        <div className="barra-herramientas">
          <div className="filtros">
            <select value={estado} onChange={(evento) => { setEstado(evento.target.value); setPagina(1); }} aria-label="Estado">
              <option value="">Todos los estados</option>
              {ESTADOS.map((item) => (
                <option key={item.valor} value={item.valor}>
                  {item.nombre}
                </option>
              ))}
            </select>
            <select value={proveedor} onChange={(evento) => { setProveedor(evento.target.value); setPagina(1); }} aria-label="Proveedor">
              <option value="">Todos los proveedores</option>
              {proveedores.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombreEmpresa}
                </option>
              ))}
            </select>
            <input type="date" value={desde} onChange={(evento) => { setDesde(evento.target.value); setPagina(1); }} aria-label="Desde" />
            <input type="date" value={hasta} onChange={(evento) => { setHasta(evento.target.value); setPagina(1); }} aria-label="Hasta" />
          </div>

          {puede('compras', 'crear') && (
            <button type="button" className="boton" onClick={() => setNueva(true)}>
              + Nueva solicitud
            </button>
          )}
        </div>

        {cargando && !datos ? (
          <SinResultados>Cargando compras…</SinResultados>
        ) : !datos || datos.datos.length === 0 ? (
          <SinResultados>No hay compras con esos filtros.</SinResultados>
        ) : (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>N.º</th>
                  <th>Proveedor</th>
                  <th>Fecha</th>
                  <th>Ítems</th>
                  <th>Total</th>
                  <th>Estado</th>
                  <th aria-label="Acciones" />
                </tr>
              </thead>
              <tbody>
                {datos.datos.map((compra) => (
                  <tr key={compra.id}>
                    <td className="tabla__codigo">{compra.numero}</td>
                    <td>
                      <strong>{compra.proveedor}</strong>
                      <span className="tabla__secundario">Solicitó {compra.solicitado_por}</span>
                    </td>
                    <td className="tabla__fecha">{fechaCorta(compra.fecha)}</td>
                    <td>{compra.items}</td>
                    <td>
                      <strong>{bs(compra.total)}</strong>
                    </td>
                    <td>
                      <span className={`etiqueta ${estiloEstado(compra.estado)}`}>{nombreEstado(compra.estado)}</span>
                    </td>
                    <td>
                      <div className="acciones-fila">
                        <button type="button" className="boton--texto" onClick={() => setVer(compra.id)}>
                          Ver
                        </button>
                        {puede('compras', 'editar') && compra.estado === 'pendiente' && (
                          <button
                            type="button"
                            className="boton--texto"
                            onClick={() => setAccion({ tipo: 'aprobar', compra })}
                          >
                            Aprobar
                          </button>
                        )}
                        {puede('compras', 'editar') && compra.estado === 'aprobada' && (
                          <button
                            type="button"
                            className="boton--texto"
                            onClick={() => setAccion({ tipo: 'recepcion', compra })}
                          >
                            Recibir
                          </button>
                        )}
                        {puede('compras', 'eliminar') &&
                          (compra.estado === 'pendiente' || compra.estado === 'aprobada') && (
                            <button
                              type="button"
                              className="boton--texto"
                              onClick={() => setAccion({ tipo: 'anular', compra })}
                            >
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

      {ver !== null && <DetalleCompra compraId={ver} onCerrar={() => setVer(null)} />}

      {nueva && (
        <NuevaCompra
          proveedores={proveedores}
          onCerrar={() => setNueva(false)}
          onCreada={(compra: CompraDetalle) => {
            setNueva(false);
            setAviso(`Solicitud N.º ${compra.numero} registrada y pendiente de aprobación`);
            setRecarga((valor) => valor + 1);
          }}
        />
      )}

      {accion && (
        <Modal
          titulo={
            accion.tipo === 'aprobar'
              ? `Aprobar la compra N.º ${accion.compra.numero}`
              : accion.tipo === 'recepcion'
                ? `Recibir la compra N.º ${accion.compra.numero}`
                : `Anular la compra N.º ${accion.compra.numero}`
          }
          descripcion={
            accion.tipo === 'aprobar'
              ? 'Una compra aprobada queda habilitada para recibir la mercadería.'
              : accion.tipo === 'recepcion'
                ? 'Se suman las cantidades al inventario, se registra el kardex y se actualiza el costo del producto.'
                : 'La compra no podrá recibirse. Solo se anulan compras que todavía no ingresaron.'
          }
          onCerrar={() => setAccion(null)}
          pie={
            <>
              <button type="button" className="boton boton--fantasma" onClick={() => setAccion(null)}>
                Cancelar
              </button>
              <button type="button" className="boton" onClick={ejecutar} disabled={procesando}>
                {procesando ? 'Procesando…' : 'Confirmar'}
              </button>
            </>
          }
        >
          <p className="texto-suave">
            Proveedor: <strong>{accion.compra.proveedor}</strong> · Total {bs(accion.compra.total)} ·{' '}
            {accion.compra.items} ítem(s)
          </p>
        </Modal>
      )}
    </div>
  );
}
