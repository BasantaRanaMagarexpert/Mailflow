import { LayoutDashboard, LogOut, Mail, Users } from 'lucide-react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_LABELS, initialsOf } from '../utils/format.js';

export function AdminLayout() {
  const { user, can, logout } = useAuth();
  const navigate = useNavigate();

  async function signOut() {
    await logout();
    navigate('/login', { replace: true });
  }

  const linkClass = ({ isActive }) => `side-link${isActive ? ' side-link--active' : ''}`;

  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <div className="admin-side__brand"><Logo light size={30} /></div>

        <nav className="admin-side__nav" aria-label="Administration">
          <NavLink to="/admin/dashboard" className={linkClass}><LayoutDashboard size={18} />Dashboard</NavLink>
          {can('users.read') && <NavLink to="/admin/users" className={linkClass}><Users size={18} />Users</NavLink>}
          <NavLink to="/mail/inbox" className={linkClass}><Mail size={18} />My mail</NavLink>
        </nav>

        <div className="admin-side__me">
          <span className="avatar avatar--light" aria-hidden="true">{initialsOf(user.displayName)}</span>
          <div className="admin-side__who">
            <strong>{user.displayName}</strong>
            <span>{ROLE_LABELS[user.primaryRole]}</span>
          </div>
          <button type="button" className="icon-btn icon-btn--light" onClick={signOut} aria-label="Sign out" title="Sign out">
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <main className="admin-main">
        <Outlet />
      </main>
    </div>
  );
}
