import { useEffect, useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Devolucion, Paginado, VentaDetalle, VentaResumen } from '../../api/tipos.ts';
import { Aviso, Modal } from '../../componentes/ui.tsx';
import { bs, fechaCorta } from '../../utils/formato.ts';

interface Props {
  onCerrar: () => void;
  onCreada: (devolucion: Devolucion) => void;
}

export default function NuevaDevolucion({ onCerrar, onCreada }: Props) {
  const [ventas, setVentas] = useState<VentaResumen[]>([]);
  const [ventaId, setVentaId] = useState('');
  const [venta, setVenta] = useState<VentaDetalle | null>(null);
  const [detalleId, setDetalleId] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api
      .get<Paginado<VentaResumen>>('/ventas?estado=registrada&limite=50')
      .then((respuesta) => setVentas(respuesta.datos))
      .catch(() => setError('No se pudo cargar el historial de ventas'));
  }, []);

  useEffect(() => {
    if (!ventaId) {
      setVenta(null);
      setDetalleId('');
      return;
    }

    api
      .get<{ datos: VentaDetalle }>(`/ventas/${ventaId}`)
      .then((respuesta) => {
        setVenta(respuesta.datos);
        setDetalleId(respuesta.datos.items[0] ? String(respuesta.datos.items[0].id) : '');
        setCantidad('1');
      })
      .catch(() => setError('No se pudo cargar la venta seleccionada'));
  }, [ventaId]);

  const linea = venta?.items.find((item) => item.id === Number(detalleId));

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setGuardando(true);

    try {
      const respuesta = await api.post<{ datos: Devolucion }>('/devoluciones', {
        venta_id: Number(ventaId),
        detalle_venta_id: Number(detalleId),
        cantidad: Number(cantidad),
        motivo: motivo.trim(),
      });

      onCreada(respuesta.datos);
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo registrar la solicitud');
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo="Nueva solicitud de devolución"
      descripcion="El plazo para devolver lo define el parámetro del sistema. La solicitud queda pendiente de evaluación."
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="boton boton--fantasma" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" form="form-devolucion" className="boton" disabled={guardando || !linea}>
            {guardando ? 'Registrando…' : 'Registrar solicitud'}
          </button>
        </>
      }
    >
      <form id="form-devolucion" className="formulario" onSubmit={enviar}>
        <label className="campo campo--ancho">
          <span>Venta</span>
          <select value={ventaId} onChange={(evento) => setVentaId(evento.target.value)} required>
            <option value="">Selecciona la venta</option>
            {ventas.map((item) => (
              <option key={item.id} value={item.id}>
                N.º {item.numero} · {fechaCorta(item.fecha)} · {item.cliente ?? 'Consumidor final'} ·{' '}
                {bs(item.total)}
              </option>
            ))}
          </select>
        </label>

        {venta && (
          <>
            <label className="campo campo--ancho">
              <span>Producto a devolver</span>
              <select value={detalleId} onChange={(evento) => setDetalleId(evento.target.value)} required>
                {venta.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.codigo} · {item.producto} ({item.cantidad} u. · {bs(item.precio_unitario)})
                  </option>
                ))}
              </select>
            </label>

            <label className="campo">
              <span>Cantidad</span>
              <input
                type="number"
                min="1"
                max={linea?.cantidad ?? 1}
                value={cantidad}
                onChange={(evento) => setCantidad(evento.target.value)}
                required
              />
            </label>

            <label className="campo">
              <span>Motivo</span>
              <input
                value={motivo}
                onChange={(evento) => setMotivo(evento.target.value)}
                placeholder="Ej. Producto vencido"
                maxLength={100}
                required
              />
            </label>
          </>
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
