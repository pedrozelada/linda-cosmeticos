/**
 * Detalle de una compra en un modal: datos de gestión, líneas y total.
 * Es de solo lectura; las transiciones se hacen desde el listado.
 */
import { useEffect, useState } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { CompraDetalle } from '../../api/tipos.ts';
import { Aviso, Modal } from '../../componentes/ui.tsx';
import { bs, fechaHora } from '../../utils/formato.ts';

/** Nombre legible de cada estado; `registrada` se muestra como "Recibida". */
const NOMBRE_ESTADO: Record<string, string> = {
  pendiente: 'Pendiente',
  aprobada: 'Aprobada',
  registrada: 'Recibida',
  anulada: 'Anulada',
};

/**
 * Props del detalle.
 * - `compraId`: id de la compra a pedir.
 * - `onCerrar`: cierra el modal.
 */
interface Props {
  compraId: number;
  onCerrar: () => void;
}

/**
 * Carga y muestra una compra.
 *
 * Recibe las props descritas arriba.
 * Renderiza: estado, responsables, fechas, líneas y total; mientras carga
 * muestra un texto y, si falla, el error de la API.
 */
export default function DetalleCompra({ compraId, onCerrar }: Props) {
  const [compra, setCompra] = useState<CompraDetalle | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ datos: CompraDetalle }>(`/compras/${compraId}`)
      .then((respuesta) => setCompra(respuesta.datos))
      .catch((problema) => setError(problema instanceof ErrorApi ? problema.message : 'No se pudo cargar la compra'));
  }, [compraId]);

  return (
    <Modal
      titulo={compra ? `Compra N.º ${compra.numero}` : 'Detalle de la compra'}
      descripcion={compra ? `${compra.proveedor} · ${fechaHora(compra.fecha)}` : undefined}
      onCerrar={onCerrar}
      pie={
        <button type="button" className="boton" onClick={onCerrar}>
          Cerrar
        </button>
      }
    >
      {error && <Aviso tipo="error">{error}</Aviso>}
      {!compra && !error && <p className="texto-suave">Cargando…</p>}

      {compra && (
        <div className="pila">
          <dl className="datos-grid">
            <div>
              <dt>Estado</dt>
              <dd>{NOMBRE_ESTADO[compra.estado] ?? compra.estado}</dd>
            </div>
            <div>
              <dt>Solicitó</dt>
              <dd>{compra.solicitado_por}</dd>
            </div>
            <div>
              <dt>Aprobó</dt>
              <dd>{compra.aprobado_por ?? '—'}</dd>
            </div>
            <div>
              <dt>Recibida</dt>
              <dd>{compra.fecha_recepcion ? fechaHora(compra.fecha_recepcion) : '—'}</dd>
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
              {compra.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.producto}</strong>
                    <span className="tabla__secundario">{item.codigo}</span>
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
              <strong>{bs(compra.total)}</strong>
            </div>
          </div>

          {compra.observacion && <p className="texto-suave">Observación: {compra.observacion}</p>}
        </div>
      )}
    </Modal>
  );
}
