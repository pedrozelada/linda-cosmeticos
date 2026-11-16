import { useState } from 'react';
import Catalogo from './Catalogo.tsx';
import Categorias from './Categorias.tsx';
import Proveedores from './Proveedores.tsx';

type Pestana = 'catalogo' | 'categorias' | 'proveedores';

const PESTANAS: Array<{ clave: Pestana; nombre: string }> = [
  { clave: 'catalogo', nombre: 'Catálogo' },
  { clave: 'categorias', nombre: 'Categorías' },
  { clave: 'proveedores', nombre: 'Proveedores' },
];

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
