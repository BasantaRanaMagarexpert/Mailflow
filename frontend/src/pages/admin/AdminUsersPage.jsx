import { AlertCircle, Check, ChevronLeft, ChevronRight, Search, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CreateUserDialog } from '../../components/admin/CreateUserDialog.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { adminService } from '../../services/adminService.js';
import { getErrorInfo } from '../../services/api.js';
import { ROLE_LABELS, STATUS_LABELS, formatBytes, formatDate, formatDateTime, initialsOf } from '../../utils/format.js';

export function AdminUsersPage() {
  const { can } = useAuth();
  const canCreate = can('users.create');
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);

  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [loading, setLoading] = useState(true);

  const [options, setOptions] = useState(null);
  const [dialog, setDialog] = useState({ open: false, role: null });
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!canCreate) return;
    adminService.userOptions().then(setOptions).catch(() => setOptions(null));
  }, [canCreate]);

  // Deep link from the dashboard: /admin/users?create=SUPPORT opens the form with that role selected.
  useEffect(() => {
    const requested = searchParams.get('create');
    if (requested && options) {
      setDialog({ open: true, role: requested.toUpperCase() });
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, options, setSearchParams]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    adminService
      .listUsers({ page, pageSize: 20, ...(debouncedSearch && { search: debouncedSearch }), ...(role && { role }) })
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setLoadError(null);
      })
      .catch((error) => !cancelled && setLoadError(getErrorInfo(error).message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [page, debouncedSearch, role, reloadKey]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const from = data && data.total ? (data.page - 1) * data.pageSize + 1 : 0;
  const to = data ? Math.min(data.page * data.pageSize, data.total) : 0;

  function handleCreated(user) {
    setNotice(`${user.displayName} (${user.email}) was created as ${ROLE_LABELS[user.primaryRole]}.`);
    setReloadKey((key) => key + 1);
  }

  return (
    <div className="page">
      <header className="page__head">
        <div>
          <h1>Users</h1>
          <p className="muted">Everyone with a MailFlow account, their role and their mailbox.</p>
        </div>
        {canCreate && (
          <button type="button" className="btn btn--primary" disabled={!options} onClick={() => setDialog({ open: true, role: null })}>
            <UserPlus size={17} />Create account
          </button>
        )}
      </header>

      {notice && (
        <div className="alert alert--success" role="status">
          <Check size={18} /><span>{notice}</span>
          <button type="button" className="link-btn" onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      )}

      <div className="toolbar">
        <div className="search">
          <Search size={17} />
          <input type="search" placeholder="Search by name or email" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search users" />
        </div>
        <select value={role} onChange={(event) => { setRole(event.target.value); setPage(1); }} aria-label="Filter by role">
          <option value="">All roles</option>
          {Object.entries(ROLE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {loadError && (
        <div className="alert alert--error" role="alert"><AlertCircle size={18} /><span>{loadError}</span></div>
      )}

      <div className="table-wrap" aria-busy={loading}>
        <table className="table">
          <thead>
            <tr><th>Person</th><th>Role</th><th>Status</th><th>Mailbox</th><th>Last sign-in</th><th>Created</th></tr>
          </thead>
          <tbody>
            {data?.items.map((user) => {
              const used = user.mailbox?.usedBytes ?? 0;
              const quota = user.mailbox?.quotaBytes ?? 0;
              const percent = quota ? Math.min(100, Math.round((used / quota) * 100)) : 0;
              return (
                <tr key={user.id}>
                  <td>
                    <div className="person">
                      <span className="avatar" aria-hidden="true">{initialsOf(user.displayName)}</span>
                      <div><strong>{user.displayName}</strong><span>{user.email}</span></div>
                    </div>
                  </td>
                  <td><span className={`badge badge--${user.primaryRole?.toLowerCase()}`}>{ROLE_LABELS[user.primaryRole]}</span></td>
                  <td><span className={`badge badge--status-${user.status.toLowerCase()}`}>{STATUS_LABELS[user.status]}</span></td>
                  <td>
                    {user.mailbox ? (
                      <div className="quota">
                        <div className="quota__bar" aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
                        <small>{formatBytes(used)} of {formatBytes(quota)}</small>
                      </div>
                    ) : '—'}
                  </td>
                  <td>{formatDateTime(user.lastLoginAt)}</td>
                  <td>{formatDate(user.createdAt)}</td>
                </tr>
              );
            })}
            {data && data.items.length === 0 && (
              <tr><td colSpan={6} className="table-empty">No users match these filters.</td></tr>
            )}
            {!data && loading && <tr><td colSpan={6} className="table-empty">Loading users</td></tr>}
          </tbody>
        </table>
      </div>

      {data && data.total > 0 && (
        <div className="pager">
          <span className="muted small">Showing {from}–{to} of {data.total}</span>
          <div className="btn-row">
            <button type="button" className="btn btn--ghost btn--sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={16} />Previous</button>
            <button type="button" className="btn btn--ghost btn--sm" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>Next<ChevronRight size={16} /></button>
          </div>
        </div>
      )}

      {dialog.open && options && (
        <CreateUserDialog
          options={options}
          initialRole={dialog.role}
          onClose={() => setDialog({ open: false, role: null })}
          onCreated={handleCreated}
        />
      )}
    </div>
  );
}
