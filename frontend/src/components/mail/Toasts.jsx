import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useMail } from '../../context/MailContext.jsx';

export function Toasts() {
  const { toasts, dismissToast } = useMail();
  return (
    <div className="toasts" role="region" aria-label="Notifications" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.type}`}>
          {toast.type === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}
          <span>{toast.message}</span>
          {toast.action && (
            <button type="button" className="toast__action" onClick={() => { dismissToast(toast.id); toast.action.run(); }}>
              {toast.action.label}
            </button>
          )}
          <button type="button" className="toast__close" onClick={() => dismissToast(toast.id)} aria-label="Dismiss"><X size={16} /></button>
        </div>
      ))}
    </div>
  );
}
