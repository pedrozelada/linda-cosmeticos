/**
 * Modal de gestión de una devolución: muestra un formulario distinto según la
 * acción (evaluar, autorizar, rechazar o completar).
 *
 * Un solo componente evita cuatro modales casi iguales; lo que cambia es qué
 * campos se piden y a qué endpoint se envía. El estado de la devolución lo
 * vuelve a validar el servidor.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Devolucion, Paginado, Producto } from '../../api/tipos.ts';
import { Aviso, Modal } from '../../componentes/ui.tsx';
import { bs } from '../../utils/formato.ts';

/** Pasos que se pueden ejecutar sobre una devolución. */
export type AccionDevolucion = 'evaluar' | 'autorizar' | 'rechazar' | 'completar';

/**
 * Props del modal.
 * - `devolucion`: la fila del listado, con producto, cantidades y montos.
 * - `accion`: qué paso se va a ejecutar.
 * - `onCerrar`: cierra sin enviar.
 * - `onHecho`: recibe el mensaje de éxito para el aviso del listado.
 */
interface Props {
  devolucion: Devolucion;
  accion: AccionDevolucion;
  onCerrar: () => void;
  onHecho: (mensaje: string) => void;
}

/** Título del modal para cada acción. */
const TITULOS: Record<AccionDevolucion, string> = {
  evaluar: 'Evaluar la solicitud',
  autorizar: 'Autorizar la devolución',
  rechazar: 'Rechazar la solicitud',
  completar: 'Registrar la devolución',
};

/**
 * Modal de gestión.
 *
 * Recibe las props descritas arriba.
 * Renderiza: el formulario de la acción elegida y el resumen de lo que va a
 * pasar (monto del reembolso, producto del cambio o reingreso de unidades).
 *
 * La cantidad nueva del cambio arranca en la cantidad devuelta, que es el
 * valor que usa el servidor si no se envía otro.
 */
