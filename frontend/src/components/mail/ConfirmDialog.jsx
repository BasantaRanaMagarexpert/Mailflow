import { useEffect, useRef } from 'react';
import { useMail } from '../../context/MailContext.jsx';

export function ConfirmHost() {
  const { confirmState, answerConfirm } = useMail();
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || !confirmState) return undefined;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, [confirmState]);

  if (!confirmState) return null;
  const { title, message, confirmLabel = 'Confirm', danger } = confirmState;
  return (
    <dialog ref={ref} className="dialog dialog--small" aria-labelledby="confirm-title"
      onCancel={(event) => { event.preventDefault(); answerConfirm(false); }}>
      <div className="dialog__head"><h2 id="confirm-title">{title}</h2></div>
      <div className="dialog__body">
        <p className="muted">{message}</p>
        <div className="dialog__actions">
          <button type="button" className="btn btn--ghost" onClick={() => answerConfirm(false)}>Cancel</button>
          <button type="button" className={`btn ${danger ? 'btn--danger' : 'btn--primary'}`} onClick={() => answerConfirm(true)}>{confirmLabel}</button>
        </div>
      </div>
    </dialog>
  );
}
