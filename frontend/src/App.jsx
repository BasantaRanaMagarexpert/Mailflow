import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, PublicOnly, RootRedirect } from './components/ProtectedRoute.jsx';
import { AdminLayout } from './layouts/AdminLayout.jsx';
import { MinimalLayout } from './layouts/MinimalLayout.jsx';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage.jsx';
import { LoginPage } from './pages/auth/LoginPage.jsx';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage.jsx';
import { AdminUsersPage } from './pages/admin/AdminUsersPage.jsx';
import { SupportDashboardPage } from './pages/support/SupportDashboardPage.jsx';
import { MailLayout } from './layouts/MailLayout.jsx';
import { MailboxPage } from './pages/user/MailboxPage.jsx';
import { SettingsPage } from './pages/user/SettingsPage.jsx';

function NotFound() {
  return (
    <div className="center-screen">
      <div className="notice-card">
        <h1>Page not found</h1>
        <p>The page you asked for does not exist.</p>
        <Link className="btn btn--primary" to="/">Back to MailFlow</Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />

      {/* Administrators: SUPER_ADMIN and ADMIN (permission-based, enforced again by the API) */}
      <Route element={<ProtectedRoute permission="dashboard.view_stats" />}>
        <Route element={<AdminLayout />}>
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route element={<ProtectedRoute permission="users.read" />}>
            <Route path="/admin/users" element={<AdminUsersPage />} />
          </Route>
        </Route>
      </Route>

      {/* Support staff */}
      <Route element={<ProtectedRoute permission="support.dashboard" />}>
        <Route element={<MinimalLayout area="Support" />}>
          <Route path="/support/dashboard" element={<SupportDashboardPage />} />
        </Route>
      </Route>

      {/* Mailbox (every signed-in account has one) */}
      <Route element={<ProtectedRoute />}>
        <Route element={<MailLayout />}>
          <Route path="/mail" element={<Navigate to="/mail/inbox" replace />} />
          <Route path="/mail/settings" element={<SettingsPage />} />
          <Route path="/mail/search/:messageId?" element={<MailboxPage mode="search" />} />
          <Route path="/mail/label/:labelId/:messageId?" element={<MailboxPage mode="label" />} />
          <Route path="/mail/:folder/:messageId?" element={<MailboxPage mode="folder" />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