export default function GestionDevolucion({ devolucion, accion, onCerrar, onHecho }: Props) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [resultado, setResultado] = useState('');
  const [procede, setProcede] = useState(true);
  const [motivoRechazo, setMotivoRechazo] = useState('');
  const [tipoOperacion, setTipoOperacion] = useState<'reembolso' | 'cambio'>('reembolso');
  const [productoNuevo, setProductoNuevo] = useState('');
  const [cantidadNueva, setCantidadNueva] = useState(String(devolucion.cantidad));
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Solo la autorización necesita el catálogo (para elegir el producto del
  // cambio). Evaluar, rechazar y completar no piden datos extra.
  useEffect(() => {
    if (accion !== 'autorizar') return;

    api
      .get<Paginado<Producto>>('/productos?limite=100&activo=true')
      .then((respuesta) => setProductos(respuesta.datos))
      .catch(() => undefined);
  }, [accion]);

  /**
   * Envía el PATCH de la acción elegida.
   *
   * Cuerpos por acción:
   * - evaluar: resultado, `procede` y, solo si no procede, el motivo.
   * - autorizar: reembolso sin más datos, o cambio con producto y cantidad.
   * - rechazar: motivo obligatorio.
   * - completar: sin cuerpo; el servidor reingresa y descuenta stock.
   * Al terminar llama a `onHecho` con el mensaje que corresponde al resultado.
   */
  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setGuardando(true);

    try {
      if (accion === 'evaluar') {
        await api.patch(`/devoluciones/${devolucion.id}/evaluar`, {
          resultado_evaluacion: resultado.trim(),
          procede,
          ...(procede ? {} : { motivo_rechazo: motivoRechazo.trim() }),
        });
        onHecho(
          procede
            ? `Devolución N.º ${devolucion.numero} evaluada: puede autorizarse`
            : `Devolución N.º ${devolucion.numero} rechazada`
        );
      } else if (accion === 'autorizar') {
        await api.patch(`/devoluciones/${devolucion.id}/autorizar`, {
          tipo_operacion: tipoOperacion,
          ...(tipoOperacion === 'cambio'
            ? { producto_nuevo_id: Number(productoNuevo), cantidad_nueva: Number(cantidadNueva) }
            : {}),
        });
        onHecho(
          tipoOperacion === 'reembolso'
            ? `Devolución N.º ${devolucion.numero} autorizada con reembolso`
            : `Devolución N.º ${devolucion.numero} autorizada como cambio`
        );
      } else if (accion === 'rechazar') {
        await api.patch(`/devoluciones/${devolucion.id}/rechazar`, { motivo_rechazo: motivoRechazo.trim() });
        onHecho(`Devolución N.º ${devolucion.numero} rechazada`);
      } else {
        await api.patch(`/devoluciones/${devolucion.id}/completar`);
        onHecho(
          `Devolución N.º ${devolucion.numero} registrada: el inventario y el kardex quedaron actualizados`
        );
      }
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo completar la acción');
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo={TITULOS[accion]}
      descripcion={`Devolución N.º ${devolucion.numero} · ${devolucion.producto} × ${devolucion.cantidad} u.`}
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="boton boton--fantasma" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" form="form-gestion" className="boton" disabled={guardando}>
            {guardando ? 'Procesando…' : 'Confirmar'}
          </button>
        </>
      }
    >
      <form id="form-gestion" className="formulario" onSubmit={enviar}>
        {accion === 'evaluar' && (
          <>
            <label className="campo campo--ancho">
              <span>Resultado de la evaluación</span>
              <input
                value={resultado}
                onChange={(evento) => setResultado(evento.target.value)}
                placeholder="Ej. Se verificó que el producto está vencido"
                maxLength={100}
                required
              />
            </label>

            <div className="campo campo--ancho">
              <span>¿Procede la devolución?</span>
              <div className="opciones">
                <label className={`opcion${procede ? ' opcion--activa' : ''}`}>
                  <input type="radio" checked={procede} onChange={() => setProcede(true)} />
                  Procede
                </label>
                <label className={`opcion${!procede ? ' opcion--activa' : ''}`}>
                  <input type="radio" checked={!procede} onChange={() => setProcede(false)} />
                  No procede
                </label>
              </div>
            </div>

            {!procede && (
              <label className="campo campo--ancho">
                <span>Motivo del rechazo</span>
                <input
                  value={motivoRechazo}
                  onChange={(evento) => setMotivoRechazo(evento.target.value)}
                  maxLength={100}
                  required
                />
              </label>
            )}
          </>
        )}

        {accion === 'autorizar' && (
          <>
            <div className="campo campo--ancho">
              <span>Tipo de operación</span>
              <div className="opciones">
                <label className={`opcion${tipoOperacion === 'reembolso' ? ' opcion--activa' : ''}`}>
                  <input type="radio" checked={tipoOperacion === 'reembolso'} onChange={() => setTipoOperacion('reembolso')} />
                  Reembolso
                </label>
                <label className={`opcion${tipoOperacion === 'cambio' ? ' opcion--activa' : ''}`}>
                  <input type="radio" checked={tipoOperacion === 'cambio'} onChange={() => setTipoOperacion('cambio')} />
                  Cambio de producto
                </label>
              </div>
            </div>

            {tipoOperacion === 'reembolso' ? (
              <p className="texto-suave campo--ancho">
                Se reembolsarán <strong>{bs(devolucion.precio_unitario * devolucion.cantidad)}</strong> al
                cliente.
              </p>
            ) : (
              <>
                <label className="campo">
                  <span>Producto nuevo</span>
                  <select
                    value={productoNuevo}
                    onChange={(evento) => setProductoNuevo(evento.target.value)}
                    required
                  >
                    <option value="">Selecciona un producto</option>
                    {productos.map((producto) => (
                      <option key={producto.id} value={producto.id}>
                        {producto.codigo} · {producto.nombre} ({producto.inventario.stockActual} u.)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="campo">
                  <span>Cantidad a entregar</span>
                  <input
                    type="number"
                    min="1"
                    value={cantidadNueva}
                    onChange={(evento) => setCantidadNueva(evento.target.value)}
                    required
                  />
                </label>
              </>
            )}
          </>
        )}

        {accion === 'rechazar' && (
          <label className="campo campo--ancho">
            <span>Motivo del rechazo</span>
            <input value={motivoRechazo} onChange={(evento) => setMotivoRechazo(evento.target.value)} maxLength={100} required />
          </label>
        )}

        {accion === 'completar' && (
          <p className="texto-suave campo--ancho">
            Se reingresa <strong>{devolucion.cantidad} u.</strong> de {devolucion.producto} al inventario
            {devolucion.tipo_operacion === 'cambio'
              ? ` y se descuenta el producto del cambio (${devolucion.producto_nuevo ?? 'sin definir'}).`
              : devolucion.tipo_operacion === 'reembolso'
                ? ` y se registra el reembolso de ${bs(devolucion.monto_reembolso ?? 0)}.`
                : '.'}
          </p>
        )}

        {error && (
          <div className="campo--ancho">
            <Aviso tipo="error">{error}</Aviso>
          </div>
        )}
      </form>
    </Modal>
  );
}
