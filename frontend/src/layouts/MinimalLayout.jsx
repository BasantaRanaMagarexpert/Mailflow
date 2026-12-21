import { LogOut, Mail } from 'lucide-react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { Logo } from '../components/Logo.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { ROLE_LABELS, initialsOf } from '../utils/format.js';

export function MinimalLayout({ area }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function signOut() {
    await logout();
    navigate('/login', { replace: true });
  }

  return (
    <div className="plain-shell">
      <header className="plain-header">
        <div className="plain-header__left">
          <Logo size={28} />
          <span className="plain-header__area">{area}</span>
        </div>
        <div className="plain-header__right">
          <div className="plain-header__who">
            <strong>{user.displayName}</strong>
            <span>{ROLE_LABELS[user.primaryRole]}</span>
          </div>
          <span className="avatar" aria-hidden="true">{initialsOf(user.displayName)}</span>
          <Link className="btn btn--ghost btn--sm" to="/mail/inbox"><Mail size={16} />My mail</Link>
          <button type="button" className="btn btn--ghost btn--sm" onClick={signOut}>
            <LogOut size={16} />Sign out
          </button>
        </div>
      </header>
      <main className="plain-main"><Outlet /></main>
    </div>
  );
}
