import { PermissionList } from '../../components/PermissionList.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

// Phase 4 adds account lookup and message-metadata search here.
export function SupportDashboardPage() {
  const { user } = useAuth();
  return (
    <div className="page page--narrow">
      <h1>Support dashboard</h1>
      <p className="muted">
        Signed in as {user.email}. Support staff can help with account problems and view message
        metadata. Private message content stays closed unless a super admin grants elevated access, with
        a recorded reason.
      </p>
      <section className="card">
        <h2>What your account can do</h2>
        <PermissionList permissions={user.permissions} />
      </section>
    </div>
  );
}
