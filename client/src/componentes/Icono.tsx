/**
 * Icono SVG de la interfaz: cada nombre del dominio corresponde a un trazo
 * definido aquí, así los módulos solo guardan el nombre y no markup.
 *
 * Es un componente sin estado ni dependencias: dibuja un `path` dentro de un
 * `viewBox` de 24×24 y hereda el color del texto.
 */
import type { NombreIcono } from '../dominio/modulos.ts';

/** Trazos (atributo `d`) de cada icono, dibujados en una grilla de 24×24. */
const TRAZOS: Record<NombreIcono, string> = {
  panel: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  productos: 'M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5zM3.5 7.5 12 12l8.5-4.5M12 12v9',
  inventario: 'M12 3 3 7.5v9L12 21l9-4.5v-9zM3 7.5 12 12l9-4.5M7.5 5.2v9.3M16.5 5.2v9.3',
  compras: 'M3 4h2l2.4 10.2a2 2 0 0 0 2 1.6h7.5a2 2 0 0 0 2-1.6L20.5 7H6M10 20a1 1 0 1 0 0-.01M18 20a1 1 0 1 0 0-.01',
  ventas: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9.5 8h5M9.5 12h5',
  devoluciones: 'M4 9a8 8 0 1 1 2.3 8M4 4v5h5',
  reportes: 'M4 20V4M4 20h16M8 16V10M12 16V6M16 16v-4M20 16v-7',
  usuarios: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM2.5 20a6.5 6.5 0 0 1 13 0M17 4.5a3 3 0 0 1 0 6M18 14a5 5 0 0 1 3.5 6',
  salir: 'M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 8l-4 4 4 4M6 12h9',
  alerta: 'M12 4 2.5 20h19zM12 9v5M12 17.5v.01',
  reloj: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5.2l3.2 2',
  dinero: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
};

/**
 * Props del icono.
 * - `nombre`: cuál de los trazos de `TRAZOS` se dibuja.
 * - `tamano`: lado en píxeles; por defecto 20, que es el tamaño del menú.
 */
interface Props {
  nombre: NombreIcono;
  tamano?: number;
}

/**
 * Dibuja el icono con el color del texto (`currentColor`).
 *
 * Recibe: `nombre` y `tamano` (ver `Props`).
 * Renderiza: el SVG. Va con `aria-hidden` porque siempre acompaña a un texto
 * que ya nombra la acción; así el lector de pantalla no lo lee dos veces.
 */
export function Icono({ nombre, tamano = 20 }: Props) {
  return (
    <svg
      width={tamano}
      height={tamano}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={TRAZOS[nombre]} />
    </svg>
  );
}
