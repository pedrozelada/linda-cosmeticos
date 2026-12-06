/**
 * Componentes reutilizables de interfaz: modal, paginación, aviso y estado de
 * lista vacía.
 *
 * No conocen la API ni los módulos: reciben datos y callbacks, así las
 * páginas no repiten el mismo markup en cada listado.
 */
import { useEffect, type ReactNode } from 'react';

/**
 * Contenido y comportamiento del modal.
 * - `titulo` y `descripcion`: cabecera; la descripción es opcional.
 * - `children`: cuerpo (formulario o texto).
 * - `pie`: botones de acción; si falta, el modal no dibuja pie.
 * - `onCerrar`: se llama al cerrar por Escape, clic fuera o botón ×.
 */
interface PropsModal {
  titulo: string;
  descripcion?: string;
  children: ReactNode;
  pie?: ReactNode;
  onCerrar: () => void;
}

/**
 * Diálogo con cierre por Escape, clic fuera y botón ×.
 *
 * Recibe las props de `PropsModal`.
 * Renderiza: el fondo oscuro y el diálogo con `role="dialog"` y `aria-modal`.
 *
 * El cierre por fondo escucha `onMouseDown` y compara con `currentTarget`, no
 * `onClick`: así seleccionar texto dentro del modal y soltar afuera no lo
 * cierra por accidente.
 */
export function Modal({ titulo, descripcion, children, pie, onCerrar }: PropsModal) {
  useEffect(() => {
    const alPresionar = (evento: KeyboardEvent) => {
      if (evento.key === 'Escape') onCerrar();
    };

    document.addEventListener('keydown', alPresionar);
    return () => document.removeEventListener('keydown', alPresionar);
  }, [onCerrar]);

  return (
    <div
      className="modal-fondo"
      role="presentation"
      onMouseDown={(evento) => {
        if (evento.target === evento.currentTarget) onCerrar();
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="modal__cabecera">
          <div>
            <h3>{titulo}</h3>
            {descripcion && <p className="texto-suave">{descripcion}</p>}
          </div>
          <button type="button" className="modal__cerrar" onClick={onCerrar} aria-label="Cerrar">
            ×
          </button>
        </div>

        {children}

        {pie && <div className="modal__pie">{pie}</div>}
      </div>
    </div>
  );
}

/**
 * Datos del paginador.
 * - `pagina` y `totalPaginas`: posición actual y último página disponible.
 * - `total`: cantidad de registros, para el texto "N registros".
 * - `alCambiar`: recibe la página pedida (la validación de límites ya la hizo
 *   el botón que se deshabilita).
 */
interface PropsPaginacion {
  pagina: number;
  totalPaginas: number;
  total: number;
  alCambiar: (pagina: number) => void;
}

/**
 * Pie de listado con el rango visible y los botones anterior/siguiente.
 *
 * Recibe las props de `PropsPaginacion`.
 * Renderiza: nada si `total` es 0 (no tiene sentido paginar un listado vacío);
 * si no, el texto de posición y los dos botones, deshabilitados en los extremos.
 */
export function Paginacion({ pagina, totalPaginas, total, alCambiar }: PropsPaginacion) {
  if (total === 0) return null;

  return (
    <div className="paginacion">
      <span>
        Página {pagina} de {totalPaginas} · {total} registro{total === 1 ? '' : 's'}
      </span>
      <div className="paginacion__botones">
        <button
          type="button"
          className="boton boton--fantasma boton--chico"
          onClick={() => alCambiar(pagina - 1)}
          disabled={pagina <= 1}
        >
          Anterior
        </button>
        <button
          type="button"
          className="boton boton--fantasma boton--chico"
          onClick={() => alCambiar(pagina + 1)}
          disabled={pagina >= totalPaginas}
        >
          Siguiente
        </button>
      </div>
    </div>
  );
}

/**
 * Mensaje de éxito o error de una pantalla.
 * Recibe `tipo` (`'ok'` o `'error'`) y el texto como `children`.
 */
export function Aviso({ tipo, children }: { tipo: 'ok' | 'error'; children: ReactNode }) {
  return <p className={tipo === 'ok' ? 'aviso-ok' : 'aviso aviso--error'}>{children}</p>;
}

/** Texto para listados vacíos o mientras carga; recibe el mensaje como `children`. */
export function SinResultados({ children }: { children: ReactNode }) {
  return <p className="vacio-lista">{children}</p>;
}
