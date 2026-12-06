/**
 * Comprobante de una venta en un modal: líneas, totales y datos de factura.
 * Es de solo lectura: no permite editar ni anular desde acá.
 */
import { useEffect, useState } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { VentaDetalle as Venta } from '../../api/tipos.ts';
import { Aviso, Modal } from '../../componentes/ui.tsx';
import { bs, fechaHora } from '../../utils/formato.ts';

/**
 * Props del detalle.
 * - `ventaId`: id de la venta a pedir.
 * - `onCerrar`: cierra el modal.
 */
interface Props {
  ventaId: number;
  onCerrar: () => void;
}

/**
 * Carga y muestra una venta.
 *
 * Recibe las props descritas arriba.
 * Renderiza: el modal con la cabecera, las líneas y los totales; mientras
 * carga muestra un texto y, si falla, el error de la API.
 *
 * Se pide siempre al abrir, en lugar de recibir la fila del listado: así el
 * comprobante muestra el estado actual de la venta, no el de la tabla.
 */
export default function DetalleVenta({ ventaId, onCerrar }: Props) {
  const [venta, setVenta] = useState<Venta | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ datos: Venta }>(`/ventas/${ventaId}`)
      .then((respuesta) => setVenta(respuesta.datos))
      .catch((problema) => setError(problema instanceof ErrorApi ? problema.message : 'No se pudo cargar la venta'));
  }, [ventaId]);

  return (
    <Modal
      titulo={venta ? `Venta N.º ${venta.numero}` : 'Detalle de la venta'}
      descripcion={venta ? `${fechaHora(venta.fecha)} · ${venta.modalidad === 'linea' ? 'Pedido en línea' : 'Mostrador'}` : undefined}
      onCerrar={onCerrar}
      pie={
        <button type="button" className="boton" onClick={onCerrar}>
          Cerrar
        </button>
      }
    >
      {error && <Aviso tipo="error">{error}</Aviso>}

      {!venta && !error && <p className="texto-suave">Cargando…</p>}

      {venta && (
        <div className="pila">
          <dl className="datos-grid">
            <div>
              <dt>Cliente</dt>
              <dd>{venta.cliente ?? 'Consumidor final'}</dd>
            </div>
            <div>
              <dt>NIT</dt>
              <dd>{venta.factura_nit ?? venta.nit ?? '—'}</dd>
            </div>
            <div>
              <dt>Atendida por</dt>
              <dd>{venta.vendedor}</dd>
            </div>
            <div>
              <dt>Estado</dt>
              <dd>
                <span className={`etiqueta ${venta.estado === 'anulada' ? 'etiqueta--alerta' : 'etiqueta--exito'}`}>
                  {venta.estado === 'anulada' ? 'Anulada' : 'Registrada'}
                </span>
              </dd>
            </div>
          </dl>

          <table className="tabla">
            <thead>
              <tr>
                <th>Producto</th>
                <th>Cantidad</th>
                <th>Precio</th>
                <th>Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {venta.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.producto}</strong>
                    <span className="tabla__secundario">
                      {item.codigo} · {item.marca}
                    </span>
                  </td>
                  <td>{item.cantidad}</td>
                  <td>{bs(item.precio_unitario)}</td>
                  <td>{bs(item.subtotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="totales">
            <div>
              <span>Total</span>
              <strong>{bs(venta.total)}</strong>
            </div>
            <div>
              <span>Pagado</span>
              <strong>{bs(venta.monto_pagado)}</strong>
            </div>
            <div>
              <span>Cambio</span>
              <strong>{bs(venta.cambio)}</strong>
            </div>
          </div>

          <p className="texto-suave">
            Factura N.º {venta.factura_numero ?? '—'} ·{' '}
            {venta.factura_estado === 'anulada' ? 'anulada' : 'emitida'}
            {venta.factura_razon_social ? ` · ${venta.factura_razon_social}` : ''}
          </p>
        </div>
      )}
    </Modal>
  );
}
