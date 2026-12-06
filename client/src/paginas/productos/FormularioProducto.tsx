/**
 * Formulario de alta/edición de producto en un modal.
 *
 * El stock inicial solo se envía al crear; en la edición, el mínimo y la
 * ubicación van por el endpoint de inventario y únicamente si la persona tiene
 * `inventario/editar`. Las unidades nunca se editan desde acá: se mueven por
 * kardex (ingreso, venta, devolución).
 */
import { useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Categoria, Producto, Proveedor } from '../../api/tipos.ts';
import { Aviso, Modal } from '../../componentes/ui.tsx';
import { useSesion } from '../../sesion/contexto.tsx';

/**
 * Props del formulario.
 * - `producto`: el producto a editar o `null` para crear uno nuevo.
 * - `categorias` y `proveedores`: listas ya cargadas por el catálogo.
 * - `onCerrar`: cierra el modal sin guardar.
 * - `onGuardado`: recibe el mensaje de confirmación para el aviso del listado.
 */
interface Props {
  producto: Producto | null;
  categorias: Categoria[];
  proveedores: Proveedor[];
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}

/**
 * Valores del formulario como texto, tal como los escribe el usuario.
 * Se convierten a número o `null` recién al enviar, para no pelear con los
 * campos vacíos mientras se edita.
 */
interface Formulario {
  codigo: string;
  nombre: string;
  marca: string;
  descripcion: string;
  categoria_id: string;
  proveedor_id: string;
  precio_compra: string;
  precio_venta: string;
  fecha_vencimiento: string;
  stock_inicial: string;
  stock_minimo: string;
  ubicacion: string;
}

/**
 * Formulario de producto.
 *
 * Recibe las props descritas arriba.
 * Renderiza: el modal con los campos; el stock inicial solo aparece al crear.
 *
 * `puedeEditarStock` decide si al guardar una edición se hace también el PUT
 * de inventario. Sin ese permiso, el mínimo y la ubicación quedan visibles
 * pero no se envían.
 */
