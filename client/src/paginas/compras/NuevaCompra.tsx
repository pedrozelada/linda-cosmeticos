import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { CompraDetalle, Paginado, Producto, Proveedor } from '../../api/tipos.ts';
import { Aviso, Modal } from '../../componentes/ui.tsx';
import { bs } from '../../utils/formato.ts';

interface Linea {
  clave: number;
  productoId: string;
  cantidad: string;
  precio: string;
}

let consecutivo = 1;

const lineaVacia = (): Linea => ({ clave: consecutivo++, productoId: '', cantidad: '1', precio: '' });

interface Props {
  proveedores: Proveedor[];
  onCerrar: () => void;
  onCreada: (compra: CompraDetalle) => void;
}

export default function NuevaCompra({ proveedores, onCerrar, onCreada }: Props) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [proveedorId, setProveedorId] = useState('');
  const [observacion, setObservacion] = useState('');
  const [lineas, setLineas] = useState<Linea[]>([lineaVacia()]);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api
      .get<Paginado<Producto>>('/productos?limite=100&activo=true')
      .then((respuesta) => setProductos(respuesta.datos))
      .catch(() => setError('No se pudo cargar el catálogo'));
  }, []);

  const total = useMemo(
    () =>
      lineas.reduce((suma, linea) => {
        const producto = productos.find((item) => item.id === Number(linea.productoId));
        const precio = Number(linea.precio || producto?.precioCompra || 0);
        return suma + precio * Number(linea.cantidad || 0);
      }, 0),
    [lineas, productos]
  );

  function actualizar(clave: number, campo: keyof Linea, valor: string) {
    setLineas((previas) =>
      previas.map((linea) => (linea.clave === clave ? { ...linea, [campo]: valor } : linea))
    );
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setGuardando(true);

    try {
      const respuesta = await api.post<{ datos: CompraDetalle }>('/compras', {
        proveedor_id: Number(proveedorId),
        observacion: observacion.trim() || undefined,
        items: lineas
          .filter((linea) => linea.productoId)
          .map((linea) => ({
            producto_id: Number(linea.productoId),
            cantidad: Number(linea.cantidad),
            ...(linea.precio ? { precio_unitario: Number(linea.precio) } : {}),
          })),
      });

      onCreada(respuesta.datos);
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo registrar la compra');
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo="Nueva solicitud de compra"
      descripcion="Queda pendiente de aprobación antes de que la mercadería pueda ingresar."
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="boton boton--fantasma" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" form="form-compra" className="boton" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Registrar solicitud'}
          </button>
        </>
      }
    >
      <form id="form-compra" onSubmit={enviar}>
        <div className="formulario">
          <label className="campo">
            <span>Proveedor</span>
            <select value={proveedorId} onChange={(evento) => setProveedorId(evento.target.value)} required>
              <option value="">Selecciona un proveedor</option>
              {proveedores.map((proveedor) => (
                <option key={proveedor.id} value={proveedor.id}>
                  {proveedor.nombreEmpresa}
                </option>
              ))}
            </select>
          </label>

          <label className="campo">
            <span>Observación</span>
            <input
              value={observacion}
              onChange={(evento) => setObservacion(evento.target.value)}
              placeholder="Ej. Reposición mensual"
              maxLength={150}
            />
          </label>
        </div>

        <div className="lineas">
          {lineas.map((linea, indice) => {
            const producto = productos.find((item) => item.id === Number(linea.productoId));

            return (
              <div className="linea-ingreso" key={linea.clave}>
                <label className="campo">
                  <span>Producto {indice + 1}</span>
                  <select
                    value={linea.productoId}
                    onChange={(evento) => actualizar(linea.clave, 'productoId', evento.target.value)}
                    required
                  >
                    <option value="">Selecciona un producto</option>
                    {productos.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.codigo} · {item.nombre}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="campo">
                  <span>Cantidad</span>
                  <input
                    type="number"
                    min="1"
                    value={linea.cantidad}
                    onChange={(evento) => actualizar(linea.clave, 'cantidad', evento.target.value)}
                    required
                  />
                </label>

                <label className="campo">
                  <span>Costo unitario</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={linea.precio}
                    onChange={(evento) => actualizar(linea.clave, 'precio', evento.target.value)}
                    placeholder={producto ? String(producto.precioCompra) : 'Opcional'}
                  />
                </label>

                <button
                  type="button"
                  className="boton--texto linea-ingreso__quitar"
                  onClick={() =>
                    setLineas((previas) => (previas.length === 1 ? previas : previas.filter((item) => item.clave !== linea.clave)))
                  }
                  disabled={lineas.length === 1}
                >
                  Quitar
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          className="boton boton--fantasma boton--chico"
          onClick={() => setLineas((previas) => [...previas, lineaVacia()])}
        >
          + Agregar otro producto
        </button>

        <div className="totales">
          <div>
            <span>Total solicitado</span>
            <strong>{bs(total)}</strong>
          </div>
        </div>

        {error && <Aviso tipo="error">{error}</Aviso>}
      </form>
    </Modal>
  );
}
