import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Logo } from '../../components/Logo.jsx';

export function ForgotPasswordPage() {
  return (
    <div className="center-screen">
      <div className="notice-card">
        <Logo size={30} />
        <h1>Reset your password</h1>
        <p>
          Self-service reset by email is not available yet. Ask a MailFlow administrator to reset your
          password. They will give you a temporary one to sign in with.
        </p>
        <Link className="btn btn--primary" to="/login"><ArrowLeft size={16} />Back to sign in</Link>
      </div>
    </div>
  );
}
