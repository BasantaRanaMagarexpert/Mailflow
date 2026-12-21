import { ShieldCheck, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PermissionList } from '../../components/PermissionList.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { adminService } from '../../services/adminService.js';

export function AdminDashboardPage() {
  const { user, can, publicConfig } = useAuth();
  const [options, setOptions] = useState(null);

  useEffect(() => {
    if (!can('users.create')) return;
    adminService.userOptions().then(setOptions).catch(() => setOptions(null));
  }, [can]);

  const assignable = options?.assignableRoles ?? [];
  const canCreateSupport = assignable.some((role) => role.name === 'SUPPORT');

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1>Welcome back, {user.displayName.split(' ')[0]}</h1>
          <p className="muted">
            Signed in as {user.email}.
          </p>
        </div>
      </header>

      {assignable.length > 0 && (
        <section className="card">
          <h2>Create accounts</h2>
          <p className="muted">
            You can create: {assignable.map((role) => role.label).join(', ')}. Each account gets its own
            @{publicConfig.mailDomain} mailbox.
          </p>
          <div className="btn-row">
            {canCreateSupport && (
              <Link className="btn btn--primary" to="/admin/users?create=SUPPORT"><UserPlus size={17} />Create a Support account</Link>
            )}
            <Link className="btn btn--ghost" to="/admin/users">View all users</Link>
          </div>
        </section>
      )}

      <section className="card">
        <h2><ShieldCheck size={19} />What your account can do</h2>
        <p className="muted">Permissions come from the database each time you make a request.</p>
        <PermissionList permissions={user.permissions} />
      </section>

      <p className="muted small">
        Platform statistics, mailbox management, audit logs and server settings arrive in Phase 4.
      </p>
    </div>
  );
}
