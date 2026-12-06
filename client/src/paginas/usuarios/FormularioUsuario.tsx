/**
 * Formulario de alta/edición de usuario en un modal: datos de contacto, rol y
 * contraseña (opcional al editar).
 *
 * El nombre de usuario es la identidad con la que se inicia sesión: al editar
 * se muestra deshabilitado y el backend no lo acepta en el PUT.
 */
import { useState, type FormEvent } from 'react';
import { ErrorApi, api } from '../../api/cliente.ts';
import type { Rol, Usuario } from '../../api/tipos.ts';
import { Aviso, Modal } from '../../componentes/ui.tsx';

/**
 * Props del formulario.
 * - `usuario`: la cuenta a editar o `null` para crear una nueva.
 * - `roles`: lista ya cargada por la pantalla de usuarios.
 * - `onCerrar`: cierra sin guardar.
 * - `onGuardado`: recibe el mensaje de confirmación.
 */
interface Props {
  usuario: Usuario | null;
  roles: Rol[];
  onCerrar: () => void;
  onGuardado: (mensaje: string) => void;
}

/**
 * Formulario de usuario.
 *
 * Recibe las props descritas arriba.
 * Renderiza: el modal con los datos, el rol y la contraseña.
 */
export default function FormularioUsuario({ usuario, roles, onCerrar, onGuardado }: Props) {
  const editando = Boolean(usuario);
  const [nombre, setNombre] = useState(usuario?.nombre ?? '');
  const [cuenta, setCuenta] = useState(usuario?.usuario ?? '');
  const [contrasena, setContrasena] = useState('');
  const [email, setEmail] = useState(usuario?.email ?? '');
  const [telefono, setTelefono] = useState(usuario?.telefono ?? '');
  const [rolId, setRolId] = useState(usuario ? String(usuario.rol.id) : '');
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  /**
   * Crea o actualiza la cuenta.
   *
   * Al crear manda todos los campos, contraseña incluida. Al editar omite la
   * contraseña si el campo quedó vacío, para no reemplazarla por accidente, y
   * no envía `usuario`. Los contactos vacíos se omiten.
   */
  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setError(null);
    setGuardando(true);

    try {
      if (usuario) {
        await api.put(`/usuarios/${usuario.id}`, {
          nombre: nombre.trim(),
          email: email.trim() || undefined,
          telefono: telefono.trim() || undefined,
          rol_id: Number(rolId),
          ...(contrasena ? { contrasena } : {}),
        });
        onGuardado(`Usuario ${nombre} actualizado`);
      } else {
        await api.post('/usuarios', {
          nombre: nombre.trim(),
          usuario: cuenta.trim(),
          contrasena,
          email: email.trim() || undefined,
          telefono: telefono.trim() || undefined,
          rol_id: Number(rolId),
        });
        onGuardado(`Usuario ${cuenta} creado`);
      }
    } catch (problema) {
      setError(problema instanceof ErrorApi ? problema.message : 'No se pudo guardar el usuario');
      setGuardando(false);
    }
  }

  return (
    <Modal
      titulo={editando ? 'Editar usuario' : 'Nuevo usuario'}
      descripcion={
        editando
          ? 'Dejá la contraseña vacía para conservar la actual.'
          : 'La cuenta se crea activa y con el rol elegido.'
      }
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="boton boton--fantasma" onClick={onCerrar}>
            Cancelar
          </button>
          <button type="submit" form="form-usuario" className="boton" disabled={guardando}>
            {guardando ? 'Guardando…' : editando ? 'Guardar cambios' : 'Crear usuario'}
          </button>
        </>
      }
    >
      <form id="form-usuario" className="formulario" onSubmit={enviar}>
        <label className="campo">
          <span>Nombre completo</span>
          <input value={nombre} onChange={(evento) => setNombre(evento.target.value)} maxLength={50} required />
        </label>

        <label className="campo">
          <span>Usuario</span>
          <input
            value={cuenta}
            onChange={(evento) => setCuenta(evento.target.value)}
            maxLength={30}
            pattern="[a-zA-Z0-9._-]+"
            title="Solo letras, números, punto, guion y guion bajo"
            disabled={editando}
            required
          />
        </label>

        <label className="campo">
          <span>{editando ? 'Nueva contraseña (opcional)' : 'Contraseña'}</span>
          <input
            type="password"
            value={contrasena}
            onChange={(evento) => setContrasena(evento.target.value)}
            minLength={6}
            maxLength={72}
            required={!editando}
            autoComplete="new-password"
          />
        </label>

        <label className="campo">
          <span>Rol</span>
          <select value={rolId} onChange={(evento) => setRolId(evento.target.value)} required>
            <option value="">Selecciona un rol</option>
            {roles.map((rol) => (
              <option key={rol.id} value={rol.id}>
                {rol.nombre}
              </option>
            ))}
          </select>
        </label>

        <label className="campo">
          <span>Correo</span>
          <input type="email" value={email} onChange={(evento) => setEmail(evento.target.value)} maxLength={80} />
        </label>

        <label className="campo">
          <span>Teléfono</span>
          <input value={telefono} onChange={(evento) => setTelefono(evento.target.value)} maxLength={15} />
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
