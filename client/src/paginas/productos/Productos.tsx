/**
 * Módulo Productos: pestañas de catálogo, categorías y proveedores.
 *
 * Este archivo solo elige qué pestaña se ve. Cada pestaña es un componente
 * que carga sus propios datos y administra sus modales; al cambiar de pestaña
 * el anterior se desmonta y, al volver, se pide la lista de nuevo.
 */
import { useState } from 'react';
import Catalogo from './Catalogo.tsx';
import Categorias from './Categorias.tsx';
import Proveedores from './Proveedores.tsx';

/** Claves de las tres pestañas del módulo. */
type Pestana = 'catalogo' | 'categorias' | 'proveedores';

/** Nombre visible y clave de cada pestaña, en el orden de la barra. */
const PESTANAS: Array<{ clave: Pestana; nombre: string }> = [
  { clave: 'catalogo', nombre: 'Catálogo' },
  { clave: 'categorias', nombre: 'Categorías' },
  { clave: 'proveedores', nombre: 'Proveedores' },
];

/**
 * Contenedor del módulo Productos.
 *
 * Recibe la sesión de `useSesion` (no tiene props).
 * Renderiza: la barra de pestañas y la pestaña activa.
 *
 * El estado es solo la pestaña elegida: los permisos los comprueba cada
 * pestaña para sus botones.
 */
export default function Productos() {
  const [pestana, setPestana] = useState<Pestana>('catalogo');

  return (
    <div className="pila">
      <div className="pestanas" role="tablist">
        {PESTANAS.map((item) => (
          <button
            key={item.clave}
            type="button"
            role="tab"
            aria-selected={pestana === item.clave}
            className={`pestana${pestana === item.clave ? ' pestana--activa' : ''}`}
            onClick={() => setPestana(item.clave)}
          >
            {item.nombre}
          </button>
        ))}
      </div>

      {pestana === 'catalogo' && <Catalogo />}
      {pestana === 'categorias' && <Categorias />}
      {pestana === 'proveedores' && <Proveedores />}
    </div>
  );
}
