/**
 * Pantalla de inicio de sesión: único punto público de la aplicación.
 *
 * No guarda el token: la API lo deja en la cookie `lc_token` y esta pantalla
 * solo conserva lo que se escribe mientras se envía el formulario.
 */
import { useState, type FormEvent } from 'react';
import { ErrorApi } from '../api/cliente.ts';
import { useSesion } from '../sesion/contexto.tsx';

/**
 * Formulario de credenciales.
 *
 * Recibe las acciones de `useSesion` (no tiene props).
 * Renderiza: la pantalla partida en marca y formulario.
 */
export default function Login() {
  const { iniciarSesion } = useSesion();
  const [usuario, setUsuario] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  /**
   * Envía las credenciales al contexto de sesión.
   *
   * Recibe el evento del formulario y lo cancela para no recargar la página.
   * Si la API responde con `ErrorApi` muestra su mensaje; si el `fetch` ni
   * siquiera llegó, avisa que la API puede estar apagada. `enviando` evita dos
   * envíos seguidos con el mismo botón.
   */
  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setEnviando(true);

    try {
      await iniciarSesion(usuario, contrasena);
    } catch (problema) {
      setError(
        problema instanceof ErrorApi
          ? problema.message
          : 'No se pudo conectar con el servidor. Verifica que la API esté encendida.'
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="ingreso">
      <section className="ingreso__marca">
        <span className="ingreso__logo">L</span>
        <h1>Linda Cosméticos</h1>
        <p>
          Control de productos, existencias y ventas del salón en un solo lugar, con trazabilidad
          completa del inventario.
        </p>
        <ul className="ingreso__lista">
          <li>Catálogo y stock siempre actualizados</li>
          <li>Ventas con facturación automática</li>
          <li>Alertas de bajo stock y de vencimiento</li>
        </ul>
      </section>

      <section className="ingreso__panel">
        <form className="tarjeta ingreso__formulario" onSubmit={enviar}>
          <h2>Iniciar sesión</h2>
          <p className="texto-suave">Ingresa con la cuenta que te asignó la propietaria.</p>

          <label className="campo">
            <span>Usuario</span>
            <input
              type="text"
              value={usuario}
              onChange={(evento) => setUsuario(evento.target.value)}
              placeholder="Ej. linda"
              autoComplete="username"
              required
              autoFocus
            />
          </label>

          <label className="campo">
            <span>Contraseña</span>
            <input
              type="password"
              value={contrasena}
              onChange={(evento) => setContrasena(evento.target.value)}
              placeholder="••••••••"
              autoComplete="current-password"
              required
            />
          </label>

          {error && <p className="aviso aviso--error">{error}</p>}

          <button type="submit" className="boton boton--ancho" disabled={enviando}>
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </button>

          {/* Cuentas de demostración del taller: coinciden con el seed de la base. */}
          <div className="ingreso__ayuda">
            <strong>Cuentas de demostración</strong>
            <span>linda · andrea · rocio · carla · valeria</span>
            <span>Contraseña: Linda2026*</span>
          </div>
        </form>
      </section>
    </div>
  );
}
