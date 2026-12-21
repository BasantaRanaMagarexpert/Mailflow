import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function Spinner({ label = 'Loading' }) {
  return (
    <div className="center-screen" role="status" aria-live="polite">
      <div className="spinner" />
      <span className="visually-hidden">{label}</span>
    </div>
  );
}

/**
 * Route guard for the UI only. It improves navigation, but real enforcement
 * happens in the backend, which re-checks permissions on every API call.
 */
export function ProtectedRoute({ permission }) {
  const { status, can, homePath } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <Spinner />;
  if (status !== 'authenticated') return <Navigate to="/login" replace state={{ from: location.pathname }} />;

  if (permission && !can(permission)) {
    return (
      <div className="center-screen">
        <div className="notice-card">
          <h1>You do not have access to this page</h1>
          <p>Your account does not include the permission this area needs.</p>
          <Link className="btn btn--primary" to={homePath}>Go to my home page</Link>
        </div>
      </div>
    );
  }
  return <Outlet />;
}

/** Redirects signed-in people away from the login page to their role's home. */
export function PublicOnly({ children }) {
  const { status, homePath } = useAuth();
  if (status === 'loading') return <Spinner />;
  if (status === 'authenticated') return <Navigate to={homePath} replace />;
  return children;
}

export function RootRedirect() {
  const { status, homePath } = useAuth();
  if (status === 'loading') return <Spinner />;
  return <Navigate to={status === 'authenticated' ? homePath : '/login'} replace />;
}