export default function FormularioProducto({ producto, categorias, proveedores, onCerrar, onGuardado }: Props) {
  const { puede } = useSesion();
  const editando = Boolean(producto);
  const puedeEditarStock = puede('inventario', 'editar');

  const [datos, setDatos] = useState<Formulario>({
    codigo: producto?.codigo ?? '',
    nombre: producto?.nombre ?? '',
    marca: producto?.marca ?? '',
    descripcion: producto?.descripcion ?? '',
    categoria_id: producto ? String(producto.categoria.id) : '',
    proveedor_id: producto?.proveedor ? String(producto.proveedor.id) : '',
    precio_compra: producto ? String(producto.precioCompra) : '',
    precio_venta: producto ? String(producto.precioVenta) : '',
    fecha_vencimiento: producto?.fechaVencimiento ?? '',
    stock_inicial: '0',
    stock_minimo: producto ? String(producto.inventario.stockMinimo) : '8',
    ubicacion: producto?.inventario.ubicacion ?? '',
  });

  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  /**
   * Actualiza un campo del formulario.
   * Recibe el nombre del campo y el valor nuevo; el resto del estado se
   * conserva con el spread.
   */
  function cambiar(campo: keyof Formulario, valor: string) {
    setDatos((previos) => ({ ...previos, [campo]: valor }));
  }

  /**
   * Crea el producto o actualiza sus datos y, si corresponde, su inventario.
   *
   * Recibe el evento del formulario y lo cancela.
   * Al crear manda todo junto en un POST (producto + stock inicial + mínimo).
   * Al editar hace dos peticiones seguidas: primero el producto y después el
   * inventario. No son una transacción, así que si la segunda falla los datos
   * del producto ya quedaron guardados y el modal muestra ese error.
   */
  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setGuardando(true);

    const cuerpo = {
      codigo: datos.codigo.trim(),
      nombre: datos.nombre.trim(),
      marca: datos.marca.trim(),
      descripcion: datos.descripcion.trim() || null,
      categoria_id: Number(datos.categoria_id),
      proveedor_id: datos.proveedor_id ? Number(datos.proveedor_id) : null,
      precio_compra: Number(datos.precio_compra),
      precio_venta: Number(datos.precio_venta),
      fecha_vencimiento: datos.fecha_vencimiento || null,
    };

    try {
      if (producto) {
        await api.put(`/productos/${producto.id}`, cuerpo);

        if (puedeEditarStock) {
          await api.put(`/inventario/${producto.id}`, {
            stock_minimo: Number(datos.stock_minimo),
            ubicacion: datos.ubicacion.trim() || null,
          });
        }
        onGuardado(`Producto ${cuerpo.nombre} actualizado`);
      } else {
        await api.post('/productos', {
          ...cuerpo,
          stock_inicial: Number(datos.stock_inicial),
          stock_minimo: Number(datos.stock_minimo),
          ubicacion: datos.ubicacion.trim() || null,
        });
        onGuardado(`Producto ${cuerpo.nombre} registrado`);
      }
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo guardar el producto');
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo={editando ? 'Editar producto' : 'Nuevo producto'}
      descripcion={
        editando ? 'Los cambios se reflejan en el catálogo y en el inventario.' : 'El código debe ser único.'
      }
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="boton boton--fantasma" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" form="form-producto" className="boton" disabled={guardando}>
            {guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Registrar producto'}
          </button>
        </>
      }
    >
      <form id="form-producto" className="formulario" onSubmit={enviar}>
        <label className="campo">
          <span>Código</span>
          <input
            value={datos.codigo}
            onChange={(evento) => cambiar('codigo', evento.target.value)}
            placeholder="Ej. LAB-001"
            required
            maxLength={20}
          />
        </label>

        <label className="campo">
          <span>Marca</span>
          <input
            value={datos.marca}
            onChange={(evento) => cambiar('marca', evento.target.value)}
            placeholder="Ej. Vogue"
            required
            maxLength={40}
          />
        </label>

        <label className="campo campo--ancho">
          <span>Nombre del producto</span>
          <input
            value={datos.nombre}
            onChange={(evento) => cambiar('nombre', evento.target.value)}
            placeholder="Ej. Labial mate larga duración"
            required
            maxLength={50}
          />
        </label>

        <label className="campo">
          <span>Categoría</span>
          <select
            value={datos.categoria_id}
            onChange={(evento) => cambiar('categoria_id', evento.target.value)}
            required
          >
            <option value="">Selecciona una categoría</option>
            {categorias.map((categoria) => (
              <option key={categoria.id} value={categoria.id}>
                {categoria.nombre}
              </option>
            ))}
          </select>
        </label>

        <label className="campo">
          <span>Proveedor</span>
          <select value={datos.proveedor_id} onChange={(evento) => cambiar('proveedor_id', evento.target.value)}>
            <option value="">Sin proveedor</option>
            {proveedores.map((proveedor) => (
              <option key={proveedor.id} value={proveedor.id}>
                {proveedor.nombreEmpresa}
              </option>
            ))}
          </select>
        </label>

        <label className="campo">
          <span>Precio de compra (Bs)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={datos.precio_compra}
            onChange={(evento) => cambiar('precio_compra', evento.target.value)}
            required
          />
        </label>

        <label className="campo">
          <span>Precio de venta (Bs)</span>
          <input
            type="number"
            min="0"
            step="0.01"
            value={datos.precio_venta}
            onChange={(evento) => cambiar('precio_venta', evento.target.value)}
            required
          />
        </label>

        <label className="campo">
          <span>Fecha de vencimiento</span>
          <input
            type="date"
            value={datos.fecha_vencimiento}
            onChange={(evento) => cambiar('fecha_vencimiento', evento.target.value)}
          />
        </label>

        {!editando && (
          <label className="campo">
            <span>Stock inicial</span>
            <input
              type="number"
              min="0"
              value={datos.stock_inicial}
              onChange={(evento) => cambiar('stock_inicial', evento.target.value)}
            />
          </label>
        )}

        <label className="campo">
          <span>Stock mínimo</span>
          <input
            type="number"
            min="0"
            value={datos.stock_minimo}
            onChange={(evento) => cambiar('stock_minimo', evento.target.value)}
          />
        </label>

        <label className="campo">
          <span>Ubicación</span>
          <input
            value={datos.ubicacion}
            onChange={(evento) => cambiar('ubicacion', evento.target.value)}
            placeholder="Ej. Vitrina 2"
            maxLength={30}
          />
        </label>

        <label className="campo campo--ancho">
          <span>Descripción</span>
          <textarea
            rows={2}
            value={datos.descripcion}
            onChange={(evento) => cambiar('descripcion', evento.target.value)}
            placeholder="Detalle opcional del producto"
            maxLength={150}
          />
        </label>

        {error && (
          <div className="campo--ancho">
            <Aviso tipo="error">{error}</Aviso>
          </div>
        )}
      </form>
    </Modal>
  );
}
