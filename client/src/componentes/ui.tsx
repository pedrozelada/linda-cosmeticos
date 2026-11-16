import { useEffect, type ReactNode } from 'react';

interface PropsModal {
  titulo: string;
  descripcion?: string;
  children: ReactNode;
  pie?: ReactNode;
  onCerrar: () => void;
}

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

interface PropsPaginacion {
  pagina: number;
  totalPaginas: number;
  total: number;
  alCambiar: (pagina: number) => void;
}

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

export function Aviso({ tipo, children }: { tipo: 'ok' | 'error'; children: ReactNode }) {
  return <p className={tipo === 'ok' ? 'aviso-ok' : 'aviso aviso--error'}>{children}</p>;
}

export function SinResultados({ children }: { children: ReactNode }) {
  return <p className="vacio-lista">{children}</p>;
}
