import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTeacherAuth } from '../hooks/useTeacherAuth';
import { manageAdmins, type AdminAccount } from '../services/adminService';

export function AdminUsersPage() {
  const { user, loading } = useTeacherAuth();
  const navigate = useNavigate();
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [pending, setPending] = useState<AdminAccount | null>(null);

  useEffect(() => {
    if (loading) return;
    if (!user) { navigate('/admin'); return; }
    let active = true;
    manageAdmins({ action: 'list' }).then((rows) => { if (active) setAdmins(rows); })
      .catch((e) => { if (active) setError(e.message); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [loading, user?.id, navigate]);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      setAdmins(await manageAdmins({ action: 'create', email: email.trim(), password }));
      setEmail(''); setPassword(''); setNotice('Administrador creado. Ya puede iniciar sesión.');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo crear el administrador.'); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!pending) return;
    setBusy(true); setError(''); setNotice('');
    try {
      setAdmins(await manageAdmins({ action: 'remove', userId: pending.id }));
      setPending(null); setNotice('Acceso de administrador eliminado. Sus partidas se conservan.');
    } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo eliminar el acceso.'); }
    finally { setBusy(false); }
  }

  if (loading) return <section className="card">Verificando sesión…</section>;
  if (!user) return null;
  return <div className="grid">
    <section className="card">
      <Link to="/admin/panel" className="btn ghost small">Volver al panel</Link>
      <h2>Administradores</h2>
      <p>Los administradores pueden gestionar partidas, preguntas y otros administradores.</p>
      {error && <div className="error" role="alert">{error}</div>}
      {notice && <p role="status">{notice}</p>}
      <form onSubmit={create} className="mt">
        <h3>Agregar administrador</h3>
        <div className="field"><label htmlFor="admin-email">Correo electrónico</label>
          <input id="admin-email" className="input" type="email" required maxLength={254} autoComplete="off" disabled={busy} value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="field"><label htmlFor="admin-password">Contraseña inicial (mínimo 12 caracteres)</label>
          <input id="admin-password" className="input" type="password" required minLength={12} maxLength={128} autoComplete="new-password" disabled={busy} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <button type="submit" className="btn" disabled={busy}>{busy ? 'Procesando…' : 'Crear administrador'}</button>
      </form>
    </section>
    <section className="card"><h3>Administradores actuales</h3>
      {busy && admins.length === 0 ? <p role="status">Cargando…</p> : <ul>
        {admins.map((admin) => <li key={admin.id} className="row space-between mt">
          <span style={{ overflowWrap: 'anywhere', minWidth: 0 }}>{admin.email}{admin.id === user.id ? ' (tú)' : ''}</span>
          <button type="button" className="btn secondary small" disabled={busy || admin.id === user.id || admins.length <= 1} onClick={() => { setError(''); setPending(admin); }}>Eliminar acceso</button>
        </li>)}
      </ul>}
      {pending && <div className="mt" role="group" aria-label="Confirmar eliminación">
        <p>¿Eliminar el acceso de <strong>{pending.email}</strong>? Sus partidas se conservarán.</p>
        <div className="row"><button className="btn secondary" disabled={busy} onClick={() => setPending(null)}>Cancelar</button>
          <button className="btn" disabled={busy} onClick={remove}>Confirmar eliminación</button></div>
      </div>}
    </section>
  </div>;
}
